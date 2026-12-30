const test = require("node:test");
const assert = require("node:assert/strict");
const { toRecordLine } = require("../hooks/session-event.js");

const context = { at: "2026-01-10T00:00:00.000Z", paneId: "w1:p1" };

const lineOf = (name, over) =>
  toRecordLine({ hook_event_name: name, ...over }, context);

test("BashのPermissionRequestのとき、ツール名と対象を記録する", () => {
  const line = lineOf("PermissionRequest", {
    tool_name: "Bash",
    tool_input: { command: "git push", description: "push する" },
  });

  assert.deepEqual(line, {
    event: "PermissionRequest",
    ...context,
    agentId: null,
    tool: "Bash",
    text: "Bash: git push",
  });
});

test("サブエージェントのPermissionRequestのとき、agentIdを記録する", () => {
  const line = lineOf("PermissionRequest", {
    agent_id: "sub-1",
    tool_name: "Read",
    tool_input: { file_path: "README.md" },
  });

  assert.equal(line.agentId, "sub-1");
});

test("AskUserQuestionのPermissionRequestのとき、質問の文を記録する", () => {
  const line = lineOf("PermissionRequest", {
    tool_name: "AskUserQuestion",
    tool_input: { questions: [{ question: "どちらにしますか？" }] },
  });

  assert.deepEqual(
    { tool: line.tool, text: line.text },
    { tool: "AskUserQuestion", text: "どちらにしますか？" },
  );
});

test("StopFailureのとき、エラーの内容を記録する", () => {
  const line = lineOf("StopFailure", { error: "rate_limit" });

  assert.deepEqual(
    { event: line.event, text: line.text },
    { event: "StopFailure", text: "rate_limit" },
  );
});

const headCases = [
  ["Stop", "last_assistant_message", "返答"],
  ["UserPromptSubmit", "prompt", "依頼"],
];

for (const [name, key, label] of headCases) {
  test(`${name}の${label}が複数行のとき、空でない先頭2行を記録する`, () => {
    const line = lineOf(name, {
      [key]: "\n1行目\r\n\n   \n2行目\n3行目",
    });

    assert.equal(line.text, "1行目\n2行目");
  });

  test(`${name}の${label}が200コードポイントを超えるとき、先頭の200コードポイントを記録する`, () => {
    const line = lineOf(name, { [key]: "𠮷".repeat(201) });

    assert.equal(line.text, "𠮷".repeat(200));
  });
}
