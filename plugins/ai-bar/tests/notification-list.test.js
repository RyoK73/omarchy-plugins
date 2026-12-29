const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const NotificationList = require("../NotificationList.js");

const bothScreens = ["DP-2", "DP-3"];

const notification = (over) =>
  Object.assign(
    {
      kind: "done",
      cwd: "/home/user/dev/project",
      branch: "main",
      name: "session",
      summary: "summary",
      paneId: "w1:p1",
      updatedAt: "2026-01-10T00:00:00.000Z",
    },
    over,
  );

const temporaryDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "notification-list-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

const writeNotifications = (dir, states) => {
  for (const [fileName, state] of Object.entries(states)) {
    fs.writeFileSync(path.join(dir, fileName), JSON.stringify(state));
  }
};

const readList = (dir) => {
  const [command, ...args] = NotificationList.readCommand(dir);
  return NotificationList.listView(
    execFileSync(command, args, { encoding: "utf8" }),
  );
};

const listOf = (t, states) => {
  const dir = temporaryDir(t);
  writeNotifications(dir, states);
  return readList(dir);
};

const remove = (files) => {
  const [command, ...args] = NotificationList.removeCommand(files);
  execFileSync(command, args);
};

const agentList = (...paneIds) =>
  JSON.stringify({
    result: { agents: paneIds.map((paneId) => ({ pane_id: paneId })) },
  });

const processes = (rows) => rows.map((row) => row.join(" ")).join("\n") + "\n";

const windows = (entries) =>
  JSON.stringify(entries.map(([address, pid]) => ({ address, pid })));

test("waiting、error、doneが混在するとき、waitingとerrorが上、doneが下になり、同じ群の中は新しい順に並ぶ", (t) => {
  const at = (minute) => `2026-01-10T00:0${minute}:00.000Z`;
  const view = listOf(t, {
    "a.json": notification({
      kind: "done",
      name: "done-old",
      updatedAt: at(1),
    }),
    "b.json": notification({
      kind: "waiting",
      name: "waiting-old",
      updatedAt: at(2),
    }),
    "c.json": notification({
      kind: "done",
      name: "done-new",
      updatedAt: at(5),
    }),
    "d.json": notification({
      kind: "error",
      name: "error-new",
      updatedAt: at(4),
    }),
    "e.json": notification({
      kind: "waiting",
      name: "waiting-middle",
      updatedAt: at(3),
    }),
  });
  assert.deepEqual(
    view.items.map((item) => item.name),
    ["error-new", "waiting-middle", "waiting-old", "done-new", "done-old"],
  );
});

test("通知が0件のとき、バーに件数を出さず、一覧は「通知はありません」になる", (t) => {
  const dir = temporaryDir(t);
  for (const view of [readList(dir), readList(path.join(dir, "missing"))]) {
    assert.deepEqual(view.items, []);
    assert.equal(view.countText, "");
    assert.equal(view.isEmpty, true);
  }
  const messages = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "i18n", "ja.json"), "utf8"),
  );
  assert.equal(messages.noNotifications, "通知はありません");
});

test("通知が3件のとき、バーに3と表示される", (t) => {
  const view = listOf(t, {
    "a.json": notification(),
    "b.json": notification(),
    "c.json": notification(),
  });
  assert.equal(view.countText, "3");
  assert.equal(view.isEmpty, false);
});

test("waitingかerrorが1件以上あるとき、件数は警告色になる", (t) => {
  const warningFor = (kind) =>
    listOf(t, { "a.json": notification(), "b.json": notification({ kind }) })
      .countWarning;
  assert.equal(warningFor("waiting"), true);
  assert.equal(warningFor("error"), true);
  assert.equal(warningFor("done"), false);
});

test("壊れたJSONのファイルが混ざるとき、そのファイルは無視され、残りが表示される", (t) => {
  const dir = temporaryDir(t);
  writeNotifications(dir, {
    "valid.json": notification({ kind: "waiting" }),
    "writing.json.123.tmp": notification(),
  });
  fs.writeFileSync(path.join(dir, "broken.json"), "{ broken");
  const view = readList(dir);
  assert.deepEqual(view.items, [
    {
      file: path.join(dir, "valid.json"),
      kind: "waiting",
      dirName: "project",
      branch: "main",
      name: "session",
      summary: "summary",
      paneId: "w1:p1",
      canFocus: true,
    },
  ]);
  assert.equal(view.countText, "1");
});

test("閉じた状態でAIバーをクリックしたとき、クリックしたモニターに開く", () => {
  assert.equal(NotificationList.openScreen(null, bothScreens), "");
  const saved = NotificationList.clickBar(null, "DP-3", bothScreens);
  assert.equal(NotificationList.openScreen(saved, bothScreens), "DP-3");
});

test("開いているモニターでもう一度クリックしたとき、閉じる", () => {
  const opened = NotificationList.clickBar(null, "DP-2", bothScreens);
  const saved = NotificationList.clickBar(opened, "DP-2", bothScreens);
  assert.equal(NotificationList.openScreen(saved, bothScreens), "");
});

test("DP-2に開いた状態でDP-3のAIバーをクリックしたとき、DP-3に移る", () => {
  const opened = NotificationList.clickBar(null, "DP-2", bothScreens);
  const saved = NotificationList.clickBar(opened, "DP-3", bothScreens);
  assert.equal(NotificationList.openScreen(saved, bothScreens), "DP-3");
});

test("開いた状態でshellを再起動したとき、同じモニターに開いた状態で復元される", (t) => {
  const file = path.join(temporaryDir(t), "sidebar");
  fs.writeFileSync(file, NotificationList.clickBar(null, "DP-2", bothScreens));
  assert.equal(
    NotificationList.openScreen(fs.readFileSync(file, "utf8"), bothScreens),
    "DP-2",
  );
});

test("保存したモニターが接続されていないとき、閉じた状態になり、保存した値は変わらない", () => {
  const saved = NotificationList.clickBar(null, "DP-2", bothScreens);
  assert.equal(NotificationList.openScreen(saved, ["DP-3"]), "");
  assert.equal(NotificationList.openScreen(saved, bothScreens), "DP-2");
});

test("herdr内の行をクリックしたとき、そのセッションに切り替えて端末を前面に出し、通知は残る", (t) => {
  const [item] = listOf(t, {
    "a.json": notification({ paneId: "w1:p1" }),
  }).items;
  assert.deepEqual(NotificationList.rowClickAction(item, agentList("w1:p1")), {
    type: "focus",
    paneId: "w1:p1",
  });
  const psText = processes([
    [100, 1, "?", "Hyprland"],
    [200, 100, "?", "ghostty"],
    [300, 100, "?", "ghostty"],
    [310, 300, "pts/1", "zsh"],
    [320, 310, "pts/1", "herdr"],
    [400, 200, "?", "herdr"],
  ]);
  const clientsText = windows([
    ["0xaaa", 200],
    ["0xbbb", 300],
  ]);
  assert.equal(
    NotificationList.terminalWindowAddress(psText, clientsText),
    "0xbbb",
  );
});

test("herdr外の行をクリックしたとき、何もせず、移動できないことが表示で区別される", (t) => {
  const [item] = listOf(t, { "a.json": notification({ paneId: null }) }).items;
  assert.deepEqual(NotificationList.rowClickAction(item, agentList("w1:p1")), {
    type: "none",
  });
  assert.equal(item.canFocus, false);
});

test("paneIdのセッションがherdrに存在しないとき、移動せず、その行が削除される", (t) => {
  const [item] = listOf(t, {
    "a.json": notification({ paneId: "w1:p1" }),
  }).items;
  assert.deepEqual(NotificationList.rowClickAction(item, agentList("w2:p2")), {
    type: "delete",
    file: item.file,
  });
  for (const unreadable of ["", "{ broken"]) {
    assert.deepEqual(NotificationList.rowClickAction(item, unreadable), {
      type: "none",
    });
  }
});

test("端末のウィンドウが見つからないとき、herdr内の切り替えだけが行われる", (t) => {
  const [item] = listOf(t, {
    "a.json": notification({ paneId: "w1:p1" }),
  }).items;
  const psText = processes([
    [100, 1, "?", "sshd"],
    [110, 100, "pts/1", "zsh"],
    [120, 110, "pts/1", "herdr"],
    [200, 1, "?", "ghostty"],
    [210, 200, "?", "herdr"],
  ]);
  assert.equal(
    NotificationList.terminalWindowAddress(psText, windows([["0xaaa", 200]])),
    "",
  );
  assert.deepEqual(NotificationList.rowClickAction(item, agentList("w1:p1")), {
    type: "focus",
    paneId: "w1:p1",
  });
});

test("行の削除ボタンを押したとき、その通知のファイルだけが削除される", (t) => {
  const dir = temporaryDir(t);
  writeNotifications(dir, {
    "a.json": notification(),
    "b.json": notification(),
  });
  const target = readList(dir).items.find(
    (item) => item.file === path.join(dir, "a.json"),
  );
  remove([target.file]);
  assert.deepEqual(fs.readdirSync(dir), ["b.json"]);
});

test("「すべて削除」を押したとき、全通知のファイルが削除される", (t) => {
  const dir = temporaryDir(t);
  writeNotifications(dir, {
    "a.json": notification(),
    "b.json": notification(),
    "c.json": notification(),
  });
  remove(readList(dir).items.map((item) => item.file));
  assert.deepEqual(fs.readdirSync(dir), []);
});
