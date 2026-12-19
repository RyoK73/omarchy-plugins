import QtQuick
import Quickshell
import Quickshell.Services.Mpris
import Quickshell.Services.Pipewire
import "Model.js" as Model

// Service holds the playback and volume state of the music bar, and shows one MusicBarWindow per screen.
Item {
  id: root

  // shell and manifest are filled in by the Omarchy shell when it creates the service.
  property var shell: null
  property var manifest: null

  readonly property var players: Mpris.players ? Mpris.players.values : []
  readonly property var activePlayer: Model.pickActivePlayer(players)
  readonly property bool hasMedia: activePlayer !== null
  readonly property bool isPlaying: !!activePlayer && !!activePlayer.isPlaying
  readonly property string label: activePlayer ? Model.nowPlayingLabel(activePlayer.trackTitle, activePlayer.trackArtist) : ""

  readonly property var sink: Pipewire.defaultAudioSink
  readonly property bool hasSink: !!sink && !!sink.audio
  readonly property real volume: hasSink ? sink.audio.volume : 0
  readonly property bool muted: hasSink ? sink.audio.muted : false
  readonly property int volumePercent: Model.volumePercent(volume)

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

  Variants {
    model: Quickshell.screens

    MusicBarWindow {
      required property var modelData
      screen: modelData
      service: root
    }
  }
}
