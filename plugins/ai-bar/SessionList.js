var recordStart = "\x1e";
var endEvents = ["Stop", "StopFailure", "Interrupt"];
var toolEndEvents = ["PostToolUse", "PostToolUseFailure"];
var activityEvents = ["PreToolUse", "PermissionRequest"].concat(toolEndEvents);
var stateRanks = {
  approval: 0,
  error: 0,
  question: 1,
  ready: 2,
  running: 3,
  unknown: 4,
};

var signatureEnd = "\x1d";
var readScript =
  's=$(stat -c \'%n %i %s %y\' -- "$1"/*.jsonl 2>/dev/null); [ "$s" = "$2" ] && exit 0; printf \'%s\\035\' "$s"; for f in "$1"/*.jsonl; do [ -f "$f" ] || continue; printf \'\\036\'; cat -- "$f" 2>/dev/null; done; exit 0';
var writeScript =
  'umask 077; mkdir -p -- "$1" && printf %s "$3" > "$2.$$.tmp" && mv -f -- "$2.$$.tmp" "$2"';

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

function runningColor(themeColorsText) {
  var match = /^\s*blue\s*=\s*"(#[0-9a-fA-F]{6})"/m.exec(
    String(themeColorsText || ""),
  );
  return match ? match[1] : "#8fb8de";
}

function readCommand(dir, signature) {
  return ["sh", "-c", readScript, "sh", dir, signature || ""];
}

function splitRead(output) {
  var end = output.indexOf(signatureEnd);
  if (end < 0) return null;
  return {
    signature: output.slice(0, end),
    records: output.slice(end + 1),
  };
}

function writeSidebarCommand(dir, file, text) {
  return ["sh", "-c", writeScript, "sh", dir, file, text];
}

function agentListCommand() {
  return ["herdr", "agent", "list"];
}

function focusAgentCommand(paneId) {
  return ["herdr", "agent", "focus", paneId];
}

function processListCommand() {
  return ["ps", "-eo", "pid=,ppid=,tty=,comm=,args="];
}

function clientListCommand() {
  return ["hyprctl", "clients", "-j"];
}

function focusWindowCommand(address) {
  if (!/^0x[0-9a-f]+$/.test(address)) return null;
  return [
    "hyprctl",
    "dispatch",
    'hl.dsp.focus({window="address:' + address + '"})',
  ];
}

function baseName(path) {
  var parts = String(path || "")
    .split("/")
    .filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "";
}

function findLastIndex(lines, matches) {
  for (var i = lines.length - 1; i >= 0; i--) if (matches(lines[i], i)) return i;
  return -1;
}

function findLast(lines, matches) {
  var index = findLastIndex(lines, matches);
  return index < 0 ? null : lines[index];
}

function parseRecord(text) {
  var lines = text
    .split("\n")
    .map(parseJson)
    .filter(function (line) {
      return line && typeof line.event === "string";
    });
  if (lines.length === 0) return null;
  var paneId = lines[lines.length - 1].paneId;
  if (typeof paneId !== "string" || paneId === "") return null;
  return {
    paneId: paneId,
    lastAt: lines.reduce(function (latest, line) {
      return String(line.at) > latest ? String(line.at) : latest;
    }, ""),
    lines: lines,
  };
}

function recordsByPane(recordsText) {
  var records = {};
  String(recordsText || "")
    .split(recordStart)
    .map(parseRecord)
    .filter(Boolean)
    .forEach(function (record) {
      var known = records[record.paneId];
      if (!known || record.lastAt > known.lastAt)
        records[record.paneId] = record;
    });
  return records;
}

function isConfirmation(line) {
  return (
    line.event === "PermissionRequest" ||
    (line.event === "PreToolUse" && line.tool === "AskUserQuestion")
  );
}

function isMainEnd(line) {
  return !line.agentId && endEvents.indexOf(line.event) >= 0;
}

function isResolved(lines, index) {
  var confirmation = lines[index];
  return lines.slice(index + 1).some(function (later) {
    if (!confirmation.agentId && isMainEnd(later)) return true;
    return (
      toolEndEvents.indexOf(later.event) >= 0 &&
      later.agentId === confirmation.agentId &&
      later.tool === confirmation.tool &&
      later.text === confirmation.text
    );
  });
}

function pendingConfirmation(lines) {
  var index = findLastIndex(lines, function (line, i) {
    return isConfirmation(line) && !isResolved(lines, i);
  });
  if (index < 0) return null;
  var found = lines[index];
  if (found.tool !== "AskUserQuestion") return found;
  // Claude Code reports one question as PreToolUse and then as PermissionRequest, so the question appeared at the former.
  return (
    findLast(lines.slice(0, index + 1), function (line) {
      return (
        line.event === "PreToolUse" &&
        line.agentId === found.agentId &&
        line.text === found.text
      );
    }) || found
  );
}

function currentEnd(lines) {
  var index = findLastIndex(lines, isMainEnd);
  if (index < 0) return null;
  var continued = lines.slice(index + 1).some(function (line) {
    return !line.agentId && activityEvents.indexOf(line.event) >= 0;
  });
  return continued ? null : lines[index];
}

function stateView(status, lines) {
  var prompt = findLast(lines, function (line) {
    return line.event === "UserPromptSubmit";
  });
  var promptText = prompt ? prompt.text : "";

  if (status === "blocked") {
    var confirmation = pendingConfirmation(lines);
    return {
      state:
        confirmation && confirmation.tool === "AskUserQuestion"
          ? "question"
          : "approval",
      body: confirmation ? confirmation.text : "",
      tool:
        confirmation && confirmation.tool !== "AskUserQuestion"
          ? confirmation.tool
          : "",
      since: confirmation,
    };
  }
  if (status === "idle" || status === "done") {
    var end = currentEnd(lines);
    if (end && end.event === "StopFailure")
      return { state: "error", body: end.text, since: end };
    return {
      state: "ready",
      body: (end && end.event === "Stop" && end.text) || promptText,
      since: end,
    };
  }
  if (status === "working") {
    var tool = findLast(lines, function (line) {
      return line.event === "PreToolUse";
    });
    return {
      state: "running",
      body: tool ? tool.text : promptText,
      since: prompt,
    };
  }
  return { state: "unknown", body: "", since: null };
}

function elapsedText(sinceMs, nowMs) {
  if (sinceMs === null) return "";
  var minutes = Math.max(0, Math.floor((nowMs - sinceMs) / 60000));
  if (minutes < 60) return minutes + "m";
  if (minutes < 1440) return Math.floor(minutes / 60) + "h";
  return Math.floor(minutes / 1440) + "d";
}

function sessionItem(agent, record, nowMs) {
  var lines = record ? record.lines : [];
  var view = stateView(agent.agent_status, lines);
  var parsed = view.since ? Date.parse(view.since.at) : NaN;
  var sinceMs = isNaN(parsed) ? null : parsed;
  function countOf(event) {
    return lines.filter(function (line) {
      return line.event === event;
    }).length;
  }
  var body = String(view.body || "");
  var tool = String(view.tool || "");
  var branched = findLast(lines, function (line) {
    return Boolean(line.branch);
  });
  return {
    paneId: agent.pane_id,
    state: view.state,
    dirName: baseName(agent.cwd),
    branch: branched ? String(branched.branch) : "",
    name: String(agent.name || agent.terminal_title_stripped || ""),
    body: body,
    tool: tool,
    target: tool && body.indexOf(tool + ": ") === 0 ? body.slice(tool.length + 2) : "",
    sinceMs: sinceMs,
    elapsedText: elapsedText(sinceMs, nowMs),
    subagentCount: countOf("SubagentStart"),
    toolCount: countOf("PreToolUse"),
  };
}

function compareItems(a, b) {
  var rank = stateRanks[a.state] - stateRanks[b.state];
  if (rank !== 0) return rank;
  if (a.sinceMs === b.sinceMs) return 0;
  if (a.sinceMs === null) return 1;
  if (b.sinceMs === null) return -1;
  return b.sinceMs - a.sinceMs;
}

function sessionView(agentListText, recordsOrText, nowMs) {
  var response = parseJson(agentListText);
  var agents = response && response.result ? response.result.agents : null;
  var failed = !Array.isArray(agents);
  var records =
    typeof recordsOrText === "string"
      ? recordsByPane(recordsOrText)
      : recordsOrText;
  var items = (failed ? [] : agents)
    .filter(function (agent) {
      return agent && typeof agent.pane_id === "string";
    })
    .map(function (agent) {
      return sessionItem(agent, records[agent.pane_id], nowMs);
    })
    .sort(compareItems);
  var waiting = items.filter(function (item) {
    return stateRanks[item.state] <= stateRanks.ready;
  });
  return {
    failed: failed,
    items: items,
    count: items.length,
    countText: waiting.length > 0 ? String(waiting.length) : "",
    countWarning: items.some(function (item) {
      return stateRanks[item.state] === 0;
    }),
    isEmpty: items.length === 0,
  };
}

function openScreen(savedText, connectedScreens) {
  var saved = parseJson(savedText);
  var screen = saved && typeof saved.screen === "string" ? saved.screen : "";
  return connectedScreens.indexOf(screen) >= 0 ? screen : "";
}

function clickBar(savedText, screen, connectedScreens) {
  var wasOpenHere = openScreen(savedText, connectedScreens) === screen;
  return JSON.stringify({ screen: wasOpenHere ? "" : screen });
}

function parseProcesses(psText) {
  var processes = {};
  String(psText || "")
    .split("\n")
    .forEach(function (line) {
      var match = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+)(?:\s+(.*?))?\s*$/.exec(
        line,
      );
      if (match)
        processes[match[1]] = {
          pid: Number(match[1]),
          parent: Number(match[2]),
          tty: match[3],
          command: match[4],
          args: match[5] || "",
        };
    });
  return processes;
}

function isHerdrClient(process) {
  if (process.command !== "herdr" || process.tty === "?") return false;
  var subcommand = process.args
    .replace(/^\S+\s*/, "")
    .replace(
      /^(?:(?:--(?:session|machine|remote|remote-keybindings)\s+\S+|-\S+)(?:\s+|$))*/,
      "",
    );
  return subcommand === "" || /^session\s+attach(\s|$)/.test(subcommand);
}

function terminalWindowAddress(psText, clientsText) {
  var clients = parseJson(clientsText);
  if (!Array.isArray(clients)) return "";
  var processes = parseProcesses(psText);
  // The herdr server has no terminal, and herdr CLI commands share its process name, so the tty and the arguments identify a client.
  var herdrClients = Object.keys(processes)
    .map(function (pid) {
      return processes[pid];
    })
    .filter(isHerdrClient);

  for (var i = 0; i < herdrClients.length; i++) {
    var visited = {};
    for (
      var process = herdrClients[i];
      process && !visited[process.pid];
      process = processes[process.parent]
    ) {
      visited[process.pid] = true;
      for (var j = 0; j < clients.length; j++) {
        if (clients[j] && clients[j].pid === process.pid)
          return String(clients[j].address || "");
      }
    }
  }
  return "";
}

if (typeof module !== "undefined") {
  module.exports = {
    readCommand: readCommand,
    splitRead: splitRead,
    recordsByPane: recordsByPane,
    runningColor: runningColor,
    sessionView: sessionView,
    openScreen: openScreen,
    clickBar: clickBar,
    focusAgentCommand: focusAgentCommand,
    terminalWindowAddress: terminalWindowAddress,
  };
}
