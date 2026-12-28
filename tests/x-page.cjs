const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const scriptPath = path.resolve(__dirname, '../extension/XPage.js');

async function runFixture({ url, body, single = false }) {
  const page = await browser.newPage();
  await page.route('**/*', route => route.fulfill({
    status: 200,
    contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><html><body>' + body + '</body></html>'
  }));
  await page.goto(url);
  const source = fs.readFileSync(scriptPath, 'utf8');
  const result = await page.evaluate(async ({source, single}) => {
    // The extension file is deliberately evaluated in the page, with no network
    // or app APIs. This is the same entry point Safari invokes.
    (0, eval)(source);
    if (single) return ExtensionPreprocessingJS.readSingle();
    return await new Promise(resolve => {
      ExtensionPreprocessingJS.run({ completionFunction: resolve });
    });
  }, {source, single});
  await page.close();
  return result;
}

const article = ({ user, id, text, hidden = false, ad = false }) => `
  <article data-testid="tweet"${hidden ? ' hidden' : ''}${ad ? ' aria-label="プロモーション"' : ''}>
    <div data-testid="User-Name"><a href="/${user}"><span>編集部</span><img alt="🌱"></a><a href="/${user}">@${user}</a></div>
    <a role="link" href="/${user}/status/${id}?fixture=1"><time datetime="2026-01-01T00:00:00.000Z">now</time></a>
    <div data-testid="tweetText">${text}</div>
  </article>`;

let browser;
(async () => {
  browser = await chromium.launch({
    ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }),
    headless: true
  });
  try {
    const fixture = [
      '<article data-testid="tweet"><div data-testid="tweetText">親より上の文脈</div></article>',
      '<main data-testid="primaryColumn">',
      article({ user: 'fixture_old', id: '991', text: '元投稿よりも前の文脈' }),
      article({ user: 'fixture_author', id: '1001', text: '元投稿の本文です。' }),
      article({ user: 'fixture_reply', id: '1002', text: '返信1の本文です。\n絵文字 <img alt="✅"> も残します。' }),
      // This same reply appears twice in a virtualized fixture and must be one item.
      article({ user: 'fixture_reply', id: '1002', text: '返信1の本文です。' }),
      article({ user: 'fixture_hidden', id: '1003', text: '隠し要素は除外します。', hidden: true }),
      article({ user: 'fixture_ad', id: '1004', text: '広告は除外します。', ad: true }),
      '<input value="返信に見える入力欄">',
      '<div aria-hidden="true">' + article({user:'fixture_hidden', id:'1005',text:'画面にない投稿'}) + '</div>',
      '<article data-testid="tweet"><div role="link">' + article({ user:'fixture_quote', id:'1006', text:'引用先' }) + '</div></article>',
      '<h2>さらに見つける</h2>',
      article({ user:'fixture_more', id:'1007', text:'おすすめ' }),
      '</main><aside>',
      article({ user: 'fixture_other_column', id: '9001', text: '別カラムは除外します。' }),
      '</aside>'
    ].join('');
    const result = await runFixture({ url: 'https://x.com/fixture_author/status/1001', body: fixture });
    assert.equal(result.kind, 'x');
    assert.equal(result.url, 'https://x.com/fixture_author/status/1001');
    assert.deepEqual(result.posts.map(post => [post.author, post.url, post.text]), [
      ['@fixture_author', 'https://x.com/fixture_author/status/1001', '元投稿の本文です。'],
      ['@fixture_reply', 'https://x.com/fixture_reply/status/1002', '返信1の本文です。\n絵文字 ✅ も残します。']
    ]);
    assert.equal(new Set(result.posts.map(post => post.url)).size, result.posts.length);
    console.log('X fixture: original post and loaded replies are ordered, deduplicated, and filtered');

    const one = await runFixture({
      url: 'https://x.com/fixture_author/status/1001/photo/1?ref=share', body: fixture, single: true
    });
    assert.deepEqual(one.posts, [{
      displayName: '編集部🌱', author: '@fixture_author', createdAt: '2026-01-01T00:00:00.000Z',
      text: '元投稿の本文です。', url: 'https://x.com/fixture_author/status/1001'
    }]);
    assert.equal(result.posts[1].displayName, '編集部🌱');
    assert.equal(result.posts[1].createdAt, one.posts[0].createdAt);
    console.log('1件モードは表示名・投稿日時を取得し、返信を含めない');

    const webShare = await runFixture({
      url: 'https://x.com/i/web/status/1001?ref=share',
      body: fixture
    });
    assert.equal(webShare.kind, 'x');
    assert.equal(webShare.posts[0].url, 'https://x.com/fixture_author/status/1001');
    assert.equal(webShare.url, 'https://x.com/fixture_author/status/1001');
    assert.ok(!webShare.url.includes('?'));
    console.log('X fixture: i/web links resolve to the rendered author URL without parameters');

    const youtube = await runFixture({
      url: 'https://youtu.be/fixtureVideo01',
      body: '<p>not an X page</p>'
    });
    assert.deepEqual(youtube, { kind: 'youtube', url: 'https://youtu.be/fixtureVideo01' });
    const other = await runFixture({ url: 'https://example.invalid/article', body: '<p>other</p>' });
    assert.deepEqual(other, { kind: 'other' });
    const spoofed = await runFixture({ url: 'https://x.com.evil.invalid/fixture_author/status/1001', body: fixture });
    assert.deepEqual(spoofed, { kind: 'other' });
    console.log('X fixture: YouTube and unrelated pages are not treated as X posts');

    const missing = await runFixture({
      url: 'https://x.com/fixture_author/status/1001',
      body: '<main data-testid="primaryColumn"><p>ログインを促す画面</p></main>'
    });
    assert.equal(missing.kind, 'x');
    assert.match(missing.error, /投稿|見つ|読み/);
    console.log('X fixture: an unloaded thread returns an explicit error');

    const unrelated = await runFixture({
      url: 'https://x.com/elsewhere/status/1001', body: fixture
    });
    assert.ok(unrelated.error);
    const tooLong = await runFixture({
      url: 'https://mobile.twitter.com/fixture_author/status/1001',
      body: '<main>' + article({user:'fixture_author',id:'1001',text:'投稿'}) +
        article({user:'fixture_reply', id:'1002',text:'あ'.repeat(200000)}) + '</main>'
    });
    assert.equal(tooLong.posts.length, 1);
    assert.equal(tooLong.truncated, true);
    const many = [article({ user: 'fixture_author', id: '1001', text: '元投稿' })];
    for (let i = 0; i < 205; i++) {
      many.push(article({ user: 'fixture_reply', id: String(2000 + i), text: `返信 ${i}` }));
    }
    const capped = await runFixture({
      url: 'https://x.com/fixture_author/status/1001',
      body: `<main data-testid="primaryColumn">${many.join('')}</main>`
    });
    assert.equal(capped.kind, 'x');
    assert.equal(capped.posts.length, 200);
    assert.equal(capped.truncated, true);
    console.log('X fixture: loaded replies are capped at 200 items');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
