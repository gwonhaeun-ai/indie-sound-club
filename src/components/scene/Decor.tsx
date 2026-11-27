// 클럽 분위기 소품: 공연 포스터, 네온사인, 화분, 스피커 스택, 미러볼, 러그, 굿즈 테이블, 펜던트 조명
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Box } from './Voxel';

function useCanvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, deps: unknown[]) {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    draw(ctx);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

const POSTERS = [
  { bg: '#f59e0b', fg: '#1c1917', title: 'LIVE\nTONIGHT', sub: 'INDIE SOUND CLUB · 8PM' },
  { bg: '#0ea5e9', fg: '#0b1020', title: '새벽\n라디오', sub: '어쿠스틱 나이트 · 12.06' },
  { bg: '#f43f5e', fg: '#fff1f2', title: 'NOISE\nPOP', sub: 'B1 STAGE · FREE ENTRY' },
  { bg: '#a3e635', fg: '#14240a', title: '첫 싱글\n발매', sub: '내 노래를 들려주세요' },
  { bg: '#e9d5ff', fg: '#3b0764', title: 'DREAM\nWAVE', sub: 'SAT · 9PM · DJ SET' },
  { bg: '#fde68a', fg: '#7c2d12', title: '골목\n음악회', sub: '홍대 · 연남 · 망원' },
];

function Poster({ i, position, rotation }: { i: number; position: [number, number, number]; rotation: [number, number, number] }) {
  const p = POSTERS[i % POSTERS.length];
  const tex = useCanvasTexture(
    256,
    360,
    (ctx) => {
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, 256, 360);
      ctx.fillStyle = p.fg;
      ctx.globalAlpha = 0.15;
      for (let k = 0; k < 6; k += 1) {
        ctx.beginPath();
        ctx.arc(40 + k * 40, 300 - (k % 2) * 40, 30 + k * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.font = '900 64px "Pretendard", "Noto Sans KR", sans-serif';
      p.title.split('\n').forEach((line, k) => ctx.fillText(line, 20, 90 + k * 70));
      ctx.font = '700 20px "Pretendard", "Noto Sans KR", sans-serif';
      ctx.fillText(p.sub, 20, 330);
      ctx.strokeStyle = p.fg;
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, 240, 344);
    },
    [i],
  );
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[1.15, 1.6]} />
      <meshStandardMaterial map={tex} roughness={0.9} />
    </mesh>
  );
}

function Neon({
  text,
  color,
  position,
  rotation,
  width,
}: {
  text: string;
  color: string;
  position: [number, number, number];
  rotation: [number, number, number];
  width: number;
}) {
  const tex = useCanvasTexture(
    1024,
    256,
    (ctx) => {
      ctx.clearRect(0, 0, 1024, 256);
      ctx.font = 'italic 900 140px "Pretendard", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = color;
      ctx.shadowBlur = 40;
      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      ctx.strokeText(text, 512, 128);
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, 512, 128);
    },
    [text, color],
  );
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((s) => {
    if (mat.current) mat.current.opacity = 0.85 + Math.sin(s.clock.elapsedTime * 2.3) * 0.08 + (Math.random() < 0.01 ? -0.4 : 0);
  });
  return (
    <group position={position} rotation={rotation}>
      <mesh>
        <planeGeometry args={[width, width / 4]} />
        <meshBasicMaterial ref={mat} map={tex} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <pointLight position={[0, 0, 0.6]} color={color} intensity={5} distance={6} decay={1.6} />
    </group>
  );
}

function Plant({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.32, 0.25, 0.6, 16]} />
        <meshStandardMaterial color="#c2410c" roughness={0.8} />
      </mesh>
      {[
        [0, 0.95, 0, 0.42],
        [0.22, 1.25, 0.1, 0.32],
        [-0.2, 1.3, -0.08, 0.34],
        [0.05, 1.6, 0.05, 0.28],
        [-0.1, 1.05, 0.22, 0.3],
      ].map(([x, y, z, r], k) => (
        <mesh key={k} position={[x, y, z]}>
          <sphereGeometry args={[r, 14, 12]} />
          <meshStandardMaterial color={k % 2 ? '#15803d' : '#22c55e'} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function SpeakerStack({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {[0, 1].map((k) => (
        <group key={k} position={[0, 0.7 + k * 1.35, 0]}>
          <Box size={[1.2, 1.3, 1]} color="#111114" round={0.06} />
          {[0.28, -0.28].map((y) => (
            <mesh key={y} position={[0, y, 0.51]}>
              <circleGeometry args={[0.24, 24]} />
              <meshStandardMaterial color="#27272a" roughness={0.5} />
            </mesh>
          ))}
          {[0.28, -0.28].map((y) => (
            <mesh key={`c${y}`} position={[0, y, 0.515]}>
              <circleGeometry args={[0.08, 16]} />
              <meshStandardMaterial color="#52525b" metalness={0.6} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function MirrorBall({ isPlaying }: { isPlaying: boolean }) {
  const g = useRef<THREE.Group>(null);
  const tex = useCanvasTexture(
    256,
    128,
    (ctx) => {
      for (let y = 0; y < 16; y += 1)
        for (let x = 0; x < 32; x += 1) {
          const v = 150 + Math.floor(Math.random() * 105);
          ctx.fillStyle = `rgb(${v},${v},${v + 10})`;
          ctx.fillRect(x * 8, y * 8, 7, 7);
        }
    },
    [],
  );
  useFrame((_s, d) => {
    if (g.current) g.current.rotation.y += d * (isPlaying ? 0.8 : 0.2);
  });
  return (
    <group position={[0, 6.6, 3]}>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 1.4, 6]} />
        <meshStandardMaterial color="#9ca3af" />
      </mesh>
      <group ref={g}>
        <mesh>
          <sphereGeometry args={[0.5, 24, 18]} />
          <meshStandardMaterial map={tex} metalness={0.9} roughness={0.15} emissive="#ffffff" emissiveIntensity={isPlaying ? 0.25 : 0.08} />
        </mesh>
      </group>
      <pointLight color="#e0f2fe" intensity={isPlaying ? 4 : 1} distance={10} decay={1.5} />
    </group>
  );
}

function Rug({ position, r, color, inner }: { position: [number, number, number]; r: number; color: string; inner: string }) {
  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <circleGeometry args={[r, 40]} />
        <meshStandardMaterial color={color} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.014, 0]}>
        <ringGeometry args={[r * 0.72, r * 0.8, 40]} />
        <meshStandardMaterial color={inner} roughness={1} />
      </mesh>
    </group>
  );
}

function PendantLamp({ position, color }: { position: [number, number, number]; color: string }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 2.4, 4]} />
        <meshStandardMaterial color="#1f2937" />
      </mesh>
      <mesh rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.32, 0.3, 20, 1, true]} />
        <meshStandardMaterial color="#111827" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.08, 0]}>
        <sphereGeometry args={[0.1, 12, 10]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} toneMapped={false} />
      </mesh>
      <pointLight position={[0, -0.3, 0]} color={color} intensity={3} distance={5} decay={1.6} />
    </group>
  );
}

function MerchTable({ position }: { position: [number, number, number] }) {
  const shirts = ['#f59e0b', '#38bdf8', '#f43f5e', '#e5e7eb'];
  return (
    <group position={position}>
      <Box size={[2.6, 0.9, 0.9]} position={[0, 0.45, 0]} color="#3f2a1d" round={0.05} />
      <Box size={[2.7, 0.06, 1.0]} position={[0, 0.92, 0]} color="#78350f" round={0.02} />
      {/* 바이닐 */}
      {[-0.9, -0.5].map((x, k) => (
        <group key={x} position={[x, 1.12, 0]} rotation={[-0.4, 0, 0]}>
          <Box size={[0.36, 0.36, 0.02]} color={k ? '#a855f7' : '#0ea5e9'} round={0} />
          <mesh position={[0, 0, 0.012]}>
            <circleGeometry args={[0.12, 20]} />
            <meshStandardMaterial color="#111" />
          </mesh>
        </group>
      ))}
      {/* 티셔츠 걸이 */}
      <Box size={[2.4, 0.05, 0.05]} position={[0, 2.2, -0.3]} color="#d4d4d8" round={0} />
      {shirts.map((c, k) => (
        <group key={c} position={[-0.9 + k * 0.6, 1.85, -0.3]}>
          <Box size={[0.44, 0.52, 0.04]} color={c} />
          <Box size={[0.64, 0.16, 0.04]} position={[0, 0.2, 0]} color={c} />
        </group>
      ))}
      <Neon text="MERCH" color="#f472b6" position={[0, 2.75, -0.32]} rotation={[0, 0, 0]} width={1.6} />
    </group>
  );
}

function Brick({ position, rotation, w, h }: { position: [number, number, number]; rotation: [number, number, number]; w: number; h: number }) {
  const tex = useCanvasTexture(
    512,
    256,
    (ctx) => {
      ctx.fillStyle = '#3a2f2c';
      ctx.fillRect(0, 0, 512, 256);
      for (let row = 0; row < 8; row += 1) {
        for (let col = -1; col < 9; col += 1) {
          const x = col * 64 + (row % 2 ? 32 : 0);
          const v = 95 + Math.floor(Math.random() * 40);
          ctx.fillStyle = `rgb(${v + 30},${v - 10},${v - 25})`;
          ctx.fillRect(x + 2, row * 32 + 2, 60, 28);
        }
      }
    },
    [],
  );
  useMemo(() => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(w / 4, h / 2);
  }, [tex, w, h]);
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial map={tex} roughness={1} />
    </mesh>
  );
}

export function Decor({ isPlaying }: { isPlaying: boolean }) {
  return (
    <group>
      {/* 벽돌 벽 (아래쪽 띠) */}
      <Brick position={[-13.98, 1.5, 3]} rotation={[0, Math.PI / 2, 0]} w={22} h={3} />
      <Brick position={[-9.5, 1.5, -13.97]} rotation={[0, 0, 0]} w={7} h={3} />
      <Brick position={[9.5, 1.5, -13.97]} rotation={[0, 0, 0]} w={7} h={3} />

      {/* 포스터: 왼쪽 벽 + 무대 양옆 */}
      {[-9, -7.4, 6, 7.6, 9.2].map((z, k) => (
        <Poster key={z} i={k} position={[-13.94, 2.3 + (k % 2) * 0.15, z]} rotation={[0, Math.PI / 2, (k % 2 ? 0.04 : -0.03)]} />
      ))}
      <Poster i={5} position={[-8.6, 2.6, -13.92]} rotation={[0, 0, 0.03]} />
      <Poster i={2} position={[8.6, 2.6, -13.92]} rotation={[0, 0, -0.04]} />

      {/* 네온사인 */}
      <Neon text="indie sound" color="#f472b6" position={[-13.9, 4.3, 0]} rotation={[0, Math.PI / 2, 0]} width={5} />
      <Neon text="LIVE" color="#22d3ee" position={[9.6, 4.6, -13.9]} rotation={[0, 0, 0]} width={2.4} />
      <Neon text="♪ 오늘의 노래" color="#facc15" position={[-9.6, 4.6, -13.9]} rotation={[0, 0, 0]} width={3.2} />

      {/* 스피커 스택 */}
      <SpeakerStack position={[-7.2, 0, -8.2]} />
      <SpeakerStack position={[7.2, 0, -8.2]} />

      {/* 화분 */}
      <Plant position={[-13.1, 0, 12.6]} scale={1.2} />
      <Plant position={[-13.1, 0, -6.6]} />
      <Plant position={[9.6, 0, -6.4]} scale={0.9} />
      <Plant position={[13.1, 0, 12.6]} scale={1.2} />
      <Plant position={[-4.6, 0, 12.8]} scale={0.8} />

      {/* 러그 */}
      <Rug position={[-7.5, 0, 5]} r={3.4} color="#7f1d1d" inner="#fbbf24" />
      <Rug position={[0, 0, 2.5]} r={3.2} color="#1e3a8a" inner="#38bdf8" />

      {/* 미러볼 + 펜던트 조명 */}
      <MirrorBall isPlaying={isPlaying} />
      {[
        [-7.5, 4.2, 2.5],
        [-7.5, 4.2, 7.5],
        [-2.5, 4.2, 9.5],
        [5.5, 4.2, 8.5],
      ].map((p, k) => (
        <PendantLamp key={k} position={p as [number, number, number]} color={['#fde68a', '#fda4af', '#a7f3d0', '#fde68a'][k]} />
      ))}

      {/* 굿즈 테이블 */}
      <MerchTable position={[7, 0, 12.6]} />
    </group>
  );
}
