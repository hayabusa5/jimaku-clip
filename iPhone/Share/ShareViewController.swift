import UIKit
import WebKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    private var reader: TranscriptReader?
    private let spinner = UIActivityIndicatorView(style: .large)
    private let titleLabel = UILabel()
    private let preview = UITextView()
    private let confirm = UIButton(type: .system)
    private let replies = UIButton(type: .system)
    private enum Choice {
        case selection(String)
        case post(XConversation)
        case open(XPostLink)
    }
    private var choice: Choice?
    private var didStart = false
    private var didFinish = false
    private let close = UIButton(type: .system)

    @objc private func dismissSheet() {
        guard !didFinish else { return }
        didFinish = true
        reader?.cancel()
        extensionContext?.completeRequest(returningItems: nil)
    }

    @objc private func confirmChoice() {
        guard let choice, !didFinish else { return }
        self.choice = nil
        confirm.isHidden = true
        replies.isHidden = true
        preview.isHidden = true
        switch choice {
        case .selection(let text):
            copyAndShare(text, title: "選んだ文章（\(text.count)文字）")
        case .post(let thread):
            copyAndShare(thread.singleText, title: "Xの投稿1件")
        case .open(let link):
            let browser = XPostBrowser(link: link) { [weak self] in self?.dismissSheet() }
            let navigation = UINavigationController(rootViewController: browser)
            navigation.modalPresentationStyle = .fullScreen
            present(navigation, animated: true)
        }
    }

    @objc private func includeReplies() {
        guard case .post(let thread) = choice, !didFinish else { return }
        choice = nil
        confirm.isHidden = true
        replies.isHidden = true
        preview.isHidden = true
        copyAndShare(thread.text, title: thread.title)
    }

    private func offer(_ choice: Choice, title: String, button: String, text: String? = nil) {
        guard !didFinish else { return }
        self.choice = choice
        spinner.stopAnimating()
        titleLabel.text = title
        preview.text = text
        preview.isHidden = text == nil
        preview.setContentOffset(.zero, animated: false)
        confirm.configuration?.title = button
        confirm.isHidden = false
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.97, green: 0.96, blue: 1, alpha: 1)
        titleLabel.text = "共有された内容を確認中…"
        titleLabel.font = .preferredFont(forTextStyle: .headline)
        titleLabel.textColor = UIColor(red: 0.12, green: 0.09, blue: 0.22, alpha: 1)
        titleLabel.textAlignment = .center
        titleLabel.numberOfLines = 0
        preview.isEditable = false
        preview.isHidden = true
        preview.backgroundColor = .white
        preview.layer.cornerRadius = 12
        preview.textContainerInset = UIEdgeInsets(top: 14, left: 12, bottom: 14, right: 12)
        preview.adjustsFontForContentSizeCategory = true
        preview.font = .preferredFont(forTextStyle: .body)
        preview.textColor = titleLabel.textColor
        preview.accessibilityLabel = "共有する文章の確認"
        var style = UIButton.Configuration.filled()
        style.title = "コピーして共有"
        style.baseBackgroundColor = UIColor(red: 0.35, green: 0.255, blue: 0.808, alpha: 1)
        style.cornerStyle = .medium
        style.buttonSize = .large
        confirm.configuration = style
        confirm.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        confirm.addTarget(self, action: #selector(confirmChoice), for: .touchUpInside)
        confirm.isHidden = true
        replies.setTitle("返信もまとめてコピー", for: .normal)
        replies.addTarget(self, action: #selector(includeReplies), for: .touchUpInside)
        replies.isHidden = true
        close.setTitle("キャンセル", for: .normal)
        close.addTarget(self, action: #selector(dismissSheet), for: .touchUpInside)
        spinner.startAnimating()
        let stack = UIStackView(arrangedSubviews: [spinner, titleLabel, preview, confirm, replies, close])
        stack.axis = .vertical
        stack.spacing = 18
        stack.alignment = .center
        view.addSubview(stack)
        stack.translatesAutoresizingMaskIntoConstraints = false
        let height = preview.heightAnchor.constraint(equalTo: view.heightAnchor, multiplier: 0.43)
        height.priority = .defaultHigh
        let center = stack.centerYAnchor.constraint(equalTo: view.safeAreaLayoutGuide.centerYAnchor)
        center.priority = .defaultHigh
        NSLayoutConstraint.activate([
            stack.widthAnchor.constraint(equalTo: view.widthAnchor, constant: -48),
            preview.widthAnchor.constraint(equalTo: stack.widthAnchor),
            height, center,
            titleLabel.widthAnchor.constraint(equalTo: stack.widthAnchor),
            stack.topAnchor.constraint(greaterThanOrEqualTo: view.safeAreaLayoutGuide.topAnchor, constant: 12),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -12),
            stack.centerXAnchor.constraint(equalTo: view.centerXAnchor)
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !didStart, !didFinish else { return }
        didStart = true
        Task { await run() }
    }

    private func run() async {
        let items = extensionContext?.inputItems as? [NSExtensionItem] ?? []
        let providers = items.flatMap { $0.attachments ?? [] }

        // Safariでは今見ているページを優先し、追加のページを開かない。
        for provider in providers where provider.hasItemConformingToTypeIdentifier(UTType.propertyList.identifier) {
            guard let payload = try? await provider.loadItem(forTypeIdentifier: UTType.propertyList.identifier) as? [String: Any],
                  let page = payload[NSExtensionJavaScriptPreprocessingResultsKey] as? [String: Any] else { continue }
            guard !didFinish else { return }
            switch page["kind"] as? String {
            case "x":
                do {
                    let thread = try XConversation(page: page)
                    if thread.replyCount == 0 {
                        copyAndShare(thread.singleText, title: "Xの投稿1件")
                    } else {
                        offer(.post(thread), title: "Xの投稿と返信\(thread.replyCount)件",
                              button: "この投稿だけコピー", text: thread.singleText)
                        replies.isHidden = false
                    }
                } catch {
                    showResult(error.localizedDescription)
                }
                return
            case "youtube":
                if let value = page["url"] as? String, let url = SharedInput.videoLink(value) {
                    await copyYouTube(url.absoluteString)
                } else {
                    showResult(SharedInput.linkHelp)
                }
                return
            default:
                showResult("YouTubeの動画か、Safariで開いたXの投稿を共有してください。")
                return
            }
        }

        // リンクと同時に渡されるページタイトルを、選択した本文と取り違えない。
        let links = providers.filter { $0.hasItemConformingToTypeIdentifier(UTType.url.identifier) }
        if !links.isEmpty {
            guard links.count == 1, let link = await loadString(links[0], type: .url) else {
                showResult(SharedInput.linkHelp)
                return
            }
            await handle(SharedInput.parse(link), urlOnly: true)
            return
        }

        let texts = providers.filter { $0.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) }
        guard texts.count == 1, let value = await loadString(texts[0], type: .plainText), !didFinish else {
            showResult(SharedInput.linkHelp)
            return
        }
        await handle(SharedInput.parse(value), urlOnly: false)
    }

    private func handle(_ input: SharedInput, urlOnly: Bool) async {
        guard !didFinish else { return }
        switch input {
        case .video(let url):
            await copyYouTube(url.absoluteString)
        case .x(let link):
            offer(.open(link), title: "投稿を開き、内容を確認してからコピーできます。\nログインが必要な場合はSafariで投稿を開いて共有してください。",
                  button: "Xで投稿を開く")
        case .text(let text):
            guard !urlOnly else { return showResult(SharedInput.linkHelp) }
            offer(.selection(text), title: "共有する文章を確認してください", button: "コピーして共有", text: text)
        case .unsupported(let message):
            showResult(message)
        }
    }

    private func loadString(_ provider: NSItemProvider, type: UTType) async -> String? {
        guard let item = try? await provider.loadItem(forTypeIdentifier: type.identifier) else { return nil }
        if let url = item as? URL { return type == .url ? url.absoluteString : nil }
        if let data = item as? Data { return String(data: data, encoding: .utf8) }
        return item as? String
    }

    private func copyYouTube(_ input: String) async {
        guard !didFinish else { return }
        titleLabel.text = "文字起こしをコピー中…"
        let reader = TranscriptReader()
        self.reader = reader
        let web = reader.webView
        web.frame = view.bounds
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.alpha = 0.01
        view.insertSubview(web, at: 0)
        defer { web.removeFromSuperview() }
        do {
            let text = try await reader.fetch(input)
            copyAndShare(text, title: "時刻つきの文字起こし（\(text.split(separator: "\n").count)行）")
        } catch {
            showResult(error.localizedDescription)
        }
    }

    private func copyAndShare(_ text: String, title: String) {
        guard !didFinish else { return }
        ClipSharing.copy(text)
        showResult("\(title)をコピーしました")
        let sheet = ClipSharing.controller(for: text, title: title)
        sheet.popoverPresentationController?.sourceView = titleLabel
        sheet.popoverPresentationController?.sourceRect = titleLabel.bounds
        sheet.completionWithItemsHandler = { [weak self] _, _, _, _ in
            self?.dismissSheet()
        }
        present(sheet, animated: true)
    }

    private func showResult(_ message: String) {
        guard !didFinish else { return }
        spinner.stopAnimating()
        titleLabel.text = message
        close.setTitle("閉じる", for: .normal)
    }
}
