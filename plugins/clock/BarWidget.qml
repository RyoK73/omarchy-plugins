import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model
import "../ryok73.shared"

// Date/time label for the bar, and the host for the calendar popup.
//
// Left click reveals the calendar — asking "what is the date?" is what a
// click on a clock means — right click walks the common label formats, and
// middle click opens the timezone picker.
BarWidget {
  id: root
  moduleName: "omarchy.clock"

  property date displayDate: clock.date

  readonly property string configuredFormat: vertical
    ? setting("verticalFormat", "HH\n—\nmm")
    : setting("format", "MM/dd ddd HH:mm")
  readonly property string configuredAltFormat: vertical
    ? setting("verticalFormatAlt", "dd\nMMM\n'W'ww\n''yy")
    : setting("formatAlt", "d MMMM 'W'ww yyyy")

  readonly property var formatRing: Model.clockFormatRing(configuredFormat, configuredAltFormat, Model.clockFormats(vertical))

  // What the bar shows is what shell.json stores, so a cycled format is the
  // format from then on rather than something that reverts on restart.
  readonly property string activeFormat: configuredFormat

  // A seconds label needs the clock to tick sixty times as often, and a
  // repaint a second is a price only the formats that print seconds pay.
  readonly property bool showsSeconds: Model.clockNeedsSeconds(activeFormat)
  readonly property string displayText: formatted(displayDate)
  readonly property var verticalLines: displayText.split("\n")

  function refresh() {
    displayDate = new Date()
    if (panelLoader.item && panelLoader.item.refresh) panelLoader.item.refresh()
  }

  // The timer stops during suspend, so after a wake the label kept the time
  // from before it for up to a minute. Resyncing re-reads the time and arms
  // its next tick from now, and onDateChanged below puts the result on the
  // label. Unlike refresh() this leaves a month the user is browsing in the
  // calendar where it is.
  function resync() {
    clock.resync()
    if (panelLoader.item && panelLoader.item.resync) panelLoader.item.resync()
  }

  function cycleFormat() {
    var current = String(configuredFormat)
    var next = Model.nextClockFormat(formatRing, current)
    if (next === "" || next === current) return

    var entry = { id: root.moduleName }
    for (var key in root.settings) if (key !== "id") entry[key] = root.settings[key]
    entry[vertical ? "verticalFormat" : "format"] = next

    // Applied locally first so the label changes on the click itself; the
    // shell.json write comes back through the bar as the same value.
    root.settings = entry
    if (root.bar && root.bar.shell && typeof root.bar.shell.updateEntryInline === "function")
      root.bar.shell.updateEntryInline(root.moduleName, entry)
  }

  // Day and month names follow the Omarchy language, not the system locale,
  // which only catches up at the next login.
  readonly property var formatLocale: Qt.locale(I18n.formatLocale)

  // The ISO week goes in as a literal, so its digits are localized here the
  // way Qt localizes the rest of the format.
  function formatted(date, format) {
    var week = Model.isoWeekLiteral(date.getFullYear(), date.getMonth(), date.getDate())
    week = week.split("").map(function(digit) { return I18n.formatNumber(digit) }).join("")
    return date.toLocaleString(root.formatLocale, (format || activeFormat).replace(/ww/g, week))
  }

  // The time comes before the date, whichever order the format writes them in.
  readonly property var labelRuns: Model.clockFormatRuns(activeFormat).sort(function(left, right) { return right.prominent - left.prominent })
  readonly property int timeFontSize: Math.round(Style.font.body * 7 / 6)
  readonly property int dateFontSize: Math.round(Style.font.body * 0.75)
  readonly property real islandHeight: barSize - Style.space(10)

  // ---- Calendar popup. Shape contract for shell.summon/hide/toggle
  //      routing: Bar.findPanelWidget requires open/close/opened on the
  //      bar-widget root.
  readonly property bool opened: panelLoader.item ? panelLoader.item.opened === true : false

  function open() {
    if (panelLoader.item) panelLoader.item.open()
  }

  function close() {
    if (panelLoader.item) panelLoader.item.close()
  }

  function togglePanel() {
    if (panelLoader.item) panelLoader.item.toggle()
  }

  function toggleWeekStart() {
    if (panelLoader.item) panelLoader.item.toggleWeekStart()
  }

  // The clock fills more slot than it paints a mark for, at both
  // orientations: horizontally it is a text label in a padded slot, so the
  // dot takes the label width; vertically it is a stack of icon-sized lines,
  // so the dot takes one line — the same mark every icon widget gets, rather
  // than a rule running the height of the whole stack.
  readonly property real openPanelIndicatorWidth: labelRow.implicitWidth
  readonly property real openPanelIndicatorHeight: Math.max(Style.space(10), Math.round(Style.bar.iconSlot * 0.55))

  // Forwarded so this widget can stand in for the panel as the bar's popout
  // identity: Bar.requestPopout prefers closeForPopoutSwitch over close, and
  // KeyboardPanel reads popoutSwitchClosing back off its owner.
  readonly property bool popoutSwitchClosing: panelLoader.item ? panelLoader.item.popoutSwitchClosing === true : false

  function closeForPopoutSwitch() {
    if (panelLoader.item) panelLoader.item.closeForPopoutSwitch()
  }

  function injectPanel() {
    var target = panelLoader.item
    if (!target) return
    if ("bar" in target) target.bar = root.bar
    if ("settings" in target) target.settings = root.settings
    if ("anchorItem" in target) target.anchorItem = button
    if ("hostWidget" in target) target.hostWidget = root
  }

  readonly property real contentInset: vertical ? 0 : island.outerMargin + island.padding

  implicitWidth: button.implicitWidth + contentInset * 2
  implicitHeight: vertical ? button.implicitHeight : barSize

  onBarChanged: injectPanel()
  onSettingsChanged: injectPanel()

  WallClock {
    id: clock
    step: root.showsSeconds ? 1000 : 60000
    onDateChanged: root.displayDate = date
  }

  Loader {
    id: panelLoader
    active: true
    source: Qt.resolvedUrl("Panel.qml")
    visible: false
    onLoaded: {
      root.injectPanel()
      Qt.callLater(root.injectPanel)
    }
  }

  ShellIpc {
    target: "omarchy.clock"

    function refresh(): void { root.broadcast("refresh") }
    function resync(): void { root.broadcast("resync") }
    function cycleFormat(): void { root.cycleFormat() }
    function toggleWeekStart(): void { root.toggleWeekStart() }
    function open(): void { root.open() }
    function close(): void { root.close() }
    function show(): void { root.open() }
    function hide(): void { root.close() }
    function toggle(): void { root.togglePanel() }
  }

  IslandSurface {
    id: island
    visible: !root.vertical
    anchors.bottom: parent.bottom
    x: outerMargin
    width: parent.width - outerMargin * 2
    height: root.islandHeight
  }

  WidgetButton {
    id: button
    anchors.fill: parent
    anchors.topMargin: root.vertical ? 0 : root.barSize - root.islandHeight
    anchors.leftMargin: root.contentInset
    anchors.rightMargin: root.contentInset
    bar: root.bar
    // The island is dark, while the bar's own text color follows the wallpaper behind a clear bar.
    foreground: Commons.Color.popups.text
    text: root.vertical ? "" : root.displayText
    labelVisible: false
    hasVisualContent: root.vertical ? root.verticalLines.length > 0 : text !== ""
    fixedWidth: root.vertical ? -1 : Math.ceil(labelRow.implicitWidth)
    fixedHeight: root.vertical ? root.verticalLines.length * Style.bar.iconSlot : root.islandHeight
    verticalPadding: 8.75
    tooltipText: I18n.t("clock.toggleFormat")
    // The clock is text to read, not an icon to press, so a click never
    // shrinks it; the format it cycles to, or the panel it opens, is feedback.
    pressFeedbackButtons: Qt.NoButton

    onPressed: function(b) {
      if (b === Qt.RightButton) root.cycleFormat()
      else if (b === Qt.MiddleButton) { if (root.bar) root.bar.run("omarchy-menu-timezone") }
      else root.togglePanel()
    }

    FontMetrics {
      id: timeMetrics
      font.family: button.fontFamily
      font.pixelSize: root.timeFontSize
      font.bold: true
    }

    TextMetrics {
      id: timeFigure
      font: timeMetrics.font
      text: "0"
    }

    TextMetrics {
      id: dateFigure
      font.family: button.fontFamily
      font.pixelSize: root.dateFontSize
      text: "0"
    }

    Row {
      id: labelRow
      visible: !root.vertical
      anchors.centerIn: parent
      spacing: Math.round(root.islandHeight / 2)

      // A shared baseline makes the smaller date look low, so it is raised until its figures center on the time's figures.
      readonly property real dateLift: (timeFigure.tightBoundingRect.height - dateFigure.tightBoundingRect.height) / 2

      Rectangle {
        id: dial
        anchors.verticalCenter: parent ? parent.top : undefined
        anchors.verticalCenterOffset: timeMetrics.ascent - timeFigure.tightBoundingRect.height / 2
        width: Style.space(30)
        height: width
        radius: width / 2
        color: "transparent"
        border.width: Style.space(2)
        border.color: button.foreground

        Repeater {
          model: [
            { angle: (root.displayDate.getHours() % 12) * 30 + root.displayDate.getMinutes() * 0.5, reach: 0.27, thickness: Style.space(3) },
            { angle: root.displayDate.getMinutes() * 6, reach: 0.4,thickness: Style.space(2) }
          ]

          Rectangle {
            required property var modelData
            x: (dial.width - width) / 2
            y: dial.height / 2 - height
            width: modelData.thickness
            height: dial.height * modelData.reach
            radius: width / 2
            color: button.foreground
            transformOrigin: Item.Bottom
            rotation: modelData.angle
            antialiasing: true
          }
        }
      }

      Repeater {
        model: root.labelRuns

        Text {
          required property var modelData
          anchors.baseline: parent ? parent.top : undefined
          anchors.baselineOffset: timeMetrics.ascent - (modelData.prominent ? 0 : labelRow.dateLift)
          textFormat: Text.PlainText
          text: root.formatted(root.displayDate, modelData.format)
          color: button.foreground
          opacity: modelData.prominent ? 1 : 0.65
          font.family: button.fontFamily
          font.pixelSize: modelData.prominent ? root.timeFontSize : root.dateFontSize
          font.bold: modelData.prominent
          renderType: Text.NativeRendering
        }
      }
    }

    Column {
      visible: root.vertical
      anchors.fill: parent

      Repeater {
        model: root.verticalLines

        OpticalGlyph {
          required property string modelData
          width: button.width
          height: Style.bar.iconSlot
          text: modelData
          fontFamily: button.fontFamily
          fontSize: modelData.length > 3
            ? button.fontSize * 0.9
            : button.fontSize
          color: button.foreground
        }
      }
    }
  }
}
