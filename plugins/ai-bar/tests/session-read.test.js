const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const SessionList = require("../SessionList.js");

const line = JSON.stringify({
  event: "Stop",
  at: "2026-01-10T00:00:00.000Z",
  paneId: "w1:p1",
  agentId: null,
  text: "終わりました。",
});

const temporaryDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "session-read-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

const read = (dir, signature) => {
  const [command, ...args] = SessionList.readCommand(dir, signature);
  return SessionList.splitRead(
    execFileSync(command, args, { encoding: "utf8" }),
  );
};

const recorded = (t) => {
  const dir = temporaryDir(t);
  const file = path.join(dir, "a.jsonl");
  fs.writeFileSync(file, line + "\n");
  return { dir, file, first: read(dir, "") };
};

test("前回の読み込みから記録が変わらないとき、読み直さない", (t) => {
  const { dir, first } = recorded(t);

  assert.equal(read(dir, first.signature), null);
});

test("記録に行が追記されたとき、読み直す", (t) => {
  const { dir, file, first } = recorded(t);
  fs.appendFileSync(file, line + "\n");

  assert.equal(
    read(dir, first.signature).records.split("\n").filter(Boolean).length,
    2,
  );
});

test("記録がすべて削除されたとき、記録は空になる", (t) => {
  const { dir, file, first } = recorded(t);
  fs.rmSync(file);

  assert.deepEqual(read(dir, first.signature), { signature: "", records: "" });
});

test("解析済みの記録を渡すとき、文字列を渡すときと同じ一覧になる", (t) => {
  const { first } = recorded(t);
  const agents = JSON.stringify({
    result: {
      agents: [{ pane_id: "w1:p1", agent_status: "idle", cwd: "/x/project" }],
    },
  });
  const view = (records) => SessionList.sessionView(agents, records, 0);

  assert.deepEqual(
    view(SessionList.recordsByPane(first.records)),
    view(first.records),
  );
});
