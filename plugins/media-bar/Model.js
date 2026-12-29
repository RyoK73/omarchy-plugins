// Model.js holds the pure logic of the music bar, so that it can be tested without Quickshell.

var glyphPlay = "\u{F040A}";
var glyphPause = "\u{F03E4}";
var glyphPrevious = "\u{F04AE}";
var glyphNext = "\u{F04AD}";
var glyphMusic = "\u{F075A}";
var glyphMuted = "\u{F0581}";
var glyphLow = "\u{F057F}";
var glyphMedium = "\u{F0580}";
var glyphHigh = "\u{F057E}";

var volumeStep = 0.05;

function hasTrack(player) {
  return !!player && !!(player.trackTitle || player.trackArtist);
}

// pickActivePlayer returns the playing player if there is one, else the first player that has track info, else null.
function pickActivePlayer(players) {
  if (!players) return null;
  var fallback = null;
  for (var i = 0; i < players.length; i++) {
    var p = players[i];
    if (!hasTrack(p)) continue;
    if (p.isPlaying) return p;
    if (!fallback) fallback = p;
  }
  return fallback;
}

// nowPlayingLabel joins the title and the artist, and returns the title alone when there is no artist.
function nowPlayingLabel(title, artist) {
  if (!title) return artist || "";
  return artist ? title + "  ·  " + artist : title;
}

// stepVolume moves a 0..1 volume by direction steps of 5%, and clamps the result to 0..1.
function stepVolume(current, direction) {
  var steps = Math.round((Number(current) || 0) / volumeStep) + direction;
  var next = Math.round(steps * volumeStep * 100) / 100;
  return Math.max(0, Math.min(1, next));
}

function volumePercent(volume) {
  return Math.round((Number(volume) || 0) * 100);
}

function volumeGlyph(percent, muted) {
  if (muted || percent <= 0) return glyphMuted;
  if (percent < 34) return glyphLow;
  if (percent < 67) return glyphMedium;
  return glyphHigh;
}

if (typeof module !== "undefined") {
  module.exports = {
    glyphPlay: glyphPlay,
    glyphPause: glyphPause,
    glyphPrevious: glyphPrevious,
    glyphNext: glyphNext,
    glyphMusic: glyphMusic,
    glyphMuted: glyphMuted,
    glyphLow: glyphLow,
    glyphMedium: glyphMedium,
    glyphHigh: glyphHigh,
    pickActivePlayer: pickActivePlayer,
    nowPlayingLabel: nowPlayingLabel,
    stepVolume: stepVolume,
    volumePercent: volumePercent,
    volumeGlyph: volumeGlyph,
  };
}
