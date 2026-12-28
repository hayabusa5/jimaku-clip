const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');
const manifest = JSON.parse(read('summary/manifest.json'));
const id = crypto.createHash('sha256').update(Buffer.from(manifest.key, 'base64'))
  .digest('hex').slice(0, 32).replace(/./g, c => String.fromCharCode(97 + parseInt(c, 16)));

assert.ok(read('mac/Install.command').includes('chrome-extension://' + id + '/'));
assert.ok(read('mac/SummaryHost.swift').includes('chrome-extension://' + id + '/'));
assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'nativeMessaging']);
assert.equal(manifest.host_permissions, undefined);
assert.equal(read('summary/transcript.js'), read('extension/transcript.js'));

(async () => {
  const browser = await chromium.launch(process.env.BROWSER_PATH
    ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' });
  try {
    const page = await browser.newPage();
    const unexpected = [];
    const origin = 'https://example.invalid/';
    await page.route('**/*', route => {
      const name = route.request().url().slice(origin.length);
      const types = { 'popup.html': 'text/html', 'popup.js': 'text/javascript', 'popup.css': 'text/css' };
      if (route.request().url().startsWith(origin) && Object.hasOwn(types, name)) {
        return route.fulfill({ contentType: types[name] + '; charset=utf-8', body: read('summary/' + name) });
      }
      if (name !== 'icons/icon48.png' && name !== 'favicon.ico') unexpected.push(route.request().url());
      return route.abort();
    });
    // 実際のCLIやアカウントには接続せず、ブラウザとの境界をテストする。
    await page.addInitScript(() => {
      window.requests = [];
      const tab = { id: 1, active: true, url: 'https://www.youtube.com/watch?v=fixtureTEST' };
      window.chrome.tabs = { query: async () => [tab], get: async () => tab };
      window.chrome.scripting = {
        executeScript: async ({ files }) => {
          if (files.join(',') !== 'transcript.js,youtube.js') throw Error();
          return [{ result: { ok: true, source: 'youtube', id: 'fixtureTEST', text: '0:03 発芽\n1:15 本葉' } }];
        }
      };
      window.chrome.runtime = {
        connectNative() {
          let receive;
          return {
            onMessage: { addListener: fn => { receive = fn; } },
            onDisconnect: { addListener() {} },
            disconnect() {},
            postMessage(input) {
              window.requests.push(input);
              queueMicrotask(() => receive(input.engine === 'claude'
                ? { error: 'ログインしてください。' }
                : { gist: '[0:03] 発芽 [9:59]', relevance: '<b>活用</b>', action: '記録を取る' }));
            }
          };
        }
      };
    });
    await page.goto(origin + 'popup.html');
    const result = page.locator('#result');
    await result.waitFor();
    assert.equal(await page.locator('#gist').innerText(), '[0:03] 発芽');
    assert.equal(await page.locator('#relevance').innerText(), '<b>活用</b>');
    assert.match(await page.locator('#source').innerText(), /0:03 〜 1:15/);
    assert.deepEqual(await page.evaluate(() => window.requests), [
      { text: '0:03 発芽\n1:15 本葉', focus: '', engine: 'local' }
    ]);
    await page.click('#settings');
    await page.selectOption('#engine', 'codex');
    await page.fill('#focus', '観察記録');
    assert.match(await page.locator('#disclosure').innerText(), /送ります/);
    assert.equal(await page.evaluate(() => window.requests.length), 1);
    await page.click('#save');
    await result.waitFor();
    assert.deepEqual(await page.evaluate(() => window.requests.at(-1)), {
      text: '0:03 発芽\n1:15 本葉', focus: '観察記録', engine: 'codex'
    });
    assert.deepEqual(await page.evaluate(() => Object.values(localStorage).map(x => JSON.parse(x))), [
      { engine: 'codex', focus: '観察記録' }
    ]);
    await page.click('#settings');
    await page.selectOption('#engine', 'claude');
    await page.click('#save');
    await page.locator('#failure').waitFor();
    assert.deepEqual(await page.evaluate(() => window.requests.map(r => r.engine)), ['local', 'codex', 'claude']);
    await page.click('#settings');
    await page.click('#clear');
    await result.waitFor();
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    assert.equal(await page.evaluate(() => window.requests.at(-1).engine), 'local');
    assert.deepEqual(unexpected, []);
    console.log('字幕、AIの明示選択、失敗時の停止、設定の初期化、余分な通信がないことを確認');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
