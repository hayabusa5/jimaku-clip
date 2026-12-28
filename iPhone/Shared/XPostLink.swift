import Foundation

struct XPostLink: Identifiable {
    let url: URL
    let id: String

    init?(_ value: String) {
        let text = value.trimmingCharacters(in: .whitespacesAndNewlines)
        guard text.utf8.count <= 4096, !text.contains(where: { $0.isWhitespace }),
              let link = URLComponents(string: text),
              link.scheme?.lowercased() == "https", link.user == nil, link.password == nil, link.port == nil,
              let host = link.host?.lowercased(),
              host.wholeMatch(of: #/(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com/#) != nil,
              let match = link.percentEncodedPath.wholeMatch(of: #//([A-Za-z0-9_]{1,15}|i/web)/status/([0-9]{1,20})(?:/(?:photo|video)/[1-4])?/?/#),
              let clean = URL(string: "https://x.com/\(match.1)/status/\(match.2)") else { return nil }
        url = clean
        id = String(match.2)
    }
}
