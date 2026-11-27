// 외부 파일 없이 Web Audio로 직접 만드는 효과음 (Claude 미리보기에서도 소리가 나요)
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxVolume = 0.8;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = sfxVolume;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** 브라우저는 사용자가 한 번 클릭해야 소리를 허용하므로, 첫 클릭 때 오디오를 깨워둡니다. */
export function unlockAudio() {
  audio();
}

export function setSfxVolume(v: number) {
  sfxVolume = Math.max(0, Math.min(1, v));
  if (master) master.gain.value = sfxVolume;
}

function noiseBuffer(c: AudioContext, seconds: number) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  return buf;
}

function clapHit(c: AudioContext, t: number, gainScale: number) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 0.2);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1100 + Math.random() * 500;
  bp.Q.value = 0.9;
  const g = c.createGain();
  // 손바닥이 여러 번 부딪히는 느낌의 짧은 연타 엔벨로프
  g.gain.setValueAtTime(0, t);
  [0, 0.011, 0.022].forEach((o) => {
    g.gain.setValueAtTime(0.9 * gainScale, t + o);
    g.gain.exponentialRampToValueAtTime(0.15 * gainScale, t + o + 0.009);
  });
  g.gain.setValueAtTime(0.7 * gainScale, t + 0.031);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  src.connect(bp).connect(g).connect(master!);
  src.start(t);
  src.stop(t + 0.2);
}

/** 박수 (짝짝짝) */
export function playClap(gainScale = 1) {
  const c = audio();
  if (!c || gainScale <= 0.02) return;
  const t0 = c.currentTime + 0.01;
  for (let i = 0; i < 6; i += 1) clapHit(c, t0 + i * 0.26 + Math.random() * 0.02, gainScale);
}

/** 짠 (잔 부딪히는 소리) */
export function playCheers(gainScale = 1) {
  const c = audio();
  if (!c || gainScale <= 0.02) return;
  const t = c.currentTime + 0.01;
  [2637, 3520, 4186, 5274].forEach((f, i) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.01);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime((0.22 / (i + 1)) * gainScale, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 1.1 - i * 0.15);
    o.connect(g).connect(master!);
    o.start(t);
    o.stop(t + 1.2);
  });
}

/** 거리(미터)에 따른 볼륨: 가까우면 크게, 18m 넘으면 거의 안 들림 */
export function distanceGain(d: number) {
  return Math.max(0, 1 - d / 18) ** 1.3;
}
