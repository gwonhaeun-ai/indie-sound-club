// 캐릭터 꾸미기: 3D 미리보기 + 고르는 버튼들 (입장 화면과 '내 캐릭터' 메뉴에서 같이 씀)
import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Check, Shuffle } from 'lucide-react';
import {
  AvatarLook,
  AvatarState,
  HAIR_PALETTE,
  HAIR_STYLE_OPTIONS,
  HAT_OPTIONS,
  JACKET_PALETTE,
  PANTS_PALETTE,
  PROP_OPTIONS,
  SKIN_PALETTE,
} from '../types/metaverse';
import { Avatar } from './scene/Avatar';

const LOOK_KEY = 'isc-look-v1';

export function loadSavedLook(): Partial<AvatarLook> {
  try {
    return JSON.parse(localStorage.getItem(LOOK_KEY) || '{}') as Partial<AvatarLook>;
  } catch {
    return {};
  }
}
export function saveLook(look: AvatarLook) {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {
    // ignore
  }
}

export function defaultLook(partial: Partial<AvatarLook> = {}): AvatarLook {
  return {
    nickname: '',
    jacketColor: JACKET_PALETTE[0].hex,
    skinColor: SKIN_PALETTE[1].hex,
    hatType: 'none',
    propType: 'drink',
    hasGlasses: false,
    hairStyle: 'short',
    hairColor: HAIR_PALETTE[1].hex,
    pantsColor: PANTS_PALETTE[0].hex,
    ...partial,
  };
}

export function randomLook(nickname: string): AvatarLook {
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];
  return {
    nickname,
    jacketColor: pick(JACKET_PALETTE).hex,
    skinColor: pick(SKIN_PALETTE).hex,
    hatType: pick(HAT_OPTIONS).id,
    propType: pick(PROP_OPTIONS).id,
    hasGlasses: Math.random() < 0.3,
    hairStyle: pick(HAIR_STYLE_OPTIONS).id,
    hairColor: pick(HAIR_PALETTE).hex,
    pantsColor: pick(PANTS_PALETTE).hex,
  };
}

function Turntable({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame((_s, d) => {
    if (g.current) g.current.rotation.y += d * 0.6;
  });
  return <group ref={g}>{children}</group>;
}

/** 빙글빙글 도는 3D 미리보기 */
export function LookPreview({ look, className = '' }: { look: AvatarLook; className?: string }) {
  const avatar: AvatarState = useMemo(
    () => ({
      uid: '__preview__',
      roomId: 'main-stage',
      nickname: look.nickname || '나',
      jacketColor: look.jacketColor,
      skinColor: look.skinColor,
      hatType: look.hatType,
      propType: look.propType,
      hasGlasses: look.hasGlasses,
      hairStyle: look.hairStyle,
      hairColor: look.hairColor,
      pantsColor: look.pantsColor,
      x: 0,
      z: 0,
      rotY: 0,
      pose: 'vibe',
      chatBubble: '',
      chatBubbleAt: null,
      lastActiveAt: null,
      createdAt: null,
      updatedAt: null,
    }),
    [look],
  );
  return (
    <div className={`relative rounded-xl bg-gradient-to-b from-[#1b2340] to-[#0f1424] overflow-hidden ${className}`}>
      <Canvas camera={{ position: [0, 1.25, 3.9], fov: 36 }} dpr={[1, 2]} onCreated={({ camera }) => camera.lookAt(0, 1.0, 0)}>
        <ambientLight intensity={1.1} />
        <directionalLight position={[2, 4, 3]} intensity={1.4} />
        <pointLight position={[-2, 2, 2]} color="#f472b6" intensity={6} distance={6} />
        <group position={[0, -0.05, 0]}>
          <Turntable>
            <Avatar avatar={avatar} isMe={false} isPlaying now={Date.now()} hideLabel />
          </Turntable>
        </group>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
          <circleGeometry args={[0.9, 40]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.25} />
        </mesh>
      </Canvas>
    </div>
  );
}

const swatch = (active: boolean) =>
  `w-8 h-8 rounded-full border-2 flex items-center justify-center cursor-pointer shrink-0 ${
    active ? 'border-amber-400 scale-110' : 'border-white/15'
  } transition-transform`;
const chip = (active: boolean) =>
  `px-2.5 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
    active ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold' : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
  }`;

function Swatches({
  items,
  value,
  onPick,
}: {
  items: { label: string; hex: string }[];
  value: string;
  onPick: (hex: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((c) => (
        <button
          key={c.hex}
          type="button"
          title={c.label}
          aria-label={c.label}
          onClick={() => onPick(c.hex)}
          className={swatch(value === c.hex)}
          style={{ backgroundColor: c.hex }}
        >
          {value === c.hex && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
        </button>
      ))}
    </div>
  );
}

/** 꾸미기 버튼들 (닉네임 칸은 각 화면에서 따로) */
export function LookEditor({ look, onChange }: { look: AvatarLook; onChange: (l: AvatarLook) => void }) {
  const set = (patch: Partial<AvatarLook>) => onChange({ ...look, ...patch });
  const row = (label: string, body: React.ReactNode) => (
    <div className="space-y-1.5">
      <span className="text-[11px] font-medium text-slate-400">{label}</span>
      {body}
    </div>
  );
  return (
    <div className="space-y-3.5">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => onChange(randomLook(look.nickname))}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-slate-300 bg-white/5 hover:bg-white/10 rounded-md cursor-pointer"
        >
          <Shuffle className="w-3 h-3" /> 랜덤으로 꾸미기
        </button>
      </div>
      {row('피부 톤', <Swatches items={SKIN_PALETTE} value={look.skinColor} onPick={(hex) => set({ skinColor: hex })} />)}
      {row(
        '머리 모양',
        <div className="flex flex-wrap gap-1.5">
          {HAIR_STYLE_OPTIONS.map((h) => (
            <button key={h.id} type="button" onClick={() => set({ hairStyle: h.id })} className={chip(look.hairStyle === h.id)}>
              {h.label}
            </button>
          ))}
        </div>,
      )}
      {row('머리색', <Swatches items={HAIR_PALETTE} value={look.hairColor} onPick={(hex) => set({ hairColor: hex })} />)}
      {row('상의', <Swatches items={JACKET_PALETTE} value={look.jacketColor} onPick={(hex) => set({ jacketColor: hex })} />)}
      {row('바지', <Swatches items={PANTS_PALETTE} value={look.pantsColor} onPick={(hex) => set({ pantsColor: hex })} />)}
      {row(
        '모자',
        <div className="flex flex-wrap gap-1.5">
          {HAT_OPTIONS.map((h) => (
            <button key={h.id} type="button" onClick={() => set({ hatType: h.id })} className={chip(look.hatType === h.id)}>
              {h.label}
            </button>
          ))}
          <button type="button" onClick={() => set({ hasGlasses: !look.hasGlasses })} className={chip(look.hasGlasses)}>
            👓 안경
          </button>
        </div>,
      )}
      {row(
        '손에 든 것',
        <div className="flex flex-wrap gap-1.5">
          {PROP_OPTIONS.map((p) => (
            <button key={p.id} type="button" onClick={() => set({ propType: p.id })} className={chip(look.propType === p.id)}>
              {p.label}
            </button>
          ))}
        </div>,
      )}
    </div>
  );
}
