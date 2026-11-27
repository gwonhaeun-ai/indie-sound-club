import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BandMemberVisual } from '../../types/metaverse';
import { Box, SHOE, VoxelHead } from './Voxel';

function MicStand({ height = 1.45 }: { height?: number }) {
  return (
    <group position={[0, 0, 0.55]}>
      <Box size={[0.3, 0.03, 0.3]} position={[0, 0.015, 0]} color="#27272a" />
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[0.018, 0.018, height, 8]} />
        <meshStandardMaterial color="#9ca3af" metalness={0.8} roughness={0.3} />
      </mesh>
      <Box size={[0.07, 0.07, 0.16]} position={[0, height + 0.02, -0.08]} rotation={[0.4, 0, 0]} color="#111827" />
    </group>
  );
}

function Guitar({ bass }: { bass?: boolean }) {
  const neck = bass ? 0.85 : 0.65;
  return (
    <group position={[0.02, 0.92, 0.22]} rotation={[0, 0, 1.05]}>
      <Box size={[0.34, 0.42, 0.08]} color={bass ? '#e5e7eb' : '#f97316'} />
      <Box size={[0.14, 0.14, 0.09]} position={[0, -0.02, 0]} color={bass ? '#1f2937' : '#fde68a'} />
      <Box size={[0.06, neck, 0.05]} position={[0, 0.21 + neck / 2, 0]} color="#d6a26b" />
      <Box size={[0.1, 0.12, 0.06]} position={[0, 0.27 + neck, 0]} color="#3f2a1d" />
    </group>
  );
}

function DrumKit() {
  return (
    <group position={[0, 0, 0.8]}>
      <mesh position={[0, 0.32, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.32, 0.32, 0.36, 20]} />
        <meshStandardMaterial color="#e5e7eb" />
      </mesh>
      <mesh position={[0, 0.32, 0.24]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.27, 0.27, 0.01, 20]} />
        <meshStandardMaterial color="#f43f5e" />
      </mesh>
      {[-0.32, 0.32].map((x) => (
        <mesh key={x} position={[x, 0.72, -0.05]}>
          <cylinderGeometry args={[0.15, 0.15, 0.16, 16]} />
          <meshStandardMaterial color="#e5e7eb" />
        </mesh>
      ))}
      {[
        [-0.7, 1.2, 0.0],
        [0.7, 1.25, 0.05],
      ].map((p, i) => (
        <group key={i} position={p as [number, number, number]}>
          <mesh rotation={[0.25, 0, i ? -0.2 : 0.2]}>
            <cylinderGeometry args={[0.3, 0.3, 0.015, 24]} />
            <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, -0.6, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 1.2, 6]} />
            <meshStandardMaterial color="#9ca3af" metalness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

interface Props {
  member: BandMemberVisual;
  position: [number, number, number];
  rotationY?: number;
  isPlaying: boolean;
}

export function BandMember({ member, position, rotationY = 0, isPlaying }: Props) {
  const body = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const seated = member.role === 'drums';
  const torsoW = member.gender === 'female' ? 0.46 : 0.52;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (!body.current || !armL.current || !armR.current || !head.current) return;
    const k = isPlaying ? 1 : 0.12;
    if (member.role === 'drums') {
      armL.current.rotation.x = -1.0 + Math.sin(t * 14) * 0.45 * k;
      armR.current.rotation.x = -1.0 + Math.sin(t * 14 + Math.PI) * 0.45 * k;
      head.current.rotation.x = Math.sin(t * 7) * 0.1 * k;
    } else if (member.role === 'vocal') {
      body.current.rotation.z = Math.sin(t * 2.2) * 0.05 * k;
      armR.current.rotation.x = -0.9 + Math.sin(t * 2) * 0.2 * k;
      armL.current.rotation.x = -0.3 + Math.sin(t * 1.3) * 0.5 * k;
      head.current.rotation.x = Math.sin(t * 2.2) * 0.05 * k;
    } else {
      armR.current.rotation.x = -0.7 + Math.sin(t * (member.role === 'guitar' ? 16 : 9)) * 0.2 * k;
      armL.current.rotation.x = -1.0;
      armL.current.rotation.z = 0.45;
      head.current.rotation.x = Math.abs(Math.sin(t * 4)) * 0.15 * k;
      body.current.position.y = Math.abs(Math.sin(t * 4)) * 0.03 * k;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {seated && <Box size={[0.42, 0.42, 0.42]} position={[0, 0.21, -0.05]} color="#27272a" />}
      {seated ? <DrumKit /> : <MicStand />}
      {member.role === 'guitar' && <Guitar />}
      {member.role === 'bass' && <Guitar bass />}
      <group ref={body} position={[0, seated ? -0.28 : 0, 0]}>
        {[-1, 1].map((s) => (
          <group key={s} position={[0.12 * s, 0.72, 0]} rotation={[seated ? -Math.PI / 2 : 0, 0, 0]}>
            <Box size={[0.2, 0.62, 0.22]} position={[0, -0.31, 0]} color={member.pantsColor} />
            <Box size={[0.22, 0.1, 0.28]} position={[0, -0.67, 0.03]} color={SHOE} />
          </group>
        ))}
        <Box size={[torsoW, 0.6, 0.3]} position={[0, 1.02, 0]} color={member.shirtColor} />
        <group ref={armL} position={[-(torsoW / 2 + 0.08), 1.28, 0]}>
          <Box size={[0.16, 0.5, 0.18]} position={[0, -0.25, 0]} color={member.shirtColor} />
          <Box size={[0.14, 0.12, 0.14]} position={[0, -0.55, 0]} color={member.skinColor} />
          {seated && <Box size={[0.03, 0.34, 0.03]} position={[0, -0.72, 0.05]} color="#e7e5e4" />}
        </group>
        <group ref={armR} position={[torsoW / 2 + 0.08, 1.28, 0]}>
          <Box size={[0.16, 0.5, 0.18]} position={[0, -0.25, 0]} color={member.shirtColor} />
          <Box size={[0.14, 0.12, 0.14]} position={[0, -0.55, 0]} color={member.skinColor} />
          {seated && <Box size={[0.03, 0.34, 0.03]} position={[0, -0.72, 0.05]} color="#e7e5e4" />}
        </group>
        <group ref={head}>
          <VoxelHead
            skin={member.skinColor}
            hairColor={member.hairColor}
            hair={member.hairStyle}
            hat={member.hatType}
            glasses={member.hasGlasses}
          />
        </group>
      </group>
    </group>
  );
}
