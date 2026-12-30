const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");

const script = path.join(__dirname, "..", "hooks", "record-session-event.js");

const sandbox = (t) => {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "record-session-event-")),
  );
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const dir = (name) => {
    const full = path.join(root, name);
    fs.mkdirSync(full, { recursive: true });
    return full;
  };
  const home = dir("home");
  const stateHome = dir("state");
  const project = dir("my-project");

  const env = {
    PATH: process.env.PATH,
    HOME: home,
    XDG_STATE_HOME: stateHome,
    GIT_CEILING_DIRECTORIES: root,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    HERDR_ENV: "1",
    HERDR_PANE_ID: "w1:p1",
  };

  const run = (input) => {
    const result = spawnSync(process.execPath, [script], {
      cwd: root,
      env,
      input: JSON.stringify(input),
      encoding: "utf8",
      timeout: 10000,
    });
    assert.equal(result.status, 0, result.stderr);
  };

  const runConcurrently = (inputs) =>
    Promise.all(
      inputs.map(
        (input) =>
          new Promise((resolve, reject) => {
            const child = spawn(process.execPath, [script], {
              cwd: root,
              env,
              stdio: ["pipe", "ignore", "pipe"],
              timeout: 10000,
            });
            const errors = [];
            child.stderr.on("data", (chunk) => errors.push(chunk));
            child.on("error", reject);
            child.on("close", (status) =>
              status === 0
                ? resolve()
                : reject(new Error(Buffer.concat(errors).toString("utf8"))),
            );
            child.stdin.end(JSON.stringify(input));
          }),
      ),
    );

  const eventsFile = path.join(
    stateHome,
    "ryok73-aibar",
    "events",
    "session-1.jsonl",
  );
  const lines = () =>
    fs
      .readFileSync(eventsFile, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));

  const hook = (name, over) =>
    Object.assign(
      { session_id: "session-1", cwd: project, hook_event_name: name },
      over,
    );
  const prompt = (text) => hook("UserPromptSubmit", { prompt: text });
  const bash = (command) =>
    hook("PreToolUse", { tool_name: "Bash", tool_input: { command } });

  return { eventsFile, run, runConcurrently, lines, hook, prompt, bash };
};

test("プロンプトを送信すると、前の依頼の記録が消え、依頼の1行だけになる", (t) => {
  const box = sandbox(t);
  box.run(box.prompt("前の依頼"));
  box.run(box.bash("npm test"));
  box.run(box.prompt("次の依頼"));

  assert.deepEqual(
    box.lines().map(({ event, text }) => ({ event, text })),
    [{ event: "UserPromptSubmit", text: "次の依頼" }],
  );
});

test("複数のツール実行が同時に記録されるとき、すべての行が残る", async (t) => {
  const box = sandbox(t);
  box.run(box.prompt("依頼"));
  const commands = Array.from({ length: 20 }, (_, index) => `echo ${index}`);
  await box.runConcurrently(commands.map((command) => box.bash(command)));

  assert.deepEqual(
    box
      .lines()
      .slice(1)
      .map((line) => line.text)
      .sort(),
    commands.map((command) => `Bash: ${command}`).sort(),
  );
});

test("セッションが終わると、記録を削除する", (t) => {
  const box = sandbox(t);
  box.run(box.prompt("依頼"));
  assert.equal(fs.existsSync(box.eventsFile), true);
  box.run(box.hook("SessionEnd"));

  assert.equal(fs.existsSync(box.eventsFile), false);
});
