import Foundation

struct XConversation {
    let title: String
    let text: String
    let singleText: String
    let replyCount: Int

    private struct Invalid: LocalizedError {
        let errorDescription: String?
        init(_ message: String = "投稿を確認できませんでした。元投稿を表示してから、もう一度お試しください。") {
            errorDescription = message
        }
    }

    init(page: [String: Any], timeZone: TimeZone = .current) throws {
        guard page["kind"] as? String == "x" else { throw Invalid() }
        if let error = page["error"] as? String { throw Invalid(String(error.prefix(120))) }
        guard let posts = page["posts"] as? [[String: String]],
              (1...200).contains(posts.count),
              let original = page["url"] as? String, posts.first?["url"] == original else { throw Invalid() }
        let parser = ISO8601DateFormatter()
        parser.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let clock = DateFormatter()
        clock.locale = Locale(identifier: "en_US_POSIX")
        clock.timeZone = timeZone
        clock.dateFormat = "yyyy/MM/dd HH:mm:ss 'UTC'xxx"
        var blocks = [String]()
        var seen = Set<String>()
        var units = 0
        for post in posts {
            guard let author = post["author"],
                  author.wholeMatch(of: #/@[A-Za-z0-9_]{1,15}/#) != nil,
                  let url = post["url"], let link = XPostLink(url),
                  url == "https://x.com/\(author.dropFirst())/status/\(link.id)",
                  let body = post["text"], !body.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            else { throw Invalid() }
            guard seen.insert(link.id).inserted else { continue }
            units += body.utf16.count
            guard units <= 200_000 else { throw Invalid() }
            let name = String((post["displayName"] ?? "").prefix(100))
                .components(separatedBy: .newlines).joined(separator: " ").trimmingCharacters(in: .whitespaces)
            let account = name.isEmpty ? author : "\(name)（\(author)）"
            let date = parser.date(from: post["createdAt"] ?? "")
            if date == nil && blocks.isEmpty {
                throw Invalid("投稿日時が見つかりません。投稿の日時を表示してから、もう一度お試しください。")
            }
            let stamp = date.map { clock.string(from: $0) } ?? "投稿日時不明"
            blocks.append("\(account)\n\(stamp)\n\(body)\n\(url)")
        }
        guard let first = blocks.first else { throw Invalid() }
        singleText = first
        replyCount = blocks.count - 1
        let limited = (page["truncated"] as? Bool) == true
        title = "Xの元投稿と返信\(replyCount)件" + (limited ? "（上限に到達）" : "")
        var items = blocks.enumerated().map { index, block in
            (index == 0 ? "【元投稿】" : "【返信 \(index)】") + block
        }
        if limited { items.append("※ 取得できる上限に達したため、ここまでをコピーしました。") }
        text = items.joined(separator: "\n\n")
    }
}
