import Foundation

enum SharedInput {
    case video(URL)
    case x(XPostLink)
    case text(String)
    case unsupported(String)

    static let linkHelp = "YouTubeの動画リンク、Xの投稿リンク、または選択した文章を共有してください。"

    static func videoLink(_ raw: String) -> URL? {
        JimakuURL.from(raw.trimmingCharacters(in: .whitespacesAndNewlines), standalone: true)
    }

    static func parse(_ input: String) -> SharedInput {
        guard input.utf16.count <= 200_000 else {
            return .unsupported("文章が長すぎます。範囲を短く選び直してください。")
        }
        let text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        if let link = XPostLink(text) { return .x(link) }
        if let video = videoLink(text) { return .video(video) }
        if text.isEmpty || text.range(of: #"(?i)^[a-z][a-z0-9+.-]*:\S+$"#, options: .regularExpression) != nil {
            return .unsupported(linkHelp)
        }
        return .text(text)
    }
}
