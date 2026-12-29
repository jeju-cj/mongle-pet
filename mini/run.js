// 몽글런: 우리 아이(몽글펫 3D 모델)가 끝없이 달리는 가로 달리기 게임.
// 점프 · 이단 점프 · 슬라이드, 금화와 간식 줍기, 장애물과 구멍, 기운 게이지, 자석 · 대시 · 거대화.
// 몽글펫과는 다른 미니게임과 같은 postMessage 약속으로 이야기해요 (ready → init → ask/start → done → paid).
import * as THREE from 'three';
import { buildPet, applyPose, strideLen } from '../js/model.js';
import { growthOf } from '../js/data.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const q = new URLSearchParams(location.search);
const BOT = q.has('bot');
const parentWin = window.parent !== window ? window.parent : null;
function send(m) { if (parentWin) parentWin.postMessage(Object.assign({ mongleMini: 1 }, m), location.origin); }

// ---------- tuning (보통 난이도) ----------
const TUNE = {
  speed0: 5.8, speed1: 8.9, rampDist: 1300, // slower so there is time to see what comes (Dec 30) // m/s, grows with distance
  grav: -27, jump1: 7.9, jump2: 7.9,
  hpMax: 100, drain0: 1.6, drain1: 2.2, hit: 18, pit: 26, treat: 18, bigTreat: 35,
  inv: 1.3, winDist: 1000
};

// ---------- stage size (turned sideways on a tall phone, like the other mini-games) ----------
const stage = $('stage');
let VW = 960, VH = 540, rot = false;
function layout() {
  const w = innerWidth, h = innerHeight;
  rot = h > w * 1.05;
  stage.classList.toggle('rot', rot);
  VW = rot ? h : w; VH = rot ? w : h;
  if (R) { R.setSize(VW, VH, false); cam.aspect = VW / VH; cam.updateProjectionMatrix(); }
}

// ---------- renderer & scene ----------
const R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
R.setPixelRatio(Math.min(2, devicePixelRatio || 1));
R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
$('gl').appendChild(R.domElement);
const scene = new THREE.Scene();
const SKY_TOP = '#5fb8ff', SKY_BOT = '#e8f7ff';
scene.background = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, SKY_TOP); g.addColorStop(0.7, SKY_BOT); g.addColorStop(1, SKY_BOT); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
scene.fog = new THREE.Fog(0xe8f7ff, 34, 85);
const cam = new THREE.PerspectiveCamera(40, VW / VH, 0.1, 120);
scene.add(new THREE.HemisphereLight(0xfff4ea, 0xa8c8a0, 1.0));
const sun = new THREE.DirectionalLight(0xfff2dc, 2.4); sun.position.set(3, 8, 5); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -10, right: 14, top: 7, bottom: -7, near: 1, far: 30 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const rimL = new THREE.DirectionalLight(0xffe2f0, 0.7); rimL.position.set(-4, 3, -4); scene.add(rimL);

// ---------- materials & shapes (shared, so the endless track stays light) ----------
const M = {};
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.7, metalness: o.m ?? 0, emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1 });
M.grass = std(0x7fd36a); M.grass2 = std(0x6cc25a); M.dirt = std(0xc78a52); M.dirt2 = std(0xa86e3e);
M.rock = std(0x7a7680, { r: 0.9 }); M.rockD = std(0x4d4a52, { r: 0.95 }); M.wood = std(0xd49a5a); M.woodD = std(0x9a6a3c);
M.gold = std(0xffd23c, { r: 0.3, m: 0.15, e: 0xb87a00, ei: 0.45 }); M.goldD = std(0xe0a000, { r: 0.35, m: 0.15, e: 0x7a4a00, ei: 0.4 });
M.white = std(0xffffff); M.red = std(0xff5a5a); M.leaf = std(0x58b84f); M.leaf2 = std(0x8fd860); M.orange = std(0xff9a2a); M.tan = std(0xe9b97a);
M.pole = std(0xf2f2f2); M.cloud = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.25 });
M.flags = [0xff6b8a, 0xffd34d, 0x6bc6ff, 0x8ef06b, 0xb48cff].map(c => { const m = std(c); m.side = THREE.DoubleSide; return m; });
const G = {
  box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 20, 14), sphLo: new THREE.SphereGeometry(1, 12, 8),
  coin: new THREE.CylinderGeometry(0.2, 0.2, 0.06, 22), coinRim: new THREE.TorusGeometry(0.2, 0.025, 6, 22), star: null,
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14), cone: new THREE.ConeGeometry(1, 1, 14), dodec: new THREE.DodecahedronGeometry(1, 0), flag: new THREE.ConeGeometry(0.16, 0.42, 3)
};
G.star = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.045 : 0.1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }); g.translate(0, 0, 0.03); return g; })();
function mk(geo, mat, sx = 1, sy, sz, shadow = true) { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy ?? sx, sz ?? sx); m.castShadow = shadow; m.receiveShadow = true; return m; }

// ---------- particles, sprites & screen effects ----------
const TEXC = {};
function ctex(name, draw, size = 64) { if (TEXC[name]) return TEXC[name]; const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.translate(size / 2, size / 2); draw(x, size / 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (TEXC[name] = t); }
const starP = (x, r, k = 0.45, n = 5) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * k : r; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); };
const TX = {
  spark: () => ctex('spark', (x, h) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, h); g.addColorStop(0, '#fff'); g.addColorStop(0.3, 'rgba(255,245,190,.9)'); g.addColorStop(1, 'rgba(255,230,150,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, h, 0, 7); x.fill(); x.fillStyle = '#fff'; starP(x, h * 0.95, 0.12, 4); x.fill(); }),
  star: () => ctex('star', (x, h) => { starP(x, h * 0.8); x.fillStyle = '#ffd84a'; x.fill(); x.lineWidth = h * 0.1; x.strokeStyle = '#fff6c8'; x.stroke(); }),
  puff: () => ctex('puff', (x, h) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.6, 'rgba(255,250,240,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, h, 0, 7); x.fill(); }),
  heart: () => ctex('heart', (x, h) => { const r = h * 0.75; x.beginPath(); x.moveTo(0, r * 0.75); x.bezierCurveTo(-r * 1.2, -r * 0.05, -r * 0.6, -r * 0.95, 0, -r * 0.42); x.bezierCurveTo(r * 0.6, -r * 0.95, r * 1.2, -r * 0.05, 0, r * 0.75); x.fillStyle = '#ff6f9c'; x.fill(); x.lineWidth = h * 0.08; x.strokeStyle = '#fff'; x.stroke(); }),
  shard: () => ctex('shard', (x, h) => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-h * 0.5, -h * 0.3); x.lineTo(h * 0.6, -h * 0.1); x.lineTo(-h * 0.1, h * 0.6); x.closePath(); x.fill(); }),
  conf: () => ctex('conf', (x, h) => { x.fillStyle = '#fff'; x.fillRect(-h * 0.35, -h * 0.6, h * 0.7, h * 1.2); }, 32)
};
const CONF = [0xff6b8a, 0xffc93c, 0x6bc6ff, 0x8ef06b, 0xb48cff, 0xff9a4a];
const parts = [];
function burst(pos, kind, n, o = {}) {
  for (let i = 0; i < n; i++) {
    const conf = kind === 'conf' || kind === 'shard';
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX[kind](), color: o.color ?? (conf ? CONF[i % CONF.length] : 0xffffff), transparent: true, depthWrite: false, fog: false }));
    s.position.copy(pos); scene.add(s);
    const a = rnd(0, Math.PI * 2), sp = (o.speed ?? 2) * rnd(0.5, 1.15);
    parts.push({ s, v: V3(Math.cos(a) * sp + (o.vx || 0), (o.up ?? 2) * rnd(0.5, 1.2), Math.sin(a) * sp * 0.6), t: 0, life: (o.life ?? 0.8) * rnd(0.7, 1.2), size: (o.size ?? 0.25) * rnd(0.7, 1.3), grav: o.grav ?? -6, rot: rnd(-8, 8) });
  }
}
function ring(pos, color = 0xffffff, r = 1.4, life = 0.35) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  m.position.copy(pos); m.lookAt(cam.position); scene.add(m); parts.push({ ring: m, t: 0, life, r });
}
function streak() {
  const m = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, fog: false }));
  m.position.set(P.x + rnd(2, 9), rnd(0.2, 3.2), rnd(-2.5, 2.5)); m.scale.set(rnd(1, 2.6), 0.025, 0.025); scene.add(m);
  parts.push({ streak: m, t: 0, life: 0.3, vx: -rnd(18, 30) });
}
function tickParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt; const u = p.t / p.life;
    if (p.ring) { p.ring.scale.setScalar(Math.max(0.01, p.r * (1 - Math.pow(1 - Math.min(1, u), 3)))); p.ring.material.opacity = 0.9 * (1 - u); }
    else if (p.streak) { p.streak.position.x += p.vx * dt; p.streak.material.opacity = 0.75 * (1 - u); }
    else { p.v.y += p.grav * dt; p.s.position.addScaledVector(p.v, dt); const pop = p.t < 0.07 ? p.t / 0.07 * 1.35 : 1; p.s.scale.setScalar(p.size * pop); p.s.material.rotation += p.rot * dt; p.s.material.opacity = u > 0.6 ? Math.max(0, 1 - (u - 0.6) / 0.4) : 1; }
    if (u >= 1) { const o = p.ring || p.streak || p.s; scene.remove(o); o.material.dispose(); if (p.ring) o.geometry.dispose(); parts.splice(i, 1); }
  }
}
// words that pop up where something happened
const popsEl = $('pops');
function toScreen(v) { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * VW, (-p.y * 0.5 + 0.5) * VH]; }
function pop(text, pos, cls = 'mid') { const [x, y] = toScreen(pos); const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px'; popsEl.appendChild(el); setTimeout(() => el.remove(), cls === 'c' ? 650 : 950); }
let shakeA = 0, hitStop = 0, slowT = 0, flashA = 0;
const vigEl = $('vig'), flashEl = $('flash');
function buzz(p) { try { navigator.vibrate?.(p); } catch (e) {} }

// ---------- sounds (SFX from util.js, plus a few of our own) ----------
let coinPitch = 0, coinPitchT = 0;
const snd = {
  coin() { coinPitch = coinPitchT > 0 ? Math.min(coinPitch + 1, 14) : 0; coinPitchT = 0.35; const f = 1320 * Math.pow(2, coinPitch / 24); SFX.tone(f, 0.06, 'square', 0.045); SFX.tone(f * 1.5, 0.09, 'square', 0.035); },
  big() { SFX.tone(988, 0.08, 'square', 0.07); SFX.tone(1319, 0.08, 'square', 0.07); setTimeout(() => SFX.tone(1976, 0.2, 'square', 0.06), 70); },
  jump() { SFX.tone(330, 0.12, 'triangle', 0.12, 2.1); },
  jump2() { SFX.tone(520, 0.14, 'triangle', 0.12, 2.0); SFX.tone(1040, 0.1, 'sine', 0.05, 1.5); },
  land() { SFX.thump(130, 0.06, 0.18); },
  slide() { SFX.noise(0.18, 0.08); },
  hit() { SFX.play('hit'); SFX.thump(90, 0.18, 0.4); SFX.noise(0.08, 0.25); },
  smash() { SFX.noise(0.2, 0.3); SFX.thump(70, 0.25, 0.45); SFX.tone(220, 0.15, 'sawtooth', 0.08, 0.5); },
  treat() { SFX.tone(660, 0.08, 'sine', 0.12, 1.5); setTimeout(() => SFX.tone(990, 0.14, 'sine', 0.1, 1.3), 60); },
  power() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => SFX.tone(f, 0.12, 'square', 0.06), i * 50)); },
  fall() { SFX.tone(700, 0.5, 'triangle', 0.1, 0.25); },
  over() { SFX.play('lose'); },
  go() { SFX.tone(784, 0.1, 'square', 0.08); setTimeout(() => SFX.tone(1175, 0.25, 'square', 0.08), 90); },
  tick() { SFX.tone(660, 0.08, 'square', 0.06); }
};

// ---------- our pet ----------
let petDesc = null;
function savedPet() { // playing the page by itself: take the pet from the save on this phone
  try {
    const s = JSON.parse(localStorage.getItem('monglepet-save-v1') || 'null');
    if (s && s.pet) return { sp: s.pet.sp, breed: s.pet.breed, coat: s.pet.coat, eye: s.pet.eye, g: growthOf(s.pet.week || 0), weight: s.pet.hidden?.weight ?? 0.5, outfit: s.wardrobe?.wearing || {}, name: s.pet.name };
  } catch (e) {}
  return { sp: 'dog', breed: 'shiba', coat: 0, eye: 0, g: 0.45, weight: 0.5, outfit: {}, name: '우리 아이' };
}
const pet = { P: null, rig: new THREE.Group(), body: new THREE.Group(), norm: 1, stride: 1 };
pet.rig.add(pet.body); scene.add(pet.rig);
function buildOurPet(d) {
  if (pet.P) pet.body.remove(pet.P.root);
  const g = Math.max(0.35, d.g ?? 0.5); // a newborn can't run: show at least a toddler
  const P = buildPet(d.sp, d.breed, null, { coat: d.coat, eye: d.eye, g, weight: d.weight, outfit: d.outfit || {}, shells: 8 });
  P.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  applyPose(P, 0, 0, 0, 0); P.root.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(P.root).getSize(V3());
  pet.norm = 1.0 / Math.max(size.y, size.z * 0.8);
  pet.body.add(P.root); pet.P = P;
  pet.stride = strideLen(P, 1) * pet.norm;
  pet.body.rotation.order = 'YXZ'; pet.body.rotation.y = Math.PI / 2;
  pet.cat = d.sp === 'cat';
}

// ---------- the endless track ----------
const world = { grounds: [], obs: [], items: [], deco: [], genX: 0, decoX: -20 };
function addGround(x0, x1) {
  const len = x1 - x0, g = new THREE.Group();
  const top = mk(G.box, Math.random() < 0.5 ? M.grass : M.grass2, len, 0.22, 2.6); top.position.set(0, -0.11, 0); g.add(top);
  const dirt = mk(G.box, M.dirt, len - 0.04, 3, 2.5, false); dirt.position.set(0, -1.72, 0); g.add(dirt);
  for (let x = 0.6; x < len - 0.4; x += rnd(0.9, 1.6)) { const st = mk(G.sphLo, M.dirt2, rnd(0.12, 0.22), rnd(0.08, 0.14), 0.05, false); st.position.set(x - len / 2, rnd(-0.6, -2.4), 1.26); g.add(st); }
  for (let x = 0.3; x < len; x += rnd(0.5, 1.2)) { const tuft = mk(G.cone, M.leaf2, 0.06, rnd(0.14, 0.24), 0.06, false); tuft.position.set(x - len / 2, 0.07, rnd(0.9, 1.25)); g.add(tuft); }
  g.position.set((x0 + x1) / 2, 0, 0); scene.add(g);
  world.grounds.push({ x0, x1, g });
}
function groundAt(x) { for (const gr of world.grounds) if (x >= gr.x0 && x <= gr.x1) return gr; return null; }
function nextGroundAfter(x) { let best = null; for (const gr of world.grounds) if (gr.x0 >= x && (!best || gr.x0 < best.x0)) best = gr; return best; }

function addCoin(x, y, big = false) {
  const g = new THREE.Group(); const s = big ? 1.75 : 1;
  const c = mk(G.coin, M.gold, s, s, s); c.rotation.x = Math.PI / 2; g.add(c);
  const rim = mk(G.coinRim, M.goldD, s, s, s, false); g.add(rim);
  const st = mk(G.star, M.goldD, s, s, s, false); g.add(st); const st2 = st.clone(); st2.rotation.y = Math.PI; g.add(st2);
  g.position.set(x, y, 0); scene.add(g);
  world.items.push({ kind: big ? 'big' : 'coin', x, y, g, r: big ? 0.45 : 0.3, ph: x * 0.7 });
}
function coinArc(x0, x1, h, y0 = 0.55, step = 0.62) { const n = Math.max(2, Math.round((x1 - x0) / step)); for (let i = 0; i <= n; i++) { const u = i / n; addCoin(lerp(x0, x1, u), y0 + Math.sin(u * Math.PI) * h); } }
function coinLine(x0, x1, y = 0.55, step = 0.62) { for (let x = x0; x <= x1; x += step) addCoin(x, y); }
function addTreat(x, y, big = false) {
  const g = new THREE.Group(), s = big ? 1.5 : 1;
  if (pet.cat) { const b = mk(G.sph, std(0x8fd3ff), 0.2 * s, 0.11 * s, 0.07 * s); g.add(b); const t = mk(G.cone, std(0x6bb8e8), 0.09 * s, 0.14 * s, 0.05 * s); t.rotation.z = Math.PI / 2; t.position.x = -0.24 * s; g.add(t); const e = mk(G.sphLo, std(0x333333), 0.025 * s); e.position.set(0.12 * s, 0.03 * s, 0.06 * s); g.add(e); }
  else { const b = mk(G.cyl, M.tan, 0.055 * s, 0.32 * s, 0.055 * s); b.rotation.z = Math.PI / 2; g.add(b); for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const k = mk(G.sphLo, M.tan, 0.07 * s); k.position.set(sx * 0.17 * s, sy * 0.05 * s, 0); g.add(k); } }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.spark(), color: 0xfff0a0, transparent: true, opacity: 0.7, depthWrite: false })); glow.scale.setScalar(0.9 * s); g.add(glow);
  g.position.set(x, y, 0); scene.add(g);
  world.items.push({ kind: big ? 'bigtreat' : 'treat', x, y, g, r: 0.45, ph: x });
}
function powerTex(kind) {
  return ctex('pw' + kind, (x, h) => {
    x.lineCap = 'round'; x.lineJoin = 'round';
    if (kind === 'magnet') { x.lineWidth = h * 0.3; x.strokeStyle = '#ff4d5e'; x.beginPath(); x.arc(0, -h * 0.05, h * 0.42, Math.PI, 0, true); x.stroke(); x.strokeStyle = '#e8e8f0'; x.beginPath(); x.moveTo(-h * 0.42, -h * 0.05); x.lineTo(-h * 0.42, -h * 0.4); x.moveTo(h * 0.42, -h * 0.05); x.lineTo(h * 0.42, -h * 0.4); x.stroke(); }
    else if (kind === 'dash') { x.fillStyle = '#ffb020'; x.strokeStyle = '#fff'; x.lineWidth = h * 0.08; x.beginPath(); x.moveTo(h * 0.15, -h * 0.75); x.lineTo(-h * 0.45, h * 0.1); x.lineTo(-h * 0.02, h * 0.1); x.lineTo(-h * 0.2, h * 0.75); x.lineTo(h * 0.45, -h * 0.12); x.lineTo(h * 0.02, -h * 0.12); x.closePath(); x.fill(); x.stroke(); }
    else { x.fillStyle = '#8f6bff'; x.strokeStyle = '#fff'; x.lineWidth = h * 0.08; x.beginPath(); x.moveTo(0, -h * 0.75); x.lineTo(h * 0.55, -h * 0.1); x.lineTo(h * 0.22, -h * 0.1); x.lineTo(h * 0.22, h * 0.65); x.lineTo(-h * 0.22, h * 0.65); x.lineTo(-h * 0.22, -h * 0.1); x.lineTo(-h * 0.55, -h * 0.1); x.closePath(); x.fill(); x.stroke(); }
  }, 128);
}
function addPower(x, y, kind) {
  const g = new THREE.Group();
  const bub = new THREE.Mesh(G.sph, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, roughness: 0.05, clearcoat: 1, depthWrite: false }));
  bub.scale.setScalar(0.42); g.add(bub);
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: powerTex(kind), transparent: true, depthWrite: false })); icon.scale.setScalar(0.62); g.add(icon);
  g.position.set(x, y, 0); scene.add(g);
  world.items.push({ kind, x, y, g, r: 0.55, ph: x, power: true });
}
// obstacles: low (jump), tall (double jump), hang (slide), each with its box for hits
function addObs(kind, x) {
  const g = new THREE.Group(); let w, y0, y1;
  if (kind === 'rock') { w = 0.8; y0 = 0; y1 = 0.62; const r = mk(G.dodec, M.rock, 0.42, 0.34, 0.45); r.position.y = 0.28; r.rotation.set(rnd(0, 1), rnd(0, 3), 0); g.add(r); const r2 = mk(G.dodec, M.rockD, 0.22, 0.18, 0.24); r2.position.set(0.3, 0.12, 0.25); g.add(r2); }
  else if (kind === 'wall') { w = 0.9; y0 = 0; y1 = 0.66; for (let i = 0; i < 7; i++) { const s = mk(G.dodec, i % 2 ? M.rockD : M.rock, rnd(0.16, 0.21), rnd(0.13, 0.17), 0.2); s.position.set(-0.32 + (i % 4) * 0.21, i < 4 ? 0.15 : 0.45, rnd(-0.05, 0.05)); s.rotation.set(rnd(0, 2), rnd(0, 2), 0); g.add(s); } }
  else if (kind === 'bush') { w = 0.85; y0 = 0; y1 = 0.6; [[0, 0.28, 0.36], [0.24, 0.2, 0.26], [-0.24, 0.2, 0.27]].forEach(([bx, by, r]) => { const b = mk(G.sphLo, M.leaf, r, r * 0.85, r); b.position.set(bx, by, 0); g.add(b); }); for (let i = 0; i < 5; i++) { const o = mk(G.sphLo, M.orange, 0.06); o.position.set(rnd(-0.3, 0.3), rnd(0.2, 0.5), 0.3); g.add(o); } }
  else if (kind === 'crates') { w = 0.95; y0 = 0; y1 = 1.45; for (let i = 0; i < 3; i++) { const c = mk(G.box, i === 1 ? M.woodD : M.wood, 0.86, 0.46, 0.86); c.position.set(i === 2 ? 0.04 : 0, 0.24 + i * 0.48, 0); c.rotation.y = rnd(-0.12, 0.12); g.add(c); const band = mk(G.box, M.woodD, 0.88, 0.07, 0.88, false); band.position.copy(c.position); band.rotation.y = c.rotation.y; g.add(band); } }
  else if (kind === 'hang') {
    w = 0.45; y0 = 0.64; y1 = 4;
    for (const z of [-1.1, 1.1]) { const p = mk(G.cyl, M.pole, 0.05, 2.4, 0.05); p.position.set(0, 1.2, z); g.add(p); }
    const rope = mk(G.cyl, M.woodD, 0.02, 2.3, 0.02, false); rope.rotation.x = Math.PI / 2; rope.position.y = 2.25; g.add(rope);
    const banner = mk(G.box, M.red, 0.12, 0.5, 2.2); banner.position.y = 1.0; g.add(banner);
    for (let i = 0; i < 7; i++) { const f = mk(G.flag, M.flags[i % 5], 1, 1, 0.25); f.rotation.x = Math.PI; f.position.set(0, 0.62 + 0.18, -0.9 + i * 0.3); g.add(f); }
    for (let i = 0; i < 5; i++) { const st = mk(G.cyl, M.woodD, 0.015, 1.0, 0.015, false); st.position.set(0, 1.75, -0.8 + i * 0.4); g.add(st); }
  }
  g.position.set(x, 0, 0); scene.add(g);
  world.obs.push({ kind, x, w, y0, y1, g, hit: false });
}
// pieces of track, chosen at random, harder as the pet runs further
let lastTreatX = 0, lastPowerX = 0, bigTreatX = 0;
function genPiece() {
  const d = clamp(P.dist / TUNE.rampDist, 0, 1), x = world.genX;
  const kinds = ['flat', 'low', 'low', 'tall', 'hang', 'pit', 'pit'];
  if (d > 0.25) kinds.push('combo', 'pitlow');
  if (d > 0.5) kinds.push('combo', 'tallhang', 'pit2');
  let k = world.genX < 14 ? 'flat' : pick(kinds);
  const gap = (a, b) => rnd(a, b) * (1 - d * 0.12);
  let len = 0;
  if (k === 'flat') { len = rnd(7, 10); addGround(x, x + len); coinLine(x + 1.2, x + len - 1, 0.55); }
  else if (k === 'low') { len = rnd(8, 11) * (1 - d * 0.15); addGround(x, x + len); const ox = x + len * 0.55; addObs(pick(['rock', 'wall', 'bush']), ox); coinLine(x + 1, ox - 2.4, 0.55); coinArc(ox - 2.1, ox + 2.1, 1.3); }
  else if (k === 'tall') { len = rnd(10, 12); addGround(x, x + len); const ox = x + len * 0.58; addObs('crates', ox); coinLine(x + 1, ox - 3.2, 0.55); coinArc(ox - 2.9, ox + 2.6, 2.4); }
  else if (k === 'hang') { len = rnd(9, 11); addGround(x, x + len); const ox = x + len * 0.55; addObs('hang', ox); coinLine(x + 1, x + len - 1, 0.32); }
  else if (k === 'pit' || k === 'pit2') { const g1 = gap(2.0, 2.5) + d * 0.7, a = rnd(5, 7); addGround(x, x + a); coinLine(x + 1, x + a - 1.6, 0.55); coinArc(x + a - 1.2, x + a + g1 + 1.2, k === 'pit2' ? 2.2 : 1.4); len = a + g1; if (k === 'pit2') { const g2 = gap(1.8, 2.3), b = 2.2; addGround(x + len, x + len + b); coinArc(x + len + 0.8, x + len + b + g2 + 1, 1.4); len += b + g2; } }
  else if (k === 'pitlow') { const g1 = gap(2.0, 2.4), a = 4.5; addGround(x, x + a); coinArc(x + a - 1.2, x + a + g1 + 1.2, 1.4); const b = rnd(7, 9); addGround(x + a + g1, x + a + g1 + b); addObs(pick(['rock', 'bush']), x + a + g1 + b * 0.6); coinArc(x + a + g1 + b * 0.6 - 2, x + a + g1 + b * 0.6 + 2, 1.3); len = a + g1 + b; }
  else if (k === 'combo') { len = rnd(12, 14); addGround(x, x + len); const a = x + len * 0.35, b = a + rnd(4.2, 5.2) * (1 - d * 0.1); addObs(pick(['rock', 'wall']), a); addObs('hang', b); coinArc(a - 2, a + 2, 1.3); coinLine(b - 1.2, b + 1.6, 0.32); }
  else if (k === 'tallhang') { len = rnd(14, 16); addGround(x, x + len); const a = x + len * 0.3, b = a + 5.5; addObs('crates', a); addObs('hang', b); coinArc(a - 2.8, a + 2.6, 2.4); coinLine(b - 1.2, b + 1.4, 0.32); }
  // a treat now and then (more of them later, when the gauge drains faster), and a power-up
  if (x - lastTreatX > rnd(76, 92)) { const g0 = groundAt(x + 1.6); if (g0) { lastTreatX = x; const big = x - bigTreatX > 300; if (big) bigTreatX = x; addTreat(x + 1.6, big ? 1.4 : 0.75, big); } }
  if (x - lastPowerX > rnd(120, 170) && k !== 'hang' && k !== 'tallhang') { lastPowerX = x; addPower(x + len * 0.3, 1.6, pick(['magnet', 'dash', 'giant'])); }
  if (Math.random() < 0.18 && k === 'flat') addCoin(x + len * 0.7, 1.4, true);
  world.genX = x + len;
}
// scenery: Jeju-ish hills, stone walls, tangerine trees, clouds and the sea far away
function genDeco() {
  const x = world.decoX;
  const r = Math.random(), g = new THREE.Group();
  if (r < 0.35) { const tr = mk(G.cyl, M.woodD, 0.08, 0.7, 0.08); tr.position.y = 0.35; g.add(tr); const top = mk(G.sphLo, M.leaf, 0.55, 0.5, 0.55); top.position.y = 0.95; g.add(top); for (let i = 0; i < 6; i++) { const o = mk(G.sphLo, M.orange, 0.07); const a = rnd(0, 6.3); o.position.set(Math.cos(a) * 0.48, rnd(0.75, 1.2), Math.sin(a) * 0.48); g.add(o); } g.position.set(x, 0, rnd(-3.2, -5)); g.scale.setScalar(rnd(0.9, 1.4)); }
  else if (r < 0.55) { for (let i = 0; i < 6; i++) { const s = mk(G.dodec, i % 2 ? M.rockD : M.rock, 0.2, 0.15, 0.18); s.position.set(i * 0.33, 0.14 + (i % 2) * 0.05, 0); s.rotation.set(rnd(0, 2), rnd(0, 2), 0); g.add(s); } g.position.set(x, 0, rnd(-2.2, -2.8)); }
  else if (r < 0.75) { const h = mk(G.sphLo, Math.random() < 0.5 ? M.grass2 : M.leaf2, rnd(3, 6), rnd(1.4, 3.2), rnd(2, 3)); h.position.set(x, -0.4, rnd(-12, -18)); h.castShadow = false; g.add(h); }
  else { for (let i = 0; i < 4; i++) { const c = mk(G.sphLo, M.cloud, rnd(0.6, 1.0), rnd(0.45, 0.7), 0.6, false); c.position.set(i * 0.7, rnd(-0.1, 0.25), 0); g.add(c); } g.position.set(x, rnd(4.5, 7), rnd(-10, -16)); }
  scene.add(g); world.deco.push({ x, g });
  world.decoX += rnd(2.2, 4.5);
}
const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 30), new THREE.MeshStandardMaterial({ color: 0x46b8e0, roughness: 0.3 }));
sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.3, -34); scene.add(sea);
// the ground under everything far away, so the sky never shows below the track
const field = new THREE.Mesh(new THREE.PlaneGeometry(400, 22.6), new THREE.MeshStandardMaterial({ color: 0x9ad87f, roughness: 1 }));
field.rotation.x = -Math.PI / 2; field.position.set(0, -0.25, -12.7); field.receiveShadow = true; scene.add(field);
const field2 = new THREE.Mesh(new THREE.PlaneGeometry(400, 10), new THREE.MeshStandardMaterial({ color: 0x8ccf72, roughness: 1 }));
field2.rotation.x = -Math.PI / 2; field2.position.set(0, -0.25, 6.4); field2.receiveShadow = true; scene.add(field2);
// water down in the holes
const brook = new THREE.Mesh(new THREE.PlaneGeometry(400, 3), new THREE.MeshStandardMaterial({ color: 0x3fa9d8, roughness: 0.25, emissive: 0x0a3a5a, emissiveIntensity: 0.3 }));
brook.rotation.x = -Math.PI / 2; brook.position.set(0, -0.9, 0); scene.add(brook);
function cleanup(px) {
  const behind = px - 12;
  for (const list of [world.grounds, world.obs, world.items]) for (let i = list.length - 1; i >= 0; i--) { const o = list[i]; if ((o.x1 ?? o.x) < behind) { scene.remove(o.g); list.splice(i, 1); } }
  for (let i = world.deco.length - 1; i >= 0; i--) if (world.deco[i].x < px - 30) { scene.remove(world.deco[i].g); world.deco.splice(i, 1); }
}

// ---------- the run ----------
const P = { x: 0, y: 0, vy: 0, jumps: 0, onGround: true, coyote: 0, buf: 0, slide: false, hp: 100, dist: 0, coins: 0, treats: 0, inv: 0, magnet: 0, dash: 0, giant: 0, walk: 0, flip: 0, landT: 0, hitT: 0, dead: false, deadT: 0, combo: 0, scale: 1, speed: 0 };
let state = 'intro', countT = 0, runT = 0;
const keys = { slide: false };
function resetRun() {
  for (const list of [world.grounds, world.obs, world.items, world.deco]) { list.forEach(o => scene.remove(o.g)); list.length = 0; }
  parts.forEach(p => scene.remove(p.ring || p.streak || p.s)); parts.length = 0;
  world.genX = -6; world.decoX = -20; lastTreatX = 0; lastPowerX = 40; bigTreatX = 0;
  Object.assign(P, { x: 0, y: 0, vy: 0, jumps: 0, onGround: true, coyote: 0, buf: 0, slide: false, hp: TUNE.hpMax, dist: 0, coins: 0, treats: 0, inv: 0, magnet: 0, dash: 0, giant: 0, walk: 0, flip: 0, landT: 0, hitT: 0, dead: false, deadT: 0, combo: 0, scale: 1, speed: 0 });
  while (world.genX < 40) genPiece();
  while (world.decoX < 40) genDeco();
  hudUpdate(true);
}
function jumpPress() {
  if (state !== 'run' || P.dead) return;
  P.buf = 0.13;
}
function doJump() {
  if (P.onGround || P.coyote > 0) {
    P.vy = TUNE.jump1 * (P.giant > 0 ? 1.05 : 1); P.jumps = 1; P.onGround = false; P.coyote = 0; snd.jump();
    burst(V3(P.x, 0.05, 0), 'puff', 5, { speed: 1.2, up: 0.6, size: 0.35, life: 0.45, grav: 0, vx: -2 }); P.landT = -0.12;
    return true;
  }
  if (P.jumps === 1) {
    P.vy = TUNE.jump2; P.jumps = 2; P.flip = 0.0001; snd.jump2();
    ring(V3(P.x, P.y + 0.3, 0.1), 0xbfefff, 0.9, 0.3); burst(V3(P.x, P.y + 0.2, 0), 'spark', 6, { speed: 1.6, up: 0.5, size: 0.22, life: 0.4, grav: 0 });
    return true;
  }
  return false;
}
function hurt(amount, why) {
  if (P.inv > 0 || P.dash > 0) return;
  P.hp = Math.max(0, P.hp - amount); P.inv = TUNE.inv; P.hitT = 0.35; P.combo = 0;
  hitStop = 0.09; shakeA = Math.max(shakeA, 0.32); vigEl.style.opacity = '1'; setTimeout(() => { vigEl.style.opacity = '0'; }, 160);
  snd.hit(); buzz([30, 20, 40]);
  burst(V3(P.x + 0.2, P.y + 0.5, 0.2), 'star', 10, { speed: 2.4, up: 2.4, size: 0.2, life: 0.6, grav: -6 });
  ring(V3(P.x + 0.3, P.y + 0.5, 0.3), 0xff8080, 1.2, 0.3);
  pop(why || '아야!', V3(P.x, P.y + 1.4, 0), 'mid');
  hpLossShow();
}
function smash(o) {
  o.hit = true; o.fly = { vx: rnd(7, 11), vy: rnd(5, 8), spin: rnd(8, 14) };
  hitStop = 0.05; shakeA = Math.max(shakeA, 0.28); flashA = Math.max(flashA, 0.25); snd.smash(); buzz(25);
  burst(V3(o.x, (o.y0 + Math.min(o.y1, 1.6)) / 2, 0), 'shard', 14, { speed: 3, up: 3.4, size: 0.18, life: 0.8, grav: -9 });
  ring(V3(o.x, 0.6, 0.3), 0xfff2a0, 1.6, 0.35);
  pop(pick(['쾅!', '와장창!', '퍽!']), V3(o.x, 1.6, 0), 'big');
  P.coins += 3; coinBump();
}
let coinBumpT = 0;
function coinBump() { const el = $('coinN'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function take(it) {
  it.taken = true; scene.remove(it.g);
  const at = V3(it.x, it.y, 0);
  if (it.kind === 'coin') { P.coins++; P.combo++; snd.coin(); burst(at, 'spark', 2, { speed: 0.8, up: 0.8, size: 0.2, life: 0.3, grav: 0 }); if (P.combo % 25 === 0) pop(P.combo + ' 콤보!', V3(P.x, P.y + 1.5, 0), 'mid'); coinBump(); }
  else if (it.kind === 'big') { P.coins += 10; snd.big(); burst(at, 'star', 8, { speed: 1.6, up: 1.6, size: 0.18, life: 0.6 }); ring(at, 0xffe066, 1, 0.3); pop('+10', at, 'c'); coinBump(); buzz(15); }
  else if (it.kind === 'treat' || it.kind === 'bigtreat') {
    const add = it.kind === 'bigtreat' ? TUNE.bigTreat : TUNE.treat; P.hp = Math.min(TUNE.hpMax, P.hp + add); P.treats++;
    snd.treat(); burst(at, 'heart', 8, { speed: 1.4, up: 2, size: 0.22, life: 0.8, grav: -1 }); pop('기운 +' + add, V3(P.x, P.y + 1.4, 0), 'mid g'); buzz(15);
    const bar = $('hpFill').parentElement; bar.classList.remove('heal'); void bar.offsetWidth; bar.classList.add('heal');
  } else if (it.power) {
    snd.power(); flashA = Math.max(flashA, 0.35); shakeA = Math.max(shakeA, 0.15); buzz([20, 30, 20]);
    burst(at, 'conf', 20, { speed: 2.4, up: 2.6, size: 0.12, life: 1, grav: -5 }); ring(at, 0xffffff, 1.6, 0.4);
    if (it.kind === 'magnet') { P.magnet = 8; pop('자석!', V3(P.x, P.y + 1.6, 0), 'big'); }
    if (it.kind === 'dash') { P.dash = 4.5; pop('대시!', V3(P.x, P.y + 1.6, 0), 'big'); }
    if (it.kind === 'giant') { P.giant = 6; pop('거대화!', V3(P.x, P.y + 1.6, 0), 'big'); }
  }
}
function hpLossShow() { const s = $('hpLoss'); s.style.width = $('hpFill').style.width; requestAnimationFrame(() => { s.style.width = (P.hp / TUNE.hpMax * 100) + '%'; }); }
let lastHud = '';
function hudUpdate(force) {
  const hpP = (P.hp / TUNE.hpMax * 100).toFixed(1) + '%';
  $('hpFill').style.width = hpP; if (force) $('hpLoss').style.width = hpP;
  $('hpFill').parentElement.classList.toggle('low', P.hp < 25);
  const key = P.coins + '|' + Math.floor(P.dist);
  if (key !== lastHud || force) { lastHud = key; $('coinN').textContent = P.coins; $('distN').textContent = Math.floor(P.dist) + 'm'; }
  const pw = [['magnet', '자석', 8], ['dash', '대시', 4.5], ['giant', '거대화', 6]].filter(([k]) => P[k] > 0);
  $('pwr').innerHTML = pw.map(([k, n, m]) => `<span>${n}<i style="width:${(P[k] / m * 100).toFixed(0)}%"></i></span>`).join('');
}

// bot (for testing balance): jumps over things and slides under banners
function botThink() {
  let ahead = null, d = 99;
  for (const o of world.obs) { const dx = o.x - P.x; if (dx > -(o.w / 2 + 0.3) && dx < d && !o.hit) { d = dx; ahead = o; } }
  const gr = groundAt(P.x), nextGap = gr ? gr.x1 - P.x : 0;
  keys.slide = !!(ahead && ahead.kind === 'hang' && d < 1.6);
  const v = P.speed;
  if (P.onGround && gr && nextGap < v * 0.16 && nextGap > 0) jumpPress();
  if (ahead && ahead.kind !== 'hang' && ahead.kind !== 'crates' && P.onGround && d < v * 0.24 + 0.4 && d > 0.2) jumpPress();
  if (ahead && ahead.kind === 'crates' && P.onGround && d < v * 0.42 + 0.6 && d > 0.3) jumpPress();
  if (ahead && ahead.kind === 'crates' && P.jumps === 1 && P.vy < 3.5 && d < 3) jumpPress();
  if (!gr && P.jumps === 1 && P.vy < 0 && P.y < 0.9) jumpPress();
}

function step(dt) {
  if (state === 'count') { countT -= dt; return; }
  if (state !== 'run') return;
  runT += dt;
  if (BOT) botThink();
  const d = clamp(P.dist / TUNE.rampDist, 0, 1);
  P.speed = lerp(TUNE.speed0, TUNE.speed1, d) * (P.dash > 0 ? 1.7 : 1) * (P.dead ? Math.max(0, 1 - P.deadT * 2) : 1);
  const v = P.speed;
  if (P.dead) {
    P.deadT += dt; P.x += v * dt; P.vy += TUNE.grav * dt * 0.6; P.y = Math.max(groundAt(P.x) ? 0 : -3, P.y + P.vy * dt);
    if (P.deadT > 1.3) endRun();
    return;
  }
  // timers
  P.inv = Math.max(0, P.inv - dt); P.magnet = Math.max(0, P.magnet - dt); P.dash = Math.max(0, P.dash - dt); P.giant = Math.max(0, P.giant - dt);
  P.buf = Math.max(0, P.buf - dt); P.coyote = Math.max(0, P.coyote - dt); P.hitT = Math.max(0, P.hitT - dt); coinPitchT = Math.max(0, coinPitchT - dt);
  if (P.dash > 0 && P.dash < 0.05) P.inv = Math.max(P.inv, 1);
  // gauge drains as it runs
  P.hp -= lerp(TUNE.drain0, TUNE.drain1, d) * dt;
  // move
  P.x += v * dt; P.dist += v * dt;
  if (P.buf > 0 && doJump()) P.buf = 0;
  const gr = groundAt(P.x);
  const wasGround = P.onGround;
  P.vy += TUNE.grav * dt * (P.vy < 0 ? 1.15 : 1);
  P.y += P.vy * dt;
  if (P.dash > 0 && !gr && P.y < 0.01) { P.y = 0; P.vy = 0; } // dashing flies over gaps
  if (gr && P.y <= 0 && P.vy <= 0) {
    if (!wasGround && P.vy < -4) { P.landT = 0.18; burst(V3(P.x, 0.05, 0), 'puff', 6, { speed: 1.3, up: 0.5, size: 0.35, life: 0.4, grav: 0 }); snd.land(); shakeA = Math.max(shakeA, P.giant > 0 ? 0.2 : 0.05); if (P.giant > 0) buzz(20); }
    P.y = 0; P.vy = 0; P.onGround = true; P.jumps = 0; P.flip = 0;
  } else if (P.y > 0 || !gr) {
    if (P.onGround && !gr) { P.coyote = 0.09; P.jumps = 1; }
    P.onGround = P.dash > 0 && P.y <= 0.01;
  }
  if (P.flip > 0) P.flip = Math.min(1, P.flip + dt / 0.42);
  // fell into a hole
  if (P.y < -2.2) {
    const ng = nextGroundAfter(P.x - 0.5) || nextGroundAfter(P.x);
    P.hp = Math.max(0, P.hp - TUNE.pit); P.inv = 1.6; P.combo = 0;
    (window.__log = window.__log || []).push('pit @' + Math.floor(P.dist)); snd.fall(); buzz([40, 30, 40]); shakeA = 0.4; vigEl.style.opacity = '1'; setTimeout(() => { vigEl.style.opacity = '0'; }, 220);
    if (ng) P.x = Math.max(P.x, ng.x0 + 0.4);
    P.y = 1.8; P.vy = 2; P.onGround = false; P.jumps = 1;
    pop('풍덩! 기운 −' + TUNE.pit, V3(P.x, 2.6, 0), 'mid'); hpLossShow();
  }
  // sliding
  const wantSlide = keys.slide && P.onGround;
  if (wantSlide && !P.slide) { snd.slide(); burst(V3(P.x, 0.05, 0), 'puff', 4, { speed: 1, up: 0.3, size: 0.3, life: 0.35, grav: 0, vx: -2 }); }
  P.slide = wantSlide;
  if (P.slide && Math.random() < dt * 20) burst(V3(P.x - 0.3, 0.04, rnd(-0.2, 0.2)), 'puff', 1, { speed: 0.3, up: 0.3, size: 0.22, life: 0.35, grav: 0, vx: -3 });
  // giant size eases in and out
  const gTarget = P.giant > 0 ? 1.85 : 1; P.scale += (gTarget - P.scale) * Math.min(1, dt * 6);
  // hits with obstacles
  const hw = 0.24 * P.scale, h = (P.slide ? 0.42 : 0.86) * P.scale;
  for (const o of world.obs) {
    if (o.hit) continue;
    if (Math.abs(o.x - P.x) < o.w * 0.42 + hw && P.y < o.y1 - 0.04 && P.y + h > o.y0) {
      if (P.giant > 0 || P.dash > 0) smash(o);
      else { o.hit = true; o.wob = 0.4; hurt(TUNE.hit); (window.__log = window.__log || []).push('hit ' + o.kind + ' y' + P.y.toFixed(2) + ' j' + P.jumps + ' s' + (P.slide ? 1 : 0) + ' k' + (keys.slide ? 1 : 0) + ' g' + (P.onGround ? 1 : 0) + ' dx' + (o.x - P.x).toFixed(2) + ' @' + Math.floor(P.dist)); }
    }
  }
  // pick up things (magnet pulls coins in)
  const cx = P.x, cy = P.y + h * 0.5;
  for (const it of world.items) {
    if (it.taken) continue;
    if (P.magnet > 0 && !it.power && Math.abs(it.x - cx) < 5 && it.kind !== 'treat') { const k = Math.min(1, dt * 9); it.x += (cx - it.x) * k; it.y += (cy - it.y) * k; it.g.position.set(it.x, it.y, 0); }
    const dx = it.x - cx, dy = it.y - cy, r = it.r + 0.35 * P.scale;
    if (dx * dx + dy * dy < r * r) take(it);
  }
  world.items = world.items.filter(i => !i.taken);
  // more track ahead, tidy up behind
  while (world.genX < P.x + 55) genPiece();
  while (world.decoX < P.x + 60) genDeco();
  cleanup(P.x);
  if (P.hp <= 0) { P.dead = true; P.deadT = 0; snd.over(); buzz([60, 40, 80]); shakeA = 0.3; pop('헉, 기운이 없어요…', V3(P.x, 2, 0), 'mid'); }
}

// ---------- drawing ----------
let tAll = 0;
const camLook = V3();
function render(dt) {
  tAll += dt;
  const Pp = pet.P;
  if (Pp) {
    const run = state === 'run' && !P.dead;
    if (run || state === 'count') P.walk += (state === 'count' ? 0 : P.speed * dt) / Math.max(0.2, pet.stride * P.scale) * Math.PI * 2;
    const air = !P.onGround && state === 'run';
    const lie = P.dead ? Math.min(1, P.deadT * 3) : P.slide ? 1 : 0;
    applyPose(Pp, state === 'intro' || state === 'over' ? 1 : 0, lie, P.walk, run && !air && !P.slide ? 1 : 0, 1);
    if (air) Pp.legs.forEach(l => { l.rotation.x = lerp(l.rotation.x, l.userData.front ? -1.1 : 1.0, 0.85); });
    if (P.slide) Pp.legs.forEach((l, i) => { l.rotation.x = l.userData.front ? -1.45 : 1.35; l.rotation.x += Math.sin(P.walk * 1.5 + i) * 0.15; });
    Pp.head.rotation.set(P.slide ? -0.2 : air ? -0.15 : 0.02, state === 'intro' || state === 'over' ? -0.6 : 0, P.dead ? 0.5 : 0);
    const happy = P.combo > 10 || P.flip > 0 || state === 'over';
    const closed = P.dead || P.hitT > 0 || happy && Math.sin(tAll * 2) > 0.3;
    Pp.eyes.forEach((e, i) => { e.visible = !closed; Pp.lids[i].visible = closed; Pp.lids[i].rotation.z = P.dead ? Math.PI : 0; });
    Pp.tongue.visible = !pet.cat && run && !P.slide;
    if (Pp.tailSegs) Pp.tailSegs.forEach((sg, i) => { sg.rotation.z = Math.sin(tAll * 7 - i * 0.5) * 0.25; }); else Pp.tail.rotation.y = Math.sin(tAll * 16) * 0.5;
    Pp.ears.forEach((ear, i) => { if (ear.userData.bx === undefined) ear.userData.bx = ear.rotation.x; if (Pp.breed.ear !== 'flop') ear.rotation.x = ear.userData.bx + (air ? -0.3 : 0.25 * Math.max(0, Math.sin(P.walk))); });
    // squash on landing, stretch on take-off, flip on the double jump
    P.landT += dt * (P.landT < 0 ? 1 : -1); if (Math.abs(P.landT) < dt) P.landT = 0;
    const sq = P.landT > 0 ? 1 - P.landT * 1.3 : P.landT < 0 ? 1 + (-P.landT) * 1.5 : 1 + (air ? clamp(P.vy * 0.012, -0.06, 0.1) : 0);
    const k = pet.norm * P.scale;
    pet.body.scale.set(k / Math.sqrt(sq), k * sq, k / Math.sqrt(sq));
    pet.body.rotation.x = P.flip > 0 && P.flip < 1 ? P.flip * Math.PI * 2 : P.slide ? 0.12 : air ? clamp(-P.vy * 0.04, -0.35, 0.35) : 0;
    pet.body.position.y = P.flip > 0 && P.flip < 1 ? Math.sin(P.flip * Math.PI) * 0.35 * P.scale : 0;
    pet.rig.position.set(P.x, Math.max(-3, P.y), 0);
    pet.rig.visible = !(P.inv > 0 && P.dash <= 0 && Math.floor(tAll * 18) % 2 === 0 && !P.dead);
    if (P.dash > 0) { if (Math.random() < dt * 30) burst(V3(P.x - 0.5, P.y + 0.4, rnd(-0.3, 0.3)), 'spark', 1, { speed: 0.4, up: 0.2, size: 0.3, life: 0.3, grav: 0, vx: -5, color: 0xffd080 }); }
  }
  // spinning coins, bobbing items, things knocked flying
  for (const it of world.items) { it.g.rotation.y = tAll * 4 + it.ph; if (it.power || it.kind.includes('treat')) it.g.position.y = it.y + Math.sin(tAll * 3 + it.ph) * 0.1; }
  for (const o of world.obs) {
    if (o.fly) { o.fly.vy -= 22 * dt; o.g.position.x += o.fly.vx * dt; o.g.position.y += o.fly.vy * dt; o.g.rotation.z -= o.fly.spin * dt; o.g.rotation.x += o.fly.spin * 0.4 * dt; }
    else if (o.wob > 0) { o.wob -= dt; o.g.rotation.z = Math.sin(o.wob * 40) * o.wob * 0.4; }
  }
  if ((P.dash > 0 || P.speed > 9.6) && state === 'run' && !P.dead && Math.random() < (P.dash > 0 ? 0.9 : 0.25)) streak();
  tickParts(dt);
  // camera rides alongside, a little ahead; wider and shakier while dashing
  // pulled back and looking further ahead, so obstacles show up early enough to react (Dec 30)
  const lead = 4.4, bigK = (P.scale - 1) * 0.9;
  const goal = V3(P.x + lead, 2.1 + Math.max(0, P.y) * 0.3 + bigK, 8.6 + bigK * 2.2), look = V3(P.x + lead, 1.0 + Math.max(0, P.y) * 0.25 + bigK * 0.6, 0);
  const cf = state === 'intro' ? 1 : Math.min(1, dt * 6);
  cam.position.lerp(goal, cf); camLook.lerp(look, cf);
  if (cam.position.x < goal.x - 3) cam.position.x = goal.x; // after falling and jumping ahead
  shakeA *= Math.pow(0.002, dt);
  const sx = (Math.random() - 0.5) * shakeA, sy = (Math.random() - 0.5) * shakeA;
  cam.position.x += sx; cam.position.y += sy;
  cam.lookAt(camLook.x + sx * 0.4, camLook.y + sy * 0.4, camLook.z);
  const fovGoal = 40 + (P.dash > 0 ? 9 : 0) + (P.speed - TUNE.speed0) * 0.5;
  cam.fov += (fovGoal - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix();
  sun.position.set(P.x + 3, 8, 5); sun.target.position.set(P.x + 2, 0, 0);
  sea.position.x = P.x; field.position.x = P.x; field2.position.x = P.x; brook.position.x = P.x;
  flashA *= Math.pow(0.0005, dt); flashEl.style.opacity = flashA.toFixed(3);
  R.render(scene, cam);
}

// ---------- loop ----------
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  if (q.has('fixed')) dt = 1 / 30;
  if (hitStop > 0) { hitStop -= dt; render(0); return; }
  acc += dt;
  const STEP = 1 / 120;
  let n = 0;
  while (acc >= STEP && n < 12) { step(STEP); acc -= STEP; n++; }
  if (state === 'count') countTick();
  if (state === 'run') hudUpdate(false);
  render(dt);
}
requestAnimationFrame(frame);

// ---------- flow: intro → count down → run → result ----------
let countShown = -1;
function countTick() {
  const n = Math.ceil(countT);
  if (n !== countShown) { countShown = n; $('count').innerHTML = `<span>${n > 0 ? n : '달려!'}</span>`; if (n > 0) snd.tick(); else snd.go(); }
  if (countT <= -0.45) { state = 'run'; $('count').innerHTML = ''; }
}
function startRun() {
  resetRun();
  $('intro').classList.remove('on'); $('result').classList.remove('on');
  stage.classList.remove('hide-ui');
  state = 'count'; countT = 3; countShown = -1; runT = 0;
  SFX.init(); if (typeof MUSIC !== 'undefined') MUSIC.play('sky');
  if (BOT) { state = 'run'; }
}
function endRun() {
  if (state !== 'run') return;
  state = 'over';
  if (typeof MUSIC !== 'undefined') MUSIC.stop();
  const dist = Math.floor(P.dist), win = dist >= TUNE.winDist;
  $('resTitle').textContent = win ? `${dist}m 완주! 🎉` : dist >= 600 ? '정말 잘 달렸어요!' : dist >= 300 ? '잘 달렸어요!' : '조금만 더 달려 볼까요?';
  $('resSub').textContent = win ? `${petDesc?.name || '우리 아이'} 최고!` : `${TUNE.winDist}m를 넘으면 완주 보너스가 있어요`;
  $('resDist').textContent = dist + 'm'; $('resCoin').textContent = P.coins; $('resTreat').textContent = P.treats;
  $('resCoins').innerHTML = parentWin ? '<small>코인 계산 중…</small>' : `<small>몽글펫 놀이터에서 하면 코인을 받아요</small>`;
  $('result').classList.add('on'); stage.classList.add('hide-ui');
  send({ t: 'done', g: 'run', win, raw: { coins: P.coins, dist, treats: P.treats } });
  setTimeout(() => { if ($('resCoins').textContent === '코인 계산 중…') $('resCoins').innerHTML = '<small>이번 판은 코인 없이 놀았어요</small>'; }, 2500);
  window.__runResult = { coins: P.coins, dist, treats: P.treats, time: runT, log: window.__log || [] };
}

// ---------- buttons ----------
function bindBtn(el, down, up) {
  const on = e => { e.preventDefault(); e.stopPropagation(); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); SFX.init(); down(); buzz(10); };
  const off = e => { e.preventDefault(); el.classList.remove('on'); up && up(); };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
bindBtn($('btnJump'), jumpPress);
bindBtn($('btnSlide'), () => { keys.slide = true; }, () => { keys.slide = false; });
addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { jumpPress(); $('btnJump').classList.add('on'); } if (e.code === 'ArrowDown' || e.code === 'KeyS') { keys.slide = true; $('btnSlide').classList.add('on'); } });
addEventListener('keyup', e => { if (e.code === 'ArrowDown' || e.code === 'KeyS') { keys.slide = false; $('btnSlide').classList.remove('on'); } if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') $('btnJump').classList.remove('on'); });
$('inGo').onclick = () => { SFX.init(); SFX.play('btn'); if (!parentWin) { startRun(); return; } send({ t: 'ask' }); };
$('inBack').onclick = () => send({ t: 'close' });
$('resHome').onclick = () => send({ t: 'close' });
$('resAgain').onclick = () => { SFX.play('btn'); if (!parentWin) { startRun(); return; } send({ t: 'ask' }); };
$('quit').onclick = () => { if (state === 'run' && !confirm('이번 판을 그만할까요? 코인은 받지 못해요')) return; state = 'intro'; if (typeof MUSIC !== 'undefined') MUSIC.stop(); send({ t: 'close' }); };
window.__miniBack = () => { $('quit').onclick(); return true; };
addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || !e.data.mongleParent) return;
  const d = e.data;
  if (d.t === 'init') {
    if (d.pet) { petDesc = Object.assign({ name: d.name }, d.pet); buildOurPet(petDesc); world.items.forEach(i => { if (i.kind.includes('treat')) scene.remove(i.g); }); }
    $('inSub').textContent = `${d.name || '우리 아이'}, 끝까지 달려 보자!`;
    $('inPay').textContent = d.pay || '';
  } else if (d.t === 'start') { startRun(); }
  else if (d.t === 'deny') { const b = $('result').classList.contains('on') ? $('resAgain') : $('inGo'); b.classList.add('off'); setTimeout(() => b.classList.remove('off'), 600); if ($('result').classList.contains('on')) $('resSub').textContent = d.why; else $('inPay').textContent = d.why; }
  else if (d.t === 'paid') { $('resCoins').innerHTML = (d.coins > 0 ? '+' + d.coins + ' 코인' : '') + '<small>' + (d.note || '') + '</small>'; }
});

// ---------- start ----------
addEventListener('resize', layout);
layout();
petDesc = savedPet(); buildOurPet(petDesc);
resetRun();
if (!parentWin) $('inPay').textContent = '혼자 연습하는 중이에요. 코인은 몽글펫 놀이터에서 받아요';
send({ t: 'ready' });
if (BOT) setTimeout(startRun, 300);
window.__rt = () => runT;
