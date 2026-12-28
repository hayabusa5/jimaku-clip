'use strict';

const el = id => document.getElementById(id);
const key = 'preferences';
const names = { local: 'このMac内で処理', codex: 'Codex · ChatGPT', claude: 'Claude Code · Claude' };
let original = '';
const host = 'app.jimaku_clip.summary';
const fields = ['gist', 'relevance', 'action'];
let request = 0;
let port;
let timer;

function stop() {
  ++request;
  clearTimeout(timer);
  port?.disconnect();
  port = undefined;
}

function show(id) {
  for (const view of ['status', 'result', 'failure']) el(view).hidden = view !== id;
}

function fail(message) {
  stop();
  el('problem').textContent = message;
  show('failure');
}

function runModel(input, { engine, focus }, current) {
  const connection = chrome.runtime.connectNative(host);
  port = connection;
  connection.onDisconnect.addListener(() => {
    const diagnostic = chrome.runtime.lastError?.message || '';
    if (request !== current) return;
    if (/not found|forbidden|not registered|access.*denied/i.test(diagnostic)) {
      fail('初回はダウンロードしたフォルダで mac/Install.command を開き、使うブラウザを選んでください。その後、記事に戻ってもう一度お試しください。');
    } else {
      fail('Macの要約プログラムと接続できません。mac/Install.command で準備し直してください。');
    }
  });
  connection.onMessage.addListener(message => {
    if (request !== current) return;
    if (typeof message?.stage === 'string') {
      el('status').textContent = message.stage;
      return;
    }
    if (typeof message?.error === 'string') return fail(message.error);
    if (!fields.every(name => typeof message?.[name] === 'string' && message[name].trim())) {
      return fail('要約を読み取れませんでした。短い範囲を選択してお試しください。');
    }
    stop();
    const times = new Set(original.split('\n').map(row => row.split(' ', 1)[0]));
    for (const name of fields) {
      const text = message[name];
      el(name).textContent = original
        ? text.replace(/\[(\d+:(?:\d\d:)?\d\d)\]/g, (stamp, value) => times.has(value) ? stamp : '').trim()
        : text;
    }
    show('result');
  });
  connection.postMessage({ text: input.text, focus, engine });
  timer = setTimeout(() => {
    if (request === current) fail('時間がかかっています。範囲を短く選び直してお試しください。');
  }, 180000);
}

function preferences() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (value && Object.hasOwn(names, value.engine) && typeof value.focus === 'string' && value.focus.length <= 320) return value;
  } catch {}
  return { engine: 'local', focus: '' };
}

function toggleEditor(open) {
  el('editor').hidden = !open;
  el('view').hidden = open;
  el('settings').setAttribute('aria-expanded', String(open));
  el('settings').textContent = open ? '戻る' : 'AIと関心';
}

async function start() {
  stop();
  const current = request;
  const settings = preferences();
  const { engine, focus } = settings;
  toggleEditor(false);
  el('destination').textContent = names[engine];
  original = '';
  el('original').hidden = true;
  el('original').textContent = '時刻付き字幕をコピー';
  el('source').hidden = true;
  el('copy').textContent = '要約をコピー';
  el('status').textContent = '本文を確認しています';
  show('status');
  let input;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (request !== current) return;
    if (!tab?.id || !/^https?:\/\//i.test(tab.url || '')) {
      return fail('ブラウザで記事のページを開いてから、要約クリップを押してください。');
    }
    const url = new URL(tab.url);
    const youtube = url.origin === 'https://www.youtube.com' && url.pathname === '/watch' && url.searchParams.get('v');
    if (youtube) el('status').textContent = '時刻付きの文字起こしを確認しています';
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: youtube ? ['transcript.js', 'youtube.js'] : ['extract.js']
    });
    input = frame?.result;
    const latest = await chrome.tabs.get(tab.id);
    if (request !== current) return;
    if (!latest.active || latest.url !== tab.url || (youtube && input?.ok && input.id !== youtube)) {
      return fail('ページが変わったため、送信と要約を中止しました。');
    }
  } catch {
    if (request === current) fail('このページでは本文を読めません。通常のウェブ記事でお試しください。');
    return;
  }
  if (request !== current) return;
  if (!input?.ok) return fail(input?.error || '要約する文章を選択してください。');
  const limit = engine === 'local' ? 24000 : 100000;
  if (input.text.length > limit) {
    return fail('このAIで扱える長さを超えています。範囲を短く選ぶか、設定で要約先を変更してください。');
  }
  const labels = { selection: '選択した文章', article: '記事本文', youtube: '時刻付き字幕' };
  if (input.source === 'youtube') {
    original = input.text;
    el('original').hidden = false;
  }
  let source = labels[input.source];
  if (original) {
    const rows = original.split('\n');
    const time = row => row.split(' ', 1)[0];
    source += ' · ' + rows.length.toLocaleString('ja-JP') + '行 · ' + time(rows[0]) + ' 〜 ' + time(rows.at(-1));
  } else {
    source += ' · ' + Array.from(input.text).length.toLocaleString('ja-JP') + '文字';
  }
  el('source').textContent = source + (focus ? ' · 関心を反映' : '');
  el('source').hidden = false;
  el('status').textContent = engine === 'local' ? 'MacのAIを準備しています' : 'ログイン方法を確認しています';
  try {
    runModel(input, settings, current);
  } catch {
    fail('Macの要約プログラムを起動できません。mac/Install.command で準備してください。');
  }
}

function explain() {
  const engine = el('engine').value;
  el('disclosure').textContent = engine === 'local'
    ? '記事・字幕と関心メモは、このMac内のAIだけで処理します。'
    : '保存後は、今後もアイコンを押すたびに本文・字幕と関心メモを ' + names[engine] +
      ' に送ります。契約の利用枠を使います。追加クレジットの設定も確認してください。';
  el('save').textContent = engine === 'local' ? '保存して要約' : '保存して送信・要約';
}
el('engine').onchange = explain;
el('settings').onclick = () => {
  if (!el('editor').hidden) return toggleEditor(false);
  const settings = preferences();
  el('engine').value = settings.engine;
  el('focus').value = settings.focus;
  explain();
  toggleEditor(true);
  el('engine').focus();
};

function save(settings) {
  try {
    if (settings) localStorage.setItem(key, JSON.stringify(settings));
    else localStorage.removeItem(key);
  } catch {
    el('notice').textContent = '設定を変更できません。ブラウザの保存設定を確認してください。';
    return;
  }
  el('focus').value = '';
  start();
}

el('save').onclick = () => save({ engine: el('engine').value, focus: el('focus').value.trim() });
el('clear').onclick = () => save(null);
el('retry').onclick = start;
el('original').onclick = async () => {
  if (!original) return;
  try {
    await navigator.clipboard.writeText(original);
    el('original').textContent = '字幕をコピーしました';
  } catch {
    el('original').textContent = 'コピーできませんでした';
  }
};
el('copy').onclick = async () => {
  const text = (original ? el('source').textContent.split(' · 関心')[0] + '\n\n' : '') + fields.map(name => {
    const field = el(name);
    return '【' + field.previousElementSibling.textContent + '】\n' + field.textContent;
  }).join('\n\n');
  try {
    await navigator.clipboard.writeText(text);
    el('copy').textContent = 'コピーしました';
  } catch {
    el('copy').textContent = '手動で選択してください';
  }
};
window.addEventListener('pagehide', stop);
start();
