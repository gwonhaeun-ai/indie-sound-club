// 복셀(블록) 스타일 캐릭터 공용 파츠
import React from 'react';
import { RoundedBox } from '@react-three/drei';

export type HatKind = 'none' | 'beanie' | 'cap' | 'bucket' | 'headphones';
export type HairKind = 'short' | 'medium' | 'long' | 'bob' | 'curly';

export const HEAD_Y = 1.58; // 머리 중심 높이

export function Box({
  size,
  position,
  color,
  emissive,
  rotation,
  round,
}: {
  size: [number, number, number];
  position?: [number, number, number];
  color: string;
  emissive?: number;
  rotation?: [number, number, number];
  /** 모서리 둥글기 (0 = 각진 블록). 기본은 가장 얇은 변 기준으로 둥글게 */
  round?: number;
}) {
  const minSide = Math.min(size[0], size[1], size[2]);
  const r = round ?? (minSide > 0.04 ? minSide * 0.42 : 0);
  const mat = (
    <meshStandardMaterial
      color={color}
      roughness={0.7}
      emissive={emissive ? color : '#000'}
      emissiveIntensity={emissive || 0}
    />
  );
  if (r <= 0) {
    return (
      <mesh position={position} rotation={rotation}>
        <boxGeometry args={size} />
        {mat}
      </mesh>
    );
  }
  return (
    <RoundedBox args={size} radius={Math.min(r, minSide / 2 - 0.001)} smoothness={3} position={position} rotation={rotation}>
      {mat}
    </RoundedBox>
  );
}

function Ball({
  r,
  position,
  color,
  scale,
}: {
  r: number;
  position?: [number, number, number];
  color: string;
  scale?: [number, number, number];
}) {
  return (
    <mesh position={position} scale={scale}>
      <sphereGeometry args={[r, 24, 18]} />
      <meshStandardMaterial color={color} roughness={0.65} />
    </mesh>
  );
}

const R = 0.3; // 머리 반지름 (둥근 머리)

/** 정면(+z)을 보는 둥근 머리 + 얼굴 */
export function VoxelHead({
  skin,
  hairColor,
  hair = 'short',
  hat = 'none',
  hatColor,
  glasses,
  earbuds = 0,
}: {
  skin: string;
  hairColor: string;
  hair?: HairKind;
  hat?: HatKind;
  hatColor?: string;
  glasses?: boolean;
  /** 에어팟: 0 없음, 1 오른쪽 한쪽(나눠끼기), 2 양쪽 */
  earbuds?: 0 | 1 | 2;
}) {
  const fz = R * 0.93;
  return (
    <group position={[0, HEAD_Y + 0.04, 0]}>
      <Ball r={R} color={skin} scale={[1.05, 0.98, 0.95]} />
      {/* ears */}
      {[-1, 1].map((s) => (
        <Ball key={`ear${s}`} r={0.06} position={[R * 1.02 * s, -0.02, 0]} color={skin} scale={[0.6, 1, 0.9]} />
      ))}
      {/* eyes: 동그란 눈 + 하이라이트 */}
      {[-1, 1].map((s) => (
        <group key={`e${s}`} position={[0.105 * s, 0.0, fz - 0.02]}>
          <Ball r={0.042} color="#1f2937" scale={[0.85, 1.1, 0.5]} />
          <Ball r={0.012} position={[0.012, 0.018, 0.02]} color="#ffffff" />
        </group>
      ))}
      {/* cheeks */}
      {[-1, 1].map((s) => (
        <Ball key={`c${s}`} r={0.045} position={[0.17 * s, -0.075, fz - 0.06]} color="#f9a8b4" scale={[1.1, 0.6, 0.3]} />
      ))}
      {/* smile */}
      <mesh position={[0, -0.075, fz - 0.005]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.04, 0.009, 8, 16, Math.PI]} />
        <meshStandardMaterial color="#9a3b3b" />
      </mesh>
      {glasses && (
        <group position={[0, 0.005, fz + 0.01]}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0.105 * s, 0, 0]}>
              <torusGeometry args={[0.065, 0.011, 8, 24]} />
              <meshStandardMaterial color="#111827" />
            </mesh>
          ))}
          <Box size={[0.07, 0.014, 0.014]} position={[0, 0.01, 0]} color="#111827" round={0} />
        </group>
      )}
      {earbuds > 0 &&
        (earbuds === 2 ? [-1, 1] : [1]).map((s) => (
          <group key={`pod${s}`} position={[R * 1.08 * s, -0.03, 0.02]}>
            <Ball r={0.035} color="#ffffff" />
            <Box size={[0.025, 0.09, 0.025]} position={[0, -0.06, 0.005]} color="#ffffff" round={0.012} />
          </group>
        ))}
      <VoxelHair kind={hair} color={hairColor} hidden={hat === 'beanie' || hat === 'bucket'} />
      <VoxelHat kind={hat} color={hatColor} />
    </group>
  );
}

/** 머리 위쪽을 덮는 반구 (thetaLength 만큼) */
function Cap({ r, theta, color, position, scale }: { r: number; theta: number; color: string; position?: [number, number, number]; scale?: [number, number, number] }) {
  return (
    <mesh position={position} scale={scale}>
      <sphereGeometry args={[r, 28, 18, 0, Math.PI * 2, 0, theta]} />
      <meshStandardMaterial color={color} roughness={0.75} side={2} />
    </mesh>
  );
}

function VoxelHair({ kind, color, hidden }: { kind: HairKind; color: string; hidden?: boolean }) {
  const back = (len: number, w = 0.5) => (
    <Box size={[w, len, 0.16]} position={[0, 0.05 - len / 2, -R * 0.78]} color={color} />
  );
  if (hidden) return back(0.32);
  const top = <Cap r={R + 0.03} theta={Math.PI * 0.5} color={color} position={[0, 0.0, -0.01]} scale={[1.08, 1.08, 1.0]} />;
  // 앞머리: 이마를 살짝 덮는 둥근 띠
  const fringe = (
    <mesh position={[0, 0.12, 0.02]} rotation={[-0.35, 0, 0]} scale={[1.08, 0.55, 1]}>
      <sphereGeometry args={[R + 0.035, 24, 12, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.28, Math.PI * 0.22]} />
      <meshStandardMaterial color={color} roughness={0.75} side={2} />
    </mesh>
  );
  const sides = (len: number) =>
    [-1, 1].map((s) => (
      <Box key={s} size={[0.12, len, 0.36]} position={[(R + 0.0) * s, 0.06 - len / 2, -0.05]} color={color} />
    ));
  if (kind === 'short') return <group>{top}{fringe}</group>;
  if (kind === 'medium') return <group>{top}{fringe}{back(0.36, 0.56)}{sides(0.26)}</group>;
  if (kind === 'long') return <group>{top}{fringe}{back(0.72, 0.6)}{sides(0.6)}</group>;
  if (kind === 'bob') return <group>{top}{fringe}{back(0.44, 0.62)}{sides(0.42)}</group>;
  return (
    <group>
      {top}
      {[
        [-0.18, 0.22, 0.14],
        [0.18, 0.22, 0.14],
        [0, 0.28, 0.02],
        [-0.22, 0.2, -0.14],
        [0.22, 0.2, -0.14],
        [0, 0.2, -0.24],
        [-0.3, 0.02, -0.08],
        [0.3, 0.02, -0.08],
      ].map((p, i) => (
        <Ball key={i} r={0.12} position={p as [number, number, number]} color={color} />
      ))}
    </group>
  );
}

function VoxelHat({ kind, color }: { kind: HatKind; color?: string }) {
  if (kind === 'beanie') {
    const c = color || '#b45309';
    return (
      <group>
        <Cap r={R + 0.05} theta={Math.PI * 0.52} color={c} position={[0, 0.02, 0]} />
        <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[R + 0.04, 0.045, 10, 28]} />
          <meshStandardMaterial color="#7c2d12" />
        </mesh>
        <Ball r={0.07} position={[0, R + 0.1, 0]} color="#fde68a" />
      </group>
    );
  }
  if (kind === 'cap') {
    const c = color || '#d9c7a1';
    return (
      <group>
        <Cap r={R + 0.04} theta={Math.PI * 0.42} color={c} position={[0, 0.04, 0]} />
        <mesh position={[0, 0.1, R + 0.06]} rotation={[-0.15, 0, 0]} scale={[1, 0.18, 1]}>
          <cylinderGeometry args={[0.2, 0.2, 0.12, 20, 1, false, -Math.PI / 2, Math.PI]} />
          <meshStandardMaterial color={c} />
        </mesh>
      </group>
    );
  }
  if (kind === 'bucket') {
    const c = color || '#a8a29e';
    return (
      <group>
        <Cap r={R + 0.05} theta={Math.PI * 0.45} color={c} position={[0, 0.04, 0]} />
        <mesh position={[0, 0.06, 0]}>
          <cylinderGeometry args={[R + 0.16, R + 0.2, 0.04, 28]} />
          <meshStandardMaterial color={c} />
        </mesh>
      </group>
    );
  }
  if (kind === 'headphones') {
    return (
      <group>
        <mesh position={[0, 0.02, 0]}>
          <torusGeometry args={[R + 0.06, 0.03, 8, 24, Math.PI]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[(R + 0.05) * s, -0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.1, 0.1, 0.08, 20]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
        ))}
      </group>
    );
  }
  return null;
}

export const SHOE = '#f5f5f4';
