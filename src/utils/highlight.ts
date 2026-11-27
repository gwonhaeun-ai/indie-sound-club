// 하이라이트(곡의 킬포인트) 시작 지점: 링크의 #hl=초 로 저장하고,
// 유튜브 링크면 t= 파라미터도 같이 넣어서 원곡 링크로 열어도 그 지점부터 재생되게 합니다.

export function parseClock(raw: string): number | null {
  const v = raw.trim();
  if (!v) return null;
  const m = v.match(/^(\d{1,2}):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  if (/^\d{1,4}$/.test(v)) return Number(v);
  return null;
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function withHighlight(rawUrl: string, sec: number | null): string {
  if (!sec || sec <= 0) return rawUrl;
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) url.searchParams.set('t', `${sec}s`);
    url.hash = `hl=${sec}`;
    return url.toString();
  } catch {
    return rawUrl;
  }
}

/** 링크에서 시작 지점(초) 읽기: #hl=80, ?t=80s, ?t=1m20s, ?start=80 */
export function readHighlight(rawUrl: string): number {
  try {
    const url = new URL(rawUrl);
    const hl = url.hash.match(/hl=(\d+)/);
    if (hl) return Number(hl[1]);
    const t = url.searchParams.get('t') || url.searchParams.get('start');
    if (t) {
      const mm = t.match(/^(?:(\d+)m)?(\d+)s?$/);
      if (mm) return Number(mm[1] || 0) * 60 + Number(mm[2]);
    }
  } catch {
    // ignore
  }
  return 0;
}
