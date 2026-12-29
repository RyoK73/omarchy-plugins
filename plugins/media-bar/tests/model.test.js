const test = require("node:test");
const assert = require("node:assert/strict");
const Model = require("../Model.js");

const player = (over) =>
  Object.assign({ trackTitle: "", trackArtist: "", isPlaying: false }, over);

test("再生中のプレイヤーがあるとき、再生中のものが選ばれる", () => {
  const paused = player({ trackTitle: "A" });
  const playing = player({ trackTitle: "B", isPlaying: true });
  assert.equal(Model.pickActivePlayer([paused, playing]), playing);
});

test("再生中のプレイヤーがないとき、曲情報を持つ先頭のものが選ばれる", () => {
  const empty = player({});
  const paused = player({ trackTitle: "A" });
  assert.equal(Model.pickActivePlayer([empty, paused]), paused);
});

test("曲情報を持つプレイヤーがないとき、nullが返る", () => {
  assert.equal(Model.pickActivePlayer([player({})]), null);
  assert.equal(Model.pickActivePlayer([]), null);
  assert.equal(Model.pickActivePlayer(null), null);
});

test("曲名とアーティストがあるとき、中黒でつないだ表示になる", () => {
  assert.equal(Model.nowPlayingLabel("曲", "歌手"), "曲  ·  歌手");
});

test("アーティストがないとき、曲名だけが表示される", () => {
  assert.equal(Model.nowPlayingLabel("曲", ""), "曲");
});

test("音量を上げるとき、5%刻みで増え、100%を超えない", () => {
  assert.equal(Model.stepVolume(0.5, 1), 0.55);
  assert.equal(Model.stepVolume(0.98, 1), 1);
});

test("音量を下げるとき、5%刻みで減り、0%を下回らない", () => {
  assert.equal(Model.stepVolume(0.5, -1), 0.45);
  assert.equal(Model.stepVolume(0.02, -1), 0);
});

test("音量の小数誤差があっても、5%刻みの値に丸められる", () => {
  assert.equal(Model.stepVolume(0.15000000000000002, 1), 0.2);
});

test("音量をパーセント表示にするとき、整数に丸められる", () => {
  assert.equal(Model.volumePercent(0.555), 56);
  assert.equal(Model.volumePercent(undefined), 0);
});

test("ミュート中のとき、音量アイコンがミュート用になる", () => {
  assert.equal(Model.volumeGlyph(80, true), Model.glyphMuted);
});

test("音量が0のとき、音量アイコンがミュート用になる", () => {
  assert.equal(Model.volumeGlyph(0, false), Model.glyphMuted);
});

test("音量が大きいほど、音量アイコンが段階的に変わる", () => {
  assert.equal(Model.volumeGlyph(20, false), Model.glyphLow);
  assert.equal(Model.volumeGlyph(50, false), Model.glyphMedium);
  assert.equal(Model.volumeGlyph(90, false), Model.glyphHigh);
});
