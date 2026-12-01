import type { Timestamp } from 'firebase/firestore';

export type RoomId = 'main-stage' | 'lounge-bar' | 'vinyl-corner';
export type QueueMode = 'votes' | 'fifo';
export type PlatformType = 'youtube' | 'melon' | 'soundcloud' | 'spotify' | 'other';
export type AmbienceType = 'club' | 'encore' | 'chill';
export type HatType = 'none' | 'beanie' | 'cap' | 'bucket' | 'headphones';
export type PropType = 'drink' | 'beer' | 'coffee' | 'glowstick' | 'none';
export type PoseType = 'idle' | 'sit' | 'vibe' | 'drink';
export type TrackStatus = 'queued' | 'playing' | 'played';
export type CameraMode = 'third' | 'first';

export type BandRole = 'vocal' | 'bass' | 'guitar' | 'drums';
export type BandGender = 'male' | 'female' | 'neutral';
export type BandHairStyle = 'short' | 'medium' | 'long' | 'bob' | 'curly';
export type BandHatType = 'none' | 'beanie' | 'cap' | 'bucket';

export interface BandMemberVisual {
  role: BandRole;
  gender: BandGender;
  hairColor: string;
  hairStyle: BandHairStyle;
  hasGlasses: boolean;
  shirtColor: string;
  pantsColor: string;
  hatType: BandHatType;
  skinColor: string;
}

export const DEFAULT_BAND_MEMBERS: BandMemberVisual[] = [
  {
    role: 'vocal',
    gender: 'male',
    hairColor: '#18181b',
    hairStyle: 'medium',
    hasGlasses: false,
    shirtColor: '#374151',
    pantsColor: '#c0848a',
    hatType: 'none',
    skinColor: '#e5b899',
  },
  {
    role: 'bass',
    gender: 'male',
    hairColor: '#1f2937',
    hairStyle: 'short',
    hasGlasses: false,
    shirtColor: '#93a8dc',
    pantsColor: '#475569',
    hatType: 'none',
    skinColor: '#e5b899',
  },
  {
    role: 'guitar',
    gender: 'neutral',
    hairColor: '#292524',
    hairStyle: 'medium',
    hasGlasses: false,
    shirtColor: '#786c2b',
    pantsColor: '#1e293b',
    hatType: 'cap',
    skinColor: '#e5b899',
  },
  {
    role: 'drums',
    gender: 'male',
    hairColor: '#18181b',
    hairStyle: 'short',
    hasGlasses: false,
    shirtColor: '#1f2937',
    pantsColor: '#111827',
    hatType: 'none',
    skinColor: '#e5b899',
  },
];

export const CLUB_ROOMS: {
  id: RoomId;
  name: string;
  shortName: string;
  queueMode: QueueMode;
  description: string;
}[] = [
  {
    id: 'main-stage',
    name: '메인 라이브 홀',
    shortName: '메인 홀',
    queueMode: 'votes',
    description: '추천을 많이 받은 신청곡 순으로 전광판 순위가 올라가는 메인 스테이지',
  },
  {
    id: 'lounge-bar',
    name: '바 & 어쿠스틱 룸',
    shortName: '바 라운지',
    queueMode: 'votes',
    description: '한잔하며 차분하게 듣는 라운지',
  },
  {
    id: 'vinyl-corner',
    name: '딥 인디 룸',
    shortName: '딥 인디',
    queueMode: 'votes',
    description: '유튜브·사운드클라우드 숨은 인디 트랙을 순서대로 감상하는 공간',
  },
];

// Validation constraints synchronized verbatim with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  NICKNAME_MAX: 24,
  TITLE_MAX: 120,
  ARTIST_MAX: 80,
  URL_MAX: 500,
  YOUTUBE_ID_MAX: 32,
  NOTE_MAX: 140,
  CHAT_BUBBLE_MAX: 120,
  CHAT_MESSAGE_MAX: 200,
  REQUESTER_NAME_MAX: 24,
  COORD_MIN: -14,
  COORD_MAX: 14,
  HEX_COLOR_REGEX: /^#[0-9a-fA-F]{6}$/,
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
} as const;

export interface RoomState {
  roomId: RoomId;
  name: string;
  queueMode: QueueMode;
  ambience: AmbienceType;
  currentTrackId: string;
  currentTitle: string;
  currentArtist: string;
  currentPlatform: PlatformType;
  currentUrl: string;
  currentYoutubeId: string;
  currentThumbnail: string;
  currentRequestedBy: string;
  bandActiveCount: number;
  bandImageUrl: string;
  bandMembers: BandMemberVisual[];
  isPlaying: boolean;
  startedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AvatarState {
  uid: string;
  roomId: RoomId;
  nickname: string;
  jacketColor: string;
  skinColor: string;
  hatType: HatType;
  propType: PropType;
  hasGlasses: boolean;
  x: number;
  z: number;
  rotY: number;
  pose: PoseType;
  chatBubble: string;
  chatBubbleAt: Timestamp | null;
  lastActiveAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  /** 머리 모양 / 머리색 / 바지색 (없으면 uid 로 자동) */
  hairStyle?: HairStyle;
  hairColor?: string;
  pantsColor?: string;
  /** 에어팟: 0 없음, 1 한쪽(나눠 듣기), 2 양쪽 */
  earbuds?: number;
  earTitle?: string;
  earArtist?: string;
  earUrl?: string;
  earYt?: string;
  earHl?: number;
  earStart?: number;
  /** 에어팟 한쪽을 건넨 상대 uid 와 시각 */
  shareTo?: string;
  shareAt?: number;
  /** 같이 듣고 있는 상대 uid */
  shareWith?: string;
}

export interface TrackRequest {
  id: string;
  roomId: RoomId;
  title: string;
  artist: string;
  platform: PlatformType;
  url: string;
  youtubeId: string;
  thumbnail: string;
  note: string;
  bandActiveCount: number;
  bandImageUrl: string;
  bandMembers: BandMemberVisual[];
  requesterUid: string;
  requesterName: string;
  /** 홍보 무대: 곡 차례에 올린 사람이 직접 무대에 올라감 */
  promoStage?: boolean;
  status: TrackStatus;
  votes: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  roomId: RoomId;
  uid: string;
  nickname: string;
  text: string;
  createdAt: Timestamp | null;
}

export function clampCoord(val: number): number {
  return Math.max(SCHEMA_LIMITS.COORD_MIN, Math.min(SCHEMA_LIMITS.COORD_MAX, Number(val.toFixed(2))));
}

export function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function sanitizeHexColor(val: string, fallback: string): string {
  return SCHEMA_LIMITS.HEX_COLOR_REGEX.test(val) ? val : fallback;
}

export type HairStyle = 'short' | 'medium' | 'long' | 'bob' | 'curly';

export const HAIR_STYLE_OPTIONS: { id: HairStyle; label: string }[] = [
  { id: 'short', label: '짧은 머리' },
  { id: 'medium', label: '중단발' },
  { id: 'bob', label: '단발' },
  { id: 'long', label: '긴 머리' },
  { id: 'curly', label: '뽀글 펌' },
];

export const HAIR_PALETTE = [
  { label: '흑발', hex: '#1c1917' },
  { label: '다크 브라운', hex: '#3f2a1d' },
  { label: '밀크 브라운', hex: '#8b5a2b' },
  { label: '애쉬 블론드', hex: '#d6c7a1' },
  { label: '핑크', hex: '#f9a8d4' },
  { label: '민트', hex: '#5eead4' },
  { label: '블루', hex: '#3b82f6' },
  { label: '레드', hex: '#b91c1c' },
];

export const PANTS_PALETTE = [
  { label: '네이비', hex: '#1e293b' },
  { label: '블랙', hex: '#111827' },
  { label: '데님', hex: '#3b5b8c' },
  { label: '베이지', hex: '#c8b38a' },
  { label: '카키', hex: '#4d5b3a' },
  { label: '화이트', hex: '#e5e7eb' },
];

/** 캐릭터 꾸미기 값 (입장 화면 + 내 캐릭터 메뉴 공통) */
export interface AvatarLook {
  nickname: string;
  jacketColor: string;
  skinColor: string;
  hatType: HatType;
  propType: PropType;
  hasGlasses: boolean;
  hairStyle: HairStyle;
  hairColor: string;
  pantsColor: string;
}

export const JACKET_PALETTE = [
  { label: '차콜', hex: '#334155' },
  { label: '머스타드', hex: '#d97706' },
  { label: '라벤더', hex: '#818cf8' },
  { label: '올리브', hex: '#65a30d' },
  { label: '버건디', hex: '#9f1239' },
  { label: '코코아', hex: '#78350f' },
  { label: '틸', hex: '#0f766e' },
  { label: '크림', hex: '#cbd5e1' },
];

export const SKIN_PALETTE = [
  { label: '라이트 피치', hex: '#f4cbb2' },
  { label: '웜 베이지', hex: '#e5b899' },
  { label: '탠', hex: '#c9936e' },
  { label: '딥 앰버', hex: '#8d5b3e' },
];

export const HAT_OPTIONS: { id: HatType; label: string }[] = [
  { id: 'none', label: '없음' },
  { id: 'beanie', label: '비니' },
  { id: 'cap', label: '볼캡' },
  { id: 'bucket', label: '버킷햇' },
  { id: 'headphones', label: '헤드폰' },
];

export const PROP_OPTIONS: { id: PropType; label: string }[] = [
  { id: 'drink', label: '칵테일/하이볼' },
  { id: 'beer', label: '병맥주' },
  { id: 'coffee', label: '아메리카노' },
  { id: 'glowstick', label: '야광봉' },
  { id: 'none', label: '빈손' },
];

export const AMBIENCE_OPTIONS: { id: AmbienceType; label: string }[] = [
  { id: 'club', label: '클럽 기본' },
  { id: 'encore', label: '앙코르 조명' },
  { id: 'chill', label: '심야 칠' },
];
