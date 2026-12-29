const test = require("node:test");
const assert = require("node:assert/strict");

const decide = (input, current) =>
  require("../hooks/notification-state.js").decide(input, current);

const hook = (name, over) =>
  Object.assign(
    { session_id: "session-1", cwd: "/work/project", hook_event_name: name },
    over,
  );
const state = (over) =>
  Object.assign(
    { kind: "waiting", summary: "Bash: npm test", agentId: null },
    over,
  );
const question = "どちらの方式にしますか？";
const askUserQuestion = {
  tool_name: "AskUserQuestion",
  tool_input: { questions: [{ question, header: "方式", options: [] }] },
};
const toolFinishedEvents = ["PostToolUse", "PostToolUseFailure"];
const finishTool = (event, current, over) =>
  decide(
    hook(
      event,
      Object.assign(
        { tool_name: "Bash", tool_input: { command: "npm test" } },
        over,
      ),
    ),
    current,
  );

test("PermissionRequestのとき、waitingを記録し、要約はツール名と対象になる", () => {
  const targets = [
    ["Bash", { command: "npm test" }, "npm test"],
    ["Edit", { file_path: "/work/project/index.js" }, "/work/project/index.js"],
  ];
  for (const [tool_name, tool_input, target] of targets) {
    const result = decide(
      hook("PermissionRequest", { tool_name, tool_input }),
      null,
    );
    assert.equal(result.action, "write");
    assert.equal(result.kind, "waiting");
    assert.equal(result.agentId, null);
    assert.ok(result.summary.includes(tool_name), result.summary);
    assert.ok(result.summary.includes(target), result.summary);
  }
});

test("AskUserQuestionのPermissionRequestのとき、waitingを記録し、要約は質問文になる", () => {
  const result = decide(hook("PermissionRequest", askUserQuestion), null);
  assert.equal(result.action, "write");
  assert.equal(result.kind, "waiting");
  assert.equal(result.summary, question);
});

test("PreToolUseのAskUserQuestionのとき、waitingを記録し、要約は質問文になる", () => {
  assert.deepEqual(decide(hook("PreToolUse", askUserQuestion), null), {
    action: "write",
    kind: "waiting",
    summary: question,
    agentId: null,
  });
});

test("AskUserQuestion以外のPreToolUseのとき、何も変えない", () => {
  const input = hook("PreToolUse", {
    tool_name: "Bash",
    tool_input: { command: "npm test" },
  });
  assert.deepEqual(decide(input, state()), { action: "keep" });
  assert.deepEqual(decide(input, null), { action: "keep" });
});

test("Stopのとき、doneを記録し、要約は最後の返答の空でない先頭2行(最大200文字)になる", () => {
  const reply =
    "\n実装が終わりました。\n\nテストはすべて通ります。\n3行目は含めません。";
  assert.deepEqual(
    decide(hook("Stop", { last_assistant_message: reply }), null),
    {
      action: "write",
      kind: "done",
      summary: "実装が終わりました。\nテストはすべて通ります。",
      agentId: null,
    },
  );

  const long = decide(
    hook("Stop", { last_assistant_message: "あ".repeat(250) }),
    null,
  );
  assert.equal(long.summary, "あ".repeat(200));
});

test("StopFailureのとき、errorを記録し、要約はエラーの種類になる", () => {
  assert.deepEqual(decide(hook("StopFailure", { error: "rate_limit" }), null), {
    action: "write",
    kind: "error",
    summary: "rate_limit",
    agentId: null,
  });
});

test("UserPromptSubmitのとき、そのセッションの通知を削除する", () => {
  for (const kind of ["waiting", "done", "error"]) {
    assert.deepEqual(decide(hook("UserPromptSubmit"), state({ kind })), {
      action: "delete",
    });
  }
});

test("waitingの状態で、ツールの実行が終わる(成功・失敗)とき、削除する", () => {
  for (const event of toolFinishedEvents) {
    assert.deepEqual(finishTool(event, state()), { action: "delete" });
    assert.deepEqual(
      finishTool(event, state({ agentId: "agent-1" }), { agent_id: "agent-1" }),
      { action: "delete" },
    );
  }
});

test("doneかerrorの状態で、ツールの実行が終わるとき、残す", () => {
  for (const event of toolFinishedEvents) {
    for (const kind of ["done", "error"]) {
      assert.deepEqual(finishTool(event, state({ kind })), { action: "keep" });
    }
  }
});

test("InterruptかSessionEndのとき、削除する", () => {
  for (const event of ["Interrupt", "SessionEnd"]) {
    for (const kind of ["waiting", "done", "error"]) {
      assert.deepEqual(decide(hook(event), state({ kind })), {
        action: "delete",
      });
    }
  }
});

test("サブエージェントの許可待ちのとき、親セッションのwaitingとして記録する", () => {
  const input = hook("PermissionRequest", {
    agent_id: "agent-1",
    tool_name: "Bash",
    tool_input: { command: "npm test" },
  });
  const result = decide(input, null);
  assert.equal(result.action, "write");
  assert.equal(result.kind, "waiting");
  assert.equal(result.agentId, "agent-1");
});

test("waitingを記録した主体とは別のエージェントのツール実行が終わるとき、残す", () => {
  for (const event of toolFinishedEvents) {
    assert.deepEqual(finishTool(event, state(), { agent_id: "agent-1" }), {
      action: "keep",
    });
    assert.deepEqual(finishTool(event, state({ agentId: "agent-1" })), {
      action: "keep",
    });
    assert.deepEqual(
      finishTool(event, state({ agentId: "agent-1" }), { agent_id: "agent-2" }),
      { action: "keep" },
    );
  }
});

test("サブエージェントが停止するとき、何も変えない", () => {
  const input = hook("SubagentStop", {
    agent_id: "agent-1",
    last_assistant_message: "終わりました。",
  });
  for (const current of [
    null,
    state(),
    state({ agentId: "agent-1" }),
    state({ kind: "done" }),
  ]) {
    assert.deepEqual(decide(input, current), { action: "keep" });
  }
});

test("返答が空か、入力にlast_assistant_messageがないとき、要約は空で記録する", () => {
  for (const over of [{ last_assistant_message: "" }, {}]) {
    assert.deepEqual(decide(hook("Stop", over), null), {
      action: "write",
      kind: "done",
      summary: "",
      agentId: null,
    });
  }
});
