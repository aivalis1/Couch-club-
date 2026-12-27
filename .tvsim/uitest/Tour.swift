import XCTest

/// Follows /tmp/tour.txt with the remote: up, down, left, right, select, menu, wait, to:<label>, shot:<name>, tree.
final class Tour: XCTestCase {
  /// Waits without freezing the runner, which tvOS would kill as not responding.
  func pause(_ s: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: s)) }

  func testTour() throws {
    let app = XCUIApplication(bundleIdentifier: "app.couchclub.tv")
    setvbuf(stdout, nil, _IOLBF, 0)
    app.launch()
    pause(12)
    let remote = XCUIRemote.shared
    func focused() -> String {
      let e = app.descendants(matching: .any).matching(NSPredicate(format: "hasFocus == true")).firstMatch
      return e.exists ? "\(e.label) \(e.frame)" : "nothing"
    }
    func press(_ b: XCUIRemote.Button) { remote.press(b); pause(0.7) }
    let steps = tourSteps.split(separator: "\n").map(String.init)
    for s in steps {
      switch s {
      case "up": press(.up)
      case "down": press(.down)
      case "left": press(.left)
      case "right": press(.right)
      case "select": press(.select); pause(2)
      case "menu": press(.menu); pause(2)
      case "wait": pause(3)
      case "tree": print("TOUR-TREE\n\(app.debugDescription)\nTOUR-END")
      default:
        if s.hasPrefix("go:") {
          let done = expectation(description: s)
          URLSession.shared.dataTask(with: URL(string: "http://localhost:9999/setcmd?" + s.dropFirst(3))!) { _, _, e in if let e { print("TOUR-ERR \(e)") }; done.fulfill() }.resume()
          wait(for: [done], timeout: 10); pause(4)
        }
        if s.hasPrefix("shot:") {
          let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
          a.name = String(s.dropFirst(5)); a.lifetime = .keepAlways; add(a)
        }
      }
      print("TOUR \(s) -> \(focused())")
    }
  }
}
