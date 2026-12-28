#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
host=app.jimaku_clip.summary
origin=chrome-extension://gmdnfdlinajjloogicpdidhajhdopbfe/
support="$HOME/Library/Application Support"
choice=${1:-}
if [[ -z "$choice" ]]; then
  printf '要約クリップを使うブラウザを選んでください。\n1  Brave\n2  Google Chrome\n3  両方\n番号を入力してReturnを押します。 '
  read -r choice
fi
case "$choice" in
  1|brave)  browsers=("BraveSoftware/Brave-Browser") ;;
  2|chrome) browsers=("Google/Chrome") ;;
  3|both)   browsers=("BraveSoftware/Brave-Browser" "Google/Chrome") ;;
  *) echo "準備を中止しました。"; exit 1 ;;
esac
if [[ "$(uname -m)" != arm64 || "$(sw_vers -productVersion | cut -d. -f1)" -lt 26 ]]; then
  echo "Appleシリコン搭載MacとmacOS 26以降が必要です。"
  exit 1
fi
if ! xcrun --find swiftc >/dev/null 2>&1 || [[ "$(xcrun --sdk macosx --show-sdk-version | cut -d. -f1)" -lt 26 ]]; then
  echo "macOS 26以降のSDKを含むXcodeまたはコマンドラインツールが必要です。"
  exit 1
fi

work="$(mktemp -d)"
trap 'rm -f "$work/summary" "$work/manifest.plist" "$work/manifest.json"; rmdir "$work"' EXIT
echo "このMacで要約プログラムを作っています…"
xcrun swiftc -parse-as-library -O -target arm64-apple-macosx26.0 SummaryHost.swift Subscription.swift -o "$work/summary"

for browser in "${browsers[@]}"; do
  folder="$support/$browser/NativeMessagingHosts"
  mkdir -p "$folder"
  info="$work/manifest.plist"
  plutil -create xml1 "$info"
  plutil -insert name -string "$host" "$info"
  plutil -insert description -string "要約クリップ" "$info"
  plutil -insert type -string stdio "$info"
  plutil -insert path -string "$folder/$host" "$info"
  plutil -insert allowed_origins -json '["'"$origin"'"]' "$info"
  install -m 700 "$work/summary" "$folder/$host"
  plutil -convert json -o "$work/manifest.json" "$info"
  install -m 600 "$work/manifest.json" "$folder/$host.json"
  echo "$browser の準備ができました。"
done
echo "ブラウザの拡張機能の管理画面から summary フォルダを読み込んでください。"
