import Combine
import WebKit

enum JimakuURL {
    static func from(_ input: String) -> URL? {
        let pattern = #"(?i)https?://(?:(?:(?:www|m|music)\.)?youtube\.com/(?:watch\?|shorts/|live/|embed/)|youtu\.be/)[^\s<>"「」]+"#
        guard let range = input.range(of: pattern, options: .regularExpression),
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

private struct ReadError: LocalizedError {
    var errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

@MainActor
final class TranscriptReader: NSObject, ObservableObject, WKNavigationDelegate {
    @Published private(set) var isLoading = false
    let webView: WKWebView
    private var token = UUID()
    private var failed = false

    override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.defaultWebpagePreferences.preferredContentMode = .desktop
        config.mediaTypesRequiringUserActionForPlayback = .all
        config.allowsInlineMediaPlayback = true
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        webView.navigationDelegate = self
        webView.isUserInteractionEnabled = false
        webView.accessibilityElementsHidden = true
    }

    func cancel() {
        token = UUID()
        isLoading = false
        webView.stopLoading()
        webView.loadHTMLString("", baseURL: nil)
    }

    func fetch(_ input: String) async throws -> String {
        guard let url = JimakuURL.from(input), let id = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first?.value
        else { throw ReadError("YouTubeの動画リンクを指定してください。") }
        guard let script = Bundle.main.url(forResource: "transcript", withExtension: "js") else {
            throw ReadError("読み取り処理が見つかりません。")
        }
        let source = try String(contentsOf: script, encoding: .utf8)
        let current = UUID()
        token = current
        failed = false
        isLoading = true
        defer { if token == current { cancel() } }
        webView.load(URLRequest(url: url, timeoutInterval: 18))
        for _ in 0..<60 {
            try await Task.sleep(for: .milliseconds(300))
            guard token == current else { throw CancellationError() }
            if failed { throw ReadError("YouTubeを開けません。通信状況をご確認ください。") }
            let ready = try? await webView.evaluateJavaScript("""
              location.hostname === 'www.youtube.com' &&
              !!document.querySelector('ytd-watch-flexy[video-id="\(id)"] ytd-video-description-transcript-section-renderer button, button[aria-label="文字起こしを表示"], button[aria-label="Show transcript"]')
              """, in: nil, contentWorld: .defaultClient)
            guard ready as? Bool == true else { continue }
            let result = try await webView.callAsyncJavaScript(source + """
              const { currentWatch, videoId, transcript } = jimakuTranscript;
              const watch = currentWatch(id);
              function check() {
                if (!watch || videoId() !== id || currentWatch(id) !== watch) throw Error('動画を確認できませんでした。');
              }
              try {
                check();
                return { text: await transcript({id, watch, check, restore: () => false}) };
              } catch (e) { return { error: e.message }; }
              """, arguments: ["id": id], in: nil, contentWorld: .defaultClient) as? [String: String]
            try Task.checkCancellation()
            guard token == current else { throw CancellationError() }
            guard let text = result?["text"], !text.isEmpty else {
                throw ReadError(result?["error"] ?? "時刻つきの文字起こしを取得できませんでした。")
            }
            return text
        }
        throw ReadError("文字起こしが見つかりません。字幕がない動画や、ログインが必要な動画は取得できません。")
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard action.targetFrame?.isMainFrame != false else { return decisionHandler(.allow) }
        let url = action.request.url
        let allowed = url?.absoluteString == "about:blank" ||
            (url?.scheme == "https" && url?.host == "www.youtube.com" && url?.path == "/watch")
        if !allowed { failed = true }
        decisionHandler(allowed ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { failed = true }
    }
}
