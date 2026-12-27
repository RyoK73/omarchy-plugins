import QtQuick
import QtQuick.Effects
import qs.Ui
import qs.Commons
import qs.Commons as Commons
import "Model.js" as Model

Column {
  id: root

  required property var barWidget
  required property var strings
  property bool showArt: false

  readonly property string fontFamily: barWidget.bar ? barWidget.bar.fontFamily : Style.font.family
  readonly property var player: barWidget.activePlayer

  spacing: Style.space(26)

  RaisedButton {
    anchors.horizontalCenter: parent.horizontalCenter
    width: Style.space(160)
    height: Style.space(160)
    radius: Style.space(10)
    interactive: root.barWidget.canRaiseActivePlayer
    onClicked: root.barWidget.raiseActivePlayer()

    SizedImage {
      id: art
      anchors.fill: parent
      crop: true
      cache: false
      visible: false
      url: root.showArt && root.player && root.player.trackArtUrl ? root.player.trackArtUrl : ""
    }

    Item {
      id: artMask
      anchors.fill: parent
      layer.enabled: true
      visible: false

      Rectangle {
        anchors.fill: parent
        radius: Style.space(10)
      }
    }

    MultiEffect {
      anchors.fill: parent
      source: art
      maskEnabled: true
      maskSource: artMask
      visible: art.status === Image.Ready
    }

    Text {
      textFormat: Text.PlainText
      anchors.centerIn: parent
      visible: art.status !== Image.Ready
      text: Model.glyphMusic
      color: Commons.Color.popups.text
      font.family: root.fontFamily
      font.pixelSize: Style.space(64)
    }
  }

  Item {
    width: parent.width
    height: trackText.implicitHeight

    Column {
      id: trackText
      width: parent.width
      spacing: Style.space(4)

      Text {
        textFormat: Text.PlainText
        width: parent.width
        horizontalAlignment: Text.AlignHCenter
        elide: Text.ElideRight
        text: root.player ? (root.player.trackTitle || root.barWidget.label) : root.strings.t("nothingPlaying")
        color: Commons.Color.popups.text
        font.family: root.fontFamily
        font.pixelSize: Style.font.body
        font.bold: true
      }

      Text {
        textFormat: Text.PlainText
        width: parent.width
        horizontalAlignment: Text.AlignHCenter
        elide: Text.ElideRight
        visible: text !== ""
        text: root.player && root.player.trackTitle ? (root.player.trackArtist || "") : ""
        color: Commons.Color.popups.text
        font.family: root.fontFamily
        font.pixelSize: Style.font.body
      }
    }

    MouseArea {
      anchors.fill: parent
      enabled: root.barWidget.canRaiseActivePlayer
      cursorShape: enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
      onClicked: root.barWidget.raiseActivePlayer()
    }
  }

  // Transport controls keep previous, play, next in every language, matching their glyphs.
  Row {
    anchors.horizontalCenter: parent.horizontalCenter
    spacing: Style.space(12)
    LayoutMirroring.enabled: false
    LayoutMirroring.childrenInherit: true

    RaisedButton {
      width: Style.space(72)
      height: Style.space(56)
      radius: Style.space(16)
      iconText: Model.glyphPrevious
      iconSize: Style.space(36)
      fontFamily: root.fontFamily
      enabled: root.barWidget.canPrevious
      onClicked: root.barWidget.previous()
    }

    RaisedButton {
      width: Style.space(72)
      height: Style.space(56)
      radius: Style.space(16)
      iconText: root.barWidget.isPlaying ? Model.glyphPause : Model.glyphPlay
      iconSize: Style.space(36)
      fontFamily: root.fontFamily
      enabled: root.barWidget.canTogglePlaying
      onClicked: root.barWidget.togglePlaying()
    }

    RaisedButton {
      width: Style.space(72)
      height: Style.space(56)
      radius: Style.space(16)
      iconText: Model.glyphNext
      iconSize: Style.space(36)
      fontFamily: root.fontFamily
      enabled: root.barWidget.canNext
      onClicked: root.barWidget.next()
    }
  }

  Row {
    width: parent.width
    spacing: Style.space(12)

    RaisedButton {
      id: muteButton
      width: Style.space(52)
      height: Style.space(48)
      radius: Style.space(14)
      iconText: Model.volumeGlyph(root.barWidget.volumePercent, root.barWidget.muted)
      iconSize: Style.space(32)
      fontFamily: root.fontFamily
      enabled: root.barWidget.hasSink
      onClicked: root.barWidget.toggleMute()
    }

    PanelSlider {
      bar: root.barWidget.bar
      width: parent.width - muteButton.width - percentBox.width - parent.spacing * 2
      anchors.verticalCenter: parent.verticalCenter
      enabled: root.barWidget.hasSink
      opacity: enabled ? 1.0 : 0.4
      value: root.barWidget.volume
      trackColor: Util.alpha(Commons.Color.popups.text, 0.18)
      fillColor: Commons.Color.popups.text
      knobColor: Commons.Color.popups.text
      onMoved: function(value) { root.barWidget.setVolume(value) }
    }

    Item {
      id: percentBox
      width: percentMetrics.width
      height: muteButton.height

      TextMetrics {
        id: percentMetrics
        font: percentText.font
        text: root.barWidget.widestVolumeText
      }

      Text {
        id: percentText
        textFormat: Text.PlainText
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        text: root.barWidget.volumeText
        color: Commons.Color.popups.text
        opacity: root.barWidget.muted ? 0.4 : 1.0
        font.family: root.fontFamily
        font.pixelSize: Style.font.body
      }
    }
  }
}
