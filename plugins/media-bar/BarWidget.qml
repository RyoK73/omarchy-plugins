import QtQuick
import Quickshell.Services.Mpris
import Quickshell.Services.Pipewire
import qs.Ui
import qs.Commons
import qs.Commons as Commons
import "Model.js" as Model

// BarWidget shows the previous, play/pause and next buttons, the track title and the volume in the bar.
// It holds the playback and volume state itself, so that no separate service is needed.
BarWidget {
  id: root
  moduleName: "taruroma.musicbar"

  readonly property real labelMaxWidth: Style.space(260)

  // islandForeground is the text color that matches the island background.
  // It replaces the bar's own text color, which follows the wallpaper behind a clear bar and can turn dark on the dark island.
  readonly property color islandForeground: Commons.Color.popups.text

  // players is not readonly, so that `omarchy agent look plugin --set` can replace it to preview the no-media state.
  property var players: Mpris.players ? Mpris.players.values : []
  readonly property var activePlayer: Model.pickActivePlayer(players)
  readonly property bool hasMedia: activePlayer !== null
  readonly property bool isPlaying: !!activePlayer && !!activePlayer.isPlaying
  readonly property string label: activePlayer ? Model.nowPlayingLabel(activePlayer.trackTitle, activePlayer.trackArtist) : ""

  readonly property var sink: Pipewire.defaultAudioSink
  readonly property bool hasSink: !!sink && !!sink.audio
  readonly property real volume: hasSink ? sink.audio.volume : 0
  readonly property bool muted: hasSink ? sink.audio.muted : false
  readonly property int volumePercent: Model.volumePercent(volume)

  // canRaiseActivePlayer is true when the active player can be brought to the front.
  readonly property bool canRaiseActivePlayer: !!activePlayer && !!activePlayer.canRaise

  Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  // PwObjectTracker keeps the default sink bound, so that its volume and mute state stay readable.
  PwObjectTracker { objects: root.sink ? [root.sink] : [] }

  function previous() {
    if (activePlayer && activePlayer.canGoPrevious) activePlayer.previous()
  }

  function next() {
    if (activePlayer && activePlayer.canGoNext) activePlayer.next()
  }

  function togglePlaying() {
    if (activePlayer && activePlayer.canTogglePlaying) activePlayer.togglePlaying()
  }

  // stepVolume raises the volume by one step when direction is 1, and lowers it when direction is -1.
  function stepVolume(direction) {
    if (!hasSink) return
    sink.audio.muted = false
    sink.audio.volume = Model.stepVolume(sink.audio.volume, direction)
  }

  function toggleMute() {
    if (hasSink) sink.audio.muted = !sink.audio.muted
  }

  // raiseActivePlayer brings the active player to the front. It does nothing when the player cannot be raised.
  function raiseActivePlayer() {
    if (canRaiseActivePlayer) activePlayer.raise()
  }

  implicitWidth: row.implicitWidth + Style.space(14)
  implicitHeight: barSize

  // island is the rounded background that sets this widget apart from the rest of the bar.
  // It takes the popup colors, so that it follows the theme.
  Rectangle {
    id: island
    anchors.centerIn: parent
    width: parent.implicitWidth
    height: parent.implicitHeight - Style.space(6)
    radius: Style.cornerRadius
    color: Commons.Color.popups.background
    border.color: Commons.Color.popups.border
    border.width: Style.space(1)
  }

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
        foreground: root.islandForeground
        enabled: root.hasMedia && root.activePlayer.canGoPrevious
        opacity: enabled ? 1.0 : 0.4
        onClicked: root.previous()
      }

      Button {
        iconText: root.isPlaying ? Model.glyphPause : Model.glyphPlay
        tooltipText: root.isPlaying ? strings.t("pause") : strings.t("play")
        foreground: root.islandForeground
        enabled: root.hasMedia && root.activePlayer.canTogglePlaying
        opacity: enabled ? 1.0 : 0.4
        onClicked: root.togglePlaying()
      }

      Button {
        iconText: Model.glyphNext
        tooltipText: strings.t("next")
        foreground: root.islandForeground
        enabled: root.hasMedia && root.activePlayer.canGoNext
        opacity: enabled ? 1.0 : 0.4
        onClicked: root.next()
      }
    }

    // The title scrolls only while it is longer than the room for it, and only while the track plays.
    // Clicking it raises the active player. Without media it reads "nothing playing".
    Item {
      id: scrollClip
      width: Math.min(root.labelMaxWidth, labelText.implicitWidth)
      height: labelText.implicitHeight
      clip: true
      anchors.verticalCenter: parent.verticalCenter

      Text {
        id: labelText
        textFormat: Text.PlainText
        text: root.hasMedia ? root.label : strings.t("nothingPlaying")
        color: root.islandForeground
        font.family: root.bar ? root.bar.fontFamily : Style.font.family
        font.pixelSize: Style.font.body
        anchors.verticalCenter: parent.verticalCenter

        readonly property bool needsScroll: implicitWidth > scrollClip.width

        NumberAnimation on x {
          running: labelText.needsScroll && root.isPlaying && root.visible && !Style.reduceMotion
          onRunningChanged: if (!running) labelText.x = 0
          loops: Animation.Infinite
          duration: Style.duration(Math.max(6000, labelText.implicitWidth * 25))
          from: scrollClip.width
          to: -labelText.implicitWidth
          easing.type: Easing.Linear
        }
      }

      MouseArea {
        anchors.fill: parent
        cursorShape: root.canRaiseActivePlayer ? Qt.PointingHandCursor : Qt.ArrowCursor
        onClicked: root.raiseActivePlayer()
      }
    }

    // The volume reads as an icon and a percentage. The wheel steps it by 5%, and a click toggles mute.
    Item {
      id: volumeArea
      width: volumeRow.implicitWidth + Style.space(8)
      height: volumeRow.implicitHeight + Style.space(4)
      anchors.verticalCenter: parent.verticalCenter

      Row {
        id: volumeRow
        anchors.centerIn: parent
        spacing: Style.space(4)

        Text {
          textFormat: Text.PlainText
          text: Model.volumeGlyph(root.volumePercent, root.muted)
          color: root.islandForeground
          font.family: root.bar ? root.bar.fontFamily : Style.font.family
          font.pixelSize: Style.font.icon
          anchors.verticalCenter: parent.verticalCenter
        }

        Text {
          textFormat: Text.PlainText
          text: I18n.formatNumber(root.volumePercent) + "%"
          color: Qt.darker(root.islandForeground, root.muted ? 1.8 : 1.0)
          font.family: root.bar ? root.bar.fontFamily : Style.font.family
          font.pixelSize: Style.font.body
          anchors.verticalCenter: parent.verticalCenter
        }
      }

      MouseArea {
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: root.toggleMute()
        onWheel: function(wheel) {
          if (wheel.angleDelta.y > 0) root.stepVolume(1)
          else if (wheel.angleDelta.y < 0) root.stepVolume(-1)
        }
      }
    }
  }
}
