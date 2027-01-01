import XCTest

/// A finger on the page that is open in Safari: many small drags, each held until the page rests, and a picture of each.
/// (A page that is scrolled by a script stops on whole pixels; under a finger it also stops between them.)
final class Drag: XCTestCase {
    func testDrag() throws {
        let out = ProcessInfo.processInfo.environment["OUT"] ?? "/tmp/drag"
        try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.activate()
        sleep(2)
        func at(_ y: CGFloat) -> XCUICoordinate { safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: y)) }
        var n = 0
        func shot(_ name: String) { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(out)/\(name)-\(String(format: "%02d", n)).png")); n += 1 }
        shot("top")
        at(0.75).press(forDuration: 0.05, thenDragTo: at(0.40), withVelocity: .slow, thenHoldForDuration: 0.5)
        at(0.75).press(forDuration: 0.05, thenDragTo: at(0.55), withVelocity: .slow, thenHoldForDuration: 0.5)
        sleep(1)
        for i in 0..<16 {
            let by = 0.021 + 0.0037 * CGFloat(i % 7), to = i % 2 == 0 ? 0.6 - by : 0.6 + by * 0.6
            at(0.6).press(forDuration: 0.05, thenDragTo: at(to), withVelocity: .slow, thenHoldForDuration: 0.4)
            usleep(400_000)
            shot("drag")
        }
        try? "x".write(toFile: "\(out)/film", atomically: true, encoding: .utf8)      // from here on the film counts
        sleep(2)
        for _ in 0..<1 {
            at(0.85).press(forDuration: 0.05, thenDragTo: at(0.35), withVelocity: XCUIGestureVelocity(rawValue: 110), thenHoldForDuration: 0.3)
            at(0.35).press(forDuration: 0.05, thenDragTo: at(0.80), withVelocity: XCUIGestureVelocity(rawValue: 110), thenHoldForDuration: 0.3)
        }
        sleep(1)
    }
}
