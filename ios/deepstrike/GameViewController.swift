import CoreHaptics
import UIKit
import WebKit

/// Serves the bundled 17x30 files on a private scheme so module URLs with ?v= still resolve.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let lock = NSLock()
    private var stopped = Set<ObjectIdentifier>()

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let id = ObjectIdentifier(urlSchemeTask as AnyObject)
        guard let url = urlSchemeTask.request.url else {
            finish(urlSchemeTask, id: id, status: 400, data: Data(), mime: "text/plain")
            return
        }
        let rel = relativePath(url)
        guard let file = fileURL(rel) else {
            finish(urlSchemeTask, id: id, status: 404, data: Data(), mime: "text/plain")
            return
        }
        do {
            let data = try Data(contentsOf: file)
            finish(urlSchemeTask, id: id, status: 200, data: data, mime: mimeType(file))
        } catch {
            finish(urlSchemeTask, id: id, status: 404, data: Data(), mime: "text/plain")
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        lock.lock()
        stopped.insert(ObjectIdentifier(urlSchemeTask as AnyObject))
        lock.unlock()
    }

    private func relativePath(_ url: URL) -> String {
        var path = url.path
        if path.hasPrefix("/") { path.removeFirst() }
        if path.isEmpty || path.hasSuffix("/") { path += "index.html" }
        return (path as NSString).standardizingPath
    }

    private func fileURL(_ relative: String) -> URL? {
        guard !relative.isEmpty, !relative.hasPrefix("/"), !relative.contains("..") else { return nil }
        guard let root = Bundle.main.resourceURL?.appendingPathComponent("web", isDirectory: true) else { return nil }
        let file = root.appendingPathComponent(relative)
        let rootPath = root.standardizedFileURL.path
        let filePath = file.standardizedFileURL.path
        guard filePath == rootPath || filePath.hasPrefix(rootPath + "/"),
              FileManager.default.fileExists(atPath: filePath) else { return nil }
        return file
    }

    private func mimeType(_ file: URL) -> String {
        switch file.pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "webmanifest": return "application/manifest+json"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "glb": return "model/gltf-binary"
        case "ogg": return "audio/ogg"
        case "m4a": return "audio/mp4"
        case "mp3": return "audio/mpeg"
        case "wav": return "audio/wav"
        case "txt", "md": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }

    private func finish(_ task: WKURLSchemeTask, id: ObjectIdentifier, status: Int, data: Data, mime: String) {
        lock.lock()
        let halted = stopped.contains(id)
        lock.unlock()
        if halted { return }
        guard let url = task.request.url else { return }
        let response = HTTPURLResponse(
            url: url,
            statusCode: status,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": mime,
                "Content-Length": String(data.count),
                "Access-Control-Allow-Origin": "*",
                "Cache-Control": "no-store"
            ]
        )
        guard let response else { return }
        task.didReceive(response)
        if !data.isEmpty { task.didReceive(data) }
        task.didFinish()
    }
}

/// The game posts `{kind}` to `webkit.messageHandlers.haptic`.
/// Generators stay alive and are prepared ahead of the tap.
/// Core Haptics plays a distinct pattern when the device supports it.
/// Otherwise the 17x61 UIKit taps play, with short sequences for the new kinds.
/// `off` stops an in-flight pattern (haptics switched off, or the sortie paused).
/// `boom` is the bunker detonation. Its rumble builds for 2.85s.
/// `shock` is the separate slam when the shockwave reaches the camera (`NK.r >= 2.6`).
final class HapticBridge: NSObject, WKScriptMessageHandler {
    private let lightGen = UIImpactFeedbackGenerator(style: .light)
    private let mediumGen = UIImpactFeedbackGenerator(style: .medium)
    private let heavyGen = UIImpactFeedbackGenerator(style: .heavy)
    private let softGen = UIImpactFeedbackGenerator(style: .soft)
    private let rigidGen = UIImpactFeedbackGenerator(style: .rigid)
    private let noteGen = UINotificationFeedbackGenerator()

    private let supportsCore: Bool
    private var engine: CHHapticEngine?
    private var coreReady = false
    private var coreFailed = false
    private var starting = false
    private var patterns: [String: CHHapticPattern] = [:]
    private var boomHit: CHHapticPatternPlayer?
    private var shockPlayer: CHHapticPatternPlayer?
    private var rumblePlayer: CHHapticPatternPlayer?
    private var oneShots: [CHHapticPatternPlayer] = []
    private var fallbackGen = 0
    private var pendingKind: String?
    private var pendingAt: TimeInterval = 0
    private var pendingSec: TimeInterval?
    private var coreFault = false
    private var startFailures = 0

    private enum BridgeError: Error {
        case missingPattern
    }

    /// Intensity of the bunker rumble. Time 0 is detonation. The camera shock is at 2.6s.
    private static let boomMarks: [(TimeInterval, Float)] = [
        (0.00, 0.22),
        (0.40, 0.32),
        (1.10, 0.48),
        (1.80, 0.68),
        (2.35, 0.90),
        (2.60, 1.00),
        (2.85, 0.34)
    ]

    override init() {
        supportsCore = CHHapticEngine.capabilitiesForHardware().supportsHaptics
        super.init()
        prepareUIKit()
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(warm),
            name: UIApplication.didBecomeActiveNotification,
            object: nil
        )
        if supportsCore { startEngine() }
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    @objc func warm() {
        prepareUIKit()
        if supportsCore && !coreFailed && !coreReady { startEngine() }
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        let body = message.body as? [String: Any]
        var kind = "menu"
        if let value = body?["kind"] as? String {
            kind = value
        } else if let value = message.body as? String {
            kind = value
        }
        let at = Self.number(body?["at"]) ?? 0
        let sec = Self.number(body?["sec"])
        let run = { [weak self] in
            self?.play(kind, at: at, sec: sec)
        }
        if Thread.isMainThread {
            run()
        } else {
            DispatchQueue.main.async(execute: run)
        }
    }

    private func play(_ kind: String, at: TimeInterval, sec: TimeInterval?) {
        if kind == "off" {
            pendingKind = nil
            stopCore()
            fallbackGen += 1
            return
        }
        prepareUIKit()
        if supportsCore && !coreFailed && coreReady {
            if playCore(kind, at: at, sec: sec) { return }
            if coreFault {
                coreFault = false
                coreReady = false
                startEngine()
            }
            legacy(kind, at: at, sec: sec)
            return
        }
        if supportsCore && !coreFailed {
            pendingKind = kind
            pendingAt = at
            pendingSec = sec
            startEngine()
            return
        }
        legacy(kind, at: at, sec: sec)
    }

    private func startEngine() {
        guard supportsCore, !coreFailed, !coreReady, !starting else { return }
        starting = true
        if engine == nil {
            do {
                let created = try CHHapticEngine()
                created.playsHapticsOnly = true
                created.isAutoShutdownEnabled = false
                created.stoppedHandler = { [weak self] _ in
                    DispatchQueue.main.async {
                        self?.coreReady = false
                        self?.clearPlayers()
                    }
                }
                created.resetHandler = { [weak self] in
                    DispatchQueue.main.async { self?.engineDidReset() }
                }
                engine = created
            } catch {
                starting = false
                coreFailed = true
                NSLog("deepstrike haptics: \(error.localizedDescription)")
                flushPendingAsLegacy()
                return
            }
        }
        engine?.start { [weak self] error in
            DispatchQueue.main.async {
                guard let self else { return }
                self.starting = false
                if let error {
                    self.coreReady = false
                    self.startFailures += 1
                    if self.startFailures >= 3 { self.coreFailed = true }
                    NSLog("deepstrike haptics start: \(error.localizedDescription)")
                    self.flushPendingAsLegacy()
                    return
                }
                self.startFailures = 0
                do {
                    try self.buildPlayers()
                    self.coreReady = true
                    self.flushPendingAsCore()
                } catch {
                    self.coreFailed = true
                    self.coreReady = false
                    NSLog("deepstrike haptics pattern: \(error.localizedDescription)")
                    self.flushPendingAsLegacy()
                }
            }
        }
    }

    private func engineDidReset() {
        coreReady = false
        clearPlayers()
        guard let engine else { return }
        starting = true
        engine.start { [weak self] error in
            DispatchQueue.main.async {
                guard let self else { return }
                self.starting = false
                if error != nil {
                    self.coreReady = false
                    return
                }
                do {
                    try self.buildPlayers()
                    self.coreReady = true
                } catch {
                    self.coreFailed = true
                    self.coreReady = false
                }
            }
        }
    }

    private func buildPlayers() throws {
        guard let engine else { throw BridgeError.missingPattern }
        patterns = try Self.makePatterns()
        guard let hit = patterns["boomHit"], let shock = patterns["shock"] else {
            throw BridgeError.missingPattern
        }
        boomHit = try engine.makePlayer(with: hit)
        shockPlayer = try engine.makePlayer(with: shock)
        rumblePlayer = nil
        oneShots.removeAll()
    }

    private func flushPendingAsCore() {
        guard let kind = pendingKind else { return }
        let at = pendingAt
        let sec = pendingSec
        pendingKind = nil
        if playCore(kind, at: at, sec: sec) { return }
        if coreFault {
            coreFault = false
            coreReady = false
            startEngine()
        }
        legacy(kind, at: at, sec: sec)
    }

    private func flushPendingAsLegacy() {
        guard let kind = pendingKind else { return }
        let at = pendingAt
        let sec = pendingSec
        pendingKind = nil
        legacy(kind, at: at, sec: sec)
    }

    private func playCore(_ kind: String, at: TimeInterval, sec: TimeInterval?) -> Bool {
        guard let engine else {
            coreFault = true
            return false
        }
        do {
            switch kind {
            case "boom":
                fallbackGen += 1
                guard let boomHit else { return false }
                let rumble = try Self.rumblePattern(from: 0, duration: 2.85)
                try? rumblePlayer?.stop(atTime: CHHapticTimeImmediate)
                rumblePlayer = try engine.makePlayer(with: rumble)
                try? boomHit.stop(atTime: CHHapticTimeImmediate)
                try boomHit.start(atTime: CHHapticTimeImmediate)
                try rumblePlayer?.start(atTime: CHHapticTimeImmediate)
            case "rumble":
                let span = sec ?? max(0.15, 2.85 - at)
                let rumble = try Self.rumblePattern(from: at, duration: span)
                try? rumblePlayer?.stop(atTime: CHHapticTimeImmediate)
                rumblePlayer = try engine.makePlayer(with: rumble)
                try rumblePlayer?.start(atTime: CHHapticTimeImmediate)
            case "shock":
                guard let shockPlayer else { return false }
                try? shockPlayer.stop(atTime: CHHapticTimeImmediate)
                try shockPlayer.start(atTime: CHHapticTimeImmediate)
            case "crash":
                stopCore()
                fallbackGen += 1
                guard try firePattern(kind, engine) else { return false }
            default:
                guard try firePattern(kind, engine) else { return false }
            }
            return true
        } catch {
            coreFault = true
            return false
        }
    }

    private func firePattern(_ kind: String, _ engine: CHHapticEngine) throws -> Bool {
        guard let pattern = patterns[kind] else { return false }
        let player = try engine.makePlayer(with: pattern)
        oneShots.append(player)
        if oneShots.count > 8 {
            let old = oneShots.removeFirst()
            try? old.stop(atTime: CHHapticTimeImmediate)
        }
        try player.start(atTime: CHHapticTimeImmediate)
        return true
    }

    private func stopCore() {
        try? boomHit?.stop(atTime: CHHapticTimeImmediate)
        try? rumblePlayer?.stop(atTime: CHHapticTimeImmediate)
        try? shockPlayer?.stop(atTime: CHHapticTimeImmediate)
        for player in oneShots {
            try? player.stop(atTime: CHHapticTimeImmediate)
        }
        oneShots.removeAll()
    }

    private func clearPlayers() {
        boomHit = nil
        shockPlayer = nil
        rumblePlayer = nil
        oneShots.removeAll()
        patterns.removeAll()
    }

    private func prepareUIKit() {
        lightGen.prepare()
        mediumGen.prepare()
        heavyGen.prepare()
        softGen.prepare()
        rigidGen.prepare()
        noteGen.prepare()
    }

    /// Same UIKit taps as 17x61 for the original kinds. New kinds get a short sequence.
    private func legacy(_ kind: String, at: TimeInterval, sec: TimeInterval?) {
        switch kind {
        case "crash":
            fallbackGen += 1
            stopCore()
            noteGen.notificationOccurred(.error)
            noteGen.prepare()
        case "kill", "hit", "sam":
            noteGen.notificationOccurred(.warning)
            noteGen.prepare()
        case "wire", "full":
            heavyGen.impactOccurred()
            heavyGen.prepare()
        case "release", "fuel", "lock":
            mediumGen.impactOccurred()
            mediumGen.prepare()
        case "boom":
            fallbackGen += 1
            rigidGen.impactOccurred(intensity: 1)
            heavyGen.impactOccurred()
            rigidGen.prepare()
            heavyGen.prepare()
            uiRumble(from: 0, duration: 2.6, skipFirst: true)
        case "rumble":
            uiRumble(from: at, duration: sec ?? max(0.15, 2.85 - at), skipFirst: false)
        case "shock":
            heavyGen.impactOccurred()
            heavyGen.prepare()
            later(0.07) { bridge in
                bridge.heavyGen.impactOccurred(intensity: 0.75)
                bridge.heavyGen.prepare()
            }
        case "strike":
            rigidGen.impactOccurred(intensity: 0.95)
            rigidGen.prepare()
            later(0.04) { bridge in
                bridge.heavyGen.impactOccurred(intensity: 0.6)
                bridge.heavyGen.prepare()
            }
        case "burst":
            heavyGen.impactOccurred()
            heavyGen.prepare()
            later(0.12) { bridge in
                bridge.heavyGen.impactOccurred(intensity: 0.72)
                bridge.heavyGen.prepare()
            }
            later(0.28) { bridge in
                bridge.heavyGen.impactOccurred(intensity: 0.5)
                bridge.heavyGen.prepare()
            }
        case "miss":
            mediumGen.impactOccurred(intensity: 0.6)
            mediumGen.prepare()
            later(0.08) { bridge in
                bridge.softGen.impactOccurred(intensity: 0.45)
                bridge.softGen.prepare()
            }
        case "launch":
            lightGen.impactOccurred()
            lightGen.prepare()
            later(0.06) { bridge in
                bridge.lightGen.impactOccurred(intensity: 0.55)
                bridge.lightGen.prepare()
            }
        case "cat":
            rigidGen.impactOccurred(intensity: 0.65)
            rigidGen.prepare()
            later(0.12) { bridge in
                bridge.mediumGen.impactOccurred(intensity: 0.7)
                bridge.mediumGen.prepare()
            }
        case "bolter":
            heavyGen.impactOccurred(intensity: 0.55)
            heavyGen.prepare()
        case "flare":
            lightGen.impactOccurred(intensity: 0.55)
            lightGen.prepare()
            later(0.05) { bridge in
                bridge.softGen.impactOccurred(intensity: 0.35)
                bridge.softGen.prepare()
            }
        case "gate":
            lightGen.impactOccurred(intensity: 0.7)
            lightGen.prepare()
            later(0.06) { bridge in
                bridge.lightGen.impactOccurred(intensity: 0.45)
                bridge.lightGen.prepare()
            }
        case "complete":
            lightGen.impactOccurred(intensity: 0.4)
            lightGen.prepare()
            later(0.11) { bridge in
                bridge.lightGen.impactOccurred(intensity: 0.65)
                bridge.lightGen.prepare()
            }
            later(0.22) { bridge in
                bridge.mediumGen.impactOccurred(intensity: 0.8)
                bridge.mediumGen.prepare()
            }
        default:
            lightGen.impactOccurred()
            lightGen.prepare()
        }
    }

    private func uiRumble(from start: TimeInterval, duration: TimeInterval, skipFirst: Bool) {
        let token = fallbackGen
        let slice = min(2.85, max(0.15, duration))
        var delay = skipFirst ? 0.4 : 0.0
        while delay < slice - 0.02 {
            let when = delay
            let level = min(Float(1), max(Float(0.2), Self.boomLevel(start + when)))
            DispatchQueue.main.asyncAfter(deadline: .now() + when) { [weak self] in
                guard let self, self.fallbackGen == token else { return }
                self.heavyGen.impactOccurred(intensity: CGFloat(level))
                self.heavyGen.prepare()
            }
            delay += 0.4
        }
    }

    private func later(_ delay: TimeInterval, _ fire: @escaping (HapticBridge) -> Void) {
        let token = fallbackGen
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            guard let self, self.fallbackGen == token else { return }
            fire(self)
        }
    }

    private static func number(_ any: Any?) -> Double? {
        (any as? NSNumber)?.doubleValue
    }

    private static func boomLevel(_ time: TimeInterval) -> Float {
        let marks = boomMarks
        if time <= marks[0].0 { return marks[0].1 }
        for index in 1..<marks.count {
            let left = marks[index - 1]
            let right = marks[index]
            if time <= right.0 {
                let span = right.0 - left.0
                let portion = span > 0 ? Float((time - left.0) / span) : Float(0)
                return left.1 + (right.1 - left.1) * portion
            }
        }
        return marks[marks.count - 1].1
    }

    private static func rumblePattern(from start: TimeInterval, duration: TimeInterval) throws -> CHHapticPattern {
        let begin = min(max(0, start), 2.7)
        let dur = min(2.85, max(0.2, duration))
        var points: [(TimeInterval, Float)] = [(0, boomLevel(begin))]
        for mark in boomMarks {
            let rel = mark.0 - begin
            if rel > 0.03 && rel < dur - 0.04 {
                points.append((rel, mark.1))
            }
        }
        let endRel = dur - 0.02
        if let last = points.last, endRel > last.0 + 0.02 {
            points.append((endRel, boomLevel(begin + dur)))
        }
        var clean: [(TimeInterval, Float)] = []
        for point in points {
            let time = min(dur - 0.02, max(0, point.0))
            if let last = clean.last, time <= last.0 + 0.015 { continue }
            clean.append((time, min(Float(1), max(Float(0), point.1))))
        }
        if clean.isEmpty { clean = [(0, boomLevel(begin))] }
        if clean.count < 2 {
            let gap = min(dur - 0.02, clean[0].0 + 0.05)
            let bumped = gap > clean[0].0 + 0.015 ? gap : clean[0].0 + 0.02
            let time = min(dur - 0.015, max(clean[0].0 + 0.02, bumped))
            clean.append((time, boomLevel(begin + time)))
        }
        let controls = clean.map { point in
            CHHapticParameterCurve.ControlPoint(relativeTime: point.0, value: point.1)
        }
        let curve = CHHapticParameterCurve(
            parameterID: .hapticIntensityControl,
            controlPoints: controls,
            relativeTime: 0
        )
        return try pattern([hold(0, dur, 1, 0.15)], curves: [curve])
    }

    private static func makePatterns() throws -> [String: CHHapticPattern] {
        var out: [String: CHHapticPattern] = [:]
        out["menu"] = try pattern([tap(0, 0.36, 0.45)])
        out["gun"] = try pattern([tap(0, 0.50, 0.98)])
        out["close"] = try pattern([tap(0, 0.52, 0.34)])
        out["lock"] = try pattern([tap(0, 0.74, 0.66)])
        out["release"] = try pattern([tap(0, 0.76, 0.30)])
        out["fuel"] = try pattern([tap(0, 0.80, 0.28), hold(0.03, 0.10, 0.34, 0.14)])
        out["sam"] = try pattern([tap(0, 0.88, 0.78), tap(0.13, 0.55, 0.82)])
        out["hit"] = try pattern([tap(0, 0.98, 0.95), hold(0.02, 0.12, 0.50, 0.42)])
        out["kill"] = try pattern([tap(0, 1, 0.55), tap(0.07, 0.82, 0.28)])
        out["full"] = try pattern([tap(0, 0.72, 0.28), tap(0.11, 0.95, 0.24), tap(0.24, 0.75, 0.26)])
        out["wire"] = try pattern([tap(0, 1, 0.16), tap(0.15, 0.84, 0.20), hold(0.02, 0.20, 0.50, 0.10)])
        out["crash"] = try pattern([tap(0, 1, 0.18), tap(0.05, 0.92, 0.88), hold(0.08, 0.48, 0.70, 0.18)])
        out["flare"] = try pattern([tap(0, 0.44, 0.86), hold(0.02, 0.16, 0.22, 0.40)])
        out["cat"] = try pattern([hold(0, 0.22, 0.48, 0.16), tap(0.18, 0.70, 0.40)])
        out["launch"] = try pattern([tap(0, 0.40, 0.74), hold(0.02, 0.16, 0.30, 0.48)])
        out["bolter"] = try pattern([tap(0, 0.64, 0.22), hold(0.02, 0.12, 0.32, 0.12)])
        out["gate"] = try pattern([tap(0, 0.42, 0.82), tap(0.065, 0.34, 0.70)])
        out["complete"] = try pattern([tap(0, 0.34, 0.48), tap(0.11, 0.52, 0.50), tap(0.24, 0.74, 0.46)])
        out["strike"] = try pattern([tap(0, 0.90, 0.92), tap(0.04, 0.58, 0.20)])
        out["burst"] = try pattern([
            tap(0, 1, 0.95),
            tap(0.04, 0.72, 0.24),
            hold(0.08, 0.22, 0.38, 0.16),
            hold(0.30, 0.28, 0.62, 0.14)
        ])
        out["miss"] = try pattern([tap(0, 0.50, 0.55), hold(0.04, 0.26, 0.28, 0.18)])
        out["boomHit"] = try pattern([tap(0, 1, 1), tap(0.045, 0.88, 0.22)])
        out["shock"] = try pattern([tap(0, 1, 0.12), tap(0.055, 0.72, 0.32), hold(0.04, 0.38, 0.62, 0.10)])
        return out
    }

    private static func tap(_ time: TimeInterval, _ intensity: Float, _ sharpness: Float) -> CHHapticEvent {
        CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: intensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: sharpness)
            ],
            relativeTime: time
        )
    }

    private static func hold(
        _ time: TimeInterval,
        _ duration: TimeInterval,
        _ intensity: Float,
        _ sharpness: Float
    ) -> CHHapticEvent {
        CHHapticEvent(
            eventType: .hapticContinuous,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: intensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: sharpness)
            ],
            relativeTime: time,
            duration: duration
        )
    }

    private static func pattern(
        _ events: [CHHapticEvent],
        curves: [CHHapticParameterCurve] = []
    ) throws -> CHHapticPattern {
        try CHHapticPattern(events: events, parameterCurves: curves)
    }
}

final class GameViewController: UIViewController, WKNavigationDelegate {
    private var webView: WKWebView?
    private let haptics = HapticBridge()

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.020, green: 0.024, blue: 0.020, alpha: 1)
        let config = WKWebViewConfiguration()
        config.userContentController.add(haptics, name: "haptic")
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: "ds")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: view.bounds, configuration: config)
        web.navigationDelegate = self
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = true
        web.backgroundColor = view.backgroundColor
        web.scrollView.backgroundColor = view.backgroundColor
        web.scrollView.bounces = false
        web.scrollView.alwaysBounceVertical = false
        web.scrollView.alwaysBounceHorizontal = false
        web.scrollView.isScrollEnabled = false
        web.scrollView.minimumZoomScale = 1
        web.scrollView.maximumZoomScale = 1
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.pinchGestureRecognizer?.isEnabled = false
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = false
        view.addSubview(web)
        webView = web
        if let page = URL(string: "ds://bundle/index.html") {
            web.load(URLRequest(url: page))
        }
        haptics.warm()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        haptics.warm()
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if navigationAction.navigationType == .linkActivated {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }
}
