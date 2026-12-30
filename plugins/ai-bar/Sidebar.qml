import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland
import qs.Commons
import qs.Commons as Commons
import "SessionList.js" as SessionList

PanelWindow {
  id: sidebar

  required property var barWidget
  required property var strings

  readonly property var sessions: barWidget.sessions
  readonly property string fontFamily: barWidget.fontFamily
  readonly property int tileGap: Style.gapsOut * 2
  readonly property int rowTitleSize: Math.round(Style.font.body * 0.83)
  readonly property int rowTextSize: Math.round(Style.font.body * 0.75)
  readonly property int rowNoteSize: Math.round(Style.font.body * 0.67)
  readonly property color questionColor: "#ffd60a"
  readonly property color readyColor: "#32d74b"
  readonly property color themeAccent: Commons.Color.accent
  property string themeColorsText: ""
  property var expandedRows: ({})
  // Eight text lines hold the branch, the session name and the body, and the rest holds the headings, the gaps and the padding.
  readonly property int rowHeight: Style.space(90) + Math.ceil(rowTextMetrics.height) * 8

  onThemeAccentChanged: themeColors.reload()
  onVisibleChanged: if (visible) themeColors.reload()

  screen: barWidget.barScreen
  visible: barWidget.sidebarOpen
  anchors {
    top: true
    bottom: true
    right: true
  }
  margins {
    top: sidebar.tileGap
    right: sidebar.tileGap
    bottom: sidebar.tileGap
  }
  implicitWidth: 520
  exclusiveZone: 520
  color: "transparent"
  WlrLayershell.namespace: "ryok73-aibar-sidebar"

  function stateGlyph(state) {
    if (state === "running") return "\u{F00E8}"
    if (state === "approval") return "\u{F03E5}"
    if (state === "question") return "\u{F02D7}"
    if (state === "ready") return "\u{F05E0}"
    if (state === "error") return "\u{F0028}"
    return "\u{F0376}"
  }

  function stateLabel(state) {
    if (state === "running") return strings.t("stateRunning")
    if (state === "approval") return strings.t("stateApproval")
    if (state === "question") return strings.t("stateQuestion")
    if (state === "ready") return strings.t("stateReady")
    if (state === "error") return strings.t("stateError")
    return strings.t("stateUnknown")
  }

  function stateColor(state) {
    if (state === "approval" || state === "error") return Commons.Color.urgent
    if (state === "question") return questionColor
    if (state === "ready") return readyColor
    if (state === "running") return SessionList.runningColor(themeColorsText)
    return Qt.alpha(Commons.Color.popups.text, barWidget.secondaryOpacity)
  }

  function toggleRow(rowKey) {
    const next = Object.assign({}, expandedRows)
    if (next[rowKey]) delete next[rowKey]
    else next[rowKey] = true
    expandedRows = next
  }

  // Omarchy exposes no blue in Commons.Color, so the sidebar reads it from the theme file.
  FileView {
    id: themeColors
    path: Quickshell.env("HOME") + "/.local/state/omarchy/current/theme/colors.toml"
    watchChanges: true
    printErrors: false
    onLoaded: sidebar.themeColorsText = text()
    onLoadFailed: sidebar.themeColorsText = ""
    onFileChanged: reload()
  }

  FontMetrics {
    id: rowTextMetrics
    font.family: sidebar.fontFamily
    font.pixelSize: sidebar.rowTextSize
  }

  function focusSession(paneId) {
    if (focusRunner.running) return
    focusRunner.start(SessionList.focusAgentCommand(paneId), function() {
      focusRunner.start(SessionList.processListCommand(), function(psText) {
        focusRunner.start(SessionList.clientListCommand(), function(clientsText) {
          const address = SessionList.terminalWindowAddress(psText, clientsText)
          const command = SessionList.focusWindowCommand(address)
          if (command) focusRunner.start(command, null)
        })
      })
    })
  }

  component CommandRunner: Process {
    id: runner
    property var successHandler: null

    function start(argv, handler) {
      successHandler = handler
      command = argv
      running = true
    }

    property Timer timeout: Timer {
      interval: 3000
      running: runner.running
      onTriggered: {
        console.warn("ryok73.aibar: " + runner.command[0] + " timed out")
        runner.successHandler = null
        runner.signal(9)
      }
    }

    stdout: StdioCollector { id: output }
    onExited: function(exitCode) {
      const handler = runner.successHandler
      runner.successHandler = null
      if (exitCode !== 0) console.warn("ryok73.aibar: " + runner.command[0] + " exited with code " + exitCode)
      else if (handler) Qt.callLater(handler, output.text)
    }
  }

  component SidebarText: Text {
    textFormat: Text.PlainText
    color: Commons.Color.popups.text
    font.family: sidebar.fontFamily
    font.pixelSize: Style.font.body
  }

  component SectionHeading: SidebarText {
    font.bold: true
  }

  component Divider: Rectangle {
    height: Style.space(2)
    color: Qt.alpha(Commons.Color.popups.text, 0.4)
  }

  component UsageBlock: Column {
    id: usage
    property string icon
    property string period
    property var limit

    readonly property color valueColor: limit.warning ? Commons.Color.urgent : Commons.Color.popups.text

    spacing: Style.space(8)

    Item {
      width: parent.width
      height: periodText.implicitHeight

      SidebarText {
        id: periodText
        text: usage.icon + " " + usage.period
        opacity: sidebar.barWidget.secondaryOpacity
      }

      SidebarText {
        anchors.right: parent.right
        text: usage.limit.percentText
        color: usage.valueColor
      }
    }

    UsageBar {
      width: parent.width
      fill: usage.limit.fill
      fillColor: usage.valueColor
    }

    SidebarText {
      visible: usage.limit.remainingText !== ""
      width: parent.width
      wrapMode: Text.Wrap
      text: sidebar.barWidget.glyphUntilReset + " " + usage.limit.remainingText
      opacity: sidebar.barWidget.secondaryOpacity
    }

    SidebarText {
      visible: usage.limit.resetMs !== null
      width: parent.width
      wrapMode: Text.Wrap
      text: usage.limit.resetMs === null ? ""
        : sidebar.strings.t("resetsAt").arg(Qt.formatDateTime(new Date(usage.limit.resetMs), "M/d HH:mm"))
      opacity: sidebar.barWidget.secondaryOpacity
    }
  }

  component SessionRow: Rectangle {
    id: row
    required property int index

    // The list shrinks before the Repeater removes the delegate, so the index can point past the end for a moment.
    readonly property var session: sidebar.sessions.items[index] ?? ({
      paneId: "", state: "unknown", dirName: "", branch: "", name: "", body: "",
      tool: "", target: "", elapsedText: "", subagentCount: 0, toolCount: 0
    })
    readonly property color stateColor: sidebar.stateColor(session.state)
    readonly property string rowKey: session.paneId + "\n" + session.body
    readonly property bool expanded: sidebar.expandedRows[rowKey] === true
    readonly property bool hasCommand: session.tool !== ""

    height: Math.max(sidebar.rowHeight, content.implicitHeight + footer.height + Style.space(12) * 2 + Style.space(8))
    radius: Style.space(14)
    color: rowMouse.containsMouse
      ? Style.hoverFillFor(Commons.Color.popups.text, Commons.Color.accent)
      : "transparent"
    border.width: Style.space(2)
    border.color: stateColor

    MouseArea {
      id: rowMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: Qt.PointingHandCursor
      onClicked: sidebar.focusSession(row.session.paneId)
    }

    Column {
      id: content
      anchors.top: parent.top
      anchors.left: parent.left
      anchors.right: parent.right
      anchors.margins: Style.space(12)
      spacing: Style.space(8)

      Item {
        width: parent.width
        height: Math.max(status.implicitHeight, elapsed.implicitHeight)

        SidebarText {
          id: status
          anchors.left: parent.left
          anchors.verticalCenter: parent.verticalCenter
          text: sidebar.stateGlyph(row.session.state) + " " + sidebar.stateLabel(row.session.state)
          font.pixelSize: sidebar.rowTitleSize
          font.bold: true
          color: row.stateColor
        }

        SidebarText {
          id: elapsed
          anchors.right: parent.right
          anchors.verticalCenter: parent.verticalCenter
          text: row.session.elapsedText
          font.pixelSize: sidebar.rowTextSize
          opacity: sidebar.barWidget.secondaryOpacity
        }
      }

      SidebarText {
        width: parent.width
        text: row.session.dirName
        font.pixelSize: sidebar.rowTitleSize
        font.bold: true
        elide: Text.ElideRight
      }

      SidebarText {
        visible: row.session.branch !== ""
        width: parent.width
        text: "\u{F062C} " + row.session.branch
        font.pixelSize: sidebar.rowTextSize
        opacity: sidebar.barWidget.secondaryOpacity
        elide: Text.ElideRight
      }

      SidebarText {
        visible: row.session.name !== ""
        width: parent.width
        text: row.session.name
        font.pixelSize: sidebar.rowTextSize
        opacity: sidebar.barWidget.secondaryOpacity
        elide: Text.ElideRight
      }

      Rectangle {
        visible: row.session.body !== ""
        width: parent.width
        height: 1
        color: Qt.alpha(Commons.Color.popups.text, 0.2)
      }

      SidebarText {
        visible: row.hasCommand
        width: parent.width
        text: row.session.tool
        font.pixelSize: sidebar.rowTextSize
        elide: Text.ElideRight
      }

      Rectangle {
        visible: row.hasCommand && row.session.target !== ""
        width: parent.width
        height: command.implicitHeight + Style.space(8) * 2
        radius: Style.space(8)
        color: Qt.alpha(Commons.Color.popups.text, 0.08)

        SidebarText {
          id: command
          anchors.left: parent.left
          anchors.right: parent.right
          anchors.top: parent.top
          anchors.margins: Style.space(8)
          text: row.session.target
          font.pixelSize: sidebar.rowNoteSize
          wrapMode: Text.WrapAnywhere
          // A command holds at most 2000 characters, so this many lines shows all of it.
          maximumLineCount: row.expanded ? 2000 : 3
          elide: Text.ElideRight
        }
      }

      SidebarText {
        visible: !row.hasCommand && row.session.body !== ""
        width: parent.width
        text: row.session.body
        font.pixelSize: sidebar.rowTextSize
        wrapMode: Text.Wrap
        maximumLineCount: 3
        elide: Text.ElideRight
      }
    }

    Item {
      id: footer
      readonly property bool collapsible: row.hasCommand && (command.truncated || row.expanded)

      anchors.bottom: parent.bottom
      anchors.left: parent.left
      anchors.right: parent.right
      anchors.margins: Style.space(12)
      height: Math.max(note.visible ? note.implicitHeight : 0, collapsible ? toggle.height : 0)

      SidebarText {
        id: note
        visible: text !== ""
        anchors.left: parent.left
        anchors.right: footer.collapsible ? toggle.left : parent.right
        anchors.rightMargin: footer.collapsible ? Style.space(8) : 0
        anchors.verticalCenter: parent.verticalCenter
        text: {
          if (row.session.state === "approval" || row.session.state === "question") return sidebar.strings.t("clickToFocus")
          if (row.session.state === "running") return sidebar.strings.t("runningCounts").arg(row.session.subagentCount).arg(row.session.toolCount)
          return ""
        }
        font.pixelSize: sidebar.rowNoteSize
        wrapMode: Text.Wrap
        opacity: sidebar.barWidget.secondaryOpacity
      }

      RaisedButton {
        id: toggle
        visible: footer.collapsible
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        iconText: row.expanded ? "\u{F0143}" : "\u{F0140}"
        fontFamily: sidebar.fontFamily
        onClicked: sidebar.toggleRow(row.rowKey)
      }
    }
  }

  CommandRunner { id: focusRunner }

  IslandSurface {
    anchors.fill: parent
    roundedSide: "both"
    cornerRadius: Style.cornerRadius
  }

  Item {
    anchors.fill: parent

    Column {
      id: header
      anchors.top: parent.top
      anchors.left: parent.left
      anchors.right: parent.right
      anchors.margins: Style.space(38)
      spacing: Style.space(26)

      SectionHeading {
        text: sidebar.strings.t("usageHeading")
      }

      UsageBlock {
        width: parent.width
        icon: "\u{F0150}"
        period: "5h"
        limit: sidebar.barWidget.view.session
        opacity: sidebar.barWidget.view.opacity
      }

      Divider {
        width: parent.width
      }

      UsageBlock {
        width: parent.width
        icon: "\u{F00ED}"
        period: "7d"
        limit: sidebar.barWidget.view.weekly
        opacity: sidebar.barWidget.view.opacity
      }

      Divider {
        width: parent.width
      }

      SectionHeading {
        text: sidebar.sessions.failed
          ? sidebar.strings.t("agentsHeading")
          : sidebar.strings.t("agentsHeading") + " " + sidebar.sessions.count
      }

      SidebarText {
        visible: sidebar.barWidget.sessionsLoaded && sidebar.sessions.isEmpty
        width: parent.width
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Text.Wrap
        text: sidebar.strings.t(sidebar.sessions.failed ? "fetchFailed" : "noSessions")
        opacity: sidebar.barWidget.secondaryOpacity
      }
    }

    Flickable {
      anchors.top: header.bottom
      anchors.bottom: parent.bottom
      anchors.left: parent.left
      anchors.right: parent.right
      anchors.margins: Style.space(38)
      anchors.topMargin: Style.space(26)
      contentWidth: width
      contentHeight: list.implicitHeight
      boundsBehavior: Flickable.StopAtBounds
      clip: true

      Column {
        id: list
        width: parent.width
        spacing: Style.space(12)

        Repeater {
          model: sidebar.sessions.count

          SessionRow {
            width: list.width
          }
        }
      }
    }
  }
}
