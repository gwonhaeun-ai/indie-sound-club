import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Headphones, Loader2, Megaphone, Music2, Plus, ThumbsUp, Trash2, X } from 'lucide-react';
import { QueueMode, SCHEMA_LIMITS, TrackRequest } from '../types/metaverse';
import {
  detectPlatform,
  getPlatformLabel,
  isValidSafeHttpUrl,
  resolveMusicLinkMetadata,
} from '../utils/musicPlatforms';
import { formatClock, parseClock, readHighlight, withHighlight } from '../utils/highlight';
import { splitTrackTitle } from '../utils/trackTitle';
import { guessLineup } from '../utils/bandHeuristic';

const LINEUPS = [
  { n: 1, label: '솔로' },
  { n: 2, label: '듀오' },
  { n: 3, label: '트리오' },
  { n: 4, label: '밴드' },
];

interface Props {
  open: boolean;
  onClose: () => void;
  roomName: string;
  queueMode: QueueMode;
  queue: TrackRequest[];
  currentTrackId: string;
  currentUid: string;
  onSubmitTrack: (payload: {
    title: string;
    artist: string;
    url: string;
    companionYoutubeUrl: string;
    note: string;
    lineup: number;
    promoStage?: boolean;
  }) => Promise<void>;
  onUpvoteTrack: (track: TrackRequest) => Promise<void>;
  onDeleteTrack: (track: TrackRequest) => Promise<void>;
  /** 에어팟으로 혼자 듣기 */
  onListenAlone: (track: TrackRequest) => void;
  /** 지금 클럽에 있는 사람들 uid */
  presentUids: Set<string>;
  /** 에어팟으로 듣고 있는 곡 */
  earTrackId: string;
}

const inputCls =
  'w-full px-3.5 py-2.5 text-sm bg-[#151b2b] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500';

const PLATFORM_LINKS = [
  { label: '유튜브', href: 'https://www.youtube.com', cls: 'text-amber-400' },
  { label: '사운드클라우드', href: 'https://soundcloud.com', cls: 'text-orange-400' },
  { label: '멜론', href: 'https://www.melon.com', cls: 'text-emerald-400' },
];

export function SongRequestDrawer({
  open,
  onClose,
  roomName,
  queueMode,
  queue,
  currentTrackId,
  currentUid,
  onSubmitTrack,
  onUpvoteTrack,
  onDeleteTrack,
  onListenAlone,
  presentUids,
  earTrackId,
}: Props) {
  void queueMode;
  const promo = false;
  const [formOpen, setFormOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'here'>('all');
  const [url, setUrl] = useState('');
  const [companion, setCompanion] = useState('');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [note, setNote] = useState('');
  const [lineupPick, setLineupPick] = useState(0); // 0 = 이름으로 자동
  const [promoStage, setPromoStage] = useState(false);
  const [highlight, setHighlight] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const voteKey = `isc-voted-${currentUid}`;
  const [votedIds, setVotedIds] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(`isc-voted-${currentUid}`) || '[]') as string[]);
    } catch {
      return new Set();
    }
  });

  const platform = url.trim() ? detectPlatform(url.trim()) : null;
  const needsCompanion = platform === 'melon' || platform === 'other';
  const hlSeconds = parseClock(highlight);

  const playing = queue.find((t) => t.id === currentTrackId) || null;
  const ranked = queue; // App 에서 추천순으로 정렬해서 줌
  const shown = filter === 'here' ? ranked.filter((t) => presentUids.has(t.requesterUid)) : ranked;
  const myWaiting = 0;

  const [autoNote, setAutoNote] = useState('');
  const lastLookup = useRef('');
  const userEdited = useRef({ title: false, artist: false });

  const autofill = async (value: string) => {
    if (!value || !isValidSafeHttpUrl(value) || lastLookup.current === value) return;
    lastLookup.current = value;
    setLookingUp(true);
    setAutoNote('');
    try {
      const meta = await resolveMusicLinkMetadata(value);
      if (lastLookup.current !== value) return;
      if (meta.suggestedTitle) {
        const split = splitTrackTitle(meta.suggestedTitle, meta.suggestedArtist);
        if (!userEdited.current.title && split.title) setTitle(split.title);
        if (!userEdited.current.artist && split.artist) setArtist(split.artist);
        setAutoNote('링크에서 곡 제목과 아티스트를 채웠어요. 틀리면 고쳐 주세요.');
      } else {
        setAutoNote(
          meta.platform === 'melon'
            ? '멜론 링크는 정보를 읽을 수 없어요. 제목과 아티스트를 직접 적어 주세요.'
            : '링크 정보를 읽지 못했어요. 제목과 아티스트를 직접 적어 주세요.',
        );
      }
    } finally {
      setLookingUp(false);
    }
  };

  // 붙여넣거나 입력이 멈추면 자동으로 정보 읽기
  useEffect(() => {
    const value = url.trim();
    if (!value) {
      lastLookup.current = '';
      setAutoNote('');
      return;
    }
    const id = window.setTimeout(() => void autofill(value), 450);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!url.trim()) {
      setError('유튜브·사운드클라우드·멜론 링크를 붙여 넣어 주세요.');
      return;
    }
    if (!artist.trim()) {
      setError(promo ? '아티스트(내 이름이나 팀명)를 적어 주세요.' : '아티스트 / 밴드명을 적어 주세요.');
      return;
    }
    if (highlight.trim() && hlSeconds === null) {
      setError('하이라이트 시작은 1:20 처럼 분:초로 적어 주세요.');
      return;
    }
    if (promo && myWaiting >= 1) {
      setError('홍보 무대는 한 사람당 대기 중인 곡 1개까지 올릴 수 있어요.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitTrack({
        title,
        artist,
        url: withHighlight(url.trim(), hlSeconds),
        companionYoutubeUrl: companion.trim() ? withHighlight(companion.trim(), hlSeconds) : '',
        note,
        lineup: lineupPick || guessLineup(artist),
        promoStage,
      });
      setLineupPick(0);
      setPromoStage(false);
      setUrl('');
      setCompanion('');
      setTitle('');
      setArtist('');
      setNote('');
      setHighlight('');
      setAutoNote('');
      setFormOpen(false);
      lastLookup.current = '';
      userEdited.current = { title: false, artist: false };
    } catch (err) {
      setError(err instanceof Error ? err.message : '신청곡 등록에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const upvote = async (t: TrackRequest) => {
    if (votedIds.has(t.id)) return;
    setVotedIds((prev) => {
      const next = new Set(prev).add(t.id);
      try {
        localStorage.setItem(voteKey, JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
    await onUpvoteTrack(t);
  };

  const trackRow = (t: TrackRequest, rank: number | null) => {
    const isPlaying = t.id === currentTrackId;
    const mine = t.requesterUid === currentUid;
    const hl = readHighlight(t.url);
    return (
      <li
        key={t.id}
        className={`flex items-start gap-3 p-3 rounded-xl border ${
          isPlaying ? 'bg-amber-500/10 border-amber-500/40' : 'bg-[#121827] border-white/5'
        }`}
      >
        <div className="w-9 h-9 shrink-0 rounded-lg bg-[#1b2336] flex items-center justify-center">
          {rank !== null ? (
            <span className="font-mono-num text-sm font-semibold text-slate-300">{rank}</span>
          ) : promo ? (
            <Megaphone className="w-4 h-4 text-amber-400" />
          ) : (
            <Music2 className="w-4 h-4 text-amber-400" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="text-sm font-semibold text-slate-100 truncate">{t.title}</p>
            <a
              href={t.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="원곡 링크 열기"
              className="text-slate-500 hover:text-amber-400 shrink-0"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <p className="text-xs text-slate-400 truncate">
            {t.artist} · {getPlatformLabel(t.platform)}
            {` · ${t.requesterName}`}
            {hl > 0 ? ` · ${formatClock(hl)}부터` : ''}
          </p>
          {t.note && (
            <p className={`mt-1 text-xs leading-relaxed ${promo ? 'text-amber-200' : 'text-slate-300/90'}`}>
              {promo ? `📣 ${t.note}` : `“${t.note}”`}
            </p>
          )}
          {isPlaying && <p className="mt-1 text-[11px] font-semibold text-amber-400">🔊 지금 클럽 스피커에서 나오는 중</p>}
          {presentUids.has(t.requesterUid) && (
            <p className="mt-1 text-[11px] text-emerald-300">● {mine ? '내가 올린 곡' : `${t.requesterName}님이 지금 클럽에 있어요`}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onListenAlone(t)}
              aria-label="에어팟으로 혼자 듣기"
              title="에어팟으로 혼자 듣기"
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md border cursor-pointer ${
                earTrackId === t.id
                  ? 'bg-sky-400/20 border-sky-400/50 text-sky-200'
                  : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Headphones className="w-3 h-3" />
              {earTrackId === t.id ? '듣는 중' : '듣기'}
            </button>
            <button
              type="button"
              onClick={() => void upvote(t)}
              disabled={votedIds.has(t.id)}
              aria-label="추천"
              title={votedIds.has(t.id) ? '이미 추천했어요' : '추천하면 순위가 올라가요'}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md border cursor-pointer ${
                votedIds.has(t.id)
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                  : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              <ThumbsUp className="w-3 h-3" />
              <span className="font-mono-num">{t.votes}</span>
            </button>
          </div>
          {mine && (
            <button
              type="button"
              onClick={() => void onDeleteTrack(t)}
              aria-label="내 곡 지우기"
              title="내 곡 지우기"
              className="p-1 text-slate-400 hover:text-rose-400 rounded-md cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <aside
      aria-hidden={!open}
      className={`fixed top-[68px] right-4 bottom-28 z-40 w-[min(400px,calc(100vw-2rem))] bg-[#0e1320]/97 border border-white/10 rounded-2xl shadow-2xl flex flex-col transition-all duration-300 ${
        open ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-8 pointer-events-none'
      }`}
    >
      <div className="flex items-start justify-between px-5 py-4 border-b border-white/10">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-100">
            {roomName} TOP 리스트
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            추천 많은 순이에요. 클럽 스피커는 이 순위대로 한 곡씩 틀고(10곡까지는 1분, 그보다 많으면 30초), 🎧 듣기를 누르면 에어팟으로 나만 들어요.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">

        <div className="px-5 pt-4 pb-3 border-b border-white/10">
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="w-full py-2.5 text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 rounded-xl cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            {formOpen ? '곡 추가 닫기' : '내 플레이리스트에 곡 추가하기'}
          </button>
        </div>
        {formOpen && <div className="pt-4 border-b border-white/10">(
        <form onSubmit={submit} className="px-5 pb-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-200">
              {promo ? '내 노래 링크 붙여넣기' : '플랫폼 곡 링크 붙여넣기'}
            </span>
            <span className="flex items-center gap-2 text-xs">
              {PLATFORM_LINKS.map((p, i) => (
                <React.Fragment key={p.label}>
                  {i > 0 && <span className="text-slate-600">·</span>}
                  <a
                    href={p.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-0.5 hover:underline ${p.cls}`}
                  >
                    {p.label}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </React.Fragment>
              ))}
            </span>
          </div>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            maxLength={SCHEMA_LIMITS.URL_MAX - 20}
            placeholder="soundcloud.com/… (광고 없음) 또는 youtube.com/…"
            className={inputCls}
          />
          {platform && (
            <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
              {getPlatformLabel(platform)} 링크로 인식했어요
              {platform === 'soundcloud' && <span className="text-emerald-300">· 광고 없이 재생돼요 👍</span>}
              {platform === 'youtube' && <span className="text-amber-300/90">· 광고가 나올 수 있어요</span>}
              {lookingUp && (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" /> 곡 정보 읽는 중
                </>
              )}
            </span>
          )}
          {autoNote && !lookingUp && <p className="text-[11px] text-emerald-300/90">{autoNote}</p>}
          {needsCompanion && (
            <input
              type="url"
              value={companion}
              onChange={(e) => setCompanion(e.target.value)}
              maxLength={SCHEMA_LIMITS.URL_MAX - 20}
              placeholder="같은 곡 유튜브 링크 (있으면 클럽 스피커로 재생)"
              className={inputCls}
            />
          )}

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => {
                userEdited.current.title = true;
                setTitle(e.target.value);
              }}
              maxLength={SCHEMA_LIMITS.TITLE_MAX}
              placeholder="곡 제목"
              className={inputCls}
            />
            <input
              type="text"
              value={artist}
              onChange={(e) => {
                userEdited.current.artist = true;
                setArtist(e.target.value);
              }}
              maxLength={SCHEMA_LIMITS.ARTIST_MAX}
              placeholder={promo ? '내 이름 / 팀명' : '아티스트 / 밴드명'}
              className={inputCls}
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] text-slate-400 mr-1">무대 인원</span>
            {LINEUPS.map(({ n, label }) => {
              const active = (lineupPick || guessLineup(artist)) === n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setLineupPick(n)}
                  className={`px-2.5 py-1 rounded-md text-xs border cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
                      : 'border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              );
            })}
            {!lineupPick && artist.trim() ? <span className="text-[10px] text-slate-500 ml-1">이름으로 추측했어요</span> : null}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            아티스트 이미지를 찾아서, 곡이 나올 때 무대 화면에 띄우고 밴드 캐릭터 옷 색도 그 이미지에 맞춰요.
          </p>

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center">
            <input
              type="text"
              value={highlight}
              onChange={(e) => setHighlight(e.target.value)}
              maxLength={8}
              placeholder="하이라이트 시작 (예: 1:20)"
              className={inputCls}
            />
            <span className="text-[11px] text-slate-400 whitespace-nowrap">
              {hlSeconds !== null && hlSeconds > 0 ? `${formatClock(hlSeconds)}부터 재생` : '비우면 처음부터 재생'}
            </span>
          </div>

          <label
            className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
              promoStage ? 'bg-amber-500/15 border-amber-400/60' : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <input
              type="checkbox"
              checked={promoStage}
              onChange={(e) => setPromoStage(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-amber-500"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-100">🎤 홍보 무대 (내 노래예요)</span>
              <span className="block text-[11px] text-slate-400 leading-relaxed">
                내 곡 차례가 되면 내 캐릭터가 무대 마이크 앞에 올라가요. 채팅을 치면 무대 위 큰 말풍선으로 관객에게 말할 수 있어요. 그때 클럽에 없으면 밴드가 대신 연주해요.
              </span>
            </span>
          </label>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={SCHEMA_LIMITS.NOTE_MAX}
            placeholder={promoStage ? '홍보 한마디 (공연 일정, SNS 등) · 전광판에 떠요' : '신청 한마디 (선택)'}
            className={inputCls}
          />

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2">{error}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 rounded-xl cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {submitting ? '아티스트 이미지 찾는 중...' : '리스트에 올리기'}
          </button>
        </form>
        )</div>}

        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100">
              TOP 리스트 <span className="font-mono-num text-slate-400">({shown.length})</span>
            </h3>
            <div className="flex gap-1">
              {(
                [
                  ['all', '전체'],
                  ['here', '지금 있는 사람들 곡'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`px-2 py-1 text-[11px] rounded-md border cursor-pointer ${
                    filter === k ? 'bg-white/15 border-white/25 text-white' : 'border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <div className="border border-dashed border-white/15 rounded-xl py-8 px-4 text-center text-xs text-slate-400">
              {filter === 'here'
                ? '지금 있는 사람들이 올린 곡이 아직 없어요.'
                : '아직 리스트가 비어 있어요. 내 플레이리스트에 첫 곡을 추가해보세요.'}
            </div>
          ) : (
            <ul className="space-y-2">{shown.map((t) => trackRow(t, ranked.indexOf(t) + 1))}</ul>
          )}
        </div>
      </div>
    </aside>
  );
}
