import LinkPresentation
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WebKit

@MainActor
enum ClipSharing {
    static func copy(_ text: String) {
        UIPasteboard.general.setItems(
            [[UTType.utf8PlainText.identifier: text]],
            options: [.localOnly: true]
        )
    }

    static func controller(for text: String, title: String? = nil) -> UIActivityViewController {
        // 標準のテキストに目印を付け、共有先に自分の拡張が再び出るのを防ぐ。
        // project.yml の NSExtensionActivationRule と同じ識別子を使う。
        let item = NSItemProvider(item: text as NSString, typeIdentifier: UTType.utf8PlainText.identifier)
        item.registerDataRepresentation(forTypeIdentifier: "app.jimaku-clip.transcript", visibility: .all) { receive in
            receive(Data(text.utf8), nil)
            return nil
        }
        let configuration = UIActivityItemsConfiguration(itemProviders: [item])
        let preview = LPLinkMetadata()
        preview.title = title ?? "時刻つきの文字起こし（\(text.split(separator: "\n").count)行）"
        if let icon = UIImage(named: "icon128.png") {
            preview.iconProvider = NSItemProvider(object: icon)
        }
        configuration.metadataProvider = { key in
            key == .linkPresentationMetadata ? preview : nil
        }
        let sheet = UIActivityViewController(activityItemsConfiguration: configuration)
        sheet.excludedActivityTypes = [.copyToPasteboard]
        if #available(iOS 18, *) {
            sheet.excludedActivitySectionTypes = [.peopleSuggestions]
        }
        return sheet
    }
}

struct TranscriptWebView: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView {
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.isScrollEnabled = false
        webView.alpha = 0.01
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

struct JimakuTheme {
    static let purple = Color(red: 0.35, green: 0.255, blue: 0.808)
    static let ink = Color(red: 0.12, green: 0.09, blue: 0.22)
    static let background = Color(red: 0.97, green: 0.96, blue: 1)
}
