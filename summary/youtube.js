(async () => {
  const { videoId, currentWatch, transcript } = jimakuTranscript;
  const id = videoId();
  const watch = currentWatch(id);
  if (!id || !watch) return { ok: false, error: '動画の表示が終わってから、もう一度お試しください。' };
  const stillHere = () => id === videoId() && watch === currentWatch(id);
  const check = () => {
    if (!stillHere() || document.hidden) throw new Error('動画やタブが変わったため、要約を中止しました。');
  };
  try {
    check();
    const text = await transcript({ id, watch, check, restore: stillHere });
    check();
    return { ok: true, source: 'youtube', text, id };
  } catch (error) {
    return { ok: false, error: error.message || '文字起こしを確認できませんでした。' };
  }
})()
