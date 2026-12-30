const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const SessionList = require("../SessionList.js");

const at = (minute) => `2026-01-10T00:0${minute}:00.000Z`;
const now = Date.parse("2026-01-10T01:00:00.000Z");

const event = (name, minute, over) =>
  Object.assign(
    { event: name, at: at(minute), paneId: "w1:p1", agentId: null },
    over,
  );

const prompt = event("UserPromptSubmit", 1, { text: "依頼の冒頭" });
const bashPush = { tool: "Bash", text: "Bash: git push" };
const permission = event("PermissionRequest", 2, bashPush);

const itemOf = (t, status, events) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "session-state-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(dir, "a.jsonl"),
    events.map((line) => JSON.stringify(line) + "\n").join(""),
  );
  const [command, ...args] = SessionList.readCommand(dir);
  const agentList = JSON.stringify({
    result: { agents: [{ pane_id: "w1:p1", agent_status: status }] },
  });
  const view = SessionList.sessionView(
    agentList,
    execFileSync(command, args, { encoding: "utf8" }),
    now,
  );
  const { state, body, sinceMs } = view.items[0];
  return { state, body, sinceMs };
};

const resolved = { state: "approval", body: "", sinceMs: null };
const pending = {
  state: "approval",
  body: "Bash: git push",
  sinceMs: Date.parse(at(2)),
};

for (const completion of ["PostToolUse", "PostToolUseFailure"]) {
  test(`承認の確認のあと同じagentId、ツール、対象の${completion}があるとき、その確認は本文と経過時間に使わない`, (t) => {
    const item = itemOf(t, "blocked", [
      prompt,
      permission,
      event(completion, 3, bashPush),
    ]);

    assert.deepEqual(item, resolved);
  });

  test(`メインの確認のあとサブエージェントの同じツールの${completion}があるとき、メインの確認は承認待ちのまま残る`, (t) => {
    const item = itemOf(t, "blocked", [
      prompt,
      permission,
      event(completion, 3, { ...bashPush, agentId: "sub-1" }),
    ]);

    assert.deepEqual(item, pending);
  });

  test(`メインの確認のあと別のツールの${completion}があるとき、メインの確認は承認待ちのまま残る`, (t) => {
    const item = itemOf(t, "blocked", [
      prompt,
      permission,
      event(completion, 3, { tool: "Read", text: "Read: README.md" }),
    ]);

    assert.deepEqual(item, pending);
  });
}

for (const end of ["Stop", "StopFailure", "Interrupt"]) {
  test(`メインの確認のあとメインの${end}があるとき、その確認は本文と経過時間に使わない`, (t) => {
    const item = itemOf(t, "blocked", [
      prompt,
      permission,
      event(end, 3, { text: "終了" }),
    ]);

    assert.deepEqual(item, resolved);
  });
}

const stop = event("Stop", 3, { text: "返答の冒頭" });

test("Stopのあとメインのツール実行があるとき、その終了は取り消され、本文は依頼の冒頭になる", (t) => {
  const item = itemOf(t, "idle", [
    prompt,
    stop,
    event("PreToolUse", 4, bashPush),
  ]);

  assert.deepEqual(item, {
    state: "ready",
    body: "依頼の冒頭",
    sinceMs: null,
  });
});

test("Stopのあとサブエージェントのツール実行だけがあるとき、指示待ちの本文は返答の冒頭で、起点は終了した時刻になる", (t) => {
  const item = itemOf(t, "idle", [
    prompt,
    stop,
    event("PreToolUse", 4, { ...bashPush, agentId: "sub-1" }),
    event("PostToolUse", 5, { ...bashPush, agentId: "sub-1" }),
  ]);

  assert.deepEqual(item, {
    state: "ready",
    body: "返答の冒頭",
    sinceMs: Date.parse(at(3)),
  });
});

for (const status of ["idle", "done"]) {
  test(`StopFailureで終了して${status}のとき、エラーと表示し、本文はエラーの内容になる`, (t) => {
    const item = itemOf(t, status, [
      prompt,
      event("StopFailure", 3, { text: "rate_limit" }),
    ]);

    assert.deepEqual(item, {
      state: "error",
      body: "rate_limit",
      sinceMs: Date.parse(at(3)),
    });
  });

  test(`Interruptで終了して${status}のとき、指示待ちと表示し、本文は依頼の冒頭になる`, (t) => {
    const item = itemOf(t, status, [prompt, event("Interrupt", 3)]);

    assert.deepEqual(item, {
      state: "ready",
      body: "依頼の冒頭",
      sinceMs: Date.parse(at(3)),
    });
  });
}
