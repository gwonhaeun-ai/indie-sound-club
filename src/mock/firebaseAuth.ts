// 데모 모드용 firebase/auth 대체 모듈.
// Google 팝업 대신 이 브라우저 탭 전용 임시 계정을 만들어 바로 입장시킵니다.
import type { FirebaseApp } from './firebaseApp';

export interface UserInfo {
  providerId: string;
  email: string | null;
}

export interface User {
  uid: string;
  displayName: string | null;
  email: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
  tenantId: string | null;
  providerData: UserInfo[];
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
}

export interface Auth {
  app: FirebaseApp;
  currentUser: User | null;
}

type Listener = (user: User | null) => void;

const STORAGE_KEY = 'indie-club-demo-user';
const listeners = new Set<Listener>();

const NICK_PREFIX = ['새벽', '가을', '골목', '홍대', '레코드', '지하', '노을', '첫눈'];
const NICK_SUFFIX = ['리스너', '산책자', '관객', '단골', '디깅러', '음악광'];

function makeUser(uid: string, displayName: string): User {
  return {
    uid,
    displayName,
    email: null,
    emailVerified: false,
    isAnonymous: true,
    tenantId: null,
    providerData: [{ providerId: 'demo', email: null }],
    getIdToken: async () => 'demo-token',
  };
}

function loadUser(): User | null {
  try {
    // 탭마다 다른 사람으로 입장하도록 sessionStorage 사용 (두 탭 = 두 명)
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { uid: string; displayName: string };
    return makeUser(parsed.uid, parsed.displayName);
  } catch {
    return null;
  }
}

const authSingleton: Auth = {
  app: { name: '[demo]', options: {} },
  currentUser: loadUser(),
};

function emit() {
  listeners.forEach((cb) => cb(authSingleton.currentUser));
}

export function getAuth(app?: FirebaseApp): Auth {
  if (app) authSingleton.app = app;
  return authSingleton;
}

export class GoogleAuthProvider {
  providerId = 'google.com';
  setCustomParameters(_params: Record<string, string>) {
    return this;
  }
}

export function onAuthStateChanged(_auth: Auth, cb: Listener): () => void {
  listeners.add(cb);
  setTimeout(() => cb(authSingleton.currentUser), 0);
  return () => listeners.delete(cb);
}

export async function signInWithPopup(_auth: Auth, _provider: GoogleAuthProvider) {
  await new Promise((r) => setTimeout(r, 350));
  const uid = `demo${Math.random().toString(36).slice(2, 12)}`;
  const nick =
    NICK_PREFIX[Math.floor(Math.random() * NICK_PREFIX.length)] +
    NICK_SUFFIX[Math.floor(Math.random() * NICK_SUFFIX.length)];
  const user = makeUser(uid, nick);
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ uid, displayName: nick }));
  } catch {
    // storage unavailable: keep in memory only
  }
  authSingleton.currentUser = user;
  emit();
  return { user };
}

export async function signInAnonymously(_auth: Auth) {
  await new Promise((r) => setTimeout(r, 150));
  const uid = `demo${Math.random().toString(36).slice(2, 12)}`;
  const user = makeUser(uid, '');
  saveUser(uid, '');
  authSingleton.currentUser = user;
  emit();
  return { user };
}

export async function updateProfile(user: User, profile: { displayName?: string | null }) {
  user.displayName = profile.displayName ?? user.displayName;
  saveUser(user.uid, user.displayName || '');
}

function saveUser(uid: string, displayName: string) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ uid, displayName }));
  } catch {
    // storage unavailable: keep in memory only
  }
}

export async function signOut(_auth: Auth) {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  authSingleton.currentUser = null;
  emit();
}
