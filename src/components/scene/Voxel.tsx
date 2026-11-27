// 복셀(블록) 스타일 캐릭터 공용 파츠
import React from 'react';

export type HatKind = 'none' | 'beanie' | 'cap' | 'bucket' | 'headphones';
export type HairKind = 'short' | 'medium' | 'long' | 'bob' | 'curly';

const HEAD = 0.5; // 머리 정육면체 한 변
export const HEAD_Y = 1.58; // 머리 중심 높이

export function Box({
  size,
  position,
  color,
  emissive,
  rotation,
}: {
  size: [number, number, number];
  position?: [number, number, number];
  color: string;
  emissive?: number;
  rotation?: [number, number, number];
}) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        roughness={0.85}
        emissive={emissive ? color : '#000'}
        emissiveIntensity={emissive || 0}
      />
    </mesh>
  );
}

/** 정면(+z)을 보는 블록 머리 + 얼굴 */
export function VoxelHead({
  skin,
  hairColor,
  hair = 'short',
  hat = 'none',
  hatColor,
  glasses,
}: {
  skin: string;
  hairColor: string;
  hair?: HairKind;
  hat?: HatKind;
  hatColor?: string;
  glasses?: boolean;
}) {
  const f = HEAD / 2 + 0.002; // 얼굴 표면
  return (
    <group position={[0, HEAD_Y, 0]}>
      <Box size={[HEAD, HEAD, HEAD]} color={skin} />
      {/* eyes */}
      {[-1, 1].map((s) => (
        <Box key={`e${s}`} size={[0.06, 0.08, 0.01]} position={[0.1 * s, 0.02, f]} color="#1f2937" />
      ))}
      {/* cheeks */}
      {[-1, 1].map((s) => (
        <Box key={`c${s}`} size={[0.08, 0.04, 0.01]} position={[0.16 * s, -0.06, f]} color="#f9a8b4" />
      ))}
      {/* smile */}
      <Box size={[0.1, 0.025, 0.01]} position={[0, -0.1, f]} color="#9a3b3b" />
      {glasses && (
        <group position={[0, 0.02, f + 0.01]}>
          {[-1, 1].map((s) => (
            <group key={s} position={[0.1 * s, 0, 0]}>
              <Box size={[0.13, 0.02, 0.01]} position={[0, 0.055, 0]} color="#111827" />
              <Box size={[0.13, 0.02, 0.01]} position={[0, -0.055, 0]} color="#111827" />
              <Box size={[0.02, 0.13, 0.01]} position={[-0.055, 0, 0]} color="#111827" />
              <Box size={[0.02, 0.13, 0.01]} position={[0.055, 0, 0]} color="#111827" />
            </group>
          ))}
          <Box size={[0.08, 0.02, 0.01]} position={[0, 0.02, 0]} color="#111827" />
        </group>
      )}
      <VoxelHair kind={hair} color={hairColor} hidden={hat === 'beanie' || hat === 'bucket'} />
      <VoxelHat kind={hat} color={hatColor} />
    </group>
  );
}

function VoxelHair({ kind, color, hidden }: { kind: HairKind; color: string; hidden?: boolean }) {
  const h = HEAD / 2;
  const top = <Box size={[HEAD + 0.04, 0.12, HEAD + 0.04]} position={[0, h + 0.02, 0]} color={color} />;
  const fringe = <Box size={[HEAD + 0.04, 0.1, 0.06]} position={[0, h - 0.06, h - 0.0]} color={color} />;
  const back = (len: number) => (
    <Box size={[HEAD + 0.04, len, 0.08]} position={[0, h - len / 2, -h - 0.02]} color={color} />
  );
  const sides = (len: number) =>
    [-1, 1].map((s) => (
      <Box key={s} size={[0.06, len, HEAD + 0.02]} position={[(h + 0.02) * s, h - len / 2, -0.02]} color={color} />
    ));
  if (hidden) return back(0.3);
  if (kind === 'short') return <group>{top}{fringe}{back(0.25)}{sides(0.18)}</group>;
  if (kind === 'medium') return <group>{top}{fringe}{back(0.42)}{sides(0.3)}</group>;
  if (kind === 'long') return <group>{top}{fringe}{back(0.75)}{sides(0.55)}</group>;
  if (kind === 'bob') return <group>{top}{fringe}{back(0.5)}{sides(0.46)}</group>;
  return (
    <group>
      {top}
      {[
        [-0.2, h + 0.1, 0.12],
        [0.2, h + 0.1, 0.12],
        [0, h + 0.14, 0],
        [-0.2, h + 0.1, -0.15],
        [0.2, h + 0.1, -0.15],
        [-0.28, h - 0.1, -0.1],
        [0.28, h - 0.1, -0.1],
      ].map((p, i) => (
        <Box key={i} size={[0.16, 0.16, 0.16]} position={p as [number, number, number]} color={color} />
      ))}
      {back(0.35)}
    </group>
  );
}

function VoxelHat({ kind, color }: { kind: HatKind; color?: string }) {
  const h = HEAD / 2;
  if (kind === 'beanie') {
    const c = color || '#b45309';
    return (
      <group>
        <Box size={[HEAD + 0.06, 0.24, HEAD + 0.06]} position={[0, h + 0.04, 0]} color={c} />
        <Box size={[HEAD + 0.08, 0.08, HEAD + 0.08]} position={[0, h - 0.1, 0]} color="#7c2d12" />
        <Box size={[0.1, 0.1, 0.1]} position={[0, h + 0.2, 0]} color="#fde68a" />
      </group>
    );
  }
  if (kind === 'cap') {
    const c = color || '#d9c7a1';
    return (
      <group>
        <Box size={[HEAD + 0.06, 0.16, HEAD + 0.06]} position={[0, h + 0.06, 0]} color={c} />
        <Box size={[HEAD + 0.02, 0.04, 0.22]} position={[0, h - 0.01, h + 0.1]} color={c} />
      </group>
    );
  }
  if (kind === 'bucket') {
    const c = color || '#a8a29e';
    return (
      <group>
        <Box size={[HEAD + 0.04, 0.2, HEAD + 0.04]} position={[0, h + 0.06, 0]} color={c} />
        <Box size={[HEAD + 0.26, 0.04, HEAD + 0.26]} position={[0, h - 0.04, 0]} color={c} />
      </group>
    );
  }
  if (kind === 'headphones') {
    return (
      <group>
        <Box size={[HEAD + 0.12, 0.06, 0.1]} position={[0, h + 0.12, 0]} color="#111827" />
        {[-1, 1].map((s) => (
          <group key={s}>
            <Box size={[0.06, 0.3, 0.1]} position={[(h + 0.06) * s, h - 0.04, 0]} color="#111827" />
            <Box size={[0.1, 0.2, 0.18]} position={[(h + 0.06) * s, -0.04, 0]} color="#ef4444" />
          </group>
        ))}
      </group>
    );
  }
  return null;
}

export const SHOE = '#f5f5f4';
