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

const viewOf = (t, statuses, files) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "session-state-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, events] of Object.entries(files)) {
    fs.writeFileSync(
      path.join(dir, name),
      events.map((line) => JSON.stringify(line) + "\n").join(""),
    );
  }
  const [command, ...args] = SessionList.readCommand(dir);
  const agentList = JSON.stringify({
    result: {
      agents: Object.entries(statuses).map(([pane_id, agent_status]) => ({
        pane_id,
        agent_status,
      })),
    },
  });
  return SessionList.sessionView(
    agentList,
    execFileSync(command, args, { encoding: "utf8" }),
    now,
  );
};

const older = [event("Stop", 1, { text: "古い返答" })];
const newer = [event("Stop", 2, { text: "新しい返答" })];

for (const [readOrder, files] of [
  ["先", { "a.jsonl": newer, "b.jsonl": older }],
  ["後", { "a.jsonl": older, "b.jsonl": newer }],
]) {
  test(`同じpaneIdの記録が2つあり新しい記録を${readOrder}に読むとき、新しい記録を使う`, (t) => {
    const view = viewOf(t, { "w1:p1": "idle" }, files);

    assert.equal(view.items[0].body, "新しい返答");
  });
}

test("AskUserQuestionがPreToolUse、PermissionRequestの順に報告されたとき、起点はPreToolUseの時刻になる", (t) => {
  const question = { tool: "AskUserQuestion", text: "どちらにしますか" };
  const item = itemOf(t, "blocked", [
    prompt,
    event("PreToolUse", 2, question),
    event("PermissionRequest", 3, question),
  ]);

  assert.deepEqual(item, {
    state: "question",
    body: "どちらにしますか",
    sinceMs: Date.parse(at(2)),
  });
});

test("確認のあと同じagentIdと同じツールで対象が違うPostToolUseがあるとき、その確認は承認待ちのまま残る", (t) => {
  const item = itemOf(t, "blocked", [
    prompt,
    permission,
    event("PostToolUse", 3, { tool: "Bash", text: "Bash: git status" }),
  ]);

  assert.deepEqual(item, pending);
});

const sessionOf = (paneId, name, minute, over) => [
  event(name, minute, { ...over, paneId }),
];

for (const [label, status, record] of [
  ["承認待ち", "blocked", sessionOf("w1:p1", "PermissionRequest", 2, bashPush)],
  [
    "エラー",
    "idle",
    sessionOf("w1:p1", "StopFailure", 2, { text: "rate_limit" }),
  ],
]) {
  test(`${label}の行があるとき、件数は警告になる`, (t) => {
    const view = viewOf(t, { "w1:p1": status }, { "a.jsonl": record });

    assert.equal(view.countWarning, true);
  });
}

test("質問待ち、指示待ち、実行中の行だけがあるとき、件数は警告にならない", (t) => {
  const view = viewOf(
    t,
    { "w1:p1": "blocked", "w1:p2": "idle", "w1:p3": "working" },
    {
      "a.jsonl": sessionOf("w1:p1", "PreToolUse", 2, {
        tool: "AskUserQuestion",
        text: "どちらにしますか",
      }),
    },
  );

  assert.equal(view.countWarning, false);
});

test("エラーより新しい質問待ちがあるとき、エラーを上に並べる", (t) => {
  const view = viewOf(
    t,
    { "w1:p1": "blocked", "w1:p2": "idle" },
    {
      "a.jsonl": sessionOf("w1:p1", "PreToolUse", 3, {
        tool: "AskUserQuestion",
        text: "どちらにしますか",
      }),
      "b.jsonl": sessionOf("w1:p2", "StopFailure", 2, { text: "rate_limit" }),
    },
  );

  assert.deepEqual(
    view.items.map((item) => item.state),
    ["error", "question"],
  );
});

test("同じ色のセッションが2つあるとき、起点が新しい方を上に並べる", (t) => {
  const view = viewOf(
    t,
    { "w1:p1": "blocked", "w1:p2": "idle" },
    {
      "a.jsonl": sessionOf("w1:p1", "PermissionRequest", 2, bashPush),
      "b.jsonl": sessionOf("w1:p2", "StopFailure", 3, { text: "rate_limit" }),
    },
  );

  assert.deepEqual(
    view.items.map((item) => item.paneId),
    ["w1:p2", "w1:p1"],
  );
});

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

test("Stopのあとメインのツール実行があるとき、その終了は取り消され、本文は表示しない", (t) => {
  const item = itemOf(t, "idle", [
    prompt,
    stop,
    event("PostToolUse", 4, bashPush),
  ]);

  assert.deepEqual(item, {
    state: "ready",
    body: "",
    sinceMs: null,
  });
});

test("実行中のとき、本文は表示せず、起点は依頼の時刻になる", (t) => {
  const item = itemOf(t, "working", [
    prompt,
    event("PreToolUse", 2, bashPush),
    permission,
  ]);

  assert.deepEqual(item, {
    state: "running",
    body: "",
    sinceMs: Date.parse(at(1)),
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

  test(`Interruptで終了して${status}のとき、指示待ちと表示し、本文は表示しない`, (t) => {
    const item = itemOf(t, status, [prompt, event("Interrupt", 3)]);

    assert.deepEqual(item, {
      state: "ready",
      body: "",
      sinceMs: Date.parse(at(3)),
    });
  });
}
