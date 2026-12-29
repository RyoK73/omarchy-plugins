var sessionLabel = "Session (5-hour)";
var weeklyLabel = "Weekly (7-day)";
var warningPercent = 80;
var normalRefreshMs = 15 * 60 * 1000;
var nearLimitRefreshMs = 3 * 60 * 1000;
var staleOpacity = 0.4;

function parseUsage(text) {
  try {
    return JSON.parse(text) || {};
  } catch (e) {
    return {};
  }
}

function findLimit(usage, label) {
  var limits = Array.isArray(usage.limits) ? usage.limits : [];
  for (var i = 0; i < limits.length; i++) {
    if (limits[i] && limits[i].label === label) return limits[i];
  }
  return null;
}

function formatRemaining(ms) {
  var minutes = Math.floor(ms / 60000);
  var hours = Math.floor(minutes / 60);
  var days = Math.floor(hours / 24);
  if (days > 0) return days + "d " + (hours % 24) + "h";
  if (hours > 0) return hours + "h " + (minutes % 60) + "m";
  return minutes + "m";
}

function limitView(limit, nowMs) {
  var unknown = {
    percentText: "--",
    fill: 0,
    remainingText: "",
    resetMs: null,
    warning: false,
  };
  if (!limit || !Number.isFinite(limit.percent)) return unknown;

  var resetMs = Date.parse(limit.resetsAt);
  if (resetMs <= nowMs) return unknown;

  // toFixed removes the binary floating-point error before rounding, so that 0.285 becomes 29 and not 28.
  var percent = Math.round(Number((limit.percent * 100).toFixed(6)));
  return {
    percentText: percent + "%",
    fill: Math.max(0, Math.min(1, limit.percent)),
    remainingText: Number.isNaN(resetMs)
      ? ""
      : formatRemaining(resetMs - nowMs),
    resetMs: Number.isNaN(resetMs) ? null : resetMs,
    warning: percent >= warningPercent,
  };
}

function usageView(text, nowMs) {
  var usage = parseUsage(text);
  return {
    session: limitView(findLimit(usage, sessionLabel), nowMs),
    weekly: limitView(findLimit(usage, weeklyLabel), nowMs),
    opacity: usage.limitsStale === true ? staleOpacity : 1,
  };
}

function refreshIntervalMs(text, nowMs) {
  var view = usageView(text, nowMs);
  return view.session.warning || view.weekly.warning
    ? nearLimitRefreshMs
    : normalRefreshMs;
}

if (typeof module !== "undefined") {
  module.exports = {
    usageView: usageView,
    refreshIntervalMs: refreshIntervalMs,
  };
}
