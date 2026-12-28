// ブラウザのコピー操作とSafariの共有で使う。ページの移動や追加取得は行わない。
var ExtensionPreprocessingJS = (() => {
  'use strict';
  const article = 'article[data-testid="tweet"]';
  const xHost = /^(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com$/i;
  const youtubeHost = /^(?:(?:www|m|music)\.)?youtube\.com$|^youtu\.be$/i;
  const hidden = '[hidden], [aria-hidden="true"], [inert]';
  const skip = 'aside, nav, [role="dialog"], [hidden], [aria-hidden="true"], [inert], [data-testid="sidebarColumn"], [data-testid="placementTracking"]';

  function statusURL(value) {
    let link;
    try { link = new URL(value); } catch { return null; }
    if (link.protocol !== 'https:' || !xHost.test(link.hostname) || link.port || link.username || link.password) return null;
    const found = link.pathname.match(/^\/([A-Za-z0-9_]{1,15}|i\/web)\/status\/([0-9]{1,20})(?:\/(?:photo|video)\/[1-4])?\/?$/);
    if (!found) return null;
    return { user: found[1], id: found[2] };
  }

  function visible(node) {
    if (!node || node.closest(hidden) || !node.getClientRects().length) return false;
    const style = getComputedStyle(node);
    return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
  }

  // 引用ポスト内の時刻や本文を、外側の投稿のものと取り違えない。
  function belongsTo(node, post) {
    return node.closest(article) === post &&
      !node.parentElement?.closest('[role="link"]:not(a), [data-testid="quoteTweet"]') &&
      !node.closest('aside, nav, [contenteditable="true"], form') && visible(node);
  }

  function readText(body) {
    let result = '';
    function append(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        result += node.nodeValue;
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE ||
          node.matches('script, style, textarea, input, button, select, [contenteditable="true"], ' + hidden)) return;
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return;
      if (node.tagName === 'IMG') { result += node.alt || ''; return; }
      if (node.tagName === 'BR') { result += '\n'; return; }
      const block = node !== body && /^(block|list-item)$/.test(style.display);
      if (block && result && !result.endsWith('\n')) result += '\n';
      node.childNodes.forEach(append);
      if (block && !result.endsWith('\n')) result += '\n';
    }
    append(body);
    return result.replace(/[\u200b\ufeff]/g, '').replace(/\r\n?/g, '\n').trim();
  }

  function identify(post) {
    if (post.parentElement?.closest(article) || post.closest(skip) || !visible(post)) return null;
    if (post.matches('[aria-label="プロモーション"], [aria-label="広告"], [aria-label="Ad"], [aria-label="Promoted"]') ||
        post.querySelector('[data-testid="promotedIndicator"], [data-testid="placementTracking"]')) return null;
    // 投稿時刻のリンクを使う。文章に含まれる他の投稿へのリンクは使わない。
    for (const time of post.querySelectorAll('a[href] time')) {
      if (!belongsTo(time, post) || time.closest('[data-testid="tweetText"]')) continue;
      const status = statusURL(time.closest('a').href);
      if (!status || status.user === 'i/web' || status.user === 'i') continue;
      const raw = time.getAttribute('datetime') || '';
      const date = new Date(raw);
      const createdAt = /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(raw) && Number.isFinite(date.getTime())
        ? date.toISOString() : '';
      return { ...status, createdAt };
    }
    return null;
  }

  function postFields(post, status) {
    const body = [...post.querySelectorAll('[data-testid="tweetText"]')]
      .find(item => belongsTo(item, post));
    const text = body ? readText(body) : '';
    let displayName = '';
    const userName = [...post.querySelectorAll('[data-testid="User-Name"]')]
      .find(node => belongsTo(node, post));
    if (userName) {
      for (const link of userName.querySelectorAll('a[href]')) {
        if (!visible(link) || link.pathname.toLowerCase() !== '/' + status.user.toLowerCase()) continue;
        const name = readText(link).split('\n').map(line => line.trim())
          .find(line => line && !/^@[A-Za-z0-9_]{1,15}$/.test(line));
        if (name) {
          const suffix = ' @' + status.user;
          const label = name.toLowerCase().endsWith(suffix.toLowerCase()) ? name.slice(0, -suffix.length) : name;
          displayName = Array.from(label.trim()).slice(0, 100).join('');
          break;
        }
      }
    }
    return { author: '@' + status.user, displayName, createdAt: status.createdAt,
      url: 'https://x.com/' + status.user + '/status/' + status.id, text };
  }

  function collect(root, single = false) {
    const primary = document.querySelector('main [data-testid="primaryColumn"], main[data-testid="primaryColumn"]') ||
      document.querySelector('[data-testid="primaryColumn"], main');
    if (!primary) return { kind: 'x', error: 'Xで投稿を開き、本文が表示されてからお試しください。' };

    const posts = [];
    const seen = new Set();
    let total = 0;
    let truncated = false;
    let timeline;
    for (const node of primary.querySelectorAll(article + ', [role="heading"], h2, h3, [data-testid="trend"]')) {
      if (!node.matches(article)) {
        // 会話のあとの「さらに見つける」「関連ポスト」などは含めない。
        if (posts.length && !node.closest(article + ', ' + skip) && visible(node) &&
            !/^(返信|返信を表示|replies|responses)$/i.test(node.textContent.trim())) break;
        continue;
      }
      if (timeline && !timeline.contains(node)) break;
      const status = identify(node);
      if (!status || seen.has(status.id)) continue;
      if (!posts.length) {
        if (status.id !== root.id) continue;
        if (root.user !== 'i/web' && root.user !== 'i' && status.user.toLowerCase() !== root.user.toLowerCase()) continue;
        timeline = node.closest('[aria-label^="タイムライン"], [aria-label^="Timeline:"], [role="region"]');
      }
      const post = postFields(node, status);
      const text = post.text;
      if (!text) {
        if (!posts.length) return { kind: 'x', error: '元投稿の本文が見つかりません。本文を表示してからもう一度共有してください。' };
        continue;
      }
      if (posts.length >= 200 || total + text.length > 200000) { truncated = true; break; }
      seen.add(status.id);
      total += text.length;
      posts.push(post);
      if (single) break;
    }
    if (!posts.length) return { kind: 'x', error: '元投稿が見つかりません。元投稿まで戻り、返信が表示されたらもう一度共有してください。' };
    const output = { kind: 'x', url: posts[0].url, posts };
    if (truncated) output.truncated = true;
    return output;
  }

  return {
    readSingle() {
      try {
        const root = statusURL(window.location.href);
        return root ? collect(root, true) : { kind: 'x', error: 'Xの投稿ページを開いてください。' };
      } catch {
        return { kind: 'x', error: 'Xの投稿を読み取れませんでした。' };
      }
    },
    run(args) {
      let output = { kind: 'other' };
      try {
        const url = new URL(window.location.href);
        const root = statusURL(url.href);
        if (root) output = collect(root);
        else if (url.protocol === 'https:' && youtubeHost.test(url.hostname)) {
          output = { kind: 'youtube', url: url.href };
        }
      } catch {
        output = { kind: 'other' };
      }
      args.completionFunction(output);
    }
  };
})();
