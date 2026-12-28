import UIKit
import WebKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    private var reader: TranscriptReader?
    private let spinner = UIActivityIndicatorView(style: .large)
    private let titleLabel = UILabel()
    private var didStart = false
    private var didFinish = false
    private let close = UIButton(type: .system)

    @objc private func dismissSheet() {
        guard !didFinish else { return }
        didFinish = true
        reader?.cancel()
        extensionContext?.completeRequest(returningItems: nil)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.97, green: 0.96, blue: 1, alpha: 1)
        titleLabel.text = "共有された内容を確認中…"
        titleLabel.font = .preferredFont(forTextStyle: .headline)
        titleLabel.textColor = UIColor(red: 0.12, green: 0.09, blue: 0.22, alpha: 1)
        titleLabel.textAlignment = .center
        titleLabel.numberOfLines = 0
        close.setTitle("キャンセル", for: .normal)
        close.addTarget(self, action: #selector(dismissSheet), for: .touchUpInside)
        spinner.startAnimating()
        let stack = UIStackView(arrangedSubviews: [spinner, titleLabel, close])
        stack.axis = .vertical
        stack.spacing = 18
        stack.alignment = .center
        view.addSubview(stack)
        stack.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            stack.widthAnchor.constraint(equalTo: view.widthAnchor, constant: -48),
            stack.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor)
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

        // Safari ではページ側の結果を先に見る。XのURLから再取得はしない。
        for provider in providers where provider.hasItemConformingToTypeIdentifier(UTType.propertyList.identifier) {
            guard let payload = try? await provider.loadItem(forTypeIdentifier: UTType.propertyList.identifier) as? [String: Any],
                  let page = payload[NSExtensionJavaScriptPreprocessingResultsKey] as? [String: Any] else { continue }
            guard !didFinish else { return }
            switch page["kind"] as? String {
            case "x":
                do {
                    let thread = try XConversation(page: page)
                    copyAndShare(thread.text, title: thread.title)
                } catch {
                    showResult(error.localizedDescription)
                }
                return
            case "youtube":
                if let value = page["url"] as? String {
                    await copyYouTube(value)
                    return
                }
            default:
                showResult("YouTubeの動画か、Safariで開いたXの投稿を共有してください。")
                return
            }
        }

        for provider in providers {
            guard !didFinish else { return }
            if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier),
               let url = try? await provider.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL,
               JimakuURL.from(url.absoluteString) != nil {
                await copyYouTube(url.absoluteString)
                return
            }
            if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier),
               let value = try? await provider.loadItem(forTypeIdentifier: UTType.plainText.identifier) {
                let raw = (value as? String) ?? (value as? Data).flatMap { String(data: $0, encoding: .utf8) }
                if let raw, JimakuURL.from(raw) != nil {
                    await copyYouTube(raw)
                    return
                }
            }
        }
        showResult("YouTubeの動画かXの投稿を共有してください。XはSafariで投稿を開き、ページの「共有」から選んでください。")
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
