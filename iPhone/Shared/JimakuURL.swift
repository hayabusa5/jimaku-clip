import Foundation

enum JimakuURL {
    static func from(_ input: String, standalone: Bool = false) -> URL? {
        let pattern = #"(?i)https?://(?:(?:(?:www|m|music)\.)?youtube\.com/(?:watch\?|shorts/|live/|embed/)|youtu\.be/)[^\s<>"「」]+"#
        guard let range = input.range(of: pattern, options: .regularExpression),
              !standalone || range == input.startIndex..<input.endIndex,
              let url = URLComponents(string: String(input[range])) else { return nil }
        let parts = url.path.split(separator: "/")
        let value: String?
        if url.host?.lowercased() == "youtu.be" {
            value = parts.first.map(String.init)
        } else if url.path == "/watch" {
            value = url.queryItems?.first(where: { $0.name == "v" })?.value
        } else {
            value = parts.dropFirst().first.map(String.init)
        }
        guard let value, value.range(of: #"^[A-Za-z0-9_-]{11}$"#, options: .regularExpression) != nil else { return nil }
        return URL(string: "https://www.youtube.com/watch?v=\(value)&app=desktop&hl=ja")
    }
}
