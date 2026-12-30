import QtQuick
import qs.Ui
import qs.Commons
import "../ryok73.shared"

BarWidget {
  id: root
  moduleName: "ryok73.island-cap"

  readonly property string edge: setting("edge", "start") === "end" ? "end" : "start"
  readonly property real islandHeight: barSize - Style.space(10)

  implicitWidth: Math.round(islandHeight / 2)
  implicitHeight: barSize

  IslandSurface {
    anchors.bottom: parent.bottom
    width: parent.width
    height: root.islandHeight
    roundedSide: root.edge
  }
}
