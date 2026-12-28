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

  screen: barWidget.barScreen
  visible: barWidget.sidebarOpen
  anchors {
    top: true
    bottom: true
    right: true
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

  component UsageBlock: Column {
    id: usage
    property string period
    property var limit

    readonly property color valueColor: limit.warning ? Commons.Color.urgent : Commons.Color.popups.text

    spacing: Style.space(8)

    Item {
      width: parent.width
      height: periodText.implicitHeight

      SidebarText {
        id: periodText
        text: usage.period
        opacity: sidebar.barWidget.secondaryOpacity
      }

      SidebarText {
        anchors.right: parent.right
        text: usage.limit.percentText
        color: usage.valueColor
      }
    }

    Rectangle {
      width: parent.width
      height: Style.space(8)
      radius: height / 2
      color: Qt.alpha(Commons.Color.popups.text, 0.2)

      Rectangle {
        visible: usage.limit.fill > 0
        width: Math.max(height, parent.width * usage.limit.fill)
        height: parent.height
        radius: parent.radius
        color: usage.valueColor
      }
    }

    SidebarText {
      visible: usage.limit.remainingText !== ""
      width: parent.width
      wrapMode: Text.Wrap
      text: sidebar.strings.t("remaining").arg(usage.limit.remainingText)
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

    height: rowContent.implicitHeight + Style.space(24)
    radius: Style.space(14)
    color: canFocus && rowMouse.containsMouse
      ? Style.hoverFillFor(Commons.Color.popups.text, Commons.Color.accent)
      : "transparent"
    border.width: 1
    border.color: Qt.alpha(Commons.Color.popups.text, 0.2)

    MouseArea {
      id: rowMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: row.canFocus ? Qt.PointingHandCursor : Qt.ArrowCursor
      onClicked: sidebar.openNotification(row.modelData)
    }

    Column {
      id: rowContent
      x: Style.space(12)
      y: Style.space(12)
      width: parent.width - Style.space(24)
      spacing: Style.space(8)

      Item {
        width: parent.width
        height: deleteButton.height

        SidebarText {
          id: kindIcon
          anchors.verticalCenter: parent.verticalCenter
          text: sidebar.kindGlyph(row.modelData.kind)
          color: row.modelData.kind === "done" ? Commons.Color.popups.text : Commons.Color.urgent
          opacity: row.canFocus ? 1 : sidebar.barWidget.secondaryOpacity
        }

        SidebarText {
          anchors.left: kindIcon.right
          anchors.right: deleteButton.left
          anchors.leftMargin: Style.space(12)
          anchors.rightMargin: Style.space(12)
          anchors.verticalCenter: parent.verticalCenter
          text: row.modelData.dirName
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
        width: parent.width
        spacing: Style.space(8)
        opacity: row.canFocus ? 1 : sidebar.barWidget.secondaryOpacity

        SidebarText {
          visible: row.modelData.branch !== ""
          width: parent.width
          text: row.modelData.branch
          elide: Text.ElideRight
        }

        SidebarText {
          visible: row.modelData.name !== ""
          width: parent.width
          text: row.modelData.name
          elide: Text.ElideRight
        }

        SidebarText {
          visible: row.modelData.summary !== ""
          width: parent.width
          text: row.modelData.summary
          wrapMode: Text.Wrap
          maximumLineCount: 3
          elide: Text.ElideRight
        }

        SidebarText {
          visible: !row.canFocus
          width: parent.width
          text: sidebar.strings.t("notFocusable")
          wrapMode: Text.Wrap
        }
      }
    }
  }

  CommandRunner { id: focusRunner }
  CommandRunner { id: removeRunner }

  Rectangle {
    anchors.fill: parent
    color: Commons.Color.popups.background
    border.width: Style.space(2)
    border.color: Commons.Color.popups.border
    radius: Style.space(24)

    Column {
      id: header
      anchors.top: parent.top
      anchors.left: parent.left
      anchors.right: parent.right
      anchors.margins: Style.space(38)
      spacing: Style.space(26)

      UsageBlock {
        width: parent.width
        period: "5h"
        limit: sidebar.barWidget.view.session
        opacity: sidebar.barWidget.view.opacity
      }

      UsageBlock {
        width: parent.width
        period: "7d"
        limit: sidebar.barWidget.view.weekly
        opacity: sidebar.barWidget.view.opacity
      }

      Rectangle {
        width: parent.width
        height: Style.space(2)
        color: Qt.alpha(Commons.Color.popups.text, 0.4)
      }

      RaisedButton {
        visible: !sidebar.notifications.isEmpty
        width: parent.width
        height: Style.space(46)
        radius: Style.space(14)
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
