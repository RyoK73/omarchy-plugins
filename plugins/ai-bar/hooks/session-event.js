const TEXT_LIMIT = 200;
const TOOL_TEXT_LIMIT = 2000;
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

const truncate = (text, limit = TEXT_LIMIT) =>
  Array.from(text).slice(0, limit).join("");

const headLines = (message) =>
  String(message ?? "")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .slice(0, 2)
    .join("\n");

const questionText = (toolInput) =>
  (toolInput?.questions ?? [])
    .map((item) => item?.question)
    .filter(Boolean)
    .join("\n");

const toolText = ({ tool_name: toolName = "", tool_input: toolInput }) => {
  if (toolName === "AskUserQuestion") return questionText(toolInput);
  const key = TARGET_KEYS.find((name) => typeof toolInput?.[name] === "string");
  return key ? `${toolName}: ${toolInput[key]}` : toolName;
};

const toolFields = (input) => ({
  tool: input.tool_name ?? "",
  text: truncate(toolText(input), TOOL_TEXT_LIMIT),
});

const eventFields = {
  UserPromptSubmit: (input) => ({
    text: truncate(headLines(input.prompt)),
    cwd: input.cwd,
  }),
  PreToolUse: toolFields,
  PermissionRequest: toolFields,
  PostToolUse: toolFields,
  PostToolUseFailure: toolFields,
  SubagentStart: () => ({}),
  Stop: (input) => ({
    text: truncate(headLines(input.last_assistant_message)),
    cwd: input.cwd,
  }),
  StopFailure: (input) => ({
    text: truncate(String(input.error ?? "")),
    cwd: input.cwd,
  }),
  Interrupt: (input) => ({ cwd: input.cwd }),
  SessionEnd: () => ({}),
};

const toRecordLine = (input, { at, paneId, branch }) => {
  const event = input.hook_event_name;
  if (!Object.hasOwn(eventFields, event)) return null;
  return {
    event,
    at,
    paneId,
    agentId: input.agent_id ?? null,
    ...eventFields[event](input),
    ...(branch === undefined ? {} : { branch }),
  };
};

module.exports = { toRecordLine };
