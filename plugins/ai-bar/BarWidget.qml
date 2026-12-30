import QtQuick
import Quickshell
import Quickshell.Io
import qs.Ui
import qs.Commons
import qs.Commons as Commons
import "Model.js" as Model
import "SessionList.js" as SessionList
import "../ryok73.shared"

BarWidget {
  id: root
  moduleName: "ryok73.aibar"

  readonly property string glyphRobot: "\u{F06A9}"
  readonly property string glyphUntilReset: "\u{F051F}"
  readonly property real secondaryOpacity: 0.6
  readonly property string fontFamily: bar ? bar.fontFamily : Style.font.family
  readonly property string stateHome: Quickshell.env("XDG_STATE_HOME") || Quickshell.env("HOME") + "/.local/state"

  property var usageText: null
  property real nowMs: Date.now()
  readonly property var view: Model.usageView(usageText, nowMs)

  readonly property string glyphBell: "\u{F009A}"
  readonly property string stateDir: stateHome + "/ryok73-aibar"
  readonly property string sidebarStatePath: stateDir + "/sidebar.json"

  property var agentListText: null
  property string sessionRecordsText: ""
  property string sessionRecordsSignature: ""
  property real sessionNowMs: Date.now()
  readonly property bool sessionsLoaded: agentListText !== null
  readonly property var sessionRecords: SessionList.recordsByPane(sessionRecordsText)
  readonly property var sessions: SessionList.sessionView(agentListText, sessionRecords, sessionNowMs)

  property var savedSidebar: null
  readonly property var barScreen: QsWindow.window ? QsWindow.window.screen : null
  readonly property string screenName: barScreen ? barScreen.name : ""
  readonly property var connectedScreenNames: {
    const names = []
    for (let i = 0; i < Quickshell.screens.length; i++) names.push(Quickshell.screens[i].name)
    return names
  }
  readonly property bool sidebarOpen: screenName !== ""
    && SessionList.openScreen(savedSidebar, connectedScreenNames) === screenName

  function toggleSidebar() {
    if (screenName === "" || sidebarWriter.running) return
    const text = SessionList.clickBar(savedSidebar, screenName, connectedScreenNames)
    sidebarWriter.command = SessionList.writeSidebarCommand(stateDir, sidebarStatePath, text)
    sidebarWriter.running = true
  }

  function reloadSidebarState() {
    sidebarStateFile.reload()
  }

  function reloadSessions() {
    sessionNowMs = Date.now()
    if (!sessionRecordsReader.running) sessionRecordsReader.running = true
    if (!agentListReader.running) agentListReader.running = true
  }

  Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  FileView {
    id: sidebarStateFile
    path: root.sidebarStatePath
    printErrors: false
    onLoaded: root.savedSidebar = text()
    onLoadFailed: root.savedSidebar = null
  }

  Process {
    id: sidebarWriter
    onExited: function(exitCode) {
      if (exitCode !== 0) console.warn("ryok73.aibar: saving the sidebar state exited with code " + exitCode)
      else root.broadcast("reloadSidebarState")
    }
  }

  Process {
    id: sessionRecordsReader
    command: SessionList.readCommand(root.stateDir + "/events", root.sessionRecordsSignature)
    stdout: StdioCollector { id: sessionRecordsOutput }
    onExited: function(exitCode) {
      if (exitCode !== 0) {
        console.warn("ryok73.aibar: reading the session records exited with code " + exitCode)
        return
      }
      const read = SessionList.splitRead(sessionRecordsOutput.text)
      if (read === null) return
      root.sessionRecordsSignature = read.signature
      root.sessionRecordsText = read.records
    }
  }

  // Quickshell reports no exit for a command that fails to start, so timeout runs herdr and always reports one.
  Process {
    id: agentListReader
    command: ["timeout", "--signal=KILL", "3"].concat(SessionList.agentListCommand())
    stdout: StdioCollector { id: agentListOutput }
    onExited: function(exitCode) {
      if (exitCode !== 0) console.warn("ryok73.aibar: listing the agents exited with code " + exitCode)
      root.agentListText = exitCode === 0 ? agentListOutput.text : ""
    }
  }

  Timer {
    interval: 2000
    running: true
    repeat: true
    triggeredOnStart: true
    onTriggered: root.reloadSessions()
  }

  Sidebar {
    barWidget: root
    strings: strings
  }

  component IslandText: Text {
    textFormat: Text.PlainText
    color: Commons.Color.popups.text
    font.pixelSize: Style.font.body
  }

  component BarSeparator: Rectangle {
    width: Style.space(2)
    height: Style.space(24)
    color: Qt.alpha(Commons.Color.popups.text, 0.4)
  }

  component LimitReadout: Row {
    id: readout
    property string period
    property var limit
    property string fontFamily

    readonly property color valueColor: limit.warning ? Commons.Color.urgent : Commons.Color.popups.text

    spacing: Style.space(12)

    IslandText {
      text: readout.period
      opacity: root.secondaryOpacity
      font.family: readout.fontFamily
    }

    UsageBar {
      width: Style.space(64)
      fill: readout.limit.fill
      fillColor: readout.valueColor
      anchors.verticalCenter: parent.verticalCenter
    }

    Row {
      IslandText {
        text: readout.limit.percentText
        color: readout.valueColor
        font.family: readout.fontFamily
      }

      IslandText {
        visible: readout.limit.remainingText !== ""
        text: " " + root.glyphUntilReset + " " + readout.limit.remainingText
        opacity: root.secondaryOpacity
        font.family: readout.fontFamily
      }
    }
  }

  FileView {
    id: usageFile
    path: root.stateHome + "/omarchy/agents/usage/claude.json"
    watchChanges: true
    printErrors: false
    onLoaded: {
      root.nowMs = Date.now()
      root.usageText = text()
    }
    onLoadFailed: root.usageText = null
    onFileChanged: reload()
  }

  // The watch misses a file that did not exist or that an update replaced, so the widget reloads it after each update.
  Process {
    id: updateProcess
    // Each monitor runs its own widget, so flock serializes the runs against the rate-limited endpoint and lets the later run reuse the fresh cache.
    command: ["flock", (Quickshell.env("XDG_RUNTIME_DIR") || "/tmp") + "/ryok73.aibar.lock", "omarchy-agent-usage-update", "claude"]
    onExited: function(exitCode) {
      if (exitCode !== 0) console.warn("ryok73.aibar: the usage update exited with code " + exitCode)
      usageFile.reload()
    }
  }

  Timer {
    interval: Model.refreshIntervalMs(root.usageText, root.nowMs)
    running: true
    repeat: true
    triggeredOnStart: true
    onTriggered: if (!updateProcess.running) updateProcess.running = true
  }

  Timer {
    interval: 30000
    running: true
    repeat: true
    onTriggered: root.nowMs = Date.now()
  }

  readonly property real islandMargin: vertical ? 0 : island.outerMargin
  readonly property real contentInset: vertical ? 0 : island.outerMargin + island.padding

  implicitWidth: Math.ceil(row.implicitWidth) + contentInset * 2
  implicitHeight: barSize

  IslandSurface {
    id: island
    anchors.bottom: parent.bottom
    x: root.islandMargin
    width: parent.width - root.islandMargin * 2
    height: root.barSize - Style.space(10)
  }

  Row {
    id: row
    x: root.contentInset
    anchors.verticalCenter: island.verticalCenter
    spacing: Style.space(12)

    Row {
      spacing: Style.space(12)
      opacity: root.view.opacity
      anchors.verticalCenter: parent.verticalCenter

      IslandText {
        text: root.glyphRobot
        font.family: root.fontFamily
        font.pixelSize: Style.bar.iconSize
        anchors.verticalCenter: parent.verticalCenter
      }

      LimitReadout {
        period: "5h"
        limit: root.view.session
        fontFamily: root.fontFamily
        anchors.verticalCenter: parent.verticalCenter
      }

      BarSeparator {
        anchors.verticalCenter: parent.verticalCenter
      }

      LimitReadout {
        period: "7d"
        limit: root.view.weekly
        fontFamily: root.fontFamily
        anchors.verticalCenter: parent.verticalCenter
      }
    }

    BarSeparator {
      visible: root.sessions.countText !== ""
      anchors.verticalCenter: parent.verticalCenter
    }

    IslandText {
      visible: root.sessions.countText !== ""
      text: root.glyphBell + " " + root.sessions.countText
      color: root.sessions.countWarning ? Commons.Color.urgent : Commons.Color.popups.text
      font.family: root.fontFamily
      anchors.verticalCenter: parent.verticalCenter
    }
  }

  Item {
    id: clickArea
    anchors.fill: parent
    anchors.leftMargin: root.islandMargin
    anchors.rightMargin: root.islandMargin

    function triggerPress(button) {
      if (button === Qt.LeftButton) root.toggleSidebar()
    }

    BarClickTarget {
      target: clickArea
      bar: root.bar
    }

    MouseArea {
      anchors.fill: parent
      cursorShape: Qt.PointingHandCursor
      onClicked: clickArea.triggerPress(Qt.LeftButton)
    }
  }
}
