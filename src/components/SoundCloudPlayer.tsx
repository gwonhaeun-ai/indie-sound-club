// 사운드클라우드 공식 위젯 (광고 없이 재생, 하이라이트 지점으로 이동, 진행 시간 보고)
import React, { useEffect, useRef } from 'react';

/* eslint-disable @typescript-eslint/no-explicit-any */
let apiPromise: Promise<any> | null = null;
function loadApi(): Promise<any> {
  const w = window as any;
  if (w.SC?.Widget) return Promise.resolve(w.SC);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://w.soundcloud.com/player/api.js';
      s.async = true;
      s.onload = () => resolve(w.SC);
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

interface Props {
  url: string;
  /** 시작 지점(초) */
  startSec: number;
  playing: boolean;
  volume: number;
  muted: boolean;
  /** 하이라이트부터 흐른 실제 곡 시간(초) */
  onProgress?: (sec: number) => void;
  onEnded?: () => void;
  hlSec?: number;
}

export function SoundCloudPlayer({ url, startSec, playing, volume, muted, onProgress, onEnded, hlSec = 0 }: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const widget = useRef<any>(null);
  const cb = useRef({ onProgress, onEnded, hlSec });
  cb.current = { onProgress, onEnded, hlSec };
  const src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&auto_play=true&visual=false&show_comments=false&hide_related=true&show_reposts=false&color=%23f59e0b`;

  useEffect(() => {
    let cancelled = false;
    void loadApi()
      .then((SC) => {
        if (cancelled || !ref.current || !SC?.Widget) return;
        const w = SC.Widget(ref.current);
        widget.current = w;
        const E = SC.Widget.Events;
        w.bind(E.READY, () => {
          w.setVolume(muted ? 0 : volume);
          if (startSec > 0) w.seekTo(startSec * 1000);
          if (playing) w.play();
          else w.pause();
        });
        w.bind(E.PLAY_PROGRESS, (e: { currentPosition: number }) => {
          cb.current.onProgress?.(Math.max(0, Math.floor(e.currentPosition / 1000 - cb.current.hlSec)));
        });
        w.bind(E.FINISH, () => cb.current.onEnded?.());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      widget.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    widget.current?.setVolume(muted ? 0 : volume);
  }, [volume, muted]);
  useEffect(() => {
    if (!widget.current) return;
    if (playing) widget.current.play();
    else widget.current.pause();
  }, [playing]);

  return (
    <iframe
      ref={ref}
      key={src}
      title="SoundCloud"
      src={src}
      allow="autoplay"
      className="w-full h-[120px] rounded-lg border-0"
    />
  );
}
/* eslint-enable @typescript-eslint/no-explicit-any */
