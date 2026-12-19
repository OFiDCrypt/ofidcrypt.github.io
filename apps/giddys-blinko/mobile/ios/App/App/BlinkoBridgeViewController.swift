import Capacitor
import UIKit

/// The app's Capacitor screen. It adds the app's own Game Center plugin (GameCenterPlugin.swift) to the npm plugins Capacitor loads by itself.
class BlinkoBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GameCenterPlugin())
    }
}
