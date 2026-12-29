const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { decide } = require("./notification-state.js");

const COMMAND_TIMEOUT_MS = 2000;

const commandOutput = (command, args, options) =>
  execFileSync(command, args, {
    ...options,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    timeout: COMMAND_TIMEOUT_MS,
    killSignal: "SIGKILL",
  });

const currentBranch = (cwd) => {
  try {
    return commandOutput("git", ["branch", "--show-current"], { cwd }).trim();
  } catch {
    return "";
  }
};

const herdrAgentName = (paneId) => {
  try {
    const { result } = JSON.parse(commandOutput("herdr", ["agent", "list"]));
    return result.agents.find((agent) => agent.pane_id === paneId)?.name;
  } catch {
    return undefined;
  }
};

const sessionFile = (sessionId) => {
  const stateHome =
    process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local", "state");
  return path.join(
    stateHome,
    "taruroma-aibar",
    "sessions",
    `${sessionId}.json`,
  );
};

const readState = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};

const writeState = (file, state) => {
  const temporary = `${file}.${process.pid}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  try {
    fs.writeFileSync(temporary, JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
};

const record = (input) => {
  if (
    typeof input.session_id !== "string" ||
    !/^[A-Za-z0-9_-]+$/.test(input.session_id)
  )
    return;

  const file = sessionFile(input.session_id);
  const { action, kind, summary, agentId } = decide(input, readState(file));
  if (action === "delete") fs.rmSync(file, { force: true });
  if (action !== "write") return;

  const paneId =
    (process.env.HERDR_ENV === "1" && process.env.HERDR_PANE_ID) || null;
  writeState(file, {
    kind,
    cwd: input.cwd,
    branch: currentBranch(input.cwd),
    name: (paneId && herdrAgentName(paneId)) || path.basename(input.cwd),
    summary,
    paneId,
    updatedAt: new Date().toISOString(),
    agentId,
  });
};

const chunks = [];
process.stdin.on("data", (chunk) => chunks.push(chunk));
process.stdin.on("error", () => {});
process.stdin.on("end", () => {
  try {
    record(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {}
});
