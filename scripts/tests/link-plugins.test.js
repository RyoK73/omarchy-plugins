const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const repoRoot = path.resolve(__dirname, "../..");
const pluginsSource = path.join(repoRoot, "plugins");
const sharedId = "ryok73.shared";

const manifestLinks = fs.readdirSync(pluginsSource).flatMap((name) => {
  const sourceDir = path.join(pluginsSource, name);
  const manifest = path.join(sourceDir, "manifest.json");
  if (!fs.existsSync(manifest)) return [];
  return [{ id: JSON.parse(fs.readFileSync(manifest, "utf8")).id, sourceDir }];
});
const expectedLinks = [
  ...manifestLinks,
  { id: sharedId, sourceDir: path.join(pluginsSource, sharedId) },
];

const makePluginsDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "link-plugins-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

const linkPlugins = (pluginsDir) => {
  const result = spawnSync("bash", [path.join(repoRoot, "scripts/link-plugins.sh")], {
    env: { ...process.env, OMARCHY_PLUGINS_DIR: pluginsDir },
    input: "",
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return result;
};

const linkTarget = (link) =>
  fs.lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink() ? fs.readlinkSync(link) : null;

test("空のディレクトリに対して実行する -> 各プラグインと ryok73.shared がリンクされる", (t) => {
  const pluginsDir = makePluginsDir(t);

  linkPlugins(pluginsDir);

  const actual = expectedLinks.map(({ id }) => [id, linkTarget(path.join(pluginsDir, id))]);
  assert.deepEqual(actual, expectedLinks.map(({ id, sourceDir }) => [id, sourceDir]));
});

test("続けてもう一度実行する -> ryok73.shared を含めて、リンク済みと表示する", (t) => {
  const pluginsDir = makePluginsDir(t);
  linkPlugins(pluginsDir);

  const { stdout } = linkPlugins(pluginsDir);

  const reported = [...stdout.matchAll(/^ok:\s+(\S+) \(already linked\)$/gm)].map((match) => match[1]);
  assert.deepEqual(reported.sort(), expectedLinks.map(({ id }) => id).sort());
});

test("ryok73.shared という通常のディレクトリがある -> 上書きせずに警告する", (t) => {
  const pluginsDir = makePluginsDir(t);
  const existing = path.join(pluginsDir, sharedId);
  fs.mkdirSync(existing);
  fs.writeFileSync(path.join(existing, "keep.txt"), "keep");

  const { stderr } = linkPlugins(pluginsDir);

  assert.ok(fs.lstatSync(existing).isDirectory());
  assert.deepEqual(fs.readdirSync(existing), ["keep.txt"]);
  assert.equal(fs.readFileSync(path.join(existing, "keep.txt"), "utf8"), "keep");
  assert.ok(stderr.includes(`warn: ${existing} already exists`), `stderr: ${JSON.stringify(stderr)}`);
});
