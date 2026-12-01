// 에어팟 건네기 연출: 건넨 사람 귀에서 받는 사람 귀로 에어팟이 포물선을 그리며 날아가고, 도착하면 하트가 톡
import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { AvatarState } from '../../types/metaverse';
import { distanceGain, playPodIn, playShareSend } from '../../utils/sfx';

const FLIGHT_MS = 1300;

interface Flight {
  key: string;
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
}

function Pod({ f, onDone, gain }: { f: Flight; onDone: (k: string) => void; gain: number }) {
  const g = useRef<THREE.Group>(null);
  const [landed, setLanded] = useState(false);
  useFrame(() => {
    const k = Math.min(1, (performance.now() - f.start) / FLIGHT_MS);
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; // ease in-out
    if (g.current) {
      g.current.position.lerpVectors(f.from, f.to, e);
      g.current.position.y += Math.sin(e * Math.PI) * 1.1; // 포물선
      g.current.rotation.z = e * Math.PI * 4;
    }
    if (k >= 1 && !landed) {
      setLanded(true);
      playPodIn(gain * 0.8);
      window.setTimeout(() => onDone(f.key), 1400);
    }
  });
  return (
    <group>
      {!landed && (
        <group ref={g} position={f.from}>
          <mesh>
            <sphereGeometry args={[0.07, 16, 12]} />
            <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.4} />
          </mesh>
          <mesh position={[0, -0.1, 0]}>
            <capsuleGeometry args={[0.025, 0.1, 4, 8]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <pointLight color="#bae6fd" intensity={2} distance={2} />
        </group>
      )}
      {landed && (
        <Html position={[f.to.x, f.to.y + 0.45, f.to.z]} center zIndexRange={[16, 0]} style={{ pointerEvents: 'none' }}>
          <div className="pod-hearts select-none">
            <span>💕</span>
            <span>✨</span>
            <span>🎧</span>
          </div>
        </Html>
      )}
    </group>
  );
}

export function FlyingPods({
  avatars,
  listener,
}: {
  avatars: AvatarState[];
  listener?: React.MutableRefObject<{ x: number; z: number }>;
}) {
  const [flights, setFlights] = useState<Flight[]>([]);
  const seen = useRef<Set<string>>(new Set());

  useEffect(() => {
    const now = Date.now();
    for (const a of avatars) {
      if (!a.shareTo || !a.shareAt || now - a.shareAt > 15000) continue;
      const key = `${a.uid}:${a.shareAt}`;
      if (seen.current.has(key)) continue;
      seen.current.add(key);
      const t = avatars.find((x) => x.uid === a.shareTo);
      if (!t) continue;
      const lx = listener?.current.x ?? a.x;
      const lz = listener?.current.z ?? a.z;
      playShareSend(distanceGain(Math.hypot(a.x - lx, a.z - lz)));
      setFlights((prev) => [
        ...prev,
        {
          key,
          from: new THREE.Vector3(a.x + 0.3 * Math.cos(a.rotY), 1.65, a.z - 0.3 * Math.sin(a.rotY)),
          to: new THREE.Vector3(t.x - 0.3 * Math.cos(t.rotY), 1.65, t.z + 0.3 * Math.sin(t.rotY)),
          start: performance.now(),
        },
      ]);
    }
  }, [avatars, listener]);

  return (
    <>
      {flights.map((f) => (
        <Pod
          key={f.key}
          f={f}
          gain={distanceGain(Math.hypot(f.to.x - (listener?.current.x ?? f.to.x), f.to.z - (listener?.current.z ?? f.to.z)))}
          onDone={(k) => setFlights((prev) => prev.filter((x) => x.key !== k))}
        />
      ))}
    </>
  );
}
