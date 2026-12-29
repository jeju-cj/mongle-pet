// 3D activity scenes: our own pet (the same 3D model as the room) really does the day's activity
// in a little 3D set, with props, camera moves, hit-stop, shake, flashes and particles.
// About 4 seconds; tap to skip. Used by the result popup of the day's schedule.
import * as THREE from 'three';
import { FUR_LIGHT } from './fur.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { BREEDS, buildPet, applyPose } from './model.js';
import { mat, ball, mesh, rbox, lerp, SPH, SPH_LO } from './lib.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const eOut = u => 1 - (1 - u) * (1 - u) * (1 - u);
const eInOut = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const eBack = u => { const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
const rnd = (a, b) => a + Math.random() * (b - a);
const DUR = 4.4;          // whole scene
const ACT_END = 3.25;     // the activity itself; then the happy finish

// ---------------- which set, which move, for every activity ----------------
// [place, move, variant, word shown at the big moment, line at the end]
const SCN = {
  basic: ['class', 'trick', 'five', '짝!', '앉아! 손! 잘했어요'],
  manner: ['class', 'trick', 'wait', '기다려…', '얌전히 기다렸어요'],
  show: ['stage', 'trick', 'camera', '찰칵!', '심사위원도 반했어요'],
  model: ['studio', 'trick', 'camera', '찰칵!', '여기 보세요!'],
  flyer: ['market', 'trick', 'camera', '찰칵!', '전단지 모델 완성'],
  cafe: ['cafe', 'trick', 'shop', '딸랑!', '어서 오세요'],
  catcafe: ['cafe', 'trick', 'shop', '딸랑!', '점장 출근!'],
  shopcat: ['market', 'trick', 'shop', '딸랑!', '손님이 늘었어요'],
  therapy: ['room', 'trick', 'pat', '토닥토닥', '할아버지가 웃었어요'],
  nose: ['room', 'sniff', 'box', '찾았다!', '코가 최고예요'],
  puzzle: ['room', 'sniff', 'puzzle', '딸깍!', '퍼즐 완성!'],
  market: ['market', 'sniff', 'market', '득템!', '맛있는 냄새!'],
  patrol: ['night', 'sniff', 'patrol', '와락!', '쥐 한 마리 잡았다'],
  social: ['park', 'run', 'friend', '잡았다!', '친구랑 우다다'],
  friend: ['park', 'run', 'friend', '잡았다!', '친구 집 놀러 가기'],
  beachrun: ['beach', 'run', 'beach', '첨벙!', '바닷바람 최고'],
  agility: ['park', 'hurdle', 'hurdle', '훌쩍!', '장애물 완주!'],
  tower: ['room', 'hurdle', 'tower', '폴짝!', '꼭대기까지 올랐어요'],
  rescue: ['oreum', 'hurdle', 'rescue', '구조 완료!', '구조 출동 성공'],
  frisbee: ['park', 'frisbee', '', '캐치!', '공중에서 잡았다!'],
  swim: ['water', 'swim', '', '도착!', '첨벙첨벙 수영'],
  trick: ['stage', 'spin', 'spin', '짠!', '빙글빙글 묘기'],
  dance: ['stage', 'spin', 'dance', '짠!', '음악에 맞춰 춤을'],
  drama: ['stage', 'spin', 'drama', '컷!', '컷! 완벽해요'],
  catwalk: ['stage', 'walk', 'catwalk', '찰칵!', '우아하게 사뿐사뿐'],
  yoga: ['room', 'stretch', '', '쭈욱~', '몸이 가벼워졌어요'],
  hunt: ['room', 'pounce', '', '와락!', '사냥 성공!'],
  walk: ['park', 'walk', 'park', '도착!', '동네 한 바퀴'],
  beach: ['beach', 'walk', 'beach', '도착!', '협재 바다 냄새'],
  oreum: ['oreum', 'walk', 'oreum', '정상!', '정상까지 영차'],
  volunteer: ['park', 'walk', 'volunteer', '선물!', '할머니가 좋아하셨어요'],
  errand: ['market', 'walk', 'errand', '완료!', '심부름 완료!'],
  guide: ['oreum', 'walk', 'guide', '이쪽이에요!', '길 안내 완벽'],
  camping: ['camp', 'camp', '', '반짝!', '모닥불이 따뜻해'],
  nap: ['room', 'sleep', 'nap', '', '새근새근'],
  milk: ['room', 'sleep', 'milk', '꿀꺽!', '배부르게 꿀꺽꿀꺽'],
  massage: ['room', 'belly', 'massage', '벌러덩!', '시원해~'],
  cuddle: ['room', 'belly', 'cuddle', '꼬옥!', '포근포근']
};
function scnFor(act) {
  if (SCN[act.id]) return SCN[act.id];
  if (act.kind === '쉬기') return ['room', 'sleep', 'nap', '', act.name || '쉬었어요'];
  if (act.kind === '돌봄') return ['room', 'belly', 'massage', '벌러덩!', act.name || ''];
  if (act.kind === '활동') return ['park', 'walk', 'park', '도착!', act.name || ''];
  if (act.kind === '아르바이트') return ['cafe', 'trick', 'shop', '딸랑!', act.name || ''];
  return ['class', 'trick', 'five', '짝!', act.name || ''];
}

// ---------------- renderer (one, reused) ----------------
let R = null, ENV = null;
function renderer() {
  if (R) return R;
  R = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.98;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const pm = new THREE.PMREMGenerator(R);
  ENV = pm.fromScene(new RoomEnvironment(R), 0.04).texture;
  return R;
}

// ---------------- little canvas textures for particles ----------------
const TEX = {};
function ctex(name, draw, size = 96) {
  if (TEX[name]) return TEX[name];
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); x.translate(size / 2, size / 2); draw(x, size / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (TEX[name] = t);
}
function starPath(x, r, k = 0.45, n = 5) { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * k : r; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); }
function heartPath(x, r) { x.beginPath(); x.moveTo(0, r * 0.75); x.bezierCurveTo(-r * 1.2, -r * 0.05, -r * 0.6, -r * 0.95, 0, -r * 0.42); x.bezierCurveTo(r * 0.6, -r * 0.95, r * 1.2, -r * 0.05, 0, r * 0.75); x.closePath(); }
const T = {
  star: () => ctex('star', (x, h) => { x.shadowColor = 'rgba(255,200,40,.9)'; x.shadowBlur = h * 0.3; starPath(x, h * 0.72); x.fillStyle = '#ffd84a'; x.fill(); x.lineWidth = h * 0.08; x.strokeStyle = '#fff6c8'; x.stroke(); }),
  heart: () => ctex('heart', (x, h) => { x.shadowColor = 'rgba(255,90,140,.8)'; x.shadowBlur = h * 0.25; heartPath(x, h * 0.72); const g = x.createLinearGradient(0, -h, 0, h); g.addColorStop(0, '#ffb3cc'); g.addColorStop(1, '#ff5f93'); x.fillStyle = g; x.fill(); x.lineWidth = h * 0.07; x.strokeStyle = '#fff'; x.stroke(); }),
  spark: () => ctex('spark', (x, h) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,250,210,.9)'); g.addColorStop(1, 'rgba(255,240,180,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, h, 0, 7); x.fill(); x.fillStyle = '#fff'; starPath(x, h * 0.95, 0.12, 4); x.fill(); }),
  coin: () => ctex('coin', (x, h) => { const r = h * 0.78; x.fillStyle = '#b07800'; x.beginPath(); x.arc(h * 0.05, h * 0.07, r, 0, 7); x.fill(); const g = x.createRadialGradient(-r * 0.35, -r * 0.4, 1, 0, 0, r); g.addColorStop(0, '#fff6c0'); g.addColorStop(0.5, '#ffcc33'); g.addColorStop(1, '#d99a00'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.lineWidth = h * 0.08; x.strokeStyle = '#a06c00'; x.beginPath(); x.arc(0, 0, r * 0.7, 0, 7); x.stroke(); x.fillStyle = '#a06c00'; starPath(x, r * 0.42); x.fill(); }),
  puff: () => ctex('puff', (x, h) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.6, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, h, 0, 7); x.fill(); }),
  drop: () => ctex('drop', (x, h) => { x.beginPath(); x.moveTo(0, -h * 0.8); x.quadraticCurveTo(h * 0.62, h * 0.1, 0, h * 0.75); x.quadraticCurveTo(-h * 0.62, h * 0.1, 0, -h * 0.8); const g = x.createLinearGradient(0, -h, 0, h); g.addColorStop(0, '#dff6ff'); g.addColorStop(1, '#4fb8ef'); x.fillStyle = g; x.fill(); x.fillStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.ellipse(-h * 0.16, h * 0.05, h * 0.1, h * 0.2, 0.3, 0, 7); x.fill(); }),
  note: () => ctex('note', (x, h) => { x.fillStyle = '#7a5cff'; x.strokeStyle = '#fff'; x.lineWidth = h * 0.08; x.beginPath(); x.ellipse(-h * 0.25, h * 0.4, h * 0.3, h * 0.22, -0.4, 0, 7); x.fill(); x.stroke(); x.fillRect(-h * 0.02, -h * 0.7, h * 0.12, h * 1.1); x.beginPath(); x.moveTo(h * 0.1, -h * 0.7); x.quadraticCurveTo(h * 0.6, -h * 0.5, h * 0.45, -h * 0.05); x.lineTo(h * 0.35, -h * 0.1); x.quadraticCurveTo(h * 0.4, -h * 0.4, h * 0.1, -h * 0.45); x.fill(); }),
  leaf: () => ctex('leaf', (x, h) => { x.rotate(0.6); x.beginPath(); x.ellipse(0, 0, h * 0.35, h * 0.75, 0, 0, 7); const g = x.createLinearGradient(-h, 0, h, 0); g.addColorStop(0, '#9be36b'); g.addColorStop(1, '#3fa24a'); x.fillStyle = g; x.fill(); x.strokeStyle = '#2d7a36'; x.lineWidth = h * 0.06; x.beginPath(); x.moveTo(0, -h * 0.7); x.lineTo(0, h * 0.7); x.stroke(); }),
  z: () => ctex('z', (x, h) => { x.font = `900 ${h * 1.5}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = h * 0.18; x.strokeStyle = '#fff'; x.strokeText('Z', 0, 0); x.fillStyle = '#7b8cff'; x.fillText('Z', 0, 0); }),
  sweat: () => ctex('sweat', (x, h) => { x.beginPath(); x.moveTo(0, -h * 0.8); x.quadraticCurveTo(h * 0.55, h * 0.15, 0, h * 0.7); x.quadraticCurveTo(-h * 0.55, h * 0.15, 0, -h * 0.8); x.fillStyle = '#8fd3ff'; x.fill(); x.lineWidth = h * 0.09; x.strokeStyle = '#fff'; x.stroke(); }),
  conf: () => ctex('conf', (x, h) => { x.fillStyle = '#fff'; x.fillRect(-h * 0.35, -h * 0.6, h * 0.7, h * 1.2); }, 32),
  ember: () => ctex('ember', (x, h) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, h); g.addColorStop(0, 'rgba(255,250,200,1)'); g.addColorStop(0.35, 'rgba(255,170,60,.9)'); g.addColorStop(1, 'rgba(255,90,20,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, h, 0, 7); x.fill(); }),
  rays: () => ctex('rays', (x, h) => { for (let i = 0; i < 16; i++) { x.rotate(Math.PI / 8); const g = x.createLinearGradient(0, 0, 0, -h); g.addColorStop(0, 'rgba(255,240,170,.9)'); g.addColorStop(1, 'rgba(255,220,120,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(-h * 0.09, -h); x.lineTo(h * 0.09, -h); x.closePath(); x.fill(); } }, 256)
};
const CONF_COLORS = [0xff6b8a, 0xffc93c, 0x6bd6ff, 0x8ef06b, 0xb48cff, 0xff9a4a];

// ---------------- tiny sounds (made on the fly) ----------------
let AC = null;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } } if (AC && AC.state === 'suspended') AC.resume().catch(() => {}); return AC; }
function tone(f, d, type = 'sine', v = 0.12, f2 = null, delay = 0) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, v = 0.1, f0 = 800, f1 = 3000, delay = 0) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay, n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(); s.buffer = b; const fl = a.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = 1.2;
  fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + d);
  const g = a.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(fl).connect(g).connect(a.destination); s.start(t);
}
const SND = {
  on: true,
  pop() { if (this.on) tone(520, 0.09, 'sine', 0.13, 980); },
  boing() { if (this.on) tone(260, 0.22, 'triangle', 0.12, 620); },
  whoosh() { if (this.on) noise(0.28, 0.12, 400, 2600); },
  hit() { if (!this.on) return; tone(150, 0.16, 'sine', 0.28, 50); noise(0.08, 0.18, 1800, 600); tone(880, 0.07, 'square', 0.04, 1320, 0.01); },
  big() { if (!this.on) return; tone(110, 0.3, 'sine', 0.32, 40); noise(0.16, 0.22, 2400, 300); [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, null, 0.05 + i * 0.05)); },
  coin() { if (this.on) { tone(1320, 0.07, 'square', 0.05); tone(1760, 0.16, 'square', 0.05, null, 0.06); } },
  shutter() { if (this.on) { noise(0.05, 0.25, 3000, 5000); noise(0.06, 0.2, 2500, 4000, 0.07); } },
  splash() { if (this.on) noise(0.35, 0.16, 1500, 400); },
  chime() { if (this.on) [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.35, 'sine', 0.08, null, i * 0.07)); },
  great() { if (this.on) { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.09, null, i * 0.06)); tone(2093, 0.6, 'sine', 0.06, null, 0.34); } },
  sad() { if (this.on) tone(440, 0.4, 'triangle', 0.08, 300); },
  step() { if (this.on) tone(180, 0.05, 'sine', 0.05, 120); }
};

// ---------------- props, built from simple shapes ----------------
const C = { wood: 0xc8935a, woodD: 0x9a6a3c, red: 0xff6b6b, white: 0xfffaf2, gold: 0xffc93c, skin: 0xffd7bd, sleeve: 0xffb3c8, green: 0x7ccf6a, greenD: 0x4f9e4c, tan: 0xe9b97a, blue: 0x6bc6ff, sea: 0x46b8e0, sand: 0xf3dfb0 };
function grp(...kids) { const g = new THREE.Group(); kids.forEach(k => k && g.add(k)); return g; }
function at(o, x, y, z, s = 1) { o.position.set(x, y, z); if (s !== 1) o.scale.setScalar(s); return o; }
function cyl(r1, r2, h, color, seg = 24, opt) { return mesh(new THREE.CylinderGeometry(r1, r2, h, seg), color, opt); }
function cone(r, h, color, seg = 24, opt) { return mesh(new THREE.ConeGeometry(r, h, seg), color, opt); }
function box(w, h, d, color, opt) { return rbox(w, h, d, Math.min(w, h, d) * 0.18, color, opt); }
function glow(color, opacity = 0.5) { return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }); }

const PROP = {
  treat() { // bone biscuit
    const b = grp(at(cyl(0.05, 0.05, 0.26, C.tan, 16), 0, 0, 0));
    b.children[0].rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(at(ball(C.tan, 0.06), sx * 0.14, 0, sz * 0.045));
    return b;
  },
  ball(color = 0xff6b6b) {
    const b = grp(ball(color, 0.13));
    const st = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 32), mat(0xffffff)); st.rotation.x = 0.4; b.add(st);
    return b;
  },
  disc() {
    const d = grp(cyl(0.2, 0.18, 0.04, 0xff7aa8, 32));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 8, 36), mat(0xffd34d)); rim.rotation.x = Math.PI / 2; d.add(rim);
    d.add(at(cyl(0.08, 0.08, 0.045, 0xffffff, 24), 0, 0.002, 0));
    return d;
  },
  hurdle(h = 0.42) {
    const g = new THREE.Group();
    for (const sx of [-0.42, 0.42]) { g.add(at(cyl(0.035, 0.035, h + 0.06, 0xffffff, 12), 0, (h + 0.06) / 2, sx)); g.add(at(cyl(0.1, 0.12, 0.04, 0x5a6a8a, 16), 0, 0.02, sx)); }
    for (let i = 0; i < 6; i++) { const s = at(cyl(0.032, 0.032, 0.14, i % 2 ? 0xffffff : 0xff5a5a, 10), 0, h, -0.35 + i * 0.14); s.rotation.x = Math.PI / 2; g.add(s); }
    return g;
  },
  giftbox(color = 0xff8fb1, ribbon = 0xfff07a) {
    const g = new THREE.Group();
    const b = at(box(0.34, 0.26, 0.34, color), 0, 0.13, 0); g.add(b);
    const lid = new THREE.Group(); lid.position.y = 0.28;
    lid.add(at(box(0.38, 0.08, 0.38, color), 0, 0, 0));
    lid.add(at(box(0.08, 0.09, 0.39, ribbon), 0, 0.005, 0)); lid.add(at(box(0.39, 0.09, 0.08, ribbon), 0, 0.005, 0));
    const bow1 = ball(ribbon, 0.07, 0.05, 0.1); bow1.position.set(-0.06, 0.07, 0); bow1.rotation.z = 0.5;
    const bow2 = ball(ribbon, 0.07, 0.05, 0.1); bow2.position.set(0.06, 0.07, 0); bow2.rotation.z = -0.5; lid.add(bow1, bow2);
    g.add(lid); g.userData.lid = lid;
    return g;
  },
  tree(s = 1, color = C.green) {
    const g = grp(at(cyl(0.07, 0.1, 0.6, C.woodD, 10), 0, 0.3, 0));
    [[0, 0.85, 0, 0.42], [0.2, 0.7, 0.05, 0.3], [-0.2, 0.72, -0.05, 0.32], [0, 1.12, 0, 0.3]].forEach(([x, y, z, r]) => g.add(at(ball(color, r, r * 0.9, r, { lo: true }), x, y, z)));
    g.scale.setScalar(s); return g;
  },
  bush(s = 1, color = C.green) { const g = grp(); [[0, 0.12, 0, 0.2], [0.17, 0.1, 0.02, 0.15], [-0.16, 0.1, -0.02, 0.16]].forEach(([x, y, z, r]) => g.add(at(ball(color, r, r * 0.85, r, { lo: true }), x, y, z))); g.scale.setScalar(s); return g; },
  flower(color = 0xff8fb1) {
    const g = grp(at(cyl(0.012, 0.012, 0.22, C.greenD, 6), 0, 0.11, 0));
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.add(at(ball(color, 0.045, 0.02, 0.045, { lo: true }), Math.cos(a) * 0.05, 0.23, Math.sin(a) * 0.05)); }
    g.add(at(ball(0xffe066, 0.035, 0.03, 0.035, { lo: true }), 0, 0.24, 0)); return g;
  },
  rock(s = 1, color = 0x5d5a60) { const m = mesh(new THREE.DodecahedronGeometry(0.25, 0), color, { rough: 0.9 }); m.scale.set(s * 1.2, s * 0.7, s); m.position.y = 0.12 * s; return grp(m); },
  tent() {
    const g = new THREE.Group();
    const t = cone(0.9, 1.1, 0xff9a5a, 4); t.rotation.y = Math.PI / 4; t.position.y = 0.55; g.add(t);
    const door = cone(0.36, 0.7, 0x5a3a2a, 3); door.position.set(0, 0.35, 0.5); door.scale.z = 0.2; g.add(door);
    return g;
  },
  campfire() {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) { const l = at(cyl(0.045, 0.05, 0.5, C.woodD, 8), 0, 0.06, 0); l.rotation.z = Math.PI / 2; l.rotation.y = i * Math.PI / 4; g.add(l); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; g.add(at(ball(0x8a8a92, 0.07, 0.05, 0.07, { lo: true }), Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3)); }
    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 12), glow(0xff9a2a, 0.85)); f1.position.y = 0.26;
    const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 12), glow(0xfff1a0, 0.9)); f2.position.y = 0.22;
    g.add(f1, f2); g.userData.flames = [f1, f2];
    const L = new THREE.PointLight(0xff9a40, 3, 4, 1.5); L.position.y = 0.4; g.add(L); g.userData.light = L;
    return g;
  },
  mouse() {
    const g = new THREE.Group();
    g.add(at(ball(0xb8b8c4, 0.1, 0.08, 0.14), 0, 0.08, 0));
    for (const sx of [-1, 1]) g.add(at(ball(0xffb3c6, 0.045, 0.045, 0.015), sx * 0.06, 0.15, 0.06));
    g.add(at(ball(0x333333, 0.015), 0, 0.09, 0.14));
    const tail = at(cyl(0.008, 0.004, 0.3, 0xff8fb1, 6), 0, 0.06, -0.26); tail.rotation.x = Math.PI / 2 - 0.2; g.add(tail);
    return g;
  },
  hand(color = C.skin, sleeve = C.sleeve) { // an open hand pointing +x, palm down
    const g = new THREE.Group();
    const arm = at(cyl(0.09, 0.1, 0.7, sleeve, 16), -0.45, 0, 0); arm.rotation.z = Math.PI / 2; g.add(arm);
    g.add(at(ball(color, 0.13, 0.06, 0.12), 0, 0, 0));
    for (let i = 0; i < 4; i++) { const f = at(cyl(0.024, 0.022, 0.12, color, 8), 0.15, 0, -0.075 + i * 0.05); f.rotation.z = Math.PI / 2; g.add(f); f.add(at(ball(color, 0.024), 0, -0.06, 0)); }
    const th = at(cyl(0.026, 0.024, 0.1, color, 8), 0.02, 0, 0.13); th.rotation.x = -0.9; g.add(th);
    return g;
  },
  camera() {
    const g = new THREE.Group();
    for (const a of [0, 2.1, 4.2]) { const l = at(cyl(0.02, 0.02, 1.0, 0x444455, 8), Math.sin(a) * 0.18, 0.48, Math.cos(a) * 0.18); l.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35); g.add(l); }
    g.add(at(box(0.42, 0.28, 0.24, 0x3a3a48), 0, 1.05, 0));
    const lens = at(cyl(0.1, 0.11, 0.18, 0x22222a, 24), 0, 1.05, 0.18); lens.rotation.x = Math.PI / 2; g.add(lens);
    const glass = at(cyl(0.075, 0.075, 0.02, 0x7ab8ff, 24, { gloss: true }), 0, 1.05, 0.28); glass.rotation.x = Math.PI / 2; g.add(glass);
    const flash = at(box(0.14, 0.08, 0.06, 0xfafaff), 0.12, 1.26, 0.04); g.add(flash);
    const L = new THREE.PointLight(0xffffff, 0, 6, 1.2); L.position.set(0, 1.2, 0.4); g.add(L); g.userData.light = L;
    return g;
  },
  table() { const g = new THREE.Group(); g.add(at(cyl(0.5, 0.5, 0.06, C.wood, 32), 0, 0.62, 0)); g.add(at(cyl(0.05, 0.07, 0.6, C.woodD, 12), 0, 0.3, 0)); g.add(at(cyl(0.25, 0.28, 0.04, C.woodD, 24), 0, 0.02, 0)); return g; },
  cup() { const g = new THREE.Group(); g.add(at(cyl(0.07, 0.06, 0.12, 0xffffff, 20), 0, 0.06, 0)); g.add(at(cyl(0.062, 0.062, 0.01, 0x8a5a3a, 20), 0, 0.11, 0)); const h = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 8, 16), mat(0xffffff)); h.position.set(0.08, 0.065, 0); g.add(h); return g; },
  cake() { const g = new THREE.Group(); g.add(at(cyl(0.1, 0.1, 0.1, 0xfff0e0, 24), 0, 0.05, 0)); g.add(at(cyl(0.105, 0.105, 0.03, 0xff9fbf, 24), 0, 0.1, 0)); g.add(at(ball(0xff4060, 0.03), 0, 0.14, 0)); return g; },
  tangerine(s = 1) { const g = grp(at(ball(0xff9a2a, 0.09 * s, 0.08 * s, 0.09 * s), 0, 0.08 * s, 0)); g.add(at(ball(C.greenD, 0.03 * s, 0.012 * s, 0.05 * s), 0.01, 0.16 * s, 0)); return g; },
  crate(fill = true) { const g = grp(at(box(0.5, 0.25, 0.36, C.wood), 0, 0.125, 0)); if (fill) for (let i = 0; i < 6; i++) g.add(at(PROP.tangerine(0.9), -0.15 + (i % 3) * 0.15, 0.2, -0.07 + Math.floor(i / 3) * 0.14)); return g; },
  stall(color = 0xff6b6b) {
    const g = new THREE.Group();
    g.add(at(box(1.4, 0.7, 0.6, C.wood), 0, 0.35, 0));
    for (const sx of [-0.65, 0.65]) g.add(at(cyl(0.03, 0.03, 1.4, C.woodD, 8), sx, 0.7, 0.2));
    for (let i = 0; i < 7; i++) { const s = at(box(0.2, 0.05, 0.75, i % 2 ? 0xffffff : color), -0.6 + i * 0.2, 1.42, 0.05); s.rotation.x = -0.25; g.add(s); }
    for (let i = 0; i < 2; i++) g.add(at(PROP.crate(), -0.35 + i * 0.7, 0.7, 0.05));
    return g;
  },
  bed() {
    const g = new THREE.Group();
    g.add(at(cyl(0.75, 0.8, 0.16, 0xffc7d6, 32), 0, 0.08, 0));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.16, 14, 40), mat(0xffa8c0)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.2; g.add(rim);
    return g;
  },
  blanket() { const m = mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0xbfe3ff); m.scale.set(0.55, 0.28, 0.5); return grp(m); },
  bottle() {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 20), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, roughness: 0.1, clearcoat: 1 }));
    g.add(b); g.add(at(cyl(0.065, 0.065, 0.16, 0xfffbf2, 20), 0, -0.04, 0));
    g.add(at(cyl(0.08, 0.08, 0.04, 0x8fd3ff, 20), 0, 0.14, 0)); g.add(at(cone(0.04, 0.09, 0xffc8a0, 16), 0, 0.2, 0));
    return g;
  },
  mat() { const g = grp(at(box(1.4, 0.03, 0.7, 0x9be0c8), 0, 0.015, 0)); return g; },
  cone() { const g = grp(at(cone(0.12, 0.3, 0xff8a3a, 16), 0, 0.15, 0)); g.add(at(cyl(0.16, 0.16, 0.02, 0xff8a3a, 4), 0, 0.01, 0)); g.add(at(cyl(0.085, 0.1, 0.05, 0xffffff, 16), 0, 0.16, 0)); return g; },
  board() { const g = new THREE.Group(); g.add(at(box(1.5, 0.9, 0.06, 0x2f5a46), 0, 1.0, 0)); g.add(at(box(1.62, 1.0, 0.04, C.woodD), 0, 1.0, -0.03)); for (const sx of [-0.6, 0.6]) g.add(at(cyl(0.03, 0.03, 0.6, C.woodD, 8), sx, 0.3, 0)); return g; },
  flag(color = 0xff5a5a) { const g = grp(at(cyl(0.02, 0.02, 0.9, 0xffffff, 8), 0, 0.45, 0)); const f = mesh(new THREE.PlaneGeometry(0.34, 0.22), color); f.material.side = THREE.DoubleSide; f.position.set(0.17, 0.78, 0); g.add(f); g.userData.cloth = f; return g; },
  bag() { const g = grp(at(box(0.26, 0.28, 0.16, 0xffd166), 0, 0.14, 0)); const h = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 8, 20, Math.PI), mat(0xb07a3a)); h.position.y = 0.28; g.add(h); return g; },
  basket() { const g = grp(at(cyl(0.16, 0.12, 0.14, 0xd9a55a, 16), 0, 0.07, 0)); [0xff8fb1, 0xffe066, 0xb48cff, 0xff8fb1].forEach((c, i) => g.add(at(ball(c, 0.05, 0.04, 0.05, { lo: true }), -0.08 + i * 0.055, 0.17, (i % 2) * 0.04 - 0.02))); const h = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.012, 8, 24, Math.PI), mat(0xb07a3a)); h.position.y = 0.14; g.add(h); return g; },
  duck() { const g = grp(at(ball(0xffd93c, 0.12, 0.09, 0.14), 0, 0.05, 0)); g.add(at(ball(0xffd93c, 0.07), 0, 0.15, 0.08)); g.add(at(ball(0xff8a2a, 0.04, 0.015, 0.05), 0, 0.14, 0.15)); return g; },
  float() { const m = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 12, 32), mat(0xff6b6b)); m.rotation.x = Math.PI / 2; const g = grp(m); for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.092, 12, 6, 0.35), mat(0xffffff)); w.rotation.set(Math.PI / 2, 0, i * Math.PI / 2); g.add(w); } return g; },
  clapper() {
    const g = new THREE.Group();
    g.add(at(box(0.4, 0.28, 0.04, 0x2a2a34), 0, 0, 0));
    const top = new THREE.Group(); top.position.set(-0.2, 0.15, 0); const b = at(box(0.42, 0.07, 0.045, 0xffffff), 0.2, 0.03, 0); top.add(b);
    for (let i = 0; i < 4; i++) { const s = at(box(0.05, 0.072, 0.05, 0x2a2a34), 0.05 + i * 0.1, 0.03, 0); s.rotation.z = 0.5; top.add(s); }
    g.add(top); g.userData.top = top; return g;
  },
  puzzle() {
    const g = new THREE.Group(); g.add(at(box(0.8, 0.05, 0.6, 0xf3e6d2), 0, 0.025, 0));
    const pieces = []; [0xff8fb1, 0x6bc6ff, 0xffd166, 0x8ef06b].forEach((c, i) => { const p = at(box(0.3, 0.06, 0.22, c), -0.17 + (i % 2) * 0.34, 0.06, -0.12 + Math.floor(i / 2) * 0.24); g.add(p); pieces.push(p); });
    g.userData.pieces = pieces; return g;
  },
  arm(side) { // hug arm, pivot at shoulder, reaching along +x*side
    const g = new THREE.Group();
    const up = at(cyl(0.12, 0.14, 0.75, C.sleeve, 18), side * 0.36, 0, 0); up.rotation.z = Math.PI / 2; g.add(up);
    const cuff = at(cyl(0.125, 0.125, 0.06, 0xffffff, 18), side * 0.72, 0, 0); cuff.rotation.z = Math.PI / 2; g.add(cuff);
    g.add(at(ball(C.skin, 0.11, 0.09, 0.12), side * 0.82, 0, 0));
    return g;
  },
  palm(s = 1) { const g = grp(at(cyl(0.02, 0.035, 1.3 * s, 0x9a6a3c, 8), 0, 0.65 * s, 0)); for (let i = 0; i < 6; i++) { const l = mesh(new THREE.ConeGeometry(0.1, 0.7 * s, 4), C.greenD); l.scale.z = 0.25; l.position.set(Math.cos(i) * 0.25 * s, 1.25 * s, Math.sin(i) * 0.25 * s); l.rotation.set(Math.sin(i) * 1.2, i, Math.cos(i) * 1.2 + Math.PI / 2); g.add(l); } return g; },
  shell() { const m = mesh(new THREE.SphereGeometry(0.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xffc4b8); m.scale.y = 0.6; return grp(m); },
  parasol(color = 0xff6b8a) { const g = grp(at(cyl(0.02, 0.02, 1.3, 0xffffff, 8), 0, 0.65, 0)); const c = cone(0.7, 0.3, color, 10); c.position.y = 1.35; g.add(c); return g; },
  spot(color = 0xfff3c0) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4, 32, 1, true), glow(color, 0.13)); m.position.y = 2; return grp(m); },
  lamp() { const g = grp(at(cyl(0.005, 0.005, 0.6, 0x333333, 4), 0, 0.3, 0)); const s = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 16, 1, true), mat(0xffd36b)); s.material.side = THREE.DoubleSide; s.position.y = 0; g.add(s); const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff4c0 })); b.position.y = -0.04; g.add(b); return g; }
};

// ---------------- the sets ----------------
function skyTex(top, bot) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, top); g.addColorStop(0.62, bot); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const PLACE = {
  class: { sky: ['#ffe9d2', '#fff6ea'], ground: 0xe8cda6, light: 1 },
  park: { sky: ['#8fd3ff', '#e6f7ff'], ground: 0x8fd47a, light: 1 },
  beach: { sky: ['#7cc9ff', '#e3f6ff'], ground: C.sand, light: 1.05 },
  oreum: { sky: ['#9fd8ff', '#eefaff'], ground: 0x86c96a, light: 1 },
  stage: { sky: ['#1d1636', '#4a3470'], ground: 0x8a5a3a, light: 0.55 },
  room: { sky: ['#ffe7dc', '#fff3ec'], ground: 0xe9cdb4, light: 1 },
  night: { sky: ['#0f1838', '#2d3d72'], ground: 0x3e5a4a, light: 0.45 },
  cafe: { sky: ['#f6e2c6', '#fff4e4'], ground: 0xc89a6a, light: 0.95 },
  water: { sky: ['#8fd3ff', '#e6f7ff'], ground: 0xbfe9f5, light: 1.05 },
  market: { sky: ['#ffd9a0', '#fff3dc'], ground: 0xe2c49a, light: 1 },
  studio: { sky: ['#f3f4fa', '#ffffff'], ground: 0xeceef5, light: 1.05 },
  camp: { sky: ['#ff9a6a', '#ffe0b8'], ground: 0xe8d0a0, light: 0.75 }
};
function buildSet(scene, place, opts) {
  const P = PLACE[place] || PLACE.room, g = new THREE.Group(); scene.add(g);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(45, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex(...P.sky), side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.position.y = -8; g.add(sky);
  const groundM = new THREE.MeshStandardMaterial({ color: P.ground, roughness: 1, envMapIntensity: 0.4 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), groundM); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
  scene.fog = new THREE.Fog(new THREE.Color(P.sky[1]), 14, 42);
  const span = opts.long ? [-4, 14] : [-4, 4];
  const deco = (fn, n, zr, sr = [1, 1], xr = span) => { for (let i = 0; i < n; i++) { const o = fn(i); o.position.set(rnd(xr[0], xr[1]), 0, rnd(zr[0], zr[1])); o.rotation.y = rnd(0, 6.3); o.scale.multiplyScalar(rnd(sr[0], sr[1])); g.add(o); } };
  const out = { g, ground, anim: [] };
  if (place === 'park' || place === 'oreum') {
    deco(() => PROP.tree(1, Math.random() < 0.5 ? C.green : 0x9be06b), opts.long ? 12 : 6, [-7, -3.2], [0.9, 1.5]);
    deco(() => PROP.bush(1), opts.long ? 14 : 7, [-3, -1.6], [0.8, 1.3]);
    deco(i => PROP.flower([0xff8fb1, 0xffe066, 0xffffff, 0xb48cff][i % 4]), opts.long ? 30 : 14, [-1.6, 1.8], [0.9, 1.3]);
    deco(() => PROP.bush(0.7, 0x6fc35a), opts.long ? 6 : 3, [2.2, 3.2], [0.8, 1.1]);
    for (let i = 0; i < 5; i++) { const h = ball(place === 'oreum' ? 0x6fae5a : 0xa8dc8a, rnd(4, 7), rnd(1.2, 2.6), rnd(3, 5), { lo: true }); h.position.set(-14 + i * 8, -0.3, -16 - rnd(0, 4)); h.castShadow = false; g.add(h); }
    if (place === 'oreum') { deco(() => PROP.rock(rnd(0.6, 1.2)), opts.long ? 14 : 6, [-2.5, -1.2]); const peak = cone(6, 4.5, 0x5f9a50, 40); peak.position.set(6, 1.6, -20); peak.castShadow = false; g.add(peak); }
  } else if (place === 'beach' || place === 'camp') {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(90, 40, 60, 20), new THREE.MeshPhysicalMaterial({ color: C.sea, roughness: 0.25, clearcoat: 1, transparent: true, opacity: 0.92 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.02, -22.5); sea.receiveShadow = true; g.add(sea); out.sea = sea;
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(90, 0.25), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })); foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.03, -2.6); g.add(foam); out.foam = foam;
    if (place === 'beach') { deco(() => PROP.shell(), opts.long ? 18 : 8, [-2.2, 2.5], [0.8, 1.6]); deco(() => PROP.palm(rnd(0.9, 1.4)), opts.long ? 5 : 2, [1.6, 3], [1, 1]); const ps = PROP.parasol(); ps.position.set(-2.2, 0, -1.2); g.add(ps); }
    if (place === 'camp') { const t = PROP.tent(); t.position.set(-1.4, 0, -1.3); t.rotation.y = 0.4; g.add(t); deco(() => PROP.rock(0.6), 4, [-2, 1.5], [0.6, 1], [-3, 3]); }
  } else if (place === 'stage') {
    const fl = cyl(3.2, 3.3, 0.18, 0x9a643c, 48); fl.position.y = 0.09; fl.receiveShadow = true; g.add(fl);
    for (let i = 0; i < 14; i++) { const a = Math.PI + (i / 13) * Math.PI; const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: [0xff6b8a, 0xffd34d, 0x6bc6ff][i % 3] })); b.position.set(Math.cos(a) * 3.25, 0.2, -Math.sin(a) * 3.25 * -1); g.add(b); out.anim.push(t => b.material.color.setHSL((t * 0.4 + i / 14) % 1, 0.9, 0.65)); }
    for (let i = 0, n = opts.long ? 36 : 18; i < n; i++) { const c = cyl(0.32, 0.32, 6, 0xc42f4a, 12); c.position.set(-5 + i * 0.6, 3, -4.2 - Math.sin(i) * 0.15); c.castShadow = false; g.add(c); }
    [-1.8, 0, 1.8].forEach((x, i) => { const s = PROP.spot([0xfff3c0, 0xffd0f0, 0xc8e6ff][i]); s.position.set(x, 0, 0.2); s.rotation.z = (x ? -Math.sign(x) * 0.25 : 0); g.add(s); out.anim.push(t => { s.rotation.z = (x ? -Math.sign(x) * 0.25 : 0) + Math.sin(t * 1.6 + i) * 0.2; }); });
    out.stageY = 0.18;
  } else if (place === 'room' || place === 'class') {
    const wall = mesh(new THREE.PlaneGeometry(16, 6), place === 'class' ? 0xfff2df : 0xffe4d6); wall.position.set(0, 3, -3.4); wall.receiveShadow = true; g.add(wall);
    const rug = cyl(1.6, 1.6, 0.02, place === 'class' ? 0xb6e3d4 : 0xffd0dc, 40); rug.position.y = 0.01; rug.receiveShadow = true; g.add(rug);
    if (place === 'class') { const b = PROP.board(); b.position.set(0.4, 0, -3.2); g.add(b); [[-1.8, -1.6], [1.9, -1.2], [-2.2, 0.8], [2.3, 1.1]].forEach(([x, z]) => g.add(at(PROP.cone(), x, 0, z))); }
    else { const win = grp(at(box(1.3, 1.1, 0.08, 0xffffff), 0, 0, 0), at(mesh(new THREE.PlaneGeometry(1.1, 0.9), 0xbfe8ff), 0, 0, 0.05)); win.position.set(-1.2, 1.9, -3.32); g.add(win); const pl = grp(at(cyl(0.2, 0.16, 0.3, 0xe58a5a, 16), 0, 0.15, 0), at(PROP.bush(1.1, 0x6fc35a), 0, 0.28, 0)); pl.position.set(2.1, 0, -2.4); g.add(pl); }
  } else if (place === 'night') {
    for (let i = 0; i < 60; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.spark(), transparent: true, depthWrite: false, fog: false })); s.position.set(rnd(-25, 25), rnd(3, 14), rnd(-30, -15)); s.scale.setScalar(rnd(0.15, 0.5)); g.add(s); const ph = rnd(0, 6); out.anim.push(t => { s.material.opacity = 0.5 + Math.sin(t * 3 + ph) * 0.5; }); }
    const moon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6c8, fog: false })); moon.position.set(7, 9, -26); g.add(moon);
    deco(() => PROP.bush(1, 0x3f7a52), opts.long ? 10 : 6, [-3, -1.5], [0.8, 1.3]);
    deco(() => grp(at(box(0.5, 0.4, 0.5, 0xb88a5a), 0, 0.2, 0)), 4, [-2.4, -1.2], [0.8, 1.2]);
  } else if (place === 'cafe') {
    const wall = mesh(new THREE.PlaneGeometry(16, 6), 0xf9e8cf); wall.position.set(0, 3, -3.2); g.add(wall);
    const counter = grp(at(box(2.6, 0.9, 0.6, 0xa8744a), 0, 0.45, 0), at(box(2.7, 0.06, 0.66, 0xf7efe4), 0, 0.92, 0)); counter.position.set(0.4, 0, -2.3); g.add(counter);
    for (let i = 0; i < 3; i++) { const c = PROP.cup(); c.position.set(-0.4 + i * 0.5, 0.95, -2.3); g.add(c); }
    [-1.6, 0, 1.6].forEach(x => { const l = PROP.lamp(); l.position.set(x, 2.2, -1); g.add(l); });
    const shelf = at(box(2.2, 0.06, 0.3, C.woodD), 0.4, 1.8, -3.1); g.add(shelf); for (let i = 0; i < 5; i++) g.add(at(PROP.cake(), -0.4 + i * 0.4, 1.83, -3.05));
  } else if (place === 'water') {
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(14, 6, 70, 30), new THREE.MeshPhysicalMaterial({ color: 0x46b8e0, roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.82 }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(2.5, 0, 0); g.add(pool); out.pool = pool;
    const tiles = mesh(new THREE.PlaneGeometry(14, 6), 0x7fd2ee); tiles.rotation.x = -Math.PI / 2; tiles.position.set(2.5, -0.5, 0); g.add(tiles);
    for (const z of [-3.1, 3.1]) { const e = at(box(14.4, 0.16, 0.3, 0xffffff), 2.5, 0.02, z); g.add(e); }
    deco(() => PROP.palm(rnd(1, 1.4)), 3, [-6, -4], [1, 1], [-3, 9]);
    out.waterY = 0;
  } else if (place === 'market') {
    [-2.6, -0.8, 1.0, 2.8, 4.6, 6.4, 8.2].slice(0, opts.long ? 7 : 4).forEach((x, i) => { const s = PROP.stall([0xff6b6b, 0x6bc6ff, 0xffc93c, 0x8ef06b][i % 4]); s.position.set(x, 0, -2.4); g.add(s); });
    for (let i = 0; i < 10; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffb04a, fog: false })); l.position.set(-3 + i * (opts.long ? 1.3 : 0.7), 2.1 + Math.sin(i * 1.3) * 0.1, -1.6); g.add(l); }
  } else if (place === 'studio') {
    const cyc = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 6, 40, 1, true, Math.PI * 0.5, Math.PI), new THREE.MeshStandardMaterial({ color: 0xf6f7fc, side: THREE.BackSide, roughness: 1 }));
    cyc.position.set(0, 3, 0.5); g.add(cyc);
    for (const sx of [-1, 1]) { const sb = grp(at(cyl(0.02, 0.02, 1.6, 0x333333, 6), 0, 0.8, 0), at(box(0.6, 0.6, 0.12, 0xffffff), 0, 1.7, 0)); sb.position.set(sx * 1.8, 0, -0.8); sb.rotation.y = -sx * 0.6; g.add(sb); }
  }
  return out;
}

// ---------------- particles & screen effects ----------------
class FX {
  constructor(scene) { this.scene = scene; this.list = []; }
  sprite(map, color) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: color ?? 0xffffff, transparent: true, depthWrite: false, fog: false })); this.scene.add(s); return s; }
  burst(pos, kind, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const conf = kind === 'conf', s = this.sprite(T[kind](), conf ? CONF_COLORS[i % CONF_COLORS.length] : o.color);
      s.position.copy(pos); if (o.jitter) s.position.add(V3(rnd(-o.jitter, o.jitter), rnd(-o.jitter, o.jitter) * 0.5, rnd(-o.jitter, o.jitter)));
      const a = rnd(0, Math.PI * 2), sp = (o.speed ?? 2) * rnd(0.55, 1.15);
      const v = V3(Math.cos(a) * sp * (o.flat ? 1 : rnd(0.4, 1)), (o.up ?? 1.6) * rnd(0.6, 1.3), Math.sin(a) * sp * (o.flat ? 1 : rnd(0.4, 1)) * (o.zk ?? 0.6));
      this.list.push({ s, v, t: 0, life: (o.life ?? 1) * rnd(0.75, 1.15), size: (o.size ?? 0.22) * rnd(0.7, 1.25), grav: o.grav ?? -3.5, rot: conf ? rnd(-12, 12) : rnd(-3, 3), drag: o.drag ?? 0.9, delay: (o.stagger || 0) * i });
    }
  }
  ring(pos, color = 0xffffff, r = 1.4, life = 0.45, flat = true) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    m.position.copy(pos); if (flat) m.rotation.x = -Math.PI / 2; this.scene.add(m);
    this.list.push({ ring: m, t: 0, life, r });
  }
  rays(pos, size = 3, life = 1.6) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: T.rays(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    m.position.copy(pos); this.scene.add(m); this.list.push({ rays: m, t: 0, life, size, base: life > 3 ? 0.45 : 1 });
    return m;
  }
  streak(pos, vx) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false, fog: false }));
    m.position.copy(pos); m.scale.set(rnd(0.5, 1.3), rnd(0.012, 0.025), 1); this.scene.add(m);
    this.list.push({ streak: m, vx, t: 0, life: 0.35 });
  }
  update(dt, cam) {
    this.list = this.list.filter(p => {
      if (p.streak) { p.t += dt; p.streak.position.x += p.vx * dt; p.streak.quaternion.copy(cam.quaternion); p.streak.material.opacity = 0.7 * (1 - p.t / p.life); if (p.t >= p.life) { this.scene.remove(p.streak); p.streak.geometry.dispose(); return false; } return true; }
      if (p.delay > 0) { p.delay -= dt; if (p.s) p.s.visible = false; return true; }
      p.t += dt; const u = p.t / p.life;
      if (p.ring) { const k = p.r * eOut(Math.min(1, u)); p.ring.scale.setScalar(Math.max(0.01, k)); p.ring.material.opacity = 0.9 * (1 - u); if (!p.ring.rotation.x) p.ring.lookAt(cam.position); if (u >= 1) { this.scene.remove(p.ring); return false; } return true; }
      if (p.rays) { p.rays.lookAt(cam.position); p.rays.rotateZ(p.t * 0.8); const k = p.size * eBack(Math.min(1, p.t / 0.35)); p.rays.scale.setScalar(k); p.rays.material.opacity = (p.base ?? 1) * (u > 0.7 ? (1 - u) / 0.3 : 1); if (u >= 1) { this.scene.remove(p.rays); return false; } return true; }
      const s = p.s; s.visible = true;
      p.v.y += p.grav * dt; p.v.multiplyScalar(Math.pow(p.drag, dt * 10)); s.position.addScaledVector(p.v, dt);
      const pop = p.t < 0.08 ? p.t / 0.08 * 1.4 : p.t < 0.18 ? lerp(1.4, 1, (p.t - 0.08) / 0.1) : 1;
      s.scale.setScalar(p.size * pop); s.material.rotation += p.rot * dt;
      s.material.opacity = u > 0.65 ? Math.max(0, 1 - (u - 0.65) / 0.35) : 1;
      if (u >= 1) { this.scene.remove(s); s.material.dispose(); return false; }
      return true;
    });
  }
}

// ---------------- the pet puppet ----------------
function makePet(desc) {
  const P = buildPet(desc.sp, desc.breed, null, { coat: desc.coat, eye: desc.eye, g: desc.g, weight: desc.weight, outfit: desc.outfit || {}, old: desc.old || 0 });
  P.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  applyPose(P, 0, 0, 0, 0);
  P.root.updateMatrixWorld(true);
  const bx = new THREE.Box3().setFromObject(P.root), size = bx.getSize(V3());
  const norm = 0.95 / Math.max(size.y, size.z * 0.85);
  const rig = new THREE.Group(); rig.rotation.order = 'YXZ'; rig.add(P.root);
  const hindZ = P.dims.bodyLen * 0.55 * (P.root.scale.z || 1);
  return { P, rig, norm, hindZ, size };
}
function newState() { return { x: 0, y: 0, z: 0, ry: 0, rx: 0, rz: 0, sit: 0, lie: 0, walk: 0, amp: 0, gait: 0, hx: 0, hy: 0, hz: 0, eyes: 0, tongue: false, wag: 4, wagAmp: 0.3, tailDown: 0, sq: 1, tuck: 0, paw: null, front: null, hind: null, stand: 0, earsDown: 0, legKick: 0 }; }
let blinkT = 2;
function drivePet(pet, s, t, dt) {
  const P = pet.P;
  applyPose(P, s.sit, s.lie, s.walk, s.amp, s.gait);
  P.legs.forEach((l, i) => {
    const front = l.userData.front;
    if (s.tuck) l.rotation.x = lerp(l.rotation.x, front ? -1.25 : 1.15, s.tuck);
    if (s.front != null && front) l.rotation.x = s.front + (i === 0 ? 0.05 : -0.05);
    if (s.hind != null && !front) l.rotation.x = s.hind;
    if (s.legKick && s.lie) l.rotation.x += Math.sin(t * 14 + i * 1.7) * 0.35 * s.legKick;
  });
  if (s.paw != null) P.legs[0].rotation.x = s.paw;
  P.head.rotation.set(s.hx, s.hy, s.hz);
  blinkT -= dt; if (blinkT < 0) blinkT = 2 + Math.random() * 2.5;
  const closed = s.eyes > 0 || blinkT < 0.1;
  P.eyes.forEach((e, i) => { e.visible = !closed; P.lids[i].visible = closed; P.lids[i].rotation.z = s.eyes === 2 ? Math.PI : 0; });
  P.tongue.visible = !!s.tongue && !P.cat;
  if (P.tailSegs) P.tailSegs.forEach((sg, i) => { sg.rotation.z = Math.sin(t * s.wag * 0.45 - i * 0.5) * s.wagAmp * 0.35; });
  else P.tail.rotation.y = Math.sin(t * s.wag) * s.wagAmp;
  P.tail.rotation.x = 0.7 * s.tailDown - 0.35 * (s.wagAmp > 0.5 ? 1 : 0);
  P.ears.forEach((ear, i) => {
    if (ear.userData.bx === undefined) ear.userData.bx = ear.rotation.x;
    if (P.breed.ear !== 'flop') ear.rotation.x = ear.userData.bx + 0.55 * s.earsDown;
    ear.rotation.y = Math.sin(t * 1.7 + i) * 0.05;
  });
  if (P.tag) P.tag.rotation.z = Math.sin(t * 5) * 0.25;
  P.root.position.z = s.stand * pet.hindZ;
  P.root.position.y = 0;
  pet.rig.position.set(s.x, s.y, s.z);
  pet.rig.rotation.set(s.rx - s.stand * 1.05, s.ry, s.rz);
  const sy = s.sq, sx = 1 / Math.sqrt(Math.max(0.3, sy));
  pet.rig.scale.set(pet.norm * sx, pet.norm * sy, pet.norm * sx);
}
// world position of the pet's mouth (for things it catches or eats)
function mouthPos(pet) { pet.rig.updateMatrixWorld(true); return pet.P.head.localToWorld(pet.P.mouthLocal.clone()); }
function headPos(pet) { pet.rig.updateMatrixWorld(true); return pet.P.head.getWorldPosition(V3()); }

// ---------------- the moves ----------------
// each returns update(t, dt) that fills the pet state `s` and camera goal `cam`
// ctx: { s, cam, pet, scene, set, fx, hit(power, pos, word), word(text, kind), once(key), variant, fail, friend() }
const MOVES = {
  trick(c) {
    const v = c.variant, add = o => { c.scene.add(o); return o; };
    let hand = null, cam2 = null, treat = null, cust = null, table = null;
    if (v === 'five' || v === 'pat') { hand = add(PROP.hand()); hand.position.set(2.2, 1.2, 0.5); hand.rotation.set(0, Math.PI, v === 'five' ? Math.PI / 2 : 0); }
    if (v === 'camera') { cam2 = add(PROP.camera()); cam2.position.set(-1.05, 0, 0.95); cam2.rotation.y = 2.3; }
    if (v === 'shop') { table = add(PROP.table()); table.position.set(0.75, 0, 0.35); cust = c.friend(); c.mem.cake = add(PROP.cake()); c.mem.cake.visible = false; c.mem.cake.position.set(0.62, 0.66, 0.4); }
    if (v === 'wait') { treat = add(PROP.treat()); treat.position.set(0, 0.02, 0.75); }
    let caught = false;
    return (t, dt) => {
      const s = c.s;
      // walk in from the left, turn to the camera, sit
      const wIn = seg(t, 0, 0.9);
      s.x = lerp(-2.2, 0, eOut(wIn)); s.z = 0; s.ry = lerp(Math.PI / 2, 0.15, eInOut(seg(t, 0.55, 1.05)));
      s.walk = t * 11; s.amp = (1 - seg(t, 0.75, 1.0)) * 0.9; s.gait = 0.6;
      s.sit = eOut(seg(t, 0.95, 1.25)); s.wag = 9; s.wagAmp = 0.45;
      s.hx = -0.1; s.hy = 0; s.hz = 0;
      c.cam.pos.set(0.5, 0.75, 2.9); c.cam.look.set(0, 0.45, 0);
      if (v === 'five' || v === 'pat') {
        const hin = eOut(seg(t, 1.2, 1.7));
        if (v === 'five') {
          hand.position.set(lerp(1.6, 0.62, hin), lerp(-0.4, 0.66, hin), 0.42); hand.rotation.set(0, Math.PI - 0.35, Math.PI / 2 - 0.25);
          s.ry = lerp(0.15, 0.75, eInOut(seg(t, 1.2, 1.6)));
          const up = seg(t, 1.55, 1.9);
          s.paw = lerp(0.42, -1.7, eBack(up)); s.hx = -0.25 * up;
          if (t >= 1.9 && c.once('five')) { c.hit(1, V3(0.5, 0.68, 0.42), c.word0); }
          if (t > 1.9) { const back = eInOut(seg(t, 2.0, 2.4)); hand.position.x = lerp(0.62, 1.6, back); hand.position.y = lerp(0.66, -0.4, back); s.paw = lerp(-1.7, 0.42, eOut(seg(t, 2.05, 2.35))); }
          if (t > 2.3) { s.eyes = 1; s.tongue = true; s.wag = 16; s.wagAmp = 0.7; }
          c.cam.pos.set(lerp(0.5, 0.2, seg(t, 1.3, 1.9)), 0.72, lerp(2.9, 2.3, eInOut(seg(t, 1.3, 1.9)))); c.cam.look.set(0.2, 0.5, 0.1);
        } else { // pat: hand pats the head a few times
          const hp = headPos(c.pet);
          hand.position.set(lerp(2.2, hp.x + 0.05, hin), lerp(1.2, hp.y + 0.28 + Math.max(0, Math.sin((t - 1.7) * 14)) * 0.1 * seg(t, 1.7, 1.75) * (1 - seg(t, 2.9, 3.0)), hin), hp.z); hand.rotation.set(0, Math.PI, 0.1);
          if (t > 1.7 && t < 3) { s.eyes = 1; s.hz = Math.sin(t * 6) * 0.15; s.sq = 1 - Math.max(0, Math.sin((t - 1.7) * 14)) * 0.05; if (Math.floor((t - 1.7) * 14 / Math.PI) !== c.mem.pk) { c.mem.pk = Math.floor((t - 1.7) * 14 / Math.PI); c.fx.burst(V3(hp.x, hp.y + 0.3, hp.z), 'heart', 2, { speed: 0.6, up: 1.2, size: 0.16, life: 0.9, grav: 0.3 }); SND.pop(); } }
          if (t >= 2.2 && c.once('pat')) c.hit(0.6, V3(hp.x, hp.y + 0.3, hp.z), c.word0, 'soft');
          if (t > 3.0) hand.position.x = lerp(hp.x, 2.4, eInOut(seg(t, 3.0, 3.3)));
          c.cam.pos.set(0.6, 0.85, 2.4);
        }
      } else if (v === 'camera') {
        const shots = [1.55, 2.05, 2.55];
        shots.forEach((st, i) => { if (t >= st && c.once('shot' + i)) { c.flash(0.9); SND.shutter(); cam2.userData.light.intensity = 12; c.fx.burst(V3(0, 0.6, 0.3), 'spark', 6, { speed: 1.4, up: 1, size: 0.18, life: 0.5, grav: 0 }); if (i === 2) c.hit(0.8, V3(0, 0.75, 0.3), c.word0); } });
        cam2.userData.light.intensity *= Math.pow(0.02, dt);
        // poses: head tilt, paw up, look over the shoulder
        if (t > 1.3) { const ph = t < 1.8 ? 0 : t < 2.3 ? 1 : 2; s.hz = [0.25, -0.2, 0.1][ph]; s.hy = [0.15, -0.3, 0.35][ph]; s.paw = ph === 1 ? -0.9 : null; s.eyes = ph === 2 ? 1 : 0; s.tongue = ph !== 0; }
        c.cam.pos.set(0.35, 0.72, 2.6); c.cam.look.set(0, 0.48, 0);
      } else if (v === 'shop') {
        // a customer comes in and sits at the table; the pet bows, serves cake, coins come back — 딸랑!
        const f = cust.s, fin = eOut(seg(t, 0.5, 1.4));
        f.x = lerp(2.8, 1.4, fin); f.z = 0.3; f.ry = fin < 1 ? -Math.PI / 2 : lerp(-Math.PI / 2, -1.9, seg(t, 1.4, 1.6)); f.walk = t * 11; f.amp = fin < 1 ? 0.85 : 0; f.gait = 0.4; f.sit = seg(t, 1.45, 1.7); f.wag = 6; f.wagAmp = 0.3;
        const bow = Math.sin(seg(t, 1.6, 2.0) * Math.PI);
        s.hx = 0.5 * bow; s.rx = 0.14 * bow; s.wag = 14; s.wagAmp = 0.6; s.ry = 0.5;
        if (t >= 1.75 && c.once('hello')) { c.word('어서 오세요', 'small'); SND.coin(); }
        if (t >= 2.05 && c.once('serve')) { c.mem.cake.visible = true; c.mem.cake.userData.t0 = t; SND.pop(); c.fx.burst(V3(0.62, 0.8, 0.4), 'spark', 6, { speed: 1, up: 1, size: 0.15, life: 0.5, grav: 0 }); c.word('맛있게 드세요', 'small', 1); }
        if (c.mem.cake.visible) { const u = eBack(seg(t, c.mem.cake.userData.t0, c.mem.cake.userData.t0 + 0.3)); c.mem.cake.scale.setScalar(Math.max(0.01, u * 1.4)); }
        if (t > 2.3) { f.eyes = 1; f.tongue = true; f.wag = 14; f.wagAmp = 0.6; f.hx = Math.sin(t * 12) * 0.08; }
        if (t >= 2.6 && c.once('shopHit')) { c.hit(1.1, V3(0.9, 0.85, 0.4), c.word0); c.fx.burst(V3(1.2, 0.9, 0.45), 'coin', 10, { speed: 1.4, up: 2.6, size: 0.15, life: 1.1, grav: -6 }); SND.coin(); }
        if (t > 2.6) { s.eyes = 1; s.tongue = true; }
        c.cam.pos.set(0.7, 1.1, 3.35); c.cam.look.set(0.65, 0.45, 0.3);
      } else if (v === 'wait') {
        // treat on the floor: wait… wait… (shaking) …OK! — then snap it up
        if (t > 1.2 && t < 2.3) { s.hx = 0.35; s.hz = Math.sin(t * 40) * 0.02 * seg(t, 1.6, 2.2); s.sq = 1 - Math.sin(t * 40) * 0.01; if (c.once('wait')) c.word('기다려…', 'small'); }
        if (t >= 2.3 && c.once('ok')) { c.word('먹어!', 'small'); SND.boing(); }
        const lunge = seg(t, 2.35, 2.55);
        if (t > 2.35) { s.sit = 1 - lunge; s.z = 0.35 * eOut(lunge); s.hx = 0.6 * Math.sin(lunge * Math.PI); }
        if (t >= 2.55 && !caught) { caught = true; c.scene.remove(treat); c.hit(0.8, V3(0, 0.2, 0.75), '냠!'); }
        c.cam.pos.set(0.9, 0.65, 2.5); c.cam.look.set(0, 0.35, 0.3);
      }
    };
  },
  sniff(c) {
    const v = c.variant, items = [];
    const xs = [-0.9, 0, 0.9];
    let mouse = null, puzzle = null, beam = null;
    if (v === 'box' || v === 'patrol' || v === 'market') {
      xs.forEach((x, i) => { const b = v === 'market' ? PROP.crate(true) : PROP.giftbox([0xff8fb1, 0x8fd3ff, 0xffd166][i], [0xfff07a, 0xffffff, 0xff6b6b][i]); b.position.set(x, 0, 0.45); if (v === 'patrol') b.children[0].material.color.setHex(0xb88a5a); c.scene.add(b); items.push(b); });
    }
    if (v === 'patrol') { mouse = PROP.mouse(); mouse.visible = false; c.scene.add(mouse); beam = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.4, 24, 1, true), glow(0xfff6c0, 0.18)); c.scene.add(beam); const L = new THREE.SpotLight(0xfff6c0, 18, 6, 0.5, 0.6); c.scene.add(L, L.target); c.mem.spot = L; }
    if (v === 'puzzle') { puzzle = PROP.puzzle(); puzzle.position.set(0, 0, 0.2); c.scene.add(puzzle); puzzle.userData.pieces.forEach((p, i) => { p.userData.home = p.position.clone(); p.position.add(V3(rnd(-0.5, 0.5), 0.0, rnd(0.2, 0.5))); p.rotation.y = rnd(-1, 1); }); }
    return (t, dt) => {
      const s = c.s;
      s.wag = 7; s.wagAmp = 0.35; s.gait = 0.15; s.amp = 0.75;
      if (v === 'puzzle') {
        // pushes each piece into place with the nose: 딸깍 딸깍 딸깍 … 완성!
        const pcs = puzzle.userData.pieces;
        const k = clamp(Math.floor((t - 0.6) / 0.6), -1, 3);
        const tgt = k >= 0 ? pcs[k] : pcs[0];
        const tx = (tgt.userData.home || tgt.position).x, tz = 0.2 + (tgt.userData.home || tgt.position).z - 0.42;
        c.mem.px = (c.mem.px ?? -1.2) + (tx - (c.mem.px ?? -1.2)) * Math.min(1, dt * 5); c.mem.pz = (c.mem.pz ?? -0.5) + (tz - (c.mem.pz ?? -0.5)) * Math.min(1, dt * 5);
        s.x = c.mem.px; s.z = c.mem.pz; s.ry = 0; s.walk = t * 9; s.amp = 0.4; s.hx = 0.65 + Math.sin(t * 20) * 0.05;
        pcs.forEach((p, i) => { const st = 0.6 + i * 0.6 + 0.35; const u = seg(t, st - 0.3, st); p.position.lerpVectors(p.userData.from || (p.userData.from = p.position.clone()), p.userData.home, eBack(u)); p.rotation.y *= (1 - u); if (t >= st && c.once('pc' + i)) { SND.pop(); c.fx.burst(p.getWorldPosition(V3()).add(V3(0, 0.08, 0)), 'star', 4, { speed: 1, up: 1, size: 0.13, life: 0.5 }); c.shake(0.04); } });
        if (t >= 3.0 && c.once('done')) { c.hit(1, V3(0, 0.2, 0.2), c.word0); }
        if (t > 3.0) { s.hx = 0; s.eyes = 1; s.tongue = true; }
        c.cam.pos.set(0.3, 1.55, 2.5); c.cam.look.set(0, 0.25, 0.05);
        return;
      }
      // walk from box to box, nose down, sniff (head bobs), the third one is it
      const stops = xs.map((x, i) => 0.5 + i * 0.85);
      let tx = -2.2;
      stops.forEach((st, i) => { if (t > st - 0.45) tx = xs[i]; });
      const moving = Math.abs(tx - s.x) > 0.04;
      s.x += (tx - s.x) * Math.min(1, dt * 4.5); s.z = -0.05; c.mem.ry = moving ? Math.PI / 2 : lerp(c.mem.ry ?? Math.PI / 2, 0, Math.min(1, dt * 8)); s.ry = c.mem.ry;
      if (moving) s.walk += dt * 11;
      s.amp = moving ? 0.8 : 0; s.hx = moving ? 0.45 : 0.55 + Math.sin(t * 28) * 0.06;
      for (let i = 0; i < 2; i++) if (t > stops[i] + 0.15 && t < stops[i] + 0.55) { s.hy = Math.sin((t - stops[i]) * 9) * 0.35; if (c.once('q' + i)) c.word(v === 'patrol' ? '여긴 없네' : '킁킁', 'small', i); }
      if (beam) { const bx = Math.sin(t * 1.6) * 1.2; beam.position.set(bx * 0.6, 1.3, 0.8); beam.rotation.set(-0.5, 0, bx * 0.3); c.mem.spot.position.set(0, 2.4, 2); c.mem.spot.target.position.set(s.x, 0, s.z); }
      const big = stops[2] + 0.35;
      if (t >= big && c.once('found')) {
        const it = items[2];
        if (v === 'box') { it.userData.lid.userData.v = V3(0.6, 3.2, 0.6); c.hit(1.1, V3(xs[2], 0.45, 0.45), c.word0); c.fx.burst(V3(xs[2], 0.4, 0.45), 'conf', 22, { speed: 2.2, up: 3, size: 0.09, life: 1.4, grav: -4 }); const tr = PROP.treat(); tr.position.set(xs[2], 0.35, 0.45); c.scene.add(tr); c.mem.tr = tr; }
        else if (v === 'market') { const tg = PROP.tangerine(1.4); tg.position.set(xs[2], 0.4, 0.45); c.scene.add(tg); c.mem.tr = tg; c.hit(1, V3(xs[2], 0.45, 0.45), c.word0); }
        else { mouse.visible = true; mouse.position.set(xs[2] + 0.3, 0, 0.2); c.word('찍!', 'small'); SND.boing(); }
      }
      if (v === 'box' && items[2].userData.lid.userData.v) { const L = items[2].userData.lid, vv = L.userData.v; vv.y -= 9 * dt; L.position.addScaledVector(vv, dt); L.rotation.z -= 6 * dt; }
      if (c.mem.tr) { const u = seg(t, big, big + 0.5); c.mem.tr.position.y = 0.35 + Math.sin(u * Math.PI) * 0.6; c.mem.tr.rotation.y += dt * 6; if (u >= 1 && c.once('eat')) { c.scene.remove(c.mem.tr); c.word('냠!', 'small'); SND.pop(); } }
      if (v === 'patrol' && t > big) { const u = seg(t, big + 0.2, big + 0.75); mouse.position.x = xs[2] + 0.3 + u * 0.9; s.ry = Math.PI / 2; if (u > 0) { s.x = lerp(xs[2], xs[2] + 1.15, eOut(u)); s.y = Math.sin(u * Math.PI) * 0.45; s.tuck = Math.sin(u * Math.PI); s.walk += dt * 14; s.amp = 0; } if (u >= 1 && c.once('pounce')) { c.hit(1.3, V3(s.x + 0.1, 0.2, s.z), c.word0); } }
      if (t > big + 0.1) { s.eyes = 1; s.tongue = true; s.wag = 16; s.wagAmp = 0.7; }
      c.cam.pos.set(s.x * 0.6 + 0.3, 1.35, 2.8); c.cam.look.set(s.x * 0.7, 0.35, 0.1);
    };
  },
  run(c) {
    const v = c.variant;
    let friend = null, toy = null;
    if (v === 'friend') { friend = c.friend(); toy = PROP.ball(0x6bc6ff); c.scene.add(toy); }
    return (t, dt) => {
      const s = c.s;
      if (v === 'beach') { // gallop along the waterline, splashes, then leaps through a wave
        const x = -1.8 + t * 2.2; s.x = x; s.z = -1.9 + Math.sin(t * 2) * 0.12; s.ry = Math.PI / 2;
        s.walk = t * 17; s.amp = 1; s.gait = 1; s.tongue = true; s.wag = 14; s.wagAmp = 0.6; s.hx = -0.05;
        if (Math.floor(t * 6) !== c.mem.sp) { c.mem.sp = Math.floor(t * 6); c.fx.burst(V3(x - 0.2, 0.05, s.z), 'drop', 3, { speed: 0.9, up: 1.8, size: 0.09, life: 0.6, grav: -6 }); }
        const j = seg(t, 2.1, 2.75); if (j > 0 && j < 1) { s.y = Math.sin(j * Math.PI) * 0.6; s.tuck = Math.sin(j * Math.PI); s.rx = lerp(-0.35, 0.3, j); }
        if (t >= 2.75 && c.once('land')) { c.hit(1, V3(x, 0.1, s.z), c.word0); SND.splash(); c.fx.burst(V3(x, 0.1, s.z), 'drop', 16, { speed: 1.8, up: 3, size: 0.12, life: 0.9, grav: -7 }); }
        c.cam.pos.set(x + 1.2, 0.8, s.z + 2.6); c.cam.look.set(x + 0.4, 0.35, s.z);
        return;
      }
      // chase the friend around in a circle, the ball bounces; at the end leap and catch it
      const om = 2.1, a = t * om, R = 0.95;
      const ax = Math.cos(a) * R, az = Math.sin(a) * R * 0.7;
      const catchT = 2.3;
      if (t < catchT) {
        s.x = ax; s.z = az; s.ry = Math.atan2(-Math.sin(a) * R, Math.cos(a) * R * 0.7); s.ry = Math.atan2(-Math.sin(a), Math.cos(a) * 0.7);
        s.walk = t * 17; s.amp = 1; s.gait = 1; s.tongue = true; s.wag = 16; s.wagAmp = 0.7;
        const fa = a + 0.9; friend.s.x = Math.cos(fa) * R; friend.s.z = Math.sin(fa) * R * 0.7; friend.s.ry = Math.atan2(-Math.sin(fa), Math.cos(fa) * 0.7);
        friend.s.walk = t * 17 + 1; friend.s.amp = 1; friend.s.gait = 1; friend.s.wag = 14; friend.s.wagAmp = 0.6; friend.s.tongue = true;
        toy.position.set(Math.cos(fa + 0.5) * R * 0.5, 0.13 + Math.abs(Math.sin(t * 7)) * 0.5, Math.sin(fa + 0.5) * R * 0.4);
        if (Math.abs(Math.sin(t * 7)) < 0.08 && c.once('b' + Math.floor(t * 7 / Math.PI))) SND.step();
      } else {
        // ball flies up; pet leaps for it
        const u = seg(t, catchT, catchT + 0.55);
        if (c.once('throw')) { c.mem.b0 = toy.position.clone(); c.mem.p0 = V3(s.x, 0, s.z); SND.whoosh(); }
        const tgt = V3(0, 0, 0.3);
        toy.position.lerpVectors(c.mem.b0, V3(0, 0.85, 0.3), u); toy.position.y += Math.sin(u * Math.PI) * 0.6;
        s.x = lerp(c.mem.p0.x, tgt.x, eOut(u)); s.z = lerp(c.mem.p0.z, tgt.z, eOut(u)); s.y = Math.sin(u * Math.PI) * 0.55; s.tuck = Math.sin(u * Math.PI);
        s.ry = lerp(s.ry, 0.2, Math.min(1, dt * 10)); s.rx = lerp(-0.4, 0.2, u); s.amp = 0;
        friend.s.amp *= 0.9; friend.s.sit = seg(t, catchT + 0.3, catchT + 0.6); friend.s.ry = lerp(friend.s.ry, -0.6, Math.min(1, dt * 5));
        if (u >= 0.55 && c.once('catch')) { c.hit(1.2, toy.position.clone(), c.word0); c.slow(0.35, 0.25); }
        if (u >= 0.55) toy.position.copy(mouthPos(c.pet));
        if (t > catchT + 0.6) { s.eyes = 1; }
      }
      const fc = t < catchT ? V3(0, 0.35, 0) : V3(s.x, 0.5, s.z);
      c.cam.pos.set(fc.x * 0.5 + 0.9, 1.25 - seg(t, catchT, catchT + 0.4) * 0.3, fc.z * 0.5 + 3.0); c.cam.look.set(fc.x * 0.8, fc.y, fc.z * 0.6);
    };
  },
  hurdle(c) {
    const v = c.variant, obs = [], xs = [1.2, 3.0, 4.8];
    xs.forEach((x, i) => {
      let o;
      if (v === 'tower') { o = grp(at(box(0.5, 0.28 + i * 0.25, 0.6, [0xffd166, 0x8fd3ff, 0xff8fb1][i]), 0, (0.28 + i * 0.25) / 2, 0)); }
      else if (v === 'rescue') { o = PROP.rock(1.1 + i * 0.15); }
      else { o = PROP.hurdle(0.38 + i * 0.06); }
      o.position.set(x, 0, 0); c.scene.add(o); obs.push(o);
    });
    if (v === 'rescue') { const f = PROP.flag(0xff5a5a); f.position.set(6.2, 0, -0.5); c.scene.add(f); c.mem.flag = f; }
    if (v === 'tower') { const top = grp(at(box(0.9, 0.95, 0.8, 0xb6e3d4), 0, 0.475, 0)); top.position.set(6.3, 0, 0); c.scene.add(top); c.mem.top = top; }
    const speed = 2.15;
    return (t, dt) => {
      const s = c.s, endX = 6.3;
      const x = Math.min(-1.0 + t * speed, endX - (v === 'tower' ? 0 : 0.4));
      s.x = x; s.z = 0; s.ry = Math.PI / 2; s.gait = 1; s.amp = x < endX - 0.5 ? 1 : 0; s.walk = t * 16; s.tongue = true; s.wag = 12; s.wagAmp = 0.5;
      let y = 0, tuck = 0, rx = 0, k = 0;
      xs.forEach((ox, i) => {
        const h = v === 'tower' ? 0.28 + i * 0.25 : 0.55 + i * 0.07;
        const a = ox - 0.75, b = ox + 0.55;
        if (x > a && x < b) { const u = (x - a) / (b - a); y = Math.max(y, Math.sin(u * Math.PI) * (h + 0.25)); tuck = Math.sin(u * Math.PI); rx = lerp(-0.45, 0.4, u); k = i; }
        if (v === 'tower' && x >= ox && x < ox + 0.5) y = Math.max(y, h);
        if (x >= b - 0.05 && c.once('land' + i)) {
          c.fx.burst(V3(x, 0.05, 0), 'puff', 6, { speed: 1, up: 0.5, size: 0.3, life: 0.5, grav: 0, flat: true });
          if (i < 2) { c.shake(0.08); c.word(i === 0 ? '훌쩍!' : '한 번 더!', 'small', i); SND.boing(); }
        }
      });
      if (v === 'tower' && x > endX - 0.5) y = Math.max(y, lerp(0, 0.95, seg(x, endX - 0.9, endX - 0.4)));
      s.y = y; s.tuck = tuck; s.rx = rx;
      if (x >= endX - 0.45 && c.once('fin')) { c.hit(1.3, V3(x, 0.6 + (v === 'tower' ? 0.95 : 0), 0), c.word0); c.fx.burst(V3(x, 1, 0), 'conf', 26, { speed: 2.5, up: 3.5, size: 0.08, life: 1.6, grav: -4 }); if (c.mem.flag) c.mem.flag.userData.up = 1; }
      if (c.mem.flag) c.mem.flag.userData.cloth.rotation.y = Math.sin(t * 8) * 0.3;
      if (x >= endX - 0.45) { s.ry = lerp(s.ry, 0.4, 0.2); s.eyes = 1; s.sit = seg(t, ACT_END - 0.4, ACT_END); }
      // camera rides along beside the track, low for speed
      const lead = s.amp ? 0.9 : 0.2;
      c.cam.pos.set(x + lead + 0.4, 0.6 + y * 0.85, 2.9); c.cam.look.set(x + lead, 0.4 + y * 0.9, 0);
      c.speedLines = s.amp > 0.5;
    };
  },
  frisbee(c) {
    const d = PROP.disc(); d.scale.setScalar(0.75); c.scene.add(d);
    return (t, dt) => {
      const s = c.s, catchT = 1.95;
      // disc flies in a long arc from the left; pet sprints under it and leaps
      const u = seg(t, 0.2, catchT);
      const p0 = V3(-3.2, 1.2, -1.0), p1 = V3(1.6, 1.05, 0.2);
      if (t < catchT) {
        d.position.lerpVectors(p0, p1, u); d.position.y += Math.sin(u * Math.PI) * 0.6; d.rotation.y += dt * 18; d.rotation.z = 0.25;
        if (c.once('throw')) SND.whoosh();
        const run = seg(t, 0.35, catchT - 0.4);
        s.x = lerp(-1.6, 1.25, eInOut(run)); s.z = lerp(0.6, 0.2, run); s.ry = Math.PI / 2 - 0.2; s.walk = t * 18; s.amp = t < catchT - 0.4 ? 1 : 0; s.gait = 1; s.tongue = true; s.hx = -0.25;
        const lp = seg(t, catchT - 0.4, catchT); s.y = Math.sin(lp * Math.PI * 0.5) * 0.75; s.tuck = lp; s.rx = -0.5 * lp; s.stand = 0.35 * lp; s.hx = lerp(-0.25, -0.6, lp);
      } else {
        if (c.once('catch')) { c.hit(1.5, d.position.clone(), c.word0); c.slow(0.5, 0.22); c.mem.d0 = d.position.clone(); }
        const fall = seg(t, catchT, catchT + 0.45);
        s.y = Math.max(0, 0.75 * Math.cos(fall * Math.PI * 0.5)); s.tuck = 1 - fall; s.rx = lerp(-0.5, 0.2, fall); s.stand = 0.35 * (1 - fall); s.hx = -0.1;
        if (fall >= 1 && c.once('land')) { c.fx.burst(V3(s.x, 0.05, s.z), 'puff', 7, { speed: 1.2, up: 0.4, size: 0.3, life: 0.5, grav: 0, flat: true }); c.shake(0.08); SND.step(); }
        // trot back proudly, disc in mouth
        const back = seg(t, catchT + 0.5, ACT_END);
        if (back > 0) { s.ry = lerp(Math.PI / 2, -0.4, eOut(seg(back, 0, 0.3))); s.x = lerp(1.25, 0.5, back); s.z = lerp(0.2, 0.7, back); s.walk = t * 11; s.amp = 0.8; s.gait = 0.5; s.wag = 16; s.wagAmp = 0.7; s.tongue = false; }
        if (c.fail) { const u = seg(t, catchT, catchT + 0.5); d.position.set(c.mem.d0.x + u * 0.6, Math.max(0.02, c.mem.d0.y * (1 - u * u)), c.mem.d0.z + u * 0.3); d.rotation.x += dt * 8; }
        else { d.position.copy(mouthPos(c.pet)); d.rotation.set(Math.PI / 2 - 0.3, 0, s.ry); }
      }
      const k = seg(t, catchT - 0.6, catchT);
      c.cam.pos.set(s.x + lerp(0.6, 1.2, k), lerp(0.9, 0.5, k), lerp(3.0, 3.1, k)); c.cam.look.set(lerp(s.x, s.x + 0.25, k), lerp(0.45, 0.8, k), lerp(0.1, 0.2, k));
      if (t > catchT + 0.6) { c.cam.pos.set(s.x + 0.4, 0.8, s.z + 2.3); c.cam.look.set(s.x, 0.45, s.z); }
    };
  },
  swim(c) {
    const duck = PROP.duck(); c.scene.add(duck); duck.position.set(2.2, 0, -0.7);
    const fl = PROP.float(); c.scene.add(fl); fl.position.set(3.4, 0.03, 0);
    return (t, dt) => {
      const s = c.s, x = Math.min(-0.8 + t * 1.45, 3.1);
      s.x = x; s.z = 0; s.y = -0.28 + Math.sin(t * 6) * 0.025; s.ry = Math.PI / 2; s.rx = -0.18;
      s.walk = t * 24; s.amp = 1; s.gait = 1; s.hx = -0.35; s.wag = 10; s.wagAmp = 0.35;
      duck.position.y = Math.sin(t * 3) * 0.03; duck.rotation.z = Math.sin(t * 2) * 0.1;
      if (Math.floor(t * 5) !== c.mem.rp && x < 3.1) { c.mem.rp = Math.floor(t * 5); c.fx.ring(V3(x - 0.2, 0.02, 0), 0xffffff, 0.7, 0.7); c.fx.burst(V3(x + 0.25, 0.05, 0), 'drop', 2, { speed: 0.7, up: 1.4, size: 0.08, life: 0.5, grav: -6 }); }
      if (x >= 3.1 && c.once('arrive')) { c.hit(1.1, V3(3.3, 0.3, 0), c.word0); SND.splash(); c.fx.burst(V3(3.2, 0.1, 0), 'drop', 18, { speed: 1.6, up: 3, size: 0.12, life: 0.9, grav: -7 }); }
      if (x >= 3.1) { s.y = lerp(s.y, -0.1, 0.1); s.ry = lerp(s.ry, 0.5, 0.1); s.amp = 0.3; s.eyes = 1; s.tongue = true; fl.position.y = 0.03 + Math.sin(t * 8) * 0.03; }
      c.cam.pos.set(x + 0.8, 0.75, 2.2); c.cam.look.set(x + 0.4, 0.1, 0);
    };
  },
  spin(c) {
    const v = c.variant, y0 = c.set.stageY || 0;
    let clap = null;
    if (v === 'drama') { clap = PROP.clapper(); clap.position.set(-0.9, 0.9 + y0, 0.6); clap.rotation.y = 0.4; c.scene.add(clap); const cm = PROP.camera(); cm.position.set(1.4, y0, 1.6); cm.rotation.y = -2.5; c.scene.add(cm); c.mem.cm = cm; }
    return (t, dt) => {
      const s = c.s; s.y = y0;
      s.wag = 12; s.wagAmp = 0.55; s.tongue = true;
      if (v === 'dance') { // hop left, right, spin, pose, all on the beat
        const beat = t * 2.6, b = beat % 1, k = Math.floor(beat);
        s.x = Math.sin(k * Math.PI / 2) * 0.35 * seg(t, 0.4, 0.6); s.y = y0 + Math.abs(Math.sin(b * Math.PI)) * 0.18 * seg(t, 0.3, 0.5);
        s.sq = 1 + (b < 0.15 ? -0.12 : 0.04) * seg(t, 0.3, 0.5); s.stand = 0.6 * Math.abs(Math.sin(beat * Math.PI * 0.5)) * seg(t, 1.0, 1.2);
        s.ry = k >= 5 ? (t - 5 / 2.6) * 9 : Math.sin(beat * Math.PI) * 0.4; s.front = s.stand > 0.2 ? -0.6 + Math.sin(t * 12) * 0.5 : null;
        if (b < 0.1 && c.once('n' + k)) { c.fx.burst(V3(s.x, y0 + 1, 0), 'note', 2, { speed: 0.8, up: 1.4, size: 0.2, life: 1, grav: 0.2 }); SND.step(); c.shake(0.02); }
        if (t >= 2.9 && c.once('pose')) { c.hit(1.2, V3(0, y0 + 0.7, 0), c.word0); c.fx.burst(V3(0, y0 + 1.5, 0), 'conf', 30, { speed: 2.2, up: 1, size: 0.08, life: 1.8, grav: -2 }); }
        if (t > 2.9) { s.ry = lerp(s.ry, 0.2, 0.25); s.stand = 0.75; s.front = -1.2; s.eyes = 1; }
      } else { // stand up on the hind legs and spin, sparkles trailing — then a big pose
        const up = eOut(seg(t, 0.5, 0.9));
        s.stand = 0.8 * up; s.front = -0.9 + Math.sin(t * 10) * 0.25 * up;
        const sp = seg(t, 0.9, 2.5);
        s.ry = eInOut(sp) * Math.PI * 4 + 0.2;
        if (sp > 0 && sp < 1) { if (Math.floor(t * 20) !== c.mem.tr) { c.mem.tr = Math.floor(t * 20); const hp = headPos(c.pet); c.fx.burst(hp, 'spark', 1, { speed: 0.2, up: 0.2, size: 0.18, life: 0.6, grav: 0 }); c.fx.burst(hp, 'star', 1, { speed: 0.8, up: 0.6, size: 0.1, life: 0.6, grav: -1 }); } }
        if (sp > 0 && c.once('w')) SND.whoosh();
        if (v === 'drama' && clap) { const top = clap.userData.top; top.rotation.z = t < 2.55 ? 0.5 : lerp(0.5, 0, seg(t, 2.55, 2.62)); }
        if (t >= 2.62 && c.once('pose')) { c.hit(1.4, V3(0, y0 + 0.8, 0), c.word0); c.fx.burst(V3(0, y0 + 1.6, 0), 'conf', 32, { speed: 2.4, up: 1, size: 0.08, life: 1.8, grav: -2 }); if (c.mem.cm) { c.flash(0.4); SND.shutter(); } }
        if (t > 2.62) { s.front = -1.5; s.eyes = 1; s.hz = 0.2; }
      }
      c.cam.pos.set(0.2, y0 + 0.8 + Math.sin(t) * 0.05, 2.7 - seg(t, 2.4, 2.8) * 0.5); c.cam.look.set(0, y0 + 0.55, 0);
    };
  },
  walk(c) {
    const v = c.variant, goalX = 6.2;
    let goal = null, npc = null;
    if (v === 'oreum' || v === 'guide') { goal = PROP.flag(v === 'guide' ? 0x6bc6ff : 0xff5a5a); goal.position.set(goalX + 0.5, 0, -0.4); c.scene.add(goal); const hill = ball(0x5fae4f, 2.4, 0.5, 1.6, { lo: true }); hill.position.set(goalX + 0.8, -0.18, 0); hill.receiveShadow = true; c.scene.add(hill); c.mem.hill = true; }
    if (v === 'errand') { goal = PROP.bag(); goal.position.set(goalX + 0.4, 0, 0.1); c.scene.add(goal); }
    if (v === 'volunteer') { goal = PROP.basket(); goal.position.set(goalX + 0.45, 0, 0.05); c.scene.add(goal); npc = PROP.hand(); npc.position.set(goalX + 1.6, 0.7, 0.05); npc.rotation.y = Math.PI; c.scene.add(npc); }
    if (v === 'catwalk') { const run = mesh(new THREE.BoxGeometry(9, 0.1, 1.0), 0xfff0f5); run.position.set(2.5, (c.set.stageY || 0) + 0.05, 0); run.receiveShadow = true; c.scene.add(run); for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe080 })); b.position.set(-1.5 + i, (c.set.stageY || 0) + 0.12, 0.55); c.scene.add(b); } }
    const y0 = v === 'catwalk' ? (c.set.stageY || 0) + 0.1 : 0;
    return (t, dt) => {
      const s = c.s;
      const walkEnd = 2.55, x = lerp(-1.2, goalX, eInOut(seg(t, 0.05, walkEnd)) * 0.15 + seg(t, 0.05, walkEnd) * 0.85);
      s.x = x; s.z = v === 'catwalk' ? 0 : 0.2; s.y = y0; s.ry = Math.PI / 2;
      const moving = t < walkEnd;
      s.walk = t * (v === 'catwalk' ? 9 : 12); s.amp = moving ? 0.9 : 0; s.gait = v === 'catwalk' ? 0.1 : 0.35; s.wag = 8; s.wagAmp = 0.4; s.tongue = v !== 'catwalk';
      if (v === 'catwalk') { s.hx = -0.25; s.hy = Math.sin(t * 2) * 0.15; s.rz = Math.sin(s.walk) * 0.04; if (t > 0.8 && t < walkEnd && Math.floor(t * 2.2) !== c.mem.fl) { c.mem.fl = Math.floor(t * 2.2); c.flash(0.5); SND.shutter(); c.fx.burst(V3(x + rnd(-1, 1), y0 + 1.2, -1.5), 'spark', 3, { speed: 0.4, up: 0.2, size: 0.3, life: 0.3, grav: 0 }); } }
      if (c.mem.hill) { const hx = x - (goalX + 0.8); s.y = Math.max(0, 0.5 * Math.sqrt(Math.max(0, 1 - (hx / 2.4) ** 2)) - 0.18); s.rx = hx < 0 && hx > -2.4 ? -0.25 : 0; }
      // a sniff at a flower on the way
      if (v !== 'catwalk' && t > 1.1 && t < 1.5) { s.hx = 0.45; s.hy = 0.3; if (c.once('sn')) c.word(v === 'beach' ? '바다 냄새' : '킁킁', 'small'); }
      if (Math.floor(s.walk / Math.PI) !== c.mem.st && moving) { c.mem.st = Math.floor(s.walk / Math.PI); if (v === 'beach' || v === 'oreum') c.fx.burst(V3(x - 0.15, s.y + 0.03, s.z), 'puff', 1, { speed: 0.2, up: 0.3, size: 0.12, life: 0.4, grav: 0 }); }
      if (!moving) {
        // arrive: hop with joy
        const hop = seg(t, walkEnd, walkEnd + 0.45);
        s.ry = lerp(Math.PI / 2, 0.35, eOut(seg(t, walkEnd, walkEnd + 0.25)));
        s.y += Math.sin(hop * Math.PI) * 0.4; s.tuck = Math.sin(hop * Math.PI) * 0.7;
        if (hop >= 1 && c.once('arrive')) {
          c.hit(1.2, V3(x, s.y + 0.6, s.z), c.word0);
          if (v === 'errand') c.fx.burst(V3(x + 0.4, 0.5, 0.1), 'coin', 12, { speed: 1.6, up: 3.2, size: 0.15, life: 1.2, grav: -7 }), SND.coin();
          if (v === 'volunteer') c.fx.burst(V3(x + 0.5, 0.6, 0), 'heart', 10, { speed: 1, up: 1.6, size: 0.17, life: 1.2, grav: 0.2 });
          if (v === 'oreum' || v === 'guide') c.fx.burst(V3(x, 1.2, 0), 'conf', 28, { speed: 2.2, up: 3, size: 0.08, life: 1.6, grav: -4 });
        }
        if (hop >= 1) { s.eyes = 1; s.wag = 16; s.wagAmp = 0.7; s.sit = seg(t, walkEnd + 0.5, walkEnd + 0.8); }
        if (npc) npc.position.x = lerp(goalX + 1.6, goalX + 0.95, eOut(seg(t, walkEnd + 0.2, walkEnd + 0.6)));
      }
      const camX = Math.min(x, goalX) + 0.5;
      c.cam.pos.set(camX + 0.5, 0.9 + s.y * 0.8, 3.0); c.cam.look.set(camX, 0.35 + s.y * 0.8, 0);
    };
  },
  stretch(c) {
    const m = PROP.mat(); m.position.set(0, 0, 0.05); c.scene.add(m);
    return (t, dt) => {
      const s = c.s; s.ry = Math.PI / 2 - 0.4; s.x = -0.15; s.z = 0;
      const breathe = Math.sin(t * 2.2) * 0.5 + 0.5;
      // 1) play bow: chest down, front legs reaching forward, tail up
      const bow = eInOut(seg(t, 0.4, 1.1)) * (1 - eInOut(seg(t, 1.9, 2.3)));
      s.front = lerp(0, -1.4, bow); s.rx = 0.4 * bow; s.y = -0.06 * bow; s.hx = lerp(0, -0.25, bow); s.eyes = bow > 0.6 ? 1 : 0;
      // 2) long back stretch: hind legs out, one after another
      const back = eInOut(seg(t, 2.2, 2.7)) * (1 - seg(t, 3.05, 3.2));
      s.hind = back > 0 ? lerp(0, 1.4, back) : null; s.rx += -0.2 * back;
      s.sq = 1 + breathe * 0.02 - (t > 2.8 && t < 3.1 ? 0.06 : 0);
      if (t > 0.5 && Math.floor(t * 3) !== c.mem.c) { c.mem.c = Math.floor(t * 3); c.fx.burst(V3(rnd(-0.6, 0.6), 0.2, rnd(-0.3, 0.4)), 'spark', 1, { speed: 0.1, up: 0.5, size: 0.14, life: 1.3, grav: 0.2, color: 0xbff0e0 }); }
      if (t >= 1.15 && c.once('bow')) { c.word(c.word0, 'small'); SND.chime(); }
      if (t >= 3.1 && c.once('done')) { c.hit(0.9, V3(0, 0.6, 0), '개운해!', 'soft'); }
      c.cam.pos.set(0.35, 0.7, 2.2); c.cam.look.set(0, 0.32, 0);
    };
  },
  pounce(c) {
    const ms = PROP.mouse(); c.scene.add(ms);
    return (t, dt) => {
      const s = c.s;
      const leap = 2.0;
      // the toy darts around; pet crouches, wiggles its bottom, then leaps
      if (t < leap) { ms.position.set(0.9 + Math.sin(t * 3.4) * 0.35, 0, 0.15 + Math.cos(t * 2.3) * 0.25); ms.rotation.y = t * 3; }
      s.ry = Math.atan2(ms.position.x - (s.x || -0.7), ms.position.z - (s.z || 0.15));
      const crouch = eOut(seg(t, 0.3, 0.7));
      s.x = -0.7; s.z = 0.15; s.sq = 1 - 0.18 * crouch; s.rx = 0.12 * crouch; s.hx = -0.15 * crouch; s.front = -0.4 * crouch; s.earsDown = -0.2;
      if (t > 1.1 && t < leap) { s.rz = Math.sin(t * 30) * 0.06; s.hz = 0; if (c.once('wig')) c.word('살금살금', 'small'); }
      if (t >= leap) {
        const u = seg(t, leap, leap + 0.38);
        if (c.once('go')) { c.mem.to = ms.position.clone(); SND.whoosh(); }
        const to = c.mem.to;
        s.x = lerp(-0.7, to.x - 0.25, eOut(u)); s.z = lerp(0.15, to.z, u); s.y = Math.sin(u * Math.PI) * 0.6; s.tuck = Math.sin(u * Math.PI) * 0.8; s.sq = 1 + Math.sin(u * Math.PI) * 0.12; s.rx = lerp(-0.4, 0.3, u); s.rz = 0; s.front = lerp(-1.2, -0.2, u);
        if (u >= 1 && c.once('hit')) { c.hit(1.5, V3(to.x, 0.15, to.z), c.word0); c.slow(0.4, 0.25); c.fx.burst(V3(to.x, 0.2, to.z), 'puff', 8, { speed: 1.4, up: 0.6, size: 0.3, life: 0.5, grav: 0, flat: true }); }
        if (u >= 1) { s.sq = 1 - 0.1 * (1 - seg(t, leap + 0.38, leap + 0.6)); s.hx = 0.5; s.eyes = 1; ms.position.y = 0; }
      }
      const k = seg(t, leap - 0.2, leap + 0.3);
      c.cam.pos.set(lerp(-0.4, 0.3, k), lerp(0.6, 0.85, k), lerp(2.3, 2.8, k)); c.cam.look.set(lerp(-0.2, 0.3, k), 0.3, 0.15);
    };
  },
  sleep(c) {
    const v = c.variant, bed = PROP.bed(); c.scene.add(bed);
    let bl = null, bottle = null;
    if (v === 'milk') { bottle = PROP.bottle(); c.scene.add(bottle); }
    return (t, dt) => {
      const s = c.s; s.x = 0; s.z = 0; s.y = 0.18; s.ry = 0.7;
      const down = eInOut(seg(t, 0.2, 0.9));
      s.lie = down; s.sit = 0; s.hx = lerp(0, 0.35, down); s.hz = lerp(0, 0.45, down); s.rz = 0.3 * down; s.y = 0.18 - 0.04 * down; s.wag = 1.5; s.wagAmp = 0.1;
      s.sq = 1 + Math.sin(t * 2.4) * 0.025 * down;
      if (v === 'milk') {
        const mp = mouthPos(c.pet);
        const hold = eOut(seg(t, 0.6, 1.1)) * (1 - eInOut(seg(t, 2.6, 3.0)));
        bottle.position.set(mp.x + 0.18 - hold * 0.06, mp.y + 0.12, mp.z + 0.1); bottle.rotation.set(0, 0, 1.0 + hold * 0.3);
        bottle.visible = hold > 0.02;
        s.eyes = t > 1.1 ? 1 : 0; s.hx += Math.sin(t * 14) * 0.03 * hold;
        if (hold > 0.9 && Math.floor(t * 4) !== c.mem.d) { c.mem.d = Math.floor(t * 4); c.fx.burst(V3(mp.x + 0.1, mp.y + 0.2, mp.z), 'drop', 1, { speed: 0.2, up: 0.7, size: 0.07, life: 0.6, grav: -1, color: 0xffffff }); SND.pop(); }
        if (t >= 2.4 && c.once('done')) c.hit(0.6, V3(mp.x, mp.y + 0.3, mp.z), c.word0, 'soft');
        if (t > 2.8) s.eyes = 2;
      } else {
        s.eyes = t > 0.8 ? 2 : 0;
        if (t > 1.0 && Math.floor(t * 1.6) !== c.mem.z) { c.mem.z = Math.floor(t * 1.6); const hp = headPos(c.pet); c.fx.burst(V3(hp.x + 0.15, hp.y + 0.25, hp.z), 'z', 1, { speed: 0.15, up: 0.45, size: 0.16 + (c.mem.z % 3) * 0.04, life: 1.6, grav: 0.05 }); }
        if (t > 1.4 && !bl) { bl = PROP.blanket(); bl.children[0].scale.set(0.42, 0.16, 0.36); bl.position.set(-0.12, 0.18, -0.12); bl.rotation.y = 0.7; c.scene.add(bl); bl.userData.t = 0; c.word('쉿, 자요', 'small'); SND.chime(); }
        if (bl) { bl.userData.t += dt; const u = eBack(Math.min(1, bl.userData.t / 0.4)); bl.scale.set(u, u, u); }
      }
      const k = eInOut(seg(t, 0.3, 2.4));
      c.cam.pos.set(lerp(1.4, 1.0, k), lerp(1.35, 1.0, k), lerp(2.7, 2.05, k)); c.cam.look.set(0, 0.3, 0);
    };
  },
  belly(c) {
    const v = c.variant;
    if (v === 'cuddle') {
      // the viewer's own arms come in from the bottom corners and wrap around the pet
      const mkArm = () => { const g = new THREE.Group(); const sl = mesh(new THREE.CylinderGeometry(0.1, 0.13, 1, 18), C.sleeve); sl.rotation.x = Math.PI / 2; sl.position.z = 0.5; g.add(sl); const cuff = mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 18), 0xffffff); cuff.rotation.x = Math.PI / 2; cuff.position.z = 0.02; g.add(cuff); const h = ball(C.skin, 0.1, 0.075, 0.12); h.position.z = -0.08; g.add(h); c.scene.add(g); return g; };
      const L = mkArm(), Rr = mkArm();
      const place = (arm, sh, hand) => { const d = hand.clone().sub(sh), len = d.length(); arm.position.copy(hand); arm.lookAt(sh); arm.children[0].scale.y = len; arm.children[0].position.z = len / 2; };
      return (t, dt) => {
        const s = c.s; s.x = 0; s.z = 0; s.ry = 0;
        s.sit = eOut(seg(t, 0.1, 0.4)); s.wag = 10; s.wagAmp = 0.5;
        const inA = eOut(seg(t, 0.45, 1.05));
        const hug = seg(t, 1.05, 3.0);
        const sq = hug > 0 ? Math.max(0, Math.sin((t - 1.05) * 5.2)) : 0;
        const out = eInOut(seg(t, 3.0, 3.3));
        const reach = inA * (1 - out);
        for (const [arm, sx] of [[L, -1], [Rr, 1]]) {
          const sh = V3(sx * 0.95, -0.15, 1.55);
          const hand = V3(lerp(sx * 1.2, sx * (0.27 - sq * 0.04), reach), lerp(-0.1, 0.4, reach), lerp(1.2, 0.16, reach));
          place(arm, sh, hand);
        }
        s.y = 0.1 * eOut(seg(t, 1.05, 1.35)) * (1 - out); s.sq = 1 - 0.09 * sq; s.rx = -0.06 * sq;
        if (hug > 0 && out < 1) { s.eyes = 1; s.hz = Math.sin(t * 3.2) * 0.25; s.hy = Math.sin(t * 3.2) * 0.2; s.tongue = !c.pet.P.cat && sq > 0.5; }
        const n = Math.floor((t - 1.05) * 5.2 / Math.PI);
        if (hug > 0 && t < 3 && sq > 0.95 && c.mem.sq !== n) { c.mem.sq = n; const hp = headPos(c.pet); c.fx.burst(V3(hp.x, hp.y + 0.25, hp.z + 0.1), 'heart', 5, { speed: 1, up: 1.5, size: 0.17, life: 1, grav: 0.4 }); SND.pop(); c.shake(0.03); if (n === 0) c.hit(1, V3(0, 0.75, 0.3), c.word0, 'soft'); else if (n === 1) c.word('포근해', 'small'); }
        c.cam.pos.set(0.12, 0.92, lerp(2.5, 1.95, eInOut(seg(t, 0.5, 1.5)))); c.cam.look.set(0, 0.48, 0);
      };
    }
    const hand = PROP.hand(); c.scene.add(hand); hand.position.set(2, 1.3, 0);
    return (t, dt) => {
      const s = c.s; s.x = 0; s.z = 0; s.ry = Math.PI / 2 - 0.35;
      // flop onto the back — 벌러덩! — legs up and kicking while a hand rubs the tummy
      const roll = seg(t, 0.5, 0.85);
      s.lie = eOut(seg(t, 0.2, 0.6)); s.rz = lerp(0, 2.75, eBack(roll)); s.y = 0.03 + (1 - Math.cos(Math.min(Math.PI, s.rz))) / 2 * 0.36 + Math.sin(roll * Math.PI) * 0.12;
      if (roll >= 1 && c.once('flop')) { c.hit(1.1, V3(0, 0.3, 0), c.word0); c.fx.burst(V3(0, 0.05, 0), 'puff', 8, { speed: 1.3, up: 0.4, size: 0.3, life: 0.5, grav: 0, flat: true }); }
      if (roll >= 1) { s.legKick = 0.5 + 0.5 * seg(t, 1.2, 1.4); s.eyes = 1; s.tongue = true; s.wag = 14; s.wagAmp = 0.6; s.hz = Math.sin(t * 4) * 0.2; }
      const hin = eOut(seg(t, 1.0, 1.4));
      const rub = t > 1.4 ? (t - 1.4) * 9 : 0;
      hand.position.set(lerp(2, 0.05 + Math.cos(rub) * 0.13, hin), lerp(1.3, 0.66, hin), Math.sin(rub) * 0.08 * hin + 0.05); hand.rotation.set(0, Math.PI - 0.3, 0.2);
      if (t > 1.4 && t < 3.0 && Math.floor(rub / Math.PI) !== c.mem.r) { c.mem.r = Math.floor(rub / Math.PI); c.fx.burst(V3(0, 0.75, 0.1), 'heart', 2, { speed: 0.8, up: 1.4, size: 0.16, life: 0.9, grav: 0.3 }); if (c.mem.r % 2) SND.pop(); }
      if (t >= 2.2 && c.once('good')) c.word(c.pet.P.cat ? '골골골' : '시원해~', 'small');
      if (t > 3.0) hand.position.x = lerp(0.05, 2, eInOut(seg(t, 3.0, 3.3)));
      c.cam.pos.set(0.15, 0.95, 1.95); c.cam.look.set(0, 0.35, 0);
    };
  },
  camp(c) {
    const fire = PROP.campfire(); fire.position.set(0.8, 0, 0.5); c.scene.add(fire);
    const fl = fire.userData.flames, L = fire.userData.light;
    return (t, dt) => {
      const s = c.s; s.x = -0.35; s.z = 0.2; s.ry = 1.15;
      const walkIn = seg(t, 0, 0.8); s.x = lerp(-1.6, -0.35, eOut(walkIn)); s.amp = (1 - walkIn) * 0.8; s.walk = t * 10; s.sit = eOut(seg(t, 0.7, 1.0));
      fl.forEach((f, i) => { f.scale.set(1 + Math.sin(t * 17 + i) * 0.12, 1 + Math.sin(t * 23 + i * 2) * 0.22, 1); });
      L.intensity = 3 + Math.sin(t * 19) * 0.6 + Math.sin(t * 31) * 0.4;
      if (Math.random() < dt * 14) c.fx.burst(V3(0.8 + rnd(-0.08, 0.08), 0.4, 0.5), 'ember', 1, { speed: 0.15, up: 0.9, size: rnd(0.05, 0.1), life: 1.3, grav: 0.2 });
      s.hx = t > 1.6 && t < 2.8 ? -0.55 : -0.05; s.hy = t > 1.6 && t < 2.8 ? -0.2 : 0.1; s.wag = 4; s.wagAmp = 0.3;
      if (t >= 1.9 && c.once('star')) { c.mem.ss = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.spark(), transparent: true, depthWrite: false, fog: false })); c.scene.add(c.mem.ss); c.mem.ss.userData.t = 0; SND.chime(); }
      if (c.mem.ss) { const u = (c.mem.ss.userData.t += dt) / 0.8; c.mem.ss.position.set(lerp(-3, 2, u), lerp(4.5, 3.2, u), -5); c.mem.ss.scale.setScalar(0.6 * (1 - Math.abs(u - 0.5))); if (u > 1) { c.scene.remove(c.mem.ss); c.mem.ss = null; } if (u > 0.5 && c.once('wish')) c.word(c.word0 === '반짝!' ? '별똥별!' : c.word0, 'small'); }
      if (t >= 2.9 && c.once('warm')) c.hit(0.7, V3(0.2, 0.6, 0.4), '따뜻해', 'soft');
      if (t > 2.9) s.eyes = 1;
      c.cam.pos.set(0.3 + Math.sin(t * 0.3) * 0.2, 0.75, 2.5); c.cam.look.set(0.15, 0.45, 0.2);
    };
  }
};

// ---------------- the player ----------------
// host: an empty element; act: the activity; desc: { sp, breed, coat, eye, g, weight, outfit }; opts: { great, fail, sound }
export function playAct3D(host, act, desc, opts = {}) {
  const r = renderer();
  const [place, move, variant, word0, line] = scnFor(act);
  SND.on = opts.sound !== false;
  host.classList.add('as-host');
  host.innerHTML = '<div class="as-flash"></div><div class="as-words"></div><div class="as-lines"></div><div class="as-skip">눌러서 넘기기</div>';
  host.prepend(r.domElement); r.domElement.className = 'as-cv';
  const flashEl = host.querySelector('.as-flash'), wordsEl = host.querySelector('.as-words'), linesEl = host.querySelector('.as-lines');
  const Wc = host.clientWidth || 320, Hc = host.clientHeight || 240;
  r.setSize(Wc, Hc, false);
  const scene = new THREE.Scene(); scene.environment = ENV;
  const pl = PLACE[place] || PLACE.room;
  const hemi = new THREE.HemisphereLight(0xfff4ea, 0xb9a8e8, 0.55 * pl.light);
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.3 * pl.light); sun.position.set(2.5, 6, 4); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 18 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(0xffe2f0, 0.9 * pl.light); rim.position.set(-3, 2.5, -3);
  scene.add(hemi, sun, sun.target, rim);
  const long = move === 'walk' || move === 'hurdle' || (move === 'run' && variant === 'beach') || move === 'swim';
  const set = buildSet(scene, place, { long });
  const cam = new THREE.PerspectiveCamera(36, Wc / Hc, 0.05, 90);
  const fx = new FX(scene);
  const pet = makePet(desc); scene.add(pet.rig);
  const s = newState();
  const mem = {}, onceSet = new Set();
  let shakeA = 0, stopT = 0, slowT = 0, slowK = 1, flashA = 0;
  const camGoal = { pos: V3(0.5, 0.8, 3), look: V3(0, 0.45, 0) }, camLook = V3(0, 0.45, 0);
  const great = !!opts.great, fail = !!opts.fail;
  const friends = [];
  const ctx = {
    s, cam: camGoal, pet, scene, set, fx, mem, variant, word0, fail,
    once(k) { if (onceSet.has(k)) return false; onceSet.add(k); return true; },
    shake(a) { shakeA = Math.max(shakeA, a); },
    flash(a = 1) { flashA = Math.max(flashA, a); },
    slow(len, k) { slowT = len; slowK = k; },
    word(text, kind = 'small', i = 0) { if (!text) return; const el = document.createElement('div'); el.className = 'as-word ' + kind; el.textContent = text; el.style.setProperty('--dx', ((i % 3) - 1) * 18 + 'px'); wordsEl.appendChild(el); setTimeout(() => el.remove(), 1500); },
    hit(power = 1, pos, text, kind) {
      if (fail && power >= 1 && !mem.failShown) { mem.failShown = true; ctx.word('어라?', 'small'); SND.sad(); fx.burst(pos || V3(0, 0.8, 0), 'sweat', 3, { speed: 0.6, up: 1, size: 0.15, life: 0.8, grav: -2 }); shakeA = Math.max(shakeA, 0.03); return; }
      const soft = kind === 'soft';
      stopT = soft ? 0 : 0.06 + 0.05 * power; shakeA = Math.max(shakeA, soft ? 0.03 : 0.06 + 0.07 * power); flashA = Math.max(flashA, soft ? 0.15 : 0.2 + 0.1 * power);
      const p = pos || V3(0, 0.6, 0);
      fx.ring(p.clone(), soft ? 0xffc8e0 : 0xfff2a0, 0.9 + 0.5 * power, 0.45, false);
      fx.burst(p, soft ? 'heart' : 'star', soft ? 8 : Math.round(8 + 6 * power), { speed: 1.6 + power, up: 1.6 + power * 0.6, size: soft ? 0.17 : 0.15, life: 0.9, grav: -3 });
      fx.burst(p, 'spark', 5, { speed: 2.5, up: 1.2, size: 0.22, life: 0.35, grav: 0 });
      if (great) fx.burst(p, 'coin', 5, { speed: 1.8, up: 2.6, size: 0.14, life: 1, grav: -6 });
      if (text) ctx.word(text, soft ? 'mid' : 'big');
      if (soft) SND.pop(); else (power >= 1.2 ? SND.big() : SND.hit());
      try { navigator.vibrate?.(soft ? 15 : power >= 1.2 ? [25, 30, 40] : 30); } catch (e) {}
    },
    friend() {
      const other = desc.sp === 'cat' ? 'dog' : 'cat', list = BREEDS[other] || BREEDS.dog;
      const b = list[Math.floor(Math.random() * list.length)];
      const f = makePet({ sp: other, breed: b.id, g: Math.max(0.35, desc.g || 0.5) }); scene.add(f.rig);
      f.s = newState(); friends.push(f); return f;
    }
  };
  const update = MOVES[move] ? MOVES[move](ctx) : MOVES.trick(ctx);
  // great mood: golden glow behind the pet from the start
  let aura = null;
  if (great) { aura = fx.rays(V3(0, 0.55, -0.4), 2.1, DUR + 1); }

  let t = 0, last = performance.now(), raf = 0, finished = false, resolveDone;
  const done = new Promise(res => { resolveDone = res; });
  let finishFired = false;
  function finishFx() {
    if (finishFired) return; finishFired = true;
    if (fail) { ctx.word('다음엔 더 잘할 거예요', 'mid'); s.earsDown = 1; return; }
    const hp = headPos(pet);
    if (line) { const el = document.createElement('div'); el.className = 'as-line'; el.textContent = line; linesEl.appendChild(el); }
    if (great) {
      setTimeout(() => { const el = document.createElement('div'); el.className = 'as-word great'; el.innerHTML = '기분 최고 <b>×2</b>'; wordsEl.appendChild(el); SND.great(); flashA = 0.5; shakeA = 0.12; fx.burst(V3(hp.x, hp.y + 1.2, hp.z), 'coin', 22, { speed: 2.4, up: 3.5, size: 0.16, life: 1.5, grav: -6, jitter: 0.3 }); fx.burst(V3(hp.x, hp.y + 1.4, hp.z), 'conf', 36, { speed: 2.6, up: 3, size: 0.08, life: 1.8, grav: -3 }); fx.rays(V3(hp.x, hp.y, hp.z - 0.2), 3.4, 1.2); try { navigator.vibrate?.([20, 40, 20, 40, 60]); } catch (e) {} }, 180);
    } else {
      fx.burst(V3(hp.x, hp.y + 0.3, hp.z), 'star', 6, { speed: 1, up: 1.6, size: 0.14, life: 1, grav: -2 });
    }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    let dt = opts.fixedDt || Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    if (stopT > 0) { stopT -= dt; dt = 0; }
    if (slowT > 0) { slowT -= dt; dt *= slowK; }
    if (!finished) t += dt;
    const tc = Math.min(t, DUR);
    Object.assign(s, { y: 0, rx: 0, rz: 0, tuck: 0, sq: 1, paw: null, front: null, hind: null, stand: 0, legKick: 0, eyes: 0, tongue: false, earsDown: 0, tailDown: 0, hx: 0, hy: 0, hz: 0 });
    if (tc < ACT_END || move === 'sleep') update(Math.min(tc, ACT_END + (move === 'sleep' ? 1 : 0)), dt);
    else {
      // happy finish (or a sad one if it went wrong)
      update(ACT_END, 0);
      const u = tc - ACT_END;
      if (fail) { s.eyes = 0; s.earsDown = 1; s.tailDown = 1; s.wagAmp = 0.05; s.hx = 0.35; s.tongue = false; s.sq = 1 - Math.min(0.04, u * 0.1); }
      else if (move !== 'belly' || variant === 'cuddle') { const hop = Math.abs(Math.sin(u * 7.5)) * Math.max(0, 1 - u * 0.8); s.y += hop * 0.2; s.sq = 1 + (hop < 0.03 ? -0.06 : 0.03); s.eyes = 1; s.tongue = !pet.P.cat; s.wag = 18; s.wagAmp = 0.75; }
      finishFx();
    }
    friends.forEach(f => drivePet(f, f.s, tc, dt));
    drivePet(pet, s, tc, dt);
    if (opts.debug) window.DBG = { t: +tc.toFixed(2), x: s.x, y: s.y, z: s.z, sq: s.sq, ry: s.ry, pos: pet.rig.position.toArray().map(v => +v.toFixed(2)), sc: pet.rig.scale.toArray().map(v => +v.toFixed(3)), cam: cam.position.toArray().map(v => +v.toFixed(2)), vis: pet.rig.visible };
    // stage things that move by themselves
    set.anim.forEach(fn => fn(tc));
    if (set.sea) { const p = set.sea.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.6 + tc * 1.6) * 0.05 + Math.cos(p.getY(i) * 0.8 + tc * 1.2) * 0.04); p.needsUpdate = true; set.foam.position.z = -2.6 + Math.sin(tc * 1.4) * 0.15; }
    if (set.pool) { const p = set.pool.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.2 + tc * 3) * 0.02 + Math.cos(p.getY(i) * 2.6 + tc * 2.4) * 0.015); p.needsUpdate = true; }
    if (aura) aura.position.set(pet.rig.position.x, pet.rig.position.y + 0.5, pet.rig.position.z - 0.4);
    fx.update(dt, cam);
    // camera: glides toward its goal, shakes on hits
    const k = Math.min(1, dt * 7 + (t < 0.05 ? 1 : 0));
    cam.position.lerp(camGoal.pos, k); camLook.lerp(camGoal.look, k);
    shakeA *= Math.pow(0.003, dt);
    const sx = (Math.random() - 0.5) * shakeA, sy = (Math.random() - 0.5) * shakeA;
    cam.position.x += sx; cam.position.y += sy;
    cam.lookAt(camLook.x + sx * 0.5, camLook.y + sy * 0.5, camLook.z);
    cam.fov = 36 - Math.min(4, shakeA * 25); cam.updateProjectionMatrix();
    flashA *= Math.pow(0.00005, dt); flashEl.style.opacity = flashA.toFixed(3);
    if (ctx.speedLines && tc < ACT_END && dt > 0) for (let i = 0; i < 2; i++) if (Math.random() < 0.8) fx.streak(V3(pet.rig.position.x + rnd(0.5, 2.5), rnd(0.15, 1.3), rnd(-0.8, 1.6)), -rnd(9, 14));
    sun.target.position.copy(pet.rig.position); sun.position.set(pet.rig.position.x + 2.5, 6, pet.rig.position.z + 4);
    FUR_LIGHT.value.setRGB(1, 1, 1); r.render(scene, cam);
    if (t >= DUR && !finished) { finished = true; host.classList.add('end'); resolveDone(); }
    if (finished && t >= DUR + 2.5) stop();
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    scene.traverse(o => { if (o.geometry && o.geometry !== SPH && o.geometry !== SPH_LO) o.geometry.dispose(); if (o.material && o.material.map && !Object.values(TEX).includes(o.material.map) && o.material.map !== ENV) o.material.map.dispose(); });
  }
  raf = requestAnimationFrame(frame);
  host.addEventListener('click', () => { if (!finished) { t = Math.max(t, DUR - 0.05); finishFx(); } });
  const api = {
    done,
    skip() { if (!finished) t = DUR; },
    time: () => t,
    stop
  };
  window.__act = api;
  return api;
}
