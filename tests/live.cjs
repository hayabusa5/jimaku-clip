const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const video = process.argv[2];
  assert.match(video || '', /^[a-zA-Z0-9_-]{11}$/, '公開動画の11文字の動画IDを指定してください');
  const ctx = await chromium.launchPersistentContext('', {
    ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }),
    headless: true, locale: 'ja-JP',
    viewport:{width:Number(process.argv[3] || 1480),height:960},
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
    await page.route('**/*',route => /googlevideo\.com|doubleclick\.net|\.googleadservices\.com/.test(route.request().url()) || route.request().resourceType()==='media' ? route.abort() : route.continue());
    await page.goto('https://www.youtube.com/watch?v='+video+'&hl=ja',{waitUntil:'domcontentloaded',timeout:30000});
    const btn = page.locator('#jimaku-clip button');
    await btn.waitFor({ timeout:15000 });
    await page.waitForTimeout(1800);
    const notice = page.locator('body > [role="status"]');
    const panel = page.locator('ytd-engagement-panel-section-list-renderer[visibility*=EXPANDED]').filter({has:page.locator('transcript-segment-view-model, ytd-transcript-segment-renderer')});
    const reader = await ctx.newPage();
    await reader.route('https://test.invalid/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>確認用</title>'}));
    await reader.goto('https://test.invalid/');
    await ctx.grantPermissions(['clipboard-read'],{origin:'https://test.invalid'});
    async function copied() {
      await notice.filter({hasText:/行をコピーしました|見つかりません|ください|できません|中止しました/}).waitFor({timeout:20000});
      const status=await notice.innerText();
      console.log(status);
      assert.match(status,/行をコピーしました/);
      await reader.bringToFront();
      const text=await reader.evaluate(()=>navigator.clipboard.readText());
      await page.bringToFront();
      const lines=text.split('\n');
      assert.ok(lines.every(l=>/^\d+:(?:\d\d:)?\d\d \S/.test(l)));
      const stamps=lines.map(l=>l.split(' ')[0].split(':').reduce((v,s)=>v*60+Number(s),0));
      console.log({rows:lines.length,first:stamps.at(0),last:stamps.at(-1),maxGap:Math.max(...stamps.map((s,i)=>s-(stamps[i-1]||0)))});
      return text;
    }
    await page.bringToFront();
    await btn.click();
    const text = await copied();
    await panel.waitFor({state:'hidden',timeout:5000});
    await page.locator('ytd-video-description-transcript-section-renderer button').first().evaluate(b=>b.click());
    await panel.locator('transcript-segment-view-model, ytd-transcript-segment-renderer').first().waitFor();
    await page.waitForTimeout(3000);
    const expected=await panel.locator('transcript-segment-view-model, ytd-transcript-segment-renderer').evaluateAll(rows=>rows.map(row=>[
      row.querySelector('.ytwTranscriptSegmentViewModelTimestamp,.segment-timestamp').innerText.trim(),
      row.querySelector(':scope > span, .segment-text').innerText.trim().replace(/\s+/g,' ')
    ].join(' ')).join('\n'));
    assert.ok(text===expected,'パネル本文との不一致');
    await worker.evaluate(async()=>copyFromToolbar((await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0]));
    assert.ok(await copied()===expected,'ツールバーからのコピー結果に差異');
    await panel.waitFor({state:'visible',timeout:3000});
    console.log('ページボタンとツールバー処理で時刻・全文一致、パネル状態も維持');
  } finally {await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
