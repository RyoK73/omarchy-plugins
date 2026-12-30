const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const SessionList = require("../SessionList.js");

const bothScreens = ["DP-2", "DP-3"];

const at = (minute) => `2026-01-10T00:0${minute}:00.000Z`;
const now = Date.parse("2026-01-10T01:00:00.000Z");

const agent = (paneId, status) => ({
  pane_id: paneId,
  agent_status: status,
  cwd: "/home/user/dev/project",
  terminal_title_stripped: "session",
});

const agentList = (...agents) =>
  JSON.stringify({
    id: "cli:agent:list",
    result: { agents, type: "agent_list" },
  });

const event = (paneId, name, minute, over) =>
  Object.assign(
    { event: name, at: at(minute), paneId, agentId: null },
    over,
  );

const prompt = (paneId, minute, text) =>
  event(paneId, "UserPromptSubmit", minute, {
    text,
    cwd: "/home/user/dev/project",
    branch: "main",
  });

const permission = (paneId, minute) =>
  event(paneId, "PermissionRequest", minute, {
    tool: "Bash",
    text: "Bash: git push",
  });

const question = (paneId, minute, name = "PreToolUse") =>
  event(paneId, name, minute, {
    tool: "AskUserQuestion",
    text: "どちらにしますか？",
  });

const stop = (paneId, minute, text) =>
  event(paneId, "Stop", minute, { text });

const jsonLines = (events) =>
  events.map((line) => JSON.stringify(line) + "\n").join("");

const temporaryDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "session-list-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

const readRecords = (t, files) => {
  const dir = temporaryDir(t);
  for (const [fileName, content] of Object.entries(files)) {
    fs.writeFileSync(
      path.join(dir, fileName),
      typeof content === "string" ? content : jsonLines(content),
    );
  }
  const [command, ...args] = SessionList.readCommand(dir);
  return execFileSync(command, args, { encoding: "utf8" });
};

const viewOf = (t, agents, files) =>
  SessionList.sessionView(agentList(...agents), readRecords(t, files), now);

const processes = (rows) => rows.map((row) => row.join(" ")).join("\n") + "\n";

const windows = (entries) =>
  JSON.stringify(entries.map(([address, pid]) => ({ address, pid })));

test("赤、黄色、緑、実行中のセッションがあるとき、赤、黄色、緑、実行中の順に並ぶ", (t) => {
  const view = viewOf(
    t,
    [
      agent("w1:p4", "working"),
      agent("w1:p3", "done"),
      agent("w1:p2", "blocked"),
      agent("w1:p1", "blocked"),
    ],
    {
      "a.jsonl": [permission("w1:p1", 1)],
      "b.jsonl": [question("w1:p2", 2)],
      "c.jsonl": [stop("w1:p3", 3, "終わりました。")],
      "d.jsonl": [prompt("w1:p4", 4, "依頼")],
    },
  );

  assert.deepEqual(
    view.items.map((item) => item.state),
    ["approval", "question", "ready", "running"],
  );
});

test("記録がないセッションがあるとき、一覧に表示し、本文は空になる", (t) => {
  const view = viewOf(t, [agent("w1:p1", "idle")], {});

  assert.deepEqual(
    view.items.map(({ paneId, body }) => ({ paneId, body })),
    [{ paneId: "w1:p1", body: "" }],
  );
});

test("記録のpane_idがherdrにないとき、表示しない", (t) => {
  const view = viewOf(t, [agent("w1:p1", "idle")], {
    "a.jsonl": [stop("w1:p1", 1, "終わりました。")],
    "b.jsonl": [stop("w9:p9", 2, "消えたセッション")],
  });

  assert.deepEqual(
    view.items.map((item) => item.paneId),
    ["w1:p1"],
  );
});

test("同じpane_idの記録が複数あるとき、最後の出来事が新しい記録を使う", (t) => {
  const view = viewOf(t, [agent("w1:p1", "idle")], {
    "a.jsonl": [
      prompt("w1:p1", 1, "依頼"),
      stop("w1:p1", 9, "新しい返答"),
    ],
    "b.jsonl": [prompt("w1:p1", 5, "依頼"), stop("w1:p1", 6, "古い返答")],
  });

  assert.deepEqual(
    view.items.map((item) => item.body),
    ["新しい返答"],
  );
});

test("承認待ちのあとagent_statusがworkingになるとき、実行中と表示する", (t) => {
  const view = viewOf(t, [agent("w1:p1", "working")], {
    "a.jsonl": [prompt("w1:p1", 1, "依頼"), permission("w1:p1", 2)],
  });

  assert.deepEqual(
    view.items.map((item) => item.state),
    ["running"],
  );
});

test("blockedで直近の確認がAskUserQuestionのとき、質問ありと表示する", (t) => {
  const view = viewOf(t, [agent("w1:p1", "blocked")], {
    "a.jsonl": [
      prompt("w1:p1", 1, "依頼"),
      permission("w1:p1", 2),
      question("w1:p1", 3),
      question("w1:p1", 4, "PermissionRequest"),
    ],
  });

  assert.deepEqual(
    view.items.map(({ state, body }) => ({ state, body })),
    [{ state: "question", body: "どちらにしますか？" }],
  );
});

test("記録に途中で切れた行があるとき、その行を読み飛ばす", (t) => {
  const tool = event("w1:p1", "PreToolUse", 2, {
    tool: "Read",
    text: "Read: README.md",
  });
  const view = viewOf(t, [agent("w1:p1", "working")], {
    "a.jsonl":
      jsonLines([prompt("w1:p1", 1, "依頼")]) +
      '{"event":"PreTool\n' +
      jsonLines([tool]) +
      '{"event":"PreTool',
  });

  assert.deepEqual(
    view.items.map(({ body, toolCount }) => ({ body, toolCount })),
    [{ body: "Read: README.md", toolCount: 1 }],
  );
});

test("赤1件、黄色1件、緑2件、実行中1件のとき、バーの件数は4になる", (t) => {
  const view = viewOf(
    t,
    [
      agent("w1:p1", "blocked"),
      agent("w1:p2", "blocked"),
      agent("w1:p3", "done"),
      agent("w1:p4", "idle"),
      agent("w1:p5", "working"),
    ],
    {
      "a.jsonl": [permission("w1:p1", 1)],
      "b.jsonl": [question("w1:p2", 2)],
    },
  );

  assert.equal(view.countText, "4");
});

test("herdr agent listの出力を解析できないとき、取得失敗として扱う", (t) => {
  const records = readRecords(t, {
    "a.jsonl": [stop("w1:p1", 1, "終わりました。")],
  });

  for (const unreadable of ["", "{ broken"]) {
    assert.equal(
      SessionList.sessionView(unreadable, records, now).failed,
      true,
    );
  }
});

test("閉じた状態でAIバーをクリックしたとき、クリックしたモニターに開く", () => {
  assert.equal(SessionList.openScreen(null, bothScreens), "");
  const saved = SessionList.clickBar(null, "DP-3", bothScreens);
  assert.equal(SessionList.openScreen(saved, bothScreens), "DP-3");
});

test("開いているモニターでもう一度クリックしたとき、閉じる", () => {
  const opened = SessionList.clickBar(null, "DP-2", bothScreens);
  const saved = SessionList.clickBar(opened, "DP-2", bothScreens);
  assert.equal(SessionList.openScreen(saved, bothScreens), "");
});

test("DP-2に開いた状態でDP-3のAIバーをクリックしたとき、DP-3に移る", () => {
  const opened = SessionList.clickBar(null, "DP-2", bothScreens);
  const saved = SessionList.clickBar(opened, "DP-3", bothScreens);
  assert.equal(SessionList.openScreen(saved, bothScreens), "DP-3");
});

test("開いた状態でshellを再起動したとき、同じモニターに開いた状態で復元される", (t) => {
  const file = path.join(temporaryDir(t), "sidebar");
  fs.writeFileSync(file, SessionList.clickBar(null, "DP-2", bothScreens));
  assert.equal(
    SessionList.openScreen(fs.readFileSync(file, "utf8"), bothScreens),
    "DP-2",
  );
});

test("保存したモニターが接続されていないとき、閉じた状態になり、保存した値は変わらない", () => {
  const saved = SessionList.clickBar(null, "DP-2", bothScreens);
  assert.equal(SessionList.openScreen(saved, ["DP-3"]), "");
  assert.equal(SessionList.openScreen(saved, bothScreens), "DP-2");
});

test("herdr内の行をクリックしたとき、そのセッションに切り替えて端末を前面に出す", () => {
  assert.deepEqual(SessionList.focusAgentCommand("w1:p1"), [
    "herdr",
    "agent",
    "focus",
    "w1:p1",
  ]);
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
    SessionList.terminalWindowAddress(psText, clientsText),
    "0xbbb",
  );
});

test("端末のウィンドウが見つからないとき、herdr内の切り替えだけが行われる", () => {
  const psText = processes([
    [100, 1, "?", "sshd"],
    [110, 100, "pts/1", "zsh"],
    [120, 110, "pts/1", "herdr"],
    [200, 1, "?", "ghostty"],
    [210, 200, "?", "herdr"],
  ]);
  assert.equal(
    SessionList.terminalWindowAddress(psText, windows([["0xaaa", 200]])),
    "",
  );
  assert.deepEqual(SessionList.focusAgentCommand("w1:p1"), [
    "herdr",
    "agent",
    "focus",
    "w1:p1",
  ]);
});
