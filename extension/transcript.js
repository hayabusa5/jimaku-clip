const jimakuTranscript = (() => {
  'use strict';
  const segments = 'transcript-segment-view-model, ytd-transcript-segment-renderer';
  const panelSelector = 'ytd-engagement-panel-section-list-renderer';
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const clean = node => node?.textContent.replace(/[\u200b\u200e\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  const videoId = () => location.pathname === '/watch' && new URL(location.href).searchParams.get('v');
  const currentWatch = id => id && document.querySelector('ytd-watch-flexy:not([hidden])[video-id="' + CSS.escape(id) + '"]');

  function openPanel(watch) {
    return [...watch.querySelectorAll(panelSelector)].find(p =>
      // 「動画の関連情報」内の文字起こしには target-id が付かないことがある。
      (p.getAttribute('target-id')?.includes('transcript') || p.querySelector(segments)) &&
      !p.hidden && !p.getAttribute('visibility')?.includes('HIDDEN') &&
      (p.getAttribute('visibility')?.includes('EXPANDED') || p.getClientRects().length)
    );
  }

  function readRows(panel) {
    if (panel.querySelector('input')?.value.trim()) throw new Error('文字起こしの検索をクリアしてください');
    if (panel.querySelector('[aria-busy="true"], ytd-continuation-item-renderer:not([hidden])')) return;
    const lines = [];
    let last = -1;
    for (const row of panel.querySelectorAll(segments)) {
      const stamp = clean(row.querySelector('.ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp'));
      const text = clean(row.querySelector('.segment-text, :scope > span.ytAttributedStringHost, span[role="text"]'));
      if (!text || !/^\d+:(?:[0-5]\d:)?[0-5]\d$/.test(stamp)) return;
      const seconds = stamp.split(':').reduce((total, part) => total * 60 + Number(part), 0);
      if (seconds < last) return;
      last = seconds;
      lines.push(stamp + ' ' + text);
    }
    return lines.join('\n');
  }

  async function transcript(job) {
    const watch = job.watch;
    let opened, retry;
    try {
      let panel = openPanel(watch);
      if (!panel) {
        const show = watch.querySelector('ytd-watch-metadata ytd-video-description-transcript-section-renderer button')
          || watch.querySelector('ytd-video-description-transcript-section-renderer button, button[aria-label="文字起こしを表示"], button[aria-label="Show transcript"]');
        if (!show) throw new Error('この動画に「文字起こしを表示」が見つかりません');
        show.click();
        // 初期表示中のクリックをYouTubeが受け付けなかった場合に一度だけ再試行。
        retry = show;
      }
      const deadline = performance.now() + 15000;
      let previous;
      let changed;
      while (performance.now() < deadline) {
        job.check();
        if (!panel) panel = opened = openPanel(watch);
        if (!panel && retry && deadline - performance.now() < 11000) {
          const tab = watch.querySelector(panelSelector + '[visibility*="EXPANDED"] button:is([aria-label="文字起こし"], [aria-label="Transcript"])');
          (tab || retry).click();
          retry = null;
        }
        if (panel) {
          if (panel !== openPanel(watch)) throw new Error('文字起こしが閉じられました');
          const text = readRows(panel);
          if (text !== previous) {
            changed = performance.now();
            previous = text;
          }
          if (text && performance.now() - changed >= 600) return text;
        }
        await sleep(150);
      }
      throw new Error('時刻つきの文字起こしを取得できませんでした。ページを再読み込みしてください');
    } finally {
      if (opened && job.restore() && opened === openPanel(watch) && videoId() === job.id) {
        opened.querySelector('#visibility-button button, button[aria-label="文字起こしを閉じる"], button[aria-label="Close transcript"]')?.click();
      }
    }
  }

  return { transcript, videoId, currentWatch };
})();
