import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Speaker, Volume2, VolumeX } from 'lucide-react';
import { RoomState } from '../types/metaverse';
import { getPlatformLabel, getSpotifyEmbedUrl } from '../utils/musicPlatforms';
import { readHighlight } from '../utils/highlight';
import { SoundCloudPlayer } from './SoundCloudPlayer';

const inClaudePreview = () => typeof (window as unknown as { claude?: { use?: unknown } }).claude?.use === 'function';

interface Props {
  /** 에어팟 모드일 때 카드 숨기기 (재생은 음소거로 유지) */
  collapsed?: boolean;
  room: RoomState | null;
  volume: number;
  muted: boolean;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onTrackEnded: () => void;
  /** 한 곡 재생 길이(초) */
  playSeconds: number;
  /** 광고를 뺀 실제 곡 재생 시간(초) 보고 */
  onProgress?: (sec: number) => void;
}

/**
 * 클럽 스피커: YouTube 공식 플레이어를 카드 안에 작게 보여주며 틀고 (유튜브 약관상 플레이어가 보여야 함),
 * 모든 관객이 같은 곡/같은 지점을 듣도록 startedAt 기준으로 시작 위치를 맞춥니다.
 * Spotify·SoundCloud 는 작은 임베드, 멜론 등은 원곡 링크로 안내합니다.
 */
export function MusicPlayerEmbed({ room, volume, muted, collapsed, onVolumeChange, onToggleMute, onTrackEnded, playSeconds, onProgress }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const endedForRef = useRef<string>('');
  const [ready, setReady] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => setImgFailed(false), [room?.bandImageUrl]);

  // 사운드클라우드 링크면 광고 없는 사운드클라우드로 틀고, 유튜브는 예비로만
  const isSoundCloud = room?.currentPlatform === 'soundcloud' && Boolean(room?.currentUrl);
  const youtubeId = isSoundCloud ? '' : room?.currentYoutubeId || '';
  const trackId = room?.currentTrackId || '';
  const isPlaying = Boolean(room?.isPlaying);

  // 같은 곡이 진행 중이면 그 지점부터 재생 (첫 마운트 기준)
  const startSeconds = useMemo(() => {
    const ms =
      room?.startedAt && typeof room.startedAt.toMillis === 'function' ? room.startedAt.toMillis() : 0;
    const hl = readHighlight(room?.currentUrl || '');
    if (!ms) return hl;
    const diff = Math.floor((Date.now() - ms) / 1000);
    return hl + (diff > 0 && diff < playSeconds ? diff : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackId, youtubeId]);

  // 곡이 바뀔 때만 끝 지점을 정함 (중간에 리스트 길이가 바뀌어도 플레이어를 다시 만들지 않게)
  const endSeconds = useMemo(
    () => readHighlight(room?.currentUrl || '') + playSeconds,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trackId, youtubeId],
  );
  const ytSrc = youtubeId
    ? `https://www.youtube.com/embed/${encodeURIComponent(youtubeId)}?enablejsapi=1&autoplay=1&playsinline=1&controls=1&rel=0&start=${startSeconds}&end=${endSeconds}&origin=${encodeURIComponent(window.location.origin)}`
    : '';

  const post = (func: string, args: unknown[] = []) => {
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  };

  useEffect(() => {
    setReady(false);
    endedForRef.current = '';
  }, [ytSrc]);

  // 플레이어 상태 수신 (곡 종료 → 다음 곡)
  useEffect(() => {
    if (!ytSrc) return;
    const onMsg = (ev: MessageEvent) => {
      if (typeof ev.origin !== 'string' || !ev.origin.includes('youtube.com')) return;
      let data: { event?: string; info?: { playerState?: number } | number } | null = null;
      try {
        data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
      } catch {
        return;
      }
      if (!data) return;
      if (data.event === 'onReady') setReady(true);
      if (data.event === 'infoDelivery' && typeof data.info === 'object' && data.info) {
        const info = data.info as { currentTime?: number; playerState?: number };
        if (typeof info.currentTime === 'number' && onProgressRef.current) {
          const hlNow = readHighlight(room?.currentUrl || '');
          // 광고 중에는 곡 시간이 움직이지 않으므로, 실제 곡이 흐른 만큼만 셈
          onProgressRef.current(Math.max(0, Math.floor(info.currentTime - hlNow)));
        }
      }
      const state =
        data.event === 'onStateChange'
          ? (data.info as number)
          : data.event === 'infoDelivery' && typeof data.info === 'object'
            ? data.info?.playerState
            : undefined;
      if (state === 0 && endedForRef.current !== trackId) {
        endedForRef.current = trackId;
        onTrackEnded();
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [ytSrc, trackId, onTrackEnded]);

  // 볼륨·재생 상태 동기화
  useEffect(() => {
    if (!ytSrc) return;
    post('setVolume', [volume]);
    post(muted ? 'mute' : 'unMute');
    post(isPlaying && !collapsed ? 'playVideo' : 'pauseVideo');
  }, [ytSrc, ready, volume, muted, isPlaying, collapsed]);

  // 에어팟을 빼고 돌아오면 다른 사람들이 듣는 지점으로 다시 맞추기
  const wasCollapsed = useRef(false);
  useEffect(() => {
    if (collapsed) {
      wasCollapsed.current = true;
      return;
    }
    if (!wasCollapsed.current || !ytSrc) return;
    wasCollapsed.current = false;
    const ms =
      room?.startedAt && typeof room.startedAt.toMillis === 'function' ? room.startedAt.toMillis() : 0;
    const hl = readHighlight(room?.currentUrl || '');
    const diff = ms ? Math.floor((Date.now() - ms) / 1000) : 0;
    post('seekTo', [hl + Math.max(0, Math.min(diff, playSeconds - 1)), true]);
    if (isPlaying) post('playVideo');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collapsed]);

  const handleLoad = () => {
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'club-speaker' }), '*');
    window.setTimeout(() => {
      post('setVolume', [volume]);
      post(muted ? 'mute' : 'unMute');
      if (!isPlaying) post('pauseVideo');
    }, 600);
  };

  const spotifyEmbed = room?.currentPlatform === 'spotify' ? getSpotifyEmbedUrl(room.currentUrl) : null;
  const soundcloudEmbed =
    isSoundCloud && room?.currentUrl ? room.currentUrl : null;

  if (!room?.currentTrackId) {
    return (
      <div className={`fixed left-4 top-28 z-20 w-[min(300px,calc(100vw-2rem))] bg-[#0e121d]/92 border border-white/10 rounded-xl px-3.5 py-3 shadow-lg ${collapsed ? 'hidden' : ''}`}>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Speaker className="w-4 h-4 text-slate-500" />
          클럽 스피커 대기 중
        </div>
      </div>
    );
  }

  return (
    <div className={`fixed left-4 top-28 z-20 w-[min(300px,calc(100vw-2rem))] bg-[#0e121d]/92 border border-white/10 rounded-xl px-3.5 py-3 shadow-lg space-y-2.5 ${collapsed ? 'invisible pointer-events-none' : ''}`}>
      {room.bandImageUrl && !imgFailed && !(youtubeId && !inClaudePreview()) ? (
        <img
          key={room.bandImageUrl}
          src={room.bandImageUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-28 object-cover rounded-lg border border-white/10"
        />
      ) : null}
      <div className="flex items-center gap-2">
        <div className="flex items-end gap-[3px] h-4 w-5 shrink-0" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="eq-bar w-[3px] rounded-sm bg-amber-400"
              style={{
                height: isPlaying ? '100%' : '30%',
                animation: isPlaying ? `eq 0.${6 + i}s ease-in-out ${i * 0.1}s infinite alternate` : 'none',
              }}
            />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-slate-400">클럽 스피커 · {getPlatformLabel(room.currentPlatform)}</p>
          <p className="text-xs font-semibold text-slate-100 truncate">
            {room.currentArtist} — {room.currentTitle}
          </p>
        </div>
      </div>

      {ytSrc && !inClaudePreview() && (
        <iframe
          ref={iframeRef}
          key={ytSrc}
          title="club-speaker"
          src={ytSrc}
          onLoad={handleLoad}
          allow="autoplay; encrypted-media"
          className="w-full h-[200px] rounded-lg border border-white/10 bg-black"
        />
      )}

      {youtubeId && !inClaudePreview() ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '소리 켜기' : '음소거'}
            className="p-1.5 rounded-md text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={muted ? 0 : volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="볼륨"
            className="flex-1 accent-amber-500"
          />
          <span className="font-mono-num text-[11px] text-slate-400 w-7 text-right">{muted ? 0 : volume}</span>
        </div>
      ) : spotifyEmbed ? (
        <iframe
          title="Spotify"
          src={spotifyEmbed}
          className="w-full h-[80px] rounded-lg border-0"
          allow="autoplay; clipboard-write; encrypted-media"
          loading="lazy"
        />
      ) : soundcloudEmbed ? (
        <SoundCloudPlayer
          url={soundcloudEmbed}
          startSec={startSeconds}
          hlSec={readHighlight(room.currentUrl)}
          playing={isPlaying && !collapsed}
          volume={volume}
          muted={muted}
          onProgress={onProgress}
          onEnded={onTrackEnded}
        />
      ) : (
        <a
          href={room.currentUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-1.5 w-full py-2 text-xs font-medium text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          {getPlatformLabel(room.currentPlatform)}에서 이어 듣기
        </a>
      )}

      {youtubeId && !inClaudePreview() && (
        <button
          type="button"
          onClick={() => {
            post('unMute');
            post('setVolume', [volume]);
            post('playVideo');
            if (muted) onToggleMute();
          }}
          className="w-full py-1.5 text-[11px] font-medium text-slate-200 bg-white/5 hover:bg-white/10 rounded-lg cursor-pointer"
        >
          🔊 소리가 안 들리면 눌러주세요 (광고는 플레이어에서 건너뛸 수 있어요)
        </button>
      )}
      {inClaudePreview() ? (
        <p className="text-[10px] leading-snug text-amber-200/80">
          이 미리보기 화면은 보안 정책상 외부 플레이어(유튜브 등) 소리가 막혀 있어요. 위 링크로 들어주세요. 직접 실행하거나 배포한 주소에서는 클럽 스피커로 바로 나와요.
        </p>
      ) : (
        !youtubeId && (
          <p className="text-[10px] leading-snug text-slate-500">
            유튜브 영상 링크(youtu.be/…)로 신청하면 클럽 스피커로 바로 재생돼요.
          </p>
        )
      )}

    </div>
  );
}
