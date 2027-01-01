import * as THREE from 'three';
import { texture as designTex } from './design.js';
import { LOOK, mat, ball, mesh, lerp, SPH_LO, addFur, addOutlines } from './lib.js';
import { aiLook } from './ailook.js';
import { tidyShells, velvet } from './fur.js';

export const BREEDS = {
  dog: [
    { id: 'pom', name: '포메라니안', main: 0xffffff, sub: 0xffffff, ear: 'small', tail: 'over', fluff: 3, legK: 0.6, snout: 0.62, collar: 0x7ec8ff,
      coats: [['하양', 0xffffff, 0xffffff], ['크림', 0xfbe3c0, 0xfff4e2], ['오렌지', 0xf2a35c, 0xffe0bd]] },
    { id: 'maltese', name: '말티즈', main: 0xfbf6ef, sub: 0xffffff, ear: 'flop', tail: 'plume', fluff: 1, legK: 0.9, snout: 0.8, collar: 0xff6f8a,
      coats: [['하양', 0xfbf6ef, 0xffffff]] },
    { id: 'shiba', name: '시바', main: 0xe1934f, sub: 0xfff1df, ear: 'point', tail: 'curl', legK: 1, snout: 1, mask: true, collar: 0x3a7bd5,
      coats: [['적색', 0xe1934f, 0xfff1df], ['흑갈색', 0x3a2f2b, 0xf3e3c9], ['크림', 0xf3dcb8, 0xfff8ee]] },
    { id: 'corgi', name: '웰시코기', main: 0xeb9f56, sub: 0xffffff, ear: 'big', tail: 'stub', legK: 0.55, snout: 1, mask: true, long: 1.2, collar: 0x2f9e8f,
      coats: [['레드', 0xeb9f56, 0xffffff], ['세이블', 0xb9773f, 0xffffff], ['트라이', 0x3a3133, 0xffffff]] },
    { id: 'poodle', name: '토이 푸들', main: 0xb6774b, sub: 0xc48659, ear: 'flop', tail: 'pom', fluff: 2, legK: 1, snout: 0.9, collar: 0xffc23d,
      coats: [['갈색', 0xb6774b, 0xc48659], ['살구', 0xf0b37a, 0xf6c693], ['검정', 0x2d2a2c, 0x3a3638]] },
    { id: 'jindo', name: '진돗개', main: 0xf6eee2, sub: 0xfffaf3, ear: 'point', tail: 'curl', legK: 1.05, snout: 1.1, collar: 0xe0453a,
      coats: [['백구', 0xf6eee2, 0xfffaf3], ['황구', 0xdca664, 0xf6e2c4]] }
  ],
  cat: [
    { id: 'cheese', name: '치즈 코숏', main: 0xf2b064, sub: 0xfff3e3, ear: 'cat', tail: 'long', stripe: 0xd98a3e, eye: 0x5b8a2a, collar: 0x3a7bd5,
      coats: [['치즈', 0xf2b064, 0xfff3e3, 0xd98a3e], ['고등어', 0x8f8a80, 0xf1ece4, 0x5e5a54], ['삼색', 0xf4efe8, 0xffffff, 0xd98a3e]] },
    { id: 'russian', name: '러시안 블루', main: 0x8f9cad, sub: 0x9aa6b6, ear: 'cat', tail: 'long', eye: 0x2f9a5c, collar: 0xff6f8a,
      coats: [['블루', 0x8f9cad, 0x9aa6b6]] },
    { id: 'fold', name: '스코티시 폴드', main: 0xeadfce, sub: 0xfffaf2, ear: 'fold', tail: 'long', stripe: 0xc9b49a, eye: 0xc98a1c, collar: 0x8a6cff,
      coats: [['크림', 0xeadfce, 0xfffaf2, 0xc9b49a], ['실버', 0xc8ccd2, 0xf2f3f5, 0x8f949c]] },
    { id: 'tux', name: '턱시도', main: 0x2e2c33, sub: 0xffffff, ear: 'cat', tail: 'long', eye: 0xd9a81c, mask: true, collar: 0xe0453a,
      coats: [['턱시도', 0x2e2c33, 0xffffff]] }
  ]
};
export const EYES = [['갈색', null], ['초록', 0x2f9a5c], ['파랑', 0x3a7bd5], ['호박', 0xd9a81c]];
export const STAGES = [
  { id: 'newborn', name: '갓난아기', g: 0 },
  { id: 'baby', name: '아기', g: 0.3 },
  { id: 'kid', name: '어린이', g: 0.55 },
  { id: 'teen', name: '청소년', g: 0.8 },
  { id: 'adult', name: '어른', g: 1 }
];

function arcTube(points, r, color) {
  const curve = new THREE.CatmullRomCurve3(points);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, r, 6, false), new THREE.MeshBasicMaterial({ color }));
  m.userData.noOutline = true; m.raycast = () => {};
  return m;
}

// opts: { coat: index, eye: index, g: growth 0..1 override, weight: 0..1 (0.5 normal), dirt: 0..1, old: 0..1, outfit: {head, neck, body, face} }
// the 'AI 강아지' look (picked Dec 30): rounder head, bigger glossy eyes, plump body, short thick legs, fluffy paws
const AI_K = { head: 1.06, eye: 1.22, snout: 1.1, cheek: 1.12, blush: 0.6, mw: 1.05, legW: 1.35, paw: 1.3, plump: 1.1, leg: 1.05 };
const AI_FUR = { shiba: { len: 0.035, dens: 210 }, maltese: { len: 0.075, dens: 150, droop: 0.55 }, pom: { len: 0.07, dens: 160, droop: 0.4 }, poodle: { len: 0.06, dens: 180, droop: 0.12 }, cheese: { len: 0.04, dens: 200 } };
export function buildPet(sp, breedId, stageId, opts = {}) {
  const ai = opts.ai !== false && LOOK.id !== 'C';
  const K = Object.assign({ legW: 1, paw: 1, plump: 1, head: 1, leg: 1, body: 1, snout: 1, eye: 1, blush: 1, cheek: 1, mw: 1, ear: 1, neck: 0, fur: 1 }, ai ? AI_K : {}, opts.K || {});
  const furOut = LOOK.id === 'B' ? 0.07 * K.fur : 0;
  const base = BREEDS[sp].find(b => b.id === breedId) || BREEDS[sp][0];
  const coat = base.coats && base.coats[opts.coat || 0];
  const breed = { ...base };
  if (coat) { breed.main = coat[1]; breed.sub = coat[2]; if (coat[3]) breed.stripe = coat[3]; }
  if (opts.eye && EYES[opts.eye]) breed.eye = EYES[opts.eye][1];
  if (opts.dirt > 0.55) { const k = 1 - (opts.dirt - 0.55) * 0.5; breed.main = new THREE.Color(breed.main).multiplyScalar(k).lerp(new THREE.Color(0x9a8a78), (opts.dirt - 0.55) * 0.6).getHex(); breed.sub = new THREE.Color(breed.sub).multiplyScalar(k).lerp(new THREE.Color(0x9a8a78), (opts.dirt - 0.55) * 0.6).getHex(); }
  const g = opts.g ?? (STAGES.find(s => s.id === stageId) || STAGES[1]).g;
  const cat = sp === 'cat';
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const P = { root, body, g, cat, breed, fur: [] };

  const scaleAll = lerp(0.6, 1.0, g);
  const headR = lerp(0.62, 0.5, g) * K.head;
  const legLen = lerp(0.06, 0.34, g) * (breed.legK || 1) * (cat ? 0.95 : 1) * K.leg;
  const bodyLen = lerp(0.52, 0.72, g) * (breed.long || 1) * K.body;
  const wk = 0.85 + (opts.weight ?? 0.5) * 0.5;
  const bodyW = (cat ? 0.45 : 0.5) * wk * K.plump;
  const bodyY = legLen + 0.36;
  const furLen = breed.fluff ? 0.09 : 0.05;
  P.dims = { headR, legLen, bodyLen, bodyY, bodyW }; P.K = K;
  // how far the fluff stands out: clothes and collars sit this much further out so they show on top of it
  P.pad = ai ? ((AI_FUR[breed.id] || {}).len ?? (breed.fluff ? 0.06 : 0.04)) + 0.03 : 0;
  P.bodyParts = [];
  P.opts = opts;

  // torso: two overlapping ellipsoids for a pear shape (chest fuller than hips)
  const torso = ball(breed.main, bodyW, 0.44, bodyLen);
  torso.position.set(0, bodyY, 0); body.add(torso); P.bodyParts.push(torso); P.fur.push([torso, breed.main, furLen, 44]);
  const hips = ball(breed.main, bodyW * 0.92, 0.4, bodyLen * 0.55);
  hips.position.set(0, bodyY - 0.03, -bodyLen * 0.42); body.add(hips); P.hips = hips; if (K.plump > 1) P.fur.push([hips, breed.main, furLen, 44]);
  if (K.plump > 1) { // a soft round belly and chubby haunches, like a puppy
    const belly = ball(breed.sub, bodyW * 0.8, 0.3, bodyLen * 0.7); belly.position.set(0, bodyY - 0.16, 0.02); body.add(belly); P.bodyParts.push(belly); P.fur.push([belly, breed.sub, furLen, 44]);
    for (const sx of [-1, 1]) { const hm = ball(breed.main, 0.2, 0.24, 0.26); hm.position.set(sx * bodyW * 0.62, bodyY - 0.1, -bodyLen * 0.5); body.add(hm); P.fur.push([hm, breed.main, furLen, 40]); }
  }
  const chest = ball(breed.sub, bodyW * 0.74, 0.36, bodyLen * 0.5);
  chest.position.set(0, bodyY - 0.05, bodyLen * 0.46); body.add(chest); P.bodyParts.push(chest); P.fur.push([chest, breed.sub, furLen, 44]);
  if (breed.fluff === 3) { // pomeranian mane: a big soft ring of fluff around neck and chest
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const t = ball(breed.main, 0.2, 0.2, 0.16, { lo: true });
      t.position.set(Math.cos(a) * 0.3, bodyY + 0.2 + Math.sin(a) * 0.22, bodyLen * 0.62 + (Math.sin(a) < 0 ? 0.08 : 0));
      body.add(t); P.fur.push([t, breed.main, furLen, 40]);
    }
    for (const sx of [-1, 1]) { const b = ball(breed.main, 0.3, 0.32, 0.36); b.position.set(sx * 0.16, bodyY + 0.02, -bodyLen * 0.1); body.add(b); P.fur.push([b, breed.main, furLen, 40]); }
  }
  if (breed.fluff || cat) { // chest ruff tufts
    for (const s of [-1, 0, 1]) {
      const t = ball(breed.sub, 0.11, 0.13, 0.09, { lo: true });
      t.position.set(s * 0.12, bodyY + 0.08 - Math.abs(s) * 0.04, bodyLen * 0.86); body.add(t);
    }
  }

  // legs: hip pivot -> upper capsule -> paw with toes
  P.legs = [];
  const legGeo = new THREE.CapsuleGeometry(0.12 * K.legW, Math.max(legLen, 0.02), 8, 16);
  const legSpots = [[-0.25, bodyLen * 0.52, 1], [0.25, bodyLen * 0.52, 1], [-0.25, -bodyLen * 0.55, 0], [0.25, -bodyLen * 0.55, 0]];
  for (const [x, z, front] of legSpots) {
    const pivot = new THREE.Group(); pivot.position.set(x, bodyY - 0.18, z);
    const leg = mesh(legGeo, front ? breed.sub : breed.main);
    P.fur.push([leg, front ? breed.sub : breed.main, furLen * 0.55, 40]);
    leg.position.y = -legLen / 2 - 0.04;
    pivot.add(leg);
    const pk = K.paw;
    const paw = ball(breed.sub, 0.135 * pk, 0.085 * pk, 0.16 * pk, { lo: true });
    paw.position.set(0, -legLen - 0.1, 0.035); pivot.add(paw);
    if (pk > 1) P.fur.push([paw, breed.sub, furLen * 0.45, 40]);
    for (const tx of [-0.055, 0, 0.055]) { // toe bumps
      const toe = ball(breed.sub, 0.045 * pk, 0.04 * pk, 0.045 * pk, { lo: true });
      toe.position.set(tx * pk, -legLen - 0.085, 0.035 + 0.125 * pk); pivot.add(toe);
      if (pk > 1) P.fur.push([toe, breed.sub, furLen * 0.3, 40]);
    }
    if (pk > 1) { // pink toe beans under the paw: they show when the pet sits or lies
      const pad = ball(0xf3a3a8, 0.07, 0.02, 0.06, { lo: true }); pad.position.set(0, -legLen - 0.175, 0.02); pivot.add(pad);
      for (const tx of [-0.06, 0, 0.06]) { const b = ball(0xf3a3a8, 0.026, 0.014, 0.026, { lo: true }); b.position.set(tx * pk, -legLen - 0.172, 0.12 * pk); pivot.add(b); }
    }
    pivot.userData.front = front; pivot.userData.baseY = pivot.position.y;
    body.add(pivot); P.legs.push(pivot);
  }

  // neck filler
  const neck = ball(breed.main, bodyW * 0.62, 0.3, 0.3);
  neck.position.set(0, bodyY + 0.22, bodyLen * 0.55); body.add(neck);
  if (K.neck) { const nk = ball(breed.mask ? breed.sub : breed.main, bodyW * 0.5, 0.26 + K.neck * 0.8, 0.26); nk.position.set(0, bodyY + 0.3 + K.neck * 0.5, bodyLen * 0.58 + K.neck * 0.3); nk.rotation.x = 0.35; body.add(nk); P.fur.push([nk, breed.main, furLen, 40]); }

  // collar with tag
  const pd = P.pad;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24 + pd * 1.4, 0.035 + pd * 0.2, 10, 32), mat(breed.collar));
  collar.position.set(0, bodyY + 0.2, bodyLen * 0.6 + pd * 0.6); collar.rotation.x = Math.PI / 2 - 0.5; collar.castShadow = true;
  body.add(collar); P.collar = collar;
  const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 20), mat(0xffd34d, { metal: true, gloss: true }));
  tag.rotation.x = Math.PI / 2; if (pd) { tag.position.set(0, bodyY - 0.13, bodyLen * 0.98 + pd + 0.03); tag.rotation.x = Math.PI / 2 - 0.25; tag.scale.setScalar(1.25); } else tag.position.set(0, bodyY + 0.03, bodyLen * 0.6 + 0.24); body.add(tag);
  P.tag = tag;

  // head
  const head = new THREE.Group();
  head.position.set(0, bodyY + 0.44 * (0.6 + 0.4 * K.head) + K.neck + (1 - g) * 0.05, bodyLen * 0.64 + K.neck * 0.5);
  body.add(head); P.head = head;
  const skull = ball(breed.main, headR, headR * 0.93, headR * 0.92);
  skull.userData.part = 'head'; head.add(skull); P.fur.push([skull, breed.main, furLen, 40]);
  // cheek fluff
  for (const s of [-1, 1]) {
    const ch = ball(breed.mask ? breed.sub : breed.main, headR * 0.42 * K.cheek, headR * 0.36 * K.cheek, headR * 0.4 * K.cheek);
    ch.position.set(s * headR * 0.52, -headR * 0.28, headR * 0.28); ch.userData.part = 'head'; head.add(ch);
    P.fur.push([ch, breed.mask ? breed.sub : breed.main, furLen, 40]);
  }
  if (breed.mask) {
    const face = ball(breed.sub, headR * 0.6, headR * 0.48, headR * 0.5);
    face.position.set(0, -headR * 0.32, headR * 0.5); face.userData.part = 'head'; head.add(face);
    P.fur.push([face, breed.sub, furLen * 0.7, 40]);
    if (!cat) { // shiba/corgi eyebrow dots
      for (const s of [-1, 1]) {
        const d = ball(breed.sub, headR * 0.07, headR * 0.05, headR * 0.03, { lo: true });
        const dir = new THREE.Vector3(s * 0.3, 0.42, 0.86).normalize().multiplyScalar(headR * 0.95);
        d.position.copy(dir); d.lookAt(dir.clone().multiplyScalar(2)); d.userData.part = 'head'; head.add(d);
      }
    }
  }
  if (breed.stripe) {
    for (const [x, s] of [[-0.12, 0.8], [0, 1], [0.12, 0.8]]) {
      const st = ball(breed.stripe, 0.035 * s, 0.012, 0.1 * s, { lo: true });
      st.position.set(x * headR / 0.5, headR * 0.86, headR * 0.38); st.rotation.x = 0.45; st.userData.part = 'head';
      st.userData.noOutline = true; head.add(st);
    }
  }
  if (breed.fluff) {
    const n = breed.fluff === 2 ? 7 : breed.fluff === 3 ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const f = ball(breed.main, headR * 0.34, headR * 0.3, headR * 0.34, { lo: true });
      f.position.set(Math.cos(a) * headR * 0.3, headR * 0.82, Math.sin(a) * headR * 0.25 - headR * 0.05);
      f.userData.part = 'head'; head.add(f); P.fur.push([f, breed.main, furLen, 40]);
    }
    if (breed.fluff === 1) { // little bow on top knot (maltese)
      const bow = new THREE.Group();
      for (const s of [-1, 1]) { const w = ball(breed.collar, 0.07, 0.05, 0.04, { lo: true }); w.position.x = s * 0.07; w.rotation.z = s * 0.4; bow.add(w); }
      const k = ball(breed.collar, 0.035, 0.035, 0.035, { lo: true }); bow.add(k);
      bow.position.set(headR * 0.25, headR * 1.05, 0); bow.rotation.z = -0.3; head.add(bow);
    }
  }

  // muzzle, nose, mouth
  const snoutK = (breed.snout || 1) * (cat ? 0.7 : lerp(0.75, 1.15, g)) * K.snout;
  let mouthZ, mouthY;
  if (cat) {
    for (const s of [-1, 1]) {
      const m = ball(breed.sub, headR * 0.2, headR * 0.16, headR * 0.16);
      m.position.set(s * headR * 0.15, -headR * 0.3, headR * 0.82); m.userData.part = 'head'; head.add(m); P.fur.push([m, breed.sub, furLen * 0.5, 40]);
    }
    mouthZ = headR * 0.97; mouthY = -headR * 0.33;
    // whiskers
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) {
      const w = arcTube([
        new THREE.Vector3(s * headR * 0.28, -headR * 0.3 + k * headR * 0.05, headR * 0.86),
        new THREE.Vector3(s * headR * 0.62, -headR * 0.28 + k * headR * 0.09, headR * 0.8),
        new THREE.Vector3(s * headR * 0.92, -headR * 0.24 + k * headR * 0.14, headR * 0.62)
      ], 0.006, 0x6b5a52);
      head.add(w);
    }
  } else {
    const m = ball(opts.old > 0.3 ? new THREE.Color(breed.sub).lerp(new THREE.Color(0xe8e8e8), opts.old).getHex() : breed.sub, headR * 0.36 * K.mw, headR * 0.27 * K.mw, headR * 0.3 * snoutK);
    m.position.set(0, -headR * 0.3, headR * (0.72 + 0.12 * snoutK)); m.userData.part = 'head'; head.add(m);
    P.fur.push([m, breed.sub, furLen * 0.5, 40]);
    mouthZ = headR * (0.72 + 0.12 * snoutK) + headR * 0.3 * snoutK * 0.92; mouthY = -headR * 0.36;
  }
  const nose = ball(cat ? 0xf29aa5 : 0x2b2120, headR * (cat ? 0.07 : 0.12), headR * (cat ? 0.05 : 0.085), headR * 0.07, { gloss: true });
  P.nose = nose; nose.position.set(0, -headR * (cat ? 0.2 : 0.15), headR * (cat ? 0.98 : 0.86 + 0.28 * snoutK) + headR * furOut); head.add(nose);
  // "w" mouth
  const mw = headR * 0.11;
  for (const s of [-1, 1]) {
    head.add(arcTube([
      new THREE.Vector3(0, mouthY + headR * 0.05, mouthZ),
      new THREE.Vector3(s * mw * 0.5, mouthY - headR * 0.02, mouthZ),
      new THREE.Vector3(s * mw, mouthY + headR * 0.03, mouthZ - headR * 0.03)
    ], headR * 0.014, 0x3a2622));
  }
  // tongue (shown when happy)
  const tongue = ball(0xff7f96, headR * 0.08, headR * 0.035, headR * 0.1, { gloss: true });
  tongue.position.set(0, mouthY - headR * 0.06, mouthZ - headR * 0.02); tongue.rotation.x = 0.5;
  tongue.visible = false; tongue.userData.noOutline = true; head.add(tongue); P.tongue = tongue;
  P.mouthLocal = new THREE.Vector3(0, mouthY - headR * 0.08, mouthZ + headR * 0.04); // tip of the muzzle, for eating and drinking
  tongue.userData.base = tongue.position.clone();

  // eyes: sclera-less big eyes with iris ring + pupil + two sparkles
  P.eyes = []; P.lids = [];
  const eyeColor = breed.eye || 0x3b2618;
  for (const s of [-1, 1]) {
    const grp = new THREE.Group();
    const dir = new THREE.Vector3(s * 0.37, 0.06, 0.93).normalize().multiplyScalar(headR * (0.9 + furOut * 1.6));
    grp.position.copy(dir); grp.lookAt(dir.clone().multiplyScalar(2));
    const eyeG = new THREE.Group();
    const e = ball(0x1d1412, headR * 0.145, headR * 0.175, headR * 0.08, { gloss: true }); e.userData.noOutline = true;
    const iris = new THREE.Mesh(new THREE.CircleGeometry(headR * 0.1, 28), new THREE.MeshBasicMaterial({ color: eyeColor }));
    iris.position.set(0, -headR * 0.03, headR * 0.079); iris.scale.y = 1.15;
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(headR * 0.06, 24), new THREE.MeshBasicMaterial({ color: 0x0d0907 }));
    pupil.position.set(0, -headR * 0.025, headR * 0.081); pupil.scale.y = cat ? 1.6 : 1.15;
    const hl = new THREE.Mesh(SPH_LO, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    hl.scale.set(headR * 0.048, headR * 0.058, headR * 0.02); hl.position.set(s * -headR * 0.035, headR * 0.065, headR * 0.084);
    const hl2 = hl.clone(); hl2.scale.multiplyScalar(0.5); hl2.position.set(s * headR * 0.045, -headR * 0.07, headR * 0.084);
    for (const o of [iris, pupil, hl, hl2]) { o.userData.noOutline = true; o.raycast = () => {}; }
    eyeG.add(e, iris, pupil, hl, hl2); grp.add(eyeG); eyeG.scale.setScalar(K.eye);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(headR * 0.12, headR * 0.028, 8, 20, Math.PI), new THREE.MeshBasicMaterial({ color: 0x3a2622 }));
    lid.userData.noOutline = true; lid.visible = false; lid.position.z = headR * 0.02;
    grp.add(lid);
    head.add(grp); P.eyes.push(eyeG); P.lids.push(lid);
  }
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.CircleGeometry(headR * 0.13, 24), new THREE.MeshBasicMaterial({ color: 0xff8fa0, transparent: true, opacity: 0.55 * K.blush, depthWrite: false }));
    const dir = new THREE.Vector3(s * 0.62, -0.25, 0.75).normalize().multiplyScalar(headR * 0.99);
    b.position.copy(dir); b.lookAt(dir.clone().multiplyScalar(2)); b.userData.noOutline = true; b.raycast = () => {};
    head.add(b);
  }

  // ears
  P.ears = [];
  const droop = 1 - g;
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    let ear;
    if (breed.ear === 'flop') {
      pivot.position.set(s * headR * 0.78, headR * 0.35, -headR * 0.05);
      ear = ball(breed.main, headR * 0.26, headR * 0.5, headR * 0.14);
      ear.position.set(s * headR * 0.08, -headR * 0.38, 0);
      pivot.rotation.z = s * 0.25;
      P.fur.push([ear, breed.main, furLen * 1.2, 40]);
    } else if (breed.ear === 'fold') {
      pivot.position.set(s * headR * 0.42, headR * 0.86, headR * 0.12);
      ear = ball(breed.main, headR * 0.24, headR * 0.11, headR * 0.22);
      ear.position.set(0, headR * 0.04, headR * 0.1); pivot.rotation.x = 0.75; pivot.rotation.z = s * -0.35;
      P.fur.push([ear, breed.main, furLen, 40]);
    } else {
      const big = (breed.ear === 'big' ? 1.3 : breed.ear === 'small' ? 0.72 : 1) * K.ear;
      const w = (cat ? 0.3 : 0.26) * headR * big, hgt = (cat ? 0.55 : 0.6) * headR * big;
      pivot.position.set(s * headR * (cat ? 0.5 : breed.ear === 'small' ? 0.42 : 0.48), headR * (breed.ear === 'small' ? 0.8 : 0.7), -headR * 0.05);
      ear = new THREE.Mesh(new THREE.ConeGeometry(w, hgt, 16, 1), mat(breed.main)); ear.castShadow = true;
      ear.scale.z = 0.42;
      ear.position.y = hgt * 0.42;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(w * 0.62, hgt * 0.72, 16, 1), mat(0xffb3ba));
      inner.position.set(0, -hgt * 0.06, w * 0.2); inner.scale.z = 0.5; inner.userData.noOutline = true;
      ear.add(inner);
      pivot.rotation.z = s * -(0.28 + (cat ? 0.05 : 0));
      pivot.rotation.x = -0.1 + droop * (cat ? 0.2 : 0.9);
    }
    ear.userData.part = 'head';
    pivot.add(ear); head.add(pivot); P.ears.push(pivot);
  }

  // tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, bodyY + 0.12, -bodyLen * 0.92);
  body.add(tailPivot); P.tail = tailPivot;
  if (breed.tail === 'curl') {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.075, 12, 28, Math.PI * 1.55), mat(breed.main)); t.castShadow = true;
    t.rotation.set(0, Math.PI / 2, 0); t.position.set(0, 0.17, 0.02);
    tailPivot.add(t); P.fur.push([t, breed.main, furLen, 30]);
  } else if (breed.tail === 'stub') {
    const t = ball(breed.main, 0.1, 0.09, 0.09); t.position.set(0, 0.02, -0.04); tailPivot.add(t);
  } else if (breed.tail === 'pom') {
    const st = ball(breed.main, 0.05, 0.16, 0.05, { lo: true }); st.position.set(0, 0.12, -0.04); st.rotation.x = -0.5; tailPivot.add(st);
    const pom = ball(breed.main, 0.13, 0.13, 0.13); pom.position.set(0, 0.27, -0.12); tailPivot.add(pom); P.fur.push([pom, breed.main, furLen, 30]);
  } else if (breed.tail === 'over') {
    // fluffy plume that curls up and over the back
    const t = ball(breed.main, 0.2, 0.17, 0.3); t.position.set(0, 0.3, 0.18); t.rotation.x = 0.5; tailPivot.add(t);
    const t2 = ball(breed.main, 0.15, 0.13, 0.18); t2.position.set(0, 0.36, 0.42); tailPivot.add(t2);
    P.fur.push([t, breed.main, furLen * 1.4, 30], [t2, breed.main, furLen * 1.4, 30]);
  } else if (breed.tail === 'plume') {
    const t = ball(breed.main, 0.12, 0.26, 0.12); t.position.set(0, 0.2, -0.05); t.rotation.x = -0.6; tailPivot.add(t);
    P.fur.push([t, breed.main, furLen * 1.4, 30]);
  } else {
    P.tailSegs = [];
    let parent = tailPivot;
    const n = 7;
    for (let i = 0; i < n; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0 : 0.09 * lerp(0.6, 1, g), i === 0 ? -0.02 : 0);
      const color = breed.stripe && i % 2 ? breed.stripe : (breed.mask && i === n - 1 ? breed.sub : breed.main);
      const tw = K.plump > 1 ? 1.45 : 1;
      const b = ball(color, (0.066 - i * 0.003) * tw, 0.075 * (tw > 1 ? 1.15 : 1), (0.066 - i * 0.003) * tw, { lo: true });
      b.position.y = 0.04; seg.add(b); if (tw > 1) P.fur.push([b, color, furLen * 0.6, 40]);
      seg.rotation.x = i === 0 ? -0.9 : 0.17;
      parent.add(seg); parent = seg; P.tailSegs.push(seg);
    }
  }

  dressUp(P, opts.outfit || {});
  root.scale.setScalar(scaleAll);
  P.scale = scaleAll;
  P.newborn = g < 0.1;
  if (ai) aiLook(P, breed, Object.assign({}, AI_FUR[breed.id] || (breed.fluff ? { len: 0.06, dens: 135, droop: 0.35 } : {}), opts.shells ? { shells: opts.shells } : {}));
  else if (LOOK.id === 'B') for (const [m, c, len, d] of P.fur) addFur(m, c, len / Math.max(m.scale.x, 0.05) * 0.9 * K.fur, d);
  if (LOOK.id === 'C') addOutlines(root);
  return P;
}

// pose: sit (0..1), lie (0..1); walk phase drives legs
// leg phase offsets (fraction of a stride). legs: 0 right-front, 1 left-front, 2 right-hind, 3 left-hind
const WALK_OFF = [0.75, 0.25, 0.5, 0];   // four-beat walk: LH → LF → RH → RF, like a real dog or cat
const TROT_OFF = [0.5, 0, 0, 0.5];       // diagonal pairs together when running
const STANCE = 0.62;                     // share of the stride a paw stays on the floor
export const GAIT = { walkAmp: 0.42, runAmp: 0.72 };
// distance the body travels in one full stride, so paws don't slide on the floor
export function strideLen(P, gait = 0) {
  const amp = GAIT.walkAmp + (GAIT.runAmp - GAIT.walkAmp) * gait;
  const leg = (P.dims.legLen + 0.1) * (P.scale || 1);
  return Math.max(0.05, 2 * leg * Math.sin(amp) / (STANCE - 0.12 * gait));
}
const smooth = u => u * u * (3 - 2 * u);
export function applyPose(P, sit, lie, walk, walkAmp, gait = 0) {
  const { bodyLen, legLen } = P.dims;
  const nb = P.newborn ? 1 : 0;
  const L = Math.max(lie, nb);
  const w = walkAmp * (1 - L) * (1 - sit);
  const amp = GAIT.walkAmp + (GAIT.runAmp - GAIT.walkAmp) * gait;
  const stance = STANCE - 0.12 * gait;
  const cyc = walk / (Math.PI * 2);
  // body: a gentle double dip per stride when walking, a springy bounce when running
  const bob = gait > 0.5 ? Math.abs(Math.sin(walk)) * (0.02 + 0.03 * gait) : (1 - Math.cos(walk * 2)) * 0.008;
  P.body.rotation.x = -0.42 * sit * (1 - L) + Math.sin(walk * 2) * (0.012 + 0.03 * gait) * w;
  P.body.rotation.z = Math.sin(walk) * (0.03 - 0.015 * gait) * w;
  P.body.position.y = -(legLen * 0.6 + 0.02) * sit * (1 - L) - (legLen - 0.02) * L + bob * w;
  P.body.position.z = -bodyLen * 0.18 * sit * (1 - L);
  P.legs.forEach((l, i) => {
    const front = l.userData.front;
    const off = WALK_OFF[i] + (TROT_OFF[i] - WALK_OFF[i]) * gait;
    let u = (cyc + off) % 1; if (u < 0) u += 1;
    let rx, lift = 0;
    if (u < stance) rx = -amp + 2 * amp * (u / stance); // paw planted: body passes over it
    else { const v = (u - stance) / (1 - stance); rx = amp - 2 * amp * smooth(v); lift = Math.sin(v * Math.PI); } // swing forward, paw lifted
    rx *= w;
    l.position.y = l.userData.baseY + lift * (0.05 + 0.04 * gait) * w;
    rx += (front ? -0.1 : 0.1) * lift * w; // bend through the swing so it reads like a knee
    rx += front ? 0.42 * sit : -1.0 * sit;
    rx = lerp(rx, front ? -1.35 : 1.25, L);
    l.rotation.x = rx;
    l.scale.y = lerp(1, 0.75, L);
  });
  // head stays steady against the body bob, with a small nod as the front paws land
  if (P.head.userData.baseY === undefined) P.head.userData.baseY = P.head.position.y;
  P.head.position.y = P.head.userData.baseY - bob * 0.6 * w;
}

// ---------- clothes & accessories ----------
export const WEAR = [
  { id: 'ribbon', slot: 'head', name: '리본', price: 60, color: 0xff4f80 },
  { id: 'tag', slot: 'neck', name: '이름표', price: 80, color: 0xffd34d },
  { id: 'scarf', slot: 'neck', name: '반다나', price: 120, color: 0x3a7bd5 },
  { id: 'glasses', slot: 'face', name: '동글 안경', price: 150, color: 0x3a2622 },
  { id: 'beanie', slot: 'head', name: '털모자', price: 200, color: 0xff9f7a },
  { id: 'crown', slot: 'head', name: '귤 모자', price: 220, color: 0xff9a1f },
  { id: 'tshirt', slot: 'body', name: '줄무늬 티', price: 150, color: 0x7ec8ff },
  { id: 'raincoat', slot: 'body', name: '노란 우비', price: 250, color: 0xffd34d },
  { id: 'sweater', slot: 'body', name: '겨울 니트', price: 400, color: 0xe0453a },
  { id: 'hanbok', slot: 'body', name: '꼬까 한복', price: 600, color: 0xff8fa0 },
  { id: 'mytee', slot: 'body', name: '내 디자인 티', price: 0, color: 0xffffff, custom: true },
  // the sheep suit: a normal price, free as a New Year gift until the end of January 2027 (Korea time)
  { id: 'sheep', slot: 'body', name: '아기 양 옷', price: 500, color: 0xfcfaf5, freeUntil: Date.parse('2027-02-01T00:00:00+09:00'), promo: '새해 선물' }
];
// what an item costs right now (free while its gift lasts)
export const wearFree = x => !!(x && x.freeUntil && Date.now() < x.freeUntil);
export const wearPrice = x => wearFree(x) ? 0 : (x?.price || 0);

// simple cloth patterns drawn once: stripes, knit ribs, the rainbow sleeve bands of a 꼬까 한복
const clothTex = {};
function cloth(kind, color) {
  const key = kind + color; if (clothTex[key]) return clothTex[key];
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const base = '#' + new THREE.Color(color).getHexString();
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  if (kind === 'stripe') { x.fillStyle = '#ffffff'; for (let i = 0; i < 8; i++) x.fillRect(0, i * 32 + 4, 256, 14); }
  if (kind === 'knit') {
    const dk = '#' + new THREE.Color(color).multiplyScalar(0.78).getHexString(), lt = '#' + new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.18).getHexString();
    for (let col = 0; col < 16; col++) for (let row = 0; row < 16; row++) { // little V stitches in columns
      const cx = col * 16 + 8, cy = row * 16 + 8; x.strokeStyle = (col + row) % 2 ? dk : lt; x.lineWidth = 4;
      x.beginPath(); x.moveTo(cx - 6, cy - 6); x.lineTo(cx, cy + 5); x.lineTo(cx + 6, cy - 6); x.stroke();
    }
    x.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) for (let k = 0; k < 8; k++) { x.beginPath(); x.arc(k * 32 + 16, 64 + i * 64, 5, 0, 7); x.fill(); } // snowflake dots
  }
  if (kind === 'saek') { const cols = ['#ff5a6e', '#ffd34d', '#5ccf7a', '#5aa9ff', '#b07cff', '#ffffff']; for (let i = 0; i < 12; i++) { x.fillStyle = cols[i % cols.length]; x.fillRect(0, i * 21.4, 256, 21.4); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  clothTex[key] = t; return t;
}
function clothMat(color, kind, opt = {}) {
  const m = mat(kind ? 0xffffff : color, opt);
  if (kind) { m.map = cloth(kind, color); if (kind === 'stripe') m.map.repeat.set(1, 1.5); m.needsUpdate = true; }
  return m;
}
// 양 옷: a whole-body sheep suit, soft and fuzzy like a baby's fleece onesie.
// Lumpy wool pieces (a bumpy ball shape) covered in short curly fleece; a hood with a round hole for the face and a fluffy rim.
// variants: a = white lamb with pink-lined floppy ears and a bow, b = cream lamb with curly horns, c = white with a cocoa face rim, ears and hooves
let BUMPY = null;
function bumpy() { // a ball with soft round lumps all over, like curly wool
  if (BUMPY) return BUMPY;
  const g = new THREE.SphereGeometry(1, 56, 40), p = g.attributes.position, v = new THREE.Vector3();
  const seeds = Array.from({ length: 70 }, () => new THREE.Vector3().randomDirection());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let h = 0;
    for (const sd of seeds) { const d = v.distanceTo(sd); h += Math.max(0, 1 - d / 0.38) ** 2; }
    v.multiplyScalar(1 + Math.min(0.11, h * 0.07)); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); BUMPY = g; return g;
}
function fleece(m, color, o = {}) { velvet(m, new THREE.Color(color).multiplyScalar(0.96).getHex()); tidyShells(m, color, { len: o.len ?? 0.04, dens: o.dens ?? 170, shells: o.shells ?? 10, droop: 0.06, soft: 0.38 }); }
function sheepSuit(P, body, variant, on = {}) {
  const { headR, legLen } = P.dims;
  const pd = P.pad || 0.03, hp = pd;
  const wool = variant === 'b' ? 0xfbf0da : 0xfcfaf5, rimC = variant === 'c' ? 0x6b5248 : wool;
  const earOut = variant === 'c' ? 0x6b5248 : wool, earIn = variant === 'a' ? 0xffb3c4 : variant === 'b' ? 0xf3d9b8 : 0x8a6e64;
  // body: the same pieces as the pet's body, a size bigger and lumpy, all fleece
  for (const bp of [...(P.bodyParts || []), ...(P.hips ? [P.hips] : [])]) {
    const c = new THREE.Mesh(bumpy(), mat(wool)); c.position.copy(bp.position); c.rotation.copy(bp.rotation);
    const e = pd + (bp === P.hips ? 0.035 : 0); c.scale.set(bp.scale.x + e, bp.scale.y + e, bp.scale.z + e); c.userData.part = 'body'; P.body.add(c); fleece(c, wool);
  }
  // legs: fleece sleeves on all four, with hooves for the cocoa lamb
  for (const leg of P.legs) {
    const r = 0.12 * (P.K?.legW || 1) + pd * 0.9, len = Math.max(0.04, legLen * 0.62 + 0.08);
    const sl = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 18), mat(wool)); sl.position.y = 0.06 - len * 0.5; // reaches up into the body wool so no thigh shows leg.add(sl); fleece(sl, wool, { shells: 7 });
    if (variant === 'c') { const hoof = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.95, 0.05, 20), mat(0x6b5248)); hoof.position.y = -0.02 - len - r * 0.55; leg.add(hoof); }
  }
  // the hood: a lumpy fleece ball over the whole head with a round hole for the face
  const hr = headR * 1.04 + hp * 1.15, OPEN = Math.cos(0.92);
  // keep the ball's shared vertices (smooth shading, no flat facets) and only drop the triangles in the face hole
  const hg = bumpy().clone(), pa = hg.attributes.position, idx = hg.index.array, keep = [];
  for (let i = 0; i < idx.length; i += 3) {
    let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const k = idx[i + j]; x += pa.getX(k); y += pa.getY(k); z += pa.getZ(k); }
    const l = Math.hypot(x, y, z) || 1; if (z / l > OPEN) continue; // the face hole (its edge hides under the fluffy roll); closed all round the back
    keep.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  hg.setIndex(keep); hg.scale(hr, hr, hr); hg.computeVertexNormals();
  const hood = new THREE.Mesh(hg, mat(wool)); hood.userData.part = 'head'; P.head.add(hood); fleece(hood, wool);
  hood.material.side = THREE.DoubleSide;
  // a thick fluffy roll around the face hole (left open under the chin)
  const sa = Math.sin(0.92), ca = OPEN;
  const roll = new THREE.Mesh(new THREE.TorusGeometry(hr * sa * 1.01, headR * 0.12, 14, 44, Math.PI * 1.4), mat(rimC));
  roll.position.z = hr * ca * 1.0; roll.rotation.z = -Math.PI * 0.2; roll.userData.part = 'head'; P.head.add(roll); fleece(roll, rimC, { len: 0.045, dens: 180 });
  for (const s of [-1, 1]) {
    // floppy sheep ears sticking out sideways from the hood
    const ear = new THREE.Group(); ear.position.set(s * hr * 0.94, headR * 0.2, headR * 0.02); ear.rotation.set(0.15, s * 0.35, s * -0.7);
    const outer = ball(earOut, headR * 0.42, headR * 0.15, headR * 0.22); outer.position.x = s * headR * 0.36; ear.add(outer); fleece(outer, earOut, { shells: 7, len: 0.03 });
    const inner = ball(earIn, headR * 0.3, headR * 0.06, headR * 0.14, { rough: 0.9 }); inner.position.set(s * headR * 0.38, -headR * 0.01, headR * 0.13); ear.add(inner);
    ear.traverse(o => { o.userData.part = 'head'; }); P.head.add(ear);
    if (variant === 'b') { // curly horns
      const horn = new THREE.Mesh(new THREE.TorusGeometry(headR * 0.24, headR * 0.085, 10, 24, Math.PI * 1.6), mat(0xe2c79a, { gloss: true }));
      horn.position.copy(new THREE.Vector3(s * 0.7, 0.55, 0.05).normalize().multiplyScalar(hr * 1.2)); horn.rotation.set(0.2, s * 1.35, s * 0.5); horn.userData.part = 'head'; P.head.add(horn);
    }
  }
  if (variant === 'a' && !on.head) { const bow = new THREE.Group(); for (const s of [-1, 1]) { const l = ball(0xff8fb1, headR * 0.12, headR * 0.08, headR * 0.05); l.position.x = s * headR * 0.11; l.rotation.z = s * 0.3; bow.add(l); } bow.add(ball(0xe86a92, headR * 0.05)); bow.position.copy(new THREE.Vector3(0.5, 0.72, 0.42).normalize().multiplyScalar(hr * 1.16)); bow.rotation.set(0.5, 0.3, -0.5); bow.scale.setScalar(1.3); P.head.add(bow); }
  // the pet's own ears fold under the hood; a round fleece tail
  for (const e of P.ears || []) e.visible = false;
  if (P.tail) { const t = new THREE.Mesh(bumpy(), mat(wool)); t.scale.set(0.13, 0.12, 0.12); t.position.set(0, 0.02, -0.04); P.tail.children.forEach(ch => { ch.visible = false; }); P.tail.add(t); fleece(t, wool, { shells: 7 }); }
  if (P.collar) P.collar.visible = false;
  if (P.tag && on.neck !== 'tag') P.tag.visible = false;
}
function dressUp(P, outfit) {
  const { headR, bodyY, bodyLen, bodyW, legLen } = P.dims;
  const pd = P.pad || 0, hp = pd / Math.max(0.3, P.head.scale?.x || 1); // the head's fluff in head units
  const W = id => WEAR.find(w => w.id === id);
  const head = outfit.head && W(outfit.head), neck = outfit.neck && W(outfit.neck), face = outfit.face && W(outfit.face), body = outfit.body && W(outfit.body);
  // the sheep suit goes on first; a hat, bow, tag or bandana bought separately sits on top of the wool
  const suit = !!(body && body.id.startsWith('sheep'));
  if (suit) sheepSuit(P, body, body.id.split('_')[1] || 'a', { head: !!head, neck: neck?.id });
  const hpi = suit ? hp + headR * 0.17 + 0.045 : hp, sp = suit ? 0.085 : 0; // how far out the hood and the body wool reach
  if (head) {
    const g = new THREE.Group(); g.position.set(0, headR * 0.86, -headR * 0.05);
    if (head.id === 'ribbon') {
      // a big bow that sits on top of the fur: two puffy loops, a knot, two tails, white polka dots
      const dark = new THREE.Color(head.color).multiplyScalar(0.72).getHex();
      for (const s of [-1, 1]) {
        const loop = new THREE.Group(); loop.position.x = s * headR * 0.3; loop.rotation.z = s * 0.32;
        loop.add(ball(head.color, headR * 0.32, headR * 0.23, headR * 0.13));
        const fold = ball(dark, headR * 0.1, headR * 0.12, headR * 0.1); fold.position.x = -s * headR * 0.2; loop.add(fold);
        for (const [dx, dy] of [[0.12, 0.08], [0.02, -0.1], [0.2, -0.06]]) { const dot = ball(0xffffff, headR * 0.045, headR * 0.045, headR * 0.02, { lo: true }); dot.position.set(s * headR * dx, headR * dy, headR * 0.12); loop.add(dot); }
        g.add(loop);
        const tail = ball(head.color, headR * 0.08, headR * 0.22, headR * 0.05); tail.position.set(s * headR * 0.1, -headR * 0.2, headR * 0.02); tail.rotation.z = s * 0.35; g.add(tail);
      }
      const knot = ball(dark, headR * 0.12, headR * 0.13, headR * 0.12); knot.position.z = headR * 0.03; g.add(knot);
      g.position.set(headR * 0.38, headR * 1.06 + hpi, headR * 0.12); g.rotation.set(0.25, 0.1, -0.3); g.scale.setScalar(1.45);
    } else if (head.id === 'beanie') {
      // a knit cap pulled over the fluff: dome, thick folded brim, big pompom
      const r = headR * 0.9 + hpi;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), clothMat(head.color, 'knit')); cap.castShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, headR * 0.13, 12, 36), clothMat(0xfff4ec, 'knit')); rim.rotation.x = Math.PI / 2; rim.position.y = -headR * 0.02;
      const pom = ball(0xfff4ec, headR * 0.22); pom.position.y = r + headR * 0.12;
      g.add(cap, rim, pom); g.position.set(0, headR * 0.34, -headR * 0.04); g.rotation.x = -0.18;
    } else if (head.id === 'crown') {
      // a big round tangerine hat with a leaf and a stem
      const o = ball(head.color, headR * 0.42, headR * 0.34, headR * 0.42, { gloss: true });
      const lf = ball(0x4f9e5f, headR * 0.2, headR * 0.05, headR * 0.11); lf.position.set(headR * 0.12, headR * 0.36, 0); lf.rotation.z = -0.4;
      const st = ball(0x6b4a32, headR * 0.035, headR * 0.07, headR * 0.035); st.position.y = headR * 0.34;
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, d = ball(0xffb347, headR * 0.03, headR * 0.03, headR * 0.01, { lo: true }); d.position.set(Math.cos(a) * headR * 0.3, headR * 0.12, Math.sin(a) * headR * 0.3); d.lookAt(d.position.clone().multiplyScalar(3)); o.add(d); }
      g.add(o, lf, st); g.position.y = headR * 1.02 + hp * 1.2 + (hpi - hp) * 0.8;
    }
    g.traverse(o => { o.userData.part = 'head'; });
    P.head.add(g);
  }
  if (face && face.id === 'glasses') {
    // round glasses sit in front of the big eyes, a little bigger than them
    const g = new THREE.Group(); g.position.set(0, headR * 0.06, headR * 0.92 + hp * 1.1);
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(headR * 0.22, headR * 0.026, 10, 32), mat(face.color, { gloss: true })); r.position.x = s * headR * 0.36; g.add(r);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(headR * 0.21, 32), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0, clearcoat: 1 })); lens.position.x = s * headR * 0.36; lens.raycast = () => {}; g.add(lens);
    }
    const br = new THREE.Mesh(new THREE.CylinderGeometry(headR * 0.018, headR * 0.018, headR * 0.3, 6), mat(face.color)); br.rotation.z = Math.PI / 2; br.position.y = headR * 0.03; g.add(br);
    g.traverse(o => { o.userData.part = 'head'; });
    P.head.add(g);
  }
  if (neck) {
    if (neck.id === 'scarf') {
      // a bandana: a soft roll around the neck and a big triangle hanging over the chest fluff
      const nz = bodyLen * 0.6 + pd * 0.6 + sp * 0.4;
      const s = new THREE.Mesh(new THREE.TorusGeometry(0.27 + pd * 1.4 + sp * 0.9, 0.075, 12, 36), mat(neck.color)); s.position.set(0, bodyY + 0.2 - sp * 0.6, nz); s.rotation.x = Math.PI / 2 - 0.5; s.castShadow = true; if (!suit) P.body.add(s); // over the sheep suit only the triangle shows, the wool hides the roll
      const tz = (pd ? bodyLen * 0.98 + pd + 0.02 : nz + 0.27) + sp, ty = pd ? bodyY - 0.1 : bodyY - 0.02;
      const tri = new THREE.Mesh(new THREE.ConeGeometry(pd ? 0.3 : 0.24, pd ? 0.36 : 0.32, 3), clothMat(neck.color)); tri.rotation.set(Math.PI + 0.3, 0, 0); tri.position.set(0, ty, tz); tri.scale.z = 0.3; P.body.add(tri);
      for (let i = 0; i < 5; i++) { const d = ball(0xffffff, 0.022, 0.022, 0.01, { lo: true }); d.position.set((i - 2) * 0.07, ty + 0.08 - Math.abs(i - 2) * 0.06, tz + 0.05); d.rotation.x = 0.3; P.body.add(d); }
      if (P.tag) P.tag.visible = false;
      if (P.collar) P.collar.visible = false;
    } else if (neck.id === 'tag' && P.tag) {
      // a big shiny name tag with a ring, hanging in front of the fluff
      P.tag.scale.setScalar(2.2); P.tag.position.z += 0.02 + sp * 1.15; P.tag.visible = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 16), mat(0xd9b030, { metal: true, gloss: true })); ring.position.copy(P.tag.position); ring.position.y += 0.15; P.body.add(ring);
      const paw = ball(0xb07a10, 0.045, 0.045, 0.008, { lo: true }); paw.position.copy(P.tag.position); paw.position.z += 0.025; P.body.add(paw);
    }
  }
  if (suit) return;
  if (body) {
    // the garment hugs the body over the fluff (each body piece again, a little bigger), with sleeves on the front legs
    const g = new THREE.Group();
    const kind = body.id === 'tshirt' ? 'stripe' : body.id === 'sweater' ? 'knit' : null;
    const m = clothMat(body.color, kind, body.id === 'raincoat' ? { gloss: true } : {});
    if (body.id === 'mytee' && outfit.design) { const t = designTex(outfit.design, [3, 2]); if (t) { m.map = t; m.color.set(0xffffff); m.needsUpdate = true; } }
    const parts = P.bodyParts && P.bodyParts.length ? P.bodyParts : [];
    for (const bp of parts) { const c = new THREE.Mesh(bp.geometry, m); c.position.copy(bp.position); c.rotation.copy(bp.rotation); c.scale.set(bp.scale.x + pd, bp.scale.y + pd, bp.scale.z + pd); c.userData.part = 'body'; g.add(c); }
    if (!parts.length) { const shell = ball(body.color, bodyW * 1.06, 0.47, bodyLen * 0.8); shell.position.set(0, bodyY + 0.02, 0.03); shell.material = m; g.add(shell); }
    const sleeveM = body.id === 'hanbok' ? clothMat(0xffffff, 'saek') : m;
    for (const leg of P.legs) if (leg.userData.front) {
      const r = 0.12 * (P.K?.legW || 1) + pd * 0.9, len = Math.max(0.04, legLen * 0.45);
      const sl = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), sleeveM); sl.position.y = -0.02 - len * 0.5; sl.castShadow = true; leg.add(sl);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.022, 8, 24), mat(body.id === 'raincoat' ? 0xffffff : new THREE.Color(body.color).multiplyScalar(0.8).getHex())); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.02 - len - r * 0.4; leg.add(cuff);
    }
    const fz = bodyLen * 0.96 + pd; // the front of the chest, outside the cloth
    if (body.id === 'raincoat') {
      const hood = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.04 + hp * 1.2, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(body.color, { gloss: true })); hood.rotation.x = -0.55; hood.position.set(0, headR * 0.02, -headR * 0.14); hood.userData.part = 'head'; P.head.add(hood);
      const brim = new THREE.Mesh(new THREE.TorusGeometry(headR * 1.0 + hp * 1.2, headR * 0.06, 8, 36, Math.PI * 1.2), mat(body.color, { gloss: true })); brim.rotation.set(-0.55 + Math.PI / 2, 0, -Math.PI * 0.1); brim.position.copy(hood.position); P.head.add(brim);
      for (const y of [0.1, -0.06]) { const b = ball(0x3a7bd5, 0.035, 0.035, 0.02, { gloss: true }); b.position.set(0, bodyY + y, fz + 0.01); g.add(b); }
    }
    if (body.id === 'hanbok') {
      // 꼬까 한복: a pink jacket, a white collar band crossing in a V, a blue 고름 bow with two long ribbons
      for (const s of [-1, 1]) { const band = ball(0xffffff, 0.05, 0.2, 0.03); band.position.set(s * 0.09, bodyY + 0.08, fz); band.rotation.set(0.35, 0, s * 0.55); g.add(band); }
      const knot = ball(0x3f7fe0, 0.06, 0.05, 0.04); knot.position.set(0.1, bodyY - 0.05, fz + 0.02); g.add(knot);
      for (const s of [0, 1]) { const rb = ball(0x3f7fe0, 0.035, 0.17, 0.015); rb.position.set(0.1 + s * 0.06, bodyY - 0.21, fz + 0.01); rb.rotation.z = s ? -0.12 : 0.15; g.add(rb); }
    }
    if (body.id === 'sweater') { const tn = new THREE.Mesh(new THREE.TorusGeometry(0.27 + pd * 1.4, 0.09, 12, 36), clothMat(body.color, 'knit')); tn.position.set(0, bodyY + 0.2, bodyLen * 0.6 + pd * 0.6); tn.rotation.x = Math.PI / 2 - 0.5; g.add(tn); if (P.collar) P.collar.visible = false; if (P.tag) P.tag.visible = false; }
    if (body.id === 'tshirt') { const nb = new THREE.Mesh(new THREE.TorusGeometry(0.25 + pd * 1.4, 0.04, 8, 32), mat(0xffffff)); nb.position.set(0, bodyY + 0.18, bodyLen * 0.6 + pd * 0.6); nb.rotation.x = Math.PI / 2 - 0.5; g.add(nb); }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    P.body.add(g);
  }
}
