import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playPodIn, playPodOut, playShareAccept, setSfxVolume, unlockAudio } from './utils/sfx';
import {
  User,
  onAuthStateChanged,
  signInAnonymously,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Armchair,
  Beer,
  Hand,
  Users,
  ChevronDown,
  ChevronUp,
  Disc3,
  ExternalLink,
  Eye,
  MessageSquare,
  Music2,
  Pause,
  Play,
  Send,
  SkipForward,
  Sparkles,
  User as UserIcon,
  Wine,
  Headphones,
  Share2,
} from 'lucide-react';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from './firebase';
import {
  AMBIENCE_OPTIONS,
  AmbienceType,
  AvatarState,
  CLUB_ROOMS,
  CameraMode,
  ChatMessage,
  DEFAULT_BAND_MEMBERS,
  HatType,
  JACKET_PALETTE,
  PoseType,
  PropType,
  RoomId,
  RoomState,
  SCHEMA_LIMITS,
  SKIN_PALETTE,
  TrackRequest,
  clampCoord,
  clampStr,
  sanitizeHexColor,
  AvatarLook,
} from './types/metaverse';
import {
  analyzeBandCharacters,
  getPlatformLabel,
  isValidSafeHttpUrl,
  resolveMusicLinkMetadata,
  sanitizeOptionalHttpUrl,
} from './utils/musicPlatforms';
import { readHighlight } from './utils/highlight';
import { splitTrackTitle } from './utils/trackTitle';
import { AirpodsPanel, EarTrack } from './components/AirpodsPanel';
import { LookEditor, LookPreview, defaultLook, loadSavedLook, saveLook } from './components/LookEditor';
import { ClubScene } from './components/ClubScene';
import { MusicPlayerEmbed } from './components/MusicPlayerEmbed';
import { SongRequestDrawer } from './components/SongRequestDrawer';
import { CharacterModal } from './components/CharacterModal';
import { ChatDrawer } from './components/ChatDrawer';

/** 한 곡당 무대 재생 시간 (초) */
/** 리스트가 짧으면 1분, 10곡 넘게 쌓이면 30초씩 */
export const playSecondsFor = (listLength: number) => (listLength <= 10 ? 60 : 30);
/** 말풍선 표시 시간 (ms) */
export const BUBBLE_MS = 6000;
export const CHEERS_PREFIX = '🥂';
export const CLAP_PREFIX = '👏';

function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function sanitizeBandMembers(raw: unknown) {
  if (!Array.isArray(raw) || raw.length !== 4) {
    return DEFAULT_BAND_MEMBERS;
  }
  return DEFAULT_BAND_MEMBERS.map((def, idx) => {
    const m = (raw[idx] || {}) as Record<string, unknown>;
    return {
      role: def.role,
      gender:
        m.gender === 'male' || m.gender === 'female' || m.gender === 'neutral'
          ? m.gender
          : def.gender,
      hairColor: sanitizeHexColor(typeof m.hairColor === 'string' ? m.hairColor : '', def.hairColor),
      hairStyle:
        m.hairStyle === 'short' ||
        m.hairStyle === 'medium' ||
        m.hairStyle === 'long' ||
        m.hairStyle === 'bob' ||
        m.hairStyle === 'curly'
          ? m.hairStyle
          : def.hairStyle,
      hasGlasses: typeof m.hasGlasses === 'boolean' ? m.hasGlasses : def.hasGlasses,
      shirtColor: sanitizeHexColor(typeof m.shirtColor === 'string' ? m.shirtColor : '', def.shirtColor),
      pantsColor: sanitizeHexColor(typeof m.pantsColor === 'string' ? m.pantsColor : '', def.pantsColor),
      hatType:
        m.hatType === 'none' || m.hatType === 'beanie' || m.hatType === 'cap' || m.hatType === 'bucket'
          ? m.hatType
          : def.hatType,
      skinColor: sanitizeHexColor(typeof m.skinColor === 'string' ? m.skinColor : '', def.skinColor),
    };
  });
}

function isValidBandMembersList(raw: unknown): boolean {
  if (!Array.isArray(raw) || raw.length !== 4) return false;
  return raw.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const m = item as Record<string, unknown>;
    return (
      Object.keys(m).length === 9 &&
      ['vocal', 'bass', 'guitar', 'drums'].includes(String(m.role)) &&
      ['male', 'female', 'neutral'].includes(String(m.gender)) &&
      typeof m.hairColor === 'string' &&
      SCHEMA_LIMITS.HEX_COLOR_REGEX.test(m.hairColor) &&
      ['short', 'medium', 'long', 'bob', 'curly'].includes(String(m.hairStyle)) &&
      typeof m.hasGlasses === 'boolean' &&
      typeof m.shirtColor === 'string' &&
      SCHEMA_LIMITS.HEX_COLOR_REGEX.test(m.shirtColor) &&
      typeof m.pantsColor === 'string' &&
      SCHEMA_LIMITS.HEX_COLOR_REGEX.test(m.pantsColor) &&
      ['none', 'beanie', 'cap', 'bucket'].includes(String(m.hatType)) &&
      typeof m.skinColor === 'string' &&
      SCHEMA_LIMITS.HEX_COLOR_REGEX.test(m.skinColor)
    );
  });
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [nickInput, setNickInput] = useState('');
  const [sitRequest, setSitRequest] = useState(0);
  const [cheersInvite, setCheersInvite] = useState<{ uid: string; nickname: string; at: number } | null>(null);
  const handledCheersRef = useRef<Set<string>>(new Set());

  const [currentRoomId, setCurrentRoomId] = useState<RoomId>('main-stage');
  const [bootstrappedRoomId, setBootstrappedRoomId] = useState<RoomId | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [avatars, setAvatars] = useState<AvatarState[]>([]);
  const [queue, setQueue] = useState<TrackRequest[]>([]);
  const playSeconds = playSecondsFor(queue.length);
  const PLAY_SECONDS = playSeconds;
  const [contentSec, setContentSec] = useState(0); // 광고 뺀 실제 곡 재생 시간
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [syncNotice, setSyncNotice] = useState<string>('');

  const [cameraMode, setCameraMode] = useState<CameraMode>('third');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'queue' | 'chat'>('none');
  const [charModalOpen, setCharModalOpen] = useState(false);
  const [ambienceMenuOpen, setAmbienceMenuOpen] = useState(false);

  const [volume, setVolume] = useState(75);
  const [muted, setMuted] = useState(false);
  useEffect(() => setSfxVolume(muted ? 0 : volume / 100), [volume, muted]);
  const [quickChat, setQuickChat] = useState('');
  const [guestAmbience, setGuestAmbience] = useState<AmbienceType>('club');
  const [localAvatar, setLocalAvatar] = useState<AvatarState | null>(null);
  const [guestAvatar, setGuestAvatar] = useState<AvatarState>({
    uid: '__guest__',
    roomId: 'main-stage',
    nickname: '인디리스너',
    jacketColor: '#334155',
    skinColor: SKIN_PALETTE[1].hex,
    hatType: 'none',
    propType: 'drink',
    hasGlasses: false,
    x: 2.2,
    z: 2.0,
    rotY: Math.PI,
    pose: 'idle',
    chatBubble: '',
    chatBubbleAt: null,
    lastActiveAt: null,
    createdAt: null,
    updatedAt: null,
  });

  const skipNextRef = useRef<() => void>(() => {});
  const savedAvatarLookRef = useRef<AvatarLook | null>(null);
  // 입장 화면에서 꾸미는 캐릭터 (지난번 꾸민 모습 기억)
  const [entryLook, setEntryLook] = useState<AvatarLook>(() => defaultLook(loadSavedLook()));

  if (fatalError) {
    throw fatalError;
  }

  const activeRoomMeta = useMemo(
    () => CLUB_ROOMS.find((r) => r.id === currentRoomId) || CLUB_ROOMS[0],
    [currentRoomId],
  );

  const isPermissionError = (err: unknown): boolean => {
    const code = (err as { code?: string } | null)?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    return (
      code === 'permission-denied' ||
      /Missing or insufficient permissions/i.test(msg) ||
      /PERMISSION_DENIED/i.test(msg)
    );
  };

  const triggerFatalError = useCallback((err: unknown, op: OperationType, path: string) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  }, []);

  const handleActionError = useCallback(
    (err: unknown, op: OperationType, path: string, fallbackText: string) => {
      if (isPermissionError(err)) {
        triggerFatalError(err, op, path);
        return;
      }
      console.warn(`Firestore transient error (${op} ${path}):`, err);
      setSyncNotice(fallbackText);
    },
    [triggerFatalError],
  );

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Keyboard shortcuts: H (hide dock), V (toggle 1st/3rd person view)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'v' || e.key === 'V') {
        setCameraMode((prev) => (prev === 'third' ? 'first' : 'third'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Keep guest avatar roomId synced when browsing before login
  useEffect(() => {
    setGuestAvatar((prev) =>
      prev.roomId === currentRoomId ? prev : { ...prev, roomId: currentRoomId },
    );
  }, [currentRoomId]);

  // Bootstrap active room & user's avatar inside the active room
  useEffect(() => {
    if (!authReady || !user) {
      setBootstrappedRoomId(null);
      setLocalAvatar(null);
      return;
    }
    let cancelled = false;
    setBootstrappedRoomId(null);

    const savedLook = savedAvatarLookRef.current;
    const defaultNickname =
      clampStr(
        savedLook?.nickname ||
          user.displayName ||
          user.email?.split('@')[0] ||
          '인디리스너',
        SCHEMA_LIMITS.NICKNAME_MAX,
      ) || '인디리스너';
    const defaultJacket =
      savedLook?.jacketColor ||
      JACKET_PALETTE[user.uid.charCodeAt(0) % JACKET_PALETTE.length]?.hex ||
      '#334155';

    // Immediately show user's 3D character locally while Firestore syncs
    setLocalAvatar((prev) => ({
      uid: user.uid,
      roomId: currentRoomId,
      nickname: defaultNickname,
      jacketColor: defaultJacket,
      skinColor: savedLook?.skinColor || SKIN_PALETTE[1].hex,
      hatType: savedLook?.hatType || 'none',
      propType: savedLook?.propType || 'drink',
      hasGlasses: savedLook?.hasGlasses ?? false,
      hairStyle: savedLook?.hairStyle,
      hairColor: savedLook?.hairColor,
      pantsColor: savedLook?.pantsColor,
      x: prev && prev.uid === user.uid ? prev.x : 0,
      z: prev && prev.uid === user.uid ? prev.z : 2.2,
      rotY: prev && prev.uid === user.uid ? prev.rotY : Math.PI,
      pose: prev && prev.uid === user.uid ? prev.pose : 'idle',
      chatBubble: '',
      chatBubbleAt: null,
      lastActiveAt: null,
      createdAt: null,
      updatedAt: null,
    }));

    const roomMeta = CLUB_ROOMS.find((r) => r.id === currentRoomId) || CLUB_ROOMS[0];

    const bootstrapRoomAndAvatar = async () => {
      try {
        await user.getIdToken(true);
      } catch {
        // Proceed with existing session token if offline
      }
      if (cancelled) return;

      const roomRef = doc(db, 'rooms', currentRoomId);
      const initialRoomPayload = {
        roomId: currentRoomId,
        name: roomMeta.name,
        queueMode: roomMeta.queueMode,
        ambience: 'club' as AmbienceType,
        currentTrackId: '',
        currentTitle: '',
        currentArtist: '',
        currentPlatform: 'youtube' as const,
        currentUrl: '',
        currentYoutubeId: '',
        currentThumbnail: '',
        currentRequestedBy: '',
        bandActiveCount: 4,
        bandImageUrl: '',
        bandMembers: DEFAULT_BAND_MEMBERS,
        isPlaying: false,
        startedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      let roomSnap;
      try {
        roomSnap = await getDoc(roomRef);
      } catch (err) {
        if (!cancelled) {
          handleActionError(
            err,
            OperationType.GET,
            `rooms/${currentRoomId}`,
            '클럽 공간 정보를 불러오는 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
          );
        }
        return;
      }

      if (cancelled) return;

      if (!roomSnap.exists()) {
        try {
          await setDoc(roomRef, initialRoomPayload);
        } catch (createErr) {
          try {
            const recheck = await getDoc(roomRef);
            if (!recheck.exists()) {
              throw createErr;
            }
          } catch (finalErr) {
            if (!cancelled) {
              handleActionError(
                finalErr,
                OperationType.CREATE,
                `rooms/${currentRoomId}`,
                '클럽 공간 생성이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.',
              );
            }
            return;
          }
        }
      } else {
        const d = roomSnap.data() as Record<string, unknown>;
        const keys = Object.keys(d);
        const hasValidRoomSchema =
          keys.length === 19 &&
          d.roomId === currentRoomId &&
          typeof d.name === 'string' &&
          d.name.length >= 1 &&
          typeof d.queueMode === 'string' &&
          (d.queueMode === 'votes' || d.queueMode === 'fifo') &&
          typeof d.ambience === 'string' &&
          (d.ambience === 'club' || d.ambience === 'encore' || d.ambience === 'chill') &&
          typeof d.currentTrackId === 'string' &&
          typeof d.currentTitle === 'string' &&
          typeof d.currentArtist === 'string' &&
          typeof d.currentPlatform === 'string' &&
          ['youtube', 'melon', 'soundcloud', 'spotify', 'other'].includes(d.currentPlatform) &&
          typeof d.currentUrl === 'string' &&
          typeof d.currentYoutubeId === 'string' &&
          typeof d.currentThumbnail === 'string' &&
          typeof d.currentRequestedBy === 'string' &&
          typeof d.bandActiveCount === 'number' &&
          typeof d.bandImageUrl === 'string' &&
          isValidBandMembersList(d.bandMembers) &&
          typeof d.isPlaying === 'boolean' &&
          Boolean(d.startedAt) &&
          Boolean(d.createdAt) &&
          Boolean(d.updatedAt);
        if (!hasValidRoomSchema) {
          try {
            await setDoc(roomRef, initialRoomPayload);
          } catch (err) {
            if (!cancelled) {
              handleActionError(
                err,
                OperationType.UPDATE,
                `rooms/${currentRoomId}`,
                '클럽 공간 동기화가 지연되고 있습니다. 잠시 후 다시 시도해 주세요.',
              );
            }
            return;
          }
        }
      }

      if (cancelled) return;

      const avatarRef = doc(db, 'rooms', currentRoomId, 'avatars', user.uid);
      const createFreshAvatar = async () => {
        const lookNow = savedAvatarLookRef.current;
        const freshNick =
          clampStr(
            lookNow?.nickname ||
              user.displayName ||
              user.email?.split('@')[0] ||
              '인디리스너',
            SCHEMA_LIMITS.NICKNAME_MAX,
          ) || '인디리스너';
        const colorPick =
          lookNow?.jacketColor ||
          JACKET_PALETTE[user.uid.charCodeAt(0) % JACKET_PALETTE.length]?.hex ||
          '#334155';
        const spawnX = clampCoord((Math.random() - 0.5) * 4.4);
        const spawnZ = clampCoord(1.8 + (Math.random() - 0.5) * 2.4);

        await setDoc(avatarRef, {
          uid: user.uid,
          roomId: currentRoomId,
          nickname: freshNick,
          jacketColor: colorPick,
          skinColor: lookNow?.skinColor || SKIN_PALETTE[1].hex,
          hatType: lookNow?.hatType || 'none',
          propType: lookNow?.propType || 'drink',
          hasGlasses: lookNow?.hasGlasses ?? false,
          hairStyle: lookNow?.hairStyle || 'short',
          hairColor: lookNow?.hairColor || '#3f2a1d',
          pantsColor: lookNow?.pantsColor || '#1e293b',
          x: spawnX,
          z: spawnZ,
          rotY: Math.PI,
          pose: 'idle',
          chatBubble: '',
          chatBubbleAt: serverTimestamp(),
          lastActiveAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      };

      try {
        const avSnap = await getDoc(avatarRef);
        if (cancelled) return;
        if (!avSnap.exists()) {
          await createFreshAvatar();
        } else {
          const data = avSnap.data() as Record<string, unknown>;
          const avKeys = Object.keys(data);
          const hasValidSchema =
            avKeys.length === 17 &&
            data.uid === user.uid &&
            data.roomId === currentRoomId &&
            typeof data.nickname === 'string' &&
            data.nickname.length >= 1 &&
            data.nickname.length <= SCHEMA_LIMITS.NICKNAME_MAX &&
            typeof data.jacketColor === 'string' &&
            SCHEMA_LIMITS.HEX_COLOR_REGEX.test(data.jacketColor) &&
            typeof data.skinColor === 'string' &&
            SCHEMA_LIMITS.HEX_COLOR_REGEX.test(data.skinColor) &&
            typeof data.hatType === 'string' &&
            ['none', 'beanie', 'cap', 'bucket', 'headphones'].includes(data.hatType) &&
            typeof data.propType === 'string' &&
            ['drink', 'beer', 'coffee', 'glowstick', 'none'].includes(data.propType) &&
            typeof data.hasGlasses === 'boolean' &&
            typeof data.x === 'number' &&
            data.x >= SCHEMA_LIMITS.COORD_MIN &&
            data.x <= SCHEMA_LIMITS.COORD_MAX &&
            typeof data.z === 'number' &&
            data.z >= SCHEMA_LIMITS.COORD_MIN &&
            data.z <= SCHEMA_LIMITS.COORD_MAX &&
            typeof data.rotY === 'number' &&
            data.rotY >= -7 &&
            data.rotY <= 7 &&
            typeof data.pose === 'string' &&
            ['idle', 'sit', 'vibe', 'drink'].includes(data.pose) &&
            typeof data.chatBubble === 'string' &&
            data.chatBubble.length <= SCHEMA_LIMITS.CHAT_BUBBLE_MAX &&
            Boolean(data.chatBubbleAt) &&
            Boolean(data.lastActiveAt) &&
            Boolean(data.createdAt) &&
            Boolean(data.updatedAt);

          if (hasValidSchema) {
            try {
              await updateDoc(avatarRef, {
                lastActiveAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch {
              await createFreshAvatar();
            }
          } else {
            await createFreshAvatar();
          }
        }
        if (!cancelled) {
          setBootstrappedRoomId(currentRoomId);
          setSyncNotice('');
        }
      } catch (err) {
        if (!cancelled) {
          handleActionError(
            err,
            OperationType.WRITE,
            `rooms/${currentRoomId}/avatars/${user.uid}`,
            '캐릭터 입장 동기화에 실패했습니다. 잠시 후 다시 시도해 주세요.',
          );
        }
      }
    };

    void bootstrapRoomAndAvatar();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, currentRoomId, handleActionError]);

  // Real-time listeners for the active room (attached after room & avatar bootstrap)
  useEffect(() => {
    if (!authReady || !user || bootstrappedRoomId !== currentRoomId) {
      setRoom(null);
      setAvatars([]);
      setQueue([]);
      setMessages([]);
      return;
    }

    const roomPath = `rooms/${currentRoomId}`;
    const unsubRoom = onSnapshot(
      doc(db, 'rooms', currentRoomId),
      (snap) => {
        if (snap.exists()) {
          setRoom(snap.data() as RoomState);
        }
      },
      (err) =>
        handleActionError(
          err,
          OperationType.GET,
          roomPath,
          '무대 실시간 동기화가 일시 중단되었습니다.',
        ),
    );

    const avatarsPath = `rooms/${currentRoomId}/avatars`;
    const avatarsQuery = query(
      collection(db, 'rooms', currentRoomId, 'avatars'),
      where('roomId', '==', currentRoomId),
    );
    const unsubAvatars = onSnapshot(
      avatarsQuery,
      (snap) => {
        const now = Date.now();
        const activeList: AvatarState[] = [];
        snap.forEach((docSnap) => {
          const av = docSnap.data() as AvatarState;
          if (av.uid === user.uid) {
            savedAvatarLookRef.current = defaultLook({
              ...(savedAvatarLookRef.current || {}),
              nickname: av.nickname,
              jacketColor: av.jacketColor,
              skinColor: av.skinColor,
              hatType: av.hatType,
              propType: av.propType,
              hasGlasses: av.hasGlasses,
              ...(av.hairStyle ? { hairStyle: av.hairStyle } : {}),
              ...(av.hairColor ? { hairColor: av.hairColor } : {}),
              ...(av.pantsColor ? { pantsColor: av.pantsColor } : {}),
            });
          }
          const lastMs =
            av.lastActiveAt && typeof av.lastActiveAt.toMillis === 'function'
              ? av.lastActiveAt.toMillis()
              : now;
          if (av.uid === user.uid || now - lastMs < 20 * 60 * 1000) {
            activeList.push(av);
          }
        });
        setAvatars(activeList);
      },
      (err) =>
        handleActionError(
          err,
          OperationType.LIST,
          avatarsPath,
          '관객 캐릭터 목록 동기화가 일시 중단되었습니다.',
        ),
    );

    const queuePath = `rooms/${currentRoomId}/queue`;
    const queueQuery = query(
      collection(db, 'rooms', currentRoomId, 'queue'),
      where('roomId', '==', currentRoomId),
    );
    const roomMeta = CLUB_ROOMS.find((r) => r.id === currentRoomId) || CLUB_ROOMS[0];
    const unsubQueue = onSnapshot(
      queueQuery,
      (snap) => {
        const list: TrackRequest[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as TrackRequest);
        });
        list.sort((a, b) => {
          // TOP 리스트: 추천 많은 순, 같으면 먼저 올린 순
          if (b.votes !== a.votes) return b.votes - a.votes;
          const ta =
            a.createdAt && typeof a.createdAt.toMillis === 'function'
              ? a.createdAt.toMillis()
              : 0;
          const tb =
            b.createdAt && typeof b.createdAt.toMillis === 'function'
              ? b.createdAt.toMillis()
              : 0;
          return ta - tb;
        });
        setQueue(list);
      },
      (err) =>
        handleActionError(
          err,
          OperationType.LIST,
          queuePath,
          '신청곡 대기열 동기화가 일시 중단되었습니다.',
        ),
    );

    const msgPath = `rooms/${currentRoomId}/messages`;
    const msgQuery = query(
      collection(db, 'rooms', currentRoomId, 'messages'),
      where('roomId', '==', currentRoomId),
    );
    const unsubMessages = onSnapshot(
      msgQuery,
      (snap) => {
        const list: ChatMessage[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as ChatMessage);
        });
        list.sort((a, b) => {
          const ta =
            a.createdAt && typeof a.createdAt.toMillis === 'function'
              ? a.createdAt.toMillis()
              : 0;
          const tb =
            b.createdAt && typeof b.createdAt.toMillis === 'function'
              ? b.createdAt.toMillis()
              : 0;
          return ta - tb;
        });
        setMessages(list.slice(-60));
      },
      (err) =>
        handleActionError(
          err,
          OperationType.LIST,
          msgPath,
          '채팅 동기화가 일시 중단되었습니다.',
        ),
    );

    const heartbeat = window.setInterval(() => {
      const avRef = doc(db, 'rooms', currentRoomId, 'avatars', user.uid);
      void updateDoc(avRef, {
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }, 60000);

    return () => {
      unsubRoom();
      unsubAvatars();
      unsubQueue();
      unsubMessages();
      window.clearInterval(heartbeat);
    };
  }, [authReady, user, currentRoomId, bootstrappedRoomId, handleActionError]);

  const syncedMyAvatar = useMemo(
    () =>
      user && bootstrappedRoomId === currentRoomId
        ? avatars.find((a) => a.uid === user.uid && a.roomId === currentRoomId) || null
        : null,
    [avatars, user, bootstrappedRoomId, currentRoomId],
  );

  const myAvatar = useMemo(
    () => (user ? syncedMyAvatar || localAvatar : guestAvatar),
    [user, syncedMyAvatar, localAvatar, guestAvatar],
  );

  const effectiveAvatars = useMemo(() => {
    if (!user) return [guestAvatar];
    const hasMeInList = avatars.some((a) => a.uid === user.uid && a.roomId === currentRoomId);
    if (hasMeInList) return avatars;
    return localAvatar ? [...avatars, localAvatar] : avatars;
  }, [user, guestAvatar, avatars, currentRoomId, localAvatar]);

  const handleEnterClub = async (e?: React.FormEvent) => {
    unlockAudio();
    e?.preventDefault();
    const nick = clampStr(nickInput, SCHEMA_LIMITS.NICKNAME_MAX);
    if (!nick) {
      setAuthError('닉네임을 입력해 주세요.');
      return;
    }
    setAuthError('');
    setAuthLoading(true);
    savedAvatarLookRef.current = { ...entryLook, nickname: nick };
    saveLook({ ...entryLook, nickname: nick });
    try {
      const cred = await signInAnonymously(auth);
      try {
        await updateProfile(cred.user, { displayName: nick });
      } catch {
        // 닉네임은 캐릭터 문서에 저장되므로 프로필 저장 실패는 무시
      }
      setActiveDrawer('queue'); // 들어오면 TOP 리스트부터
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? `입장에 실패했어요: ${err.message}`
          : '입장에 실패했어요. 잠시 후 다시 시도해 주세요.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    setActiveDrawer('none');
    setCharModalOpen(false);
    if (user) {
      try {
        await deleteDoc(doc(db, 'rooms', currentRoomId, 'avatars', user.uid));
      } catch {
        // Ignore cleanup errors on sign-out
      }
    }
    await signOut(auth);
  };

  const handleSwitchRoom = async (nextRoomId: RoomId) => {
    if (nextRoomId === currentRoomId) return;
    const prevRoomId = currentRoomId;
    setBootstrappedRoomId(null);
    setRoom(null);
    setAvatars([]);
    setQueue([]);
    setMessages([]);
    if (user) {
      try {
        await deleteDoc(doc(db, 'rooms', prevRoomId, 'avatars', user.uid));
      } catch {
        // Ignore if not yet created
      }
    }
    setCurrentRoomId(nextRoomId);
  };

  const handleLocalMove = useCallback(
    (x: number, z: number, rotY: number) => {
      const nextX = clampCoord(x);
      const nextZ = clampCoord(z);
      const nextRotY = Math.max(-7, Math.min(7, Number(rotY.toFixed(2))));

      if (!user) {
        setGuestAvatar((prev) => ({
          ...prev,
          x: nextX,
          z: nextZ,
          rotY: nextRotY,
          // 제자리에서 고개만 돌릴 땐 앉은 채로 유지
          pose: prev.pose === 'sit' && Math.hypot(prev.x - nextX, prev.z - nextZ) > 0.05 ? 'idle' : prev.pose,
        }));
        return;
      }

      const movedAway = myAvatar ? Math.hypot(myAvatar.x - nextX, myAvatar.z - nextZ) > 0.05 : true;
      const nextPose: PoseType =
        myAvatar?.pose === 'sit' && movedAway ? 'idle' : myAvatar?.pose || 'idle';
      setLocalAvatar((prev) =>
        prev
          ? { ...prev, x: nextX, z: nextZ, rotY: nextRotY, pose: nextPose }
          : prev,
      );

      if (bootstrappedRoomId !== currentRoomId || !syncedMyAvatar) return;
      const avRef = doc(db, 'rooms', currentRoomId, 'avatars', user.uid);
      void updateDoc(avRef, {
        x: nextX,
        z: nextZ,
        rotY: nextRotY,
        pose: nextPose,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        if (isPermissionError(err)) {
          triggerFatalError(
            err,
            OperationType.UPDATE,
            `rooms/${currentRoomId}/avatars/${user.uid}`,
          );
        }
      });
    },
    [user, bootstrappedRoomId, currentRoomId, myAvatar, syncedMyAvatar, triggerFatalError],
  );

  const handleBarDrink = useCallback(
    (x: number, z: number, rotY: number) => {
      const nextX = clampCoord(x);
      const nextZ = clampCoord(z);
      const nextRotY = Math.max(-7, Math.min(7, Number(rotY.toFixed(2))));

      if (!user) {
        setGuestAvatar((prev) => ({
          ...prev,
          x: nextX,
          z: nextZ,
          rotY: nextRotY,
          pose: 'drink',
        }));
        return;
      }

      setLocalAvatar((prev) =>
        prev
          ? { ...prev, x: nextX, z: nextZ, rotY: nextRotY, pose: 'drink' }
          : prev,
      );

      if (bootstrappedRoomId !== currentRoomId || !syncedMyAvatar) return;
      const avRef = doc(db, 'rooms', currentRoomId, 'avatars', user.uid);
      void updateDoc(avRef, {
        x: nextX,
        z: nextZ,
        rotY: nextRotY,
        pose: 'drink',
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        if (isPermissionError(err)) {
          triggerFatalError(
            err,
            OperationType.UPDATE,
            `rooms/${currentRoomId}/avatars/${user.uid}`,
          );
        }
      });
    },
    [user, bootstrappedRoomId, currentRoomId, syncedMyAvatar, triggerFatalError],
  );

  const handleSeat = useCallback(
    (x: number, z: number, rotY: number) => {
      const nextX = clampCoord(x);
      const nextZ = clampCoord(z);
      const nextRotY = Math.max(-7, Math.min(7, Number(rotY.toFixed(2))));

      if (!user) {
        setGuestAvatar((prev) => ({
          ...prev,
          x: nextX,
          z: nextZ,
          rotY: nextRotY,
          pose: 'sit',
        }));
        return;
      }

      setLocalAvatar((prev) =>
        prev
          ? { ...prev, x: nextX, z: nextZ, rotY: nextRotY, pose: 'sit' }
          : prev,
      );

      if (bootstrappedRoomId !== currentRoomId || !syncedMyAvatar) return;
      const avRef = doc(db, 'rooms', currentRoomId, 'avatars', user.uid);
      void updateDoc(avRef, {
        x: nextX,
        z: nextZ,
        rotY: nextRotY,
        pose: 'sit',
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        if (isPermissionError(err)) {
          triggerFatalError(
            err,
            OperationType.UPDATE,
            `rooms/${currentRoomId}/avatars/${user.uid}`,
          );
        }
      });
    },
    [user, bootstrappedRoomId, currentRoomId, syncedMyAvatar, triggerFatalError],
  );

  const handleSetPose = async (pose: PoseType) => {
    if (!user) return;
    setLocalAvatar((prev) => (prev ? { ...prev, pose } : prev));
    if (!syncedMyAvatar || bootstrappedRoomId !== currentRoomId) return;
    const avRef = doc(db, 'rooms', currentRoomId, 'avatars', user.uid);
    try {
      await updateDoc(avRef, {
        x: syncedMyAvatar.x,
        z: syncedMyAvatar.z,
        rotY: syncedMyAvatar.rotY,
        pose,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleActionError(
        err,
        OperationType.UPDATE,
        `rooms/${currentRoomId}/avatars/${user.uid}`,
        '모션 변경에 실패했습니다. 잠시 후 다시 시도해 주세요.',
      );
    }
  };

  const handleSaveCharacter = async (updates: AvatarLook) => {
    if (!user) return;
    const cleanLook = {
      nickname: clampStr(updates.nickname, SCHEMA_LIMITS.NICKNAME_MAX) || '인디리스너',
      jacketColor: sanitizeHexColor(updates.jacketColor, '#334155'),
      skinColor: sanitizeHexColor(updates.skinColor, '#e5b899'),
      hatType: updates.hatType,
      propType: updates.propType,
      hasGlasses: updates.hasGlasses,
      hairStyle: updates.hairStyle,
      hairColor: sanitizeHexColor(updates.hairColor, '#3f2a1d'),
      pantsColor: sanitizeHexColor(updates.pantsColor, '#1e293b'),
    };
    savedAvatarLookRef.current = cleanLook;
    saveLook(cleanLook);
    setLocalAvatar((prev) => (prev ? { ...prev, ...cleanLook } : prev));

    if (!syncedMyAvatar || bootstrappedRoomId !== currentRoomId) return;
    const avRef = doc(db, 'rooms', currentRoomId, 'avatars', user.uid);
    try {
      await updateDoc(avRef, {
        ...cleanLook,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleActionError(
        err,
        OperationType.UPDATE,
        `rooms/${currentRoomId}/avatars/${user.uid}`,
        '캐릭터 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.',
      );
    }
  };

  const handleChangeAmbience = async (nextAmbience: AmbienceType) => {
    setAmbienceMenuOpen(false);
    if (!user) {
      setGuestAmbience(nextAmbience);
      return;
    }
    if (bootstrappedRoomId !== currentRoomId) return;
    const roomRef = doc(db, 'rooms', currentRoomId);
    try {
      await updateDoc(roomRef, {
        ambience: nextAmbience,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleActionError(
        err,
        OperationType.UPDATE,
        `rooms/${currentRoomId}`,
        '조명 변경에 실패했습니다.',
      );
    }
  };

  const handlePlayTrack = useCallback(
    async (track: TrackRequest) => {
      if (!user || bootstrappedRoomId !== currentRoomId) return;
      if (room?.currentTrackId === track.id && room?.isPlaying) return;

      const batch = writeBatch(db);
      const roomRef = doc(db, 'rooms', currentRoomId);

      if (room?.currentTrackId && room.currentTrackId !== track.id) {
        const prevTrack = queue.find((t) => t.id === room.currentTrackId);
        if (prevTrack && prevTrack.status === 'playing') {
          batch.update(doc(db, 'rooms', currentRoomId, 'queue', prevTrack.id), {
            status: 'played',
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (track.status === 'queued') {
        batch.update(doc(db, 'rooms', currentRoomId, 'queue', track.id), {
          status: 'playing',
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(roomRef, {
        currentTrackId: track.id,
        currentTitle: clampStr(track.title, SCHEMA_LIMITS.TITLE_MAX) || '무제',
        currentArtist: clampStr(track.artist, SCHEMA_LIMITS.ARTIST_MAX) || '인디 아티스트',
        currentPlatform: ['youtube', 'melon', 'soundcloud', 'spotify', 'other'].includes(track.platform)
          ? track.platform
          : 'other',
        currentUrl: sanitizeOptionalHttpUrl(track.url),
        currentYoutubeId: clampStr(track.youtubeId, SCHEMA_LIMITS.YOUTUBE_ID_MAX),
        currentThumbnail: sanitizeOptionalHttpUrl(track.thumbnail),
        currentRequestedBy: clampStr(track.requesterName, 40) || '인디리스너',
        bandActiveCount: Math.max(1, Math.min(4, Math.round(track.bandActiveCount || 4))),
        bandImageUrl: sanitizeOptionalHttpUrl(track.bandImageUrl),
        bandMembers: sanitizeBandMembers(track.bandMembers),
        isPlaying: true,
        startedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleActionError(
          err,
          OperationType.WRITE,
          `rooms/${currentRoomId}`,
          '곡 재생 전환에 실패했습니다. 이미 다른 사용자가 곡을 바꿨을 수 있습니다.',
        );
      }
    },
    [user, bootstrappedRoomId, currentRoomId, room?.currentTrackId, room?.isPlaying, queue, handleActionError],
  );

  const handleSubmitTrack = async (payload: {
    title: string;
    artist: string;
    url: string;
    companionYoutubeUrl: string;
    note: string;
    lineup: number;
    promoStage?: boolean;
  }) => {
    if (!user || bootstrappedRoomId !== currentRoomId) return;
    const parsed = await resolveMusicLinkMetadata(payload.url, payload.companionYoutubeUrl);
    const bandAnalysis = await analyzeBandCharacters({
      artist: payload.artist,
      title: payload.title,
      thumbnailUrl: parsed.thumbnail,
    });

    const trackId = generateDocId('trk');
    const requesterName = clampStr(
      myAvatar?.nickname || user.displayName || '인디리스너',
      SCHEMA_LIMITS.REQUESTER_NAME_MAX,
    );

    const safeTrackUrl =
      sanitizeOptionalHttpUrl(parsed.normalizedUrl) ||
      sanitizeOptionalHttpUrl(
        /^https?:\/\//i.test(payload.url.trim())
          ? payload.url.trim()
          : `https://${payload.url.trim()}`,
      );
    if (!safeTrackUrl) {
      throw new Error('올바른 https:// 음악 링크를 입력해 주세요.');
    }

    const newTrack: Omit<TrackRequest, 'createdAt' | 'updatedAt'> = {
      id: trackId,
      roomId: currentRoomId,
      title: clampStr(payload.title, SCHEMA_LIMITS.TITLE_MAX) || '무제',
      artist: clampStr(payload.artist, SCHEMA_LIMITS.ARTIST_MAX) || '인디 아티스트',
      platform: parsed.platform,
      url: safeTrackUrl,
      youtubeId: clampStr(parsed.youtubeId, SCHEMA_LIMITS.YOUTUBE_ID_MAX),
      thumbnail: sanitizeOptionalHttpUrl(parsed.thumbnail),
      note: clampStr(payload.note, SCHEMA_LIMITS.NOTE_MAX),
      bandActiveCount: Math.max(1, Math.min(4, Math.round(payload.lineup || bandAnalysis.activeCount || 1))),
      bandImageUrl: sanitizeOptionalHttpUrl(bandAnalysis.foundImageUrl),
      bandMembers: bandAnalysis.members,
      requesterUid: user.uid,
      requesterName: requesterName || '인디리스너',
      promoStage: Boolean(payload.promoStage),
      status: 'queued',
      votes: 1,
    };

    const trackRef = doc(db, 'rooms', currentRoomId, 'queue', trackId);
    try {
      await setDoc(trackRef, {
        ...newTrack,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (!room?.currentTrackId || !room.isPlaying) {
        await handlePlayTrack({
          ...newTrack,
          createdAt: null,
          updatedAt: null,
        });
      }
    } catch (err) {
      handleActionError(
        err,
        OperationType.CREATE,
        `rooms/${currentRoomId}/queue/${trackId}`,
        '신청곡 등록에 실패했습니다. 입력 내용을 확인해 주세요.',
      );
    }
  };

  const handleUpvoteTrack = async (track: TrackRequest) => {
    if (!user || bootstrappedRoomId !== currentRoomId) return;
    if (track.votes >= 10000) return;
    const trackRef = doc(db, 'rooms', currentRoomId, 'queue', track.id);
    try {
      await updateDoc(trackRef, {
        votes: increment(1),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleActionError(
        err,
        OperationType.UPDATE,
        `rooms/${currentRoomId}/queue/${track.id}`,
        '추천 처리에 실패했습니다.',
      );
    }
  };

  const handleDeleteTrack = async (track: TrackRequest) => {
    if (!user || bootstrappedRoomId !== currentRoomId || track.requesterUid !== user.uid) return;
    const trackRef = doc(db, 'rooms', currentRoomId, 'queue', track.id);
    try {
      await deleteDoc(trackRef);
    } catch (err) {
      handleActionError(
        err,
        OperationType.DELETE,
        `rooms/${currentRoomId}/queue/${track.id}`,
        '신청곡 취소에 실패했습니다.',
      );
    }
  };

  const handleTogglePlayPause = async () => {
    if (!user || bootstrappedRoomId !== currentRoomId || !room || !room.currentTrackId) return;
    const roomRef = doc(db, 'rooms', currentRoomId);
    try {
      await updateDoc(roomRef, {
        isPlaying: !room.isPlaying,
        startedAt: !room.isPlaying ? serverTimestamp() : room.startedAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleActionError(
        err,
        OperationType.UPDATE,
        `rooms/${currentRoomId}`,
        '재생 상태 변경에 실패했습니다.',
      );
    }
  };

  const handleSkipNext = useCallback(async () => {
    if (!user || bootstrappedRoomId !== currentRoomId || !room) return;
    // TOP 리스트 순위대로 다음 곡 (끝나면 1위부터 다시)
    if (queue.length > 0) {
      const idx = queue.findIndex((t) => t.id === room.currentTrackId);
      const nextQueued = queue[(idx + 1) % queue.length];
      if (nextQueued.id === room.currentTrackId) {
        try {
          await updateDoc(doc(db, 'rooms', currentRoomId), { startedAt: serverTimestamp(), isPlaying: true, updatedAt: serverTimestamp() });
        } catch {
          // ignore
        }
        return;
      }
      await handlePlayTrack(nextQueued);
      return;
    }

    const batch = writeBatch(db);
    if (room.currentTrackId) {
      const curr = queue.find((t) => t.id === room.currentTrackId);
      if (curr && curr.status === 'playing') {
        batch.update(doc(db, 'rooms', currentRoomId, 'queue', curr.id), {
          status: 'played',
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.update(doc(db, 'rooms', currentRoomId), {
      currentTrackId: '',
      currentTitle: '',
      currentArtist: '',
      currentPlatform: 'youtube',
      currentUrl: '',
      currentYoutubeId: '',
      currentThumbnail: '',
      currentRequestedBy: '',
      bandActiveCount: 4,
      bandImageUrl: '',
      bandMembers: DEFAULT_BAND_MEMBERS,
      isPlaying: false,
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (err) {
      handleActionError(
        err,
        OperationType.WRITE,
        `rooms/${currentRoomId}`,
        '다음 곡 전환에 실패했습니다.',
      );
    }
  }, [user, bootstrappedRoomId, room, currentRoomId, queue, handlePlayTrack, handleActionError]);

  skipNextRef.current = () => void handleSkipNext();

  const handleSendMessage = async (text: string) => {
    if (!user || bootstrappedRoomId !== currentRoomId) return;
    const cleanText = clampStr(text, SCHEMA_LIMITS.CHAT_MESSAGE_MAX);
    if (!cleanText) return;
    const msgId = generateDocId('msg');
    const nick = clampStr(
      myAvatar?.nickname || user.displayName || '인디리스너',
      SCHEMA_LIMITS.NICKNAME_MAX,
    );

    try {
      await setDoc(doc(db, 'rooms', currentRoomId, 'messages', msgId), {
        id: msgId,
        roomId: currentRoomId,
        uid: user.uid,
        nickname: nick || '인디리스너',
        text: cleanText,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleActionError(
        err,
        OperationType.CREATE,
        `rooms/${currentRoomId}/messages/${msgId}`,
        '메시지 전송에 실패했습니다.',
      );
      return;
    }

    if (syncedMyAvatar) {
      try {
        await updateDoc(doc(db, 'rooms', currentRoomId, 'avatars', user.uid), {
          chatBubble: clampStr(cleanText, SCHEMA_LIMITS.CHAT_BUBBLE_MAX),
          chatBubbleAt: serverTimestamp(),
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleActionError(
          err,
          OperationType.UPDATE,
          `rooms/${currentRoomId}/avatars/${user.uid}`,
          '말풍선 표시에 실패했습니다.',
        );
      }
    }
  };


  const nearbyAvatar = useMemo(() => {
    if (!user || !myAvatar) return null;
    let best: AvatarState | null = null;
    let bestD = 4.5;
    for (const a of avatars) {
      if (a.uid === user.uid) continue;
      const d = Math.hypot(a.x - myAvatar.x, a.z - myAvatar.z);
      if (d < bestD) {
        best = a;
        bestD = d;
      }
    }
    return best;
  }, [avatars, user, myAvatar]);

  // ---------- 에어팟 ----------
  const [earOn, setEarOn] = useState(false);
  const [ear, setEar] = useState<EarTrack | null>(null);
  const [shareWith, setShareWith] = useState(''); // 같이 듣는 상대 uid
  const [sharedFromOther, setSharedFromOther] = useState(false);
  const [recommendedEar, setRecommendedEar] = useState(false);
  const [shareInvite, setShareInvite] = useState<{ uid: string; nickname: string; title: string; artist: string } | null>(null);
  const handledShareRef = useRef<Set<string>>(new Set());
  const lastEarPushRef = useRef('');

  const pushEar = useCallback(
    async (fields: Partial<AvatarState>) => {
      if (!user) return;
      setLocalAvatar((prev) => (prev ? { ...prev, ...fields } : prev));
      if (bootstrappedRoomId !== currentRoomId) return;
      try {
        await updateDoc(doc(db, 'rooms', currentRoomId, 'avatars', user.uid), {
          ...fields,
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('airpods sync failed', err);
      }
    },
    [user, bootstrappedRoomId, currentRoomId],
  );

  const earFields = (t: EarTrack | null, buds: number, withUid: string): Partial<AvatarState> => ({
    earbuds: buds,
    earTitle: t ? clampStr(t.title, SCHEMA_LIMITS.TITLE_MAX) : '',
    earArtist: t ? clampStr(t.artist, SCHEMA_LIMITS.ARTIST_MAX) : '',
    earUrl: t ? t.url : '',
    earYt: t ? t.youtubeId : '',
    earHl: t ? t.hl : 0,
    earStart: t ? t.startMs : 0,
    shareWith: withUid,
  });

  const startEar = (t: EarTrack | null) => {
    unlockAudio();
    if (!earOn) playPodIn();
    setEarOn(true);
    setEar(t);
    setShareWith('');
    setSharedFromOther(false);
    setRecommendedEar(false);
    void pushEar({ ...earFields(t, 2, ''), shareTo: '', shareAt: 0 });
  };

  const handleListenAlone = (track: TrackRequest) => {
    startEar({
      id: track.id,
      title: track.title,
      artist: track.artist,
      url: track.url,
      youtubeId: track.youtubeId,
      hl: readHighlight(track.url),
      startMs: Date.now(),
    });
    setActiveDrawer('none');
  };

  const handleListenLink = async (url: string) => {
    if (!isValidSafeHttpUrl(/^https?:\/\//i.test(url) ? url : `https://${url}`)) {
      throw new Error('https:// 로 시작하는 음악 링크를 붙여 넣어 주세요.');
    }
    const meta = await resolveMusicLinkMetadata(url);
    const split = meta.suggestedTitle ? splitTrackTitle(meta.suggestedTitle, meta.suggestedArtist) : null;
    const t: EarTrack = {
      id: `link_${Date.now()}`,
      title: split?.title || '링크로 듣는 곡',
      artist: split?.artist || getPlatformLabel(meta.platform),
      url: meta.normalizedUrl || url,
      youtubeId: meta.youtubeId,
      hl: readHighlight(url),
      startMs: Date.now(),
    };
    if (!t.youtubeId) window.open(t.url, '_blank', 'noopener');
    startEar(t);
  };

  const handleRemoveEar = () => {
    playPodOut();
    setEarOn(false);
    setEar(null);
    setShareWith('');
    setSharedFromOther(false);
    void pushEar({ ...earFields(null, 0, ''), shareTo: '', shareAt: 0 });
  };

  const handleShareEar = () => {
    if (!ear) {
      setSyncNotice('먼저 에어팟으로 들을 곡을 골라주세요.');
      return;
    }
    if (!nearbyAvatar) {
      setSyncNotice('나눠 낄 사람이 옆에 없어요. 다른 사람 가까이 가보세요.');
      return;
    }
    void pushEar({ shareTo: nearbyAvatar.uid, shareAt: Date.now() });
    setSyncNotice(`${nearbyAvatar.nickname}님에게 에어팟 한쪽을 건넸어요 🎧`);
  };

  // 누가 나에게 에어팟 한쪽을 건네면 알림
  useEffect(() => {
    if (!user) return;
    const now = Date.now();
    for (const a of avatars) {
      if (a.uid === user.uid || a.shareTo !== user.uid || !a.shareAt || !a.earTitle) continue;
      if (now - a.shareAt > 20000) continue;
      const key = `${a.uid}:${a.shareAt}`;
      if (handledShareRef.current.has(key)) continue;
      handledShareRef.current.add(key);
      setShareInvite({ uid: a.uid, nickname: a.nickname, title: a.earTitle, artist: a.earArtist || '' });
    }
  }, [avatars, user]);

  useEffect(() => {
    if (!shareInvite) return;
    const id = window.setTimeout(() => setShareInvite(null), 20000);
    return () => window.clearTimeout(id);
  }, [shareInvite]);

  const acceptShare = () => {
    if (!shareInvite) return;
    const a = avatars.find((x) => x.uid === shareInvite.uid);
    setShareInvite(null);
    if (!a || !a.earTitle) return;
    unlockAudio();
    playShareAccept();
    const t: EarTrack = {
      id: `shared_${a.uid}`,
      title: a.earTitle,
      artist: a.earArtist || '',
      url: a.earUrl || '',
      youtubeId: a.earYt || '',
      hl: a.earHl || 0,
      startMs: a.earStart || Date.now(),
    };
    setEarOn(true);
    setEar(t);
    setShareWith(a.uid);
    setSharedFromOther(true);
    setRecommendedEar(false);
    void pushEar({ ...earFields(t, 1, a.uid), shareTo: '', shareAt: 0 });
  };

  // 같이 듣는 상대 따라가기 / 상대가 내 에어팟을 받았는지 반영
  useEffect(() => {
    if (!user || !earOn) return;
    if (sharedFromOther && shareWith) {
      const p = avatars.find((a) => a.uid === shareWith);
      if (!p || !p.earbuds) {
        setSyncNotice(p ? `${p.nickname}님이 에어팟을 뺐어요.` : '같이 듣던 사람이 나갔어요.');
        handleRemoveEar();
        return;
      }
      if (p.earStart && ear && p.earStart !== ear.startMs) {
        const t: EarTrack = {
          id: `shared_${p.uid}`,
          title: p.earTitle || '',
          artist: p.earArtist || '',
          url: p.earUrl || '',
          youtubeId: p.earYt || '',
          hl: p.earHl || 0,
          startMs: p.earStart,
        };
        setEar(t);
        setRecommendedEar(false);
        void pushEar(earFields(t, 1, p.uid));
      }
      return;
    }
    // 내가 건넨 쪽: 나와 같이 듣는 사람이 있으면 한쪽만
    const partner = avatars.find((a) => a.uid !== user.uid && a.shareWith === user.uid && a.earbuds);
    const want = partner ? partner.uid : '';
    if (want !== shareWith) setShareWith(want);
    const key = `${want}|${ear?.startMs || 0}`;
    if (lastEarPushRef.current !== key) {
      lastEarPushRef.current = key;
      void pushEar(earFields(ear, want ? 1 : 2, want));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avatars, user, earOn, ear, sharedFromOther, shareWith]);

  const handleRecommendEar = async () => {
    if (!ear || recommendedEar) return;
    setRecommendedEar(true);
    const existing = queue.find((t) => t.url === ear.url || (ear.youtubeId && t.youtubeId === ear.youtubeId));
    try {
      if (existing) await handleUpvoteTrack(existing);
      else {
        const from = avatars.find((a) => a.uid === shareWith)?.nickname || '';
        await handleSubmitTrack({
          title: ear.title,
          artist: ear.artist,
          url: ear.url,
          companionYoutubeUrl: '',
          note: from ? `${from}님이 에어팟으로 들려준 곡` : '',
          lineup: 0,
        });
      }
      setSyncNotice('TOP 리스트에 추천했어요 👍');
    } catch {
      setRecommendedEar(false);
    }
  };

  const partnerName = shareWith ? avatars.find((a) => a.uid === shareWith)?.nickname || '' : '';

  // 한 곡은 playSeconds 초만 연주하고 다음 곡으로.
  // 유튜브는 광고가 끝나고 실제 곡이 흐른 시간(contentSec)으로 세고, 플레이어가 없으면 시계로 셈
  const startedAtMs =
    room?.startedAt && typeof room.startedAt.toMillis === 'function' ? room.startedAt.toMillis() : 0;
  const skippedForRef = useRef('');
  useEffect(() => {
    setContentSec(0);
  }, [room?.currentTrackId, startedAtMs]);
  const isLeader = Boolean(user) && [...avatars.map((a) => a.uid)].sort()[0] === user?.uid;
  const advanceOnce = useCallback(() => {
    const key = `${room?.currentTrackId}:${startedAtMs}`;
    if (skippedForRef.current === key) return;
    skippedForRef.current = key;
    skipNextRef.current();
  }, [room?.currentTrackId, startedAtMs]);
  // 실제 곡 시간 기준
  useEffect(() => {
    if (!room?.isPlaying || !room.currentTrackId) return;
    if (contentSec >= playSeconds + (isLeader ? 0 : 6)) advanceOnce();
  }, [contentSec, playSeconds, isLeader, room?.isPlaying, room?.currentTrackId, advanceOnce]);
  // 안전장치: 플레이어 신호가 없을 때(유튜브가 아니거나 막힌 경우) 시계 기준
  useEffect(() => {
    if (!user || !room?.isPlaying || !room.currentTrackId || bootstrappedRoomId !== currentRoomId) return;
    const started = startedAtMs || Date.now();
    const adGrace = room.currentYoutubeId ? 45 : 0;
    const wait =
      Math.max(0, started + (playSeconds + adGrace) * 1000 - Date.now()) + (isLeader ? 300 : 4000 + Math.random() * 3000);
    const id = window.setTimeout(advanceOnce, wait);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, room?.isPlaying, room?.currentTrackId, startedAtMs, bootstrappedRoomId, currentRoomId, isLeader]);

  // 스피커가 비어 있고 리스트에 곡이 있으면 1위부터 틀기
  useEffect(() => {
    if (!user || !room || bootstrappedRoomId !== currentRoomId) return;
    if (room.currentTrackId || queue.length === 0) return;
    const leader = [...avatars.map((a) => a.uid)].sort()[0] === user.uid;
    const id = window.setTimeout(() => void handlePlayTrack(queue[0]), leader ? 800 : 5000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, room?.currentTrackId, queue.length, bootstrappedRoomId, currentRoomId]);

  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);
  const playElapsed = room?.isPlaying
    ? Math.min(PLAY_SECONDS, contentSec > 0 ? contentSec : startedAtMs ? (nowTick - startedAtMs) / 1000 : 0)
    : 0;

  const handleQuickChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickChat.trim()) return;
    const text = quickChat;
    setQuickChat('');
    await handleSendMessage(text);
  };

  const currentAmbience = user ? room?.ambience || 'club' : guestAmbience;
  const queuedCount = queue.length;
  // 홍보 무대: 지금 곡이 '홍보 무대' 로 올라왔고 올린 사람이 클럽에 있으면 그 사람이 무대에 섬
  const currentTrack = room?.currentTrackId ? queue.find((t) => t.id === room.currentTrackId) : undefined;
  const stagePerformer =
    currentTrack?.promoStage && room?.isPlaying ? avatars.find((a) => a.uid === currentTrack.requesterUid) : undefined;
  const iAmOnStage = Boolean(user && stagePerformer?.uid === user.uid);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#090b12] text-slate-100">
      {/* 3D Indie Live Club Viewport */}
      <ClubScene
        roomId={currentRoomId}
        avatars={effectiveAvatars}
        currentUid={user?.uid || '__guest__'}
        ambience={currentAmbience}
        isPlaying={Boolean(room?.isPlaying)}
        cameraMode={cameraMode}
        roomName={activeRoomMeta.name}
        queueMode={activeRoomMeta.queueMode}
        currentTitle={room?.currentTitle || ''}
        currentArtist={room?.currentArtist || ''}
        queue={queue}
        bandMembers={room?.bandMembers || DEFAULT_BAND_MEMBERS}
        bandActiveCount={room?.bandActiveCount || 4}
        onLocalMove={handleLocalMove}
        onBarDrink={handleBarDrink}
        onSeat={handleSeat}
        sitRequest={sitRequest}
        artistImageUrl={room?.bandImageUrl || ''}
        stagePerformerUid={stagePerformer?.uid || ''}
        stagePerformerName={stagePerformer?.nickname || ''}
        stageNote={stagePerformer ? currentTrack?.note || '' : ''}
      />

      {iAmOnStage && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-30 px-4 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-sm font-semibold shadow-xl text-center">
          🎤 지금 무대 위예요! 아래 말풍선 칸에 쓰면 관객에게 크게 보여요
        </div>
      )}

      {/* Always-accessible 3rd / 1st Person View Switcher */}
      <div className="fixed right-4 top-16 z-20 flex items-center gap-1 p-1 bg-[#0e121d]/92 border border-white/10 rounded-xl shadow-lg">
        <button
          type="button"
          onClick={() => setCameraMode('third')}
          title="3인칭 시점 (V)"
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            cameraMode === 'third'
              ? 'bg-amber-500 text-slate-950 font-semibold'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <UserIcon className="w-3.5 h-3.5" />
          <span>3인칭</span>
        </button>
        <button
          type="button"
          onClick={() => setCameraMode('first')}
          title="1인칭 시점 (V)"
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            cameraMode === 'first'
              ? 'bg-emerald-500 text-slate-950 font-semibold'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>1인칭</span>
        </button>
      </div>

      {syncNotice && (
        <div className="fixed top-28 right-4 z-40 max-w-sm bg-[#161c2c]/95 border border-amber-500/40 text-slate-100 text-xs rounded-xl px-4 py-2.5 shadow-xl flex items-center justify-between gap-3">
          <span>{syncNotice}</span>
          <button
            type="button"
            onClick={() => setSyncNotice('')}
            className="text-amber-400 hover:text-amber-300 font-semibold shrink-0 cursor-pointer"
          >
            닫기
          </button>
        </div>
      )}

      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="fixed top-0 inset-x-0 z-30 flex items-center justify-between gap-8 px-6 py-3.5 bg-[#090b12]/90 border-b border-white/10">
        <span className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          인디 사운드 클럽
        </span>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={() => {
              if (!user) return;
              setActiveDrawer((prev) => (prev === 'queue' ? 'none' : 'queue'));
            }}
            className={`hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeDrawer === 'queue' ? 'text-amber-400 underline underline-offset-4' : ''
            }`}
          >
            TOP 리스트 ({queuedCount})
          </button>
          <button
            type="button"
            onClick={() => {
              if (!user) return;
              setActiveDrawer((prev) => (prev === 'chat' ? 'none' : 'chat'));
            }}
            className={`hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeDrawer === 'chat' ? 'text-amber-400 underline underline-offset-4' : ''
            }`}
          >
            클럽 채팅
          </button>
          <button
            type="button"
            onClick={() => {
              if (!user) return;
              setCharModalOpen(true);
            }}
            className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            내 캐릭터
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setAmbienceMenuOpen((prev) => !prev)}
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              조명 ({AMBIENCE_OPTIONS.find((a) => a.id === currentAmbience)?.label})
            </button>
            {ambienceMenuOpen && (
              <div className="absolute left-0 top-8 w-36 bg-[#0e121d] border border-white/10 rounded-xl shadow-xl py-1.5 z-40">
                {AMBIENCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void handleChangeAmbience(opt.id)}
                    className={`w-full text-left px-3.5 py-2 text-xs transition-colors cursor-pointer ${
                      currentAmbience === opt.id
                        ? 'text-amber-400 bg-white/5 font-semibold'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-300 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 whitespace-nowrap">
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            {user ? `${activeRoomMeta.shortName} ${effectiveAvatars.length}명` : '입장 전'}
          </span>
          {user ? (
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2 text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              클럽 나가기
            </button>
          ) : (
            <button
              type="button"
              onClick={() => document.getElementById('nick-input')?.focus()}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              닉네임으로 입장
            </button>
          )}
        </div>
      </header>

      {/* Multi-Space Room Switcher (Top-Left below header, logged in) */}
      {user && (
        <div className="fixed left-4 top-16 z-20 flex flex-wrap items-center gap-1 p-1 bg-[#0e121d]/92 border border-white/10 rounded-xl shadow-lg">
          {CLUB_ROOMS.map((r) => {
            const active = r.id === currentRoomId;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => void handleSwitchRoom(r.id)}
                title={r.description}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {r.shortName}
              </button>
            );
          })}
        </div>
      )}

      {/* Nickname Entry Overlay (로그인 없음) */}
      {authReady && !user && (
        <div className="fixed inset-0 z-20 flex items-center justify-start px-6 md:px-16 pt-16 pb-4 pointer-events-none">
          <form
            onSubmit={(e) => void handleEnterClub(e)}
            className="pointer-events-auto max-w-4xl w-full max-h-[calc(100vh-6.5rem)] overflow-y-auto bg-[#0e121d]/95 border border-white/10 rounded-2xl p-6 md:p-8 shadow-2xl grid md:grid-cols-[280px_minmax(0,1fr)] gap-6"
          >
            <div className="flex flex-col gap-3 md:sticky md:top-0 self-start">
              <LookPreview look={{ ...entryLook, nickname: nickInput }} className="h-[260px] md:h-[400px]" />
              <p className="text-center text-sm font-semibold text-slate-100 truncate">{nickInput.trim() || '내 캐릭터'}</p>
            </div>
            <div className="space-y-5 min-w-0">
            <div className="space-y-3">
              <p className="text-xs font-medium text-amber-400 tracking-wide">
                홍대 지하 라이브 홀 · 인디 음악 메타버스 클럽
              </p>
              <h1 className="font-display text-3xl md:text-4xl font-bold text-slate-100 leading-tight [text-wrap:balance]">
                캐릭터를 꾸미고 클럽에 들어오세요
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                들어오면 TOP 리스트가 떠요. 추천 많은 곡부터 클럽 스피커로 같이 듣거나, 에어팟을 끼고 나만 듣고 싶은 곡을 골라 들어요. 옆 사람에게 에어팟 한쪽을 건네서 내 노래를 들려줄 수도 있어요.
              </p>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">닉네임</span>
              <input
                id="nick-input"
                type="text"
                autoFocus
                value={nickInput}
                onChange={(e) => setNickInput(e.target.value)}
                maxLength={SCHEMA_LIMITS.NICKNAME_MAX}
                placeholder="예: 새벽리스너"
                className="w-full px-4 py-3 text-base bg-[#151b2b] border border-white/10 rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
              />
            </label>

            <LookEditor
              look={entryLook}
              onChange={(l) => {
                setEntryLook(l);
                setGuestAvatar((prev) => ({ ...prev, ...l, nickname: prev.nickname }));
              }}
            />

            {authError && (
              <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading || !nickInput.trim()}
              className="w-full py-3 px-5 text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              {authLoading ? '클럽 입장 중...' : '클럽 입장하기'}
            </button>
            </div>
          </form>
        </div>
      )}

      {/* 에어팟 나눠끼기 제안 알림 */}
      {user && shareInvite && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-40 flex flex-wrap items-center gap-3 bg-[#111a2c]/95 border border-sky-300/40 rounded-xl px-4 py-2.5 shadow-xl max-w-[92vw]">
          <span className="text-sm text-slate-100">
            🎧 {shareInvite.nickname}님이 에어팟 한쪽을 건넸어요 · <b>{shareInvite.title}</b>
            {shareInvite.artist ? ` — ${shareInvite.artist}` : ''}
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={acceptShare}
              className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg cursor-pointer"
            >
              같이 듣기
            </button>
            <button
              type="button"
              onClick={() => setShareInvite(null)}
              className="px-3 py-1.5 text-xs text-slate-300 bg-white/5 hover:bg-white/10 rounded-lg cursor-pointer"
            >
              괜찮아요
            </button>
          </div>
        </div>
      )}

      {/* Logged-in Audio-Only Speaker Controller, Drawers, Modal, Bottom Dock */}
      {user && (
        <>
          {earOn && (
            <AirpodsPanel
              ear={ear}
              partnerName={partnerName}
              sharedFromOther={sharedFromOther}
              nearbyName={nearbyAvatar?.nickname || ''}
              volume={volume}
              muted={muted}
              onPickFromList={() => setActiveDrawer('queue')}
              onListenLink={handleListenLink}
              onShare={handleShareEar}
              onRecommend={() => void handleRecommendEar()}
              recommended={recommendedEar}
              onRemove={handleRemoveEar}
            />
          )}
          <MusicPlayerEmbed
            room={room}
            volume={volume}
            muted={muted || earOn}
            collapsed={earOn}
            playSeconds={playSeconds}
            onProgress={setContentSec}
            onVolumeChange={(v) => {
              setVolume(v);
              if (v > 0 && muted) setMuted(false);
            }}
            onToggleMute={() => setMuted((m) => !m)}
            onTrackEnded={() => void handleSkipNext()}
          />

          <SongRequestDrawer
            open={activeDrawer === 'queue'}
            onClose={() => setActiveDrawer('none')}
            roomName={activeRoomMeta.name}
            queueMode={activeRoomMeta.queueMode}
            queue={queue}
            currentTrackId={room?.currentTrackId || ''}
            currentUid={user.uid}
            onSubmitTrack={handleSubmitTrack}
            onUpvoteTrack={handleUpvoteTrack}
            onDeleteTrack={handleDeleteTrack}
            onListenAlone={handleListenAlone}
            presentUids={new Set(avatars.map((a) => a.uid))}
            earTrackId={ear?.id || ''}
          />

          <ChatDrawer
            open={activeDrawer === 'chat'}
            onClose={() => setActiveDrawer('none')}
            roomName={activeRoomMeta.name}
            messages={messages}
            currentUid={user.uid}
            onSendMessage={handleSendMessage}
          />

          <CharacterModal
            open={charModalOpen}
            onClose={() => setCharModalOpen(false)}
            avatar={myAvatar}
            onSave={handleSaveCharacter}
          />

          {/* Collapsible Bottom Unified Control Dock */}
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(1020px,95vw)] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((prev) => !prev)}
              className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium text-slate-300 bg-[#0e121d]/92 border border-white/10 rounded-t-lg hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>컨트롤 열기 (H)</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>컨트롤 숨기기 (H)</span>
                </>
              )}
            </button>

            {!dockCollapsed && (
              <div className="relative overflow-hidden w-full bg-[#0e121d]/95 border border-white/10 rounded-2xl px-4 py-3 shadow-2xl flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
                {room?.currentTrackId && room.isPlaying && (
                  <div className="absolute top-0 inset-x-0 h-1 bg-white/5" title={`한 곡당 ${playSeconds}초`}>
                    <div
                      className="h-full bg-amber-500 transition-[width] duration-500 ease-linear"
                      style={{ width: `${(playElapsed / PLAY_SECONDS) * 100}%` }}
                    />
                  </div>
                )}
                {/* Now Playing Summary */}
                <div className="flex items-center gap-3 min-w-[170px] flex-1">
                  {room?.bandImageUrl ? (
                    <img
                      src={room.bandImageUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-9 h-9 rounded-lg object-cover border border-white/15 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-[#182032] border border-white/10 flex items-center justify-center shrink-0">
                      <Disc3 className="w-4 h-4 text-amber-400" />
                    </div>
                  )}

                  {room?.currentTrackId ? (
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-xs font-semibold text-slate-100 truncate">
                          {room.currentTitle}
                        </p>
                        {room.currentUrl && (
                          <a
                            href={room.currentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="원곡 링크"
                            className="text-slate-400 hover:text-amber-400 shrink-0"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">
                        {room.isPlaying && (
                          <span className="font-mono-num text-amber-400">
                            {Math.max(0, Math.ceil(PLAY_SECONDS - playElapsed))}초 ·{' '}
                          </span>
                        )}
                        {room.currentArtist} · 신청 {room.currentRequestedBy}
                      </p>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-200 truncate">
                        무대 대기 중 ({activeRoomMeta.shortName})
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveDrawer('queue')}
                        className="text-[11px] text-amber-400 hover:underline cursor-pointer"
                      >
                        유튜브·사운드클라우드·멜론 곡 신청하기
                      </button>
                    </div>
                  )}

                </div>

                {/* Club Pose & Camera Controls */}
                <div className="flex items-center gap-1 bg-[#151b2b] p-1 rounded-lg border border-white/5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleSetPose(myAvatar?.pose === 'vibe' ? 'idle' : 'vibe')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      myAvatar?.pose === 'vibe' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>리듬</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => (earOn ? handleRemoveEar() : startEar(null))}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      earOn ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Headphones className="w-3.5 h-3.5" />
                    <span>{earOn ? '에어팟 빼기' : '에어팟 끼기'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!earOn) startEar(null);
                      handleShareEar();
                    }}
                    title={nearbyAvatar ? `${nearbyAvatar.nickname}님에게 에어팟 한쪽 건네기` : '옆에 사람이 있어야 해요'}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                      nearbyAvatar ? 'bg-sky-400 text-slate-950 hover:bg-sky-300' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{nearbyAvatar ? `${nearbyAvatar.nickname.slice(0, 5)}와 나눠끼기` : '에어팟 나눠끼기'}</span>
                  </button>
                </div>

                {/* Quick Chat & Drawer Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <form onSubmit={handleQuickChatSubmit} className="hidden sm:flex items-center gap-1">
                    <input
                      type="text"
                      value={quickChat}
                      onChange={(e) => setQuickChat(e.target.value)}
                      maxLength={SCHEMA_LIMITS.CHAT_MESSAGE_MAX}
                      placeholder="말풍선 대화..."
                      className="w-32 px-2.5 py-1.5 text-xs bg-[#151b2b] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={!quickChat.trim()}
                      aria-label="말풍선 보내기"
                      className="p-1.5 bg-white/10 hover:bg-white/15 disabled:opacity-40 text-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveDrawer((prev) => (prev === 'queue' ? 'none' : 'queue'))
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      activeDrawer === 'queue'
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <Music2 className="w-3.5 h-3.5" />
                    <span>TOP 리스트</span>
                    <span className="font-mono-num">{queuedCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCharModalOpen(true)}
                    className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border bg-white/5 text-slate-200 border-white/10 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <UserIcon className="w-3.5 h-3.5" />
                    <span>캐릭터</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveDrawer((prev) => (prev === 'chat' ? 'none' : 'chat'))
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      activeDrawer === 'chat'
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>채팅</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
