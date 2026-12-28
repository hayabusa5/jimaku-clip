function postID(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !/^(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com$/i.test(url.hostname)) return null;
  return url.pathname.match(/^\/(?:\w{1,15}|i\/web)\/status\/([0-9]{1,20})(?:\/(?:photo|video)\/[1-4])?\/?$/)?.[1];
}

// この関数はアイコンを押したタブ内の隔離環境で実行する。
async function copyPost(id) {
  const page = ExtensionPreprocessingJS.readSingle();
  const post = page.posts?.[0];
  if (!post || !post.url.endsWith('/status/' + id)) {
    return page.error || '表示中の投稿が変わりました。もう一度押してください。';
  }
  const time = new Date(post.createdAt);
  if (!Number.isFinite(time.getTime())) return '投稿日時が見つかりません。投稿の日時を表示してください。';
  const two = value => String(value).padStart(2, '0');
  const offset = -time.getTimezoneOffset();
  const zone = 'UTC' + (offset >= 0 ? '+' : '-') + two(Math.floor(Math.abs(offset) / 60)) + ':' + two(Math.abs(offset) % 60);
  const stamp = [time.getFullYear(), two(time.getMonth() + 1), two(time.getDate())].join('/') +
    ' ' + [time.getHours(), time.getMinutes(), time.getSeconds()].map(two).join(':') + ' ' + zone;
  const author = post.displayName ? post.displayName + '（' + post.author + '）' : post.author;
  if (!document.hasFocus()) return '投稿のタブを選択してもう一度押してください。';
  try {
    await navigator.clipboard.writeText([author, stamp, post.text, post.url].join('\n'));
    return '';
  } catch {
    return 'コピーできませんでした。ブラウザの権限を確認してください。';
  }
}

async function copyFromToolbar(tab) {
  const tabId = tab.id;
  let message = 'YouTubeの動画かXの投稿を開いてください。';
  try {
    await chrome.action.setBadgeText({ tabId, text: '' });
    await chrome.action.setTitle({ tabId, title: '' });
    const id = postID(tab.url || 'about:blank');
    if (!id) {
      await chrome.tabs.sendMessage(tabId, { type: 'copy-transcript' });
      return;
    }
    const target = { tabId };
    const [script] = await chrome.scripting.executeScript({ target, files: ['XPage.js'] });
    const [outcome] = await chrome.scripting.executeScript({
      target: { tabId, documentIds: [script.documentId] }, func: copyPost, args: [id]
    });
    message = outcome?.result ?? '投稿をコピーできませんでした。';
  } catch {
    message = 'YouTubeの動画かXの投稿を開き、必要ならページを再読み込みしてください。';
  }
  await chrome.action.setTitle({ tabId, title: message || 'Xの投稿を1件コピーしました' });
  await chrome.action.setBadgeBackgroundColor({ tabId, color: message ? '#964312' : '#206455' });
  await chrome.action.setBadgeText({ tabId, text: message ? '!' : '✓' });
}
chrome.action.onClicked.addListener(copyFromToolbar);
