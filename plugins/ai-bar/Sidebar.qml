import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland
import qs.Commons
import qs.Commons as Commons
import "NotificationList.js" as NotificationList

PanelWindow {
  id: sidebar

  required property var barWidget
  required property var strings

  readonly property var notifications: barWidget.notifications
  readonly property string fontFamily: barWidget.fontFamily
  readonly property int tileGap: Style.gapsOut * 2
  readonly property int rowTitleSize: Math.round(Style.font.body * 0.83)
  readonly property int rowTextSize: Math.round(Style.font.body * 0.75)
  readonly property int rowNoteSize: Math.round(Style.font.body * 0.67)
  readonly property color doneColor: "#32d74b"
  // Eight text lines hold the branch, the session name and six summary lines, and the rest holds the title, the gaps and the padding.
  readonly property int rowHeight: Style.space(90) + Math.ceil(rowTextMetrics.height) * 8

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
  implicitWidth: 400
  exclusiveZone: 400
  color: "transparent"
  WlrLayershell.namespace: "taruroma-aibar-sidebar"

  function kindGlyph(kind) {
    if (kind === "waiting") return "\u{F02D7}"
    if (kind === "error") return "\u{F0028}"
    return "\u{F05E0}"
  }

  function kindColor(kind) {
    return kind === "done" ? doneColor : Commons.Color.urgent
  }

  FontMetrics {
    id: rowTextMetrics
    font.family: sidebar.fontFamily
    font.pixelSize: sidebar.rowTextSize
  }

  function removeFiles(files) {
    if (removeRunner.running) return
    removeRunner.start(NotificationList.removeCommand(files), function() {
      sidebar.barWidget.broadcast("reloadNotifications")
    })
  }

  function openNotification(item) {
    if (!item.canFocus || focusRunner.running) return
    focusRunner.start(NotificationList.agentListCommand(), function(agentListText) {
      const action = NotificationList.rowClickAction(item, agentListText)
      if (action.type === "delete") sidebar.removeFiles([action.file])
      else if (action.type === "focus") sidebar.focusSession(action.paneId)
    })
  }

  function focusSession(paneId) {
    focusRunner.start(NotificationList.focusAgentCommand(paneId), function() {
      focusRunner.start(NotificationList.processListCommand(), function(psText) {
        focusRunner.start(NotificationList.clientListCommand(), function(clientsText) {
          const address = NotificationList.terminalWindowAddress(psText, clientsText)
          const command = NotificationList.focusWindowCommand(address)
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
        console.warn("taruroma.aibar: " + runner.command[0] + " timed out")
        runner.successHandler = null
        runner.signal(9)
      }
    }

    stdout: StdioCollector { id: output }
    onExited: function(exitCode) {
      const handler = runner.successHandler
      runner.successHandler = null
      if (exitCode !== 0) console.warn("taruroma.aibar: " + runner.command[0] + " exited with code " + exitCode)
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

  component NotificationRow: Rectangle {
    id: row
    required property var modelData

    readonly property bool canFocus: modelData.canFocus

    readonly property color kindColor: sidebar.kindColor(modelData.kind)

    height: sidebar.rowHeight
    radius: Style.space(14)
    color: canFocus && rowMouse.containsMouse
      ? Style.hoverFillFor(Commons.Color.popups.text, Commons.Color.accent)
      : "transparent"
    border.width: Style.space(2)
    border.color: kindColor

    MouseArea {
      id: rowMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: row.canFocus ? Qt.PointingHandCursor : Qt.ArrowCursor
      onClicked: sidebar.openNotification(row.modelData)
    }

    Item {
      anchors.fill: parent
      anchors.margins: Style.space(12)

      Item {
        id: titleBar
        width: parent.width
        height: deleteButton.height

        SidebarText {
          id: kindIcon
          anchors.verticalCenter: parent.verticalCenter
          font.pixelSize: sidebar.rowTitleSize
          text: sidebar.kindGlyph(row.modelData.kind)
          color: row.kindColor
        }

        SidebarText {
          anchors.left: kindIcon.right
          anchors.right: deleteButton.left
          anchors.leftMargin: Style.space(12)
          anchors.rightMargin: Style.space(12)
          anchors.verticalCenter: parent.verticalCenter
          text: row.modelData.dirName
          font.pixelSize: sidebar.rowTitleSize
          font.bold: true
          elide: Text.ElideRight
          opacity: row.canFocus ? 1 : sidebar.barWidget.secondaryOpacity
        }

        RaisedButton {
          id: deleteButton
          anchors.right: parent.right
          iconText: "\u{F0156}"
          fontFamily: sidebar.fontFamily
          onClicked: sidebar.removeFiles([row.modelData.file])
        }
      }

      Column {
        id: details
        anchors.top: titleBar.bottom
        anchors.topMargin: Style.space(8)
        width: parent.width
        spacing: Style.space(8)
        opacity: row.canFocus ? 1 : sidebar.barWidget.secondaryOpacity

        SidebarText {
          visible: row.modelData.branch !== ""
          width: parent.width
          text: "\u{F062C} " + row.modelData.branch
          font.pixelSize: sidebar.rowTextSize
          opacity: row.canFocus ? sidebar.barWidget.secondaryOpacity : 1
          elide: Text.ElideRight
        }

        SidebarText {
          visible: row.modelData.name !== ""
          width: parent.width
          text: row.modelData.name
          font.pixelSize: sidebar.rowTextSize
          opacity: row.canFocus ? sidebar.barWidget.secondaryOpacity : 1
          elide: Text.ElideRight
        }

        Rectangle {
          visible: row.modelData.summary !== ""
          width: parent.width
          height: 1
          color: Qt.alpha(Commons.Color.popups.text, 0.2)
        }
      }

      SidebarText {
        anchors.top: details.bottom
        anchors.topMargin: Style.space(8)
        anchors.bottom: note.visible ? note.top : parent.bottom
        width: parent.width
        text: row.modelData.summary
        font.pixelSize: sidebar.rowTextSize
        wrapMode: Text.Wrap
        elide: Text.ElideRight
        opacity: details.opacity
      }

      SidebarText {
        id: note
        visible: !row.canFocus
        anchors.bottom: parent.bottom
        width: parent.width
        text: sidebar.strings.t("notFocusable")
        font.pixelSize: sidebar.rowNoteSize
        wrapMode: Text.Wrap
        opacity: details.opacity
      }
    }
  }

  CommandRunner { id: focusRunner }
  CommandRunner { id: removeRunner }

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
        text: sidebar.strings.t("notificationsHeading")
      }

      RaisedButton {
        visible: !sidebar.notifications.isEmpty
        width: parent.width
        height: Style.space(46)
        radius: Style.space(14)
        iconText: "\u{F0A7A}"
        text: sidebar.strings.t("deleteAll")
        fontFamily: sidebar.fontFamily
        onClicked: sidebar.removeFiles(sidebar.notifications.items.map(item => item.file))
      }

      SidebarText {
        visible: sidebar.notifications.isEmpty
        width: parent.width
        horizontalAlignment: Text.AlignHCenter
        text: sidebar.strings.t("noNotifications")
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
          model: sidebar.notifications.items

          NotificationRow {
            width: list.width
          }
        }
      }
    }
  }
}
