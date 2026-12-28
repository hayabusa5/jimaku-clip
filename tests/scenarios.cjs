const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chrome', headless: true, locale: 'ja-JP',
    viewport:{width:1480,height:960},
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--mute-audio','--enable-unsafe-extension-debugging']
  });
  try {
    const dev = await ctx.browser().newBrowserCDPSession();
    const { id } = await dev.send('Extensions.loadUnpacked',{path:path.resolve(__dirname,'../extension')});
    const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
    assert.ok(worker.url().includes(id));
    const page = ctx.pages()[0];
    await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:'https://www.youtube.com'});
    await page.route('**/*',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><title>テスト</title><body></body>'}));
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
  } finally {await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
