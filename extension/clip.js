(() => {
  'use strict';
  const { transcript, videoId, currentWatch } = jimakuTranscript;
  const host = document.createElement('div');
  host.id = 'jimaku-clip';
  const root = host.attachShadow({mode:'open'});
  root.innerHTML = `
    <style>
      button { all:unset; box-sizing:border-box; display:inline-flex; align-items:center;
        justify-content:center; gap:6px; width:165px; padding:0 13px; height:34px; border-radius:18px;
        color:#fff; background:#5941ce; cursor:pointer; white-space:nowrap;
        font:600 13px/1 system-ui,sans-serif; transition:background .15s; }
      button:hover { background:#452dae }
      button:focus-visible { outline:3px solid #9f9bff; outline-offset:2px }
      button:active { background:#35238e }
      button:disabled { cursor:progress; background:#6555b1 }
      button[data-done] { background:#10745b }
      svg { flex:none; width:17px; height:17px }
      @media(max-width:820px){ button {width:35px;padding:0 9px} span{display:none} }
    </style>
    <button type="button" title="文字起こしをコピー（時刻つき）" aria-label="文字起こしをコピー（時刻つき）">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
        <rect x="6" y="6" width="11" height="12" rx="2.5"/><path d="M3 13V5a3 3 0 0 1 3-3h7M9.5 10h4M9.5 13.5h3"/>
      </svg>
      <span>文字起こしをコピー</span>
    </button>`;
  const button = root.querySelector('button');
  const label = root.querySelector('span');
  const notice = document.createElement('div');
  notice.setAttribute('role','status');
  notice.style.cssText = 'position:fixed;z-index:2147483647;bottom:42px;left:50%;transform:translateX(-50%);width:max-content;max-width:82vw;box-sizing:border-box;padding:12px 18px;border-radius:14px;font:600 14px/1.5 system-ui,sans-serif;color:white;box-shadow:0 4px 24px #0003;pointer-events:none';
  let timer, active;
  function feedback(state, message) {
    clearTimeout(timer);
    button.disabled = state === 'busy';
    button.toggleAttribute('data-done', state === 'ok');
    label.textContent = state === 'busy' ? '取得中…' : state === 'ok' ? 'コピーしました' : '文字起こしをコピー';
    if (!message) return notice.remove();
    notice.style.background = state === 'error' ? '#8c332b' : '#241f39';
    if (!notice.isConnected) document.body.append(notice);
    notice.textContent = message;
    if (!button.disabled) timer = setTimeout(() => feedback('idle'), state === 'error' ? 5000 : 2600);
  }

  async function copy() {
    if (active) return;
    const id = videoId();
    if (!id) return feedback('error','YouTubeの通常の動画ページで使えます');
    const watch = currentWatch(id);
    if (!watch) return feedback('error','動画の読み込み後にもう一度お試しください');
    const job = active = { id, watch, restore: () => job === active, check() {
      if (job !== active || id !== videoId() || watch !== currentWatch(id)) throw new Error('動画が変わったため中止しました');
      if (document.hidden) throw new Error('動画のタブに戻ってコピーしてください');
    }};
    feedback('busy','時刻つきの文字起こしを取得中…');
    try {
      const text = await transcript(job);
      job.check();
      try { await navigator.clipboard.writeText(text); }
      catch { throw new Error('コピーできませんでした。動画のタブを選び直してください'); }
      if (active === job) feedback('ok', '時刻つきで ' + text.split('\n').length.toLocaleString('ja-JP') + ' 行をコピーしました');
    } catch (error) {
      if (active === job) feedback('error', error.message);
    } finally {
      if (active === job) active = null;
    }
  }
  button.addEventListener('click', event => {
    event.stopPropagation();
    if (event.isTrusted) copy();
  });
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id === chrome.runtime.id && message.type === 'copy-transcript') {
      respond(true);
      copy();
    }
  });

  function mount() {
    if (!chrome.runtime.id) {
      host.remove();
      clearInterval(poll);
      return;
    }
    const id = videoId();
    const row = currentWatch(id)?.querySelector('ytd-watch-metadata #title-row');
    if (!row) host.remove();
    else if (host.parentNode !== row) {
      document.getElementById(host.id)?.remove();
      row.append(host);
    }
  }
  document.addEventListener('yt-navigate-start', () => {
    active = null;
    feedback('idle');
    host.remove();
  });
  document.addEventListener('yt-navigate-finish', mount);
  const poll = setInterval(mount, 1500);
  mount();
})();
