import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const root = path.dirname(fileURLToPath(import.meta.url));

// firebase-applet-config.json 에 apiKey 가 비어 있으면 브라우저 안에서만 도는 데모 모드로 실행합니다.
// (localStorage + 탭 간 BroadcastChannel 로 Firestore/Auth 를 흉내냄)
function useMockFirebase(): boolean {
  if (process.env.VITE_FIREBASE_MODE === 'real') return false;
  if (process.env.VITE_FIREBASE_MODE === 'mock') return true;
  try {
    const cfg = JSON.parse(readFileSync(path.join(root, 'firebase-applet-config.json'), 'utf8'));
    return !cfg.apiKey;
  } catch {
    return true;
  }
}

const mock = useMockFirebase();

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  define: {
    __MOCK_FIREBASE__: JSON.stringify(mock),
  },
  resolve: {
    alias: mock
      ? [
          { find: /^firebase\/app$/, replacement: path.join(root, 'src/mock/firebaseApp.ts') },
          { find: /^firebase\/auth$/, replacement: path.join(root, 'src/mock/firebaseAuth.ts') },
          { find: /^firebase\/firestore$/, replacement: path.join(root, 'src/mock/firestore.ts') },
        ]
      : [],
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
