// Small offscreen renderer: breed cards, widget pictures and the floating pet's walk frames.
import * as THREE from 'three';
import { FUR_LIGHT } from './fur.js';
import { buildPet, applyPose } from './model.js';

let r = null, scene, cam;
const small = document.createElement('canvas'); small.width = small.height = 256;
function shot() { const x = small.getContext('2d'); x.clearRect(0, 0, 256, 256); x.imageSmoothingQuality = 'high'; x.drawImage(r.domElement, 0, 0, 256, 256); return small.toDataURL('image/png'); }
function setup() {
  const c = document.createElement('canvas'); c.width = c.height = 512; // drawn at 512 and shrunk to 256, so the fluff comes out smooth
  r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(512, 512, false);
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4ea, 0xd9c8ff, 1.0));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe2f0, 1.2); rim.position.set(-3, 2, -3); scene.add(rim);
  cam = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
}
function frameTo(P, yawOff = 0, fixedBox) {
  P.root.updateMatrixWorld(true);
  const box = fixedBox || new THREE.Box3().setFromObject(P.root);
  const ctr = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const rad = Math.max(size.x, size.y, size.z) * 0.64;
  const dist = rad / Math.tan(THREE.MathUtils.degToRad(14));
  cam.position.set(ctr.x + dist * yawOff, ctr.y + dist * 0.15, ctr.z + dist); cam.lookAt(ctr);
  FUR_LIGHT.value.setRGB(1, 1, 1); r.render(scene, cam);
  return box;
}
function pose(P, name) {
  const sleep = name === 'sleep';
  applyPose(P, name === 'idle' || name === 'hungry' ? 1 : 0, sleep ? 1 : 0, 0, 0);
  P.root.rotation.y = sleep ? 0.9 : 0.42;
  P.head.rotation.set(sleep ? 0.35 : name === 'hungry' ? 0.18 : 0.02, sleep ? 0.2 : -0.3, sleep ? 0.35 : name === 'happy' ? 0.18 : 0.08);
  const closed = sleep || name === 'happy';
  P.eyes.forEach((e, i) => { e.visible = !closed; P.lids[i].visible = closed; P.lids[i].rotation.z = sleep ? Math.PI : 0; });
  P.tongue.visible = name === 'happy' && !P.cat;
}
// one portrait as a data url
export function portrait(sp, breed, opts = {}, name = 'idle') {
  try {
    if (!r) setup();
    const P = buildPet(sp, breed, null, { g: 0.32, ...opts });
    scene.add(P.root); pose(P, name); frameTo(P, 0.12);
    const url = shot();
    scene.remove(P.root); return url;
  } catch (e) { return ''; }
}
// just the face, looking at us (for the 펫스타그램 icon)
export function facePortrait(sp, breed, opts = {}) {
  try {
    if (!r) setup();
    const P = buildPet(sp, breed, null, { g: 0.32, ...opts });
    scene.add(P.root); pose(P, 'happy');
    P.root.rotation.y = 0.12; P.head.rotation.set(0.05, -0.1, 0.12);
    P.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(P.head);
    box.expandByScalar(0.02);
    frameTo(P, 0, box);
    const url = shot();
    scene.remove(P.root); return url;
  } catch (e) { return ''; }
}
// everything the widget and floating pet need
export function petSprites(sp, breed, opts) {
  try {
    if (!r) setup();
    const P = buildPet(sp, breed, null, opts);
    scene.add(P.root);
    const out = {};
    for (const n of ['idle', 'happy', 'sleep', 'hungry']) { pose(P, n); frameTo(P, 0.12); out[n] = shot(); }
    out.walk = [];
    let box = null;
    for (let i = 0; i < 8; i++) {
      const ph = i / 8 * Math.PI * 2;
      applyPose(P, 0, 0, ph, 0.85);
      P.root.rotation.y = Math.PI / 2 - 0.25;
      P.head.rotation.set(0.05 + Math.sin(ph * 2) * 0.012, -0.25, Math.sin(ph) * 0.015);
      P.eyes.forEach((e, k) => { e.visible = true; P.lids[k].visible = false; });
      P.tongue.visible = !P.cat;
      if (P.tailSegs) P.tailSegs.forEach((sg, k) => { sg.rotation.z = Math.sin(ph - k * 0.5) * 0.12; }); else P.tail.rotation.y = Math.sin(ph) * 0.2;
      box = frameTo(P, 0, box || undefined);
      out.walk.push(shot());
    }
    applyPose(P, 1, 0, 0, 0); frameTo(P, 0, box); out.sit = shot();
    scene.remove(P.root);
    return out;
  } catch (e) { return null; }
}
// the pet wearing one shop item, for the shop board (lighter fluff so it is quick to draw)
const wearCache = {};
export function wearThumb(sp, breed, opts, slot, item) {
  const key = [sp, breed, opts.coat, slot, item].join(':');
  if (wearCache[key]) return wearCache[key];
  try {
    if (!r) setup();
    const P = buildPet(sp, breed, null, Object.assign({}, opts, { outfit: { [slot]: item }, shells: 5 }));
    scene.add(P.root); pose(P, 'idle'); P.root.rotation.y = 0.5; frameTo(P, 0.1);
    wearCache[key] = shot(); scene.remove(P.root);
    return wearCache[key];
  } catch (e) { return ''; }
}
