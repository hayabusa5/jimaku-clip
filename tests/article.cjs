const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const source = fs.readFileSync(path.resolve(__dirname, '../summary/extract.js'), 'utf8');
const executablePath = process.env.BROWSER_PATH;
const launchOptions = { headless: true, locale: 'ja-JP' };
if (executablePath) launchOptions.executablePath = executablePath;
else launchOptions.channel = 'chrome';

async function run(url, body, select) {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => route.fulfill({
      status: 200, contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><html><body>' + body + '</body></html>'
    }));
    await page.goto(url);
    if (select) await page.evaluate(() => {
      const node = document.querySelector('[data-select]');
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    });
    return await page.evaluate(code => (0, eval)(code), source);
  } finally { await browser.close(); }
}

(async () => {
  const article = '<nav>メニュー</nav><article><h1>記事の見出し</h1><p>本文の一段目です。</p><aside>広告は除外</aside><p>本文の二段目です。</p><form>入力欄は除外</form></article>';
  const normal = await run('https://example.invalid/news', article);
  assert.equal(normal.ok, true);
  assert.equal(normal.source, 'article');
  assert.match(normal.text, /記事の見出し/);
  assert.match(normal.text, /本文の一段目です。/);
  assert.match(normal.text, /本文の二段目です。/);
  assert.doesNotMatch(normal.text, /広告|入力欄|メニュー/);
  console.log('記事本文は表示された本文だけを抽出');

  const hidden = await run('https://example.invalid/hidden', '<article><p>表示</p><p style="display:none">非表示</p><p style="opacity:0">透明</p><p style="content-visibility:hidden">折りたたみ</p></article>');
  assert.equal(hidden.ok, true);
  assert.equal(hidden.text, '表示');
  console.log('CSSで隠れた本文を除外');

  const selected = await run('https://x.com/example/status/1', '<p data-select>選択した投稿本文と https://example.invalid を扱う</p><p>未選択本文</p>', true);
  assert.deepEqual(selected, { ok: true, source: 'selection', text: '選択した投稿本文と https://example.invalid を扱う' });
  console.log('Xでは手動選択だけを抽出');

  const badSelection = await run('https://example.invalid/news', '<article><p data-select contenteditable="true">編集欄</p><p>本文</p></article>', true);
  assert.equal(badSelection.ok, false);
  assert.match(badSelection.error, /選択/);
  console.log('編集欄の選択は記事全体へフォールバックしない');

  const blocked = await run('https://www.youtube.com/watch?v=fixture', '<article><p>字幕ではないページ本文</p></article>');
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /選択/);
  console.log('YouTubeの自動記事取得を拒否');

  const tooLong = await run('https://example.invalid/long', '<article>' + 'あ'.repeat(100001) + '</article>');
  assert.equal(tooLong.ok, false);
  assert.match(tooLong.error, /長すぎ/);
  console.log('上限超過は切り捨てず選択を案内');

  const feed = await run('https://example.invalid/feed', '<main><article>記事1</article><article>記事2</article></main>');
  assert.equal(feed.ok, false);
  assert.match(feed.error, /本文/);
  console.log('複数記事のフィードは手動選択を案内');
})().catch(error => { console.error(error); process.exitCode = 1; });
