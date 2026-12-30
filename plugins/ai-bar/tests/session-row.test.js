const test = require("node:test");
const assert = require("node:assert/strict");
const { toRecordLine } = require("../hooks/session-event.js");
const SessionList = require("../SessionList.js");

const now = Date.parse("2026-01-10T01:00:00.000Z");

const agentList = (status) =>
  JSON.stringify({
    result: {
      agents: [{ pane_id: "w1:p1", agent_status: status, cwd: "/x/project" }],
    },
  });

const records = (...events) =>
  "\x1e" +
  events
    .map((event) =>
      JSON.stringify({
        at: "2026-01-10T00:00:00.000Z",
        paneId: "w1:p1",
        agentId: null,
        ...event,
      }),
    )
    .join("\n");

const itemOf = (status, ...events) =>
  SessionList.sessionView(agentList(status), records(...events), now).items[0];

test("ツールの対象が2000コードポイントを超えるとき、先頭の2000コードポイントを記録する", () => {
  const line = toRecordLine(
    {
      hook_event_name: "PermissionRequest",
      tool_name: "Bash",
      tool_input: { command: "😀".repeat(3000) },
    },
    { at: "2026-01-10T00:00:00.000Z", paneId: "w1:p1" },
  );

  assert.equal(Array.from(line.text).length, 2000);
});

test("承認待ちのとき、ツール名と対象を分けて返す", () => {
  const { tool, target } = itemOf("blocked", {
    event: "PermissionRequest",
    tool: "Bash",
    text: "Bash: git fetch &&\n  git push",
  });

  assert.deepEqual(
    { tool, target },
    { tool: "Bash", target: "git fetch &&\n  git push" },
  );
});

test("対象のないツールの承認待ちのとき、対象は空になる", () => {
  const { tool, target } = itemOf("blocked", {
    event: "PermissionRequest",
    tool: "mcp__x__y",
    text: "mcp__x__y",
  });

  assert.deepEqual({ tool, target }, { tool: "mcp__x__y", target: "" });
});

test("依頼の記録にブランチがあるとき、行のブランチになる", () => {
  const item = itemOf("working", {
    event: "UserPromptSubmit",
    text: "依頼",
    branch: "lint-setup",
  });

  assert.equal(item.branch, "lint-setup");
});

test("テーマにblueがあるとき、実行中の色はその値になる", () => {
  assert.equal(
    SessionList.runningColor('accent = "#ff9f0a"\nblue = "#123456"\n'),
    "#123456",
  );
});

test("テーマを読めないとき、実行中の色は固定の青になる", () => {
  assert.equal(SessionList.runningColor(""), "#8fb8de");
});
