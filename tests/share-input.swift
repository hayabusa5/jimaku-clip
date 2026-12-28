import Foundation

@main
struct ShareInputTest {
    static func main() {
        let id = "ABCDEFGHIJK"
        let expected = "https://www.youtube.com/watch?v=\(id)&app=desktop&hl=ja"
        for value in ["https://youtu.be/\(id)?si=tracking",
                      "https://m.youtube.com/watch?list=sample&v=\(id)",
                      "https://www.youtube.com/shorts/\(id)"] {
            guard case let .video(url) = SharedInput.parse(value), url.absoluteString == expected
            else { fatalError("動画リンクの正規化に失敗") }
        }
        for value in ["https://x.com.example.invalid/name/status/991", "https://example.invalid/?url=https://youtu.be/\(id)",
                      "file:///test.txt", "https://youtube.com.example.invalid/watch?v=\(id)",
                      "", String(repeating: "🌱", count: 100_001)] {
            guard case .unsupported = SharedInput.parse(value) else { fatalError("非対応の入力") }
        }
        for value in ["0:01 発芽🌱\n0:20 本葉が出ました", "説明とリンク https://youtu.be/\(id)"] {
            guard case let .text(text) = SharedInput.parse(value), text == value
            else { fatalError("選択文が変化しました") }
        }
        guard case let .x(link) = SharedInput.parse("https://mobile.twitter.com/example/status/1001/photo/1?s=1"),
              link.url.absoluteString == "https://x.com/example/status/1001",
              XPostLink("https://x.com/example/status/1suffix") == nil,
              XPostLink("https://example.invalid" + "@x.com/example/status/1") == nil
        else { fatalError("投稿リンクの検査に失敗") }
        let first = ["author": "@example", "displayName": "編集部🌱", "createdAt": "2026-01-01T00:00:00.000Z",
                     "text": "元投稿の本文", "url": link.url.absoluteString]
        let second = ["author": "@reader", "displayName": "読者", "createdAt": "2026-01-01T00:01:00.000Z",
                      "text": "返信の本文", "url": "https://x.com/reader/status/1002"]
        let page: [String: Any] = ["kind": "x", "url": link.url.absoluteString, "posts": [first, second]]
        guard let conversation = try? XConversation(page: page, timeZone: TimeZone(secondsFromGMT: 32400)!),
              conversation.singleText == "編集部🌱（@example）\n2026/01/01 09:00:00 UTC+09:00\n元投稿の本文\nhttps://x.com/example/status/1001",
              conversation.replyCount == 1, conversation.text.contains("【返信 1】読者（@reader）") else {
            fatalError("投稿1件と返信の出力が不正です")
        }
        print("動画リンク、選択文、未対応の入力を確認しました。")
    }
}
