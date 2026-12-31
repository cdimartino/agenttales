import Foundation

func plain(_ text: String) -> String {
    let breaks = CharacterSet.controlCharacters.union(.newlines).subtracting(CharacterSet(charactersIn: "\u{200D}"))
    return String(text.components(separatedBy: breaks).joined(separator: " ").prefix(60))
}

struct Project: Decodable {
    let name, slug: String
    let last, problem, you: String?
    let waiting: Int
    let done, total, doing, working: Int?

    var group: Int { waiting > 0 ? 0 : (doing ?? 0) > 0 ? 1 : 2 }

    var detail: String {
        var lines = [String]()
        if let you { lines.append(plain(you)) }
        if let problem { lines.append(plain(problem)) }
        if let total, let done {
            let active = working ?? 0, paused = (doing ?? 0) - active
            var words = total == 0 ? "No cards yet" : "\(done) of \(total) done"
            if active > 0 { words += ", \(active) being worked on" }
            if paused > 0 { words += ", \(paused) paused" }
            lines.append(words)
        }
        return lines.joined(separator: "\n")
    }
}

struct Projects: Decodable {
    struct Problem: Decodable { let board, problem: String }
    let projects: [Project]
    let problems: [Problem]
}

struct ListView: Encodable, Equatable {
    struct Row: Encodable, Equatable { let group, slug, name, detail: String }
    let count: Int
    let rows: [Row]
    let problems: [String]

    init(_ data: Projects) {
        count = data.projects.reduce(0) { $0 + $1.waiting }
        let ordered = data.projects.sorted { a, b in
            if a.group != b.group { return a.group < b.group }
            if a.last != b.last { return (a.last ?? "") > (b.last ?? "") }
            return a.name.localizedStandardCompare(b.name) == .orderedAscending
        }
        rows = ordered.map {
            Row(group: ["Needs you", "Under way", "Everything else"][$0.group],
                slug: $0.slug, name: plain($0.name), detail: $0.detail)
        }
        problems = data.problems.map { plain($0.board + ": " + $0.problem) }
    }
}
