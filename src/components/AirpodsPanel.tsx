// 에어팟 모드: 클럽 스피커 대신 나만 듣는 개인 플레이어 (+ 옆 사람과 나눠 듣기)
import React, { useEffect, useRef, useState } from 'react';
import { Headphones, Link2, ListMusic, Loader2, Share2, ThumbsUp, X } from 'lucide-react';
import { extractYouTubeId, getPlatformLabel, detectPlatform } from '../utils/musicPlatforms';

export interface EarTrack {
  /** TOP 리스트 곡이면 그 id, 링크로 직접 넣었으면 'link_…' */
  id: string;
  title: string;
  artist: string;
  url: string;
  youtubeId: string;
  /** 하이라이트 시작(초) */
  hl: number;
  /** 듣기 시작한 시각(ms). 나눠 듣는 사람끼리 같은 지점을 듣기 위해 공유 */
  startMs: number;
}

interface Props {
  ear: EarTrack | null;
  partnerName: string; // 나눠 듣는 상대 (없으면 '')
  sharedFromOther: boolean; // 내가 받은 쪽인지
  nearbyName: string; // 옆에 있는 사람 (나눠끼기 대상)
  volume: number;
  muted: boolean;
  onPickFromList: () => void;
  onListenLink: (url: string) => Promise<void>;
  onShare: () => void;
  onRecommend: () => void;
  recommended: boolean;
  onRemove: () => void;
}

export function AirpodsPanel({
  ear,
  partnerName,
  sharedFromOther,
  nearbyName,
  volume,
  muted,
  onPickFromList,
  onListenLink,
  onShare,
  onRecommend,
  recommended,
  onRemove,
}: Props) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const start = ear ? Math.max(0, ear.hl + Math.floor((Date.now() - ear.startMs) / 1000)) : 0;
  // 곡이 바뀔 때만 iframe 을 새로 만들기 (start 는 처음 값 고정)
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!ear?.youtubeId) {
      setSrc('');
      return;
    }
    setSrc(
      `https://www.youtube.com/embed/${encodeURIComponent(ear.youtubeId)}?enablejsapi=1&autoplay=1&playsinline=1&controls=1&rel=0&start=${start}&origin=${encodeURIComponent(window.location.origin)}`,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ear?.youtubeId, ear?.startMs]);

  const post = (func: string, args: unknown[] = []) => {
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  };
  useEffect(() => {
    post('setVolume', [volume]);
    post(muted ? 'mute' : 'unMute');
  }, [volume, muted, src]);

  const elapsed = ear ? Math.max(0, Math.floor((tick - ear.startMs) / 1000)) : 0;
  const mm = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!link.trim()) return;
    setBusy(true);
    setErr('');
    try {
      await onListenLink(link.trim());
      setLink('');
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : '링크를 열 수 없어요.');
    } finally {
      setBusy(false);
    }
  };

  const linkPreview = link.trim() ? detectPlatform(link.trim()) : null;

  return (
    <div className="fixed left-4 top-28 z-20 w-[min(300px,calc(100vw-2rem))] bg-[#0d1424]/95 border border-sky-300/30 rounded-xl px-3.5 py-3 shadow-lg space-y-2.5">
      <div className="flex items-center gap-2">
        <span className="w-7 h-7 rounded-full bg-white text-slate-900 flex items-center justify-center shrink-0">
          <Headphones className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-sky-200">
            {partnerName ? `에어팟 나눠 듣는 중 · ${partnerName}님과` : '에어팟 · 나만 듣는 중'}
          </p>
          <p className="text-[10px] text-slate-400">클럽 스피커 소리는 잠시 꺼져요</p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label="에어팟 빼기"
          title="에어팟 빼기"
          className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {ear ? (
        <div className="rounded-lg bg-white/5 px-3 py-2">
          <p className="text-sm font-semibold text-slate-100 truncate">{ear.title}</p>
          <p className="text-xs text-slate-400 truncate">
            {ear.artist} · <span className="font-mono-num">{mm}</span>
          </p>
          {!ear.youtubeId && (
            <a href={ear.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[11px] text-sky-300 underline">
              {getPlatformLabel(detectPlatform(ear.url))}에서 열어 듣기
            </a>
          )}
        </div>
      ) : (
        <p className="text-xs text-slate-300 leading-relaxed">
          들을 곡을 골라주세요. TOP 리스트에서 고르거나 링크를 붙여넣으면 나만 들려요.
        </p>
      )}

      <form onSubmit={submit} className="flex gap-1.5">
        <div className="relative flex-1">
          <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="유튜브 링크 붙여넣기"
            className="w-full pl-8 pr-2 py-2 text-xs bg-[#151b2b] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !link.trim()}
          className="px-3 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 disabled:opacity-40 cursor-pointer"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '듣기'}
        </button>
      </form>
      {linkPreview && linkPreview !== 'youtube' && !extractYouTubeId(link) && (
        <p className="text-[10px] text-slate-400">유튜브가 아닌 링크는 새 창으로 열어서 들어요.</p>
      )}
      {err && <p className="text-[11px] text-rose-300">{err}</p>}

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onPickFromList}
          className="inline-flex items-center justify-center gap-1 py-2 text-xs rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
        >
          <ListMusic className="w-3.5 h-3.5" /> TOP 리스트
        </button>
        {sharedFromOther ? (
          <button
            type="button"
            onClick={onRecommend}
            disabled={recommended}
            className="inline-flex items-center justify-center gap-1 py-2 text-xs rounded-lg bg-amber-500 text-slate-950 font-semibold disabled:opacity-50 cursor-pointer"
          >
            <ThumbsUp className="w-3.5 h-3.5" /> {recommended ? '추천했어요' : '이 곡 추천'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onShare}
            disabled={!ear}
            title={nearbyName ? `${nearbyName}님에게 한쪽 건네기` : '옆에 사람이 있어야 해요'}
            className="inline-flex items-center justify-center gap-1 py-2 text-xs rounded-lg bg-sky-400 text-slate-950 font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" /> {nearbyName ? `${nearbyName.slice(0, 5)}에게 나눠끼기` : '나눠끼기'}
          </button>
        )}
      </div>

      {src && (
        <iframe
          ref={iframeRef}
          key={src}
          title="airpods"
          src={src}
          onLoad={() => {
            iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'airpods' }), '*');
            window.setTimeout(() => {
              post('setVolume', [volume]);
              post(muted ? 'mute' : 'unMute');
              post('playVideo');
            }, 600);
          }}
          allow="autoplay; encrypted-media"
          className="w-full h-[200px] rounded-lg border border-white/10 bg-black"
        />
      )}
    </div>
  );
}
