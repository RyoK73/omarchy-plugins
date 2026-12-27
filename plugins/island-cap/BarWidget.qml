import QtQuick
import qs.Ui
import qs.Commons

BarWidget {
  id: root
  moduleName: "taruroma.island-cap"

  readonly property string edge: setting("edge", "start") === "end" ? "end" : "start"
  readonly property real islandHeight: barSize - Style.space(6)

  implicitWidth: Math.round(islandHeight / 2)
  implicitHeight: barSize

  IslandSurface {
    anchors.verticalCenter: parent.verticalCenter
    width: parent.width
    height: root.islandHeight
    roundedSide: root.edge
  }
}
