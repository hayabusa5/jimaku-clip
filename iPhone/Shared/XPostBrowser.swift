import UIKit
import WebKit

@MainActor
final class XPostBrowser: UIViewController, WKNavigationDelegate {
    private let link: XPostLink
    private let onClose: () -> Void
    private let webView: WKWebView
    private let message = UILabel()
    private let copyButton = UIButton(type: .system)
    private var didClose = false
    private var didCopy = false

    init(link: XPostLink, onClose: @escaping () -> Void) {
        self.link = link
        self.onClose = onClose
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.defaultWebpagePreferences.preferredContentMode = .mobile
        configuration.mediaTypesRequiringUserActionForPlayback = .all
        self.webView = WKWebView(frame: .zero, configuration: configuration)
        super.init(nibName: nil, bundle: nil)
        webView.navigationDelegate = self
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        title = "x.com の投稿"
        navigationItem.leftBarButtonItem = UIBarButtonItem(
            barButtonSystemItem: .close,
            target: self,
            action: #selector(close)
        )

        message.text = "投稿内容を確認してからコピーできます。ログインが必要な場合はSafariで開いてください。"
        message.numberOfLines = 0
        message.font = .preferredFont(forTextStyle: .footnote)
        message.textColor = .secondaryLabel

        copyButton.setTitle("この投稿をコピー", for: .normal)
        copyButton.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        copyButton.addTarget(self, action: #selector(copyPost), for: .touchUpInside)

        let controls = UIStackView(arrangedSubviews: [message, copyButton])
        controls.axis = .vertical
        controls.spacing = 10
        controls.translatesAutoresizingMaskIntoConstraints = false
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        view.addSubview(controls)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: controls.topAnchor, constant: -8),
            controls.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 16),
            controls.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -16),
            controls.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -10)
        ])
        webView.load(URLRequest(url: link.url, cachePolicy: .reloadIgnoringLocalCacheData))
    }

    @objc private func close() {
        finish()
    }

    @objc private func copyPost() {
        guard !didClose, !didCopy else { return }
        didCopy = true
        copyButton.isEnabled = false
        Task { await readPost() }
    }

    private func readPost() async {
        defer {
            if !didClose { copyButton.isEnabled = true }
        }
        do {
            guard let source = Bundle.main.url(forResource: "XPage", withExtension: "js"),
                  let javascript = try? String(contentsOf: source, encoding: .utf8) else {
                throw ReadError("投稿の読み取り処理が見つかりません。")
            }
            let value = try await webView.callAsyncJavaScript(
                """
                \(javascript)
                return ExtensionPreprocessingJS.readSingle()
                """,
                arguments: [:],
                in: nil,
                contentWorld: .defaultClient
            )
            guard !didClose, view.window != nil else { return }
            guard let page = value as? [String: Any],
                  page["kind"] as? String == "x",
                  let pageURL = page["url"] as? String,
                  XPostLink(pageURL)?.id == link.id,
                  let posts = page["posts"] as? [[String: String]],
                  posts.count == 1,
                  let currentURL = webView.url?.absoluteString,
                  XPostLink(currentURL)?.id == link.id else {
                throw ReadError("投稿を確認できません。ログインが必要な場合はSafariで開いてください。")
            }
            let clip = try XConversation(page: page)
            let single = clip.singleText
            ClipSharing.copy(single)
            let sheet = ClipSharing.controller(for: single, title: "Xの投稿1件")
            sheet.completionWithItemsHandler = { [weak self] _, _, _, _ in
                Task { @MainActor in self?.finish() }
            }
            present(sheet, animated: true)
        } catch is CancellationError {
        } catch {
            didCopy = false
            message.text = (error as? LocalizedError)?.errorDescription ?? "投稿をコピーできません。Safariで開いてお試しください。"
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        guard !didClose else { return }
        message.text = "Xの投稿を表示できません。ログインが必要な場合はSafariで開いてください。"
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        self.webView(webView, didFail: navigation, withError: error)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard navigationAction.targetFrame?.isMainFrame == true,
              let url = navigationAction.request.url,
              url.scheme?.lowercased() == "https",
              ["x.com", "www.x.com"].contains(url.host?.lowercased()),
              XPostLink(url.absoluteString)?.id == link.id else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    private func finish() {
        guard !didClose else { return }
        didClose = true
        webView.stopLoading()
        webView.navigationDelegate = nil
        onClose()
    }
}

private struct ReadError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}
