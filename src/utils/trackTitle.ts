// 유튜브/사운드클라우드 제목에서 곡 제목과 아티스트 분리
// 예) "브로콜리너마저 - 유자차 (Official MV)", "검정치마 'Antifreeze' M/V", "Song by Artist"

const NOISE =
  /\s*[([{【〈<][^)\]}】〉>]*(mv|m\/v|official|audio|lyric|lyrics|live|가사|뮤직비디오|visualizer|teaser|performance|video|라이브|4k|hd)[^)\]}】〉>]*[)\]}】〉>]\s*/gi;
const TAIL = /\s*(official\s*(music\s*)?video|official\s*audio|lyric\s*video|music\s*video|m\/v|mv|뮤직비디오)\s*$/i;

function clean(s: string): string {
  return s.replace(NOISE, ' ').replace(TAIL, '').replace(/\s{2,}/g, ' ').trim();
}

function cleanChannel(s: string): string {
  return s
    .replace(/\s*-\s*topic$/i, '')
    .replace(/vevo$/i, '')
    .replace(/\s*(official|공식)(\s*(channel|youtube|채널))?$/i, '')
    .trim();
}

export function splitTrackTitle(rawTitle: string, author = ''): { title: string; artist: string } {
  const t = clean(rawTitle);
  // 아티스트 '곡' / "곡" / 「곡」 / <곡>
  const quoted = t.match(/^(.+?)\s*['"‘’“”「『<《]\s*(.+?)\s*['"‘’“”」』>》]\s*(.*)$/);
  if (quoted && quoted[1].length <= 40) return { artist: quoted[1].trim(), title: quoted[2].trim() };
  const dash = t.split(/\s+[-–—|]\s+/);
  if (dash.length >= 2) return { artist: dash[0].trim(), title: clean(dash.slice(1).join(' - ')) };
  const by = t.match(/^(.+?)\s+by\s+(.+)$/i);
  if (by) return { title: by[1].trim(), artist: by[2].trim() };
  return { title: t, artist: cleanChannel(author) };
}
