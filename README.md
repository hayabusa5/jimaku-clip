<img src="extension/icons/icon128.png" width="72" height="72" alt="字幕クリップのアイコン">

# 字幕クリップ

YouTubeの時刻付き文字起こしと、Xで開いた投稿をコピーできます。Macでは、記事や字幕をワンクリックで要約する「要約クリップ」も選べます。

| やりたいこと | 操作 |
| --- | --- |
| MacのBrave・Chromeで字幕をコピー | YouTubeのタイトル横か、固定した[字幕クリップ](extension)を押す |
| MacのBrave・ChromeでXの1投稿をコピー | 投稿の詳細を開き、字幕クリップを押す |
| MacでYouTubeの字幕や記事を要約 | [要約クリップを準備](mac/README.md)して、星のアイコンを押す |
| iPhoneのYouTube・Brave・Safariで字幕をコピー | 動画を共有して「字幕クリップ」を選ぶ |
| iPhoneのBrave・Xアプリから1投稿をコピー | 投稿のリンクを共有して「字幕クリップ」→「Xで投稿を開く」→「この投稿をコピー」 |
| iPhoneのSafariで投稿をコピー | 投稿を共有して「字幕クリップ」を選ぶ。返信もあるときは対象を選択 |

**iPhoneではコピー直後に共有画面が開きます。** 共有先は自分で選びます。キャンセルしてもコピーは残ります。

### 利用前に

YouTube・Xの非公式ツールです。[YouTubeの利用規約](https://www.youtube.com/static?gl=JP&template=terms)はコンテンツの複製や自動アクセスを、[Xの利用規約](https://x.com/ja/tos)は無許可のスクレイピング等を制限しています。ボタン操作や個人利用だけで許可されるとは限りません。取得方法と対象コンテンツの両方について、権限のある範囲でお使いください。MITライセンスの対象はこのソフトウェアです。第三者の字幕・投稿・記事の権利は含まれません。

## Macでワンクリック要約

<img src="summary/icons/icon48.png" alt="要約クリップ" width="40" height="40">

[初回の準備と使い方](mac/README.md) に沿って `mac/Install.command` と [summary](summary) フォルダを使います。要約クリップは単独でも動きます。

- 動画ページや記事で星のアイコンを押すと、「要点」「自分ならどう活かせるか」「次の一手」を表示します。
- 初期設定はMac内のAIです。「AIと関心」で要約先と目標を保存できます。設定はこのブラウザ内に残ります。
- **Codex・Claude Codeを選ぶと、実行のたびに本文や字幕と関心メモが選択先のサービスに送られます。** 本人の契約ログインを使います。APIキーは使いません。利用枠や追加クレジットは各社の契約と設定に従います。

### YouTubeのコピー例

```text
0:03 今日は種の発芽を観察します。
0:12 まず、水を含ませた綿を用意します。
1:02:15 最後に変化を比べましょう。
```

## iPhoneで使う

### YouTubeの文字起こし

1. YouTubeで動画を開き、**共有 → その他 → 字幕クリップ** を選びます。表示されない場合は、アプリの列を左に送って「その他」を確認します。
2. 取得が終わると時刻付きの全文がコピーされ、そのままiPhoneの共有画面が開きます。
3. メモやテキストを受け取れるAIアプリなど、好きな共有先を選びます。**コピーだけでよい場合は共有画面を閉じます。** 共有先の一覧に目的のアプリがないときも、直接開いて貼り付けられます。

動画のリンクをコピーして「字幕クリップ」本体の「ペースト」を押す方法もあります。URLを手入力した場合は「文字起こしをコピー」を押します。

### Xの投稿を1件だけコピー

- **BraveやXアプリ** で投稿リンクを共有して「字幕クリップ」を選ぶか、本体に投稿リンクを貼り付けます。「Xで投稿を開く」を押し、表示された投稿を確認して「この投稿をコピー」を押します。ブラウザのログイン状態は引き継ぎません。表示できない場合はSafariで投稿を開いて共有してください。
- **Safari** で投稿の詳細ページを開き、共有メニューから「字幕クリップ」を選びます。返信がある場合は「この投稿だけコピー」を選びます。読み取れる返信がなければそのまま1件をコピーします。

次は架空の投稿例です。端末のタイムゾーンで日時を表示します。表示名がわからない場合は@ユーザー名だけを使います。投稿のURLから追跡パラメータを取り除きます。

```text
園芸部（@example）
2026/01/01 09:00:00 UTC+09:00
春に育てたい野菜は何ですか？
https://x.com/example/status/1001
```

### Safariで返信もまとめてコピー

Safariで投稿を開き、返信が表示されたら **共有 → 字幕クリップ → 返信もまとめてコピー** を選びます。元投稿と返信には見出しが付きます。

- その時点でページ内にある文章が対象です。自動スクロールや未表示の返信の追加取得は行いません。長い投稿は先に展開してください。
- 元投稿を含め最大200件、本文は合計20万UTF-16コード単位までです。上限に達した場合はその旨を表示します。表示順を使うため、返信の親子関係や全件取得は保証できません。引用先・おすすめなどの混入や欠落にも注意してください。
- 投稿者名や投稿の内容を外部に渡す前に、内容と相手を確認してください。

### Braveで選択した文章を共有

記事や投稿で文章を選択し、選択メニューの「共有」から「字幕クリップ」を開きます。プレビューを確認して「コピーして共有」を押します。共有元が選択した文章を渡すときに使えます。URLだけの共有とは扱いが異なります。

### 自分のiPhoneに入れる

Mac、Xcode、iOS 17以降のiPhoneが必要です。初回はGitHubの **Code → Download ZIP** からダウンロードして展開するか、このリポジトリをクローンしてください。

1. フォルダ構成を保ったまま、[`iPhone/JimakuClip.xcodeproj`](iPhone/JimakuClip.xcodeproj) をXcodeで開きます。
2. **Signing & Capabilities** で、`JimakuClip` と `JimakuShare` の両方に自分のチームを設定します。識別子は次の関係になるように、サンプルの `com.example` を自分の識別子に変更します。

   | ターゲット | Bundle Identifierの例 |
   | --- | --- |
   | JimakuClip | `com.example.JimakuClip` |
   | JimakuShare | `com.example.JimakuClip.Share` |

3. iPhoneを接続し、スキームを `JimakuClip`、実行先を自分のiPhoneにして実行します。求められたら端末のデベロッパモードを有効にします。アプリと共有拡張が一緒に入ります。

## MacのBrave・Chromeでコピーする

1. ダウンロードしたリポジトリを展開し、使い続ける場所に保存します。
2. Braveで `brave://extensions/`、Chromeで `chrome://extensions/` を開き、右上の「デベロッパー モード」をオンにします。
3. 「パッケージ化されていない拡張機能を読み込む」から [`extension`](extension) フォルダを選びます。
4. YouTubeの動画ページを再読み込みし、タイトル横の紫色の **文字起こしをコピー** を押します。画面が狭いときはアイコンだけになります。

ツールバーの拡張機能メニューで「字幕クリップ」をピン留めすると、スクロール中でもクリックひとつでコピーできます。すでに文字起こし欄を開いているときは、その言語を使います。検索による絞り込みは先に解除してください。

Xでは投稿を1件開き、固定アイコンを押します。コピーに成功するとアイコンにチェックが付きます。日時や本文が見つからないときは、アイコンに「!」が出ます。

## データの扱い

- YouTubeのページに表示される文字起こしを使います。録音や独自の音声認識は行いません。文字起こしの取得にはネット接続が必要です。
- コピー拡張は `https://www.youtube.com/*` でボタンを表示します。Xの投稿ではアイコンを押したときに対象タブを読み取ります。権限は `clipboardWrite`、`activeTab`、`scripting` です。
- iPhoneのYouTubeリンクは動画IDだけを使い、一時的なWebビューで動画を開きます。Safariで共有されたXのページは端末内で読み取ります。Xのリンクだけの場合は本人が「Xで投稿を開く」を押すと、一時的なブラウザでXに接続します。
- Macは通常のクリップボード、iPhoneは端末内のクリップボードに書き込みます。コピー機能に独自の履歴・アクセス解析・AIへの自動送信はありません。iPhoneで選んだ共有先での取り扱いは、そのアプリによります。
- 要約クリップは `activeTab`、`scripting`、`nativeMessaging` を使います。Mac内の補助プログラムとだけ直接通信します。選択したAIのデータの扱いは[要約クリップの説明](mac/README.md)を確認してください。

## うまくいかないとき

文字起こしが提供されていない動画からは取得できません。iPhoneのWebビューはYouTubeアプリのログイン状態を引き継ぎません。Brave・Chromeでは通常の動画ページを開いてください。読み込み中やYouTubeの画面変更により取得できない場合もあります。失敗した場合は、クリップボードに前の内容が残ります。

## 開発とテスト

- YouTubeの共通処理は [`extension/transcript.js`](extension/transcript.js) です。ブラウザ拡張は各フォルダ内のコードだけを読めるので、変更後は `cp extension/transcript.js summary/transcript.js` で要約側も更新します。Xの読み取り処理は [`extension/XPage.js`](extension/XPage.js) で共通です。
- 新しい版に更新したら拡張機能とページを再読み込みし、iPhoneではアプリを再ビルドします。
- Xcodeプロジェクトは同梱しています。再生成する場合のみ、XcodeGenを用意して `iPhone` ディレクトリで `xcodegen generate` を実行します。再生成するとXcodeで設定した署名情報は上書きされます。個人の署名情報はコミットしないでください。
- アイコンの原画は [`artwork/icon.svg`](artwork/icon.svg) です。Pythonの `resvg-py` を使い、`python3 artwork/generate-icons.py` で各サイズを生成できます。

テストにはNode.js、Playwright、ChromeまたはBraveを使います。下記のテストは架空のページを使います。一時プロファイルで動きますが、クリップボードの内容は置き換わります。

```sh
npm install --no-save --package-lock=false playwright
# Braveの場合だけ次の行を実行
export BROWSER_PATH="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
node tests/scenarios.cjs
node tests/x-page.cjs
node tests/article.cjs
node tests/summary.cjs
```

MacではSwiftの入力処理を個別にテストできます。

```sh
mkdir -p build
xcrun swiftc -parse-as-library iPhone/Shared/{XPostLink,XConversation,JimakuURL}.swift iPhone/Share/SharedInput.swift tests/share-input.swift -o build/share-input
build/share-input
```

iPhoneのシミュレータでは、文章を共有して「コピーして共有」でシステムの共有画面が開くこと、確認前にキャンセルした場合に元のコピーが残ることも確認します。

## ライセンス

[MITライセンス](LICENSE)
