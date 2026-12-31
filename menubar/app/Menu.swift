import AppKit
import ServiceManagement

final class Menu: NSObject, NSApplicationDelegate, NSMenuDelegate {
    let service: AgentTales
    let menu = NSMenu()
    let bar = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    private var items = [String: NSMenuItem]()
    var open: (String, String) -> Void = { _, _ in }

    init(_ service: AgentTales) {
        self.service = service
        super.init()
        menu.autoenablesItems = false
        menu.delegate = self
        bar.menu = menu
        let image = NSImage(systemSymbolName: "checklist", accessibilityDescription: nil)
        image?.isTemplate = true
        bar.button?.image = image
        bar.button?.imagePosition = .imageLeading
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let center = NSWorkspace.shared.notificationCenter
        center.addObserver(self, selector: #selector(sleep), name: NSWorkspace.screensDidSleepNotification, object: nil)
        center.addObserver(self, selector: #selector(wake), name: NSWorkspace.screensDidWakeNotification, object: nil)
        service.changed = { [weak self] in self?.refresh() }
        refresh()
        service.start()
    }

    @objc private func sleep() { service.pause(true) }
    @objc private func wake() { service.pause(false) }
    func applicationWillTerminate(_ notification: Notification) { service.stop() }
    func menuNeedsUpdate(_ menu: NSMenu) { updateLogin() }

    func refresh() {
        let n = service.list?.count ?? 0
        let words = n == 1 ? "1 thing needs you" : "\(n) things need you"
        let label = "AgentTales, " + (service.issue ?? words)
        bar.button?.title = n > 0 ? " \(n)" : ""
        bar.button?.setAccessibilityLabel(label)
        bar.button?.toolTip = label

        // Reuse each project's native item, including when it changes sections.
        var next = [String: NSMenuItem]()
        var order = [NSMenuItem]()
        @discardableResult
        func add(_ key: String, _ title: String, _ action: Selector? = nil, detail: String = "") -> NSMenuItem {
            let item: NSMenuItem
            if let existing = items[key] { item = existing }
            else if key == "line" { item = .separator() }
            else if key.hasPrefix("group:") { item = .sectionHeader(title: title) }
            else { item = NSMenuItem(title: title, action: action, keyEquivalent: "") }
            if key != "line" && !item.isSectionHeader {
                item.target = self
                item.isEnabled = action != nil
                if item.title != title { item.title = title }
                if item.subtitle != detail { item.subtitle = detail }
                item.setAccessibilityLabel(([title] + detail.components(separatedBy: "\n")).filter { !$0.isEmpty }.joined(separator: ", "))
            }
            next[key] = item
            order.append(item)
            return item
        }
        if let issue = service.issue {
            add("issue", plain(issue)).toolTip = issue
            if service.stopped { add("retry", "Try again", #selector(retry)) }
        }
        var group = ""
        for row in service.list?.rows ?? [] {
            let key = "project:" + row.slug
            guard next[key] == nil else { continue }
            if group != row.group {
                group = row.group
                add("group:" + group, group)
            }
            add(key, row.name, #selector(pick), detail: row.detail).representedObject = "p/" + row.slug
        }
        if service.list?.rows.isEmpty == true { add("empty", "No projects yet") }
        for (i, problem) in (service.list?.problems ?? []).enumerated() { add("problem:\(i)", problem) }
        add("line", "")
        add("all", "All projects", #selector(pick)).representedObject = ""
        add("login", "Open at login", #selector(login))
        add("quit", "Quit AgentTales", #selector(quit)).keyEquivalent = "q"

        for (key, item) in items where next[key] == nil { menu.removeItem(item) }
        for (i, item) in order.enumerated() where menu.index(of: item) != i {
            if item.menu != nil { menu.removeItem(item) }
            menu.insertItem(item, at: i)
        }
        items = next
        updateLogin()
    }

    @objc private func pick(_ item: NSMenuItem) { open(item.representedObject as! String, item.title) }
    @objc private func quit() { NSApp.terminate(nil) }
    @objc private func retry() { service.retry() }

    private func updateLogin() {
        let status = SMAppService.mainApp.status
        items["login"]?.state = status == .enabled ? .on : status == .requiresApproval ? .mixed : .off
    }

    @objc private func login() {
        let app = SMAppService.mainApp
        do {
            if app.status == .enabled { try app.unregister() }
            else if app.status != .requiresApproval { try app.register() }
            if app.status == .requiresApproval { SMAppService.openSystemSettingsLoginItems() }
        } catch { NSAlert(error: error).runModal() }
        updateLogin()
    }
}
