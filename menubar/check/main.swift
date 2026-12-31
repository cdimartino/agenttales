import Foundation
import ServiceManagement
import AppKit
import WebKit

guard CommandLine.arguments.contains("--demo") || CommandLine.arguments.contains("--url") else { exit(2) }

if CommandLine.arguments.contains("--follow") {
    let monitor = AgentTales(CommandLine.arguments, fast: true)
    if CommandLine.arguments.contains("--missing") {
        monitor.makeCommand = { _ in nil }
    } else if let i = CommandLine.arguments.firstIndex(of: "--keeper") {
        let url = CommandLine.arguments[i+1]
        monitor.makeCommand = { args in
            guard args.first == "login" else { return command(args) }
            let process = Process()
            process.executableURL = URL(fileURLWithPath: "/bin/echo")
            process.arguments = [#"{"on":true,"state":"running","url":"\#(url)","problems":[]}"#]
            return process
        }
    }
    monitor.report(false)
}

let app = NSApplication.shared
let service = AgentTales(CommandLine.arguments)
let menu = Menu(service)
if CommandLine.arguments.contains("--menu") {
    service.changed = {
        guard service.issue == nil else { return }
        menu.refresh()
        let rows = menu.menu.items.filter { $0.representedObject as? String != nil && $0.title != "All projects" }
        menu.refresh()
        let report: [String: Any] = [
            "label": menu.bar.button?.accessibilityLabel() ?? "",
            "rows": rows.map { $0.accessibilityLabel() ?? "" },
            "kept": rows.allSatisfy { $0.menu === menu.menu },
            "actions": menu.menu.items.suffix(3).map(\.title)
        ]
        print(String(decoding: try! JSONSerialization.data(withJSONObject: report), as: UTF8.self))
        service.stop()
        exit(0)
    }
    service.start()
    app.run()
}

app.mainMenu = mainMenu()
PageWindow.store = .nonPersistent()
var restored = ""
PageWindow.present = { window in
    restored = NSStringFromRect(window.frame)
    let name = ProcessInfo.processInfo.environment["AGENTTALES_SCREEN"]
    let screen = NSScreen.screens.first { $0.localizedName == name } ?? NSScreen.screens.dropFirst().first
    let frame = screen?.visibleFrame ?? NSRect(x: -8000, y: -8000, width: 1400, height: 900)
    if !frame.contains(window.frame) || CommandLine.arguments.contains("--windows") {
        window.setFrame(NSRect(x: frame.minX + 30, y: frame.minY + 30, width: 1000, height: 750), display: true)
    }
    let selector = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
    if window.web.responds(to: selector) { window.web.perform(selector, with: nil) }
    window.orderBack(nil)
}

if CommandLine.arguments.contains("--start") {
    Task { @MainActor in
        PageWindow.show(service, "p/ridgeline", "Ridgeline")
        let window = PageWindow.all[0]
        let waiting = window.web.isHidden && window.message.stringValue.contains("starting")
        service.start()
        for _ in 0..<150 {
            try? await Task.sleep(for: .milliseconds(100))
            if window.web.title?.contains("Ridgeline") == true { break }
        }
        let result: [String: Any] = ["waiting": waiting, "title": window.title,
            "visible": !window.web.isHidden && window.web.title?.contains("Ridgeline") == true && window.web.frame.maxY == window.contentView?.bounds.maxY]
        print(String(decoding: try! JSONSerialization.data(withJSONObject: result), as: UTF8.self))
        window.close()
        service.stop()
        exit(0)
    }
    app.run()
}

func report(_ result: [String: Any]) {
    print(String(decoding: try! JSONSerialization.data(withJSONObject: result), as: UTF8.self))
    fflush(stdout)
}

struct Failed: Error { let reason: String }
func wait(_ ms: Int) async throws { try await Task.sleep(for: .milliseconds(ms)) }

@MainActor
func until(_ note: String, _ condition: () async throws -> Bool) async throws {
    for _ in 0..<120 {
        if try await condition() { return }
        try await wait(100)
    }
    throw Failed(reason: note)
}

@MainActor
extension PageWindow {
    func check(_ expression: String) async throws {
        try await until(expression) {
            (try? await self.web.evaluateJavaScript("Boolean(\(expression))")) as? Bool == true
        }
    }

    func click(_ selector: String) async throws {
        let element = "document.querySelector(\(String(reflecting: selector)))"
        try await check(element)
        _ = try await web.evaluateJavaScript("\(element).scrollIntoView({block:'center'}); true")
        try await wait(180)
        let xy = try await web.evaluateJavaScript("(()=>{let b=\(element).getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()") as! [Double]
        let point = NSPoint(x: xy[0], y: web.bounds.height - xy[1])
        guard let hit = contentView?.superview?.hitTest(point), hit === web || hit.isDescendant(of: web) else {
            throw Failed(reason: "Missed WebKit at \(selector) \(xy)")
        }
        for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
            let event = NSEvent.mouseEvent(with: type, location: point, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                                          windowNumber: windowNumber, context: nil, eventNumber: 1, clickCount: 1, pressure: 1)!
            if type == .leftMouseDown { hit.mouseDown(with: event) } else { hit.mouseUp(with: event) }
        }
        try await wait(200)
    }

    func edit(_ title: String) throws {
        let item = NSApp.mainMenu?.items.compactMap { $0.submenu?.item(withTitle: title) }.first
        guard let item, let action = item.action, let target = firstResponder,
              NSApp.sendAction(action, to: target, from: item) else { throw Failed(reason: title) }
    }

    func pictures() async throws {
        var names = [String]()
        for dark in [false, true] {
            appearance = NSAppearance(named: dark ? .darkAqua : .aqua)
            for width in [1000, 390] {
                setFrame(NSRect(origin: frame.origin, size: NSSize(width: width, height: 750)), display: true)
                try await check("innerWidth === \(width) && matchMedia('(prefers-color-scheme: dark)').matches === \(dark)")
                try await wait(350)
                let name = (dark ? "dark-" : "light-") + String(width)
                let image = try await web.takeSnapshot(configuration: nil)
                let bitmap = NSBitmapImageRep(data: image.tiffRepresentation!)!
                let file = Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent("pictures/\(name).png")
                try bitmap.representation(using: .png, properties: [:])!.write(to: file)
                names.append(name)
            }
        }
        report(["appearances": names])
    }
}

@MainActor
func pick(_ name: String) async throws -> PageWindow {
    menu.refresh()
    let index = menu.menu.indexOfItem(withTitle: name)
    guard index >= 0 else { throw Failed(reason: "No item for " + name) }
    menu.menu.performActionForItem(at: index)
    guard let window = PageWindow.all.first(where: { $0.title == name }) else { throw Failed(reason: name) }
    try await window.check("document.querySelector('#title')?.textContent === '\(name)'")
    return window
}

@MainActor
func edges() {
    // Test every display without showing a window or taking the keyboard.
    PageWindow.present = { _ in }
    let show = { PageWindow.show(service, "p/ridgeline", "Ridgeline") }
    var frames = [[String]]()
    for screen in NSScreen.screens {
        let bounds = screen.visibleFrame
        for origin in [NSPoint(x: bounds.maxX - 680, y: bounds.minY + 60),
                       NSPoint(x: bounds.minX + 60, y: bounds.minY - 100)] {
            show()
            let window = PageWindow.all[0]
            window.setFrame(NSRect(origin: origin, size: NSSize(width: 800, height: 600)), display: false)
            let frame = window.frame
            window.close()
            show()
            let reopened = PageWindow.all[0]
            frames.append([NSStringFromRect(frame), NSStringFromRect(reopened.frame)])
            reopened.close()
        }
    }
    report(["frames": frames])
}

@MainActor
func windows() async throws {
    var links = [String]()
    PageWindow.outside = { links.append($0.absoluteString) }
    let w = try await pick("Ridgeline")
    try await w.pictures()
    try await w.click("#crumb a")
    try await w.check("document.querySelector('.projects')")
    try await until("back button") { !w.back.isHidden }
    w.back.performClick(nil)
    try await w.check("document.querySelector('#crumb a')")
    report(["back": w.back.accessibilityLabel() ?? ""])
    try await w.click("#crumb a")
    try await w.check("document.querySelector('.projects')")
    let again = try await pick("Ridgeline")
    report(["reselected": w === again && PageWindow.all.count == 1])

    for (url, blank) in [("https://example.test/one", false), ("https://example.test/two", true),
                         ("http://localhost:1/", false), ("file:///tmp/test", true), ("other:bad", false), ("/", true)] {
        _ = try await w.web.evaluateJavaScript("""
            (()=>{document.querySelector('#test-link')?.remove(); let a=document.createElement('a');
            a.id='test-link'; a.href='\(url)'; a.target='\(blank ? "_blank" : "_self")'; a.textContent='Visit';
            a.style='position:fixed;top:100px;left:100px;padding:12px;z-index:100';document.body.append(a);return true})()
            """)
        try await w.click("#test-link")
    }
    report(["destination": PageWindow.all.last?.title ?? "", "links": links, "internal": PageWindow.all.count == 2 && PageWindow.all.last?.web.url?.port == w.web.url?.port])
    if PageWindow.all.count > 1 { PageWindow.all.last?.close() }
    try await w.click("[data-shipped]:has(video)")
    try await w.check("document.querySelector('dialog[open] video')?.muted")
    _ = try await w.web.evaluateJavaScript("document.querySelector('dialog video').play();true")
    try await w.check("document.querySelector('dialog video').currentTime >= 1")
    report(["film": try await w.web.evaluateJavaScript("document.querySelector('dialog video').currentTime") ?? 0])
}

@MainActor
func clipboard(_ w: PageWindow) async throws {
    try await w.click("#t-4")
    _ = try await w.web.evaluateJavaScript("let field=document.querySelector('#t-4');field.value='Radio, please';field.select();true")
    let board = NSPasteboard.general
    let saved = (board.pasteboardItems ?? []).map { item in
        let copy = NSPasteboardItem()
        for type in item.types {
            if let data = item.data(forType: type) { copy.setData(data, forType: type) }
        }
        return copy
    }
    defer {
        if board.string(forType: .string) == "Radio, please" {
            board.clearContents()
            if !saved.isEmpty { board.writeObjects(saved) }
        }
    }
    try w.edit("Copy")
    try await until("copy") { board.string(forType: .string) == "Radio, please" }
    report(["copied": true])
    _ = try await w.web.evaluateJavaScript("field.value='';true")
    try w.edit("Paste")
    try await w.check("document.querySelector('#t-4').value === 'Radio, please'")
    report(["pasted": true])
}

@MainActor
func answer() async throws {
    let w = try await pick("Lamp Shop")
    let bounds = w.screen?.visibleFrame ?? w.frame
    let origin = NSPoint(x: bounds.minX + 43, y: bounds.minY + 45)
    w.setFrame(NSRect(origin: origin, size: NSSize(width: 735, height: 654)), display: true)
    try await clipboard(w)
    let frame = NSStringFromRect(w.frame)
    w.close()
    try await wait(300)
    let next = try await pick("Lamp Shop")
    report(["saved": restored, "reopened": w !== next && restored == frame, "frame": frame])
    try await next.check("document.querySelector('#t-4')?.value === 'Radio, please'")
    report(["draft": true])
    try await next.click("form[data-card='4'] button")
    try await next.check("document.querySelector('#t-4').value === '' && document.querySelector('#ask-4 .said').textContent")
    report(["sent": true])
}

func loginTrial() throws {
    guard ProcessInfo.processInfo.environment["AGENTTALES_TRY_MENUBAR_LOGIN"] == "1",
          Bundle.main.bundleIdentifier == "dev.agenttales.menubar.check" else { throw Failed(reason: "Opt in first") }
    let item = SMAppService.mainApp
    guard item.status == .notRegistered || item.status == .notFound else { throw Failed(reason: "Registration already exists, status \(item.status.rawValue)") }
    try item.register()
    defer {
        do { try item.unregister() } catch { fputs("\(error)\n", stderr) }
        report(["removed": item.status == .notRegistered || item.status == .notFound])
    }
    report(["login": item.status == .enabled ? "enabled" : item.status == .requiresApproval ? "requiresApproval" : "failed"])
}

@MainActor
func idle() async throws {
    if let icon = Bundle.main.url(forResource: "icon", withExtension: "svg") { app.applicationIconImage = NSImage(contentsOf: icon) }
    service.changed = { menu.refresh() }
    menu.refresh()
    report(["phase": "fresh"])
    try await wait(4000)
    _ = try await pick("Ridgeline")
    _ = try await pick("Switchover")
    report(["phase": "opened"])
    try await wait(2000)
    for window in PageWindow.all { window.close() }
    try await wait(20000)
    report(["phase": "closed"])
    try await wait(60000)
    report(["phase": "minute"])
    try await wait(1500)
}

menu.open = { PageWindow.show(service, $0, $1) }
Task { @MainActor in
    var code: Int32 = 0
    do {
        service.start()
        try await until("service") { service.issue == nil }
        switch CommandLine.arguments[1] {
        case "--login": try loginTrial()
        case "--idle": try await idle()
        case "--edges": edges()
        case "--windows": try await windows()
        case "--answer": try await answer()
        case "--frame":
            _ = try await pick("Lamp Shop")
            report(["frame": restored])
        default: throw Failed(reason: "Unknown check")
        }
    } catch {
        fputs("\(error)\n", stderr)
        code = 1
    }
    for window in PageWindow.all { window.close() }
    service.stop()
    UserDefaults.standard.synchronize()
    exit(code)
}
app.run()
