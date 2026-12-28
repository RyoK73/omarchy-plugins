import QtQuick

// The bar lays its own press handler over widgets, so an item takes clicks on the bar only while it is registered.
// The bar then calls triggerPress(button) on the target.
QtObject {
  id: root

  required property Item target
  property var bar: null
  property var registeredBar: null

  function syncRegistration() {
    if (registeredBar && registeredBar.unregisterClickTarget) registeredBar.unregisterClickTarget(target)
    registeredBar = bar
    if (registeredBar && registeredBar.registerClickTarget) registeredBar.registerClickTarget(target)
  }

  onBarChanged: syncRegistration()
  Component.onCompleted: syncRegistration()
  Component.onDestruction: if (registeredBar && registeredBar.unregisterClickTarget) registeredBar.unregisterClickTarget(target)
}
