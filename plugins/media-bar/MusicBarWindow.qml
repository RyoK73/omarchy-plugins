import QtQuick
import Quickshell
import Quickshell.Wayland
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// MusicBarWindow is the floating bar of one screen. It sits at the top edge, centered, and lets clicks outside the bar pass through.
PanelWindow {
  id: window

  // service is the Service that owns the playback and volume state.
  property var service: null

  readonly property real labelMaxWidth: Style.space(260)

  Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  visible: !!service && service.hasMedia
  color: "transparent"
  WlrLayershell.namespace: "taruroma-musicbar"
  WlrLayershell.layer: WlrLayer.Top
  WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
  exclusionMode: ExclusionMode.Normal
  exclusiveZone: 0

  // Anchoring only to the top edge makes the compositor center the window horizontally.
  anchors { top: true }
  margins.top: Style.space(8)

  implicitWidth: body.width
  implicitHeight: body.height

  mask: Region { item: body }

  Binding { target: window.contentItem; property: "LayoutMirroring.enabled"; value: Commons.I18n.rightToLeft }
  Binding { target: window.contentItem; property: "LayoutMirroring.childrenInherit"; value: true }

  Rectangle {
    id: body
    width: row.implicitWidth + Style.space(20)
    height: row.implicitHeight + Style.space(10)
    radius: Style.space(10)
    color: Commons.Color.popups.background
    border.width: 1
    border.color: Commons.Color.popups.border

    Row {
      id: row
      anchors.centerIn: parent
      spacing: Style.space(6)

      // Transport controls keep previous, play, next in every language, matching their glyphs.
      Row {
        spacing: Style.space(2)
        anchors.verticalCenter: parent.verticalCenter
        LayoutMirroring.enabled: false
        LayoutMirroring.childrenInherit: true

        Button {
          iconText: Model.glyphPrevious
          tooltipText: strings.t("previous")
          foreground: Commons.Color.popups.text
          iconSize: Style.font.display
          enabled: !!window.service && !!window.service.activePlayer && window.service.activePlayer.canGoPrevious
          opacity: enabled ? 1.0 : 0.4
          onClicked: window.service.previous()
        }

        Button {
          iconText: window.service && window.service.isPlaying ? Model.glyphPause : Model.glyphPlay
          tooltipText: window.service && window.service.isPlaying ? strings.t("pause") : strings.t("play")
          foreground: Commons.Color.popups.text
          iconSize: Style.font.display
          enabled: !!window.service && !!window.service.activePlayer && window.service.activePlayer.canTogglePlaying
          opacity: enabled ? 1.0 : 0.4
          onClicked: window.service.togglePlaying()
        }

        Button {
          iconText: Model.glyphNext
          tooltipText: strings.t("next")
          foreground: Commons.Color.popups.text
          iconSize: Style.font.display
          enabled: !!window.service && !!window.service.activePlayer && window.service.activePlayer.canGoNext
          opacity: enabled ? 1.0 : 0.4
          onClicked: window.service.next()
        }
      }

      // The title scrolls only while it is longer than the room for it, and only while the track plays.
      Item {
        id: scrollClip
        width: Math.min(window.labelMaxWidth, labelText.implicitWidth)
        height: labelText.implicitHeight
        clip: true
        anchors.verticalCenter: parent.verticalCenter

        Text {
          id: labelText
          textFormat: Text.PlainText
          text: window.service ? window.service.label : ""
          color: Commons.Color.popups.text
          font.family: Style.font.family
          font.pixelSize: Style.font.body
          anchors.verticalCenter: parent.verticalCenter

          readonly property bool needsScroll: implicitWidth > scrollClip.width

          NumberAnimation on x {
            running: labelText.needsScroll && !!window.service && window.service.isPlaying && window.visible && !Style.reduceMotion
            onRunningChanged: if (!running) labelText.x = 0
            loops: Animation.Infinite
            duration: Style.duration(Math.max(6000, labelText.implicitWidth * 25))
            from: scrollClip.width
            to: -labelText.implicitWidth
            easing.type: Easing.Linear
          }
        }
      }

      // The volume reads as an icon and a percentage. The wheel steps it by 5%, and a click toggles mute.
      Item {
        id: volume
        width: volumeRow.implicitWidth + Style.space(8)
        height: volumeRow.implicitHeight + Style.space(4)
        anchors.verticalCenter: parent.verticalCenter

        Row {
          id: volumeRow
          anchors.centerIn: parent
          spacing: Style.space(4)

          Text {
            textFormat: Text.PlainText
            text: Model.volumeGlyph(window.service ? window.service.volumePercent : 0, window.service ? window.service.muted : false)
            color: Commons.Color.popups.text
            font.family: Style.font.family
            font.pixelSize: Style.font.icon
            anchors.verticalCenter: parent.verticalCenter
          }

          Text {
            textFormat: Text.PlainText
            text: Commons.I18n.formatNumber(window.service ? window.service.volumePercent : 0) + "%"
            color: Qt.darker(Commons.Color.popups.text, window.service && window.service.muted ? 1.8 : 1.0)
            font.family: Style.font.family
            font.pixelSize: Style.font.body
            anchors.verticalCenter: parent.verticalCenter
          }
        }

        MouseArea {
          anchors.fill: parent
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: window.service.toggleMute()
          onWheel: function(wheel) {
            if (wheel.angleDelta.y > 0) window.service.stepVolume(1)
            else if (wheel.angleDelta.y < 0) window.service.stepVolume(-1)
          }
        }
      }
    }
  }
}
