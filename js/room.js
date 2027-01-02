import * as THREE from 'three';
import { LOOK, mat, ball, mesh, rbox, canvasTex, addOutlines, noOutline } from './lib.js';
import { texture as designTex } from './design.js';

export const ROOM = { half: 3, wallH: 2.8 };

export const WALLS = [
  { id: 'plain', name: '기본 흰 벽', price: 0 },
  { id: 'stripe', name: '크림 줄무늬', price: 300 }, { id: 'dot', name: '민트 도트', price: 300 },
  { id: 'check', name: '핑크 체크', price: 350 }, { id: 'cloud', name: '하늘 구름', price: 400 }
];
export const FLOORS = [
  { id: 'plain', name: '기본 장판', price: 0 }, { id: 'wood', name: '원목 마루', price: 400 },
  { id: 'tile', name: '하늘 타일', price: 400 }, { id: 'carpet', name: '포근 카펫', price: 500 }
];

function wallTex(id) {
  if (id && id.startsWith('d:')) { const t = designTex(id.slice(2), [6, 3]); if (t) return t; id = 'plain'; }
  return canvasTex(256, 256, (x, w, h) => {
    if (id === 'plain') {
      x.fillStyle = '#f7f3ee'; x.fillRect(0, 0, w, h);
      for (let k = 0; k < 900; k++) { x.fillStyle = 'rgba(0,0,0,.025)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    } else if (id === 'stripe') {
      x.fillStyle = '#fff4e2'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#ffe3c2'; for (let i = 0; i < 4; i++) x.fillRect(i * 64 + 20, 0, 24, h);
    } else if (id === 'dot') {
      x.fillStyle = '#dff5ee'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(i * 64 + (j % 2) * 32 + 16, j * 64 + 32, 9, 0, 7); x.fill(); }
    } else if (id === 'check') {
      x.fillStyle = '#ffe8ec'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,170,190,.35)';
      for (let i = 0; i < 4; i++) { x.fillRect(i * 64, 0, 28, h); x.fillRect(0, i * 64, w, 28); }
    } else {
      x.fillStyle = '#d9efff'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff';
      for (const [cx, cy] of [[60, 70], [190, 180]]) { for (const [dx, dy, r] of [[0, 0, 22], [24, -8, 26], [50, 2, 20], [26, 10, 22]]) { x.beginPath(); x.arc(cx + dx, cy + dy, r, 0, 7); x.fill(); } }
    }
  }, [3, 1.6]);
}
function floorTex(id) {
  if (id && id.startsWith('d:')) { const t = designTex(id.slice(2), [6, 6], '#e9dcc6'); if (t) return t; id = 'plain'; }
  return canvasTex(512, 512, (x, w, h) => {
    if (id === 'plain') {
      x.fillStyle = '#e9dcc6'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(120,90,50,.12)'; x.lineWidth = 2;
      for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.stroke(); }
    } else if (id === 'wood') {
      const cols = ['#e7b98a', '#dfae7d', '#ecc296', '#e3b384'];
      for (let i = 0; i < 8; i++) {
        x.fillStyle = cols[i % 4]; x.fillRect(0, i * 64, w, 64);
        x.fillStyle = 'rgba(120,70,30,.18)'; x.fillRect(0, i * 64, w, 2);
        const off = (i * 137) % 512; x.fillRect(off, i * 64, 2, 64); x.fillRect((off + 256) % 512, i * 64, 2, 64);
        x.strokeStyle = 'rgba(150,90,40,.12)'; x.lineWidth = 2;
        for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(0, i * 64 + 14 + k * 16); x.bezierCurveTo(140, i * 64 + 8 + k * 16, 300, i * 64 + 24 + k * 16, 512, i * 64 + 12 + k * 16); x.stroke(); }
      }
    } else if (id === 'tile') {
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        x.fillStyle = (i + j) % 2 ? '#e3f4fb' : '#cfeaf6'; x.fillRect(i * 64, j * 64, 64, 64);
      }
      x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 3;
      for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(w, i * 64); x.stroke(); }
    } else {
      x.fillStyle = '#f3d9e8'; x.fillRect(0, 0, w, h);
      for (let k = 0; k < 6000; k++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.25)' : 'rgba(200,150,180,.18)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    }
  }, [2, 2]);
}

// ---------- furniture catalogue ----------
// r: footprint radius (for placement & pet walking), walk: pet can step on it, spot: pet rests here
export const CATALOG = [
  { id: 'box', name: '종이상자 침대', r: 0.5, walk: true, spot: 'sleep', price: 0 },
  { id: 'tangerine', name: '귤 바구니', r: 0.3, price: 80 },
  { id: 'teddy', name: '곰 인형', r: 0.3, price: 120 },
  { id: 'plant', name: '몬스테라 화분', r: 0.35, price: 150 },
  { id: 'bed', name: '폭신 방석', r: 0.62, walk: true, spot: 'sleep', price: 200 },
  { id: 'toybox', name: '장난감 상자', r: 0.42, price: 250 },
  { id: 'lamp', name: '스탠드 조명', r: 0.3, price: 300 },
  { id: 'rug', name: '동그란 러그', r: 1.1, walk: true, flat: true, price: 350 },
  { id: 'drug', name: '내 디자인 러그', r: 0.9, walk: true, flat: true, price: 100, custom: true },
  { id: 'table', name: '티 테이블', r: 0.5, price: 400 },
  { id: 'shelf', name: '책장', r: 0.6, price: 600 },
  { id: 'house', name: '강아지 집', r: 0.75, price: 800 },
  { id: 'tower', name: '캣타워', r: 0.55, price: 900 },
  { id: 'sofa', name: '미니 소파', r: 0.85, price: 1200 },
  // pet supplies: each one changes how the pet lives (see GEAR_FX in sim.js and the walk brain in world.js)
  { id: 'pad', name: '배변패드', r: 0.42, walk: true, flat: true, price: 150, gear: true, note: '똥을 패드 위에만 싸요. 치우기 쉬워요' },
  { id: 'litter', name: '고양이 화장실', r: 0.45, walk: true, price: 300, gear: true, cat: true, note: '모래에만 볼일을 봐요. 냄새가 덜 나서 덜 꼬질해져요' },
  { id: 'fountain', name: '자동 급수기', r: 0.3, price: 400, gear: true, note: '물을 알아서 채워 줘요. 목마름이 반 밑으로 안 떨어져요' },
  { id: 'feeder', name: '자동 배식기', r: 0.3, price: 500, gear: true, note: '아침·점심·저녁에 밥을 조금씩 줘요. 배고픔이 많이 안 떨어져요' },
  { id: 'nosemat', name: '노즈워크 매트', r: 0.45, walk: true, flat: true, price: 250, gear: true, note: '혼자 냄새 놀이를 해요. 덜 심심하고 스트레스가 빨리 풀려요' },
  { id: 'rope', name: '터그 로프', r: 0.25, walk: true, flat: true, price: 120, gear: true, note: '혼자서도 물고 놀아요. 심심함이 천천히 줄어요' },
  { id: 'scratcher', name: '스크래처', r: 0.3, price: 200, gear: true, cat: true, note: '발톱을 긁으며 놀아요. 심심함과 스트레스가 줄어요' },
  { id: 'heatmat', name: '온열 매트', r: 0.5, walk: true, flat: true, spot: 'sleep', price: 450, gear: true, note: '여기서 자요. 몽글이 1.3배 빨리 차요' },
  { id: 'purifier', name: '공기청정기', r: 0.25, price: 600, gear: true, note: '털과 먼지를 잡아요. 덜 꼬질해지고 털이 천천히 자라요' },
  { id: 'carrier', name: '이동장', r: 0.4, price: 350, gear: true, note: '나들이가 편해요. 활동 몽글 −5, 스트레스도 덜 받아요' }
];

function build(id, item) {
  const g = buildRaw(id, item);
  g.traverse(o => { if (o.isMesh && !o.userData.noOutline && o.castShadow !== false) o.receiveShadow = true; });
  if (LOOK.id === 'C') addOutlines(g, 1.04);
  return g;
}
function buildRaw(id, item) {
  const g = new THREE.Group();
  if (id === 'drug') { // a square rug that shows one of the player's pixel designs
    const t = item && item.design ? designTex(item.design, [1, 1], '#fff6ee') : null;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 1.5), mat(0xffffff, { map: t, flat: true, rough: 0.95 }));
    m.position.y = 0.016; m.receiveShadow = true; g.add(m);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.02, 1.56), mat(0xf1dccd, { flat: true })); edge.position.y = 0.01; g.add(edge);
    return g;
  }
  if (id === 'pad') {
    const p = rbox(0.7, 0.02, 0.6, 0.01, 0xffffff); p.position.y = 0.012; p.receiveShadow = true; g.add(p);
    const inner = rbox(0.58, 0.012, 0.48, 0.01, 0xcfe9ff); inner.position.y = 0.026; noOutline(inner); g.add(inner);
    for (let i = 0; i < 5; i++) { const d = rbox(0.05, 0.004, 0.05, 0.002, 0x9fd0ff); d.position.set(-0.22 + i * 0.11, 0.034, 0.12 * (i % 2 ? 1 : -1)); noOutline(d); g.add(d); }
    return g;
  }
  if (id === 'litter') {
    const base = rbox(0.8, 0.22, 0.62, 0.06, 0x9ad0c2); base.position.y = 0.11; g.add(base);
    const sand = rbox(0.68, 0.04, 0.5, 0.02, 0xf1dfb6); sand.position.y = 0.21; noOutline(sand); g.add(sand);
    const scoop = rbox(0.06, 0.02, 0.24, 0.01, 0xff9f7a); scoop.position.set(0.47, 0.02, 0.12); scoop.rotation.y = 0.4; g.add(scoop);
    return g;
  }
  if (id === 'fountain') {
    const b = mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.16, 32), 0xffffff); b.position.y = 0.08; g.add(b);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 32), mat(0x8fd3ff, { gloss: true })); w.position.y = 0.16; noOutline(w); g.add(w);
    const tower = mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 20), 0x9fd8ff); tower.position.y = 0.25; g.add(tower);
    const spout = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 10), mat(0xbfe8ff, { gloss: true })); spout.position.y = 0.35; spout.userData.spout = true; noOutline(spout); g.add(spout);
    g.userData.anim = 'fountain';
    return g;
  }
  if (id === 'feeder') {
    const hop = rbox(0.34, 0.42, 0.3, 0.06, 0xffd08a); hop.position.y = 0.33; g.add(hop);
    const win = rbox(0.2, 0.18, 0.02, 0.02, 0xfff3d6); win.position.set(0, 0.38, 0.152); noOutline(win); g.add(win);
    const kib = rbox(0.16, 0.08, 0.02, 0.02, 0xb5743e); kib.position.set(0, 0.32, 0.158); noOutline(kib); g.add(kib);
    const tray = rbox(0.38, 0.1, 0.24, 0.04, 0xffb36b); tray.position.set(0, 0.05, 0.2); g.add(tray);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), mat(0x7ad3a8)); light.position.set(0.11, 0.52, 0.152); noOutline(light); g.add(light);
    return g;
  }
  if (id === 'nosemat') {
    const m = rbox(0.85, 0.04, 0.6, 0.02, 0x9fd88f); m.position.y = 0.02; m.receiveShadow = true; g.add(m);
    const cols = [0xffd34d, 0xff9fb0, 0x8fb8ff, 0xffffff, 0x7ad3a8];
    for (let i = 0; i < 26; i++) { const t = ball(cols[i % 5], 0.045, 0.05, 0.045, { lo: true }); t.position.set(-0.36 + (i % 7) * 0.12, 0.06, -0.24 + Math.floor(i / 7) * 0.15); noOutline(t); g.add(t); }
    return g;
  }
  if (id === 'rope') {
    const cols = [0xff6f61, 0xffffff, 0x3a7bd5];
    for (let i = 0; i < 9; i++) { const k = ball(cols[i % 3], 0.05, 0.045, 0.05, { lo: true }); k.position.set(-0.24 + i * 0.06, 0.045, Math.sin(i * 0.8) * 0.04); g.add(k); }
    for (const x of [-0.3, 0.3]) { const knot = ball(0xff6f61, 0.075); knot.position.set(x, 0.07, 0); g.add(knot); }
    return g;
  }
  if (id === 'scratcher') {
    const base = rbox(0.5, 0.06, 0.5, 0.03, 0xb9a3ff); base.position.y = 0.03; g.add(base);
    const post = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 20), 0xd9b07a); post.position.y = 0.36; g.add(post);
    for (let i = 0; i < 7; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.008, 6, 20), mat(0xb98a55)); r.rotation.x = Math.PI / 2; r.position.y = 0.12 + i * 0.075; noOutline(r); g.add(r); }
    const top = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 24), 0xb9a3ff); top.position.y = 0.68; g.add(top);
    return g;
  }
  if (id === 'heatmat') {
    const m = rbox(0.9, 0.05, 0.7, 0.04, 0xffb39a); m.position.y = 0.025; m.receiveShadow = true; g.add(m);
    for (let i = 0; i < 4; i++) { const l = rbox(0.7, 0.006, 0.03, 0.003, 0xff8a70); l.position.set(0, 0.052, -0.24 + i * 0.16); noOutline(l); g.add(l); }
    const knob = rbox(0.1, 0.03, 0.06, 0.01, 0xffffff); knob.position.set(0.48, 0.02, 0.3); g.add(knob);
    return g;
  }
  if (id === 'purifier') {
    const body = rbox(0.34, 0.62, 0.3, 0.08, 0xf6f8fb); body.position.y = 0.31; g.add(body);
    const grill = rbox(0.22, 0.18, 0.02, 0.02, 0xd4dbe6); grill.position.set(0, 0.5, 0.152); noOutline(grill); g.add(grill);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), mat(0x7ad3a8)); led.position.set(0, 0.25, 0.152); noOutline(led); g.add(led);
    return g;
  }
  if (id === 'carrier') {
    const b = rbox(0.62, 0.4, 0.42, 0.08, 0xff9fb0); b.position.y = 0.2; g.add(b);
    const door = rbox(0.02, 0.26, 0.28, 0.02, 0xffffff); door.position.set(0.31, 0.2, 0); g.add(door);
    for (let i = 0; i < 4; i++) { const bar = rbox(0.012, 0.24, 0.012, 0.004, 0x888888); bar.position.set(0.322, 0.2, -0.09 + i * 0.06); noOutline(bar); g.add(bar); }
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 8, 20, Math.PI), mat(0xff8aa0)); h.position.y = 0.4; g.add(h);
    return g;
  }
  if (id === 'box') {
    const kraft = 0xd9b07a;
    const base = rbox(0.9, 0.05, 0.7, 0.02, kraft); base.position.y = 0.025; g.add(base);
    for (const [w, d, x, z] of [[0.9, 0.05, 0, 0.33], [0.9, 0.05, 0, -0.33], [0.05, 0.7, 0.43, 0], [0.05, 0.7, -0.43, 0]]) {
      const side = rbox(w, 0.32, d, 0.015, kraft); side.position.set(x, 0.16, z); g.add(side);
    }
    const flap = rbox(0.9, 0.03, 0.3, 0.01, 0xcfa36c); flap.position.set(0, 0.36, -0.46); flap.rotation.x = -0.6; g.add(flap);
    const towel = rbox(0.78, 0.05, 0.58, 0.03, 0xffffff); towel.position.y = 0.07; g.add(towel);
  } else if (id === 'bed') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.17, 18, 44), mat(0x8fb8ff)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.17; ring.castShadow = true;
    const pad = mesh(new THREE.CylinderGeometry(0.48, 0.5, 0.14, 44), 0xd6e4ff); pad.position.y = 0.08; pad.receiveShadow = true;
    const pil = ball(0xfff2b8, 0.18, 0.08, 0.12); pil.position.set(-0.1, 0.2, -0.22);
    g.add(ring, pad, pil);
  } else if (id === 'house') {
    const base = rbox(1.0, 0.75, 0.95, 0.06, 0xffd08a); base.position.y = 0.38; base.receiveShadow = true;
    const roofMat = 0xe86f5c;
    for (const s of [-1, 1]) { const r = rbox(0.66, 0.08, 1.1, 0.03, roofMat); r.position.set(s * 0.27, 0.92, 0); r.rotation.z = s * -0.72; g.add(r); }
    const door = new THREE.Mesh(new THREE.CircleGeometry(0.24, 32), new THREE.MeshBasicMaterial({ color: 0x5a3a2a }));
    door.position.set(0, 0.34, 0.481); noOutline(door);
    const doorB = mesh(new THREE.PlaneGeometry(0.48, 0.24), 0x5a3a2a, { noShadow: true }); doorB.position.set(0, 0.17, 0.481); noOutline(doorB);
    const sign = rbox(0.36, 0.12, 0.03, 0.02, 0xffffff); sign.position.set(0, 0.68, 0.49);
    g.add(base, door, doorB, sign);
  } else if (id === 'tower') {
    const post = mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 20), 0xe9d6b0); post.position.y = 0.75;
    const post2 = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 20), 0xe9d6b0); post2.position.set(0.28, 0.4, 0.15);
    const b1 = rbox(0.9, 0.1, 0.7, 0.04, 0xb9a3ff); b1.position.y = 0.06;
    const p1 = rbox(0.6, 0.08, 0.5, 0.04, 0xb9a3ff); p1.position.set(0.15, 0.84, 0.1);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 32), mat(0xb9a3ff)); p2.position.set(0, 1.52, 0); p2.castShadow = true;
    const toy = ball(0xff8fa0, 0.07); toy.position.set(-0.25, 1.1, 0.1);
    const str = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.38, 4), 0x555555); str.position.set(-0.25, 1.3, 0.1);
    const arm = mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 4), 0xe9d6b0); arm.rotation.z = Math.PI / 2; arm.position.set(-0.12, 1.48, 0.1);
    g.add(post, post2, b1, p1, p2, toy, str, arm);
  } else if (id === 'sofa') {
    const seat = rbox(1.5, 0.32, 0.8, 0.1, 0xff9f7a); seat.position.y = 0.3;
    const back = rbox(1.5, 0.6, 0.25, 0.1, 0xff9f7a); back.position.set(0, 0.62, -0.3);
    for (const s of [-1, 1]) { const a = rbox(0.24, 0.45, 0.8, 0.1, 0xff8a63); a.position.set(s * 0.68, 0.44, 0); g.add(a); }
    for (const s of [-1, 1]) { const c = rbox(0.6, 0.12, 0.6, 0.06, 0xffc2a8); c.position.set(s * 0.3, 0.5, 0.05); g.add(c); }
    for (const [x, z] of [[-0.62, 0.3], [0.62, 0.3], [-0.62, -0.3], [0.62, -0.3]]) { const l = mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.14, 10), 0x7a5236); l.position.set(x, 0.07, z); g.add(l); }
    g.add(seat, back);
  } else if (id === 'rug') {
    const r = mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.025, 64), 0xffffff, { recv: true, noShadow: true }); r.position.y = 0.013;
    const r2 = mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.03, 64), 0xffe08a, { recv: true, noShadow: true }); r2.position.y = 0.016;
    const r3 = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.035, 48), 0xffffff, { recv: true, noShadow: true }); r3.position.y = 0.019;
    noOutline(r); noOutline(r2); noOutline(r3);
    g.add(r, r2, r3);
  } else if (id === 'plant') {
    const pot = mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.4, 28), 0xf29a6b); pot.position.y = 0.2;
    const soil = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 28), 0x6b4a32); soil.position.y = 0.39;
    g.add(pot, soil);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2, h = 0.7 + (i % 3) * 0.18;
      const stem = mesh(new THREE.CylinderGeometry(0.012, 0.012, h, 5), 0x4f9e5f); stem.position.set(Math.cos(a) * 0.06, 0.4 + h / 2, Math.sin(a) * 0.06);
      stem.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      const leaf = ball(0x5cbf73, 0.2, 0.025, 0.15, { lo: true });
      leaf.position.set(Math.cos(a) * (0.06 + h * 0.34), 0.4 + h * 0.95, Math.sin(a) * (0.06 + h * 0.34)); leaf.rotation.set(Math.sin(a) * 0.5, -a, -Math.cos(a) * 0.5);
      g.add(stem, leaf);
    }
  } else if (id === 'lamp') {
    const base = mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.05, 28), 0x8a7a6a); base.position.y = 0.025;
    const pole = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.35, 10), 0x8a7a6a); pole.position.y = 0.7;
    const shade = mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.34, 32, 1, true), 0xfff1cf); shade.position.y = 1.45; shade.material.side = THREE.DoubleSide;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff3c4 })); bulb.position.y = 1.38; noOutline(bulb);
    const light = new THREE.PointLight(0xffd59a, 1.2, 3.2, 1.6); light.position.y = 1.35;
    g.add(base, pole, shade, bulb, light);
  } else if (id === 'toybox') {
    const box = rbox(0.7, 0.42, 0.5, 0.04, 0x7ec8ff); box.position.y = 0.21;
    const band = rbox(0.72, 0.08, 0.52, 0.02, 0xffffff); band.position.y = 0.32;
    const b1 = ball(0xff6f61, 0.12); b1.position.set(-0.15, 0.46, 0);
    const b2 = ball(0xffd34d, 0.1); b2.position.set(0.12, 0.45, 0.05);
    const bone = new THREE.Group(); const bm = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 10), 0xfff8ea); bm.rotation.z = Math.PI / 2; bone.add(bm);
    for (const s of [-1, 1]) for (const t of [-1, 1]) { const k = ball(0xfff8ea, 0.045); k.position.set(s * 0.13, t * 0.03, 0); bone.add(k); }
    bone.position.set(0.05, 0.46, -0.12); bone.rotation.set(0.3, 0.4, 0.5);
    g.add(box, band, b1, b2, bone);
  } else if (id === 'shelf') {
    const frame = new THREE.Group();
    for (const s of [-1, 1]) { const side = rbox(0.06, 1.3, 0.4, 0.02, 0xfffaf2); side.position.set(s * 0.55, 0.65, 0); frame.add(side); }
    for (const y of [0.04, 0.45, 0.86, 1.27]) { const b = rbox(1.16, 0.05, 0.4, 0.02, 0xfffaf2); b.position.y = y; frame.add(b); }
    const books = [[0xff9f7a, 0.12], [0x7ec8ff, 0.1], [0xffd34d, 0.14], [0x9fd98f, 0.1], [0xb9a3ff, 0.12]];
    let x = -0.45;
    for (const [c, w] of books) { const bk = rbox(w, 0.3 + w, 0.3, 0.01, c); bk.position.set(x + w / 2, 0.47 + 0.15 + w / 2, 0); frame.add(bk); x += w + 0.02; }
    const pot = mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.14, 16), 0xf29a6b); pot.position.set(0.3, 0.95, 0); frame.add(pot);
    const bush = ball(0x6cc489, 0.12); bush.position.set(0.3, 1.08, 0); frame.add(bush);
    const box = rbox(0.4, 0.28, 0.32, 0.03, 0xffc2a8); box.position.set(-0.2, 1.03, 0); frame.add(box);
    g.add(frame);
  } else if (id === 'teddy') {
    const body = ball(0xc98e5a, 0.2, 0.22, 0.18); body.position.y = 0.22;
    const head = ball(0xc98e5a, 0.17); head.position.set(0, 0.5, 0.02);
    const snout = ball(0xf3d6b5, 0.07, 0.055, 0.06); snout.position.set(0, 0.47, 0.17);
    const nose = ball(0x3a2622, 0.025, 0.02, 0.02, { gloss: true }); nose.position.set(0, 0.49, 0.23);
    g.add(body, head, snout, nose);
    for (const s of [-1, 1]) {
      const ear = ball(0xc98e5a, 0.065); ear.position.set(s * 0.13, 0.64, 0); g.add(ear);
      const eye = ball(0x1d1412, 0.022, 0.026, 0.015, { gloss: true }); eye.position.set(s * 0.065, 0.54, 0.15); g.add(eye);
      const arm = ball(0xc98e5a, 0.07, 0.11, 0.07); arm.position.set(s * 0.2, 0.25, 0.06); arm.rotation.z = s * 0.6; g.add(arm);
      const leg = ball(0xc98e5a, 0.08, 0.07, 0.11); leg.position.set(s * 0.11, 0.06, 0.12); g.add(leg);
    }
    const bow = ball(0xff6f8a, 0.07, 0.04, 0.03); bow.position.set(0, 0.36, 0.16); g.add(bow);
  } else if (id === 'table') {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 40), mat(0xfffaf2)); top.position.y = 0.5; top.castShadow = true;
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const l = mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.5, 10), 0xd9a46a); l.position.set(Math.cos(a) * 0.28, 0.25, Math.sin(a) * 0.28); l.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); g.add(l); }
    const cup = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 18), 0x7ec8ff); cup.position.set(0.1, 0.58, 0.05);
    const tea = ball(0xffd34d, 0.08); tea.position.set(-0.12, 0.6, -0.05);
    g.add(top, cup, tea);
  } else if (id === 'tangerine') {
    const bask = mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.2, 24, 1, true), 0xd9a46a); bask.position.y = 0.1; bask.material.side = THREE.DoubleSide;
    const bot = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 24), 0xd9a46a); bot.position.y = 0.01;
    g.add(bask, bot);
    for (const [x, y, z] of [[0, 0.2, 0], [0.12, 0.17, 0.08], [-0.12, 0.17, 0.06], [0.05, 0.17, -0.13], [-0.08, 0.3, -0.02]]) {
      const o = ball(0xff9a1f, 0.085, 0.075, 0.085); o.position.set(x, y, z); g.add(o);
      const lf = ball(0x4f9e5f, 0.03, 0.008, 0.018, { lo: true }); lf.position.set(x + 0.02, y + 0.075, z); g.add(lf);
    }
  }
  return g;
}

export function makeFurniture(item) {
  const def = CATALOG.find(c => c.id === item.type);
  const g = build(item.type, item);
  g.position.set(item.x, 0, item.z); g.rotation.y = item.rot || 0;
  g.userData.item = item; g.userData.def = def;
  g.traverse(o => { o.userData.furniture = g; });
  if (item.tint != null) applyTint(g, item.tint);
  return g;
}
// recolour a piece: its main colour (the biggest surfaces) takes the new hue, light and shade stay
export function applyTint(g, tint) {
  const groups = new Map(); g.updateMatrixWorld(true);
  g.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const m = o.userData.m0 || o.material; if (!m.color || m.isMeshBasicMaterial || (m.transparent && m.opacity < 0.9)) return;
    if (o.userData.c0 == null) { o.userData.m0 = m; o.userData.c0 = m.color.getHex(); }
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const sc = o.getWorldScale(new THREE.Vector3()), r = o.geometry.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z);
    const k = o.userData.c0, e = groups.get(k) || { w: 0, list: [] }; e.w += r * r; e.list.push(o); groups.set(k, e);
  });
  for (const e of groups.values()) for (const o of e.list) o.material = o.userData.m0;
  if (tint == null || !groups.size) return;
  const main = [...groups.entries()].sort((a, b) => b[1].w - a[1].w)[0];
  const t = new THREE.Color(tint).getHSL({}), c = new THREE.Color(main[0]).getHSL({});
  const l = Math.min(0.92, Math.max(0.18, c.l * 0.45 + t.l * 0.55));
  for (const o of main[1].list) { const m = o.userData.m0.clone(); m.color.setHSL(t.h, t.s * (t.s < 0.1 ? 1 : 0.85), l); o.material = m; }
}

export const STARTER_ROOM = {
  wall: 'plain', floor: 'plain', coins: 600, store: [], owned: { wall: ['plain'], floor: ['plain'] },
  items: [{ uid: 1, type: 'box', x: -1.7, z: -1.7, rot: 0.3 }]
};
export const DEFAULT_ROOM = {
  wall: 'stripe', floor: 'wood', coins: 600, store: [], owned: { wall: ['plain', 'stripe'], floor: ['plain', 'wood'] },
  items: [
    { uid: 1, type: 'rug', x: 0.3, z: 0.6, rot: 0 },
    { uid: 2, type: 'bed', x: -1.9, z: -1.6, rot: 0.4 },
    { uid: 3, type: 'plant', x: 2.45, z: -2.45, rot: 0 },
    { uid: 4, type: 'house', x: 1.2, z: -2.2, rot: -0.15 },
    { uid: 5, type: 'shelf', x: -2.6, z: 0.3, rot: Math.PI / 2 },
    { uid: 6, type: 'toybox', x: 2.2, z: 1.1, rot: -0.5 },
    { uid: 7, type: 'lamp', x: -2.55, z: -2.5, rot: 0 },
    { uid: 8, type: 'teddy', x: -1.2, z: -2.5, rot: 0.3 }
  ]
};

// static shell: floor, walls, window, baseboards, frames
export function buildShell(theme) {
  const g = new THREE.Group();
  const H = ROOM.half, WH = ROOM.wallH;
  const fl = new THREE.Mesh(new THREE.BoxGeometry(H * 2, 0.2, H * 2), mat(0xffffff, { map: floorTex(theme.floor), flat: true, rough: 0.6 }));
  fl.position.y = -0.1; fl.receiveShadow = true; fl.userData.floor = true; noOutline(fl);
  g.add(fl);
  const wt = wallTex(theme.wall);
  const back = new THREE.Mesh(new THREE.BoxGeometry(H * 2 + 0.2, WH, 0.16), mat(0xffffff, { map: wt, flat: true, rough: 0.9 }));
  back.position.set(-0.1 / 1, WH / 2 - 0.2, -H - 0.08); back.receiveShadow = true; noOutline(back);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.16, WH, H * 2), mat(0xffffff, { map: wt, flat: true, rough: 0.9 }));
  left.position.set(-H - 0.08, WH / 2 - 0.2, 0); left.receiveShadow = true; noOutline(left);
  g.add(back, left);
  // baseboards
  const bb1 = mesh(new THREE.BoxGeometry(H * 2, 0.14, 0.05), 0xffffff, { noShadow: true }); bb1.position.set(0, 0.07, -H + 0.02);
  const bb2 = mesh(new THREE.BoxGeometry(0.05, 0.14, H * 2), 0xffffff, { noShadow: true }); bb2.position.set(-H + 0.02, 0.07, 0);
  noOutline(bb1); noOutline(bb2); g.add(bb1, bb2);
  // window on back wall
  const win = new THREE.Group(); win.position.set(0.2, 1.45, -H + 0.01);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshBasicMaterial({ map: canvasTex(128, 96, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8fd3ff'); gr.addColorStop(1, '#dff4ff'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.fillStyle = '#7cc48b'; x.beginPath(); x.ellipse(30, h, 60, 26, 0, 0, 7); x.fill(); x.fillStyle = '#5fb07a'; x.beginPath(); x.ellipse(100, h + 4, 50, 30, 0, 0, 7); x.fill();
    x.fillStyle = '#fff'; for (const [cx, cy] of [[30, 24], [92, 34]]) { x.beginPath(); x.arc(cx, cy, 9, 0, 7); x.arc(cx + 11, cy - 3, 11, 0, 7); x.arc(cx + 22, cy, 8, 0, 7); x.fill(); }
  }) }));
  const frameC = 0xffffff;
  const ft = mesh(new THREE.BoxGeometry(1.6, 0.1, 0.1), frameC); ft.position.y = 0.55;
  const fb = mesh(new THREE.BoxGeometry(1.7, 0.12, 0.2), frameC); fb.position.set(0, -0.56, 0.05);
  const fls = mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), frameC); fls.position.x = -0.75;
  const frs = mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), frameC); frs.position.x = 0.75;
  const mid = mesh(new THREE.BoxGeometry(0.05, 1.0, 0.06), frameC);
  const midh = mesh(new THREE.BoxGeometry(1.4, 0.05, 0.06), frameC);
  if (theme.wall !== 'plain') for (const s of [-1, 1]) { const c = rbox(0.34, 1.35, 0.06, 0.03, 0xffb3ba); c.position.set(s * 0.98, -0.02, 0.08); win.add(c); }
  win.add(sky, ft, fb, fls, frs, mid, midh);
  noOutline(sky); g.add(win); g.userData.sky = sky;
  if (theme.wall === 'plain') { if (LOOK.id === 'C') addOutlines(g, 1.03); return g; }
  // wall frames
  const pic = (x, y, z, ry, color, draw) => {
    const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = ry;
    const fr = rbox(0.5, 0.6, 0.05, 0.02, 0xd9a46a); const art = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), new THREE.MeshBasicMaterial({ map: canvasTex(80, 100, draw) }));
    art.position.z = 0.03; noOutline(art); f.add(fr, art); g.add(f);
  };
  pic(-H + 0.02, 1.6, -1.2, Math.PI / 2, 0, (x, w, h) => { x.fillStyle = '#fff6e8'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff9f7a'; x.beginPath(); x.arc(40, 58, 16, 0, 7); x.fill(); for (const [dx, dy] of [[-16, -18], [-6, -26], [6, -26], [16, -18]]) { x.beginPath(); x.arc(40 + dx, 58 + dy, 6, 0, 7); x.fill(); } });
  pic(-H + 0.02, 1.75, 1.3, Math.PI / 2, 0, (x, w, h) => { x.fillStyle = '#e9f6ff'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff9a1f'; x.beginPath(); x.arc(40, 56, 22, 0, 7); x.fill(); x.fillStyle = '#4f9e5f'; x.beginPath(); x.ellipse(48, 32, 10, 5, -0.5, 0, 7); x.fill(); });
  // shelf on back wall with little items
  const ws = rbox(1.0, 0.06, 0.24, 0.02, 0xfffaf2); ws.position.set(-1.6, 1.85, -H + 0.12); g.add(ws);
  const c1 = ball(0x9fd98f, 0.1); c1.position.set(-1.9, 1.98, -H + 0.12); g.add(c1);
  const c2 = rbox(0.16, 0.22, 0.12, 0.02, 0x7ec8ff); c2.position.set(-1.55, 1.99, -H + 0.12); g.add(c2);
  const c3 = ball(0xffd34d, 0.07); c3.position.set(-1.25, 1.95, -H + 0.12); g.add(c3);
  if (LOOK.id === 'C') addOutlines(g, 1.03);
  return g;
}

// ---------- yard (outdoor) ----------
export function buildYard(theme) {
  const g = new THREE.Group();
  const H = ROOM.half;
  const grassTex = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#8fd17a'; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 2600; k++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(70,150,70,.35)' : 'rgba(190,240,150,.35)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 5); }
  }, [3, 3]);
  const ground = new THREE.Mesh(new THREE.BoxGeometry(H * 2 + 1.2, 0.3, H * 2 + 1.2), mat(0xffffff, { map: grassTex, flat: true, rough: 1 }));
  ground.position.y = -0.15; ground.receiveShadow = true; noOutline(ground); g.add(ground);
  const soil = mesh(new THREE.BoxGeometry(H * 2 + 1.2, 0.5, H * 2 + 1.2), 0x9b6b45, { noShadow: true }); soil.position.y = -0.55; noOutline(soil); g.add(soil);
  // house wall with door and window at the back
  const wall = new THREE.Mesh(new THREE.BoxGeometry(H * 2 + 1.2, 2.6, 0.2), mat(theme.wall === 'plain' ? 0xf7f3ee : 0xfff1dc, { flat: true, rough: 0.9 }));
  wall.position.set(0, 1.3, -H - 0.5); wall.receiveShadow = true; noOutline(wall); g.add(wall);
  const door = rbox(0.9, 1.7, 0.08, 0.04, 0x8a5a3a); door.position.set(-1.2, 0.85, -H - 0.38); g.add(door);
  const knob = ball(0xffd34d, 0.05, 0.05, 0.05, { metal: true, gloss: true }); knob.position.set(-0.9, 0.85, -H - 0.32); g.add(knob);
  const step = rbox(1.3, 0.12, 0.5, 0.04, 0xd8d2c8); step.position.set(-1.2, 0.06, -H - 0.15); g.add(step);
  const win = rbox(1.2, 0.8, 0.08, 0.04, 0xffffff); win.position.set(1.4, 1.5, -H - 0.38); g.add(win);
  const glass = mesh(new THREE.PlaneGeometry(1.0, 0.6), 0x9fd4ff, { noShadow: true }); glass.position.set(1.4, 1.5, -H - 0.33); noOutline(glass); g.add(glass);
  // wooden fence on the left and front
  const fenceC = 0xf3e1c4;
  const post = (x, z) => { const p = rbox(0.12, 0.8, 0.12, 0.03, fenceC); p.position.set(x, 0.4, z); g.add(p); const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.14, 4), mat(fenceC)); cap.position.set(x, 0.86, z); cap.rotation.y = Math.PI / 4; g.add(cap); };
  for (let z = -H; z <= H + 0.01; z += 0.6) post(-H - 0.3, z);
  for (let x = -H; x <= H + 0.01; x += 0.6) post(x, H + 0.3);
  for (const y of [0.3, 0.6]) {
    const r1 = rbox(0.06, 0.08, H * 2 + 0.2, 0.02, fenceC); r1.position.set(-H - 0.3, y, 0.05); g.add(r1);
    const r2 = rbox(H * 2 + 0.2, 0.08, 0.06, 0.02, fenceC); r2.position.set(0.05, y, H + 0.3); g.add(r2);
  }
  // tangerine tree
  const tree = new THREE.Group(); tree.position.set(2.2, 0, -1.9);
  const trunk = mesh(new THREE.CylinderGeometry(0.1, 0.15, 1.1, 12), 0x8a5a3a); trunk.position.y = 0.55; tree.add(trunk);
  for (const [x, y, z, r] of [[0, 1.45, 0, 0.62], [0.35, 1.25, 0.2, 0.42], [-0.35, 1.3, -0.1, 0.45], [0.1, 1.85, -0.1, 0.42]]) { const c = ball(0x4fa65f, r, r * 0.9, r); c.position.set(x, y, z); tree.add(c); }
  for (const [x, y, z] of [[0.45, 1.5, 0.35], [-0.3, 1.2, 0.38], [0.1, 1.95, 0.32], [-0.55, 1.55, 0.05], [0.6, 1.15, -0.1], [0.25, 1.35, 0.55]]) { const o = ball(0xff9a1f, 0.08, 0.07, 0.08); o.position.set(x, y, z); tree.add(o); }
  g.add(tree);
  // a big round pool: deep enough for the pet to swim in (water up to its tummy)
  const pool = new THREE.Group(); pool.position.set(1.35, 0, 1.4);
  const PR = 1.28;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(PR, 0.19, 16, 56), mat(0x7ec8ff)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.2; rim.castShadow = true; pool.add(rim);
  const rim2 = new THREE.Mesh(new THREE.TorusGeometry(PR + 0.02, 0.07, 10, 56), mat(0xffffff)); rim2.rotation.x = Math.PI / 2; rim2.position.y = 0.38; pool.add(rim2);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(PR - 0.1, PR - 0.1, 0.34, 48, 1, true), mat(0x5fb8f0)); inner.material.side = THREE.BackSide; inner.position.y = 0.17; noOutline(inner); pool.add(inner);
  const floor = mesh(new THREE.CircleGeometry(PR - 0.1, 48), 0x4aa8e8, { noShadow: true }); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.012; noOutline(floor); pool.add(floor);
  const water = new THREE.Mesh(new THREE.CircleGeometry(PR - 0.06, 56), new THREE.MeshPhysicalMaterial({ color: 0x8fdcff, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.72 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.3; noOutline(water); pool.add(water);
  const duck = ball(0xffd34d, 0.1, 0.085, 0.12); duck.position.set(0.3, 0.34, 0.2);
  const beak = ball(0xff8a3d, 0.035, 0.02, 0.04); beak.position.set(0, 0.02, 0.12); duck.add(beak);
  const dh = ball(0xffd34d, 0.06); dh.position.set(0, 0.08, 0.07); duck.add(dh); pool.add(duck);
  const tube = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.08, 12, 28), mat(0xff8fa0)); tube.rotation.x = Math.PI / 2; tube.position.set(-0.45, 0.32, -0.35); pool.add(tube);
  g.add(pool); g.userData.water = water; g.userData.duck = duck; g.userData.waterY = 0.3; g.userData.poolR = PR;
  // flower bed along the fence
  for (let i = 0; i < 9; i++) {
    const x = -H + 0.1, z = -2 + i * 0.45;
    const st = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5), 0x4f9e5f); st.position.set(x, 0.15, z); g.add(st);
    const fl = ball([0xff8fa0, 0xffd34d, 0xffffff, 0xb9a3ff][i % 4], 0.07, 0.05, 0.07, { lo: true }); fl.position.set(x, 0.32, z); g.add(fl);
  }
  // stepping stones
  for (let i = 0; i < 5; i++) { const s = mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 16), 0xd8d2c8, { recv: true }); s.position.set(-1.2 + i * 0.25, 0.02, -2.4 + i * 0.55); noOutline(s); g.add(s); }
  if (LOOK.id === 'C') addOutlines(g, 1.03);
  g.userData.yard = true; g.userData.tree = tree; g.userData.pool = pool;
  g.userData.obstacles = [{ x: 2.2, z: -1.9, r: 0.55 }, { x: 1.35, z: 1.4, r: 1.45 }];
  return g;
}
