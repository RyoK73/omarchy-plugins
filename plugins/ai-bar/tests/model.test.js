const test = require("node:test");
const assert = require("node:assert/strict");
const Model = require("../Model.js");

const nowMs = Date.parse("2026-01-10T00:00:00+00:00");
const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;

const after = (ms) => new Date(nowMs + ms).toISOString();
const session = (over) =>
  Object.assign(
    { label: "Session (5-hour)", percent: 0.18, resetsAt: after(hour) },
    over,
  );
const weekly = (over) =>
  Object.assign(
    { label: "Weekly (7-day)", percent: 0.1, resetsAt: after(3 * day) },
    over,
  );
const usageText = (limits, over) =>
  JSON.stringify(Object.assign({ limits, limitsStale: false }, over));

const sessionView = (over) =>
  Model.usageView(usageText([session(over), weekly()]), nowMs).session;
const remainingAfter = (ms) =>
  sessionView({ resetsAt: after(ms) }).remainingText;

test("percentが0.18のとき、18%と表示される", () => {
  assert.equal(sessionView({ percent: 0.18 }).percentText, "18%");
});

test("percentが0と1のとき、0%と100%と表示される", () => {
  assert.equal(sessionView({ percent: 0 }).percentText, "0%");
  assert.equal(sessionView({ percent: 1 }).percentText, "100%");
});

test("percentが0.185のとき、四捨五入して19%と表示される", () => {
  assert.equal(sessionView({ percent: 0.185 }).percentText, "19%");
});

test("percentが1を超えるとき、数値はそのまま表示され、進捗バーは満杯になる", () => {
  const view = sessionView({ percent: 1.2 });
  assert.equal(view.percentText, "120%");
  assert.equal(view.fill, 1);
});

test("リセットまで2時間40分のとき、2h 40mと表示される", () => {
  assert.equal(remainingAfter(2 * hour + 40 * minute), "2h 40m");
});

test("リセットまで5分のとき、5mと表示される", () => {
  assert.equal(remainingAfter(5 * minute), "5m");
});

test("リセットまでちょうど2時間のとき、2h 0mと表示される", () => {
  assert.equal(remainingAfter(2 * hour), "2h 0m");
});

test("リセットまでちょうど24時間のとき、1d 0hと表示される", () => {
  assert.equal(remainingAfter(24 * hour), "1d 0h");
});

test("リセットまで3日23時間のとき、3d 23hと表示される", () => {
  assert.equal(remainingAfter(3 * day + 23 * hour), "3d 23h");
});

test("リセットまで1分未満のとき、0mと表示される", () => {
  assert.equal(remainingAfter(30 * 1000), "0m");
});

test("リセット時刻を過ぎていてデータが未更新のとき、利用率は--、進捗バーは空、残り時間は非表示になる", () => {
  const view = sessionView({ resetsAt: after(-minute) });
  assert.equal(view.percentText, "--");
  assert.equal(view.fill, 0);
  assert.equal(view.remainingText, "");
});

test("ファイルがないかJSONが壊れているとき、両方--で進捗バーは空になり、ウィジェットは消えない", () => {
  for (const text of [null, "", "{ broken"]) {
    const view = Model.usageView(text, nowMs);
    assert.equal(view.session.percentText, "--");
    assert.equal(view.session.fill, 0);
    assert.equal(view.weekly.percentText, "--");
    assert.equal(view.weekly.fill, 0);
    assert.equal(view.opacity, 1);
  }
});

test("片方の制限だけがないとき、ない側だけ--になる", () => {
  const withoutWeekly = Model.usageView(usageText([session()]), nowMs);
  assert.equal(withoutWeekly.session.percentText, "18%");
  assert.equal(withoutWeekly.weekly.percentText, "--");

  const withoutSession = Model.usageView(usageText([weekly()]), nowMs);
  assert.equal(withoutSession.session.percentText, "--");
  assert.equal(withoutSession.weekly.percentText, "10%");
});

test("resetsAtがないか日時として読めないとき、利用率は表示され、残り時間は非表示になる", () => {
  for (const resetsAt of [undefined, "", "not a date"]) {
    const view = sessionView({ resetsAt });
    assert.equal(view.percentText, "18%");
    assert.equal(view.remainingText, "");
  }
});

test("limitsStaleがtrueのとき、値が表示され、不透明度が0.4になる", () => {
  const view = Model.usageView(
    usageText([session(), weekly()], { limitsStale: true }),
    nowMs,
  );
  assert.equal(view.session.percentText, "18%");
  assert.equal(view.weekly.percentText, "10%");
  assert.equal(view.opacity, 0.4);
});

test("利用率が80%以上のとき、警告色になり、79%のときは通常色になる", () => {
  assert.equal(sessionView({ percent: 0.8 }).warning, true);
  assert.equal(sessionView({ percent: 0.79 }).warning, false);
});

test("どの制限も80%未満のとき、15分ごとに更新する", () => {
  const text = usageText([
    session({ percent: 0.79 }),
    weekly({ percent: 0.79 }),
  ]);
  assert.equal(Model.refreshIntervalMs(text, nowMs), 900000);
});

test("いずれかの制限が80%以上のとき、3分ごとに更新する", () => {
  const sessionHigh = usageText([session({ percent: 0.8 }), weekly()]);
  const weeklyHigh = usageText([session(), weekly({ percent: 0.8 })]);
  assert.equal(Model.refreshIntervalMs(sessionHigh, nowMs), 180000);
  assert.equal(Model.refreshIntervalMs(weeklyHigh, nowMs), 180000);
});
