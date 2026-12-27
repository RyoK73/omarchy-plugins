import QtQuick
import qs.Commons
import qs.Commons as Commons

Item {
  id: root

  property string iconText: ""
  property string text: ""
  property string tooltipText: ""
  property var bar: null
  property string fontFamily: Style.font.family
  property real iconSize: Style.bar.iconSize
  property real radius: height / 2
  property bool interactive: true

  default property alias faceData: face.data

  signal clicked()

  property var registeredBar: null
  // The bar's own press handler lies over its widgets and takes their presses, so it reports a held button here.
  property int heldButtons: Qt.NoButton

  readonly property bool pressed: enabled && (mouseArea.pressed || heldButtons !== Qt.NoButton)
  // The bar drops a tooltip whose target does not report this as true.
  readonly property bool tooltipHovered: visible && interactive && mouseArea.containsMouse
  readonly property color faceColor: Qt.tint(Commons.Color.popups.background, Util.alpha(Commons.Color.popups.text, 0.18))

  // The bar calls triggerPress for a click on a registered target.
  function triggerPress(button) {
    if (bar) bar.hideTooltip(root)
    if (enabled && button === Qt.LeftButton) clicked()
  }

  function syncClickRegistration() {
    if (registeredBar && registeredBar.unregisterClickTarget) registeredBar.unregisterClickTarget(root)
    registeredBar = bar
    if (registeredBar && registeredBar.registerClickTarget) registeredBar.registerClickTarget(root)
  }

  onBarChanged: syncClickRegistration()
  Component.onCompleted: syncClickRegistration()
  Component.onDestruction: if (registeredBar && registeredBar.unregisterClickTarget) registeredBar.unregisterClickTarget(root)

  implicitWidth: Style.space(34)
  implicitHeight: Style.space(34)
  opacity: enabled ? 1.0 : 0.4

  Repeater {
    model: 3

    Rectangle {
      required property int index
      x: -index
      y: Style.space(2) - index
      width: root.width + index * 2
      height: root.height + index * 2
      radius: root.radius + index
      color: Qt.rgba(0, 0, 0, 0.16)
      visible: !root.pressed
    }
  }

  Rectangle {
    id: face
    y: root.pressed ? Style.space(2) : 0
    width: root.width
    height: root.height
    radius: root.radius

    gradient: Gradient {
      GradientStop { position: 0; color: Qt.lighter(root.faceColor, 1.3) }
      GradientStop { position: 1; color: root.faceColor }
    }

    Rectangle {
      anchors.fill: parent
      radius: parent.radius
      color: Style.hoverFillFor(Commons.Color.popups.text, Commons.Color.accent)
      visible: mouseArea.containsMouse
    }

    Row {
      anchors.centerIn: parent
      spacing: Style.space(8)

      Text {
        textFormat: Text.PlainText
        visible: root.iconText !== ""
        text: root.iconText
        color: Commons.Color.popups.text
        font.family: root.fontFamily
        font.pixelSize: root.iconSize
        anchors.verticalCenter: parent.verticalCenter
      }

      Text {
        textFormat: Text.PlainText
        visible: root.text !== ""
        text: root.text
        color: Commons.Color.popups.text
        font.family: root.fontFamily
        font.pixelSize: Style.font.body
        anchors.verticalCenter: parent.verticalCenter
      }
    }
  }

  MouseArea {
    id: mouseArea
    anchors.fill: parent
    enabled: root.interactive
    hoverEnabled: true
    cursorShape: Qt.PointingHandCursor
    onClicked: root.clicked()
    onEntered: if (root.bar && root.tooltipText !== "") root.bar.showTooltip(root, root.tooltipText)
    onExited: if (root.bar) root.bar.hideTooltip(root)
  }
}
