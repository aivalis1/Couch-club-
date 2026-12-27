import XCTest

/// Follows /tmp/tour.txt with the remote: up, down, left, right, select, menu, wait, to:<label>, shot:<name>, tree.
final class Tour: XCTestCase {
  func testTour() throws {
    let app = XCUIApplication(bundleIdentifier: "app.couchclub.tv")
    app.launch()
    sleep(12)
    let remote = XCUIRemote.shared
    func focused() -> String {
      let e = app.descendants(matching: .any).matching(NSPredicate(format: "hasFocus == true")).firstMatch
      return e.exists ? "\(e.label) \(e.frame)" : "nothing"
    }
    func press(_ b: XCUIRemote.Button) { remote.press(b); usleep(700_000) }
    let steps = try String(contentsOfFile: "/tmp/tour.txt", encoding: .utf8).split(separator: "\n").map(String.init)
    for s in steps {
      switch s {
      case "up": press(.up)
      case "down": press(.down)
      case "left": press(.left)
      case "right": press(.right)
      case "select": press(.select); sleep(2)
      case "menu": press(.menu); sleep(2)
      case "wait": sleep(3)
      case "tree": print("TOUR-TREE\n\(app.debugDescription)\nTOUR-END")
      default:
        if s.hasPrefix("shot:") {
          let png = XCUIScreen.main.screenshot().pngRepresentation
          try png.write(to: URL(fileURLWithPath: "/tmp/shots/\(s.dropFirst(5)).png"))
        }
      }
      print("TOUR \(s) -> \(focused())")
    }
  }
}
