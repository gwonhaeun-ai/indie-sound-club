import React, { useEffect, useRef } from 'react';
import { distanceGain, playCheers, playClap } from '../../utils/sfx';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { AvatarState, PropType } from '../../types/metaverse';
import { Box, HairKind, SHOE, VoxelHead } from './Voxel';

export interface LocalMotion {
  x: number;
  z: number;
  rotY: number;
  moving: boolean;
}

export const BUBBLE_MS = 6000;
const GESTURE_MS = 3000;

interface Props {
  avatar: AvatarState;
  isMe: boolean;
  isPlaying: boolean;
  now: number;
  hidden?: boolean;
  /** 이름표/말풍선 숨기기 (꾸미기 미리보기용) */
  hideLabel?: boolean;
  /** 앉은 의자 높이 (없으면 바닥에 앉음) */
  seatY?: number | null;
  /** 내 캐릭터는 서버 값 대신 로컬 위치를 매 프레임 따라감 */
  motion?: React.MutableRefObject<LocalMotion>;
  /** 효과음 거리 계산용 내 위치 */
  listener?: React.MutableRefObject<LocalMotion>;
}

const HAIR_COLORS = ['#1c1917', '#292524', '#3f2a1d', '#57534e', '#78350f'];
const HAIR_KINDS: HairKind[] = ['short', 'medium', 'short', 'bob', 'curly', 'long'];

function hashUid(uid: string) {
  let h = 0;
  for (let i = 0; i < uid.length; i += 1) h = (h * 31 + uid.charCodeAt(i)) >>> 0;
  return h;
}

function Prop({ type }: { type: PropType }) {
  if (type === 'drink')
    return (
      <group position={[0, -0.08, 0.06]}>
        <Box size={[0.1, 0.14, 0.1]} color="#fbbf24" emissive={0.25} />
        <Box size={[0.02, 0.1, 0.02]} position={[0.03, 0.1, 0]} color="#16a34a" />
      </group>
    );
  if (type === 'beer')
    return (
      <group position={[0, -0.05, 0.06]}>
        <Box size={[0.07, 0.18, 0.07]} color="#15803d" />
        <Box size={[0.04, 0.08, 0.04]} position={[0, 0.13, 0]} color="#15803d" />
      </group>
    );
  if (type === 'coffee')
    return (
      <group position={[0, -0.08, 0.06]}>
        <Box size={[0.09, 0.12, 0.09]} color="#f5f5f4" />
        <Box size={[0.1, 0.03, 0.1]} position={[0, 0.07, 0]} color="#78350f" />
      </group>
    );
  if (type === 'glowstick')
    return (
      <mesh position={[0, 0.04, 0.06]}>
        <boxGeometry args={[0.04, 0.34, 0.04]} />
        <meshStandardMaterial color="#a3e635" emissive="#a3e635" emissiveIntensity={2} toneMapped={false} />
      </mesh>
    );
  return null;
}

export function Avatar({ avatar, isMe, isPlaying, now, hidden, seatY, motion, listener, hideLabel }: Props) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const kneeL = useRef<THREE.Group>(null);
  const kneeR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const initialized = useRef(false);
  const phase = useRef(Math.random() * Math.PI * 2);

  const bubbleMs =
    avatar.chatBubbleAt && typeof avatar.chatBubbleAt.toMillis === 'function' ? avatar.chatBubbleAt.toMillis() : 0;
  const bubbleAge = bubbleMs ? now - bubbleMs : Infinity;
  const showBubble = Boolean(avatar.chatBubble) && bubbleAge >= -2000 && bubbleAge < BUBBLE_MS;
  const gestureRef = useRef<{ kind: 'cheers' | 'clap' | null; until: number }>({ kind: null, until: 0 });
  if (showBubble && bubbleAge < GESTURE_MS) {
    const kind = avatar.chatBubble.startsWith('🥂') ? 'cheers' : avatar.chatBubble.startsWith('👏') ? 'clap' : null;
    if (kind) gestureRef.current = { kind, until: bubbleMs + GESTURE_MS };
  }

  // 박수/짠 효과음: 새 제스처가 시작될 때 한 번만, 내 위치에서 멀수록 작게
  const soundedRef = useRef(0);
  useEffect(() => {
    if (!bubbleMs || soundedRef.current === bubbleMs) return;
    soundedRef.current = bubbleMs;
    if (Date.now() - bubbleMs > 2500) return; // 들어오기 전에 지난 제스처는 소리 없이
    const kind = avatar.chatBubble?.startsWith('🥂') ? 'cheers' : avatar.chatBubble?.startsWith('👏') ? 'clap' : null;
    if (!kind) return;
    const gain = isMe ? 1 : distanceGain(Math.hypot(avatar.x - (listener?.current.x ?? avatar.x), avatar.z - (listener?.current.z ?? avatar.z)));
    if (kind === 'clap') playClap(gain);
    else playCheers(gain);
  }, [bubbleMs, avatar.chatBubble, avatar.x, avatar.z, isMe, listener]);

  useFrame((state, delta) => {
    const g = root.current;
    if (!g) return;
    const t = state.clock.elapsedTime + phase.current;

    let walking = false;
    if (motion) {
      g.position.set(motion.current.x, g.position.y, motion.current.z);
      g.rotation.y = motion.current.rotY;
      walking = motion.current.moving;
    } else {
      if (!initialized.current) {
        g.position.set(avatar.x, 0, avatar.z);
        g.rotation.y = avatar.rotY;
        initialized.current = true;
      }
      const dx = avatar.x - g.position.x;
      const dz = avatar.z - g.position.z;
      walking = Math.hypot(dx, dz) > 0.05;
      const k = 1 - Math.exp(-delta * 4);
      g.position.x += dx * k;
      g.position.z += dz * k;
      let dr = avatar.rotY - g.rotation.y;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      g.rotation.y += dr * k;
    }

    // 무대 위(z < -7.5, 무대 폭 안)면 무대 높이만큼 올라서기
    const onStageNow = g.position.z < -7.4 && Math.abs(g.position.x) < 6;
    const far = !motion && Math.hypot(avatar.x - g.position.x, avatar.z - g.position.z) > 3;
    if (far) g.position.set(avatar.x, g.position.y, avatar.z);
    g.position.y += ((onStageNow ? 0.6 : 0) - g.position.y) * Math.min(1, delta * 8);

    const b = body.current;
    if (!b || !legL.current || !legR.current || !armL.current || !armR.current) return;

    let bodyY = 0;
    let sway = 0;
    let legSwing = 0;
    let legBend = 0;
    let armLx = 0;
    let armRx = 0;
    let armLz = 0.06;
    let armRz = -0.06;

    const pose = avatar.pose;
    const gesture = gestureRef.current.kind && Date.now() < gestureRef.current.until ? gestureRef.current.kind : null;

    if (walking) {
      legSwing = Math.sin(t * 9) * 0.6;
      armLx = -legSwing * 0.7;
      armRx = legSwing * 0.7;
      bodyY = Math.abs(Math.sin(t * 9)) * 0.04;
    } else if (pose === 'sit') {
      legBend = -Math.PI / 2;
      const hip = (seatY ?? 0.18) + 0.1;
      bodyY = hip - 0.72;
      armLx = -0.5;
      armRx = -0.5;
    } else if (pose === 'vibe') {
      const speed = isPlaying ? 7 : 3;
      bodyY = Math.abs(Math.sin(t * speed)) * (isPlaying ? 0.1 : 0.03);
      sway = Math.sin(t * speed * 0.5) * 0.1;
      if (avatar.propType === 'glowstick') {
        armRx = -2.6 + Math.sin(t * speed) * 0.4;
        armRz = -0.2 + Math.sin(t * speed * 0.5) * 0.4;
      } else {
        armRx = -0.5 + Math.sin(t * speed) * 0.4;
        armLx = -0.5 - Math.sin(t * speed) * 0.4;
      }
    } else if (pose === 'drink') {
      const sip = (Math.sin(t * 0.9) + 1) / 2;
      armRx = -0.6 - sip * 1.5;
      armRz = -0.15 - sip * 0.3;
    } else {
      bodyY = Math.sin(t * 1.6) * 0.012;
      armRx = -0.3;
      if (isPlaying) sway = Math.sin(t * 2.2) * 0.04;
    }

    if (avatar.shareAt && Date.now() - avatar.shareAt < 1600) {
      // 에어팟 건네기: 오른손을 앞으로 쭉
      armRx = -1.45;
      armRz = -0.1;
    }
    if (gesture === 'cheers') {
      // 잔을 앞으로 높이 들고 살짝 부딪히는 동작
      armRx = -1.9 + Math.sin(t * 10) * 0.08;
      armRz = 0.25;
    } else if (gesture === 'clap') {
      const c = Math.abs(Math.sin(t * 12));
      armLx = -1.35;
      armRx = -1.35;
      armLz = -0.15 - c * 0.35;
      armRz = 0.15 + c * 0.35;
    }

    b.position.y = bodyY;
    b.rotation.z = sway;
    legL.current.rotation.x = legBend || legSwing;
    legR.current.rotation.x = legBend || -legSwing;
    const knee = legBend ? (seatY == null ? 0.15 : Math.PI / 2) : walking ? Math.max(0, -legSwing) * 0.6 : 0;
    if (kneeL.current) kneeL.current.rotation.x = legBend ? knee : Math.max(0, legSwing) * 0.6;
    if (kneeR.current) kneeR.current.rotation.x = knee;
    armL.current.rotation.x = armLx;
    armR.current.rotation.x = armRx;
    armL.current.rotation.z = armLz;
    armR.current.rotation.z = armRz;
  });

  const h = hashUid(avatar.uid);
  const hairColor = avatar.hairColor || HAIR_COLORS[h % HAIR_COLORS.length];
  const hair = (avatar.hairStyle as HairKind) || HAIR_KINDS[(h >> 3) % HAIR_KINDS.length];
  const pants = avatar.pantsColor || '#334155';
  const shirt = '#f1f5f9';

  return (
    <group ref={root} visible={!hidden}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.011, 0]}>
        <circleGeometry args={[0.38, 20]} />
        <meshBasicMaterial color="#000" transparent opacity={0.25} depthWrite={false} />
      </mesh>
      {isMe && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.013, 0]}>
          <ringGeometry args={[0.42, 0.5, 32]} />
          <meshBasicMaterial color="#f59e0b" transparent opacity={0.9} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {avatar.pose === 'sit' && seatY == null && (
        <Box size={[0.5, 0.16, 0.5]} position={[0, 0.08, -0.05]} color="#57534e" />
      )}
      <group ref={body}>
        {/* legs: hip pivot → thigh, knee pivot → shin + shoe */}
        {[
          [legL, kneeL, -0.12],
          [legR, kneeR, 0.12],
        ].map(([ref, kref, x]) => (
          <group key={String(x)} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 0.72, 0]}>
            <Box size={[0.2, 0.36, 0.22]} position={[0, -0.18, 0]} color={pants} />
            <group ref={kref as React.RefObject<THREE.Group>} position={[0, -0.36, 0]}>
              <Box size={[0.19, 0.28, 0.2]} position={[0, -0.14, 0]} color={pants} />
              <Box size={[0.22, 0.1, 0.28]} position={[0, -0.31, 0.03]} color={SHOE} />
            </group>
          </group>
        ))}
        {/* torso: 재킷 + 안쪽 셔츠 */}
        <Box size={[0.52, 0.6, 0.3]} position={[0, 1.02, 0]} color={avatar.jacketColor} />
        <Box size={[0.2, 0.5, 0.01]} position={[0, 1.05, 0.155]} color={shirt} />
        {/* arms (shoulder pivot) */}
        <group ref={armL} position={[-0.34, 1.28, 0]}>
          <Box size={[0.16, 0.5, 0.18]} position={[0, -0.25, 0]} color={avatar.jacketColor} />
          <Box size={[0.14, 0.12, 0.14]} position={[0, -0.55, 0]} color={avatar.skinColor} />
        </group>
        <group ref={armR} position={[0.34, 1.28, 0]}>
          <Box size={[0.16, 0.5, 0.18]} position={[0, -0.25, 0]} color={avatar.jacketColor} />
          <Box size={[0.14, 0.12, 0.14]} position={[0, -0.55, 0]} color={avatar.skinColor} />
          <group position={[0, -0.6, 0]}>
            <Prop type={avatar.propType} />
          </group>
        </group>
        <VoxelHead
          skin={avatar.skinColor}
          hairColor={hairColor}
          hair={hair}
          hat={avatar.hatType}
          glasses={avatar.hasGlasses}
          earbuds={(avatar.earbuds === 1 ? 1 : avatar.earbuds ? 2 : 0) as 0 | 1 | 2}
        />

        {!hidden && !hideLabel && (
          <Html position={[0, 2.12, 0]} center zIndexRange={[15, 0]} distanceFactor={9} style={{ pointerEvents: 'none' }}>
            <div className="flex flex-col items-center gap-1 select-none" style={{ transform: 'translateY(-50%)' }}>
              {showBubble && (
                <div
                  className={`w-max break-words text-center rounded-xl shadow-lg leading-snug ${
                    avatar.z < -7.4 && Math.abs(avatar.x) < 6
                      ? 'max-w-[280px] px-4 py-2 text-[17px] font-semibold text-slate-900 bg-amber-200 ring-2 ring-amber-400'
                      : 'max-w-[200px] px-3 py-1.5 text-[13px] text-slate-900 bg-white'
                  }`}
                >
                  {avatar.z < -7.4 && Math.abs(avatar.x) < 6 ? '🎤 ' : ''}
                  {avatar.chatBubble}
                </div>
              )}
              {avatar.earbuds ? (
                <div className="px-2 py-0.5 text-[11px] rounded-md bg-white/90 text-slate-900 whitespace-nowrap max-w-[180px] truncate">
                  <span className="ear-notes">{avatar.earbuds === 1 ? '🎧💕' : '🎧'}</span> {avatar.earbuds === 1 ? '나눠 듣는 중 ♪' : avatar.earTitle ? avatar.earTitle : '에어팟 끼는 중'}
                </div>
              ) : null}
              <div
                className={`px-2 py-0.5 text-[12px] font-semibold rounded-md whitespace-nowrap ${
                  isMe ? 'bg-amber-500 text-slate-950' : 'bg-black/60 text-slate-100'
                }`}
              >
                {avatar.nickname}
              </div>
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}
