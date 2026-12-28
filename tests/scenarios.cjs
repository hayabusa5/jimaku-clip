const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const ctx = await chromium.launchPersistentContext('', {
    ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }),
    headless: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo',
    viewport:{width:1480,height:960},
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--mute-audio','--enable-unsafe-extension-debugging']
  });
  try {
    const dev = await ctx.browser().newBrowserCDPSession();
    const { id } = await dev.send('Extensions.loadUnpacked',{path:path.resolve(__dirname,'../extension')});
    const isWorker = w => w.url().startsWith('chrome-extension://' + id + '/');
    const worker = ctx.serviceWorkers().find(isWorker) || await ctx.waitForEvent('serviceworker', isWorker);
    assert.ok(worker.url().includes(id));
    const page = ctx.pages()[0];
    await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:'https://www.youtube.com'});
    await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:'https://x.com'});
    let mockedBody = '<!doctype html><title>テスト</title><body></body>';
    await page.route('**/*',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:mockedBody}));
    await page.goto('https://www.youtube.com/');
    const btn = page.locator('#jimaku-clip button');
    const status = page.locator('body > [role=status]');
    const clipboard = () => page.evaluate(()=>navigator.clipboard.readText());
    const go = (id,html='') => page.evaluate(({id,html})=>{
      document.dispatchEvent(new Event('yt-navigate-start'));
      history.pushState(null,'',id ? '/watch?v='+id : '/');
      document.body.innerHTML = id ? '<ytd-watch-flexy video-id="'+id+'"><ytd-watch-metadata><div id="title-row"><div id="title"><h1>動画</h1></div></div></ytd-watch-metadata>'+html+'</ytd-watch-flexy>' : '';
      document.dispatchEvent(new Event('yt-navigate-finish'));
    },{id,html});
    const panel = '<ytd-engagement-panel-section-list-renderer visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED" target-id="engagement-panel-searchable-transcript">';
    const row = (t,text)=>'<ytd-transcript-segment-renderer><div class="segment-timestamp">'+t+'</div><div class="segment-text">'+text+'</div></ytd-transcript-segment-renderer>';
    const end = '</ytd-engagement-panel-section-list-renderer>';
    await page.evaluate(()=>navigator.clipboard.writeText('前の内容'));
    await go('one');
    await btn.click();
    await status.filter({hasText:'見つかりません'}).waitFor();
    assert.equal(await clipboard(),'前の内容');
    console.log('字幕なしで上書きなし');
    await go('two',panel+row('0:01','古い字幕')+end);
    await btn.click();
    await go('three',panel+row('0:01','新しい字幕')+end);
    await page.waitForTimeout(950);
    assert.equal(await clipboard(),'前の内容');
    assert.equal(await btn.count(),1);
    console.log('動画切替時に中止、ボタンは1個');
    await go('four',panel+'<input value="test">'+row('0:00','抽出結果')+end);
    await btn.click();
    await status.filter({hasText:'検索'}).waitFor();
    assert.equal(await clipboard(),'前の内容');
    console.log('検索中は抜粋をコピーしない');
    await go('five',panel+'<h2>チャプター</h2>'+row('0:00',' あいう えお ')+end);
    await btn.click();
    await page.waitForTimeout(320);
    await page.locator('[target-id]').evaluate((el,rows)=>el.insertAdjacentHTML('beforeend',rows),row('0:00','同じ時刻')+row('1:23:45','続き\nです。'));
    await status.filter({hasText:'3 行をコピーしました'}).waitFor();
    assert.equal(await clipboard(),'0:00 あいう えお\n0:00 同じ時刻\n1:23:45 続き です。');
    console.log('遅延追加・同秒・時分秒・旧画面・日本語の本文が一致');
    await go('');
    assert.equal(await btn.count(),0);
    console.log('動画ページ以外でボタンを非表示');

    const xArticle = (user, id, body, datetime = '2026-01-02T03:04:05Z') => `
      <article data-testid="tweet">
        <div data-testid="User-Name"><a href="/${user}">Fixture User @${user}</a></div>
        <a href="/${user}/status/${id}?utm_source=fixture"><time datetime="${datetime}">日時</time></a>
        <div data-testid="tweetText">${body}</div>
      </article>`;
    const triggerAction = async () => {
      const tabs = (await dev.send('Target.getTargets', { filter: [{ type: 'tab' }] })).targetInfos;
      const tab = tabs.find(item => item.url === page.url());
      assert.ok(tab, 'current tab target must exist');
      await dev.send('Extensions.triggerAction', { id, targetId: tab.targetId });
      await page.waitForTimeout(250);
      return worker.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        return {
          badge: tab ? await chrome.action.getBadgeText({ tabId: tab.id }) : '',
          title: tab ? await chrome.action.getTitle({ tabId: tab.id }) : ''
        };
      });
    };
    const xURL = 'https://x.com/fixture_author/status/1001?fixture=1';
    mockedBody = '<!doctype html><main data-testid="primaryColumn">' +
      '<article data-testid="tweet"><div data-testid="tweetText">親より上の文脈</div></article>' +
      xArticle('fixture_author', '1001', '元投稿の本文です。') +
      xArticle('fixture_reply', '1002', '返信はコピーしません。') +
      '<aside>' + xArticle('fixture_other', '9001', '別投稿はコピーしません。') + '</aside>' +
      '<input value="入力欄の文字">' +
      '</main>';
    await page.goto(xURL);
    await page.bringToFront();
    await page.evaluate(() => navigator.clipboard.writeText('前のXコピー'));
    const copiedState = await triggerAction();
    assert.equal(await clipboard(), 'Fixture User（@fixture_author）\n2026/01/02 12:04:05 UTC+09:00\n元投稿の本文です。\nhttps://x.com/fixture_author/status/1001');
    assert.equal(copiedState.badge, '✓');
    assert.match(copiedState.title, /Xの投稿を1件コピーしました/);
    console.log('X icon: one post copied with display name, JST timestamp, body, and canonical URL');

    mockedBody = '<!doctype html><main data-testid="primaryColumn">' +
      xArticle('fixture_author', '1001', '日時なしの投稿です。', '') + '</main>';
    await page.goto('https://x.com/fixture_author/status/1001');
    await page.bringToFront();
    const failedState = await triggerAction();
    assert.equal(await clipboard(), 'Fixture User（@fixture_author）\n2026/01/02 12:04:05 UTC+09:00\n元投稿の本文です。\nhttps://x.com/fixture_author/status/1001');
    assert.equal(failedState.badge, '!');
    assert.match(failedState.title, /日時/);
    console.log('X icon: missing date leaves the previous clipboard unchanged');
  } finally {await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
