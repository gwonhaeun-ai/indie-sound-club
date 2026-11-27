// 아티스트 이미지 찾기 + 이미지에서 무대 의상 색 뽑기
// 1) Deezer 아티스트 검색 (JSONP, 키 필요 없음)  2) 위키백과 요약 썸네일  3) 곡의 유튜브 썸네일

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]).catch(() => null);
}

const norm = (s: string) => s.toLowerCase().replace(/[\s\-_.·,'"()[\]]/g, '');

function jsonp<T>(url: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const cb = `__dz_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement('script');
    const cleanup = () => {
      delete (window as unknown as Record<string, unknown>)[cb];
      script.remove();
    };
    (window as unknown as Record<string, unknown>)[cb] = (data: T) => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error('jsonp failed'));
    };
    script.src = `${url}${url.includes('?') ? '&' : '?'}output=jsonp&callback=${cb}`;
    document.head.appendChild(script);
  });
}

async function fromDeezer(artist: string): Promise<string | null> {
  const res = await jsonp<{ data?: { name: string; picture_xl?: string; picture_big?: string }[] }>(
    `https://api.deezer.com/search/artist?q=${encodeURIComponent(artist)}&limit=5`,
  );
  const list = res.data || [];
  const target = norm(artist);
  const hit =
    list.find((a) => norm(a.name) === target) ||
    list.find((a) => norm(a.name).includes(target) || target.includes(norm(a.name)));
  const pic = hit?.picture_xl || hit?.picture_big || '';
  // 사진이 없는 아티스트는 Deezer 기본 실루엣 이미지 → 제외
  if (!pic || /\/artist\/\/|images\/artist\/\//.test(pic)) return null;
  return pic;
}

async function fromWikipedia(artist: string, lang: 'ko' | 'en'): Promise<string | null> {
  const res = await fetch(
    `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(artist.replace(/ /g, '_'))}`,
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    type?: string;
    description?: string;
    extract?: string;
    thumbnail?: { source?: string };
    originalimage?: { source?: string };
  };
  if (data.type === 'disambiguation') return null;
  const text = `${data.description || ''} ${data.extract || ''}`;
  if (!/밴드|가수|싱어|뮤지션|음악|그룹|듀오|트리오|band|singer|musician|rapper|duo|trio|group/i.test(text)) return null;
  return data.thumbnail?.source || data.originalimage?.source || null;
}

export async function findArtistImage(artist: string, fallbackThumb?: string): Promise<string> {
  const name = artist.trim();
  if (name) {
    for (const attempt of [
      () => fromDeezer(name),
      () => fromWikipedia(name, 'ko'),
      () => fromWikipedia(name, 'en'),
    ]) {
      const url = await withTimeout(attempt(), 3500);
      if (url && /^https:\/\//.test(url)) return url;
    }
  }
  return fallbackThumb && /^https:\/\//.test(fallbackThumb) ? fallbackThumb : '';
}

const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

/** 이미지에서 대표 색 몇 개 뽑기 (CORS 허용 이미지일 때만 가능) */
export async function samplePalette(url: string): Promise<{ colors: string[]; darkest: string } | null> {
  const load = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = url;
  });
  const img = await withTimeout(load, 4000);
  if (!img) return null;
  try {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 32, 32);
    const { data } = ctx.getImageData(0, 0, 32, 32);
    // 4단계 양자화 후 빈도순
    const buckets = new Map<string, { n: number; r: number; g: number; b: number; l: number }>();
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const key = `${r >> 6}${g >> 6}${b >> 6}`;
      const cur = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0, l: 0 };
      cur.n += 1;
      cur.r += r;
      cur.g += g;
      cur.b += b;
      cur.l += 0.299 * r + 0.587 * g + 0.114 * b;
      buckets.set(key, cur);
    }
    const sorted = Array.from(buckets.values())
      .map((v) => ({ hex: toHex(v.r / v.n, v.g / v.n, v.b / v.n), n: v.n, l: v.l / v.n }))
      .sort((a, b) => b.n - a.n);
    const colors = sorted.filter((c) => c.l > 35 && c.l < 235).slice(0, 6).map((c) => c.hex);
    const darkest = [...sorted].sort((a, b) => a.l - b.l)[0]?.hex || '#18181b';
    return colors.length ? { colors, darkest } : null;
  } catch {
    return null; // tainted canvas (CORS 미허용)
  }
}
