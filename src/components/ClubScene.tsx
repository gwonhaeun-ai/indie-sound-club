import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AmbienceType,
  AvatarState,
  BandMemberVisual,
  CameraMode,
  QueueMode,
  RoomId,
  TrackRequest,
} from '../types/metaverse';
import { Avatar, LocalMotion } from './scene/Avatar';
import { BandMember } from './scene/BandMember';
import { LedBoard } from './scene/LedBoard';
import { Box } from './scene/Voxel';
import { Decor } from './scene/Decor';
import { FlyingPods } from './scene/FlyingPods';
import { ArtistScreens } from './scene/ArtistScreens';

interface Props {
  roomId: RoomId;
  avatars: AvatarState[];
  currentUid: string;
  ambience: AmbienceType;
  isPlaying: boolean;
  cameraMode: CameraMode;
  roomName: string;
  queueMode: QueueMode;
  currentTitle: string;
  currentArtist: string;
  queue: TrackRequest[];
  bandMembers: BandMemberVisual[];
  bandActiveCount: number;
  onLocalMove: (x: number, z: number, rotY: number) => void;
  onBarDrink: (x: number, z: number, rotY: number) => void;
  onSeat?: (x: number, z: number, rotY: number) => void;
  /** 값이 바뀔 때마다 가까운 의자로 걸어가 앉음 */
  sitRequest?: number;
  /** 지금 곡 아티스트 사진 */
  artistImageUrl?: string;
  /** 홍보 무대: 무대에 올라간 사람 */
  stagePerformerUid?: string;
  stagePerformerName?: string;
  stageNote?: string;
}

// ---------- 공간 설정 ----------
const ROOM_THEMES: Record<RoomId, { floor: string; plank: string; wall: string; accent: string; stage: string }> = {
  'main-stage': { floor: '#5f5955', plank: '#4f4a46', wall: '#4b4646', accent: '#f59e0b', stage: '#4a3b34' },
  'lounge-bar': { floor: '#6b5544', plank: '#5a4637', wall: '#4d3f37', accent: '#fb923c', stage: '#5a4032' },
  'vinyl-corner': { floor: '#4f5961', plank: '#434c53', wall: '#3e464d', accent: '#22d3ee', stage: '#3b4249' },
};

const AMBIENCE: Record<AmbienceType, { colors: string[]; ambient: number; speed: number; beam: number; bg: string }> = {
  club: { colors: ['#f59e0b', '#ec4899', '#8b5cf6'], ambient: 0.95, speed: 0.6, beam: 0.08, bg: '#26232a' },
  encore: { colors: ['#f8fafc', '#22d3ee', '#f43f5e', '#facc15'], ambient: 1.1, speed: 1.7, beam: 0.13, bg: '#2a2430' },
  chill: { colors: ['#6366f1', '#0ea5e9', '#a78bfa'], ambient: 0.65, speed: 0.22, beam: 0.06, bg: '#1b1d29' },
};

const STAGE_W = 12;
const STAGE_FRONT_Z = -7.5;
const BAR_X = 11.2;
const BAR_HALF_Z = 4.5;
const BOUNDS = { minX: -13.2, maxX: 13.2, minZ: STAGE_FRONT_Z + 0.5, maxZ: 13 };

const TABLES: [number, number][] = [
  [-7.5, 2.5],
  [-7.5, 7.5],
  [-2.5, 9.5],
  [5.5, 8.5],
];

export interface Seat {
  x: number;
  z: number;
  y: number;
  rotY: number;
}

export const SEATS: Seat[] = [
  // bar stools (바를 바라봄)
  ...[-3.2, -1.6, 0, 1.6, 3.2].map((z) => ({ x: BAR_X - 1.25, z, y: 0.8, rotY: Math.PI / 2 })),
  // sofas (left wall)
  ...[-3, 3].flatMap((cz) => [-0.75, 0, 0.75].map((dz) => ({ x: -12.25, z: cz + dz, y: 0.55, rotY: Math.PI / 2 }))),
  // cocktail table stools
  ...TABLES.flatMap(([tx, tz]) =>
    [-1, 1].map((s) => ({ x: tx + 0.95 * s, z: tz, y: 0.7, rotY: s > 0 ? -Math.PI / 2 : Math.PI / 2 })),
  ),
];

function clampToVenue(x: number, z: number): [number, number] {
  let nx = Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, x));
  let nz = Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, z));
  if (nz > -BAR_HALF_Z - 0.5 && nz < BAR_HALF_Z + 0.5 && nx > BAR_X - 1.0) nx = BAR_X - 1.0;
  for (const [tx, tz] of TABLES) {
    const dx = nx - tx;
    const dz = nz - tz;
    const d = Math.hypot(dx, dz);
    if (d < 0.55 && d > 0.0001) {
      nx = tx + (dx / d) * 0.55;
      nz = tz + (dz / d) * 0.55;
    }
  }
  return [nx, nz];
}

function usePlankTexture(base: string, line: string) {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 8; i += 1) {
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.03)';
        ctx.fillRect(0, i * 64, 512, 64);
        ctx.fillStyle = line;
        ctx.fillRect(0, i * 64, 512, 3);
        ctx.fillRect((i * 157) % 512, i * 64, 3, 64);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(7, 7);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [base, line]);
}

const BULB_COLORS = ['#fde68a', '#fda4af', '#a7f3d0', '#bae6fd', '#fde68a', '#f9a8d4', '#a7f3d0', '#fde68a'];

// ---------- 공연장 ----------
function Venue({
  roomId,
  ambience,
  isPlaying,
  onFloorClick,
  onBarClick,
  onSeatClick,
}: {
  roomId: RoomId;
  ambience: AmbienceType;
  isPlaying: boolean;
  onFloorClick: (p: THREE.Vector3) => void;
  onBarClick: (p: THREE.Vector3) => void;
  onSeatClick: (seat: Seat) => void;
}) {
  const theme = ROOM_THEMES[roomId];
  const amb = AMBIENCE[ambience];
  const floorTex = usePlankTexture(theme.floor, theme.plank);
  const beams = useRef<THREE.Group[]>([]);
  const lights = useRef<THREE.PointLight[]>([]);
  const bulbs = useRef<THREE.MeshStandardMaterial[]>([]);
  const colorObjs = useMemo(() => amb.colors.map((c) => new THREE.Color(c)), [amb.colors]);

  useFrame((state) => {
    const t = state.clock.elapsedTime * amb.speed * (isPlaying ? 1 : 0.35);
    beams.current.forEach((g, i) => {
      if (!g) return;
      g.rotation.z = Math.sin(t * 1.3 + i * 1.7) * 0.4;
      g.rotation.x = 0.3 + Math.sin(t * 0.9 + i) * 0.18;
    });
    lights.current.forEach((l, i) => {
      if (!l) return;
      l.color.copy(colorObjs[(i + Math.floor(t)) % colorObjs.length]);
      l.position.x = Math.sin(t + i * 2.1) * 4;
      l.intensity = isPlaying ? 14 : 6;
    });
    bulbs.current.forEach((m, i) => {
      if (!m) return;
      m.emissiveIntensity = isPlaying ? 0.6 + 0.5 * Math.max(0, Math.sin(state.clock.elapsedTime * 3 + i)) : 0.5;
    });
  });

  const clickGuard = (fn: (e: ThreeEvent<MouseEvent>) => void) => (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return;
    e.stopPropagation();
    fn(e);
  };
  const floorClick = clickGuard((e) => onFloorClick(e.point));
  const barClick = clickGuard((e) => onBarClick(e.point));

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} onClick={floorClick}>
        <planeGeometry args={[28, 28]} />
        <meshStandardMaterial map={floorTex} roughness={0.8} />
      </mesh>

      <mesh position={[0, 4.5, -14]}>
        <planeGeometry args={[28, 9]} />
        <meshStandardMaterial color={theme.wall} roughness={1} />
      </mesh>
      {[-14, 14].map((x) => (
        <mesh key={x} position={[x, 4.5, 0]} rotation={[0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
          <planeGeometry args={[28, 9]} />
          <meshStandardMaterial color={theme.wall} roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, 3.5, -13.9]}>
        <planeGeometry args={[STAGE_W + 2, 7]} />
        <meshStandardMaterial color="#1f1d22" roughness={1} />
      </mesh>

      {/* stage */}
      <Box size={[STAGE_W, 0.6, 6.4]} position={[0, 0.3, -10.7]} color={theme.stage} />
      <mesh position={[0, 0.61, -10.7]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[STAGE_W, 6.4]} />
        <meshStandardMaterial color="#5b4a41" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.58, STAGE_FRONT_Z + 0.01]}>
        <planeGeometry args={[STAGE_W, 0.04]} />
        <meshBasicMaterial color={theme.accent} toneMapped={false} />
      </mesh>

      {/* amps */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 4.6, 0.6, -11.6]}>
          <Box size={[1.6, 1.3, 0.9]} position={[0, 0.65, 0]} color="#1c1917" />
          <Box size={[1.4, 0.26, 0.02]} position={[0, 1.12, 0.46]} color="#f59e0b" emissive={0.15} />
          <Box size={[1.3, 0.75, 0.02]} position={[0, 0.48, 0.46]} color="#292524" />
        </group>
      ))}
      {[-3, 0, 3].map((x) => (
        <Box key={x} size={[1, 0.34, 0.5]} position={[x, 0.78, -7.95]} rotation={[-0.4, 0, 0]} color="#18181b" />
      ))}

      {/* string lights */}
      <Box size={[STAGE_W + 1, 0.08, 0.08]} position={[0, 4.0, -8.6]} color="#cbd5e1" />
      {BULB_COLORS.map((c, i) => (
        <mesh key={i} position={[-5.5 + i * 1.57, 3.72, -8.6]}>
          <sphereGeometry args={[0.16, 12, 10]} />
          <meshStandardMaterial
            ref={(m) => {
              if (m) bulbs.current[i] = m;
            }}
            color={c}
            emissive={c}
            emissiveIntensity={0.6}
          />
        </mesh>
      ))}

      {/* light beams */}
      {[-4, 0, 4].map((x, i) => (
        <group
          key={x}
          position={[x, 7.2, -8.4]}
          ref={(g) => {
            if (g) beams.current[i] = g;
          }}
        >
          <mesh position={[0, -3.2, 0]}>
            <coneGeometry args={[1.1, 6.4, 24, 1, true]} />
            <meshBasicMaterial
              color={amb.colors[i % amb.colors.length]}
              transparent
              opacity={isPlaying ? amb.beam : amb.beam * 0.3}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
      {[0, 1, 2].map((i) => (
        <pointLight
          key={i}
          ref={(l) => {
            if (l) lights.current[i] = l;
          }}
          position={[0, 4, -8 + i * 0.5]}
          distance={14}
          decay={1.6}
        />
      ))}

      {/* bar */}
      <group>
        <Box size={[1.2, 1.1, BAR_HALF_Z * 2]} position={[BAR_X, 0.55, 0]} color="#6b4226" />
        <mesh position={[BAR_X, 0.6, 0]} onClick={barClick}>
          <boxGeometry args={[1.3, 1.25, BAR_HALF_Z * 2 + 0.1]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <Box size={[1.45, 0.08, BAR_HALF_Z * 2 + 0.2]} position={[BAR_X, 1.14, 0]} color="#d6a26b" />
        <mesh position={[13.6, 2.2, 0]} onClick={barClick}>
          <boxGeometry args={[0.6, 3.2, 8]} />
          <meshStandardMaterial color="#3b2a1f" />
        </mesh>
        {[1.4, 2.3, 3.2].map((y) =>
          Array.from({ length: 12 }).map((_, i) => {
            const hue = ['#22c55e', '#f59e0b', '#ef4444', '#38bdf8', '#e5e7eb', '#a855f7'][(i + Math.round(y * 3)) % 6];
            return (
              <Box key={`${y}-${i}`} size={[0.14, 0.4, 0.14]} position={[13.2, y + 0.2, -3.6 + i * 0.65]} color={hue} emissive={0.25} />
            );
          }),
        )}
        <pointLight position={[12, 3.2, 0]} color="#fbbf24" intensity={6} distance={8} decay={1.5} />
        <mesh position={[13.28, 4.3, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[3.2, 0.6]} />
          <meshBasicMaterial color={theme.accent} toneMapped={false} />
        </mesh>
      </group>

      {/* sofas */}
      {[-3, 3].map((z) => (
        <group key={z} position={[-12.5, 0, z]} onClick={clickGuard(() => onSeatClick({ x: -12.25, z, y: 0.55, rotY: Math.PI / 2 }))}>
          <Box size={[1, 0.5, 2.6]} position={[0, 0.25, 0]} color={roomId === 'lounge-bar' ? '#9a3412' : '#3730a3'} />
          <Box size={[0.3, 0.8, 2.6]} position={[-0.45, 0.65, 0]} color={roomId === 'lounge-bar' ? '#7c2d12' : '#312e81'} />
        </group>
      ))}

      {/* cocktail tables */}
      {TABLES.map(([x, z]) => (
        <group key={`${x},${z}`} position={[x, 0, z]}>
          <mesh position={[0, 0.5, 0]}>
            <coneGeometry args={[0.35, 1.0, 16]} />
            <meshStandardMaterial color="#d1d5db" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, 1.04, 0]}>
            <cylinderGeometry args={[0.55, 0.55, 0.06, 24]} />
            <meshStandardMaterial color="#e5e7eb" metalness={0.3} roughness={0.4} />
          </mesh>
          <Box size={[0.12, 0.16, 0.12]} position={[0.15, 1.15, 0.1]} color="#fbbf24" emissive={0.2} />
        </group>
      ))}

      {/* stools (클릭하면 앉기) */}
      {SEATS.filter((s) => s.y > 0.6).map((seat, i) => (
        <group key={i} position={[seat.x, 0, seat.z]} onClick={clickGuard(() => onSeatClick(seat))}>
          <mesh position={[0, seat.y / 2, 0]}>
            <cylinderGeometry args={[0.04, 0.12, seat.y, 8]} />
            <meshStandardMaterial color="#71717a" metalness={0.7} />
          </mesh>
          <mesh position={[0, seat.y, 0]}>
            <cylinderGeometry args={[0.22, 0.22, 0.08, 16]} />
            <meshStandardMaterial color={seat.y > 0.75 ? '#7f1d1d' : '#e5e7eb'} />
          </mesh>
        </group>
      ))}

      {roomId === 'vinyl-corner' &&
        Array.from({ length: 30 }).map((_, i) => (
          <Box
            key={i}
            size={[0.3, 0.7, 0.04]}
            position={[-13.7, 1 + Math.floor(i / 10) * 0.9, -9 + (i % 10) * 0.5]}
            color={['#22d3ee', '#f472b6', '#facc15', '#a3e635', '#f97316'][i % 5]}
          />
        ))}
    </group>
  );
}

type Pending = { kind: 'bar' } | { kind: 'seat'; seat: Seat } | null;

// ---------- 내 캐릭터 조작 + 카메라 ----------
function LocalController({
  motion,
  cameraMode,
  enabled,
  target,
  pending,
  onLocalMove,
  onBarDrink,
  onSeat,
  yawDelta,
  pitch,
  zoom,
  myPose,
}: {
  motion: React.MutableRefObject<LocalMotion>;
  cameraMode: CameraMode;
  enabled: boolean;
  target: React.MutableRefObject<THREE.Vector3 | null>;
  pending: React.MutableRefObject<Pending>;
  onLocalMove: (x: number, z: number, rotY: number) => void;
  onBarDrink: (x: number, z: number, rotY: number) => void;
  onSeat?: (x: number, z: number, rotY: number) => void;
  yawDelta: React.MutableRefObject<number>;
  pitch: React.MutableRefObject<number>;
  zoom: React.MutableRefObject<number>;
  myPose: string;
}) {
  const { camera } = useThree();
  const keys = useRef<Set<string>>(new Set());
  const lastSent = useRef(0);
  const dirty = useRef(false);
  const camPos = useRef(new THREE.Vector3(0, 4, 9));
  const camLook = useRef(new THREE.Vector3(0, 1.5, 0));

  useEffect(() => {
    const isTyping = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };
    const down = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'e'].includes(k)) {
        keys.current.add(k);
        if (k.startsWith('arrow')) e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const m = motion.current;
    const k = keys.current;
    let moved = false;

    if (enabled) {
      if (yawDelta.current !== 0) {
        m.rotY -= yawDelta.current;
        yawDelta.current = 0;
        dirty.current = true;
      }
      const turn = (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0);
      const fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
      const strafe = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
      if (turn) {
        m.rotY += turn * 2.4 * delta;
        dirty.current = true;
      }
      if (fwd || strafe) {
        target.current = null;
        pending.current = null;
        const speed = 3.4 * delta;
        const fx = Math.sin(m.rotY);
        const fz = Math.cos(m.rotY);
        [m.x, m.z] = clampToVenue(m.x + (fx * fwd - fz * strafe) * speed, m.z + (fz * fwd + fx * strafe) * speed);
        moved = true;
      } else if (target.current) {
        const dx = target.current.x - m.x;
        const dz = target.current.z - m.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.08) {
          target.current = null;
          const p = pending.current;
          pending.current = null;
          if (p) {
            m.moving = false;
            lastSent.current = state.clock.elapsedTime;
            dirty.current = false;
            if (p.kind === 'bar') {
              m.rotY = Math.PI / 2;
              onBarDrink(m.x, m.z, m.rotY);
            } else {
              m.x = p.seat.x;
              m.z = p.seat.z;
              m.rotY = p.seat.rotY;
              onSeat?.(m.x, m.z, m.rotY);
            }
            return;
          }
        } else {
          const desired = Math.atan2(dx, dz);
          let dr = desired - m.rotY;
          dr = Math.atan2(Math.sin(dr), Math.cos(dr));
          m.rotY += dr * Math.min(1, delta * 10);
          const step = Math.min(dist, 3.4 * delta);
          const nx = m.x + (dx / dist) * step;
          const nz = m.z + (dz / dist) * step;
          if (pending.current?.kind === 'seat') {
            m.x = nx;
            m.z = nz;
          } else {
            [m.x, m.z] = clampToVenue(nx, nz);
          }
          moved = true;
        }
      }
      m.rotY = Math.atan2(Math.sin(m.rotY), Math.cos(m.rotY));
    }

    m.moving = moved;
    if (moved) dirty.current = true;

    const now = state.clock.elapsedTime;
    if (dirty.current && (now - lastSent.current > 0.2 || !moved)) {
      lastSent.current = now;
      dirty.current = false;
      onLocalMove(m.x, m.z, m.rotY);
    }

    const fx = Math.sin(m.rotY);
    const fz = Math.cos(m.rotY);
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    const sitting = myPose === 'sit' && !m.moving;
    if (cameraMode === 'first') {
      const eye = sitting ? 1.25 : 1.6;
      desiredPos.set(m.x + fx * 0.3, eye, m.z + fz * 0.3);
      desiredLook.set(m.x + fx * 6, eye + Math.tan(pitch.current) * 6, m.z + fz * 6);
    } else {
      const d = zoom.current;
      desiredPos.set(m.x - fx * d, 1.4 + d * 0.5, m.z - fz * d);
      desiredLook.set(m.x + fx * 7, 1.9, m.z + fz * 7);
    }
    const lerp = 1 - Math.exp(-delta * (cameraMode === 'first' ? 18 : 6));
    camPos.current.lerp(desiredPos, lerp);
    camLook.current.lerp(desiredLook, lerp);
    camera.position.copy(camPos.current);
    // 1인칭 '리듬': 위아래로 흔들림
    if (cameraMode === 'first' && myPose === 'vibe' && !m.moving) {
      const bob = Math.abs(Math.sin(state.clock.elapsedTime * 6.5)) * 0.14;
      camera.position.y += bob;
      camera.lookAt(camLook.current.x, camLook.current.y + bob * 0.6, camLook.current.z);
    } else {
      camera.lookAt(camLook.current);
    }
  });

  return null;
}

function Band({
  members,
  activeCount,
  isPlaying,
  hideVocal,
}: {
  members: BandMemberVisual[];
  activeCount: number;
  isPlaying: boolean;
  hideVocal?: boolean;
}) {
  const byRole = (role: BandMemberVisual['role']) => members.find((m) => m.role === role);
  const order: BandMemberVisual['role'][] = ['vocal', 'guitar', 'bass', 'drums'];
  const active = new Set(order.slice(0, Math.max(1, Math.min(4, activeCount))));
  const spots: Record<BandMemberVisual['role'], [number, number, number]> = {
    guitar: [-3, 0.6, -9.4],
    vocal: [0, 0.6, -8.9],
    bass: [3, 0.6, -9.4],
    drums: [0, 0.6, -11.6],
  };
  return (
    <group>
      {order.map((role) => {
        const m = byRole(role);
        if (!m) return null;
        // 홍보 무대면 보컬 자리는 올린 사람이 서고, 밴드는 뒤에서 반주
        if (hideVocal) {
          if (role === 'vocal') return null;
        } else if (!active.has(role)) return null;
        return <BandMember key={role} member={m} position={spots[role]} isPlaying={isPlaying} />;
      })}
    </group>
  );
}

function SceneBg({ color }: { color: string }) {
  const { scene } = useThree();
  useEffect(() => {
    scene.fog = new THREE.Fog(color, 22, 48);
    scene.background = new THREE.Color(color);
  }, [scene, color]);
  return null;
}

function nearestSeat(x: number, z: number, maxD: number): Seat | null {
  let best: Seat | null = null;
  let bestD = maxD;
  for (const s of SEATS) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

export function ClubScene(props: Props) {
  const {
    roomId,
    avatars,
    currentUid,
    ambience,
    isPlaying,
    cameraMode,
    roomName,
    queueMode,
    currentTitle,
    currentArtist,
    queue,
    bandMembers,
    bandActiveCount,
    onLocalMove,
    onBarDrink,
    onSeat,
    sitRequest = 0,
    artistImageUrl = '',
  } = props;

  const theme = ROOM_THEMES[roomId];
  const amb = AMBIENCE[ambience];
  const me = avatars.find((a) => a.uid === currentUid) || null;

  const motion = useRef<LocalMotion>({ x: me?.x ?? 0, z: me?.z ?? 2.2, rotY: me?.rotY ?? Math.PI, moving: false });
  const { stagePerformerUid = '', stagePerformerName = '', stageNote = '' } = props;
  const iAmOnStage = Boolean(stagePerformerUid) && stagePerformerUid === currentUid;
  const beforeStage = useRef<{ x: number; z: number; rotY: number } | null>(null);
  // 내 곡 차례: 무대 마이크 앞으로 올라갔다가, 끝나면 원래 자리로
  useEffect(() => {
    const m = motion.current;
    if (iAmOnStage) {
      if (!beforeStage.current) beforeStage.current = { x: m.x, z: m.z, rotY: m.rotY };
      target.current = null;
      m.x = 0;
      m.z = -8.75;
      m.rotY = 0;
      m.moving = false;
      lastLocalInput.current = Date.now();
      props.onLocalMove(0, -8.75, 0);
    } else if (beforeStage.current) {
      const b = beforeStage.current;
      beforeStage.current = null;
      m.x = b.x;
      m.z = b.z;
      m.rotY = b.rotY;
      lastLocalInput.current = Date.now();
      props.onLocalMove(b.x, b.z, b.rotY);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iAmOnStage]);
  const target = useRef<THREE.Vector3 | null>(null);
  const pending = useRef<Pending>(null);
  const yawDelta = useRef(0);
  const pitch = useRef(0);
  const zoom = useRef(5);
  const lastLocalInput = useRef(0);
  const syncKey = useRef('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!me) return;
    const key = `${roomId}:${me.uid}`;
    const m = motion.current;
    const idle = !m.moving && !target.current && Date.now() - lastLocalInput.current > 1500;
    const far = Math.hypot(me.x - m.x, me.z - m.z) > 0.5;
    if (key !== syncKey.current || (idle && far)) {
      syncKey.current = key;
      m.x = me.x;
      m.z = me.z;
      m.rotY = me.rotY;
    }
  }, [roomId, me?.uid, me?.x, me?.z, me?.rotY, me]);

  const seatTaken = (seat: Seat) =>
    avatars.some((a) => a.uid !== currentUid && a.pose === 'sit' && Math.hypot(a.x - seat.x, a.z - seat.z) < 0.3);

  const goToSeat = (seat: Seat) => {
    if (!me || seatTaken(seat)) return false;
    target.current = new THREE.Vector3(seat.x, 0, seat.z);
    pending.current = { kind: 'seat', seat };
    lastLocalInput.current = Date.now();
    return true;
  };

  // '앉기' 버튼: 가까운 빈 의자로 가서 앉기 (근처에 없으면 그 자리에 앉기)
  const lastSitRequest = useRef(sitRequest);
  useEffect(() => {
    if (sitRequest === lastSitRequest.current) return;
    lastSitRequest.current = sitRequest;
    const m = motion.current;
    const free = SEATS.filter((s) => !seatTaken(s)).sort(
      (a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z),
    );
    const seat = free[0];
    if (seat && Math.hypot(seat.x - m.x, seat.z - m.z) < 14 && goToSeat(seat)) return;
    onSeat?.(m.x, m.z, m.rotY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sitRequest]);

  const handleMove = (x: number, z: number, rotY: number) => {
    lastLocalInput.current = Date.now();
    onLocalMove(x, z, rotY);
  };

  const drag = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, active: true };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current.active) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current.x = e.clientX;
    drag.current.y = e.clientY;
    yawDelta.current += dx * 0.006;
    pitch.current = Math.max(-0.6, Math.min(0.6, pitch.current - dy * 0.004));
    lastLocalInput.current = Date.now();
  };
  const onPointerUp = () => {
    drag.current.active = false;
  };
  const onWheel = (e: React.WheelEvent) => {
    zoom.current = Math.max(2.5, Math.min(10, zoom.current + e.deltaY * 0.004));
  };

  return (
    <div
      className="absolute inset-0 touch-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      onWheel={onWheel}
    >
      <Canvas dpr={[1, 1.75]} camera={{ fov: 60, near: 0.1, far: 80, position: [0, 4, 9] }} gl={{ antialias: true }}>
        <SceneBg color={amb.bg} />
        <ambientLight intensity={amb.ambient} />
        <hemisphereLight args={['#f5f5f4', '#3f3a36', amb.ambient * 0.9]} />
        <directionalLight position={[4, 10, 8]} intensity={1.1} />
        <directionalLight position={[-6, 6, -4]} intensity={0.35} />
        <spotLight position={[0, 8, -4]} angle={0.6} penumbra={0.6} intensity={isPlaying ? 50 : 25} distance={20} color="#fff7ed" />

        <Venue
          roomId={roomId}
          ambience={ambience}
          isPlaying={isPlaying}
          onFloorClick={(p) => {
            pending.current = null;
            const [x, z] = clampToVenue(p.x, p.z);
            target.current = new THREE.Vector3(x, 0, z);
            lastLocalInput.current = Date.now();
          }}
          onBarClick={(p) => {
            const z = Math.max(-BAR_HALF_Z + 0.4, Math.min(BAR_HALF_Z - 0.4, p.z));
            target.current = new THREE.Vector3(BAR_X - 1.0, 0, z);
            pending.current = { kind: 'bar' };
            lastLocalInput.current = Date.now();
          }}
          onSeatClick={(seat) => {
            // 앉기 기능은 뺐어요: 의자를 누르면 그 옆으로 걸어가기만
            pending.current = null;
            const [x, z] = clampToVenue(seat.x + 0.6, seat.z + 0.6);
            target.current = new THREE.Vector3(x, 0, z);
            lastLocalInput.current = Date.now();
          }}
        />

        <LedBoard
          position={[0, 5.9, -13.4]}
          width={9}
          height={2.4}
          accent={theme.accent}
          roomName={roomName}
          queueMode={queueMode}
          currentTitle={currentTitle}
          currentArtist={currentArtist}
          queue={queue}
          isPlaying={isPlaying}
          performerName={stagePerformerName}
        />

        <ArtistScreens url={currentTitle ? artistImageUrl : ''} />
        <Decor isPlaying={isPlaying} />

        {stagePerformerUid && (
          <group>
            <pointLight position={[0, 3.2, -7.6]} intensity={18} distance={6} decay={1.6} color="#fff1c1" />
            <mesh position={[0, 0.62, -8.75]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.9, 32]} />
              <meshBasicMaterial color="#fde68a" transparent opacity={0.35} toneMapped={false} depthWrite={false} />
            </mesh>
          </group>
        )}
        <Band
          hideVocal={Boolean(stagePerformerUid)}
          members={bandMembers}
          activeCount={currentTitle ? bandActiveCount : 4}
          isPlaying={isPlaying && Boolean(currentTitle)}
        />

        {avatars.map((a) => {
          const isMe = a.uid === currentUid;
          const pos = isMe ? motion.current : a;
          const seat = a.pose === 'sit' ? nearestSeat(pos.x, pos.z, 0.35) : null;
          return (
            <Avatar
              key={`${roomId}:${a.uid}`}
              avatar={a}
              isMe={isMe}
              isPlaying={isPlaying}
              now={now}
              seatY={seat ? seat.y : null}
              hidden={isMe && cameraMode === 'first'}
              motion={isMe ? motion : undefined}
              listener={motion}
            />
          );
        })}
        <FlyingPods avatars={avatars} listener={motion} />

        <LocalController
          motion={motion}
          cameraMode={cameraMode}
          enabled={Boolean(me) && !iAmOnStage}
          target={target}
          pending={pending}
          onLocalMove={handleMove}
          onBarDrink={onBarDrink}
          onSeat={onSeat}
          yawDelta={yawDelta}
          pitch={pitch}
          zoom={zoom}
          myPose={me?.pose || 'idle'}
        />
      </Canvas>

      <div className="pointer-events-none fixed right-4 bottom-32 z-10 hidden xl:block text-right text-[11px] leading-relaxed text-slate-200 bg-black/40 rounded-lg px-3 py-2">
        <p>W A S D · 방향키 이동 / Q E 옆걸음</p>
        <p>바닥 클릭으로 걸어가기 · 드래그로 둘러보기 · 휠로 줌</p>
        <p>다른 사람 옆에서 에어팟 나눠끼기 · V 시점 · H 컨트롤</p>
      </div>
    </div>
  );
}
