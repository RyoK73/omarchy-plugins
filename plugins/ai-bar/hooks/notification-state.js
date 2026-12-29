const SUMMARY_LIMIT = 200;
const TARGET_KEYS = [
  "command",
  "file_path",
  "notebook_path",
  "path",
  "url",
  "query",
  "pattern",
  "description",
];

const truncate = (text) => Array.from(text).slice(0, SUMMARY_LIMIT).join("");

const questionText = (toolInput) =>
  (toolInput?.questions ?? [])
    .map((item) => item?.question)
    .filter(Boolean)
    .join("\n");

const permissionSummary = ({
  tool_name: toolName = "",
  tool_input: toolInput,
}) => {
  if (toolName === "AskUserQuestion") return questionText(toolInput);
  const key = TARGET_KEYS.find((name) => typeof toolInput?.[name] === "string");
  return key ? `${toolName}: ${toolInput[key]}` : toolName;
};

const replySummary = (message) =>
  String(message ?? "")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .slice(0, 2)
    .join("\n");

const write = (kind, summary, input) => ({
  action: "write",
  kind,
  summary: truncate(summary),
  agentId: input.agent_id ?? null,
});

const decide = (input, current) => {
  switch (input.hook_event_name) {
    case "PermissionRequest":
      return write("waiting", permissionSummary(input), input);
    case "PreToolUse":
      return input.tool_name === "AskUserQuestion"
        ? write("waiting", questionText(input.tool_input), input)
        : { action: "keep" };
    case "Stop":
      return write("done", replySummary(input.last_assistant_message), input);
    case "StopFailure":
      return write("error", String(input.error ?? ""), input);
    case "PostToolUse":
    case "PostToolUseFailure":
      return current?.kind === "waiting" &&
        (current.agentId ?? null) === (input.agent_id ?? null)
        ? { action: "delete" }
        : { action: "keep" };
    case "UserPromptSubmit":
    case "Interrupt":
    case "SessionEnd":
      return { action: "delete" };
    default:
      return { action: "keep" };
  }
};

module.exports = { decide };
