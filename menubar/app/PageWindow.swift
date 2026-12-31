import AppKit
import WebKit

private final class Handle: NSView {
    override var mouseDownCanMoveWindow: Bool { true }
    override func mouseDown(with event: NSEvent) {
        if event.clickCount == 2 { window?.performZoom(nil) }
        else { window?.performDrag(with: event) }
    }
}

final class PageWindow: NSWindow, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate {
    static var all = [PageWindow]()
    static var outside: (URL) -> Void = { NSWorkspace.shared.open($0) }
    static var store = WKWebsiteDataStore.default()
    static var present: (PageWindow) -> Void = { window in
        NSApp.setActivationPolicy(.regular)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    static func show(_ service: AgentTales, _ path: String, _ name: String) {
        if let found = all.first(where: { $0.path == path }) {
            if found.web.url != found.home { found.goHome(nil) }
            present(found)
            return
        }
        let window = PageWindow(service, path, name)
        all.append(window)
        present(window)
        window.goHome(nil)
    }

    let web: WKWebView
    let back = NSButton()
    let message = NSTextField(wrappingLabelWithString: "")
    private let service: AgentTales
    private let path: String
    private var home: URL? { service.page?.appendingPathComponent(path) }
    private var spot: String { "Page " + (path.hasPrefix("shipped/") ? "picture" : path) }
    private var history: NSKeyValueObservation?
    private var retry: Timer?

    private init(_ service: AgentTales, _ path: String, _ name: String) {
        self.service = service
        self.path = path
        let config = WKWebViewConfiguration()
        config.websiteDataStore = Self.store
        config.preferences.isElementFullscreenEnabled = true
        let inset = "const style = document.createElement('style'); style.textContent = 'body>header>.in{padding-top:10px}'; document.head.append(style)"
        config.userContentController.addUserScript(WKUserScript(source: inset, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: config)
        let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1280, height: 800)
        super.init(contentRect: NSRect(x: 0, y: 0, width: min(1180, screen.width * 0.9), height: min(900, screen.height * 0.9)),
                   styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        title = name
        titleVisibility = .hidden
        titlebarAppearsTransparent = true
        isReleasedWhenClosed = false
        delegate = self
        minSize = NSSize(width: 380, height: 360)
        tabbingMode = .disallowed
        collectionBehavior = .fullScreenPrimary

        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.allowsMagnification = true
        let v = NSView(), grip = Handle()
        contentView = v
        back.image = NSImage(systemSymbolName: "chevron.left", accessibilityDescription: "Back")
        back.bezelStyle = .circular
        back.target = web
        back.action = #selector(WKWebView.goBack(_:))
        back.toolTip = "Back"
        back.setAccessibilityLabel("Back")
        back.isHidden = true
        message.font = .systemFont(ofSize: 17)
        message.alignment = .center
        for x in [web, message, grip, back] {
            x.translatesAutoresizingMaskIntoConstraints = false
            v.addSubview(x)
        }
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: v.topAnchor), web.bottomAnchor.constraint(equalTo: v.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: v.leadingAnchor), web.trailingAnchor.constraint(equalTo: v.trailingAnchor),
            message.centerYAnchor.constraint(equalTo: v.centerYAnchor),
            message.leadingAnchor.constraint(equalTo: v.leadingAnchor, constant: 24),
            message.trailingAnchor.constraint(equalTo: v.trailingAnchor, constant: -24),
            grip.topAnchor.constraint(equalTo: v.topAnchor), grip.heightAnchor.constraint(equalToConstant: 28),
            grip.leadingAnchor.constraint(equalTo: v.leadingAnchor), grip.trailingAnchor.constraint(equalTo: v.trailingAnchor),
            back.topAnchor.constraint(equalTo: v.topAnchor, constant: 2), back.leadingAnchor.constraint(equalTo: v.leadingAnchor, constant: 80)
        ])
        history = web.observe(\.canGoBack) { [weak self] w, _ in self?.back.isHidden = !w.canGoBack }
        center()
        // AppKit's named frames can move an inactive window to the keyboard
        // display. A window can extend past the edge and still be draggable.
        if let saved = UserDefaults.standard.string(forKey: spot).map(NSRectFromString),
           Self.canDrag(saved) {
            setFrame(saved, display: false)
        } else if !setFrameUsingName(spot), let last = Self.all.last {
            setFrameTopLeftPoint(NSPoint(x: last.frame.minX + 28, y: last.frame.maxY - 28))
        }
    }

    private static func canDrag(_ frame: NSRect) -> Bool {
        // Leave room for the traffic lights and Back at the left of the grip.
        let grip = NSRect(x: frame.minX + 112, y: frame.maxY - 28, width: frame.width - 112, height: 28)
        return NSScreen.screens.contains {
            let visible = grip.intersection($0.visibleFrame)
            return visible.width >= 44 && visible.height >= 14
        }
    }

    private func remember() {
        if !styleMask.contains(.fullScreen) {
            UserDefaults.standard.set(NSStringFromRect(frame), forKey: spot)
            saveFrame(usingName: spot)
        }
    }

    func windowDidEndLiveResize(_ notification: Notification) { remember() }
    func windowDidMove(_ notification: Notification) { if isVisible { remember() } }

    func windowWillClose(_ notification: Notification) {
        remember()
        retry?.invalidate()
        web.stopLoading()
        Self.all.removeAll { $0 === self }
        DispatchQueue.main.async {
            if Self.all.isEmpty { NSApp.setActivationPolicy(.accessory) }
        }
    }

    private func inside(_ url: URL) -> Bool {
        guard let page = service.page else { return false }
        return localPage(url) == page
    }

    func webView(_ w: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler done: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return done(.cancel) }
        if inside(url) { return done(.allow) }
        if action.navigationType == .linkActivated && ["http", "https"].contains(url.scheme) {
            Self.outside(url)
        }
        done(.cancel)
    }

    func webView(_ w: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler done: @escaping (WKNavigationResponsePolicy) -> Void) {
        done(response.response.url.map(inside) == true ? .allow : .cancel)
    }

    func webView(_ w: WKWebView, createWebViewWith config: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if action.navigationType == .linkActivated, let url = action.request.url, inside(url) {
            let path = String(url.path.dropFirst())
            Self.show(service, path, path.isEmpty ? "All projects" : url.lastPathComponent)
        }
        return nil
    }

    private func waitForPage() {
        web.isHidden = true
        message.isHidden = false
        message.stringValue = service.stopped ? service.issue ?? "AgentTales stopped." : "AgentTales is starting…"
        retry?.invalidate()
        retry = Timer.scheduledTimer(withTimeInterval: 2, repeats: false) { [weak self] _ in self?.goHome(nil) }
    }

    func webView(_ w: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        if e.code != NSURLErrorCancelled && e.domain != "WebKitErrorDomain" { waitForPage() }
    }

    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { reloadPage(nil) }

    @objc func goHome(_ sender: Any?) {
        guard service.issue == nil, let home else { waitForPage(); return }
        retry?.invalidate()
        web.isHidden = false
        message.isHidden = true
        web.load(URLRequest(url: home))
    }

    @objc func reloadPage(_ sender: Any?) {
        if web.isHidden || web.url == nil { goHome(sender) } else { web.reload() }
    }
    @objc func goBackPage(_ sender: Any?) { web.goBack() }
    @objc func bigger(_ sender: Any?) { web.pageZoom = min(3, web.pageZoom * 1.1) }
    @objc func smaller(_ sender: Any?) { web.pageZoom = max(0.5, web.pageZoom / 1.1) }
    @objc func normal(_ sender: Any?) { web.pageZoom = 1 }
}

/// Only seen while a window is open. Copy, paste and the like need it to work at all.
func mainMenu() -> NSMenu {
    let all = NSMenu()
    func menu(_ t: String, _ items: [(String, Selector?, String)?]) {
        let m = NSMenu(title: t), i = NSMenuItem(); i.submenu = m; all.addItem(i)
        for x in items { if let x { m.addItem(withTitle: x.0, action: x.1, keyEquivalent: x.2) } else { m.addItem(.separator()) } }
    }
    typealias P = PageWindow
    menu("AgentTales", [("Hide AgentTales", #selector(NSApplication.hide(_:)), "h"), nil, ("Quit AgentTales", #selector(NSApplication.terminate(_:)), "q")])
    menu("Edit", [("Undo", Selector(("undo:")), "z"), ("Redo", Selector(("redo:")), "Z"), nil, ("Cut", #selector(NSText.cut(_:)), "x"), ("Copy", #selector(NSText.copy(_:)), "c"),
                  ("Paste", #selector(NSText.paste(_:)), "v"), ("Select all", #selector(NSText.selectAll(_:)), "a")])
    menu("View", [("Reload", #selector(P.reloadPage(_:)), "r"), ("Back", #selector(P.goBackPage(_:)), "["), ("First page", #selector(P.goHome(_:)), "H"), nil,
                  ("Bigger", #selector(P.bigger(_:)), "+"), ("Smaller", #selector(P.smaller(_:)), "-"), ("Normal size", #selector(P.normal(_:)), "0")])
    menu("Window", [("Close", #selector(NSWindow.performClose(_:)), "w"), ("Minimise", #selector(NSWindow.performMiniaturize(_:)), "m"), ("Full screen", #selector(NSWindow.toggleFullScreen(_:)), "F")])
    NSApp.windowsMenu = all.items.last?.submenu
    return all
}
