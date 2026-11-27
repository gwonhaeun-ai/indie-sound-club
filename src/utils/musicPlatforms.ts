import {
  BandMemberVisual,
  DEFAULT_BAND_MEMBERS,
  PlatformType,
  SCHEMA_LIMITS,
  clampStr,
} from '../types/metaverse';
import { guessBandFromArtist } from './bandHeuristic';
import { findArtistImage, samplePalette } from './artistImage';

export interface ParsedMusicLink {
  platform: PlatformType;
  normalizedUrl: string;
  youtubeId: string;
  thumbnail: string;
  suggestedTitle: string;
  suggestedArtist: string;
}

export interface BandAnalysisResult {
  foundImageUrl: string;
  activeCount: number;
  members: BandMemberVisual[];
}

export function extractYouTubeId(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (host.includes('youtu.be')) {
      const id = url.pathname.replace(/^\//, '').split('/')[0] || '';
      return id.slice(0, SCHEMA_LIMITS.YOUTUBE_ID_MAX);
    }
    if (host.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v) return v.slice(0, SCHEMA_LIMITS.YOUTUBE_ID_MAX);
      const parts = url.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
        return parts[1].slice(0, SCHEMA_LIMITS.YOUTUBE_ID_MAX);
      }
    }
  } catch {
    return '';
  }
  return '';
}

export function detectPlatform(rawUrl: string): PlatformType {
  try {
    const url = new URL(rawUrl.trim());
    const host = url.hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) return 'youtube';
    if (host.includes('melon.com') || host.includes('kko.to')) return 'melon';
    if (host.includes('soundcloud.com') || host.includes('on.soundcloud.com')) return 'soundcloud';
    if (host.includes('spotify.com')) return 'spotify';
    return 'other';
  } catch {
    return 'other';
  }
}

export function getPlatformLabel(platform: PlatformType): string {
  switch (platform) {
    case 'youtube':
      return 'YouTube';
    case 'melon':
      return '멜론 (Melon)';
    case 'soundcloud':
      return 'SoundCloud';
    case 'spotify':
      return 'Spotify';
    default:
      return '외부 링크';
  }
}

export function getSpotifyEmbedUrl(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (!url.hostname.includes('spotify.com')) return null;
    const match = url.pathname.match(/\/(track|album|playlist)\/([a-zA-Z0-9]+)/);
    if (!match) return null;
    return `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0`;
  } catch {
    return null;
  }
}

export function isValidSafeHttpUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeOptionalHttpUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  let trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) {
    trimmed = `https:${trimmed}`;
  }
  if (!/^https?:\/\//i.test(trimmed)) return '';
  return trimmed.slice(0, SCHEMA_LIMITS.URL_MAX);
}

export async function resolveMusicLinkMetadata(
  rawUrl: string,
  companionYoutubeUrl?: string,
): Promise<ParsedMusicLink> {
  const normalizedUrl = clampStr(rawUrl, SCHEMA_LIMITS.URL_MAX);
  const platform = detectPlatform(normalizedUrl);
  let youtubeId = extractYouTubeId(normalizedUrl);

  if (!youtubeId && companionYoutubeUrl && isValidSafeHttpUrl(companionYoutubeUrl)) {
    youtubeId = extractYouTubeId(companionYoutubeUrl);
  }

  let thumbnail = youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : '';
  let suggestedTitle = '';
  let suggestedArtist = '';

  if (platform === 'youtube' || platform === 'soundcloud' || platform === 'spotify') {
    const lookupUrl = youtubeId
      ? `https://www.youtube.com/watch?v=${youtubeId}`
      : normalizedUrl;
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://noembed.com/embed?url=${encodeURIComponent(lookupUrl)}`,
        { signal: controller.signal },
      );
      window.clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as {
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        };
        if (data.title) suggestedTitle = clampStr(data.title, SCHEMA_LIMITS.TITLE_MAX);
        if (data.author_name) suggestedArtist = clampStr(data.author_name, SCHEMA_LIMITS.ARTIST_MAX);
        if (data.thumbnail_url && !thumbnail) {
          thumbnail = sanitizeOptionalHttpUrl(data.thumbnail_url);
        }
      }
    } catch {
      // Graceful fallback when metadata lookup is blocked
    }
  }

  return {
    platform,
    normalizedUrl,
    youtubeId,
    thumbnail: sanitizeOptionalHttpUrl(thumbnail),
    suggestedTitle,
    suggestedArtist,
  };
}

export async function analyzeBandCharacters(params: {
  artist: string;
  title?: string;
  thumbnailUrl?: string;
}): Promise<BandAnalysisResult> {
  try {
    if (__MOCK_FIREBASE__) throw new Error('demo mode: no /api/analyze-band server');
    const res = await fetch('/api/analyze-band', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      throw new Error('Band analysis endpoint error');
    }
    const data = (await res.json()) as BandAnalysisResult;
    if (Array.isArray(data.members) && data.members.length === 4) {
      const sanitizedMembers: BandMemberVisual[] = DEFAULT_BAND_MEMBERS.map((def, idx) => {
        const src = data.members[idx] || def;
        return {
          role: def.role,
          gender: ['male', 'female', 'neutral'].includes(src.gender) ? src.gender : def.gender,
          hairColor: SCHEMA_LIMITS.HEX_COLOR_REGEX.test(src.hairColor) ? src.hairColor : def.hairColor,
          hairStyle: ['short', 'medium', 'long', 'bob', 'curly'].includes(src.hairStyle)
            ? src.hairStyle
            : def.hairStyle,
          hasGlasses: Boolean(src.hasGlasses),
          shirtColor: SCHEMA_LIMITS.HEX_COLOR_REGEX.test(src.shirtColor) ? src.shirtColor : def.shirtColor,
          pantsColor: SCHEMA_LIMITS.HEX_COLOR_REGEX.test(src.pantsColor) ? src.pantsColor : def.pantsColor,
          hatType: ['none', 'beanie', 'cap', 'bucket'].includes(src.hatType) ? src.hatType : def.hatType,
          skinColor: SCHEMA_LIMITS.HEX_COLOR_REGEX.test(src.skinColor) ? src.skinColor : def.skinColor,
        };
      });
      return {
        foundImageUrl: sanitizeOptionalHttpUrl(data.foundImageUrl),
        activeCount: Math.max(1, Math.min(4, Math.round(data.activeCount || 4))),
        members: sanitizedMembers,
      };
    }
  } catch (err) {
    console.warn('Using default band visual fallback:', err);
  }

  // 분석 서버가 없으면: 아티스트 이미지를 찾아서 이미지 색으로 밴드 의상을 맞추고,
  // 인원수/머리 스타일은 아티스트 이름 기반으로 결정
  const guessed = guessBandFromArtist(params.artist);
  const imageUrl = await findArtistImage(params.artist, params.thumbnailUrl);
  let members = guessed.members;
  if (imageUrl) {
    const palette = await samplePalette(imageUrl);
    if (palette) {
      members = guessed.members.map((m, i) => ({
        ...m,
        shirtColor: palette.colors[i % palette.colors.length],
        pantsColor: palette.colors[(i + 2) % palette.colors.length] === palette.colors[i % palette.colors.length]
          ? palette.darkest
          : palette.colors[(i + 2) % palette.colors.length],
        hairColor: i % 2 === 0 ? palette.darkest : m.hairColor,
      }));
    }
  }
  return {
    foundImageUrl: sanitizeOptionalHttpUrl(imageUrl),
    activeCount: guessed.activeCount,
    members,
  };
}
