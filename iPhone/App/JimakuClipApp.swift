import SwiftUI
import UIKit

@main
struct JimakuClipApp: App {
    var body: some Scene { WindowGroup { ContentView() } }
}

struct ContentView: View {
    @StateObject private var reader = TranscriptReader()
    @State private var input = ""
    @State private var copiedLines: Int?
    @State private var error: String?
    @State private var sharePayload: SharePayload?
    @State private var xPostLink: XPostLink?
    @State private var started = false

    var body: some View {
        NavigationStack {
            ZStack {
                JimakuTheme.background.ignoresSafeArea()
                ScrollView {
                    VStack(alignment: .leading, spacing: 22) {
                        header
                        inputCard
                        if let copiedLines { success(lines: copiedLines) }
                        if let message = error { errorCard(message) }
                        instructions
                        TranscriptWebView(webView: reader.webView)
                            .frame(height: 64)
                            .clipShape(RoundedRectangle(cornerRadius: 16))
                    }
                    .padding(20)
                }
            }
            .preferredColorScheme(.light)
            .navigationTitle("字幕クリップ")
            .navigationBarTitleDisplayMode(.inline)
            .sheet(item: $sharePayload) { payload in
                ShareSheet(text: payload.text)
                    .presentationDetents([.medium, .large])
                    .ignoresSafeArea()
            }
            .sheet(item: $xPostLink) { link in
                XPostBrowserView(link: link) { xPostLink = nil }
                    .interactiveDismissDisabled()
            }
            .task {
                #if DEBUG
                if let index = CommandLine.arguments.firstIndex(of: "-testURL"),
                   CommandLine.arguments.indices.contains(index + 1), !started {
                    input = CommandLine.arguments[index + 1]
                    started = true
                    await copyTranscript()
                }
                #endif
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            Image(systemName: "play.rectangle.on.rectangle.fill")
                .font(.system(size: 37, weight: .bold))
                .foregroundStyle(JimakuTheme.purple)
            Text("YouTubeとXをコピー")
                .font(.title2.weight(.bold))
                .foregroundStyle(JimakuTheme.ink)
            Text("時刻付きの字幕や投稿をコピーし、共有画面を開きます。")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
    }

    // 手入力の変更だけで前の結果を消す。ペースト直後の判定結果は残す。
    private var editedInput: Binding<String> {
        Binding(get: { input }, set: { value in
            input = value
            copiedLines = nil
            error = nil
        })
    }

    private var inputCard: some View {
        VStack(alignment: .leading, spacing: 13) {
            HStack {
                Text("動画・投稿のURL").font(.headline).foregroundStyle(JimakuTheme.ink)
                Spacer()
                PasteButton(payloadType: String.self) { values in
                    guard let value = values.first else { return }
                    input = value
                    copiedLines = nil
                    error = nil
                    if XPostLink(value) == nil { Task { await copyTranscript() } }
                }.tint(JimakuTheme.purple).disabled(reader.isLoading || sharePayload != nil)
            }
            TextField("https://www.youtube.com/watch?v=...", text: editedInput, axis: .vertical)
                .textInputAutocapitalization(.never)
                .keyboardType(.URL)
                .autocorrectionDisabled()
                .disabled(reader.isLoading || sharePayload != nil)
                .textFieldStyle(.plain)
                .padding(14)
                .background(.white, in: RoundedRectangle(cornerRadius: 12))
            Button {
                if let link = XPostLink(input) {
                    xPostLink = link
                } else {
                    Task { await copyTranscript() }
                }
            } label: {
                let post = XPostLink(input) != nil
                Label(reader.isLoading ? "取得中…" : (post ? "Xで投稿を開く" : "文字起こしをコピー"),
                      systemImage: post ? "arrow.up.right.square" : "doc.on.doc.fill")
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 15)
            }
            .buttonStyle(.borderedProminent)
            .tint(JimakuTheme.purple)
            .disabled(reader.isLoading || sharePayload != nil ||
                      (JimakuURL.from(input) == nil && XPostLink(input) == nil))
        }
        .padding(16)
        .background(.white.opacity(0.8), in: RoundedRectangle(cornerRadius: 20))
    }

    private func success(lines: Int) -> some View {
        Label("時刻つきで \(lines) 行をコピーしました", systemImage: "checkmark.circle.fill")
            .font(.subheadline.weight(.semibold)).foregroundStyle(.green)
            .padding(.horizontal, 4)
    }

    private func errorCard(_ text: String) -> some View {
        Label(text, systemImage: "exclamationmark.triangle.fill")
            .font(.subheadline).foregroundStyle(.red)
            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(.red.opacity(0.08), in: RoundedRectangle(cornerRadius: 14))
    }

    private var instructions: some View {
        VStack(alignment: .leading, spacing: 9) {
            Label("YouTubeやBraveからコピー", systemImage: "play.rectangle").font(.headline).foregroundStyle(JimakuTheme.ink)
            Text("動画ページの「共有」から「字幕クリップ」を選びます。見つからない場合は「その他」を開いてください。")
            Divider().padding(.vertical, 5)
            Label("Xの投稿と返信をコピー", systemImage: "bubble.left.and.bubble.right")
                .font(.headline).foregroundStyle(JimakuTheme.ink)
            Text("Safariでは「この投稿だけコピー」または「返信もまとめてコピー」を選べます。Braveではリンクを共有して「Xで投稿を開く」から「この投稿をコピー」を押します。")
            Text("表示名、投稿日時、本文、投稿リンクをコピーします。")
                .font(.footnote)
            Divider().padding(.vertical, 5)
            Label("Braveで選んだ文章", systemImage: "text.quote")
                .font(.headline).foregroundStyle(JimakuTheme.ink)
            Text("記事や投稿の文章を選び、選択メニューの「共有」から「字幕クリップ」を開きます。内容を確認して「コピーして共有」を押します。")
            Divider().padding(.vertical, 5)
            Text("コピーはこのiPhone内だけです。共有先は自分で選べます。コピーだけでよければ共有画面を閉じてください。")
                .font(.footnote).padding(.top, 8)
        }
        .font(.subheadline)
        .foregroundStyle(.secondary)
        .padding(.horizontal, 4)
    }

    private func copyTranscript() async {
        guard !reader.isLoading, sharePayload == nil else { return }
        copiedLines = nil
        error = nil
        guard JimakuURL.from(input) != nil else {
            error = "YouTubeの動画かXの投稿のURLを入力してください。"
            return
        }
        do {
            let text = try await reader.fetch(input)
            ClipSharing.copy(text)
            copiedLines = text.split(separator: "\n").count
            sharePayload = SharePayload(text: text)
        } catch { self.error = error.localizedDescription }
    }
}

private struct SharePayload: Identifiable {
    let id = UUID()
    let text: String
}

private struct ShareSheet: UIViewControllerRepresentable {
    let text: String

    func makeUIViewController(context: Context) -> UIActivityViewController {
        ClipSharing.controller(for: text)
    }

    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}

private struct XPostBrowserView: UIViewControllerRepresentable {
    let link: XPostLink
    let onClose: () -> Void

    func makeUIViewController(context: Context) -> UINavigationController {
        UINavigationController(rootViewController: XPostBrowser(link: link, onClose: onClose))
    }

    func updateUIViewController(_ uiViewController: UINavigationController, context: Context) {}
}
