var recordStart = "\x1e";
var contentStart = "\x1f";
var urgentKinds = ["waiting", "error"];
var knownKinds = urgentKinds.concat("done");

var readScript =
  'for f in "$1"/*.json; do [ -f "$f" ] || continue; printf \'\\036%s\\037\' "$f"; cat -- "$f" 2>/dev/null; done; exit 0';
var writeScript =
  'umask 077; mkdir -p -- "$1" && printf %s "$3" > "$2.$$.tmp" && mv -f -- "$2.$$.tmp" "$2"';

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

function readCommand(dir) {
  return ["sh", "-c", readScript, "sh", dir];
}

function removeCommand(files) {
  return ["rm", "-f", "--"].concat(files);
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

function parseRecord(record) {
  var split = record.indexOf(contentStart);
  if (split < 0) return null;
  var state = parseJson(record.slice(split + 1));
  if (!state || knownKinds.indexOf(state.kind) < 0) return null;
  var paneId =
    typeof state.paneId === "string" && state.paneId !== ""
      ? state.paneId
      : null;
  return {
    updatedAt: String(state.updatedAt || ""),
    item: {
      file: record.slice(0, split),
      kind: state.kind,
      dirName: baseName(state.cwd),
      branch: String(state.branch || ""),
      name: String(state.name || ""),
      summary: String(state.summary || ""),
      paneId: paneId,
      canFocus: paneId !== null,
    },
  };
}

function isUrgent(kind) {
  return urgentKinds.indexOf(kind) >= 0;
}

function compareEntries(a, b) {
  var urgency = isUrgent(b.item.kind) - isUrgent(a.item.kind);
  if (urgency !== 0) return urgency;
  if (a.updatedAt === b.updatedAt) return 0;
  return a.updatedAt < b.updatedAt ? 1 : -1;
}

function listView(text) {
  var items = String(text || "")
    .split(recordStart)
    .map(parseRecord)
    .filter(Boolean)
    .sort(compareEntries)
    .map(function (entry) {
      return entry.item;
    });
  return {
    items: items,
    countText: items.length > 0 ? String(items.length) : "",
    countWarning: items.some(function (item) {
      return isUrgent(item.kind);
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

function rowClickAction(item, agentListText) {
  var none = { type: "none" };
  if (!item.canFocus) return none;
  var response = parseJson(agentListText);
  var agents = response && response.result ? response.result.agents : null;
  if (!Array.isArray(agents)) return none;
  var exists = agents.some(function (agent) {
    return agent && agent.pane_id === item.paneId;
  });
  return exists
    ? { type: "focus", paneId: item.paneId }
    : { type: "delete", file: item.file };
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
    removeCommand: removeCommand,
    listView: listView,
    openScreen: openScreen,
    clickBar: clickBar,
    rowClickAction: rowClickAction,
    terminalWindowAddress: terminalWindowAddress,
  };
}
