import QtQuick
import Quickshell.Services.Mpris
import Quickshell.Services.Pipewire
import qs.Ui
import qs.Commons
import qs.Commons as Commons
import "Model.js" as Model
import "../ryok73.shared"

BarWidget {
  id: root
  moduleName: "ryok73.musicbar"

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
  readonly property bool canPrevious: !!activePlayer && !!activePlayer.canGoPrevious
  readonly property bool canTogglePlaying: !!activePlayer && !!activePlayer.canTogglePlaying
  readonly property bool canNext: !!activePlayer && !!activePlayer.canGoNext

  readonly property var sink: Pipewire.defaultAudioSink
  readonly property bool hasSink: !!sink && !!sink.audio
  readonly property real volume: hasSink ? sink.audio.volume : 0
  readonly property bool muted: hasSink ? sink.audio.muted : false
  readonly property int volumePercent: Model.volumePercent(volume)
  readonly property string volumeText: percentText(volumePercent)
  readonly property string widestVolumeText: percentText(100)

  // canRaiseActivePlayer is true when the active player can be brought to the front.
  readonly property bool canRaiseActivePlayer: !!activePlayer && !!activePlayer.canRaise

  property bool popupOpen: false
  property bool showingVolume: false

  readonly property real openPanelIndicatorWidth: Math.round(row.implicitWidth * 0.55)

  Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  // PwObjectTracker keeps the default sink bound, so that its volume and mute state stay readable.
  PwObjectTracker { objects: root.sink ? [root.sink] : [] }

  function percentText(percent) {
    return I18n.formatNumber(percent) + "%"
  }

  function previous() {
    if (canPrevious) activePlayer.previous()
  }

  function next() {
    if (canNext) activePlayer.next()
  }

  function togglePlaying() {
    if (canTogglePlaying) activePlayer.togglePlaying()
  }

  function setVolume(value) {
    if (!hasSink) return
    sink.audio.muted = false
    sink.audio.volume = value
  }

  // stepVolume raises the volume by one step when direction is 1, and lowers it when direction is -1.
  function stepVolume(direction) {
    if (!hasSink) return
    setVolume(Model.stepVolume(sink.audio.volume, direction))
    showingVolume = true
    volumeReadout.restart()
  }

  function toggleMute() {
    if (hasSink) sink.audio.muted = !sink.audio.muted
  }

  // raiseActivePlayer brings the active player to the front. It does nothing when the player cannot be raised.
  function raiseActivePlayer() {
    if (!canRaiseActivePlayer) return
    close()
    activePlayer.raise()
  }

  function close() {
    popupOpen = false
  }

  Timer {
    id: volumeReadout
    interval: 1500
    onTriggered: root.showingVolume = false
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

  WheelHandler {
    acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
    onWheel: function(event) {
      if (event.angleDelta.y > 0) root.stepVolume(1)
      else if (event.angleDelta.y < 0) root.stepVolume(-1)
    }
  }

  Row {
    id: row
    x: root.contentInset
    anchors.verticalCenter: island.verticalCenter
    spacing: Style.space(12)

    // Transport controls keep previous, play, next in every language, matching their glyphs.
    Row {
      spacing: Style.space(12)
      anchors.verticalCenter: parent.verticalCenter
      LayoutMirroring.enabled: false
      LayoutMirroring.childrenInherit: true

      RaisedButton {
        iconText: Model.glyphPrevious
        tooltipText: strings.t("previous")
        bar: root.bar
        fontFamily: root.bar ? root.bar.fontFamily : Style.font.family
        enabled: root.canPrevious
        onClicked: root.previous()
      }

      RaisedButton {
        iconText: root.isPlaying ? Model.glyphPause : Model.glyphPlay
        tooltipText: root.isPlaying ? strings.t("pause") : strings.t("play")
        bar: root.bar
        fontFamily: root.bar ? root.bar.fontFamily : Style.font.family
        enabled: root.canTogglePlaying
        onClicked: root.togglePlaying()
      }

      RaisedButton {
        iconText: Model.glyphNext
        tooltipText: strings.t("next")
        bar: root.bar
        fontFamily: root.bar ? root.bar.fontFamily : Style.font.family
        enabled: root.canNext
        onClicked: root.next()
      }
    }

    // The title scrolls only while it is longer than the room for it, and only while the track plays.
    Item {
      id: titleBox
      width: Math.ceil(Math.max(volumeMetrics.width, Math.min(root.labelMaxWidth, labelText.implicitWidth)))
      height: labelText.implicitHeight
      anchors.verticalCenter: parent.verticalCenter

      function triggerPress(button) {
        if (button === Qt.LeftButton) root.popupOpen = !root.popupOpen
      }

      BarClickTarget {
        target: titleBox
        bar: root.bar
      }

      TextMetrics {
        id: volumeMetrics
        font: labelText.font
        text: root.widestVolumeText
      }

      Item {
        id: scrollClip
        anchors.fill: parent
        clip: true
        visible: !root.showingVolume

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
      }

      Text {
        textFormat: Text.PlainText
        anchors.centerIn: parent
        visible: root.showingVolume
        text: root.volumeText
        color: root.islandForeground
        font: labelText.font
      }

      MouseArea {
        anchors.fill: parent
        cursorShape: Qt.PointingHandCursor
        onClicked: titleBox.triggerPress(Qt.LeftButton)
      }
    }
  }

  IslandCard {
    id: card
    anchorItem: root
    bar: root.bar
    owner: root
    open: root.popupOpen
    contentWidth: card.fittedContentWidth(Style.space(400))
    contentHeight: card.fittedContentHeight(details.implicitHeight)

    MediaDetails {
      id: details
      width: parent.width
      barWidget: root
      strings: strings
      showArt: card.visible
    }
  }
}
