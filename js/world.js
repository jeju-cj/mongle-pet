// 3D world: room/yard, the pet's body language and brain, touch, care props, decorating, weather and time.
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { LOOK, mat, ball, lerp, rbox } from './lib.js';
import { BREEDS, buildPet, applyPose, strideLen } from './model.js';
import { FUR_LIGHT } from './fur.js';
import { ROOM, WALLS, FLOORS, CATALOG, buildShell, buildYard, makeFurniture, applyTint } from './room.js';
import { stageOf, growthOf } from './data.js';

LOOK.id = 'A';
let G = null; // the save
let RM = null; // G.room
const H0 = {};
export const hooks = H0; // onCoins(n), onSpend(n), onMission(id), onSelect(item), onMood(v), onSnap(dataUrl), onBelly(), onTap(kind)
let place = 'room';
const curItems = () => (place === 'room' ? RM.items : RM.yardItems);
function persist() { H0.onSave?.(); }
const S = { look: 'A' };
const stageEl = document.getElementById('stage');
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);

const hemi = new THREE.HemisphereLight(0xfff4ea, 0xd9c8ff, 0.7);
const sun = new THREE.DirectionalLight(0xfff2dc, 2.4);
sun.position.set(2.5, 6, 5); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -4; sun.shadow.camera.right = 4; sun.shadow.camera.top = 4; sun.shadow.camera.bottom = -4;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 16; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.6); fill.position.set(-4, 3, 2);
const amb = new THREE.AmbientLight(0xffffff, 0);
scene.add(hemi, sun, sun.target, fill, amb);

function applyLookLights() {
  if (S.look === 'C') {
    scene.environment = null; hemi.intensity = 0.2; sun.intensity = 2.6; fill.intensity = 0.4; amb.intensity = 1.0;
    renderer.toneMapping = THREE.NoToneMapping;
  } else {
    scene.environment = envTex; hemi.intensity = S.look === 'B' ? 0.8 : 0.6; sun.intensity = 2.3; fill.intensity = 0.55; amb.intensity = 0;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
  }
}

// ---------- camera rig ----------
const cam = { yaw: 0.55, pitch: 0.36, r: 5, tx: 0, ty: 0.6, tz: 0, goal: { r: 5, pitch: 0.36 }, zoom: 1, inset: 0 };
let portrait = true;
function resize() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; portrait = w / h < 0.9;
  applyInset();
}
// a bottom menu covers part of the screen: shift the picture up so the room stays centred in what is still visible
function applyInset() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  if (cam.inset > 0 && w && h) camera.setViewOffset(w, h, 0, Math.min(h * 0.4, cam.inset * 0.5), w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
export function setInset(px) { cam.inset = px || 0; applyInset(); }
export function zoomBy(k) { cam.zoom = Math.max(0.5, Math.min(1.7, cam.zoom * k)); }
new ResizeObserver(resize).observe(stageEl);
function updateCamera(dt) {
  const decoMode = mode === 'deco';
  const yw = !decoMode && yard; // yard games: pull back so the tree, the pool and the lawn all fit
  const gr = (decoMode ? (portrait ? 13.5 : 10.5) : yw ? (portrait ? 11.5 : 9) : (portrait ? 8.2 : 6.6)) * (yw ? Math.max(0.85, Math.min(1.15, cam.zoom)) : cam.zoom) * (cam.inset > 0 ? 1.12 : 1);
  const gp = decoMode ? 0.62 : yw ? 0.58 : 0.4;
  cam.r += (gr - cam.r) * Math.min(1, dt * (drag?.kind === 'pinch' ? 12 : 3));
  cam.pitch += (gp - cam.pitch) * Math.min(1, dt * 3);
  let gx = 0, gy = 0.45, gz = 0;
  if (!decoMode && pet) { const p = pet.root.position; gx = p.x * 0.85; gz = p.z * 0.85; gy = 0.55 * pet.scale + 0.15; }
  if (yw) { const U = shell.userData, f = yard.kind === 'orange' ? U.tree.position : yard.kind === 'pool' ? U.pool.position : { x: 0, z: 0.3 }, p = pet.root.position; gx = lerp(f.x, p.x, 0.35) * 0.8; gz = lerp(f.z, p.z, 0.35) * 0.8; gy = 0.55; }
  cam.tx += (gx - cam.tx) * Math.min(1, dt * 2.5); cam.ty += (gy - cam.ty) * Math.min(1, dt * 2.5); cam.tz += (gz - cam.tz) * Math.min(1, dt * 2.5);
  const cp = Math.cos(cam.pitch);
  camera.position.set(cam.tx + Math.sin(cam.yaw) * cp * cam.r, cam.ty + Math.sin(cam.pitch) * cam.r, cam.tz + Math.cos(cam.yaw) * cp * cam.r);
  camera.lookAt(cam.tx, cam.ty, cam.tz);
}

// ---------- world ----------
let shell = null, furn = new THREE.Group(), pet = null;
scene.add(furn);
function buildWorld() {
  LOOK.id = S.look;
  applyLookLights();
  if (shell) scene.remove(shell);
  shell = place === 'room' ? buildShell(RM) : buildYard(RM); scene.add(shell);
  rebuildFurniture();
  rebuildPet();
  wx.skyTex = null; applyTimeLight();
}
function rebuildFurniture() {
  scene.remove(furn); furn = new THREE.Group(); scene.add(furn);
  for (const it of curItems()) furn.add(makeFurniture(it));
  if (selected) selected = furn.children.find(f => f.userData.item.uid === selected.userData.item.uid) || null;
  markSelected();
  if (typeof applyTimeLight === 'function' && pet) applyTimeLight();
}
export function rebuildPet() {
  const keep = pet ? { x: pet.root.position.x, z: pet.root.position.z, ry: pet.root.rotation.y } : { x: 0.3, z: 0.7, ry: 0.4 };
  if (pet) scene.remove(pet.root);
  const p = G.pet;
  const week = p.week;
  const old = week > 364 ? Math.min(1, (week - 364) / 200) : 0;
  pet = buildPet(p.sp, p.breed, null, { coat: p.coat, eye: p.eye, g: growthOf(week), weight: p.hidden.weight, dirt: p.hidden.dirt, old, outfit: G.wardrobe.wearing, fur: p.hidden.fur });
  pet.root.position.set(keep.x, 0, keep.z); pet.root.rotation.y = keep.ry;
  scene.add(pet.root);
  ai = { mode: 'idle', t: 1.5, sit: 0, lie: 0, walk: 0, walkAmp: 0 };
  act = null;
  H0.onPet?.();
}

// ---------- particles ----------
function spriteTex(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const heartTex = spriteTex(x => {
  x.fillStyle = '#ff5f7e'; x.beginPath(); x.moveTo(32, 54);
  x.bezierCurveTo(4, 36, 6, 12, 22, 12); x.bezierCurveTo(28, 12, 32, 18, 32, 22);
  x.bezierCurveTo(32, 18, 36, 12, 42, 12); x.bezierCurveTo(58, 12, 60, 36, 32, 54); x.fill();
  x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.ellipse(22, 22, 5, 3, -0.6, 0, 7); x.fill();
});
const starTex = spriteTex(x => {
  x.fillStyle = '#ffd34d'; x.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 26, a = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  x.fill();
});
const zTex = spriteTex(x => { x.fillStyle = '#7a8cff'; x.font = 'bold 44px sans-serif'; x.textAlign = 'center'; x.fillText('z', 32, 46); });
const crumbTex = spriteTex(x => { x.fillStyle = '#b5743e'; x.beginPath(); x.arc(32, 32, 20, 0, 7); x.fill(); });
const parts = [];
function burst(pos, tex, n, spd = 1, size = 0.22, floaty = false) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.position.copy(pos);
    const sz = size * (0.7 + Math.random() * 0.6); s.scale.set(sz, sz, 1);
    const a = Math.random() * Math.PI * 2;
    s.userData = { v: floaty ? new THREE.Vector3(0.15, 0.5, 0) : new THREE.Vector3(Math.cos(a) * 0.9 * spd, (1.4 + Math.random() * 1.2) * spd, Math.sin(a) * 0.5 * spd), life: 1, sz, floaty };
    scene.add(s); parts.push(s);
  }
}

// ---------- sound & haptics ----------
let ac = null;
function audio() {
  if (G && G.settings && G.settings.sound === false) return null;
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
function tone(f0, f1, dur, type = 'sine', vol = 0.18) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), gN = a.createGain(), t = a.currentTime;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  gN.gain.setValueAtTime(0.0001, t); gN.gain.exponentialRampToValueAtTime(vol, t + 0.015); gN.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gN).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.12, freq = 900) {
  const a = audio(); if (!a) return;
  const len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), gN = a.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; gN.gain.value = vol;
  src.connect(f).connect(gN).connect(a.destination); src.start();
}
const sfx = {
  boop: () => tone(520, 880, 0.12, 'sine', 0.2),
  happy: () => { if (pet?.cat) { tone(700, 1100, 0.18, 'triangle', 0.12); setTimeout(() => tone(1000, 650, 0.25, 'triangle', 0.1), 150); } else { tone(600, 1250, 0.09, 'square', 0.06); setTimeout(() => tone(700, 1400, 0.09, 'square', 0.06), 110); } },
  chomp: () => noise(0.07, 0.25, 700),
  pop: () => tone(300, 900, 0.08, 'sine', 0.15),
  place: () => { tone(220, 160, 0.1, 'sine', 0.2); noise(0.05, 0.1, 400); },
  shutter: () => { noise(0.04, 0.3, 2500); setTimeout(() => noise(0.05, 0.2, 1800), 60); },
  purr: () => { for (let i = 0; i < 6; i++) setTimeout(() => noise(0.09, 0.05, 140), i * 110); }
};
function buzz(ms) { if (G && G.settings && G.settings.vibe === false) return; try { navigator.vibrate?.(ms); } catch (e) { /* not allowed */ } }

// ---------- pet brain ----------
let ai = { mode: 'idle', t: 1, sit: 0, lie: 0, walk: 0, walkAmp: 0 };
let dreamT = 0;
let act = null, happyT = 0, jumpT = 0, wagBoost = 0, callT = 0, mood = 0.4, blinkT = 2, attendT = 0;
const look = { x: 0, y: 0 };
const H = ROOM.half - 0.45;
function blocked(x, z, pad = 0.3) {
  if (Math.abs(x) > H || Math.abs(z) > H) return true;
  for (const o of shell?.userData.obstacles || []) if (Math.hypot(x - o.x, z - o.z) < o.r + pad) return true;
  for (const f of furn.children) {
    const d = f.userData.def; if (d.walk) continue;
    if (Math.hypot(x - f.position.x, z - f.position.z) < d.r + pad) return true;
  }
  return false;
}
// a free spot the player can actually see (not hidden behind the bottom buttons or off the edge)
const _pv = new THREE.Vector3();
function inView(x, z) { _pv.set(x, 0.1, z).project(camera); return Math.abs(_pv.x) < 0.82 && _pv.y > -0.45 && _pv.y < 0.75; }
function viewSpot(tries = 60) {
  for (let i = 0; i < tries; i++) { const s = freeSpot(1); if (s.x !== 0.3 || s.z !== 0.8) { if (inView(s.x, s.z)) return s; } }
  return { x: 0, z: -0.3 };
}
function freeSpot(tries = 30) {
  for (let i = 0; i < tries; i++) {
    const x = (Math.random() * 2 - 1) * H, z = lerp(-H * 0.6, H, Math.random());
    if (!blocked(x, z)) return { x, z };
  }
  return { x: 0.3, z: 0.8 };
}
function bedSpot() {
  const b = furn.children.find(f => f.userData.def.spot === 'sleep');
  return b ? { x: b.position.x, z: b.position.z } : null;
}
function goTo(x, z, then, speed = 1) { ai.mode = 'walk'; ai.goal = { x, z }; ai.then = then; ai.speed = speed; }
function gearAt(...ids) { return furn.children.find(f => ids.includes(f.userData.item?.type)); }
function near(f, d = 0.55) { // a spot just in front of a piece of furniture, facing it
  const y = f.rotation.y, r = f.userData.def.r;
  const x = f.position.x + Math.sin(y) * (r + d * 0.5), z = f.position.z + Math.cos(y) * (r + d * 0.5);
  return blocked(x, z, 0.1) ? freeSpot() : { x, z };
}
// using the pet supplies on its own
function useGear() {
  const P = pet, cat = P.cat, n = G.pet.needs;
  const opts = [];
  const fo = gearAt('fountain'); if (fo && n.thirst < 92 && !P.newborn) opts.push([fo, () => gearMeal(fo, 'water')]);
  const fe = gearAt('feeder'); if (fe && n.hunger < 85 && !P.newborn) opts.push([fe, () => gearMeal(fe, 'eat')]);
  const nm = gearAt('nosemat'); if (nm) opts.push([nm, () => { trick('sniff', 3.2); say('킁킁 간식 어딨지', 1800); n.bored = Math.min(100, n.bored + 6); }, true]);
  const rp = gearAt('rope'); if (rp && !cat) opts.push([rp, () => { trick('bow', 2.4); say('으르릉 놀자!', 1500); n.bored = Math.min(100, n.bored + 5); }, true]);
  const sc = gearAt('scratcher'); if (sc && cat) opts.push([sc, () => { trick('scratch', 2.6); say('박박박', 1400); n.bored = Math.min(100, n.bored + 5); }]);
  if (!opts.length) return false;
  const [f, then, on] = opts[Math.floor(Math.random() * opts.length)];
  const s = on ? { x: f.position.x, z: f.position.z } : near(f);
  goTo(s.x, s.z, () => { faceTo(Math.atan2(f.position.x - pet.root.position.x, f.position.z - pet.root.position.z), 1, 1); then(); }, 0.8);
  return true;
}
// walk up to the feeder or fountain and really eat or drink there (same nose-in-the-bowl motion as the bowl you give)
function gearSpot(f, kind) { // the tray of the feeder / the rim of the fountain bowl, toward the pet
  const y = f.rotation.y;
  if (kind === 'eat') return { x: f.position.x + Math.sin(y) * 0.2, z: f.position.z + Math.cos(y) * 0.2, y: 0.1 };
  const dx = pet.root.position.x - f.position.x, dz = pet.root.position.z - f.position.z, d = Math.hypot(dx, dz) || 1;
  return { x: f.position.x + dx / d * 0.14, z: f.position.z + dz / d * 0.14, y: 0.16 };
}
function gearMeal(f, kind) {
  if (act || !pet) return;
  const g = gearSpot(f, kind);
  ai.mode = 'busy';
  act = { kind, t: 0, gear: f, bx: g.x, bz: g.z, ty: g.y, food: 'gear' };
  if (kind === 'eat') { sfx.pop(); f.traverse(o => { if (o.material?.color?.getHex?.() === 0x7ad3a8) o.material.emissive?.setHex(0x2f9a62); }); say('딸깍, 밥 나왔다!', 1200); }
}
function wantsGear() { // hungry or thirsty and the machine is there: go now
  const n = G.pet.needs;
  if (pet.newborn || act) return false;
  const fo = gearAt('fountain'), fe = gearAt('feeder');
  const pick = fo && n.thirst < 70 ? [fo, 'water'] : fe && n.hunger < 70 ? [fe, 'eat'] : null;
  if (!pick) return false;
  const [f, kind] = pick, s = near(f, kind === 'eat' ? 0.9 : 0.8);
  goTo(s.x, s.z, () => gearMeal(f, kind), 0.9);
  return true;
}
// where poop lands: on the pad or in the litter box if there is one
function toiletSpot() {
  const t = gearAt('litter', 'pad'); if (!t) return null;
  const a = Math.random() * Math.PI * 2, rr = Math.random() * t.userData.def.r * 0.45;
  return { x: t.position.x + Math.cos(a) * rr, z: t.position.z + Math.sin(a) * rr, toilet: t.userData.item.type };
}
function think() {
  if (pet.newborn) { ai.mode = 'sleep'; ai.t = 5; return; }
  if (Math.random() < 0.6 && wantsGear()) return;
  if (Math.random() < 0.3 && rhythmTrick()) return;
  const r = Math.random();
  const bed = bedSpot();
  if (curWx().phase === 'night' && r < 0.7) { if (bed) goTo(bed.x, bed.z, () => { ai.mode = 'sleep'; ai.t = 12; }); else { ai.mode = 'sleep'; ai.t = 12; } return; }
  if (r < 0.1 && bed) goTo(bed.x, bed.z, () => { ai.mode = 'sleep'; ai.t = 6 + Math.random() * 4; const b = furn.children.find(f => f.userData.def.spot === 'sleep'); if (b) remember('spot', b.userData.item.type); });
  else if (r < 0.42) { const s = freeSpot(); goTo(s.x, s.z, () => { ai.mode = 'idle'; ai.t = 1 + Math.random() * 2; }); }
  else if (r < 0.52) { const s = freeSpot(); goTo(s.x, s.z, () => trick('sniff', 2.2), 0.55); }
  else if (r < 0.6 && useGear()) { /* went to play with or use a pet supply */ }
  else if (r < (place === 'yard' ? 0.7 : 0.63) && findCoin()) { /* sniffed out a coin */ }
  else if (r < 0.64) { ai.mode = 'sit'; ai.t = 2.5 + Math.random() * 2; }
  else if (r < 0.71) trick('yawn', 2);
  else if (r < 0.77) trick('stretch', 2.4);
  else if (r < 0.83) trick('scratch', 2);
  else if (r < 0.89) trick(pet.cat ? 'groom' : 'spin', 2);
  else if (r < 0.95) zoomies(4);
  else { ai.mode = 'idle'; ai.t = 2; }
}
function trick(name, dur) { ai.mode = 'trick'; ai.trick = name; ai.t = dur; ai.tt = 0;
  if (name === 'yawn') setTimeout(() => tone(500, 260, 0.6, 'sine', 0.05), 400);
  if (name === 'spin') say(pet.cat ? '' : '꼬리 잡을 거야!');
  if (name === 'belly') { say(pet.cat ? '골골골…' : '배 만져 줘!'); sfx.happy(); }
  if (name === 'bow') { sfx.happy(); }
}
function zoomies(n) {
  if (n <= 0) { ai.mode = 'idle'; ai.t = 1.5; say('헥헥…'); return; }
  const s = freeSpot(); goTo(s.x, s.z, () => zoomies(n - 1), 3.4);
  if (n === 4) { say(pet.cat ? '우다다다!' : '신난다!'); tone(800, 1200, 0.1, 'square', 0.05); }
}
function faceTo(yaw, dt, k = 6) {
  let d = yaw - pet.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
  const step = d * Math.min(1, dt * k);
  pet.root.rotation.y += step;
  if (Math.abs(d) > 0.35 && ai.mode !== 'walk' && ai.mode !== 'sleep') { ai.turn = 0.4; ai.walk += Math.abs(step) * 3.5; }
}
function camYawForPet() {
  return Math.atan2(camera.position.x - pet.root.position.x, camera.position.z - pet.root.position.z);
}

// ---------- interaction ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let drag = null, mode = 'care', selected = null, taps = [];
function setNdc(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
}
function hitPet() {
  const h = ray.intersectObject(pet.root, true)[0]; if (!h) return null;
  let o = h.object, part = 'body';
  while (o) { if (o.userData.part) { part = o.userData.part; break; } if (o === pet.root) break; o = o.parent; }
  return { part, point: h.point };
}
function hitFurniture() {
  const h = ray.intersectObjects(furn.children, true)[0];
  return h ? h.object.userData.furniture : null;
}
const touches = new Map();
const pinchDist = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
canvas.addEventListener('wheel', e => { e.preventDefault(); zoomBy(e.deltaY > 0 ? 1.08 : 1 / 1.08); }, { passive: false });
canvas.addEventListener('pointerdown', e => {
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size >= 2) { // two fingers: pinch to zoom the room
    if (drag?.kind === 'move') endDrag();
    drag = { kind: 'pinch', d0: pinchDist(), z0: cam.zoom };
    return;
  }
  audio(); setNdc(e);
  canvas.setPointerCapture?.(e.pointerId);
  look.x = ndc.x; look.y = ndc.y;
  if (fmOpen && mode !== 'deco') { // the furniture menu is up: drag moves the item, any other tap just closes it
    const f = hitFurniture();
    if (fmMove || f === selected) { drag = { kind: 'move', f: selected, moved: false }; buzz(6); return; }
    closeFm(); drag = { kind: 'none' }; return;
  }
  if (mode === 'deco') {
    const f = hitFurniture();
    if (f) { openFm(f, true); drag = { kind: 'move', f, moved: false }; sfx.pop(); buzz(8); return; }
    selected = null; markSelected(); closeFm();
  } else {
    if (yard && yardTap()) { drag = { kind: 'none' }; return; }
    const mk = hitMark();
    if (mk && !(act && (act.kind === 'bath' || act.kind === 'brush'))) { cleanMark(mk); return; }
    const h = hitPet();
    if (h && act && (act.kind === 'bath' || act.kind === 'brush')) { drag = { kind: 'rub', x: e.clientX, y: e.clientY }; rubAt(h.point); return; }
    if (h && (ai.mode === 'sleep' || pet.newborn) && !act) { // asleep: explain instead of waking
      drag = { kind: 'pet', x: e.clientX, y: e.clientY, part: h.part, acc: 0, asleep: true };
      say(pet.newborn ? '쿨쿨… (갓난아기는 하루 대부분 자요)' : '쿨쿨… 지금은 잘 시간이에요');
      H0.onHint?.(pet.newborn ? 'newborn' : 'sleep');
      return;
    }
    if (h) {
      drag = { kind: 'pet', x: e.clientX, y: e.clientY, part: h.part, acc: 0 };
      if (ai.mode === 'trick' && ai.trick === 'sulk') { ai.trick = null; ai.mode = 'idle'; ai.t = 2; happyT = 1.5; say('…헤헤, 다시 좋아'); }
      attendT = 3; if (ai.mode === 'walk' || ai.mode === 'sleep') { ai.mode = 'idle'; ai.t = 3; }
      if (h.part !== 'head') {
        const now = performance.now(); taps = taps.filter(x => now - x < 1500); taps.push(now);
        if (ai.mode === 'trick' && ai.trick === 'belly') { ai.t = Math.max(ai.t, 2.5); happyT = 1; buzz(8); burst(h.point, heartTex, 2, 0.7, 0.2); addMood(0.06); if (Math.random() < 0.4) pet.cat ? sfx.purr() : sfx.pop(); }
        else if (taps.length >= 3 && !pet.newborn) { taps = []; trick('belly', 4); buzz([10, 30, 10]); H0.onBelly?.(); }
        else { jumpT = 1; sfx.boop(); buzz(12); burst(h.point, starTex, 4, 0.8, 0.16); addMood(0.04); }
      }
      return;
    }
  }
  drag = { kind: 'orbit', x: e.clientX, y: e.clientY };
  if (mode === 'care' && !act) { // press and hold a piece of furniture: its menu pops up over it
    const f = hitFurniture();
    if (f) { drag.lp = { f, x: e.clientX, y: e.clientY, timer: setTimeout(() => { if (drag?.lp?.f === f) { openFm(f); drag = { kind: 'move', f, moved: false }; } }, 430) }; f.userData.press = 1; }
  }
});
canvas.addEventListener('pointermove', e => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (drag?.kind === 'pinch') { if (touches.size >= 2) cam.zoom = Math.max(0.5, Math.min(1.7, drag.z0 * drag.d0 / pinchDist())); return; }
  if (!pet) return;
  setNdc(e); look.x = ndc.x; look.y = ndc.y;
  if (!drag) return;
  if (drag.kind === 'orbit') {
    if (drag.lp && Math.hypot(e.clientX - drag.lp.x, e.clientY - drag.lp.y) > 12) { clearTimeout(drag.lp.timer); drag.lp.f.userData.press = 0; drag.lp.f.scale.setScalar(1); drag.lp = null; }
    cam.yaw = Math.max(-0.2, Math.min(1.75, cam.yaw - (e.clientX - drag.x) * 0.006));
    drag.x = e.clientX; drag.y = e.clientY;
  } else if (drag.kind === 'move') {
    const p = new THREE.Vector3();
    if (ray.ray.intersectPlane(floorPlane, p)) {
      const lim = ROOM.half - drag.f.userData.def.r * 0.6;
      const x = Math.round(Math.max(-lim, Math.min(lim, p.x)) * 4) / 4, z = Math.round(Math.max(-lim, Math.min(lim, p.z)) * 4) / 4;
      if (x !== drag.f.position.x || z !== drag.f.position.z) { drag.f.position.x = x; drag.f.position.z = z; drag.moved = true; buzz(3); }
    }
  } else if (drag.kind === 'rub') {
    const h = hitPet();
    if (h && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 12) { drag.x = e.clientX; drag.y = e.clientY; rubAt(h.point); }
  } else if (drag.kind === 'pet') {
    const h = hitPet();
    if (h && h.part === 'head') {
      drag.acc += Math.hypot(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY;
      happyT = Math.max(happyT, 0.6); wagBoost = 1; attendT = 3;
      if (drag.acc > 70) {
        drag.acc = 0; buzz(6); addMood(0.035); H0.onRub?.();
        burst(h.point.clone().add(new THREE.Vector3(0, 0.15, 0)), heartTex, 1, 0.6, 0.2);
        if (Math.random() < 0.25) pet.cat ? sfx.purr() : sfx.pop();
      }
    }
  }
});
function endDrag() {
  if (drag?.kind === 'move') {
    const it = drag.f.userData.item; it.x = drag.f.position.x; it.z = drag.f.position.z;
    if (drag.moved) { sfx.place(); burst(drag.f.position.clone().add(new THREE.Vector3(0, 0.1, 0)), starTex, 5, 0.6, 0.15); }
    persist();
    if (fmOpen) { fmMove = false; fm.classList.remove('moving'); }
  }
  if (drag?.lp) { clearTimeout(drag.lp.timer); drag.lp.f.userData.press = 0; drag.lp.f.scale.setScalar(1); }
  drag = null;
}
const liftPointer = e => { touches.delete(e.pointerId); if (drag?.kind === 'pinch') { if (touches.size < 2) drag = null; return; } endDrag(); };
canvas.addEventListener('pointerup', liftPointer); canvas.addEventListener('pointercancel', liftPointer);
canvas.addEventListener('pointerleave', () => { look.x *= 0.5; look.y *= 0.5; });

function addMood(v) {
  const before = mood;
  mood = Math.min(1, mood + v);
  if (before < 1 && mood >= 1) {
    burst(pet.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3, 0)), heartTex, 14, 1.2, 0.26);
    sfx.happy(); buzz([20, 40, 30]); say(pet.cat ? '고롱고롱~' : '헥헥 좋아!'); H0.onCare?.('pet'); autoShot();
    happyT = 2; mood = 0.55;
    if (!pet.newborn && !act) setTimeout(() => trick('belly', 4), 600);
  }
  H0.onMood?.(mood);
}
let sayTimer = 0;
function say(t, ms = 1700, asking = false) {
  const b = document.getElementById('bubble'); b.textContent = t; b.hidden = false;
  b.classList.toggle('ask', asking);
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(sayTimer); sayTimer = setTimeout(() => { b.hidden = true; b.classList.remove('ask'); }, ms);
}
// the pet asks for something; the bubble can be tapped
export function ask(t) { say(t, 6000, true); if (pet && !act && ai.mode !== 'sleep' && !pet.newborn) { attendT = 3; jumpT = 0.6; } sfx.boop(); }

// ---------- props ----------
function makeBowl() {
  const g = new THREE.Group();
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.26, 0), new THREE.Vector2(0.3, 0.13), new THREE.Vector2(0.27, 0.14), new THREE.Vector2(0.22, 0.04), new THREE.Vector2(0, 0.04)];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), mat(0xff7f7f, { gloss: true }));
  bowl.material.side = THREE.DoubleSide; bowl.castShadow = true; g.add(bowl);
  g.userData.kibble = [];
  for (let i = 0; i < 14; i++) {
    const k = ball(0xb5743e, 0.04, 0.03, 0.04, { lo: true });
    const a = Math.random() * Math.PI * 2, rr = Math.random() * 0.17;
    k.position.set(Math.cos(a) * rr, 0.07 + Math.random() * 0.03, Math.sin(a) * rr); k.userData.noOutline = true;
    g.add(k); g.userData.kibble.push(k);
  }
  g.scale.setScalar(Math.max(0.75, pet.scale));
  return g;
}
function makeBottle() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.26, 8, 20), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.6 }));
  const milk = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.18, 8, 16), mat(0xfffbf2)); milk.position.y = -0.04;
  const tip = ball(0xffc9a8, 0.05, 0.08, 0.05); tip.position.y = 0.24;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 24), mat(0x7fc8ff)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.16;
  g.add(b, milk, tip, ring); g.userData.milk = milk;
  return g;
}
function makeToyBall() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 28, 20), mat(0x7ad3a8, { gloss: true })); m.castShadow = true;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.014, 8, 32), mat(0xffffff)); band.userData.noOutline = true;
  m.add(band);
  return m;
}
let prop = null;
function clearProp() { if (prop) { scene.remove(prop); prop = null; } }

// ---------- actions ----------
function frontOf(dist) {
  const y = pet.root.rotation.y;
  return { x: pet.root.position.x + Math.sin(y) * dist, z: pet.root.position.z + Math.cos(y) * dist };
}
function feed() {
  if (act || mode !== 'care') return;
  audio(); ai.mode = 'busy';
  if (pet.newborn) { prop = makeBottle(); scene.add(prop); act = { kind: 'bottle', t: 0 }; }
  else {
    pet.root.rotation.y = camYawForPet() + 0.9;
    prop = makeBowl(); scene.add(prop); act = { kind: 'eat', t: 0, eaten: 0 };
  }
  sfx.pop();
}
function callName() {
  if (mode !== 'care') return;
  audio(); sfx.happy(); buzz(15);
  say(pet.newborn ? '(쿨쿨… 귀만 쫑긋)' : (G.pet.name + '!  ' + (pet.cat ? '냥?' : '멍!')));
  addMood(0.05);
  if (pet.newborn || act) { callT = 1.4; return; }
  // run toward the camera side of the room, then hop
  const cx = camera.position.x, cz = camera.position.z;
  const d = Math.hypot(cx, cz) || 1;
  let tx = cx / d * 1.4, tz = cz / d * 1.4;
  if (blocked(tx, tz)) { const s = freeSpot(); tx = s.x; tz = s.z; }
  goTo(tx, tz, () => { trick('bow', 1.8); callT = 1.4; attendT = 3; }, 2.2);
}
function throwBall() {
  if (act || mode !== 'care') return;
  audio();
  if (pet.newborn) { say('아직 너무 아기예요'); return; }
  const s = freeSpot();
  const from = pet.root.position.clone();
  prop = makeToyBall(); scene.add(prop);
  act = { kind: 'ball', t: 0, from, to: s, home: { x: from.x, z: from.z } };
  ai.mode = 'busy'; sfx.pop(); buzz(8);
}
// ---------- eating and drinking, done like a real pet ----------
// the bowl stays where it lands; the pet lowers its front, reaches the bowl with its muzzle (we nudge the body so the
// nose really goes in), takes bites only with its nose in the food, sometimes lifts its head to chew, then licks its lips.
// drinking: muzzle at the water, tongue lapping fast, ripples, the level drops only while it laps.
const _mz = new THREE.Vector3();
function feedStep(dt, kind) {
  const P = pet, a = act;
  if (a.phase === undefined) {
    if (a.bx === undefined) { const fp = frontOf(0.55 * P.scale + 0.3); a.bx = fp.x; a.bz = fp.z; }
    const fit = P.feedFit || {}; // how far it had to reach last time, so the next meal goes straight in
    a.phase = 'drop'; a.dip = 0; a.extra = fit.extra || 0; a.lower = fit.lower || 0; a.neck = fit.neck || 0; a.bites = 0; a.lap = 0; a.next = 0.35; a.chewT = 0;
    a.food = a.food || (kind === 'water' ? 'water' : 'feed');
  }
  const surf = kind === 'water' ? 0.1 : 0.09; // height of food / water surface
  const S = Math.max(0.75, P.scale);
  if (a.phase === 'drop') {
    const k = Math.min(1, a.t / 0.45);
    if (a.gear) { a.phase = 'sniff'; a.t0 = a.t; return 0; } // eating at the feeder / drinking at the fountain: nothing to drop
    prop.position.set(a.bx, (1 - k) * (1 - k) * 1.2, a.bz);
    faceTo(Math.atan2(a.bx - P.root.position.x, a.bz - P.root.position.z), dt, 6);
    if (k >= 1) { a.phase = 'sniff'; a.t0 = a.t; sfx.place(); buzz(6); }
    return 0;
  }
  faceTo(Math.atan2(a.bx - P.root.position.x, a.bz - P.root.position.z), dt, 4);
  const since = a.t - a.t0;
  if (a.phase === 'sniff') { a.dipGoal = 0.55; if (since > 0.5) { a.phase = 'in'; a.t0 = a.t; } }
  else if (a.phase === 'in') {
    a.dipGoal = 1;
    if (a.near) {
      if (kind === 'eat') {
        a.next -= dt;
        if (a.next <= 0) { // one bite: two pieces of kibble go
          a.next = 0.42 + Math.random() * 0.2; a.chewT = 0.35;
          if (!a.gear) for (let i = 0; i < 2; i++) { const k = prop.userData.kibble.find(x => x.visible); if (k) k.visible = false; }
          a.bites++; sfx.chomp(); buzz(5);
          burst(new THREE.Vector3(a.bx, (a.ty ?? 0.09 * S) + 0.04, a.bz), crumbTex, 2, 0.35, 0.05);
          if (a.gear ? a.bites >= 6 : !prop.userData.kibble.some(x => x.visible)) { a.phase = 'lick'; a.t0 = a.t; }
          else if (a.bites % 3 === 0 && Math.random() < 0.45) { a.phase = 'chew'; a.t0 = a.t; }
        }
      } else {
        a.lap += dt;
        if (!a.gear) { const w = prop.userData.water; w.scale.setScalar(Math.max(0.35, 1 - a.lap / 4.5)); w.position.y = 0.1 - Math.min(0.05, a.lap / 4.5 * 0.05); }
        if (Math.floor(a.lap * 5) !== a.last) { a.last = Math.floor(a.lap * 5); tone(1100 + Math.random() * 300, 650, 0.035, 'sine', 0.045); if (Math.random() < 0.3) burst(new THREE.Vector3(a.bx, (a.ty ?? 0.1 * S) + 0.04, a.bz), dropTex, 1, 0.3, 0.04); }
        if (a.lap > 3.2) { a.phase = 'lick'; a.t0 = a.t; }
        else if (a.lap > 1.6 && !a.paused) { a.paused = true; a.phase = 'chew'; a.t0 = a.t; } // lift the head once, look around
      }
    }
  }
  else if (a.phase === 'chew') { a.dipGoal = 0.2; a.chewT = 0.4; if (since > (kind === 'water' ? 0.7 : 0.9)) { a.phase = 'in'; a.t0 = a.t; } }
  else if (a.phase === 'lick') {
    a.dipGoal = 0;
    if (a.gear && !a.done) { P.feedFit = { extra: a.extra, lower: a.lower, neck: a.neck }; a.done = true; happyT = 1;
      const n = G.pet.needs; if (kind === 'water') n.thirst = Math.min(100, n.thirst + 30); else n.hunger = Math.min(100, n.hunger + 25);
      say(kind === 'water' ? '급수기 물 시원해!' : P.cat ? '배식기 밥 맛있다냥' : '배식기 밥 맛있어!', 1800); persist(); H0.onGearUse?.(kind);
    }
    if (a.gear && since > 1.1) { act = null; ai.mode = 'idle'; ai.t = 1.5; P.tongue.visible = false; if (P.head.userData.base) P.head.position.copy(P.head.userData.base); return 0; }
    if (!a.done) { P.feedFit = { extra: a.extra, lower: a.lower, neck: a.neck }; a.done = true; happyT = 1.4; addMood(kind === 'water' ? 0.06 : 0.12); H0.onCare?.(a.food); sfx.happy(); say(kind === 'water' ? '시원해!' : P.cat ? '냠냠 다 먹었다냥' : '냠냠 다 먹었어!'); if (kind === 'eat') burst(P.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3, 0)), heartTex, 6, 1, 0.22); }
    if (since > 1.1) {
      const out = Math.min(1, (since - 1.1) / 0.5);
      prop.position.y = out * 1.5; prop.scale.setScalar(Math.max(0.01, 1 - out) * S);
      if (out >= 1) { clearProp(); act = null; ai.mode = 'idle'; ai.t = 1.5; P.tongue.visible = false; if (P.head.userData.base) P.head.position.copy(P.head.userData.base); return 0; }
    }
  }
  a.dip += ((a.dipGoal ?? 0) - a.dip) * Math.min(1, dt * 6);
  a.chewT = Math.max(0, a.chewT - dt);
  return 0;
}
// applied after the normal pose each frame: lower the front, counter the legs so paws stay planted, aim the muzzle at the bowl
function feedPose(dt, t) {
  const P = pet, a = act; if (!a || a.dip === undefined || !P.mouthLocal) return;
  const d = a.dip, kind = a.kind, S = Math.max(0.75, P.scale);
  // front end down: body pitches, front legs fold a little (elbows), back legs stay straight
  const reach = 0.3 + 0.18 * Math.max(0, a.lower || 0);
  P.body.rotation.x += reach * d;
  P.body.position.y -= (0.05 + 0.06 * (a.lower || 0)) * d * P.scale;
  P.legs.forEach((l, i) => { l.rotation.x -= reach * d * (i < 2 ? 1.15 : 0.9); });
  // neck stretches down and forward toward the bowl (the chibi neck is hidden in fur)
  if (!P.head.userData.base) P.head.userData.base = P.head.position.clone();
  const hb = P.head.userData.base, nk = (a.neck || 0) * d;
  P.head.position.set(hb.x, hb.y - 0.3 * nk, hb.z + 0.12 * nk);
  const chew = a.chewT > 0 ? Math.sin(t * 22) * 0.05 : 0;
  const lapping = kind === 'water' && a.phase === 'in' && a.near;
  const bob = lapping ? Math.sin(t * 26) * 0.035 : 0;
  P.head.rotation.x = 0.95 * d + a.extra * d + chew + bob;
  P.head.rotation.y *= (1 - d); P.head.rotation.z *= (1 - d);
  // tongue: laps water, licks lips at the end
  if (P.tongue) {
    const lick = a.phase === 'lick' && (t * 3) % 1 < 0.5;
    P.tongue.visible = lapping || lick;
    if (P.tongue.visible) { const k = lapping ? 0.5 + 0.5 * Math.sin(t * 26) : 0.6; P.tongue.position.copy(P.tongue.userData.base); P.tongue.position.z += P.dims.headR * 0.12 * k; P.tongue.position.y -= P.dims.headR * 0.05 * k; P.tongue.rotation.x = lapping ? 1.2 : 0.2; }
  }
  // aim: where is the muzzle now, and where is the food?
  P.root.updateMatrixWorld(true);
  P.head.localToWorld(_mz.copy(P.mouthLocal));
  const tx = a.bx, tz = a.bz, ty = a.ty ?? (kind === 'water' ? 0.1 : 0.09) * S;
  if (d > 0.5 && (a.phase === 'in' || a.phase === 'sniff')) {
    const k = Math.min(1, dt * 5);
    P.root.position.x += (tx - _mz.x) * k; P.root.position.z += (tz - _mz.z) * k; // step closer or back
    if (a.phase === 'in') { // reach down until the nose is in: head first, then crouch the front
      a.extra = Math.max(-0.3, Math.min(0.75, a.extra + (_mz.y - ty) * dt * 16));
      if (a.extra >= 0.6) a.lower = Math.min(1, (a.lower || 0) + (_mz.y - ty) * dt * 12);
      if ((a.lower || 0) >= 0.8) a.neck = Math.max(0, Math.min(1, (a.neck || 0) + (_mz.y - ty) * dt * 14));
    }
  }
  a.near = Math.hypot(tx - _mz.x, tz - _mz.z) < 0.1 * S && _mz.y - ty < 0.06 * S; // nose is down in the food
}
function updateAct(dt) {
  if (act.kind === 'yard') return yardStep(dt);
  act.t += dt;
  if (['water', 'snack', 'bath', 'brush'].includes(act.kind)) { act.t -= 0; return updateCare(dt); }
  const P = pet, root = P.root;
  if (act.kind === 'eat') return feedStep(dt, 'eat');
  if (act.kind === 'bottle') {
    const hp = P.head.getWorldPosition(new THREE.Vector3());
    const fp = frontOf(0.35);
    const k = Math.min(1, act.t / 0.6);
    prop.position.set(lerp(fp.x + 0.8, fp.x, k), hp.y + 0.05, lerp(fp.z + 0.4, fp.z, k));
    prop.rotation.z = lerp(0, 1.1, k); prop.rotation.y = P.root.rotation.y;
    if (act.t > 0.6 && act.t < 3) {
      prop.userData.milk.scale.y = Math.max(0.1, 1 - (act.t - 0.6) / 2.4);
      if (Math.floor(act.t * 3) !== act.last) { act.last = Math.floor(act.t * 3); tone(220, 180, 0.06, 'sine', 0.08); }
    }
    if (act.t >= 3 && !act.done) { act.done = true; addMood(0.12); H0.onCare?.(act.food || 'feed'); happyT = 1; say('꺼억~ (트림)'); burst(hp.clone().add(new THREE.Vector3(0, 0.25, 0)), heartTex, 5, 0.8, 0.2); }
    if (act.t > 3.6) { clearProp(); act = null; ai.mode = 'sleep'; ai.t = 5; }
    return 0;
  }
  if (act.kind === 'ball') {
    const T = act.t;
    if (T < 0.9) {
      const k = T / 0.9;
      prop.position.set(lerp(act.from.x, act.to.x, k), 0.12 + Math.sin(k * Math.PI) * 1.6, lerp(act.from.z, act.to.z, k));
      faceTo(Math.atan2(prop.position.x - root.position.x, prop.position.z - root.position.z), dt, 8);
      if (T + dt >= 0.9) { tone(180, 120, 0.08, 'sine', 0.15); buzz(8); }
      return 0;
    }
    if (!act.phase) {
      act.phase = 'fetch'; ai.mode = 'walk'; ai.goal = { x: act.to.x, z: act.to.z }; ai.speed = 2.6;
      ai.then = () => { act.phase = 'return'; sfx.pop(); buzz(10); ai.mode = 'walk'; ai.goal = act.home; ai.speed = 2.2; ai.then = () => { act.phase = 'drop'; act.dropT = act.t; ai.mode = 'busy'; }; };
    }
    if (act.phase === 'return') {
      prop.position.copy(P.head.localToWorld(new THREE.Vector3(0, -P.dims.headR * 0.45, P.dims.headR * 1.05)));
    }
    if (act.phase === 'drop') {
      faceTo(camYawForPet(), dt, 6);
      if (!act.done) { act.done = true; happyT = 1.5; jumpT = 1; addMood(0.15); H0.onCare?.('play'); sfx.happy(); say(P.cat ? '또 던져 줘냥!' : '또 던져 줘!'); burst(P.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3, 0)), heartTex, 8, 1, 0.22); const fp = frontOf(0.6); prop.position.set(fp.x, 0.12, fp.z); }
      if (act.t - act.dropT > 1.6) { clearProp(); act = null; ai.mode = 'idle'; ai.t = 2; }
    }
    return 0;
  }
  return 0;
}

// ---------- 마당 놀이: four tap games played in the yard ----------
// 귤 따기 (shake the tree, grab falling tangerines), 물놀이 (splash in the pool, chase the duck),
// 보물찾기 (dig up mounds for treasure), 원반 (throw a disc, tap the ring for a perfect catch)
const leafTex = spriteTex(x => { x.fillStyle = '#5fb86a'; x.beginPath(); x.ellipse(32, 32, 24, 11, 0.6, 0, 7); x.fill(); x.strokeStyle = '#3f8f4a'; x.lineWidth = 3; x.beginPath(); x.moveTo(14, 44); x.lineTo(50, 20); x.stroke(); });
const splashTex = spriteTex(x => { const g = x.createRadialGradient(26, 24, 2, 32, 32, 28); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#bfeaff'); g.addColorStop(1, 'rgba(120,200,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); });
const dirtTex = spriteTex(x => { x.fillStyle = '#9b6b45'; x.beginPath(); x.arc(30, 34, 18, 0, 7); x.fill(); x.fillStyle = '#7a4f30'; x.beginPath(); x.arc(40, 24, 9, 0, 7); x.fill(); });
const coinTex = spriteTex(x => { x.fillStyle = '#ffc93c'; x.beginPath(); x.arc(32, 32, 24, 0, 7); x.fill(); x.strokeStyle = '#d99a10'; x.lineWidth = 4; x.beginPath(); x.arc(32, 32, 21, 0, 7); x.stroke(); x.fillStyle = '#fff1b0'; x.beginPath(); x.arc(25, 25, 8, 0, 7); x.fill(); });
const ringTex = spriteTex(x => { x.strokeStyle = '#ffffff'; x.lineWidth = 6; x.beginPath(); x.arc(32, 32, 26, 0, 7); x.stroke(); x.strokeStyle = '#ff7f60'; x.lineWidth = 3; x.beginPath(); x.arc(32, 32, 26, 0, 7); x.stroke(); });
const yfx = {
  hit: k => { tone(480 + k * 70, 980 + k * 90, 0.07, 'square', 0.055); noise(0.04, 0.1, 1800); },
  thud: () => { tone(150, 55, 0.14, 'sine', 0.32); noise(0.08, 0.22, 280); },
  rustle: () => { noise(0.16, 0.14, 2400); noise(0.1, 0.1, 900); },
  splash: () => { noise(0.2, 0.2, 1300); setTimeout(() => noise(0.12, 0.12, 3200), 40); },
  squeak: () => { tone(1400, 1950, 0.06, 'square', 0.05); setTimeout(() => tone(1950, 1300, 0.07, 'square', 0.05), 70); },
  whoosh: () => { noise(0.3, 0.09, 700); tone(500, 300, 0.3, 'sine', 0.03); },
  win: () => [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => tone(f, f * 1.02, 0.13, 'triangle', 0.09), i * 85)),
  perfect: () => { [880, 1320, 1760].forEach((f, i) => setTimeout(() => tone(f, f * 1.05, 0.1, 'square', 0.05), i * 60)); noise(0.06, 0.15, 3000); }
};
export const YARD_GAMES = { orange: 15, pool: 15, dig: 35, disc: 45 };
let yard = null, yhud = null, ypop = null;
function yHudEl() {
  if (yhud) return;
  yhud = document.createElement('div'); yhud.className = 'yhud'; yhud.hidden = true;
  yhud.innerHTML = '<b class="yh-t"></b><span class="yh-s"></span><button class="yh-x" aria-label="그만하기">그만</button>';
  stageEl.appendChild(yhud);
  yhud.querySelector('.yh-x').onclick = e => { e.stopPropagation(); if (yard) endYard(true); };
  ypop = document.createElement('div'); ypop.className = 'ypop'; stageEl.appendChild(ypop);
}
function yPop(text, big) { // a word that bursts over the yard: 퍼펙트!, 공중 캐치!, 콤보
  if (!ypop) return;
  const el = document.createElement('i'); el.textContent = text; if (big) el.className = 'big';
  ypop.appendChild(el); setTimeout(() => el.remove(), 900);
}
const YNAME = { orange: '🍊 귤 따기', pool: '💦 물놀이', dig: '🌼 보물찾기', disc: '🥏 원반 던지기' };
function yHud() {
  if (!yhud || !yard) return;
  const left = Math.max(0, Math.ceil(YARD_GAMES[yard.kind] - yard.t));
  const s = yard.kind === 'orange' ? `🍊 ${yard.score}${yard.gold ? ` · 황금귤 ${yard.gold}` : ''}` : yard.kind === 'pool' ? `🦆 ${yard.score} · 첨벙 ${yard.bonus}` : yard.kind === 'dig' ? `보물 ${yard.score}/3` : `잡기 ${yard.score}/5${yard.perfect ? ` · 퍼펙트 ${yard.perfect}` : ''}`;
  yhud.querySelector('.yh-t').textContent = YNAME[yard.kind];
  yhud.querySelector('.yh-s').textContent = yard.kind === 'dig' || yard.kind === 'disc' ? s : `${s} · ${left}초`;
}
// where something sits on the screen, for generous finger-sized hit tests
const _sp = new THREE.Vector3();
function screenDist(pos) { _sp.copy(pos).project(camera); const r = canvas.getBoundingClientRect(), a = r.width / r.height; return Math.hypot((_sp.x - ndc.x) * a, _sp.y - ndc.y); }
function yMesh(m) { m.traverse(o => { o.castShadow = true; }); scene.add(m); yard.objs.push(m); return m; }
function yDrop(m) { scene.remove(m); yard.objs = yard.objs.filter(x => x !== m); }
export function yardPlay(kind) {
  if (place !== 'yard' || act || !pet || pet.newborn || mode !== 'care' || !YARD_GAMES[kind]) return false;
  yHudEl(); audio();
  const U = shell.userData;
  yard = { kind, t: 0, score: 0, bonus: 0, gold: 0, perfect: 0, combo: 0, lastHit: -9, objs: [], items: [], finds: [], cool: 0 };
  act = { kind: 'yard' }; closeFm(); selected = null; clearProp();
  yhud.hidden = false; yHud(); buzz([10, 30, 10]); sfx.happy();
  if (kind === 'orange') { goTo(1.2, -0.9, () => { ai.mode = 'busy'; }, 2.4); say(pet.cat ? '귤 떨어지면 내가 잡을 거다냥!' : '나무를 흔들어 줘! 귤 주울게!', 2600); }
  if (kind === 'pool') {
    const P0 = U.pool.position, PR = U.poolR || 0.62; goTo(P0.x - PR - 0.42, P0.z - 0.2, () => {
      ai.mode = 'busy'; jumpT = 1;
      setTimeout(() => { if (!yard) return; pet.root.position.set(P0.x - 0.1, 0, P0.z); ai.mode = 'busy'; ai.then = null; yard.inPool = true; yfx.splash(); buzz(25); burst(new THREE.Vector3(P0.x, 0.3, P0.z), splashTex, 16, 1.2, 0.18); say(pet.cat ? '물이다냥… 그래도 좋아!' : '첨벙첨벙!'); }, 260);
    }, 2.6);
  }
  if (kind === 'dig') {
    for (let i = 0; i < 3; i++) {
      let s = null; for (let k = 0; k < 60 && !s; k++) { const c = viewSpot(); if (!yard.objs.some(o => Math.hypot(o.position.x - c.x, o.position.z - c.z) < 0.9)) s = c; }
      s = s || freeSpot();
      const g = new THREE.Group(); g.position.set(s.x, 0, s.z);
      const mound = ball(0x9b6b45, 0.24, 0.1, 0.22); mound.position.y = 0.02; g.add(mound);
      for (let j = 0; j < 5; j++) { const c = ball(0x7a4f30, 0.04, 0.03, 0.04, { lo: true }); const a = j / 5 * Math.PI * 2; c.position.set(Math.cos(a) * 0.22, 0.02, Math.sin(a) * 0.2); g.add(c); }
      const sprout = ball(0x6cc070, 0.05, 0.08, 0.02); sprout.position.set(0.02, 0.14, 0); sprout.rotation.z = 0.4; g.add(sprout);
      g.userData = { mound: true, hp: 4, i }; yMesh(g);
    }
    say(pet.cat ? '킁킁… 여기 뭐가 묻혀 있다냥' : '킁킁… 뭔가 묻혀 있어! 흙더미를 눌러 줘', 2800); trick('sniff', 2);
  }
  if (kind === 'disc') { yard.throws = 0; say(pet.cat ? '던져 봐라냥!' : '던져 줘! 던져 줘!', 2400); faceTo(camYawForPet(), 1, 1); trick('bow', 1.2); }
  H0.onYard?.('start', kind);
  return true;
}
function yardTap() { // returns true when the tap was used by the game
  if (!yard || yard.over) return false;
  const U = shell.userData, T = yard.t;
  if (yard.kind === 'orange') {
    // grab a tangerine: the closest one near the finger (in the air counts double)
    let best = null, bd = 0.11;
    for (const o of yard.objs) if (o.userData.fruit && !o.userData.got) { const d = screenDist(o.position); if (d < bd) { bd = d; best = o; } }
    if (best) {
      const air = !best.userData.ground;
      yard.combo = T - yard.lastHit < 1.3 ? yard.combo + 1 : 1; yard.lastHit = T;
      const gain = (best.userData.gold ? 5 : 1) * (air ? 2 : 1);
      yard.score += gain; if (best.userData.gold) yard.gold++;
      yfx.hit(Math.min(8, yard.combo)); buzz(air ? [12, 20, 12] : 12);
      burst(best.position.clone(), coinTex, best.userData.gold ? 8 : 3, 0.9, 0.14); burst(best.position.clone(), starTex, air ? 5 : 2, 0.8, 0.14);
      if (best.userData.gold) yPop('황금귤! +5', true); else if (air) yPop('공중 캐치! ×2'); else if (yard.combo >= 3) yPop(`${yard.combo} 콤보`);
      best.userData.got = 0.001; yHud(); return true;
    }
    // shake the tree
    const tp = U.tree.position, canopy = new THREE.Vector3(tp.x, 1.45, tp.z);
    if (ray.intersectObject(U.tree, true).length || screenDist(canopy) < 0.2) {
      if (yard.cool > 0) return true;
      yard.cool = 0.16; U.tree.userData.shake = 1;
      yfx.rustle(); buzz(8);
      burst(canopy.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.2, 0.3)), leafTex, 3, 0.7, 0.16);
      if (yard.objs.filter(o => o.userData.fruit && !o.userData.got).length < 14) {
        const gold = Math.random() < 0.09;
        const f = ball(gold ? 0xffd34d : 0xff9a1f, 0.085, 0.075, 0.085, gold ? { gloss: true, metal: true } : { gloss: true });
        const lf = ball(0x4f9e5f, 0.04, 0.012, 0.025); lf.position.set(0.02, 0.075, 0); f.add(lf);
        f.position.set(tp.x + (Math.random() - 0.5) * 1.0, 1.5 + Math.random() * 0.4, tp.z + 0.2 + Math.random() * 0.5);
        f.userData = { fruit: true, gold, v: new THREE.Vector3((Math.random() - 0.6) * 1.4, 0.6 + Math.random() * 0.8, 0.5 + Math.random() * 1.2), ground: false };
        yMesh(f);
      }
      return true;
    }
    return false;
  }
  if (yard.kind === 'pool') {
    if (!yard.inPool) return false;
    const duck = U.duck, dw = duck.getWorldPosition(new THREE.Vector3());
    if (screenDist(dw) < 0.12 && !yard.duckHop) {
      yfx.squeak(); buzz(10);
      const a = Math.random() * Math.PI * 2, r = 0.15 + Math.random() * 0.3;
      yard.duckHop = { t: 0, from: duck.position.clone(), to: new THREE.Vector3(Math.cos(a) * r * 1.6, U.waterY + 0.04, Math.sin(a) * r * 1.6) };
      return true;
    }
    const h = ray.intersectObject(U.water, false)[0];
    if (h) {
      yard.combo = T - yard.lastHit < 0.9 ? yard.combo + 1 : 1; yard.lastHit = T;
      if (yard.bonus < 20) yard.bonus++;
      yfx.splash(); buzz(8); burst(h.point.clone().add(new THREE.Vector3(0, 0.05, 0)), splashTex, 7, 0.9, 0.16);
      jumpT = Math.max(jumpT, 0.5); happyT = 1; attendT = 2;
      if (yard.combo >= 5 && yard.combo % 5 === 0) yPop(`첨벙 ${yard.combo}!`);
      yHud(); return true;
    }
    return false;
  }
  if (yard.kind === 'dig') {
    let best = null, bd = 0.16;
    for (const o of yard.objs) if (o.userData.mound && o.userData.hp > 0) { const d = screenDist(o.position); if (d < bd) { bd = d; best = o; } }
    if (!best) return false;
    const p = pet.root.position, d = Math.hypot(p.x - best.position.x, p.z - best.position.z);
    if (yard.digAt !== best || d > 0.5) {
      yard.digAt = best; const fx = best.position.x, fz = best.position.z;
      const away = Math.atan2(camera.position.x - fx, camera.position.z - fz);
      goTo(fx + Math.sin(away) * 0.3, fz + Math.cos(away) * 0.3, () => { ai.mode = 'busy'; if (yard && yard.digAt === best) { faceTo(Math.atan2(fx - pet.root.position.x, fz - pet.root.position.z), 1, 1); say(pet.cat ? '파자냥!' : '여기 파면 돼? 눌러 줘!'); } }, 2.4);
      buzz(6); sfx.pop(); return true;
    }
    if (ai.mode === 'walk') return true;
    best.userData.hp--; yfx.thud(); buzz([18, 20, 10]);
    burst(best.position.clone().add(new THREE.Vector3(0, 0.15, 0)), dirtTex, 7, 1.0, 0.15);
    best.scale.set(1 + (4 - best.userData.hp) * 0.08, Math.max(0.35, best.userData.hp / 4), 1 + (4 - best.userData.hp) * 0.08);
    jumpT = Math.max(jumpT, 0.6); ai.walk += 2.5; // paws scrabble
    if (best.userData.hp <= 0) digTreasure(best);
    return true;
  }
  if (yard.kind === 'disc') {
    const D = yard.disc;
    if (D && !D.done) { // timing tap while the disc flies: inside the ring window = perfect
      if (D.tap == null) { D.tap = T - D.t0; buzz(8); }
      return true;
    }
    if (yard.throws >= 5 || (D && !D.caught && D.done && !D.fetched)) return true;
    const p = new THREE.Vector3(); if (!ray.ray.intersectPlane(floorPlane, p)) return false;
    const lim = H - 0.2; p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim * 0.7, Math.min(lim, p.z));
    const from = pet.root.position.clone(); if (Math.hypot(p.x - from.x, p.z - from.z) < 1.0) { const a = Math.atan2(p.x - from.x, p.z - from.z) || 0; p.x = Math.max(-lim, Math.min(lim, from.x + Math.sin(a) * 1.6)); p.z = Math.max(-lim * 0.7, Math.min(lim, from.z + Math.cos(a) * 1.6)); }
    for (let k = 0; k < 20 && blocked(p.x, p.z, 0.2); k++) { p.x *= 0.88; p.z = p.z * 0.88 + 0.05; } // never into the tree or the pool
    if (yard.discMesh) yDrop(yard.discMesh);
    const disc = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.035, 28), mat(0xff6f91, { gloss: true })); disc.add(top);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 28), mat(0xffffff)); rim.rotation.x = Math.PI / 2; disc.add(rim);
    yard.discMesh = yMesh(disc);
    const dist = Math.hypot(p.x - from.x, p.z - from.z), dur = 1.0 + dist * 0.3;
    yard.disc = { from: new THREE.Vector3(from.x, 0.5, from.z), to: p.clone(), t0: T, dur, tap: null, done: false };
    const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, transparent: true, depthWrite: false, opacity: 0 })); ring.position.set(p.x, 0.62, p.z); yMesh(ring); yard.disc.ring = ring;
    yard.throws++; yfx.whoosh(); buzz(10);
    goTo(p.x, p.z, null, 4.4); ai.v = 1.6; pet.root.rotation.y = Math.atan2(p.x - from.x, p.z - from.z); yHud(); // off like a shot
    return true;
  }
  return false;
}
function digTreasure(m) {
  const r = Math.random(), i = yard.finds.length;
  let f;
  if (r < 0.08) f = { kind: 'store', id: ['tangerine', 'teddy', 'plant'][Math.floor(Math.random() * 3)], n: 1 };
  else if (r < 0.2) f = { kind: 'bag', id: 'snack', n: 2 };
  else if (r < 0.3) f = { kind: 'bag', id: 'shampoo', n: 2 };
  else if (r < 0.38) f = { kind: 'bag', id: 'toyball', n: 1 };
  else f = { kind: 'coin', n: 15 + Math.floor(Math.random() * 5) * 5 };
  yard.finds.push(f); yard.score++;
  const pos = m.position.clone().add(new THREE.Vector3(0, 0.3, 0));
  yfx.win(); buzz([20, 40, 20, 40, 30]);
  burst(pos, f.kind === 'coin' ? coinTex : starTex, 12, 1.3, 0.18); burst(pos, dirtTex, 6, 1.1, 0.14);
  const prize = f.kind === 'coin' ? (() => { const g = new THREE.Group(); for (let k = 0; k < 5; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 18), mat(0xffc93c, { metal: true, gloss: true })); c.position.set((k % 3 - 1) * 0.06, k * 0.025, (k % 2) * 0.04); g.add(c); } return g; })()
    : f.kind === 'store' ? (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), mat(0xff8fb1)); g.add(b); const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.05), mat(0xffffff)); r1.position.y = 0.02; g.add(r1); const bw = ball(0xffffff, 0.06, 0.04, 0.03); bw.position.y = 0.13; g.add(bw); return g; })()
      : ball(f.id === 'snack' ? 0xffb347 : f.id === 'shampoo' ? 0x9fd4ff : 0xff6f6f, 0.1, 0.1, 0.1, { gloss: true });
  prize.position.copy(m.position); prize.userData = { prize: true, t: 0 }; yMesh(prize);
  const txt = f.kind === 'coin' ? `${f.n}코인` : f.kind === 'store' ? '선물 상자' : f.id === 'snack' ? '간식' : f.id === 'shampoo' ? '샴푸' : '새 공';
  yPop(`${txt} 발견!`, true); happyT = 2; say(f.kind === 'store' ? '우와, 상자다!' : '찾았다!');
  m.userData.mound = false; setTimeout(() => { if (yard && yard.objs.includes(m)) yDrop(m); }, 400);
  if (yard.score >= 3) setTimeout(() => yard && endYard(), 1600);
}
function yardStep(dt) {
  const Y = yard; if (!Y) { act = null; return 0; }
  Y.t += dt; Y.cool = Math.max(0, Y.cool - dt);
  const U = shell.userData;
  if (U.tree?.userData.shake) { const s = U.tree.userData.shake = Math.max(0, U.tree.userData.shake - dt * 3.5); U.tree.rotation.z = Math.sin(Y.t * 40) * 0.05 * s; U.tree.rotation.x = Math.cos(Y.t * 33) * 0.03 * s; }
  for (const o of [...Y.objs]) {
    const u = o.userData;
    if (u.fruit) {
      if (u.got) { u.got += dt * 4; const k = Math.min(1, u.got); o.position.y += dt * 1.6; o.scale.setScalar(1 + k * 0.6); o.traverse(c => { if (c.material) { c.material.transparent = true; c.material.opacity = 1 - k; } }); if (k >= 1) yDrop(o); continue; }
      if (!u.ground) {
        u.v.y -= 6.5 * dt; o.position.addScaledVector(u.v, dt); o.rotation.x += dt * 6;
        if (o.position.y < 0.08) { o.position.y = 0.08; if (Math.abs(u.v.y) > 0.9) { u.v.y *= -0.42; u.v.x *= 0.6; u.v.z *= 0.6; tone(300, 200, 0.05, 'sine', 0.06); } else { u.ground = true; } }
        const lim = H + 0.1; o.position.x = Math.max(-lim, Math.min(lim, o.position.x)); o.position.z = Math.max(-lim, Math.min(lim, o.position.z));
      }
    }
    if (u.prize) { u.t += dt; o.position.y = Math.min(0.45, u.t * 1.6) + Math.sin(u.t * 5) * 0.03; o.rotation.y += dt * 4; if (u.t > 1.3) { burst(o.position.clone(), starTex, 5, 0.8, 0.14); yDrop(o); } }
  }
  if (Y.kind === 'orange') {
    // the pet trots to the nearest tangerine on the grass and picks it up (the player is faster)
    if (ai.mode !== 'walk' && Y.t > 0.8) {
      const p = pet.root.position; let best = null, bd = 9;
      for (const o of Y.objs) if (o.userData.fruit && o.userData.ground && !o.userData.got && !(o.userData.petT && Y.t - o.userData.petT < 3)) { const d = Math.hypot(o.position.x - p.x, o.position.z - p.z); if (d < bd) { bd = d; best = o; } }
      if (best) { best.userData.petT = Y.t; goTo(best.position.x, best.position.z, () => { ai.mode = 'busy'; if (!yard || best.userData.got) return; best.userData.got = 0.001; yard.score += best.userData.gold ? 5 : 1; if (best.userData.gold) yard.gold++; sfx.chomp(); jumpT = 1; burst(best.position.clone(), coinTex, 2, 0.7, 0.12); yHud(); if (Math.random() < 0.35) say(pet.cat ? '냠!' : '내가 주웠어!'); }, 2.2); }
    }
  }
  if (Y.kind === 'pool' && Y.inPool) {
    const duck = U.duck, pool = U.pool;
    if (Y.duckHop) {
      const h = Y.duckHop; h.t += dt / 0.45; const k = Math.min(1, h.t);
      duck.position.set(lerp(h.from.x, h.to.x, k), U.waterY + 0.04 + Math.sin(k * Math.PI) * 0.4, lerp(h.from.z, h.to.z, k));
      if (k >= 1) { Y.duckHop = null; burst(duck.getWorldPosition(new THREE.Vector3()), splashTex, 5, 0.7, 0.12); tone(600, 420, 0.06, 'sine', 0.06); }
    }
    const dw = duck.getWorldPosition(new THREE.Vector3()), p = pet.root.position;
    if (!Y.duckHop) {
      const d = Math.hypot(dw.x - p.x, dw.z - p.z);
      if (d < 0.2 && Y.t - (Y.caught || -9) > 0.8) {
        Y.caught = Y.t; Y.score++; yfx.win(); buzz([15, 30, 15]); jumpT = 1; happyT = 1.5;
        burst(dw.clone().add(new THREE.Vector3(0, 0.2, 0)), starTex, 8, 1.0, 0.16); burst(dw, splashTex, 8, 1.1, 0.16);
        yPop('꽉 잡았다!', true); say(pet.cat ? '잡았다냥!' : '잡았다!'); yHud();
        const a = Math.random() * Math.PI * 2; Y.duckHop = { t: -0.6, from: duck.position.clone(), to: new THREE.Vector3(Math.cos(a) * 0.65, U.waterY + 0.04, Math.sin(a) * 0.65) };
      } else if (ai.mode !== 'walk') {
        // paddle after the duck inside the pool
        const lp = pool.worldToLocal(new THREE.Vector3(dw.x, 0, dw.z)); const r = Math.hypot(lp.x, lp.z), rr = Math.min(r, (U.poolR || 0.62) - 0.3);
        const tx = pool.position.x + (r ? lp.x / r * rr : 0), tz = pool.position.z + (r ? lp.z / r * rr : 0);
        goTo(tx, tz, () => { ai.mode = 'busy'; }, 1.2);
      }
    }
    if (Math.random() < dt * 5) burst(new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.35, U.waterY + 0.02, p.z + (Math.random() - 0.5) * 0.35), splashTex, 1, 0.3, 0.1);
  }
  if (Y.kind === 'disc' && Y.disc) {
    const D = Y.disc, k = (Y.t - D.t0) / D.dur, disc = Y.discMesh;
    if (!D.done) {
      const kk = Math.min(1, k);
      disc.position.set(lerp(D.from.x, D.to.x, kk), D.from.y + Math.sin(kk * Math.PI) * 1.1 + (0.55 - D.from.y) * kk, lerp(D.from.z, D.to.z, kk));
      disc.rotation.y += dt * 18; disc.rotation.z = 0.2 * Math.sin(Y.t * 3);
      const rk = (k - 0.55) / 0.45; // the ring closes in on the catch spot
      if (D.ring) { D.ring.material.opacity = rk > 0 ? Math.min(1, rk * 3) : 0; const sz = rk > 0 ? lerp(1.2, 0.3, Math.min(1, rk)) : 1.2; D.ring.scale.set(sz, sz, 1); }
      if (k >= 1) {
        D.done = true; yDrop(D.ring);
        const p = pet.root.position, gap = Math.hypot(p.x - D.to.x, p.z - D.to.z), near = gap < 1.0;
        if (near && gap > 0.05) { p.x = lerp(p.x, D.to.x, 0.8); p.z = lerp(p.z, D.to.z, 0.8); pet.root.rotation.y = Math.atan2(D.to.x - p.x, D.to.z - p.z) || pet.root.rotation.y; } // the last stretch is a flying leap
        const perfect = near && D.tap != null && Math.abs(D.tap / D.dur - 1) < 0.14;
        if (near) {
          D.caught = true; Y.score++; jumpT = 1; happyT = 1.5; ai.walk += 3;
          if (perfect) { Y.perfect++; yfx.perfect(); buzz([20, 30, 20, 30, 40]); yPop('퍼펙트 캐치!', true); burst(disc.position.clone(), starTex, 14, 1.4, 0.2); }
          else { yfx.win(); buzz([15, 30, 15]); yPop('잡았다!'); burst(disc.position.clone(), starTex, 6, 1.0, 0.16); }
          say(perfect ? (pet.cat ? '완벽하다냥!' : '봤어? 완벽해!') : (pet.cat ? '잡았다냥' : '잡았다!'));
        } else { tone(300, 180, 0.15, 'sine', 0.1); yPop('아깝다!'); disc.position.y = 0.03; goTo(D.to.x, D.to.z, () => { ai.mode = 'busy'; if (yard?.disc === D) D.fetched = true; }, 2.6); say('으앗, 놓쳤다!'); }
        yHud();
        if (Y.throws >= 5) setTimeout(() => yard && endYard(), 1800);
      }
    }
    if (D.done && !D.caught && !D.fetched && Y.t - D.t0 - D.dur > 3.5) D.fetched = true; // never stuck waiting for a fetch
    if (D.done && (D.caught || D.fetched)) { disc.position.copy(pet.head.localToWorld(new THREE.Vector3(0, -pet.dims.headR * 0.5, pet.dims.headR * 1.1))); disc.rotation.set(Math.PI / 2, 0, 0); }
  }
  if (Y.kind !== 'dig' && Y.kind !== 'disc' && Y.t >= YARD_GAMES[Y.kind]) endYard();
  if (Y.t >= YARD_GAMES[Y.kind] + 20) endYard(); // safety
  if (Math.floor(Y.t * 4) !== Y.hudTick) { Y.hudTick = Math.floor(Y.t * 4); yHud(); }
  return 0;
}
function endYard(quit) {
  const Y = yard; if (!Y || Y.over) return;
  Y.over = true; yhud.hidden = true;
  const U = shell.userData;
  if (Y.kind === 'pool' && Y.inPool) { const P0 = U.pool.position; pet.root.position.set(P0.x - (U.poolR || 0.62) - 0.45, 0, P0.z - 0.1); jumpT = 1; setTimeout(() => { if (!pet) return; trick('scratch', 1.2); burst(pet.root.position.clone().add(new THREE.Vector3(0, 0.4, 0)), splashTex, 18, 1.3, 0.16); noise(0.35, 0.1, 2200); say('부르르르!'); }, 300); }
  if (U.duck) U.duck.position.set(0.3, U.waterY || 0.2, 0.2);
  if (U.tree) U.tree.rotation.set(0, 0, 0);
  for (const o of Y.objs) scene.remove(o);
  const res = { kind: Y.kind, score: Y.score, bonus: Y.bonus, gold: Y.gold, perfect: Y.perfect, finds: Y.finds, quit: !!quit };
  yard = null; act = null; ai.mode = 'idle'; ai.t = 2; happyT = 2;
  if (!quit || res.score) { yfx.win(); burst(pet.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3, 0)), heartTex, 8, 1.0, 0.2); }
  H0.onYard?.('end', res);
}
export function yardBusy() { return !!yard; }

// ---------- photo mode ----------
function takePhoto() {
  if (mode !== 'care') return;
  audio(); attendT = 4; ai.mode = 'sit'; ai.t = 4; happyT = 1.2;
  say(pet.cat ? '찰칵! 예쁘게 나왔냥?' : '찰칵! 잘 나왔어?');
  setTimeout(() => {
    sfx.shutter(); buzz(30);
    stageEl.classList.add('flash'); setTimeout(() => stageEl.classList.remove('flash'), 250);
    renderer.render(scene, camera);
    let url = '';
    try { url = canvas.toDataURL('image/jpeg', 0.92); } catch (e) { url = ''; }
    H0.onSnap?.(url);
  }, 700);
}

// ---------- deco mode ----------
let selRing = null;
function markSelected() {
  if (selRing) { selRing.parent?.remove(selRing); selRing = null; }
  H0.onSelect?.(selected ? selected.userData.def : null);
  if (!selected) return;
  const r = selected.userData.def.r;
  selRing = new THREE.Mesh(new THREE.RingGeometry(r + 0.05, r + 0.12, 48), new THREE.MeshBasicMaterial({ color: 0xff6f61, transparent: true, opacity: 0.9, depthWrite: false }));
  selRing.rotation.x = -Math.PI / 2; selRing.position.y = 0.04; selRing.userData.noOutline = true; selRing.raycast = () => {};
  selected.add(selRing);
}
export function setMode(m) {
  if (m !== mode) closeFm();
  if (m !== 'care' && yard) endYard(true);
  mode = m;
  if (m === 'care') { selected = null; markSelected(); }
  else { clearProp(); act = null; ai.mode = 'idle'; ai.t = 2; }
}
export function addItem(type, extra) {
  const def = CATALOG.find(c => c.id === type);
  const si = def.custom ? -1 : RM.store.indexOf(type);
  if (si < 0) {
    if (G.coins < def.price) return { need: def.price - G.coins };
    G.coins -= def.price; H0.onSpend?.(def.price);
  } else RM.store.splice(si, 1);
  let spot = null;
  for (let i = 0; i < 40 && !spot; i++) {
    const x = Math.round(((Math.random() * 2 - 1) * (ROOM.half - def.r)) * 4) / 4, z = Math.round(((Math.random() * 2 - 1) * (ROOM.half - def.r)) * 4) / 4;
    if (def.flat || !furn.children.some(f => !f.userData.def.flat && Math.hypot(f.position.x - x, f.position.z - z) < f.userData.def.r + def.r)) spot = { x, z };
  }
  spot = spot || { x: 0, z: 0 };
  const uid = Math.max(0, ...RM.items.map(i => i.uid || 0), ...RM.yardItems.map(i => i.uid || 0)) + 1;
  const it = { uid, type, x: spot.x, z: spot.z, rot: 0, ...(extra || {}) };
  curItems().push(it);
  const f = makeFurniture(it); furn.add(f);
  f.userData.drop = 1; f.position.y = 1.5;
  if (mode === 'deco') { selected = f; markSelected(); }
  persist();
  sfx.pop(); buzz(10);
  return { ok: true };
}
export function buyTheme(kind, id, price) {
  if (!RM.owned[kind].includes(id)) {
    if (G.coins < price) return { need: price - G.coins };
    G.coins -= price; H0.onSpend?.(price); RM.owned[kind].push(id);
  }
  RM[kind] = id; persist(); scene.remove(shell); shell = place === 'room' ? buildShell(RM) : buildYard(RM); scene.add(shell); sfx.place();
  wx.skyTex = null; applyTimeLight();
  return { ok: true };
}
export function rotateSel(dir) {
  if (!selected) return;
  const it = selected.userData.item;
  it.rot = (((it.rot || 0) + dir * Math.PI / 4) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  selected.userData.spin = 0.35; persist(); sfx.pop(); buzz(6);
}
// ---------- furniture menu: a half ring of round buttons over the item (long press in the room, tap in 꾸미기) ----------
const fm = document.getElementById('fmenu');
let fmOpen = false, fmMove = false, fmTop = 0.6;
const SWATCH = [null, 0xff8fb0, 0xffc861, 0x8fd98a, 0x7cc8f2, 0xb69cf0, 0xf4f1ea, 0x6b5a52];
function openFm(f, quiet) {
  selected = f; markSelected(); fmOpen = true; fmMove = false; f.userData.press = 0; f.scale.setScalar(1);
  fmTop = new THREE.Box3().setFromObject(f).max.y;
  fm.querySelector('.fm-sw').hidden = true; fm.classList.remove('moving');
  fm.hidden = false; fm.classList.remove('show'); void fm.offsetWidth; fm.classList.add('show');
  fm.querySelector('.fm-name').textContent = f.userData.def.name;
  if (!quiet) { buzz([14, 40, 10]); sfx.pop(); f.userData.spin = 0.35; }
}
export function closeFm() {
  if (!fmOpen) return; fmOpen = false; fmMove = false; fm.hidden = true;
  if (mode === 'care') { selected = null; markSelected(); }
}
function placeRotUi() {
  if (!fmOpen || !selected || drag?.kind === 'move' || !selected.parent) { fm.style.visibility = 'hidden'; if (fmOpen && !selected?.parent) closeFm(); return; }
  const p = selected.position.clone(); p.y = fmTop + 0.05; p.project(camera);
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  const x = Math.max(150, Math.min(w - 150, (p.x + 1) / 2 * w)), y = Math.max(130, Math.min(h - 20, (1 - (p.y + 1) / 2) * h));
  fm.style.setProperty('--x', x + 'px'); fm.style.setProperty('--y', y + 'px'); fm.style.visibility = 'visible';
}
fm.addEventListener('pointerdown', e => e.stopPropagation());
if (location.search.includes('debug')) window.__furnXY = uid => { const f = furn.children.find(x => x.userData.item.uid === uid); if (!f) return null; const p = f.position.clone(); p.y = 0.25; p.project(camera); const r = canvas.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - (p.y + 1) / 2) * r.height }; };
fm.querySelectorAll('[data-fm]').forEach(b => b.onclick = () => {
  const k = b.dataset.fm; buzz(8);
  b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
  if (k === 'rl') rotateSel(1);
  else if (k === 'rr') rotateSel(-1);
  else if (k === 'move') { fmMove = true; fm.classList.add('moving'); say('끌어서 옮겨요'); sfx.pop(); }
  else if (k === 'color') { const sw = fm.querySelector('.fm-sw'); sw.hidden = !sw.hidden; sfx.pop(); }
  else if (k === 'store') { delSel(); closeFm(); H0.onSelect?.(null); }
});
fm.querySelector('.fm-sw').innerHTML = SWATCH.map((c, i) => `<button data-sw="${i}" style="background:${c == null ? 'conic-gradient(#ff8fb0,#ffc861,#8fd98a,#7cc8f2,#b69cf0,#ff8fb0)' : '#' + c.toString(16).padStart(6, '0')}" aria-label="${c == null ? '원래 색' : '색'}">${c == null ? '<i>원래</i>' : ''}</button>`).join('');
fm.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => {
  if (!selected) return;
  const c = SWATCH[+b.dataset.sw], it = selected.userData.item;
  if (c == null) delete it.tint; else it.tint = c;
  applyTint(selected, it.tint); selected.userData.spin = 0.35;
  burst(selected.position.clone().add(new THREE.Vector3(0, fmTop * 0.7, 0)), starTex, 6, 0.7, 0.16);
  sfx.place(); buzz(10); persist();
});
// small pictures for the 창고 window and the shop board, drawn once and kept
const thumbCache = {};
function renderThumbs(list) { // list of [key, () => THREE.Object3D]
  const need = list.filter(([k]) => !thumbCache[k]);
  if (!need.length) return;
  let r = null;
  try {
    r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(176, 176, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
    const sc = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new RoomEnvironment(r), 0.04).texture; pm.dispose();
    r.toneMappingExposure = 0.85; sc.add(new THREE.HemisphereLight(0xfffaf2, 0xd8c8b8, 0.6)); const dl = new THREE.DirectionalLight(0xfff1e0, 1.8);
    dl.position.set(2, 4, 3); sc.add(dl);
    const cm = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
    for (const [k, make] of need) {
      const g = make(); sc.add(g); g.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), d = Math.max(sz.x, sz.y * 1.2, sz.z) * 2.25;
      cm.position.set(c.x + d * 0.45, c.y + d * 0.55, c.z + d * 0.72); cm.lookAt(c);
      r.render(sc, cm); thumbCache[k] = r.domElement.toDataURL('image/png'); sc.remove(g);
    }
  } catch (e) { /* no pictures: names only */ }
  if (r) { r.dispose(); r.forceContextLoss?.(); }
}
export function itemThumbs(types) {
  renderThumbs([...new Set(types)].filter(t => CATALOG.some(c => c.id === t && !c.custom)).map(t => [t, () => makeFurniture({ uid: -1, type: t, x: 0, z: 0, rot: -0.55 })]));
  const o = {}; for (const t of types) o[t] = thumbCache[t] || ''; return o;
}
// little 3D props for things that are not furniture: mart goods, the salon, the yard, adoption
const PROP_MAKERS = {
  premium: () => { const g = new THREE.Group(); const bag = rbox(0.5, 0.62, 0.26, 0.08, 0xffe3b5); bag.position.y = 0.31; g.add(bag); const band = rbox(0.52, 0.18, 0.27, 0.04, 0xff8a5c); band.position.y = 0.36; g.add(band); const bone = ball(0xfff6e6, 0.1, 0.05, 0.02); bone.position.set(0, 0.36, 0.14); g.add(bone); for (let i = 0; i < 5; i++) { const k = ball(0xb5743a, 0.05, 0.04, 0.05, { lo: true }); k.position.set(-0.3 + i * 0.13, 0.03, 0.25 + (i % 2) * 0.05); g.add(k); } return g; },
  snack: () => { const g = new THREE.Group(); const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.56, 16), mat(0xffe9c7)); bar.rotation.z = Math.PI / 2; bar.position.y = 0.12; g.add(bar); for (const x of [-0.3, 0.3]) for (const z of [-0.07, 0.07]) { const k = ball(0xffe9c7, 0.1); k.position.set(x, 0.12, z); g.add(k); } return g; },
  shampoo: () => { const g = new THREE.Group(); const b = rbox(0.34, 0.6, 0.2, 0.09, 0x8fd3ff); b.position.y = 0.3; g.add(b); const lab = rbox(0.26, 0.26, 0.21, 0.04, 0xffffff); lab.position.y = 0.3; g.add(lab); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 16), mat(0xff8fb1)); cap.position.y = 0.66; g.add(cap); const pump = rbox(0.16, 0.05, 0.06, 0.02, 0xff8fb1); pump.position.set(0.06, 0.74, 0); g.add(pump); for (let i = 0; i < 3; i++) { const bb = ball(0xffffff, 0.05 + i * 0.015, undefined, undefined, { gloss: true }); bb.position.set(-0.22 + i * 0.12, 0.72 + i * 0.07, 0.05); g.add(bb); } return g; },
  medicine: () => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 24), mat(0xffffff)); b.position.y = 0.21; g.add(b); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 24), mat(0xff6b6b)); cap.position.y = 0.47; g.add(cap); const c1 = rbox(0.14, 0.04, 0.02, 0.01, 0xff6b6b), c2 = rbox(0.04, 0.14, 0.02, 0.01, 0xff6b6b); c1.position.set(0, 0.22, 0.17); c2.position.set(0, 0.22, 0.17); g.add(c1, c2); for (let i = 0; i < 3; i++) { const p = new THREE.Group(); const a = ball(0xffd34d, 0.06, 0.06, 0.06, { lo: true }), bb = ball(0xffffff, 0.06, 0.06, 0.06, { lo: true }); a.position.x = -0.04; bb.position.x = 0.04; p.add(a, bb); p.position.set(0.3 + i * 0.05, 0.05, 0.1 - i * 0.12); p.rotation.y = i; g.add(p); } return g; },
  toyball: () => { const g = new THREE.Group(); const b = ball(0xff7f60, 0.26, undefined, undefined, { gloss: true }); b.position.y = 0.26; g.add(b); const st = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 8, 40), mat(0xffffff)); st.position.y = 0.26; st.rotation.x = 0.5; g.add(st); const st2 = st.clone(); st2.rotation.set(0.5, Math.PI / 2, 0); g.add(st2); return g; },
  salon: () => { const g = new THREE.Group(); for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 24), mat(0xff8fb1)); ring.position.set(s * 0.12, 0.12, 0.25); g.add(ring); const blade = rbox(0.06, 0.04, 0.5, 0.02, 0xd9e1ea, { gloss: true, metal: true }); blade.position.set(s * 0.04, 0.12, -0.05); blade.rotation.y = -s * 0.25; g.add(blade); } const pin = ball(0x8a7a6e, 0.03); pin.position.set(0, 0.15, 0.05); g.add(pin); const comb = rbox(0.5, 0.04, 0.12, 0.02, 0x8fd3ff); comb.position.set(0.15, 0.03, -0.3); g.add(comb); return g; },
  yard: () => { const g = new THREE.Group(); const grass = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.62, 0.08, 32), mat(0x9ed97a)); grass.position.y = 0.04; g.add(grass); const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.4, 10), mat(0x8a5a3c)); tr.position.y = 0.28; g.add(tr); const top = ball(0x5fae5a, 0.32, 0.28, 0.32); top.position.y = 0.62; g.add(top); for (let i = 0; i < 5; i++) { const a = i * 1.3, o = ball(0xff9a1f, 0.06, undefined, undefined, { gloss: true }); o.position.set(Math.cos(a) * 0.26, 0.58 + (i % 2) * 0.12, Math.sin(a) * 0.26); g.add(o); } for (let i = 0; i < 4; i++) { const f = ball([0xff8fb1, 0xffd34d, 0xffffff, 0xb69cf0][i], 0.05); f.position.set(-0.4 + i * 0.12, 0.1, 0.35); g.add(f); } return g; },
  adopt: () => { const g = new THREE.Group(); for (const s of [-1, 1]) { const b = ball(0xff7f9a, 0.2, undefined, undefined, { gloss: true }); b.position.set(s * 0.15, 0.42, 0); g.add(b); } const c = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.42, 32), mat(0xff7f9a, { gloss: true })); c.rotation.z = Math.PI; c.position.y = 0.2; g.add(c); return g; }
};
export function propThumbs(keys) {
  renderThumbs(keys.filter(k => PROP_MAKERS[k]).map(k => ['p:' + k, PROP_MAKERS[k]]));
  const o = {}; for (const k of keys) o[k] = thumbCache['p:' + k] || ''; return o;
}
export function delSel() {
  if (!selected) return;
  const uid = selected.userData.item.uid;
  if (!selected.userData.def.custom) RM.store.push(selected.userData.item.type); // design rugs are made again from 마이 디자인
  if (place === 'room') RM.items = RM.items.filter(i => i.uid !== uid); else RM.yardItems = RM.yardItems.filter(i => i.uid !== uid);
  say(selected.userData.def.custom ? '치웠어요' : '창고에 넣었어요'); if (!selected.userData.def.custom) H0.onStored?.(selected.userData.def);
  burst(selected.position.clone().add(new THREE.Vector3(0, 0.3, 0)), starTex, 8, 0.9, 0.18);
  furn.remove(selected); selected = null; markSelected(); persist(); tone(500, 200, 0.15, 'sine', 0.15);
}

// ---------- weather & real time ----------
const wx = { mode: 'auto', skyTex: null, t: 0, said: '' };
const skyCanvas = document.createElement('canvas'); skyCanvas.width = 160; skyCanvas.height = 116;
const drops = Array.from({ length: 60 }, () => ({ x: Math.random() * 160, y: Math.random() * 116, s: 0.6 + Math.random() * 0.8 }));
function realPhase() {
  const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
  if (h >= 7 && h < 17) return 'day';
  if ((h >= 17 && h < 19.5) || (h >= 5.5 && h < 7)) return 'evening';
  return 'night';
}
function curWx() {
  const m = wx.mode;
  const phase = m === 'night' ? 'night' : (m === 'auto' ? realPhase() : 'day');
  const weather = m === 'auto' ? (wx.real || 'clear') : m === 'rain' ? 'rain' : m === 'snow' ? 'snow' : 'clear';
  return { phase, weather };
}
export function setRealWeather(w) { wx.real = w; applyTimeLight(); }
export function setWeatherMode(m) { wx.mode = m; applyTimeLight(); }
export const weatherNow = () => curWx();
function drawSky(dt) {
  const { phase, weather } = curWx();
  const x = skyCanvas.getContext('2d'), w = 160, h = 116;
  const top = weather !== 'clear' && phase !== 'night' ? '#9aa8b8' : phase === 'day' ? '#7ccbff' : phase === 'evening' ? '#ff9a6b' : '#1c2350';
  const bot = weather !== 'clear' && phase !== 'night' ? '#cfd6de' : phase === 'day' ? '#dff4ff' : phase === 'evening' ? '#ffd9a0' : '#3a4380';
  const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bot); x.fillStyle = gr; x.fillRect(0, 0, w, h);
  if (phase === 'night') {
    x.fillStyle = '#fff6c8'; x.beginPath(); x.arc(118, 26, 12, 0, 7); x.fill(); x.fillStyle = top; x.beginPath(); x.arc(124, 22, 11, 0, 7); x.fill();
    x.fillStyle = '#fff'; for (let i = 0; i < 14; i++) { const sx = (i * 47) % w, sy = (i * 29) % 60; if (Math.sin(wx.t * 2 + i) > -0.3) x.fillRect(sx, sy, 2, 2); }
  } else if (weather === 'clear') {
    x.fillStyle = phase === 'evening' ? '#ffcf6b' : '#fff3a8'; x.beginPath(); x.arc(126, phase === 'evening' ? 70 : 24, 13, 0, 7); x.fill();
  }
  const cloud = weather === 'clear' ? 'rgba(255,255,255,.95)' : 'rgba(235,240,245,.95)';
  x.fillStyle = cloud;
  const off = (wx.t * 4) % (w + 60);
  for (const [cx, cy] of [[off - 40, 26], [(off + 90) % (w + 60) - 40, 44]]) { x.beginPath(); x.arc(cx, cy, 11, 0, 7); x.arc(cx + 13, cy - 4, 14, 0, 7); x.arc(cx + 27, cy, 10, 0, 7); x.fill(); }
  x.fillStyle = phase === 'night' ? '#26402f' : '#7cc48b'; x.beginPath(); x.ellipse(36, h, 70, 28, 0, 0, 7); x.fill();
  x.fillStyle = phase === 'night' ? '#1e3527' : '#5fb07a'; x.beginPath(); x.ellipse(122, h + 6, 60, 32, 0, 0, 7); x.fill();
  if (weather === 'rain') {
    x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1.5;
    for (const d of drops) { d.y += dt * 160 * d.s; d.x -= dt * 30; if (d.y > h) { d.y = -6; d.x = Math.random() * (w + 30); } x.beginPath(); x.moveTo(d.x, d.y); x.lineTo(d.x - 3, d.y + 9); x.stroke(); }
  } else if (weather === 'snow') {
    x.fillStyle = '#fff';
    for (const d of drops) { d.y += dt * 22 * d.s; d.x += Math.sin(wx.t + d.s * 9) * dt * 8; if (d.y > h) { d.y = -4; d.x = Math.random() * w; } x.beginPath(); x.arc(d.x, d.y, 1.6 * d.s, 0, 7); x.fill(); }
  }
  const sky = shell?.userData.sky;
  if (sky) {
    if (!wx.skyTex) { wx.skyTex = new THREE.CanvasTexture(skyCanvas); wx.skyTex.colorSpace = THREE.SRGBColorSpace; }
    if (sky.material.map !== wx.skyTex) { sky.material.map = wx.skyTex; sky.material.needsUpdate = true; }
    wx.skyTex.needsUpdate = true;
  }
}
const roomFur = new THREE.Color(1, 1, 1);
function applyTimeLight() {
  const { phase, weather } = curWx();
  const base = S.look === 'C' ? { sun: 2.6, hemi: 0.2, amb: 1.0 } : { sun: 2.3, hemi: S.look === 'B' ? 0.8 : 0.6, amb: 0 };
  let k = 1, col = 0xfff2dc, lamp = 1.2;
  if (phase === 'evening') { k = 0.6; col = 0xffb27a; lamp = 2.2; }
  if (phase === 'night') { k = 0.18; col = 0x8f9cff; lamp = 3.2; }
  if (weather !== 'clear') k *= 0.6;
  sun.intensity = base.sun * k; sun.color.setHex(col);
  hemi.intensity = base.hemi * (phase === 'night' ? 0.45 : phase === 'evening' ? 0.8 : 1);
  amb.intensity = base.amb * (phase === 'night' ? 0.45 : 1);
  scene.environment = S.look === 'C' ? null : envTex;
  renderer.toneMappingExposure = phase === 'night' ? 0.85 : 1;
  furn.traverse(o => { if (o.isPointLight) o.intensity = lamp; });
  stageEl.dataset.time = phase; stageEl.dataset.wx = weather;
  const key = phase + weather;
  if (key !== wx.said && pet && mode === 'care' && wx.said) {
    if (weather === 'rain') say(pet.cat ? '비 온다냥…' : '비 온다…');
    else if (weather === 'snow') { say('눈이다!'); jumpT = 1; }
    else if (phase === 'night') say('졸려…');
  }
  wx.said = key;
}
// ---------- yard ----------
export function goPlace(p) {
  if (place === p) return;
  if (yard) endYard(true);
  place = p; selected = null; clearProp(); act = null;
  stageEl.dataset.place = p;
  scene.remove(shell); shell = p === 'room' ? buildShell(RM) : buildYard(RM); scene.add(shell);
  rebuildFurniture();
  pet.root.position.set(p === 'room' ? 0.3 : -1.2, 0, p === 'room' ? 0.6 : -1.6);
  jumpT = 1; sfx.happy(); say(p === 'yard' ? (pet.cat ? '바깥 공기 좋다냥!' : '마당이다!') : '집이 최고야');
  if (p === 'yard' && !pet.newborn) setTimeout(() => zoomies(3), 900);
  wx.skyTex = null; applyTimeLight();
  H0.onPlace?.(p);
  if (p === 'room' && lastYardWet) { addPrints(); lastYardWet = false; }
  if (p === 'yard') lastYardWet = curWx().weather === 'rain';
}
const precip = (() => {
  const n = 500, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() * 2 - 1) * 4; pos[i * 3 + 1] = Math.random() * 5; pos[i * 3 + 2] = (Math.random() * 2 - 1) * 4; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, transparent: true, opacity: 0.8, depthWrite: false }));
  m.visible = false; m.userData.noOutline = true; m.raycast = () => {};
  scene.add(m); return m;
})();
function updatePrecip(dt) {
  const { weather } = curWx();
  precip.visible = place === 'yard' && weather !== 'clear';
  if (!precip.visible) return;
  const a = precip.geometry.attributes.position, snow = weather === 'snow';
  precip.material.size = snow ? 0.07 : 0.035;
  for (let i = 0; i < a.count; i++) {
    let y = a.getY(i) - dt * (snow ? 0.6 : 7); let x = a.getX(i) + (snow ? Math.sin(wx.t + i) * dt * 0.3 : -dt * 0.8);
    if (y < 0) { y = 5; x = (Math.random() * 2 - 1) * 4; }
    a.setXY(i, x, y);
  }
  a.needsUpdate = true;
}

// ---------- loop ----------
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const clock = new THREE.Clock();
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  const m = reduce.matches ? 0.25 : 1;
  if (pet) { brain(dt); animatePet(dt, t, m); }
  for (const f of furn.children) {
    if (f.userData.drop) { f.userData.drop = Math.max(0, f.userData.drop - dt * 3); const k = f.userData.drop; f.position.y = k * k * 1.5; if (!k) { sfx.place(); buzz(10); burst(f.position.clone(), starTex, 4, 0.5, 0.14); } }
    const want = f.userData.item.rot || 0;
    let d = want - f.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); f.rotation.y += d * Math.min(1, dt * 10);
    if (!f.userData.drop) { const ty = drag?.kind === 'move' && drag.f === f ? 0.16 : 0; f.position.y += (ty - f.position.y) * Math.min(1, dt * 14); }
    if (f.userData.press) { f.userData.press = Math.min(1.5, f.userData.press + dt * 3); f.scale.set(1 + (f.userData.press - 1) * 0.08, 1 - (f.userData.press - 1) * 0.1, 1 + (f.userData.press - 1) * 0.08); }
    else if (f.userData.spin) { f.userData.spin = Math.max(0, f.userData.spin - dt); f.scale.setScalar(1 + Math.sin(f.userData.spin / 0.35 * Math.PI) * 0.12); }
    if (f === selected && selRing) selRing.material.opacity = 0.6 + Math.sin(t * 6) * 0.3;
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i], u = p.userData;
    u.life -= dt * (u.floaty ? 0.5 : 0.9); if (!u.floaty) u.v.y -= dt * 2.2;
    p.position.addScaledVector(u.v, dt);
    const k = Math.max(u.life, 0); p.material.opacity = Math.min(1, k * 1.6);
    const sc = u.sz * (0.6 + 0.4 * Math.min(1, (1 - u.life) * 6)); p.scale.set(sc, sc, 1);
    if (u.life <= 0) { scene.remove(p); p.material.dispose(); parts.splice(i, 1); }
  }
  wx.t += dt; wx.acc = (wx.acc || 0) + dt;
  if (wx.acc > 1 / 15) { drawSky(wx.acc); wx.acc = 0; }
  if ((wx.lt = (wx.lt || 0) + dt) > 5) { wx.lt = 0; applyTimeLight(); }
  updatePrecip(dt);
  stepSound(dt);
  if (shell?.userData.duck) { if (!yard?.duckHop) shell.userData.duck.position.y = (shell.userData.waterY || 0.2) + 0.04 + Math.sin(wx.t * 2) * 0.02; shell.userData.duck.rotation.y = wx.t * 0.4; }
  updateCamera(dt);
  placeRotUi();
  if (!paused) { FUR_LIGHT.value.setRGB(1, 1, 1); renderer.render(scene, camera); }
  requestAnimationFrame(tick);
}

// while a full-screen mini-game is open the room is hidden: skip drawing it (saves battery)
let paused = false;
export function setPaused(v) { paused = !!v; }
function brain(dt) {
  if (mode === 'deco' && (ai.mode === 'walk' || ai.mode === 'trick') && !act) { ai.mode = 'idle'; ai.t = 2; ai.trick = null; }
  attendT = Math.max(0, attendT - dt);
  if (ai.mode === 'busy') return;
  if (ai.mode === 'walk') {
    const p = pet.root.position, gx = ai.goal.x - p.x, gz = ai.goal.z - p.z, d = Math.hypot(gx, gz);
    const base = (pet.newborn ? 0 : 0.5 + 0.35 * pet.g) * (ai.speed || 1);
    const want = Math.atan2(gx, gz);
    let err = want - pet.root.rotation.y; err = Math.atan2(Math.sin(err), Math.cos(err));
    faceTo(want, dt, ai.speed > 1.5 ? 6 : 4);
    if (d < 0.06) { const fn = ai.then; ai.mode = 'idle'; ai.t = 1; ai.then = null; ai.v = 0; if (fn) fn(); return; }
    // ease in and out: slow down to turn, and to arrive
    const target = base * Math.max(0.12, Math.cos(Math.min(Math.PI / 2, Math.abs(err)))) * Math.min(1, 0.3 + d / 0.5);
    ai.v = (ai.v || 0) + (target - (ai.v || 0)) * Math.min(1, dt * (target > (ai.v || 0) ? 3 : 6));
    ai.gait = Math.max(0, Math.min(1, (ai.v - 0.9) / 1.2));
    const step = Math.min(d, ai.v * dt);
    const nx = p.x + gx / d * step, nz = p.z + gz / d * step;
    if (!blocked(nx, nz, 0.15) || blocked(p.x, p.z, 0.15)) { p.x = nx; p.z = nz; }
    else { const s = freeSpot(); ai.goal = s; }
    ai.walk += step / strideLen(pet, ai.gait) * Math.PI * 2; return;
  }
  if (ai.mode === 'trick') {
    ai.tt += dt; ai.t -= dt;
    if (ai.trick === 'spin') { pet.root.rotation.y += dt * 9; ai.turn = 0.3; ai.walk += dt * 14; }
    else if (ai.trick === 'belly') faceTo(camYawForPet() - Math.PI / 2, dt, 3);
    else if (ai.trick === 'bow' || ai.trick === 'paw' || ai.trick === 'tilt') faceTo(camYawForPet(), dt, 6);
    else if (ai.trick === 'sulk') faceTo(camYawForPet() + Math.PI, dt, 3);
    if (ai.t <= 0) { const was = ai.trick; ai.trick = null; ai.mode = was === 'belly' ? 'sit' : 'idle'; ai.t = 1.5; if (was === 'spin') say('어지러워…'); if (was === 'bow' && Math.random() < 0.5) zoomies(3); }
    return;
  }
  ai.t -= dt;
  if (ai.mode !== 'sleep') faceTo(camYawForPet() + (attendT > 0 ? 0 : 0.35), dt, attendT > 0 ? 4 : 1.5);
  if (ai.t <= 0 && mode === 'care' && !act) think();
  if (ai.t <= 0 && mode === 'deco') { ai.mode = ai.mode === 'sit' ? 'idle' : 'sit'; ai.t = 3; }
}

function animatePet(dt, t, m) {
  const P = pet;
  happyT = Math.max(0, happyT - dt); wagBoost = Math.max(0, wagBoost - dt * 0.8); callT = Math.max(0, callT - dt);
  const walking = ai.mode === 'walk';
  const sleeping = ai.mode === 'sleep' || P.newborn;
  const sitGoal = ai.mode === 'sit' ? 1 : 0, lieGoal = sleeping ? 1 : 0;
  ai.sit += (sitGoal - ai.sit) * Math.min(1, dt * 5); ai.lie += (lieGoal - ai.lie) * Math.min(1, dt * 4);
  ai.turn = Math.max(0, (ai.turn || 0) - dt);
  const moving = walking ? Math.min(1, (ai.v || 0) / 0.25) : ai.turn > 0 ? 0.45 : 0;
  ai.walkAmp += (moving - ai.walkAmp) * Math.min(1, dt * 6);
  if (!walking) ai.gait = Math.max(0, (ai.gait || 0) - dt * 2);
  applyPose(P, ai.sit, ai.lie, ai.walk, ai.walkAmp, ai.gait || 0);
  const tk = ai.mode === 'trick' ? ai.trick : null;
  for (const k of ['belly', 'bow', 'stretch', 'scratch', 'sniff', 'yawn', 'groom', 'sploot', 'sulk', 'paw', 'down']) { const g = 'k_' + k; ai[g] = (ai[g] || 0) + ((tk === k ? 1 : 0) - (ai[g] || 0)) * Math.min(1, dt * (k === 'belly' ? 4 : 6)); }
  const D = P.dims;
  if (ai.k_belly > 0.01) { // roll onto side/back, paws paddling, belly to the camera
    const b = ai.k_belly, ang = 1.55 * b;
    P.body.rotation.z = ang; P.body.position.x = D.bodyY * Math.sin(ang);
    P.body.position.y = lerp(P.body.position.y, 0.46 - D.bodyY * Math.cos(1.55), b);
    P.legs.forEach((l, i) => { l.rotation.x = lerp(l.rotation.x, Math.sin(t * 9 + i * 1.3) * 0.45 + (l.userData.front ? -0.5 : 0.4), b); l.rotation.z = -0.5 * b; });
  } else { P.body.position.x = 0; P.legs.forEach(l => { l.rotation.z = 0; }); }
  if (ai.k_bow > 0.01 || ai.k_stretch > 0.01) { // play bow: chest down, bottom up
    const b = Math.max(ai.k_bow, ai.k_stretch * (0.6 + 0.4 * Math.sin(Math.min(1, ai.tt / 2) * Math.PI)));
    P.body.rotation.x += 0.33 * b; P.body.position.y -= 0.06 * b;
    P.legs.forEach(l => { if (l.userData.front) l.rotation.x -= (0.95 + (ai.k_bow ? Math.sin(t * 8) * 0.12 : 0)) * b; else l.rotation.x -= 0.33 * b; });
  }
  if (ai.k_scratch > 0.01) { // sit and scratch behind the ear with a hind paw
    const b = ai.k_scratch; ai.sit = Math.max(ai.sit, b); const hl = P.legs[3];
    hl.rotation.x = lerp(hl.rotation.x, -2.2 + Math.sin(t * 22) * 0.25, b); hl.rotation.z = -0.6 * b; hl.position.y += 0.2 * b;
  }
  if (ai.k_sploot > 0.01 || ai.k_down > 0.01) { // lie flat: summer sploot (hind legs back) or a trained 'down'
    const b = Math.max(ai.k_sploot, ai.k_down);
    P.body.position.y = lerp(P.body.position.y, -(D.legLen - 0.02), b);
    P.legs.forEach(l => { l.rotation.x = lerp(l.rotation.x, l.userData.front ? -1.35 : (ai.k_sploot > 0.5 ? -1.3 : 1.25), b); l.scale.y = lerp(1, 0.75, b); });
  }
  if (ai.k_sulk > 0.01) { ai.sit = Math.max(ai.sit, ai.k_sulk); }
  if (ai.k_paw > 0.01) { // give a paw
    const b = ai.k_paw; ai.sit = Math.max(ai.sit, b); const fl = P.legs[1];
    fl.rotation.x = lerp(fl.rotation.x, -1.1 + Math.sin(t * 5) * 0.08, b); fl.position.y += 0.12 * b;
  }
  if (dreamT > 0 && ai.mode === 'sleep' && !P.cat) { P.legs.forEach((l, i) => { l.rotation.x += Math.sin(t * 18 + i) * 0.12 * dreamT; }); }
  if (ai.k_groom > 0.01) { // cat licks a front paw
    const b = ai.k_groom; ai.sit = Math.max(ai.sit, b); const fl = P.legs[0];
    fl.rotation.x = lerp(fl.rotation.x, -1.6 + Math.sin(t * 6) * 0.15, b); fl.position.y += 0.15 * b;
  }
  if (sleeping && Math.random() < dt * 0.6) burst(P.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.15, 0.3, 0)), zTex, 1, 0.3, 0.2, true);

  // jump squash
  let y = 0, sq = 1;
  if (jumpT > 0) {
    jumpT = Math.max(0, jumpT - dt * 2.2);
    const ph = 1 - jumpT;
    if (ph < 0.18) sq = 1 - Math.sin(ph / 0.18 * Math.PI / 2) * 0.22;
    else if (ph < 0.75) { const k = (ph - 0.18) / 0.57; y = Math.sin(k * Math.PI) * 0.42 * m; sq = 1 + Math.sin(k * Math.PI) * 0.1; }
    else { const k = (ph - 0.75) / 0.25; sq = 1 - Math.sin(k * Math.PI) * 0.14; }
  }
  const breathe = Math.sin(t * (sleeping ? 1.6 : 2.6)) * (sleeping ? 0.04 : 0.025) * m;
  const bob = 0;
  const onBed = furn.children.some(f => f.userData.def.spot === 'sleep' && Math.hypot(f.position.x - P.root.position.x, f.position.z - P.root.position.z) < 0.4);
  P.root.position.y = y + bob + (onBed ? 0.12 : 0) - (yard?.inPool ? 0.2 + Math.sin(t * 3) * 0.02 : 0); // swimming: tummy-deep in the pool
  P.body.scale.set(1 / Math.sqrt(sq), sq * (1 + breathe), 1 / Math.sqrt(sq));

  // head
  let hy = 0, hx = 0.05, hz = Math.sin(t * 0.7) * 0.06;
  if (attendT > 0 || mode === 'deco') { hy = look.x * 0.45; hx = -look.y * 0.22 + 0.05; } else if (!walking) { hy = -0.3; }
  if (callT > 0) { hx = -0.1; hz = Math.sin(t * 10) * 0.12 * (callT / 1.4); }
  if (happyT > 0) hz = Math.sin(t * 3) * 0.18;
  if (sleeping) { hy = 0.2; hx = 0.35; hz = 0.35 + Math.sin(t * 1.3) * 0.04; }
  if (walking) { const gw = ai.walkAmp; hx = 0.06 + Math.sin(ai.walk * 2) * 0.015 * gw; hy = Math.sin(ai.walk) * 0.03 * gw; hz = Math.sin(ai.walk) * 0.02 * gw; }
  if (tk === 'belly') { hz = -1.2 + Math.sin(t * 3) * 0.12; hx = 0; hy = 0.2; }
  if (tk === 'sniff') { hx = 0.75 + Math.sin(t * 14) * 0.04; hy = Math.sin(t * 2.5) * 0.4; }
  if (tk === 'yawn') { hx = -0.45 * Math.sin(Math.min(1, ai.tt / 1.6) * Math.PI); }
  if (tk === 'bow') { hx = -0.25; hz = Math.sin(t * 6) * 0.15; }
  if (tk === 'scratch') { hz = 0.45; hx = 0.1; }
  if (tk === 'groom') { hx = 0.7; hy = -0.35; }
  if (tk === 'sulk') { hx = 0.25; hz = -0.1; }
  if (tk === 'tilt') { hz = 0.45; }
  if (tk === 'paw') { hx = -0.15; hz = 0.15; }
  if (tk === 'down') { hx = -0.05; }
  if (tk === 'sploot') { hx = 0.3; hz = 0.2; }
  for (const g of marksG.children) if (g.userData.spin) { g.rotation.y += dt * 2.2; g.children[0].position.y = 0.13 + Math.sin(t * 3 + g.position.x) * 0.025; }
  for (const g of marksG.children) if (g.userData.hop > 0) { g.userData.hop -= dt; if (g.userData.y0 === undefined) g.userData.y0 = g.position.y; g.position.y = g.userData.y0 + Math.abs(Math.sin(g.userData.hop * 9)) * 0.18 * Math.min(1, g.userData.hop); if (g.userData.hop <= 0) g.position.y = g.userData.y0; }
  let eat = 0;
  if (act) eat = updateAct(dt);
  if (eat) { hx = 0.8 * eat; hy = 0; }
  P.head.rotation.x += (hx - P.head.rotation.x) * Math.min(1, dt * 8);
  P.head.rotation.y += (hy - P.head.rotation.y) * Math.min(1, dt * 8);
  P.head.rotation.z += (hz - P.head.rotation.z) * Math.min(1, dt * 6);
  if (act && (act.kind === 'eat' || act.kind === 'water')) feedPose(dt, t);

  // eyes & tongue
  blinkT -= dt;
  const happy = happyT > 0 || (act && act.kind === 'eat' && act.chewT > 0) || tk === 'belly' || tk === 'scratch' || (tk === 'yawn' && ai.tt > 0.4 && ai.tt < 1.4);
  const closed = sleeping || happy || blinkT < 0.12;
  if (blinkT < 0) blinkT = 2 + Math.random() * 3;
  P.eyes.forEach((e, i) => { e.visible = !closed; const lid = P.lids[i]; lid.visible = closed; lid.rotation.z = sleeping ? Math.PI : 0; });
  P.tongue.visible = (!P.cat && (happyT > 0 || tk === 'belly' || tk === 'bow' || (walking && (ai.speed || 1) > 2))) || (tk === 'groom' && Math.sin(t * 6) > 0) || (tk === 'yawn' && ai.tt > 0.5 && ai.tt < 1.3);

  // ears
  P.ears.forEach((ear, i) => {
    const s = i ? 1 : -1;
    ear.rotation.y = Math.sin(t * 1.7 + i) * 0.05 * m + (happyT > 0 ? s * 0.15 : 0);
    if (P.breed.ear === 'flop') ear.rotation.z = s * (0.25 + Math.sin(t * 2 + i) * 0.04 + (happyT > 0 ? 0.25 : 0) + (walking ? Math.sin(ai.walk) * 0.12 : 0));
  });

  // tail
  const excited = happyT > 0 || wagBoost > 0 || callT > 0 || (act && act.kind === 'ball') || tk === 'bow' || tk === 'belly' || (walking && (ai.speed || 1) > 3);
  const wagSpd = sleeping ? 1.5 : (excited ? 16 : walking ? 8 : 4);
  const wagAmp = sleeping ? 0.08 : (excited ? 0.65 : 0.25);
  if (P.tailSegs) P.tailSegs.forEach((seg, i) => { seg.rotation.z = Math.sin(t * (wagSpd * 0.45) - i * 0.5) * wagAmp * 0.35 * m; });
  else P.tail.rotation.y = walking && !excited ? Math.sin(ai.walk) * 0.35 : Math.sin(t * wagSpd) * wagAmp * m;
  if (P.tag) P.tag.rotation.z = Math.sin(t * 3) * 0.2;
  const sad = (G.pet.hidden.stress > 60 || G.pet.needs.bored < 25 || tk === 'sulk') && happyT <= 0 ? 1 : 0;
  ai.sad = (ai.sad || 0) + (sad - (ai.sad || 0)) * Math.min(1, dt * 2);
  const proud = excited ? 1 : 0;
  P.tail.rotation.x = 0.7 * ai.sad - 0.35 * proud;
  P.ears.forEach(ear => { if (ear.userData.bx === undefined) ear.userData.bx = ear.rotation.x; if (P.breed.ear !== 'flop') ear.rotation.x = ear.userData.bx + 0.55 * ai.sad; });
  // dreaming legs twitch now and then
  if (ai.mode === 'sleep') { dreamT = Math.max(0, dreamT - dt); if (Math.random() < dt * 0.05) dreamT = 1.5; } else dreamT = 0;
  if (G.pet.hidden.dirt > 0.6 && Math.random() < dt * 0.3) burst(P.root.position.clone().add(new THREE.Vector3(0, 0.5 * P.scale, 0)), furTex, 1, 0.3, 0.12, true);
}

// =====================================================================
// App additions: care props, marks around the house, realism behaviours
// =====================================================================
let lastYardWet = false;
const marksG = new THREE.Group(); scene.add(marksG);

export function initWorld(state) {
  G = state; RM = G.room;
  resize();
  buildWorld();
  syncMarks();
  setMode('care');
  greetCheck();
  partyCheck();
  requestAnimationFrame(tick);
}
export function refreshRoom() { RM = G.room; scene.remove(shell); shell = place === 'room' ? buildShell(RM) : buildYard(RM); scene.add(shell); rebuildFurniture(); syncMarks(); }
export function getPlace() { return place; }
export function isBusy() { return !!act; }
// 재우기: the pet trots to its bed (or lies down where it is), curls up and sleeps for a while
export function putToBed() {
  if (act || !pet || yard) return false;
  audio(); clearProp(); closeFm();
  const bed = bedSpot(), sleep = () => { ai.mode = 'sleep'; ai.t = 16; say(pet.cat ? '골골… 잘 자냥' : '하암… 잘 자요', 2200); tone(500, 260, 0.6, 'sine', 0.05); };
  if (bed) goTo(bed.x, bed.z, sleep, 0.9); else { trick('yawn', 1.6); setTimeout(sleep, 1600); }
  return true;
}
export function _act() { return act; }
export { say, takePhoto, throwBall, callName, trick, zoomies, audio, sfx, buzz };

// ---------- feeding variants, water, snack, medicine ----------
export function feedPet(kind = 'feed') {
  if (act || mode !== 'care' || !pet) return false;
  feed();
  if (act) act.food = kind;
  if (kind === 'premium' && prop) prop.userData.kibble.forEach(k => k.material.color.setHex(0xd6913f));
  return true;
}
function makeWaterBowl() {
  const g = new THREE.Group();
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.25, 0), new THREE.Vector2(0.29, 0.12), new THREE.Vector2(0.26, 0.13), new THREE.Vector2(0.21, 0.04), new THREE.Vector2(0, 0.04)];
  const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), mat(0x7ec8ff, { gloss: true })); b.material.side = THREE.DoubleSide; b.castShadow = true;
  const w = new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), new THREE.MeshPhysicalMaterial({ color: 0x9fe0ff, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.8 }));
  w.rotation.x = -Math.PI / 2; w.position.y = 0.1; g.add(b, w); g.userData.water = w;
  g.scale.setScalar(Math.max(0.75, pet.scale));
  return g;
}
export function waterPet() {
  if (act || mode !== 'care' || !pet || pet.newborn) return false;
  audio(); ai.mode = 'busy'; pet.root.rotation.y = camYawForPet() + 0.9;
  prop = makeWaterBowl(); scene.add(prop); act = { kind: 'water', t: 0 }; sfx.pop(); return true;
}
export function snackPet() {
  if (act || mode !== 'care' || !pet || pet.newborn) return false;
  audio(); ai.mode = 'busy'; attendT = 3;
  const bone = new THREE.Group(); const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 10), mat(0xfff1d6)); bm.rotation.z = Math.PI / 2; bone.add(bm);
  for (const s of [-1, 1]) for (const t of [-1, 1]) { const k = ball(0xfff1d6, 0.04); k.position.set(s * 0.1, t * 0.025, 0); bone.add(k); }
  prop = bone; scene.add(prop); act = { kind: 'snack', t: 0 }; sfx.pop(); return true;
}
// ---------- bath & brushing: the player rubs the pet ----------
export function startBath() {
  if (act || mode !== 'care' || !pet) return false;
  audio(); ai.mode = 'busy'; attendT = 30; pet.root.rotation.y = camYawForPet() + 0.6;
  act = { kind: 'bath', t: 0, foam: 0, phase: 'rub', suds: [] }; say('문질문질 거품을 내 주세요'); return true;
}
export function startBrush() {
  if (act || mode !== 'care' || !pet || pet.newborn) return false;
  audio(); ai.mode = 'busy'; attendT = 30; pet.root.rotation.y = camYawForPet() + 1.2;
  act = { kind: 'brush', t: 0, strokes: 0 }; say('털 결을 따라 쓱쓱 빗어 주세요'); return true;
}
const sudTex = spriteTex(x => { const g = x.createRadialGradient(28, 26, 2, 32, 32, 28); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, 'rgba(230,245,255,.95)'); g.addColorStop(1, 'rgba(200,230,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); });
const dropTex = spriteTex(x => { x.fillStyle = '#7ec8ff'; x.beginPath(); x.ellipse(32, 36, 12, 16, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.ellipse(27, 30, 3, 5, 0, 0, 7); x.fill(); });
const furTex = spriteTex(x => { x.fillStyle = 'rgba(255,250,240,.95)'; for (let i = 0; i < 7; i++) { x.beginPath(); x.arc(32 + Math.cos(i) * 10, 32 + Math.sin(i * 1.7) * 9, 8, 0, 7); x.fill(); } });
// soap foam: a thick white lather that rises out of the fluff and covers the body, plus piles of bubbles on top
const FOAM_GEO = new THREE.SphereGeometry(1, 12, 9);
const FOAM_MAT = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.2, sheen: 0.6, sheenColor: new THREE.Color(0xdff2ff), emissive: 0xffffff, emissiveIntensity: 0.22 });
const LATHER_TEX = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 170; i++) { const px = Math.random() * 256, py = Math.random() * 256, r = 4 + Math.random() * Math.random() * 22;
    x.strokeStyle = `rgba(170,200,225,${0.25 + Math.random() * 0.25})`; x.lineWidth = 1.5; x.beginPath(); x.arc(px, py, r, 0, 7); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.arc(px - r * 0.35, py - r * 0.35, r * 0.25, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); return t; })();
const LATHER_MAT = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: LATHER_TEX, roughness: 0.55, sheen: 0.8, sheenColor: new THREE.Color(0xe6f4ff), emissive: 0xffffff, emissiveIntensity: 0.12 });
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3();
const inHead = m => { for (let o = m; o; o = o.parent) if (o === pet.head) return true; return false; };
function foamParts() {
  return (pet.fur || []).map(f => f[0]).filter(m => m.isMesh && m.geometry?.attributes?.normal).map(m => {
    m.getWorldScale(_s); const area = m.geometry === FOAM_GEO ? 0 : (m.geometry.type === 'CapsuleGeometry' ? 0.6 : 1) * (_s.x * _s.y + _s.y * _s.z + _s.x * _s.z);
    const head = inHead(m); return { m, area: area * (head ? 2.2 : 1), head, small: Math.min(_s.x, _s.y, _s.z) < 0.1 };
  });
}
function lather(k) { // the white coat grows out through the fluff as the foam builds up (k 0..1)
  if (!act.lather) {
    act.lather = [];
    const pad = pet.pad || 0.05;
    for (const p of foamParts()) {
      if (p.head || p.small || p.m.geometry.type === 'CapsuleGeometry') continue;
      const sh = new THREE.Mesh(p.m.geometry, LATHER_MAT); sh.userData.noOutline = true; sh.raycast = () => {};
      sh.position.copy(p.m.position); sh.rotation.copy(p.m.rotation);
      p.m.parent.add(sh); p.m.parent.getWorldScale(_s);
      act.lather.push({ sh, base: p.m.scale.clone(), extra: new THREE.Vector3((pad * 1.3 + 0.025) / _s.x, (pad * 1.3 + 0.025) / _s.y, (pad * 1.3 + 0.025) / _s.z), inner: new THREE.Vector3(-0.02 / _s.x, -0.02 / _s.y, -0.02 / _s.z) });
    }
    // a foam cap on the head: over the top and the back, stopping above the eyes
    const hd = foamParts().filter(p => p.head).sort((a, b) => b.area - a.area)[0];
    if (hd) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), LATHER_MAT); cap.userData.noOutline = true; cap.raycast = () => {};
      cap.position.copy(hd.m.position); cap.rotation.set(-0.38, 0, 0); hd.m.parent.add(cap); hd.m.parent.getWorldScale(_s);
      addFoam(70, null, hd);
      act.lather.push({ sh: cap, base: hd.m.scale.clone(), extra: new THREE.Vector3((pad * 1.3 + 0.03) / _s.x, (pad * 1.3 + 0.03) / _s.y, (pad * 1.3 + 0.03) / _s.z), inner: new THREE.Vector3(-0.02 / _s.x, -0.02 / _s.y, -0.02 / _s.z) });
    }
  }
  for (const l of act.lather) { l.sh.scale.copy(l.base).add(_v.copy(l.inner).lerp(l.extra, k)); l.sh.visible = k > 0.01; }
}
function addFoam(count, near, rim) {
  const parts = foamParts().filter(p => p.area > 0); if (!parts.length) return;
  if (!act.foamSets) act.foamSets = new Map();
  const pad = (pet.pad || 0.05) * 1.25;
  const total = parts.reduce((a, p) => a + p.area, 0);
  for (let i = 0; i < count && (act.foamN || 0) < 900; i++) {
    let part;
    if (rim) part = rim;
    else if (near && i < count * 0.4) { let best = 1e9; for (const p of parts) { p.m.getWorldPosition(_v); const d = _v.distanceToSquared(near); if (d < best) { best = d; part = p; } } }
    else { let x = Math.random() * total; for (const p of parts) { x -= p.area; if (x <= 0) { part = p; break; } } part = part || parts[0]; }
    const m = part.m;
    let set = act.foamSets.get(m);
    if (!set) { set = { im: new THREE.InstancedMesh(FOAM_GEO, FOAM_MAT, 240), n: 0, base: [] }; set.im.count = 0; set.im.frustumCulled = false; set.im.raycast = () => {}; set.im.userData.noOutline = true; m.add(set.im); act.foamSets.set(m, set); }
    if (set.n >= 240) continue;
    const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal;
    let k = 0, tries = 0;
    do { k = Math.floor(Math.random() * pos.count); _n.fromBufferAttribute(nor, k); tries++; }
    while (tries < 40 && (rim ? Math.abs(_n.y * 0.93 - _n.z * 0.37 - 0.25) > 0.09 // along the edge of the foam cap, to soften it
      : part.head && !(_n.y > 0.3 || _n.z < -0.3))); // on the head: only the top and back, never over the face
    m.getWorldScale(_s);
    const world = Math.max(0.03, _s.x / Math.max(m.scale.x, 1e-3)); // the pet's own size
    const r = (0.045 + Math.random() * Math.random() * 0.1) * world;
    _v.fromBufferAttribute(pos, k);
    const out = pad * world + r * 0.35;
    _v.set(_v.x + _n.x * out / _s.x, _v.y + _n.y * out / _s.y, _v.z + _n.z * out / _s.z);
    const sz = new THREE.Vector3(r / _s.x, r / _s.y, r / _s.z);
    set.base[set.n] = { p: _v.clone(), s: sz };
    _m4.compose(_v, _q, sz); set.im.setMatrixAt(set.n, _m4);
    set.n++; set.im.count = set.n; set.im.instanceMatrix.needsUpdate = true; act.foamN = (act.foamN || 0) + 1;
  }
}
function foamScale(k) { // 1 = full foam, 0 = rinsed away
  if (act?.lather) lather(k);
  if (!act?.foamSets) return;
  for (const set of act.foamSets.values()) { for (let i = 0; i < set.n; i++) { const b = set.base[i]; _s.copy(b.s).multiplyScalar(Math.max(0.001, k * (0.85 + 0.15 * Math.sin(i * 7.1 + k * 9)))); _m4.compose(b.p, _q, _s); set.im.setMatrixAt(i, _m4); } set.im.instanceMatrix.needsUpdate = true; }
}
if (location.search.includes('debug')) window.__rub = n => { for (let i = 0; i < n; i++) { const parts = foamParts(); const m = parts[Math.floor(Math.random() * parts.length)].m; rubAt(m.getWorldPosition(new THREE.Vector3())); } };
function clearFoam() { if (act?.foamSets) { for (const [part, set] of act.foamSets) { part.remove(set.im); set.im.dispose(); } act.foamSets = null; act.foamN = 0; } if (act?.lather) { for (const l of act.lather) l.sh.parent?.remove(l.sh); act.lather = null; } }
function rubAt(point) {
  if (!act) return;
  if (act.kind === 'bath' && act.phase === 'rub') {
    act.foam += 1;
    addFoam(act.foam < 36 ? 18 : 26, point); // where you rub, and all over, until the pet is a white foam ball
    lather(Math.min(1, act.foam / 32));
    if (act.foam % 3 === 0) burst(point, sudTex, 2, 0.5, 0.12);
    if (act.foam % 6 === 0) tone(900 + Math.random() * 400, 1400, 0.05, 'sine', 0.04);
    buzz(4); happyT = Math.max(happyT, 0.5);
    if (act.foam > 40) { act.phase = 'shower'; act.st = act.t; say('샤워로 헹궈요'); }
  }
  if (act.kind === 'brush') {
    act.strokes += 1; buzz(3);
    if (act.strokes % 5 === 0) { burst(point, furTex, 1, 0.4, 0.16, true); noise(0.05, 0.05, 3000); }
    happyT = Math.max(happyT, 0.6);
    if (act.strokes > 45) { act.done = true; }
  }
}
function updateCare(dt) {
  const P = pet;
  if (act.kind === 'water') return feedStep(dt, 'water');
  if (act.kind === 'snack') {
    const hp = P.head.localToWorld(new THREE.Vector3(0, -P.dims.headR * 0.3, P.dims.headR * 1.4));
    const k = Math.min(1, act.t / 0.8);
    prop.position.set(lerp(camera.position.x * 0.3, hp.x, k), lerp(1.8, hp.y, k), lerp(camera.position.z * 0.3, hp.z, k));
    prop.rotation.y = act.t * 3;
    if (act.t > 0.9 && !act.done) { act.done = true; prop.visible = false; sfx.chomp(); happyT = 1.5; jumpT = 1; addMood(0.08); H0.onCare?.('snack'); say(P.cat ? '냠! 또 줘냥' : '냠! 최고야'); burst(hp, heartTex, 5, 0.9, 0.2); }
    if (act.t > 1.8) { clearProp(); act = null; ai.mode = 'idle'; ai.t = 2; trick(P.cat ? 'groom' : 'bow', 1.6); }
    return 0;
  }
  if (act.kind === 'bath') {
    if (act.phase === 'shower') {
      const hp = P.root.position.clone().add(new THREE.Vector3(0, 1.4 * P.scale + 0.5, 0));
      if (Math.random() < 0.9) burst(hp.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6)), dropTex, 1, 0.3, 0.08);
      foamScale(Math.max(0, 1 - (act.t - act.st) / 1.8));
      if (Math.floor(act.t * 8) !== act.last) { act.last = Math.floor(act.t * 8); noise(0.12, 0.05, 2500); }
      if (act.t - act.st > 2) { clearFoam(); act.phase = 'shake'; act.st = act.t; say('부르르르!'); buzz([30, 30, 30, 30, 30]); }
      return 0;
    }
    if (act.phase === 'shake') {
      const k = act.t - act.st;
      P.body.rotation.y = Math.sin(k * 40) * 0.35 * Math.max(0, 1 - k / 1.2);
      if (Math.random() < 0.7) { const d = P.root.position.clone().add(new THREE.Vector3(0, 0.6 * P.scale, 0)); burst(d, dropTex, 2, 1.4, 0.07); }
      if (k > 1.2) { P.body.rotation.y = 0; H0.onCare?.('bath'); act = null; ai.mode = 'idle'; ai.t = 2; happyT = 2; addMood(0.1); zoomies(2); }
      return 0;
    }
    return 0;
  }
  if (act.kind === 'brush') {
    if (act.done && !act.fin) { act.fin = true; H0.onCare?.('brush'); say('보송보송해졌어!'); happyT = 1.5; addMood(0.08); setTimeout(() => { if (act && act.kind === 'brush') { act = null; ai.mode = 'idle'; ai.t = 2; } }, 900); }
    return 0;
  }
  return 0;
}
export function stopCare() { if (act && (act.kind === 'bath' || act.kind === 'brush')) { clearFoam(); act = null; ai.mode = 'idle'; ai.t = 1; } }

// ---------- marks: poop, muddy prints, scattered toys, fur on the bed ----------
function syncMarks() {
  while (marksG.children.length) marksG.remove(marksG.children[0]);
  for (const m of (G.marks.coins || [])) if ((m.place || 'room') === place) marksG.add(coinMesh(m));
  if (place !== 'room') return;
  // anything left under furniture or outside a room that changed size is moved to where it can be seen and tapped
  for (const m of [...G.marks.poop, ...G.marks.toys]) if (!m.toilet && (blocked(m.x, m.z, 0.05) || !inView(m.x, m.z))) { const f = viewSpot(); m.x = f.x; m.z = f.z; }
  for (const m of G.marks.poop) marksG.add(poopMesh(m));
  for (const m of G.marks.prints) marksG.add(printMesh(m));
  for (const m of G.marks.toys) marksG.add(toyMesh(m));
}
function poopMesh(m) {
  const g = new THREE.Group(); g.position.set(m.x, m.toilet === 'litter' ? 0.2 : m.toilet === 'pad' ? 0.03 : 0, m.z); if (m.toilet) g.scale.setScalar(0.8);
  for (const [y, r] of [[0.04, 0.09], [0.1, 0.07], [0.15, 0.045]]) { const b = ball(0x8a5a3a, r, r * 0.75, r); b.position.y = y; g.add(b); }
  g.userData.mark = { kind: 'poop', ref: m };
  g.traverse(o => { o.userData.markG = g; });
  return g;
}
function printMesh(m) {
  const g = new THREE.Group(); g.position.set(m.x, 0.012, m.z); g.rotation.y = m.r || 0;
  const pad = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), new THREE.MeshBasicMaterial({ color: 0x7a5a3a, transparent: true, opacity: 0.55, depthWrite: false })); pad.rotation.x = -Math.PI / 2; g.add(pad);
  for (const [x, z] of [[-0.05, 0.06], [0, 0.08], [0.05, 0.06]]) { const t = pad.clone(); t.scale.setScalar(0.4); t.position.set(x, 0, z); g.add(t); }
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 8), new THREE.MeshBasicMaterial({ visible: false })); g.add(hit);
  g.userData.mark = { kind: 'print', ref: m }; g.traverse(o => { o.userData.markG = g; });
  return g;
}
function toyMesh(m) {
  const g = new THREE.Group(); g.position.set(m.x, 0, m.z);
  const b = ball([0xff6f61, 0xffd34d, 0x7ad3a8][m.c || 0], 0.09); b.position.y = 0.09; g.add(b);
  g.userData.mark = { kind: 'toy', ref: m }; g.traverse(o => { o.userData.markG = g; });
  return g;
}
// the pet needs to go: walks off to a free spot, squats a moment, and a poop appears behind it
export function potty() {
  if (!pet || act || mode !== 'care' || place !== 'room' || G.marks.poop.length >= 4) return false;
  const P = pet, drop = () => {
    const b = { x: P.root.position.x - Math.sin(P.root.rotation.y) * 0.38 * P.scale, z: P.root.position.z - Math.cos(P.root.rotation.y) * 0.38 * P.scale };
    const spot = toiletSpot() || (blocked(b.x, b.z, 0.05) || !inView(b.x, b.z) ? viewSpot() : b);
    G.marks.poop.push(spot); syncMarks(); persist(); sfx.pop();
    say(P.cat ? '시원하다냥' : '휴~ 시원해', 1800); H0.onPotty?.();
  };
  if (P.newborn) { say('끙…', 1400); setTimeout(drop, 1400); return true; }
  const tl = gearAt('litter', 'pad'), f = tl ? { x: tl.position.x, z: tl.position.z } : freeSpot();
  goTo(f.x, f.z, () => { ai.mode = 'sit'; ai.t = 2.2; say(tl ? (tl.userData.item.type === 'litter' ? '사각사각…' : '패드 위에서 끙…') : '끙…', 1500); setTimeout(drop, 1500); }, 0.8);
  return true;
}
// make the marks hop and sparkle so the player sees where they are
export function showMarks() {
  syncMarks();
  marksG.children.forEach((g, i) => { g.userData.hop = 1 + i * 0.15; burst(g.position.clone().add(new THREE.Vector3(0, 0.25, 0)), starTex, 4, 0.5, 0.12); });
  return marksG.children.length;
}
export function poopCount() { return place === 'room' ? G.marks.poop.length : 0; }
export function addPoops(n) {
  for (let i = 0; i < n && G.marks.poop.length < 4; i++) { const t = toiletSpot(), s = t || viewSpot(); G.marks.poop.push(t ? { x: s.x, z: s.z, toilet: t.toilet } : { x: s.x, z: s.z }); }
  syncMarks(); persist();
}
function addPrints() {
  let x = -1.8, z = -2.2;
  for (let i = 0; i < 8; i++) { x += 0.3 + Math.random() * 0.15; z += 0.32; G.marks.prints.push({ x: x + (i % 2 ? 0.08 : -0.08), z, r: Math.random() * 0.6 }); }
  syncMarks(); persist(); say(pet.cat ? '발이 젖었다냥…' : '헤헤 발이 진흙투성이');
}
function coinMesh(m) {
  const g = new THREE.Group(); g.position.set(m.x, 0, m.z);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.025, 28), mat(m.big ? 0xffd34d : 0xffc23d, { gloss: true }));
  c.rotation.x = Math.PI / 2; c.position.y = 0.13; g.add(c);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), mat(0xe8a21a)); rim.position.y = 0.13; rim.position.z = 0.014; rim.userData.noOutline = true; g.add(rim);
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.12; g.add(hit);
  if (m.big) g.scale.setScalar(1.35);
  g.userData.mark = { kind: 'coin', ref: m }; g.userData.spin = true; g.traverse(o => { o.userData.markG = g; });
  return g;
}
// the pet finds a coin while sniffing around (a few a day) and drops it for you to pick up
function findCoin() {
  if (!G.marks.coins) G.marks.coins = [];
  if ((G.day.finds || 0) >= 6 || G.marks.coins.length >= 3 || pet.newborn) return false;
  const s = viewSpot();
  goTo(s.x, s.z, () => {
    trick('sniff', 1.8);
    setTimeout(() => {
      if (!pet || (G.day.finds || 0) >= 6 || G.marks.coins.length >= 3) return;
      const big = Math.random() < 0.12;
      const f = frontOf(0.35 * pet.scale + 0.15), spot = blocked(f.x, f.z, 0.05) || !inView(f.x, f.z) ? viewSpot() : f;
      G.marks.coins.push({ x: spot.x, z: spot.z, v: big ? 50 : 5 + Math.floor(Math.random() * 16), big, place });
      G.day.finds = (G.day.finds || 0) + 1;
      syncMarks(); persist(); sfx.happy(); happyT = 1.2;
      say(big ? (pet.cat ? '반짝 동전 찾았다냥!' : '반짝 동전 찾았어!') : (pet.cat ? '동전 찾았다냥' : '앗, 동전이다!'), 1800);
    }, 1800);
  }, 0.75);
  return true;
}
export function scatterToy() {
  if (G.marks.toys.length >= 3) return;
  const s = viewSpot(); G.marks.toys.push({ x: s.x, z: s.z, c: Math.floor(Math.random() * 3) }); syncMarks(); persist();
}
function hitMark() {
  const h = ray.intersectObjects(marksG.children, true)[0];
  return h ? h.object.userData.markG : null;
}
function cleanMark(g) {
  const m = g.userData.mark;
  const list = { poop: G.marks.poop, print: G.marks.prints, toy: G.marks.toys, coin: G.marks.coins || [] }[m.kind];
  const i = list.indexOf(m.ref); if (i >= 0) list.splice(i, 1);
  burst(g.position.clone().add(new THREE.Vector3(0, 0.1, 0)), starTex, 5, 0.6, 0.14);
  marksG.remove(g); sfx.pop(); buzz(8); persist();
  if (m.kind === 'coin') { G.coins += m.ref.v; H0.onCoin?.(m.ref.v); sfx.happy(); return; }
  H0.onCare?.(m.kind === 'poop' ? 'clean' : 'tidy');
  if (m.ref.toilet) say(m.ref.toilet === 'litter' ? '모래 정리 고마워냥' : '패드에 잘 쌌지?', 1600);
}

// ---------- realism: greeting, daily rhythm, mood body language, seasons ----------
function greetCheck() {
  const p = G.pet; if (!p) return;
  const away = (Date.now() - (p.lastSeen || Date.now())) / 3.6e6;
  if (away > 3 && !pet.newborn) {
    // waiting by the door, then runs to you
    pet.root.position.set(-2.3, 0, -2.2); pet.root.rotation.y = 0.8; ai.mode = 'sit'; ai.t = 99;
    setTimeout(() => {
      say(away > 24 ? '보고 싶었어!!' : '왔다!'); sfx.happy(); buzz([20, 30, 20]);
      const c = camera.position, d = Math.hypot(c.x, c.z) || 1;
      goTo(c.x / d * 1.3, c.z / d * 1.3, () => { happyT = 2.5; jumpT = 1; attendT = 4; trick('bow', 1.5); }, 3);
    }, 900);
  }
}
document.addEventListener('visibilitychange', () => {
  if (!G?.pet || !pet) return;
  if (document.hidden) { G.pet.lastSeen = Date.now(); persist(); }
  else greetCheck();
});
function partyCheck() {
  const p = G.pet; if (!p || !p.bornAt) return;
  const b = new Date(p.bornAt), n = new Date();
  const isDay = b.getMonth() === n.getMonth() && b.getDate() === n.getDate() && n.getFullYear() > b.getFullYear();
  const weekly = p.week > 0 && p.week % 52 === 0;
  if (!isDay && !weekly) return;
  const hat = new THREE.Mesh(new THREE.ConeGeometry(pet.dims.headR * 0.35, pet.dims.headR * 0.8, 20), mat(0xff6f8a));
  hat.position.set(pet.dims.headR * 0.2, pet.dims.headR * 1.15, 0); hat.rotation.z = -0.25; pet.head.add(hat);
  const pom = ball(0xffd34d, pet.dims.headR * 0.1); pom.position.y = pet.dims.headR * 0.42; hat.add(pom);
  const cake = new THREE.Group(); cake.position.set(0.8, 0, 1.0);
  const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 32), mat(0xfff1e0)); c1.position.y = 0.11; c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.05, 32), mat(0xff8fa0)); c2.position.y = 0.23;
  const cnd = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 8), mat(0x7ec8ff)); cnd.position.y = 0.32;
  const fl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb020 })); fl.position.y = 0.41;
  cake.add(c1, c2, cnd, fl); scene.add(cake);
  setTimeout(() => { say(isDay ? '오늘은 내 생일!' : '1살이 됐어!'); burst(pet.root.position.clone().add(new THREE.Vector3(0, 1, 0)), starTex, 18, 1.3, 0.22); sfx.happy(); }, 1500);
}
function rhythmTrick() {
  const h = new Date().getHours(), m = new Date().getMonth();
  if (h >= 7 && h < 10 && !ai.morningDone) { ai.morningDone = true; trick('stretch', 2.4); setTimeout(() => ai.mode === 'idle' && trick('yawn', 2), 2600); return true; }
  if (pet.cat && h >= 19 && h < 22 && Math.random() < 0.25) { zoomies(4); return true; }
  if ((m >= 5 && m <= 7) && Math.random() < 0.25) { const s = freeSpot(); goTo(s.x, s.z, () => trick('sploot', 6), 0.7); return true; } // summer: belly flat on the cool floor
  if ((m === 11 || m <= 1) && Math.random() < 0.25) { // winter: curl up near a lamp
    const lamp = furn.children.find(f => f.userData.item.type === 'lamp');
    if (lamp) { goTo(lamp.position.x + 0.5, lamp.position.z + 0.5, () => { ai.mode = 'sleep'; ai.t = 8; }, 0.8); return true; }
  }
  if (G.pet.needs.bored < 22 && Math.random() < 0.5) { trick('sulk', 6); return true; }
  // favourite spot memory
  const fav = Object.entries(G.pet.prefs.spot).sort((a, b) => b[1] - a[1])[0];
  if (fav && Math.random() < 0.2) { const f = furn.children.find(x => x.userData.item.type === fav[0]); if (f) { goTo(f.position.x + 0.3, f.position.z + 0.4, () => { ai.mode = 'sit'; ai.t = 4; }); return true; } }
  if (Math.random() < 0.08) { scatterToy(); }
  return false;
}
function remember(kind, key) {
  const pr = G.pet.prefs[kind]; pr[key] = (pr[key] || 0) + 1;
}
// gesture training: success grows with practice and smartness
export function doGesture(id) {
  if (!pet || pet.newborn || act) return null;
  const p = G.pet;
  const practice = (p.prefs.play['g_' + id] || 0);
  const chance = Math.min(0.95, 0.3 + p.stats.smart / 150 + practice * 0.04 - p.traits.stubborn * 0.15);
  p.prefs.play['g_' + id] = practice + 1;
  attendT = 3; faceTo(camYawForPet(), 1, 1);
  if (Math.random() > chance) { trick('tilt', 1.4); say('?'); return false; }
  if (id === 'sit') { ai.mode = 'sit'; ai.t = 2.5; }
  else if (id === 'spin') trick('spin', 1.2);
  else if (id === 'paw') trick('paw', 1.8);
  else if (id === 'down') { ai.mode = 'trick'; ai.trick = 'down'; ai.t = 2.5; ai.tt = 0; }
  happyT = 1.2; sfx.happy(); buzz(15);
  burst(pet.root.position.clone().add(new THREE.Vector3(0, 1.1 * pet.scale, 0)), starTex, 6, 0.8, 0.16);
  H0.onCare?.('train');
  return true;
}
// daily best shot: once a day, when the pet is at its happiest
let autoShotDay = '';
function autoShot() {
  const d = new Date().toDateString(); if (autoShotDay === d) return; autoShotDay = d;
  setTimeout(() => { renderer.render(scene, camera); try { H0.onAutoShot?.(canvas.toDataURL('image/jpeg', 0.7)); } catch (e) { /* ignore */ } }, 400);
}
// sounds while walking: little soft paw slaps, '촵 촵 촵'
// Footsteps: soft paw pads on the floor. Six slightly different steps are made once, like recorded takes,
// then each step plays one of them, quietly, a little higher or lower, so no two sound alike.
let pawBufs = null;
function makePaws(a, cat) {
  const sr = a.sampleRate, out = [];
  for (let v = 0; v < 6; v++) {
    const n = Math.floor(sr * 0.07), d = new Float32Array(n), rnd = () => Math.random() * 2 - 1;
    const fc = (cat ? 700 : 950) + Math.random() * 500, kL = 1 - Math.exp(-2 * Math.PI * fc / sr), kH = 1 - Math.exp(-2 * Math.PI * 160 / sr);
    let l1 = 0, l2 = 0, hp = 0;
    const peel = (0.022 + Math.random() * 0.014) * sr, modes = [[200 + Math.random() * 40, 0.012, 0.22], [460 + Math.random() * 70, 0.008, 0.14], [1050 + Math.random() * 160, 0.005, 0.08]];
    let p1 = 0, p2 = 0; const kp = 1 - Math.exp(-2 * Math.PI * 3200 / sr), kq = 1 - Math.exp(-2 * Math.PI * 1500 / sr);
    const claws = !cat && Math.random() < 0.4 ? [Math.random() * 0.008 * sr] : [];
    let cl = 0, prev = 0, o1 = 0, o2 = 0; const kO = 1 - Math.exp(-2 * Math.PI * 4200 / sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      // the pad touching down: a soft, dull press, no ring
      const env = (t < 0.0015 ? t / 0.0015 : Math.exp(-(t - 0.0015) / 0.009));
      const x = rnd() * env;
      l1 += (x - l1) * kL; l2 += (l1 - l2) * kL; hp += (l2 - hp) * kH;
      let y = (l2 - hp) * 6;
      // the pad lifting off a moment later: a tiny sticky 'p'
      if (i > peel) { const u = (i - peel) / sr, e2 = Math.exp(-u / 0.005) * Math.min(1, u / 0.001); const z = rnd() * e2; p1 += (z - p1) * kp; p2 += (z - p2) * kq; y += (p1 - p2) * 1.4; }
      // the floor answers very briefly (wood, not a bell)
      for (const [f, tau, amp] of modes) y += Math.sin(2 * Math.PI * f * t) * Math.exp(-t / tau) * amp * (t < 0.002 ? t / 0.002 : 1);
      // now and then a claw ticks
      for (const c of claws) if (i >= c && i < c + sr * 0.002) { const w = rnd(); cl = w - prev; prev = w; y += cl * 0.02; }
      o1 += (y - o1) * kO; o2 += (o1 - o2) * kO;
      d[i] = o2;
    }
    let pk = 0; for (const z of d) pk = Math.max(pk, Math.abs(z));
    const buf = a.createBuffer(1, n, sr), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = d[i] / (pk || 1) * (i > n - 64 ? (n - i) / 64 : 1);
    out.push(buf);
  }
  return out;
}
function pawPat(k) {
  const a = audio(); if (!a) return;
  const cat = !!pet?.cat;
  if (!pawBufs || pawBufs.cat !== cat || pawBufs.sr !== a.sampleRate) { pawBufs = makePaws(a, cat); pawBufs.cat = cat; pawBufs.sr = a.sampleRate; }
  const src = a.createBufferSource(), g = a.createGain();
  src.buffer = pawBufs[Math.floor(Math.random() * pawBufs.length)];
  src.playbackRate.value = (0.9 + Math.random() * 0.2) * (pet ? Math.min(1.15, Math.max(0.85, 1.1 - (pet.scale - 0.6) * 0.4)) : 1);
  g.gain.value = (cat ? 0.022 : 0.032) * k * (0.85 + Math.random() * 0.3);
  src.connect(g).connect(a.destination); src.start(a.currentTime + Math.random() * 0.012);
}
// four paws: an uneven 1-2-3-4 pattern, the front paws a little louder
const GAIT = [1, 0.55, 0.85, 0.5];
function stepSound(dt) {
  if (ai.mode !== 'walk' || !pet || place !== 'room' || RM.floor === 'carpet') { ai.stepAcc = 0; return; }
  ai.stepAcc = (ai.stepAcc || 0) + dt * Math.min(2.4, ai.speed || 1) * 4.2;
  if (ai.stepAcc > (ai.stepNext || 1)) { ai.stepAcc = 0; ai.stepNext = 0.85 + Math.random() * 0.3; ai.gaitI = ((ai.gaitI || 0) + 1) % 4; pawPat(GAIT[ai.gaitI]); }
}
export function petMoodPose() { return { stress: G.pet.hidden.stress, bored: G.pet.needs.bored }; }
if (location.search.includes('debug')) {
  // tap a world point as if a finger touched it there (headless tests of the yard games)
  window.__ytapAt = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(camera); ndc.set(v.x, v.y); ray.setFromCamera(ndc, camera); return yardTap(); };
  window.__wstep = sec => { for (let i = 0; i < sec * 30; i++) { if (pet) brain(1 / 30); if (act) updateAct(1 / 30); } };
  window.__camNow = () => { for (let i = 0; i < 60; i++) updateCamera(0.05); };
  window.__yard = () => { const U = shell.userData; return { y: yard && { kind: yard.kind, t: yard.t, score: yard.score, objs: yard.objs.map(o => [o.position.x, o.position.y, o.position.z, !!o.userData.fruit, !!o.userData.mound, !!o.userData.ground]) }, tree: U.tree?.position, pool: U.pool?.position, duck: U.duck?.getWorldPosition(new THREE.Vector3()), pet: pet.root.position, busy: ai.mode }; };
}
