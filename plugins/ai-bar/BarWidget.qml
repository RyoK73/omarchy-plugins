import QtQuick
import Quickshell
import Quickshell.Io
import qs.Ui
import qs.Commons
import qs.Commons as Commons
import "Model.js" as Model

BarWidget {
  id: root
  moduleName: "taruroma.aibar"

  readonly property string glyphRobot: "\u{F06A9}"
  readonly property string glyphUntilReset: "\u{F051F}"
  readonly property real secondaryOpacity: 0.6
  readonly property string fontFamily: bar ? bar.fontFamily : Style.font.family
  readonly property string stateHome: Quickshell.env("XDG_STATE_HOME") || Quickshell.env("HOME") + "/.local/state"

  property var usageText: null
  property real nowMs: Date.now()
  readonly property var view: Model.usageView(usageText, nowMs)

  component IslandText: Text {
    textFormat: Text.PlainText
    color: Commons.Color.popups.text
    font.pixelSize: Style.font.body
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

    Rectangle {
      width: Style.space(64)
      height: Style.space(8)
      radius: height / 2
      color: Qt.alpha(Commons.Color.popups.text, 0.2)
      anchors.verticalCenter: parent.verticalCenter

      Rectangle {
        visible: readout.limit.fill > 0
        width: Math.max(height, parent.width * readout.limit.fill)
        height: parent.height
        radius: parent.radius
        color: readout.valueColor
      }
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
    command: ["flock", (Quickshell.env("XDG_RUNTIME_DIR") || "/tmp") + "/taruroma.aibar.lock", "omarchy-agent-usage-update", "claude"]
    onExited: function(exitCode) {
      if (exitCode !== 0) console.warn("taruroma.aibar: the usage update exited with code " + exitCode)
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

  // A fractional width puts the next island piece between two pixels, and the wallpaper shows through the seam.
  implicitWidth: Math.ceil(row.implicitWidth)
  implicitHeight: barSize

  IslandSurface {
    id: island
    anchors.bottom: parent.bottom
    width: parent.width
    height: root.barSize - Style.space(10)
  }

  Row {
    id: row
    anchors.verticalCenter: island.verticalCenter
    spacing: Style.space(12)
    opacity: root.view.opacity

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

    Rectangle {
      width: Style.space(2)
      height: Style.space(24)
      color: Qt.alpha(Commons.Color.popups.text, 0.4)
      anchors.verticalCenter: parent.verticalCenter
    }

    LimitReadout {
      period: "7d"
      limit: root.view.weekly
      fontFamily: root.fontFamily
      anchors.verticalCenter: parent.verticalCenter
    }
  }
}
