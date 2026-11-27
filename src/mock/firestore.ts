// 데모/미리보기용 firebase/firestore 대체 모듈.
// App.tsx 가 쓰는 API 만 구현합니다. 저장소는 실행 환경에 따라 자동 선택:
//  1) Claude 아티팩트 안: 공유 DB(db) + 실시간 접속자(room presence)
//     → 링크를 연 사람들이 실제로 같은 클럽에 들어옵니다. 캐릭터 위치는 presence 로 보내서
//       창을 닫으면 자동으로 퇴장합니다.
//  2) 로컬 실행: localStorage + BroadcastChannel (같은 브라우저의 탭끼리 동기화)

export class Timestamp {
  constructor(public readonly seconds: number, public readonly nanoseconds: number) {}
  static now() {
    return Timestamp.fromMillis(Date.now());
  }
  static fromMillis(ms: number) {
    return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6);
  }
  toMillis() {
    return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6);
  }
  toDate() {
    return new Date(this.toMillis());
  }
}

type DocData = Record<string, unknown>;

interface Sentinel {
  __sentinel: 'serverTimestamp' | 'increment';
  n?: number;
}

export interface Firestore {
  type: 'firestore';
}
export interface DocumentReference {
  type: 'document';
  path: string;
  id: string;
}
export interface CollectionReference {
  type: 'collection';
  path: string;
  id: string;
}
interface WhereConstraint {
  type: 'where';
  field: string;
  op: '==';
  value: unknown;
}
export interface Query {
  type: 'query';
  path: string;
  filters: WhereConstraint[];
}
export interface DocumentSnapshot {
  id: string;
  ref: DocumentReference;
  exists: () => boolean;
  data: () => DocData | undefined;
}
export interface QuerySnapshot {
  docs: DocumentSnapshot[];
  size: number;
  empty: boolean;
  forEach: (cb: (snap: DocumentSnapshot) => void) => void;
}

class DemoFirestoreError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

// ---------- encoding ----------
function encode(value: unknown): unknown {
  if (value instanceof Timestamp) return { __ts: value.toMillis() };
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === 'object') {
    const out: DocData = {};
    Object.entries(value as DocData).forEach(([k, v]) => {
      if (v !== undefined) out[k] = encode(v);
    });
    return out;
  }
  return value;
}
function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === 'object') {
    const obj = value as DocData;
    if (typeof obj.__ts === 'number' && Object.keys(obj).length === 1) return Timestamp.fromMillis(obj.__ts);
    const out: DocData = {};
    Object.entries(obj).forEach(([k, v]) => {
      out[k] = decode(v);
    });
    return out;
  }
  return value;
}
const clone = (d: DocData) => decode(encode(d)) as DocData;

function parentPath(path: string) {
  return path.split('/').slice(0, -1).join('/');
}
const AVATAR_PATH = /^rooms\/[^/]+\/avatars\/[^/]+$/;

type Entry = { path: string; data: DocData };

interface Backend {
  kind: 'local' | 'shared';
  get(path: string): Promise<DocData | undefined>;
  set(path: string, data: DocData): Promise<void>;
  del(path: string): Promise<void>;
  listenDoc(path: string, cb: (d: DocData | undefined) => void): () => void;
  listenCol(col: string, filters: WhereConstraint[], cb: (entries: Entry[]) => void): () => void;
}

const matches = (data: DocData, filters: WhereConstraint[]) => filters.every((f) => data[f.field] === f.value);

// ---------- local backend (localStorage + BroadcastChannel) ----------
function makeLocalBackend(): Backend {
  const STORAGE_KEY = 'indie-club-demo-db-v2';
  const store = new Map<string, DocData>();
  const tabId = Math.random().toString(36).slice(2);
  const docL = new Set<{ path: string; cb: (d: DocData | undefined) => void }>();
  const colL = new Set<{ col: string; filters: WhereConstraint[]; cb: (e: Entry[]) => void }>();
  const myAvatarPaths = new Set<string>();
  let channel: BroadcastChannel | null = null;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      Object.entries(JSON.parse(raw) as Record<string, unknown>).forEach(([k, v]) => {
        // 캐릭터는 저장하지 않음: 탭을 닫으면 퇴장
        if (!AVATAR_PATH.test(k)) store.set(k, decode(v) as DocData);
      });
    }
  } catch {
    // ignore
  }

  let persistTimer: number | null = null;
  const persist = () => {
    if (persistTimer !== null) return;
    persistTimer = window.setTimeout(() => {
      persistTimer = null;
      try {
        const obj: Record<string, unknown> = {};
        store.forEach((v, k) => {
          if (!AVATAR_PATH.test(k)) obj[k] = encode(v);
        });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
      } catch {
        // ignore
      }
    }, 250);
  };

  const listCol = (col: string, filters: WhereConstraint[]) => {
    const out: Entry[] = [];
    store.forEach((data, path) => {
      if (parentPath(path) === col && matches(data, filters)) out.push({ path, data: clone(data) });
    });
    return out;
  };

  const notify = (path: string) => {
    queueMicrotask(() => {
      docL.forEach((l) => l.path === path && l.cb(store.has(path) ? clone(store.get(path)!) : undefined));
      colL.forEach((l) => parentPath(path) === l.col && l.cb(listCol(l.col, l.filters)));
    });
  };

  const apply = (path: string, data: DocData | null, broadcast: boolean) => {
    if (data) store.set(path, data);
    else store.delete(path);
    persist();
    notify(path);
    if (broadcast && channel) channel.postMessage({ type: 'put', from: tabId, path, data: data ? encode(data) : null });
  };

  try {
    channel = new BroadcastChannel('indie-club-demo-v2');
    channel.onmessage = (ev: MessageEvent) => {
      const msg = ev.data as { type: string; from: string; path?: string; data?: unknown };
      if (!msg || msg.from === tabId) return;
      if (msg.type === 'put' && msg.path) apply(msg.path, msg.data ? (decode(msg.data) as DocData) : null, false);
      if (msg.type === 'hello') {
        // 새로 연 탭에게 내 캐릭터 알려주기
        myAvatarPaths.forEach((p) => {
          const d = store.get(p);
          if (d) channel?.postMessage({ type: 'put', from: tabId, path: p, data: encode(d) });
        });
      }
    };
    channel.postMessage({ type: 'hello', from: tabId });
  } catch {
    channel = null;
  }

  window.addEventListener('pagehide', () => {
    myAvatarPaths.forEach((p) => channel?.postMessage({ type: 'put', from: tabId, path: p, data: null }));
  });

  return {
    kind: 'local',
    async get(path) {
      return store.has(path) ? clone(store.get(path)!) : undefined;
    },
    async set(path, data) {
      if (AVATAR_PATH.test(path)) myAvatarPaths.add(path);
      apply(path, data, true);
    },
    async del(path) {
      myAvatarPaths.delete(path);
      apply(path, null, true);
    },
    listenDoc(path, cb) {
      const l = { path, cb };
      docL.add(l);
      queueMicrotask(() => docL.has(l) && cb(store.has(path) ? clone(store.get(path)!) : undefined));
      return () => docL.delete(l);
    },
    listenCol(col, filters, cb) {
      const l = { col, filters, cb };
      colL.add(l);
      queueMicrotask(() => colL.has(l) && cb(listCol(col, filters)));
      return () => colL.delete(l);
    },
  };
}

// ---------- shared backend (Claude artifact db + room) ----------
/* eslint-disable @typescript-eslint/no-explicit-any */
function makeSharedBackend(cdb: any, room: any | null): Backend {
  const cache = new Map<string, DocData>();

  // 문서당 쓰기는 한 번에 하나, 밀리면 최신 값만 (coalescing)
  const pending = new Map<string, DocData | null>();
  const inflight = new Set<string>();
  const flush = async (path: string) => {
    if (inflight.has(path) || !pending.has(path)) return;
    const data = pending.get(path)!;
    pending.delete(path);
    inflight.add(path);
    try {
      if (data) await cdb.doc(path).set(encode(data));
      else await cdb.doc(path).delete();
    } catch (err) {
      console.warn('shared db write failed', path, err);
    } finally {
      inflight.delete(path);
      if (pending.has(path)) void flush(path);
    }
  };
  const write = (path: string, data: DocData | null) => {
    pending.set(path, data);
    void flush(path);
  };

  const useDbForAvatars = !room;

  // --- avatars over presence ---
  let myAv: { path: string; data: DocData } | null = null;
  const avListeners = new Set<{ col: string; filters: WhereConstraint[]; cb: (e: Entry[]) => void }>();
  const peersEntries = (): Entry[] => {
    const out: Entry[] = [];
    if (room) {
      for (const p of room.peers() as any[]) {
        if (p.sameTab) continue;
        const pres = p.presence || {};
        if (typeof pres.avPath === 'string' && pres.av && typeof pres.av === 'object') {
          out.push({ path: pres.avPath, data: decode(pres.av) as DocData });
        }
      }
    }
    if (myAv) out.push({ path: myAv.path, data: clone(myAv.data) });
    return out;
  };
  const emitAvatars = () => {
    const all = peersEntries();
    avListeners.forEach((l) => l.cb(all.filter((e) => parentPath(e.path) === l.col && matches(e.data, l.filters))));
  };
  if (room) room.onPeers(() => emitAvatars(), () => {});
  let presTimer: number | null = null;
  const pushPresence = () => {
    if (!room || presTimer !== null) return;
    presTimer = window.setTimeout(() => {
      presTimer = null;
      void room
        .presence(myAv ? { avPath: myAv.path, av: encode(myAv.data) } : { avPath: null, av: null })
        .catch(() => {});
    }, 60);
  };

  return {
    kind: 'shared',
    async get(path) {
      if (AVATAR_PATH.test(path) && !useDbForAvatars) {
        if (myAv && myAv.path === path) return clone(myAv.data);
        return peersEntries().find((e) => e.path === path)?.data;
      }
      if (cache.has(path)) return clone(cache.get(path)!);
      const snap = await cdb.doc(path).get();
      if (!snap.exists) return undefined;
      const d = decode(snap.data()) as DocData;
      cache.set(path, d);
      return clone(d);
    },
    async set(path, data) {
      if (AVATAR_PATH.test(path) && !useDbForAvatars) {
        myAv = { path, data: clone(data) };
        pushPresence();
        emitAvatars();
        return;
      }
      cache.set(path, clone(data));
      write(path, data);
    },
    async del(path) {
      if (AVATAR_PATH.test(path) && !useDbForAvatars) {
        if (myAv?.path === path) myAv = null;
        pushPresence();
        emitAvatars();
        return;
      }
      cache.delete(path);
      write(path, null);
    },
    listenDoc(path, cb) {
      return cdb.doc(path).onSnapshot(
        (snap: any) => {
          if (snap.exists) {
            const d = decode(snap.data()) as DocData;
            cache.set(path, d);
            cb(clone(d));
          } else {
            cache.delete(path);
            cb(undefined);
          }
        },
        () => {},
      );
    },
    listenCol(col, filters, cb) {
      if (/\/avatars$/.test(col) && !useDbForAvatars) {
        const l = { col, filters, cb };
        avListeners.add(l);
        queueMicrotask(() => emitAvatars());
        return () => avListeners.delete(l);
      }
      let q = cdb.collection(col);
      filters.forEach((f) => {
        q = q.where(f.field, '==', f.value);
      });
      return q.onSnapshot(
        (snap: any) => {
          const out: Entry[] = snap.docs.map((d: any) => {
            const data = decode(d.data()) as DocData;
            const path = `${col}/${d.id}`;
            cache.set(path, data);
            return { path, data: clone(data) };
          });
          cb(out);
        },
        () => {},
      );
    },
  };
}

async function waitForClaude(): Promise<any | null> {
  for (let i = 0; i < 15; i += 1) {
    const c = (window as any).claude;
    if (c && typeof c.use === 'function') return c;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

const backendReady: Promise<Backend> = (async () => {
  const c = await waitForClaude();
  if (c) {
    try {
      const [cdb, room] = await Promise.all([
        withTimeout(Promise.resolve(c.use('db')), 10000),
        withTimeout(Promise.resolve(c.use('room')), 10000),
      ]);
      if (cdb) return makeSharedBackend(cdb, room);
    } catch {
      // fall through to local
    }
  }
  return makeLocalBackend();
})();
/* eslint-enable @typescript-eslint/no-explicit-any */

/** 데모 모드에서 지금 어떤 저장소로 동작 중인지 ('shared' = 링크를 연 사람들과 함께) */
export const demoBackendKind = backendReady.then((b) => b.kind);

// ---------- public Firestore-like API ----------
const dbSingleton: Firestore = { type: 'firestore' };

export function getFirestore(_app?: unknown, _dbId?: string): Firestore {
  return dbSingleton;
}
export function doc(_db: Firestore, ...segments: string[]): DocumentReference {
  return { type: 'document', path: segments.join('/'), id: segments[segments.length - 1] };
}
export function collection(_db: Firestore, ...segments: string[]): CollectionReference {
  return { type: 'collection', path: segments.join('/'), id: segments[segments.length - 1] };
}
export function where(field: string, op: '==', value: unknown): WhereConstraint {
  return { type: 'where', field, op, value };
}
export function query(ref: CollectionReference, ...constraints: WhereConstraint[]): Query {
  return { type: 'query', path: ref.path, filters: constraints };
}
export function serverTimestamp(): Sentinel {
  return { __sentinel: 'serverTimestamp' };
}
export function increment(n: number): Sentinel {
  return { __sentinel: 'increment', n };
}

function resolveValue(value: unknown, prev: unknown): unknown {
  if (value && typeof value === 'object' && '__sentinel' in (value as DocData)) {
    const s = value as Sentinel;
    if (s.__sentinel === 'serverTimestamp') return Timestamp.now();
    if (s.__sentinel === 'increment') return (typeof prev === 'number' ? prev : 0) + (s.n || 0);
  }
  return value;
}
function merge(prev: DocData, data: DocData, keepPrev: boolean): DocData {
  const next: DocData = keepPrev ? { ...prev } : {};
  Object.entries(data).forEach(([k, v]) => {
    next[k] = resolveValue(v, prev[k]);
  });
  return next;
}

function makeSnap(path: string, data: DocData | undefined): DocumentSnapshot {
  const id = path.split('/').pop() || '';
  return { id, ref: { type: 'document', path, id }, exists: () => Boolean(data), data: () => data };
}

export async function getDoc(ref: DocumentReference): Promise<DocumentSnapshot> {
  const b = await backendReady;
  return makeSnap(ref.path, await b.get(ref.path));
}
export const getDocFromServer = getDoc;

export async function setDoc(ref: DocumentReference, data: DocData): Promise<void> {
  const b = await backendReady;
  await b.set(ref.path, merge({}, data, false));
}

export async function updateDoc(ref: DocumentReference, data: DocData): Promise<void> {
  const b = await backendReady;
  const prev = await b.get(ref.path);
  if (!prev) throw new DemoFirestoreError('not-found', `No document to update: ${ref.path}`);
  await b.set(ref.path, merge(prev, data, true));
}

export async function deleteDoc(ref: DocumentReference): Promise<void> {
  const b = await backendReady;
  await b.del(ref.path);
}

export function writeBatch(_db: Firestore) {
  const ops: ((b: Backend) => Promise<void>)[] = [];
  const batch = {
    set(ref: DocumentReference, data: DocData) {
      ops.push((b) => b.set(ref.path, merge({}, data, false)));
      return batch;
    },
    update(ref: DocumentReference, data: DocData) {
      ops.push(async (b) => {
        const prev = await b.get(ref.path);
        if (!prev) throw new DemoFirestoreError('not-found', `No document to update: ${ref.path}`);
        await b.set(ref.path, merge(prev, data, true));
      });
      return batch;
    },
    delete(ref: DocumentReference) {
      ops.push((b) => b.del(ref.path));
      return batch;
    },
    async commit() {
      const b = await backendReady;
      for (const op of ops) await op(b);
    },
  };
  return batch;
}

export function onSnapshot(
  target: DocumentReference | Query,
  next: (snap: never) => void,
  _onError?: (err: Error) => void,
): () => void {
  let unsub: (() => void) | null = null;
  let cancelled = false;
  void backendReady.then((b) => {
    if (cancelled) return;
    if (target.type === 'document') {
      unsub = b.listenDoc(target.path, (d) => (next as (s: DocumentSnapshot) => void)(makeSnap(target.path, d)));
    } else {
      unsub = b.listenCol(target.path, target.filters, (entries) => {
        const docs = entries.map((e) => makeSnap(e.path, e.data));
        (next as (s: QuerySnapshot) => void)({
          docs,
          size: docs.length,
          empty: docs.length === 0,
          forEach: (cb) => docs.forEach(cb),
        });
      });
    }
  });
  return () => {
    cancelled = true;
    unsub?.();
  };
}
