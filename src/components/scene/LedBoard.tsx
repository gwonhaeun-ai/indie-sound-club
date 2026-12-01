import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { QueueMode, TrackRequest } from '../../types/metaverse';

interface Props {
  position: [number, number, number];
  width: number;
  height: number;
  accent: string;
  roomName: string;
  queueMode: QueueMode;
  currentTitle: string;
  currentArtist: string;
  queue: TrackRequest[];
  isPlaying: boolean;
  performerName?: string;
}

const FONT = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

/** 무대 위 전광판: 지금 곡(NOW) + 다음 곡(NEXT). 선착순 방은 홍보 문구도 표시 */
export function LedBoard(props: Props) {
  const { position, width, height, accent, roomName, queueMode, currentTitle, currentArtist, queue, isPlaying, performerName = "" } = props;
  const W = 1280;
  const H = Math.round((W * height) / width);

  const { canvas, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { canvas: c, texture: tex };
  }, [W, H]);

  const promo = Boolean(performerName);
  void queueMode;
  // TOP 리스트 순위대로: 지금 곡 다음 순위 2곡
  const curIdx = queue.findIndex((t) => t.title === currentTitle && t.artist === currentArtist);
  const playing = curIdx >= 0 ? queue[curIdx] : undefined;
  const next = queue.length > 1 ? [1, 2].map((k) => queue[(curIdx + k + queue.length) % queue.length]).filter((t, k, arr) => t && t.id !== playing?.id && arr.indexOf(t) === k) : [];
  const key = `${playing?.id}:${playing?.note}|${next.map((t) => `${t.id}:${t.votes}`).join('|')}`;

  useEffect(() => {
    const draw = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let y = 0; y < H; y += 6) for (let x = (y / 6) % 2 ? 3 : 0; x < W; x += 6) ctx.fillRect(x, y, 2, 2);

      const pad = 48;
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = accent;
      ctx.font = `700 34px ${FONT}`;
      ctx.fillText(
        fitText(ctx, promo ? `🎤 홍보 무대 ON STAGE · ${performerName}` : `${roomName} · TOP 리스트 순위대로`, W - pad * 2),
        pad,
        66,
      );

      ctx.fillStyle = '#f8fafc';
      ctx.font = `800 56px ${FONT}`;
      const nowText = currentTitle
        ? `NOW: ${currentTitle} — ${currentArtist}${isPlaying ? '' : ' (일시정지)'}`
        : 'NOW: 무대 대기 중 · TOP 리스트에 곡을 올려주세요';
      ctx.fillText(fitText(ctx, nowText, W - pad * 2), pad, 150);

      let y = 214;
      if (promo && playing?.note) {
        ctx.fillStyle = '#fde68a';
        ctx.font = `600 34px ${FONT}`;
        ctx.fillText(fitText(ctx, `홍보 · ${playing.note}`, W - pad * 2), pad, y);
        y += 56;
      }

      ctx.fillStyle = 'rgba(241,245,249,0.85)';
      ctx.font = `600 32px ${FONT}`;
      const nextText = next.length
        ? `NEXT: ${next
            .map((t) => `${t.title} — ${t.artist} (♥${t.votes})`)
            .join('   /   ')}`
        : 'NEXT: TOP 리스트에 다음 곡을 올려주세요';
      ctx.fillText(fitText(ctx, nextText, W - pad * 2), pad, y);
      texture.needsUpdate = true;
    };
    draw();
    let cancelled = false;
    if (document.fonts?.ready) void document.fonts.ready.then(() => !cancelled && draw());
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvas, texture, accent, roomName, promo, performerName, currentTitle, currentArtist, key, isPlaying]);

  return (
    <group position={position}>
      <mesh position={[0, 0, -0.14]}>
        <boxGeometry args={[width + 0.4, height + 0.4, 0.12]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, -0.07]}>
        <boxGeometry args={[width + 0.16, height + 0.16, 0.1]} />
        <meshBasicMaterial color="#93c5fd" toneMapped={false} />
      </mesh>
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}
