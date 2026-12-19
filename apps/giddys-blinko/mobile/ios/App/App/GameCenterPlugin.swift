import Capacitor
import GameKit
import UIKit

/// Game Center for Giddy's Blinko (iPhone and iPad only), called from mobile/native/blinko-native.js as the "GameCenter" plugin.
/// signIn: Apple's own sign-in (silent when the phone already has a Game Center account).
/// submitScore: sends a round's points to a leaderboard.  showLeaderboard: opens Game Center's leaderboard screen.
/// Registered by BlinkoBridgeViewController (this app only; it is not an npm plugin).
@objc(GameCenterPlugin)
public class GameCenterPlugin: CAPPlugin, CAPBridgedPlugin, GKGameCenterControllerDelegate {
    public let identifier = "GameCenterPlugin"
    public let jsName = "GameCenter"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submitScore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showLeaderboard", returnType: CAPPluginReturnPromise)
    ]

    private var signInCalls: [CAPPluginCall] = []
    private var handlerSet = false

    @objc public func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let player = GKLocalPlayer.local
            if player.isAuthenticated {
                call.resolve(self.playerInfo())
                return
            }
            self.signInCalls.append(call)
            if self.handlerSet { return }
            self.handlerSet = true
            // Apple may call this more than once (for example when the player signs in later in Settings).
            player.authenticateHandler = { [weak self] viewController, error in
                guard let self = self else { return }
                if let viewController = viewController {
                    self.bridge?.viewController?.present(viewController, animated: true)
                    return
                }
                let calls = self.signInCalls
                self.signInCalls.removeAll()
                if GKLocalPlayer.local.isAuthenticated {
                    calls.forEach { $0.resolve(self.playerInfo()) }
                } else {
                    // Not signed in (cancelled, or Game Center is off on this phone): the game carries on without it.
                    var info = self.playerInfo()
                    if let error = error { info["error"] = error.localizedDescription }
                    calls.forEach { $0.resolve(info) }
                }
            }
        }
    }

    @objc public func submitScore(_ call: CAPPluginCall) {
        guard let leaderboardId = call.getString("leaderboardId"), !leaderboardId.isEmpty else {
            call.reject("leaderboardId is required")
            return
        }
        let score = call.getInt("score") ?? Int(call.getDouble("score") ?? 0)
        guard GKLocalPlayer.local.isAuthenticated else {
            call.reject("Not signed in to Game Center")
            return
        }
        GKLeaderboard.submitScore(score, context: 0, player: GKLocalPlayer.local, leaderboardIDs: [leaderboardId]) { error in
            if let error = error {
                call.reject(error.localizedDescription, nil, error)
            } else {
                call.resolve()
            }
        }
    }

    @objc public func showLeaderboard(_ call: CAPPluginCall) {
        let leaderboardId = call.getString("leaderboardId") ?? ""
        DispatchQueue.main.async {
            guard GKLocalPlayer.local.isAuthenticated else {
                call.reject("Not signed in to Game Center")
                return
            }
            let screen: GKGameCenterViewController
            if leaderboardId.isEmpty {
                screen = GKGameCenterViewController(state: .leaderboards)
            } else {
                screen = GKGameCenterViewController(leaderboardID: leaderboardId, playerScope: .global, timeScope: .allTime)
            }
            screen.gameCenterDelegate = self
            guard let presenter = self.bridge?.viewController else {
                call.reject("No screen to show Game Center on")
                return
            }
            presenter.present(screen, animated: true)
            call.resolve()
        }
    }

    public func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
        gameCenterViewController.dismiss(animated: true)
    }

    private func playerInfo() -> [String: Any] {
        let player = GKLocalPlayer.local
        return [
            "authenticated": player.isAuthenticated,
            "displayName": player.isAuthenticated ? player.displayName : ""
        ]
    }
}
