import Foundation

struct XConversation {
    let title: String
    let text: String

    private struct Invalid: LocalizedError {
        let errorDescription: String?
        init(_ message: String = "投稿を確認できませんでした。Safariで元投稿を表示してから共有してください。") {
            errorDescription = message
        }
    }

    init(page: [String: Any]) throws {
        guard page["kind"] as? String == "x" else { throw Invalid() }
        if let error = page["error"] as? String {
            throw Invalid(String(error.prefix(120)))
        }
        guard let posts = page["posts"] as? [[String: String]],
              (1...200).contains(posts.count),
              let original = page["url"] as? String, posts.first?["url"] == original else { throw Invalid() }
        var blocks = [String]()
        var seen = Set<String>()
        var units = 0
        for post in posts {
            guard let author = post["author"],
                  author.wholeMatch(of: #/@[A-Za-z0-9_]{1,15}/#) != nil,
                  let url = post["url"], let id = url.split(separator: "/").last,
                  id.wholeMatch(of: #/[0-9]{1,20}/#) != nil,
                  url == "https://x.com/\(author.dropFirst())/status/\(id)",
                  let body = post["text"], !body.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            else { throw Invalid() }
            guard seen.insert(String(id)).inserted else { continue }
            units += body.utf16.count
            guard units <= 200_000 else { throw Invalid() }
            let label = blocks.isEmpty ? "元投稿" : "返信 \(blocks.count)"
            blocks.append("【\(label)】\(author)\n\(body)\n\(url)")
        }
        let limited = (page["truncated"] as? Bool) == true
        title = "Xの元投稿と返信\(blocks.count - 1)件" + (limited ? "（上限に到達）" : "")
        if limited { blocks.append("※ 取得できる上限に達したため、ここまでをコピーしました。") }
        text = blocks.joined(separator: "\n\n")
    }
}
