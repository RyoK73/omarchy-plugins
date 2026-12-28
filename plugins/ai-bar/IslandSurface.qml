import QtQuick
import qs.Commons
import qs.Commons as Commons

// plugins/ai-bar, plugins/island-cap and plugins/media-bar each hold an identical copy, because each plugin is linked on its own.
Item {
  id: root

  property string roundedSide: "none"
  property real cornerRadius: height / 2

  readonly property bool startRounded: roundedSide === "start" || roundedSide === "both"
  readonly property bool endRounded: roundedSide === "end" || roundedSide === "both"
  readonly property real overhangStart: startRounded ? 0 : cornerRadius
  readonly property real overhangEnd: endRounded ? 0 : cornerRadius
  readonly property real borderWidth: Style.space(2)
  readonly property color baseColor: Commons.Color.popups.background

  clip: true

  Rectangle {
    id: shape
    x: -root.overhangStart
    width: root.width + root.overhangStart + root.overhangEnd
    height: root.height
    radius: root.cornerRadius
    color: root.baseColor
    border.color: Commons.Color.popups.border
    border.width: root.borderWidth

    Rectangle {
      id: hollow
      anchors.fill: parent
      anchors.margins: root.borderWidth
      radius: Math.max(0, root.cornerRadius - root.borderWidth)

      readonly property real highlightStart: height > 0 ? Math.max(0, 1 - Style.space(6) / height) : 1
      readonly property real shadowEnd: height > 0 ? Math.min(highlightStart, Style.space(20) / height) : 0

      gradient: Gradient {
        GradientStop { position: 0; color: "black" }
        GradientStop { position: hollow.shadowEnd; color: root.baseColor }
        GradientStop { position: hollow.highlightStart; color: root.baseColor }
        GradientStop { position: 1; color: Qt.tint(root.baseColor, Qt.rgba(1, 1, 1, 0.1)) }
      }
    }

    Repeater {
      model: [0.75, 0.6, 0.45, 0.3, 0.15]

      Rectangle {
        required property int index
        required property real modelData
        anchors.fill: parent
        anchors.margins: root.borderWidth + index
        radius: Math.max(0, root.cornerRadius - root.borderWidth - index)
        color: "transparent"
        border.width: 1
        border.color: Qt.rgba(0, 0, 0, modelData)
      }
    }
  }
}
