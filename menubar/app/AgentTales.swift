import Foundation

func localPage(_ url: URL) -> URL? {
    guard url.scheme == "http", ["localhost", "127.0.0.1"].contains(url.host),
          url.user == nil, url.password == nil, let port = url.port, (1...65535).contains(port)
    else { return nil }
    return URL(string: "http://127.0.0.1:\(port)")
}

func address(_ args: [String]) -> URL {
    if let i = args.firstIndex(of: "--url") {
        guard i + 1 < args.count, let url = URL(string: args[i+1]), let page = localPage(url) else {
            fputs("Use a local URL like http://127.0.0.1:1234\n", stderr)
            exit(2)
        }
        return page
    }
    let home = ProcessInfo.processInfo.environment["AGENTTALES_HOME"] ?? NSHomeDirectory() + "/.agenttales"
    struct Config: Decodable { let port: Int? }
    if let data = FileManager.default.contents(atPath: home + "/config.json"),
       let port = try? JSONDecoder().decode(Config.self, from: data).port, (1...65535).contains(port) {
        return URL(string: "http://127.0.0.1:\(port)")!
    }
    return URL(string: "http://127.0.0.1:4870")!
}

// A service on the wrong port must never send the menu elsewhere.
final class Reader: NSObject, URLSessionTaskDelegate {
    private lazy var session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.connectionProxyDictionary = [:]
        config.timeoutIntervalForResource = 4
        return URLSession(configuration: config, delegate: self, delegateQueue: nil)
    }()

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    func ask(_ page: URL, then: @escaping (ListView?) -> Void) {
        session.dataTask(with: page.appendingPathComponent("api/projects")) { data, response, _ in
            var list: ListView?
            if (response as? HTTPURLResponse)?.statusCode == 200, let data,
               let result = try? JSONDecoder().decode(Projects.self, from: data) {
                list = ListView(result)
            }
            let result = list
            RunLoop.main.perform(inModes: [.common]) { then(result) }
        }.resume()
    }
}

private struct Login: Decodable {
    struct Problem: Decodable { let ok: Bool; let say: String }
    let on: Bool
    let state: String
    let url: URL?
    let problems: [Problem]
}

// One child at a time. Short commands return JSON, long-running ones only need
// their first address and last diagnostic. Drain both even while the menu tracks.
func command(_ arguments: [String]) -> Process? {
    let home = NSHomeDirectory()
    let paths = ["/opt/homebrew/bin", "/usr/local/bin", home + "/.volta/bin",
                 home + "/.local/share/mise/shims", home + "/.asdf/shims", "/usr/bin", "/bin", "/usr/sbin", "/sbin"]
    func find(_ key: String, _ name: String) -> String? {
        let saved = Bundle.main.infoDictionary?[key] as? String
        return ([saved].compactMap { $0 } + paths.map { $0 + "/" + name }).first {
            $0.hasPrefix("/") && (key == "Node" ? FileManager.default.isExecutableFile(atPath: $0) : FileManager.default.isReadableFile(atPath: $0))
        }
    }
    guard let node = find("Node", "node"), let cli = find("AgentTales", "agenttales") else { return nil }
    let p = Process()
    p.executableURL = URL(fileURLWithPath: node)
    p.arguments = [cli] + arguments
    p.environment = ProcessInfo.processInfo.environment.merging(["PATH": paths.joined(separator: ":")]) { _, new in new }
    return p
}

final class AgentTales {
    private let reader = Reader()
    var makeCommand = command
    private let demo, explicit, fast: Bool
    private var timer: Timer?
    private var asking = false, sleeping = false
    private var child: Process?
    private var failures = [Date]()
    private var deadline: Date
    private var signals = [DispatchSourceSignal]()
    private(set) var page: URL?
    private(set) var list: ListView?
    private(set) var issue: String? = "AgentTales is starting…"
    private(set) var stopped = false
    var changed: () -> Void = {}

    init(_ args: [String], fast: Bool = false) {
        demo = args.contains("--demo")
        explicit = args.contains("--url")
        self.fast = fast
        deadline = Date(timeIntervalSinceNow: fast ? 0 : 5)
        page = demo ? nil : address(args)
    }

    func start() {
        for sig in [SIGINT, SIGTERM] {
            signal(sig, SIG_IGN)
            let source = DispatchSource.makeSignalSource(signal: sig, queue: .main)
            source.setEventHandler { self.stop(); exit(0) }
            source.resume()
            signals.append(source)
        }
        poll()
    }

    func stop() {
        timer?.invalidate()
        guard let child, child.isRunning else { return }
        child.terminate()
        let end = Date(timeIntervalSinceNow: 3)
        while child.isRunning && Date() < end { usleep(20000) }
        if child.isRunning { kill(child.processIdentifier, SIGKILL) }
        child.waitUntilExit()
    }

    func pause(_ value: Bool) {
        sleeping = value
        timer?.invalidate()
        if !value { poll() }
    }

    func retry() {
        stopped = false
        failures.removeAll()
        deadline = Date()
        issue = "AgentTales is starting…"
        changed()
        poll()
    }

    private func later(_ seconds: Double) {
        timer?.invalidate()
        if sleeping { return }
        let next = Timer(timeInterval: seconds, repeats: false) { [weak self] _ in self?.poll() }
        next.tolerance = min(0.4, seconds / 10)
        RunLoop.main.add(next, forMode: .common)
        timer = next
    }

    private func poll() {
        guard !asking, !sleeping else { return }
        guard let page else {
            if child == nil && !stopped { launch() }
            return
        }
        asking = true
        reader.ask(page) { result in
            self.asking = false
            if let result {
                let update = self.issue != nil || result != self.list
                self.list = result
                self.issue = nil
                self.stopped = false
                self.deadline = Date(timeIntervalSinceNow: 30)
                if update { self.changed() }
                self.later(4)
            } else if self.stopped {
                self.later(4)
            } else {
                if self.issue == nil {
                    self.issue = "Waiting for AgentTales…"
                    self.deadline = Date(timeIntervalSinceNow: 30)
                    self.changed()
                }
                if self.child == nil && Date() >= self.deadline && !self.sleeping {
                    self.prepare()
                } else {
                    self.later(1)
                }
            }
        }
    }

    private func prepare() {
        run(["status", "--json"]) { data in
            if let result = try? JSONDecoder().decode(Projects.self, from: data) {
                self.list = ListView(result)
                self.changed()
            }
            self.run(["login", "status", "--json"]) { data in
                guard let login = try? JSONDecoder().decode(Login.self, from: data) else {
                    self.failed("Couldn’t check startup. Run agenttales login status.")
                    return
                }
                guard login.on else { self.launch(); return }
                if let url = login.url.flatMap(localPage) {
                    if self.explicit && url != self.page { self.launch(); return }
                    self.page = url
                }
                let reasons = login.problems.filter { !$0.ok }.map(\.say)
                self.stopped = login.state == "gave-up"
                self.issue = reasons.isEmpty ? "Waiting for the login service…" : reasons.joined(separator: " ")
                self.deadline = Date(timeIntervalSinceNow: 30)
                self.changed()
                self.later(1)
            }
        }
    }

    private func launch() {
        let args = demo ? ["demo", "--no-open"] : ["--no-open", "--port", String(page!.port!)]
        run(args, server: true) { data in
            if self.demo { self.page = nil }
            let line = String(decoding: data, as: UTF8.self).split(whereSeparator: \.isNewline).last
            self.failed(line.map(String.init) ?? "AgentTales stopped.")
        }
        if !demo && child != nil { later(1) }
    }

    private func failed(_ reason: String) {
        failures = failures.filter { $0.timeIntervalSinceNow > -600 } + [Date()]
        stopped = failures.count >= 5
        issue = String(reason.suffix(500))
        changed()
        if !stopped {
            let delay: Double = fast ? 0.1 : [1, 5, 15, 60][failures.count - 1]
            deadline = Date(timeIntervalSinceNow: delay)
            later(delay)
        } else if !demo { later(4) }
    }

    private func run(_ args: [String], server: Bool = false, ended: @escaping (Data) -> Void) {
        guard let p = makeCommand(args) else {
            issue = "Can’t find Node or AgentTales. Run menubar/build.sh again."
            stopped = true
            changed()
            // Another process can still bring up the requested page.
            if page != nil { later(4) }
            return
        }
        let pipe = Pipe()
        p.standardOutput = pipe
        p.standardError = server ? pipe : FileHandle.nullDevice
        do { try p.run() } catch { failed(error.localizedDescription); return }
        child = p
        DispatchQueue.global().async {
            var data = Data(), needAddress = server && self.demo
            while true {
                let chunk = pipe.fileHandleForReading.availableData
                if chunk.isEmpty { break }
                data.append(chunk)
                if needAddress, let match = String(decoding: data, as: UTF8.self).firstMatch(of: #/http:\/\/localhost:\d+(?=[,\s])/#) {
                    needAddress = false
                    let url = URL(string: String(match.output)).flatMap(localPage)
                    RunLoop.main.perform(inModes: [.common]) { self.page = url; self.poll() }
                }
                if server { data = data.suffix(2000) }
            }
            p.waitUntilExit()
            let output = data
            RunLoop.main.perform(inModes: [.common]) {
                self.child = nil
                ended(output)
            }
        }
    }

    func report(_ once: Bool) -> Never {
        struct Report: Encodable {
            let count: Int?
            let rows: [ListView.Row]?
            let problems: [String]?
            let issue: String?
            let stopped: Bool
            let starting: Bool
        }
        changed = {
            if once && self.stopped {
                fputs((self.issue ?? "") + "\n", stderr)
                self.stop()
                exit(1)
            }
            guard !once || self.issue == nil else { return }
            let report = Report(count: self.list?.count, rows: self.list?.rows, problems: self.list?.problems,
                                issue: self.issue, stopped: self.stopped, starting: !self.stopped && self.issue != nil)
            print(String(decoding: try! JSONEncoder().encode(report), as: UTF8.self))
            fflush(stdout)
            if once { self.stop(); exit(0) }
        }
        start()
        RunLoop.main.run()
        exit(1)
    }
}
