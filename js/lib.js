import * as THREE from 'three';

// Shared look state, materials and helpers.
export const LOOK = { id: 'A' };

const toonRamp = (() => {
  const d = new Uint8Array([95, 95, 95, 255, 190, 190, 190, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();

// opt: gloss (eyes, nose), map (texture), rough (override), flat (no sheen)
export function mat(color, opt = {}) {
  const c = new THREE.Color(color);
  if (LOOK.id === 'C') return new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp, map: opt.map || null });
  if (LOOK.id === 'B') {
    return new THREE.MeshStandardMaterial({
      color: opt.gloss || opt.map ? c : c.clone().multiplyScalar(0.84),
      roughness: opt.gloss ? 0.2 : (opt.rough ?? 0.95), metalness: opt.metal ? 0.6 : 0, map: opt.map || null, envMapIntensity: 0.5
    });
  }
  if (opt.map || opt.flat) {
    return new THREE.MeshStandardMaterial({ color: c, roughness: opt.rough ?? 0.75, metalness: opt.metal ? 0.7 : 0, map: opt.map || null, envMapIntensity: 0.6 });
  }
  return new THREE.MeshPhysicalMaterial({
    color: c, roughness: opt.gloss ? 0.12 : (opt.rough ?? 0.48), metalness: opt.metal ? 0.6 : 0,
    clearcoat: opt.gloss ? 1 : 0.4, clearcoatRoughness: 0.3, sheen: 0.45, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.55,
    envMapIntensity: 0.7
  });
}

export const SPH = new THREE.SphereGeometry(1, 40, 28);
export const SPH_LO = new THREE.SphereGeometry(1, 18, 12);
export const lerp = (a, b, t) => a + (b - a) * t;

export function ball(color, sx, sy, sz, opt = {}) {
  const m = new THREE.Mesh(opt.lo ? SPH_LO : SPH, mat(color, opt));
  m.scale.set(sx, sy ?? sx, sz ?? sx);
  m.castShadow = true;
  return m;
}
export function mesh(geo, color, opt = {}) {
  const m = new THREE.Mesh(geo, mat(color, opt));
  m.castShadow = opt.noShadow ? false : true; m.receiveShadow = !!opt.recv;
  return m;
}
export function rbox(w, h, d, r = 0.06, color, opt = {}) {
  // rounded box from a capsule-ish shape: box with bevel via ExtrudeGeometry
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - r * 2), bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.9, bevelSegments: 4, curveSegments: 6 });
  g.translate(0, 0, -(d - r * 2) / 2);
  return mesh(g, color, opt);
}

// canvas textures
export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// fur shells (look B)
const furVert = `
uniform float uT; uniform float uLen; uniform float uDens;
varying vec3 vN; varying vec3 vP; varying float vT;
void main(){
  vec3 p = position + normal * uLen * uT;
  p.y -= uT * uT * uLen * 0.35;
  vP = position * uDens;
  vN = normalize(mat3(modelMatrix) * normal);
  vT = uT;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const furFrag = `
uniform vec3 uColor; uniform vec3 uLight;
varying vec3 vN; varying vec3 vP; varying float vT;
float h(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898,78.233,37.719))) * 43758.5453); }
void main(){
  float n = h(vP);
  if (n < vT * 0.92 + 0.04) discard;
  float l = 0.55 + 0.45 * max(dot(vN, normalize(uLight)), 0.0);
  vec3 c = uColor * l * mix(0.62, 1.12, vT);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SHELLS = 9;
export function addFur(m, color, len, dens) {
  for (let i = 1; i <= SHELLS; i++) {
    const sm = new THREE.ShaderMaterial({
      uniforms: {
        uT: { value: i / SHELLS }, uLen: { value: len }, uDens: { value: dens },
        uColor: { value: new THREE.Color(color) }, uLight: { value: new THREE.Vector3(0.5, 1, 0.7) }
      },
      vertexShader: furVert, fragmentShader: furFrag
    });
    const s = new THREE.Mesh(m.geometry, sm);
    s.userData.noOutline = true; s.userData.shell = true; s.raycast = () => {};
    m.add(s);
  }
}

// outlines (look C)
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x3a2622, side: THREE.BackSide });
export function addOutlines(root, k = 1.05) {
  const list = [];
  root.traverse(o => { if (o.isMesh && !o.userData.noOutline && !o.userData.outline) list.push(o); });
  for (const o of list) {
    const ol = new THREE.Mesh(o.geometry, outlineMat);
    ol.userData.outline = true; ol.userData.noOutline = true; ol.raycast = () => {};
    // thinner outline for big objects
    const sz = Math.max(o.scale.x, o.scale.y, o.scale.z);
    ol.scale.setScalar(1 + (k - 1) / Math.max(1, sz * 2.5));
    o.add(ol);
  }
}
export function noOutline(o) { o.traverse(x => { x.userData.noOutline = true; }); return o; }
