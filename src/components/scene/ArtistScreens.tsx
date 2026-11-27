import React, { useEffect, useState } from 'react';
import * as THREE from 'three';

/** 무대 양옆 대형 화면: 지금 곡 아티스트 사진 (CORS 허용 이미지일 때만 3D로 표시) */
export function ArtistScreens({ url }: { url: string }) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!url) {
      setTex(null);
      return;
    }
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      (t) => {
        if (cancelled) {
          t.dispose();
          return;
        }
        t.colorSpace = THREE.SRGBColorSpace;
        setTex((prev) => {
          prev?.dispose();
          return t;
        });
      },
      undefined,
      () => !cancelled && setTex(null),
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!tex) return null;
  const img = tex.image as { width?: number; height?: number } | undefined;
  const aspect = img?.width && img?.height ? img.width / img.height : 1;
  const h = 3.4;
  const w = Math.min(4.6, h * aspect);

  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 9.4, 4.4, -13.8]}>
          <mesh position={[0, 0, -0.04]}>
            <boxGeometry args={[w + 0.3, h + 0.3, 0.06]} />
            <meshStandardMaterial color="#111827" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh>
            <planeGeometry args={[w, h]} />
            <meshBasicMaterial map={tex} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
