async function copyFromToolbar(tab) {
  const tabId = tab.id;
  try {
    await chrome.action.setBadgeText({ tabId, text: '' });
    await chrome.action.setTitle({ tabId, title: '' });
    await chrome.tabs.sendMessage(tabId, { type: 'copy-transcript' });
  } catch {
    // インストール前に開いていたタブや対象外のサイト。
    await chrome.action.setTitle({ tabId, title: 'YouTubeの動画を開いてページを再読み込みしてください' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#964312' });
    await chrome.action.setBadgeText({ tabId, text: '!' });
  }
}
chrome.action.onClicked.addListener(copyFromToolbar);
