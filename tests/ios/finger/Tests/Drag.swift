import XCTest

/// A finger on the page that is open in Safari: small drags, each held until the page rests, and a picture of each.
final class Drag: XCTestCase {
    func testDrag() throws {
        let out = ProcessInfo.processInfo.environment["OUT"] ?? "/tmp/drag"
        try FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.activate()
        sleep(2)
        func at(_ y: CGFloat) -> XCUICoordinate { safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: y)) }
        func drag(_ from: CGFloat, _ to: CGFloat) { at(from).press(forDuration: 0.05, thenDragTo: at(to), withVelocity: .slow, thenHoldForDuration: 0.4) }
        var n = 0
        func picture() throws {
            try XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(out)/\(String(format: "%02d", n)).png"))
            n += 1
        }
        try picture()      // at the page's top, where nothing has to hold the header
        drag(0.75, 0.40)
        for i in 0..<16 {
            let by = 0.021 + 0.0037 * CGFloat(i % 7)
            drag(0.6, i % 2 == 0 ? 0.6 - by : 0.6 + by * 0.6)
            usleep(400_000)
            try picture()
        }
    }
}
