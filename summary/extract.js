(() => {
  const MAX_UTF16 = 100000;
  const blockedHosts = [
    'youtube.com', 'youtube-nocookie.com', 'youtu.be', 'x.com', 'twitter.com', 't.co'
  ];
  const hidden = [
    'script', 'style', 'noscript', 'template', 'nav', 'aside', 'footer',
    'header', 'form', 'input', 'textarea', 'select', 'button',
    '[aria-hidden="true"]', '[hidden]', '[role="navigation"]',
    '[role="complementary"]', '[contenteditable]:not([contenteditable="false"])', '[role="textbox"]',
    '[data-ad], [class*="advert" i], [id*="advert" i], [class*="sidebar" i]',
    '[class*="comment" i], [id*="comment" i]'
  ].join(',');

  const result = (ok, source, text, error) => ok
    ? { ok: true, source, text }
    : { ok: false, error };
  const isBlockedHost = host => {
    const name = (host || '').toLowerCase().replace(/\.$/, '');
    return blockedHosts.some(base => name === base || name.endsWith(`.${base}`));
  };
  const clean = value => value.replace(/[\t\f\r ]+/g, ' ')
    .replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const checkSize = (text, source) => text.length > MAX_UTF16
    ? result(false, null, null, '本文が長すぎます。範囲を選択してから実行してください。')
    : result(true, source, text);
  const hiddenElement = element => {
    if (!element || element.nodeType !== Node.ELEMENT_NODE) return true;
    if (element.matches(hidden)) return true;
    const style = getComputedStyle(element);
    return style.display === 'none' || style.visibility === 'hidden' ||
      style.visibility === 'collapse' || style.opacity === '0' ||
      style.contentVisibility === 'hidden';
  };
  const visible = element => {
    if (!element || !element.getClientRects().length) return false;
    for (let current = element; current && current !== document.documentElement; current = current.parentElement) {
      if (hiddenElement(current)) return false;
    }
    return true;
  };
  const selectionText = () => {
    const active = document.activeElement;
    if (active?.matches('input, textarea, select, iframe, [role="textbox"]') || active?.isContentEditable) {
      return { state: 'invalid' };
    }
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return { state: 'none', text: '' };
    const range = selection.getRangeAt(0);
    const endpoint = node => node && (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement);
    const start = endpoint(selection.anchorNode);
    const end = endpoint(selection.focusNode);
    const root = endpoint(range.commonAncestorContainer);
    const invalid = [start, end, root].some(node => {
      for (let current = node; current; current = current.parentElement) {
        if (hiddenElement(current)) return true;
      }
      return false;
    }) || !root || [...root.querySelectorAll('input, textarea, select, form, [contenteditable], [role="textbox"]')]
      .some(element => range.intersectsNode(element));
    if (invalid) return { state: 'invalid', text: '' };
    const text = clean(selection.toString());
    return text ? { state: 'valid', text } : { state: 'invalid', text: '' };
  };
  const blockDisplay = new Set(['block', 'list-item', 'table', 'table-caption', 'flex', 'grid']);
  const textFromVisibleTree = root => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const parts = [];
    let lastBlock = null;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || !visible(parent)) continue;
      const text = node.nodeValue.replace(/[\t\f\r ]+/g, ' ').trim();
      if (!text) continue;
      let block = parent;
      while (block && block !== root && !blockDisplay.has(getComputedStyle(block).display)) block = block.parentElement;
      if (block !== lastBlock && parts.length) parts.push('\n');
      parts.push(text);
      lastBlock = block;
    }
    return clean(parts.join(' '));
  };
  const articleText = () => {
    const articles = [...document.querySelectorAll('article')].filter(visible);
    if (articles.length > 1) return null;
    const candidates = articles.length === 1 ? articles :
      [...document.querySelectorAll('main, [role="main"]')].filter(visible);
    if (candidates.length !== 1) return null;
    return textFromVisibleTree(candidates[0]);
  };

  if (!/^https?:$/.test(location.protocol)) {
    return result(false, null, null, 'HTTPまたはHTTPSのページで実行してください。');
  }
  const selected = selectionText();
  if (selected.state === 'valid') return checkSize(selected.text, 'selection');
  if (selected.state === 'invalid') {
    return result(false, null, null, '選択範囲が本文ではありません。本文の文章だけを選択して実行してください。');
  }
  if (isBlockedHost(location.hostname)) {
    return result(false, null, null, 'このサイトは自動取得に対応していません。必要な文章を選択して実行してください。');
  }
  const text = articleText();
  if (!text) return result(false, null, null, '記事本文を特定できません。本文の範囲を選択して実行してください。');
  return checkSize(text, 'article');
})()
