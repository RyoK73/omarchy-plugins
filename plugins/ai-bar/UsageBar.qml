import QtQuick
import qs.Commons
import qs.Commons as Commons

Rectangle {
  id: bar

  required property real fill
  required property color fillColor

  height: Style.space(8)
  radius: height / 2
  color: Qt.alpha(Commons.Color.popups.text, 0.2)

  Rectangle {
    visible: bar.fill > 0
    width: Math.max(height, parent.width * bar.fill)
    height: parent.height
    radius: parent.radius
    color: bar.fillColor
  }
}
