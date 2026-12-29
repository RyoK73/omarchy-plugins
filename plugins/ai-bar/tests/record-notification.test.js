const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const script = path.join(__dirname, "..", "hooks", "record-notification.js");

const sandbox = (t) => {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "record-notification-")),
  );
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const dir = (name) => {
    const full = path.join(root, name);
    fs.mkdirSync(full, { recursive: true });
    return full;
  };
  const bin = dir("bin");
  const home = dir("home");
  const stateHome = dir("state");
  const project = dir("my-project");

  const fakeHerdr = (body) =>
    fs.writeFileSync(path.join(bin, "herdr"), `#!/bin/sh\n${body}\n`, {
      mode: 0o755,
    });
  const herdrAgents = (agents) => {
    const list = path.join(root, "agents.json");
    fs.writeFileSync(list, JSON.stringify({ result: { agents } }));
    fakeHerdr(`[ "$1 $2" = "agent list" ] || exit 1\nexec cat '${list}'`);
  };
  const herdrFails = () => fakeHerdr("exit 1");
  herdrFails();

  const env = {
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
    HOME: home,
    XDG_STATE_HOME: stateHome,
    GIT_CEILING_DIRECTORIES: root,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
  };
  const insideHerdr = { HERDR_ENV: "1", HERDR_PANE_ID: "w1:p1" };

  const run = (input, over) => {
    const result = spawnSync(process.execPath, [script], {
      cwd: root,
      env: Object.assign({}, env, over),
      input: typeof input === "string" ? input : JSON.stringify(input),
      encoding: "utf8",
      timeout: 10000,
    });
    assert.equal(result.status, 0, result.stderr);
  };

  const sessionsDir = path.join(stateHome, "taruroma-aibar", "sessions");
  const stateFile = path.join(sessionsDir, "session-1.json");
  const read = (file = stateFile) => JSON.parse(fs.readFileSync(file, "utf8"));
  const seed = (over) => {
    fs.mkdirSync(sessionsDir, { recursive: true });
    fs.writeFileSync(
      stateFile,
      JSON.stringify(
        Object.assign({ kind: "waiting", summary: "", agentId: null }, over),
      ),
    );
  };
  const entries = () => fs.readdirSync(root, { recursive: true }).sort();

  const hook = (name, over) =>
    Object.assign(
      { session_id: "session-1", cwd: project, hook_event_name: name },
      over,
    );
  const stop = (message, over) =>
    hook("Stop", Object.assign({ last_assistant_message: message }, over));

  return {
    root,
    home,
    project,
    sessionsDir,
    stateFile,
    env,
    insideHerdr,
    herdrAgents,
    herdrFails,
    dir,
    run,
    read,
    seed,
    entries,
    hook,
    stop,
  };
};

test("通知を記録するとき、決められた項目を状態ファイルに書き、一時ファイルを残さない", (t) => {
  const box = sandbox(t);
  const startedAt = Date.now();
  box.run(box.stop("終わりました。"));

  const { updatedAt, ...rest } = box.read();
  assert.deepEqual(rest, {
    kind: "done",
    cwd: box.project,
    branch: "",
    name: "my-project",
    summary: "終わりました。",
    paneId: null,
    agentId: null,
  });
  assert.match(updatedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  assert.ok(
    Date.parse(updatedAt) >= startedAt - 1000 &&
      Date.parse(updatedAt) <= Date.now() + 1000,
    updatedAt,
  );
  assert.deepEqual(fs.readdirSync(box.sessionsDir), ["session-1.json"]);
});

test("通知を記録するとき、所有者だけが読める権限で保存する", (t) => {
  const box = sandbox(t);
  box.run(box.stop("終わりました。"));

  assert.equal(fs.statSync(box.sessionsDir).mode & 0o777, 0o700);
  assert.equal(fs.statSync(box.stateFile).mode & 0o777, 0o600);
});

test("保存先を作れないとき、何も書かず、終了コード0になる", (t) => {
  const box = sandbox(t);
  fs.writeFileSync(path.join(box.env.XDG_STATE_HOME, "taruroma-aibar"), "");
  const before = box.entries();
  box.run(box.stop("終わりました。"));

  assert.deepEqual(box.entries(), before);
});

test("XDG_STATE_HOMEがないとき、HOMEの.local/stateの下に記録する", (t) => {
  const box = sandbox(t);
  box.run(box.stop("終わりました。"), { XDG_STATE_HOME: undefined });

  const file = path.join(
    box.home,
    ".local",
    "state",
    "taruroma-aibar",
    "sessions",
    "session-1.json",
  );
  assert.equal(box.read(file).kind, "done");
});

test("同じセッションの2件目の通知は、1件目を上書きする", (t) => {
  const box = sandbox(t);
  box.run(
    box.hook("PermissionRequest", {
      tool_name: "Bash",
      tool_input: { command: "npm test" },
    }),
  );
  box.run(box.stop("終わりました。"));

  assert.equal(box.read().kind, "done");
  assert.equal(box.read().summary, "終わりました。");
  assert.deepEqual(fs.readdirSync(box.sessionsDir), ["session-1.json"]);
});

test("UserPromptSubmitのとき、そのセッションの状態ファイルを削除する", (t) => {
  const box = sandbox(t);
  box.seed();
  box.run(box.hook("UserPromptSubmit"));

  assert.equal(fs.existsSync(box.stateFile), false);
});

test("waitingの状態で、ツールの実行が終わるとき、状態ファイルを削除する", (t) => {
  const box = sandbox(t);
  box.seed({ kind: "waiting" });
  box.run(box.hook("PostToolUse", { tool_name: "Bash" }));

  assert.equal(fs.existsSync(box.stateFile), false);
});

test("doneの状態で、ツールの実行が終わるとき、状態ファイルを残す", (t) => {
  const box = sandbox(t);
  box.seed({ kind: "done" });
  box.run(box.hook("PostToolUse", { tool_name: "Bash" }));

  assert.equal(box.read().kind, "done");
});

test("herdrの外のとき、paneIdはnullで、名前はディレクトリ名になる", (t) => {
  const box = sandbox(t);
  box.herdrAgents([{ pane_id: "w1:p1", name: "reviewer" }]);
  box.run(box.stop("終わりました。"));

  assert.equal(box.read().paneId, null);
  assert.equal(box.read().name, "my-project");
});

test("herdrの中のとき、名前は同じpaneのagent名になり、paneIdを記録する", (t) => {
  const box = sandbox(t);
  box.herdrAgents([
    { pane_id: "w1:p2", name: "other" },
    { pane_id: "w1:p1", name: "reviewer" },
  ]);
  box.run(box.stop("終わりました。"), box.insideHerdr);

  assert.equal(box.read().name, "reviewer");
  assert.equal(box.read().paneId, "w1:p1");
});

test("herdrの中でagent名がないか、herdrの呼び出しに失敗するとき、名前はディレクトリ名になり、paneIdは残る", (t) => {
  const box = sandbox(t);
  const cases = [
    () =>
      box.herdrAgents([
        { pane_id: "w1:p2", name: "other" },
        { pane_id: "w1:p1" },
      ]),
    () => box.herdrFails(),
  ];
  for (const arrange of cases) {
    arrange();
    box.run(box.stop("終わりました。"), box.insideHerdr);
    assert.equal(box.read().name, "my-project");
    assert.equal(box.read().paneId, "w1:p1");
    fs.rmSync(box.stateFile);
  }
});

test("gitの管理下のディレクトリのとき、現在のブランチを記録する", (t) => {
  const box = sandbox(t);
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: box.project,
      env: box.env,
      stdio: "ignore",
    });
  git("init", "-b", "feature/notify");
  git(
    "-c",
    "user.name=test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "--allow-empty",
    "-m",
    "init",
  );
  box.run(box.stop("終わりました。"));

  assert.equal(box.read().branch, "feature/notify");
});

test("gitの管理外のディレクトリのとき、ブランチは空になる", (t) => {
  const box = sandbox(t);
  box.run(box.stop("終わりました。"));

  assert.equal(box.read().branch, "");
});

test("壊れた入力JSONか、session_idがないとき、何も書かず、終了コード0になる", (t) => {
  const box = sandbox(t);
  const before = box.entries();
  for (const input of [
    "",
    "{ broken",
    "null",
    box.stop("終わりました。", { session_id: undefined }),
  ]) {
    box.run(input);
  }

  assert.deepEqual(box.entries(), before);
});

test("session_idに/などが含まれるとき、何も書かず、終了コード0になる", (t) => {
  const box = sandbox(t);
  const before = box.entries();
  for (const session_id of ["a/b", "../../escape", "..", "a.b", ""]) {
    box.run(box.stop("終わりました。", { session_id }));
  }

  assert.deepEqual(box.entries(), before);
});
