const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { toRecordLine } = require("./session-event.js");

const COMMAND_TIMEOUT_MS = 2000;
const BRANCH_EVENTS = ["UserPromptSubmit", "Stop", "StopFailure", "Interrupt"];

const currentBranch = (cwd) => {
  try {
    return execFileSync("git", ["branch", "--show-current"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: COMMAND_TIMEOUT_MS,
      killSignal: "SIGKILL",
    }).trim();
  } catch {
    return "";
  }
};

const eventsFile = (sessionId) => {
  const stateHome =
    process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local", "state");
  return path.join(stateHome, "ryok73-aibar", "events", `${sessionId}.jsonl`);
};

const replaceFile = (file, text) => {
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, text, { mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
};

// Parallel tools run their hooks at the same time, so each line goes out in a single O_APPEND write.
const appendLine = (file, text) => {
  const descriptor = fs.openSync(file, "a", 0o600);
  try {
    fs.writeSync(descriptor, Buffer.from(text, "utf8"));
  } finally {
    fs.closeSync(descriptor);
  }
};

const record = (input) => {
  if (
    typeof input.session_id !== "string" ||
    !/^[A-Za-z0-9_-]+$/.test(input.session_id)
  )
    return;

  const line = toRecordLine(input, {
    at: new Date().toISOString(),
    paneId:
      (process.env.HERDR_ENV === "1" && process.env.HERDR_PANE_ID) || null,
    branch: BRANCH_EVENTS.includes(input.hook_event_name)
      ? currentBranch(input.cwd)
      : undefined,
  });
  if (!line) return;

  const file = eventsFile(input.session_id);
  if (line.event === "SessionEnd") {
    fs.rmSync(file, { force: true });
    return;
  }

  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const text = `${JSON.stringify(line)}\n`;
  if (line.event === "UserPromptSubmit") replaceFile(file, text);
  else appendLine(file, text);
};

const chunks = [];
process.stdin.on("data", (chunk) => chunks.push(chunk));
process.stdin.on("error", () => {});
process.stdin.on("end", () => {
  try {
    record(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {}
});
