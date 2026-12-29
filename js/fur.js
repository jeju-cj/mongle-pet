// Pet fur: tidy tapered shells over a soft velvet base (the 'AI 강아지' look, picked Dec 30).
import * as THREE from 'three';
import { SPH, SPH_LO } from './lib.js';
// shells light themselves, so the room's time of day is passed in here (day white, evening warm, night blue)
export const FUR_LIGHT = { value: new THREE.Color(1, 1, 1) };
const SPH_MID = new THREE.SphereGeometry(1, 30, 22); // fine enough that no facets show through the fluff

const vert = `
uniform float uT; uniform float uLen; uniform vec3 uS; uniform float uDens; uniform float uDroop;
varying vec3 vQ; varying vec3 vN; varying vec3 vV; varying float vT;
void main(){
  vec3 n = normalize(normal);
  vec3 p = position + n * (uLen / max(max(uS.x, uS.y), uS.z)) * uT;
  // a soft comb: tips lean down and back a little, the same way all over
  vec4 wp = modelMatrix * vec4(p, 1.0);
  wp.xyz += vec3(0.0, -1.0, -0.35) * uLen * uDroop * uT * uT;
  vQ = position * uS * uDens;
  vN = normalize(mat3(modelMatrix) * n);
  vV = normalize(cameraPosition - wp.xyz);
  vT = uT;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const frag = `
uniform vec3 uColor; uniform vec3 uTip; uniform float uRim; uniform float uSoft; uniform vec3 uLight;
varying vec3 vQ; varying vec3 vN; varying vec3 vV; varying float vT;
vec3 hash3(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float a = hash3(i).x, b = hash3(i+vec3(1,0,0)).x, c = hash3(i+vec3(0,1,0)).x, d = hash3(i+vec3(1,1,0)).x;
  float e = hash3(i+vec3(0,0,1)).x, f2 = hash3(i+vec3(1,0,1)).x, g = hash3(i+vec3(0,1,1)).x, h = hash3(i+vec3(1,1,1)).x;
  return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y), mix(mix(e,f2,f.x),mix(g,h,f.x),f.y), f.z); }
void main(){
  vec3 c = floor(vQ), f = fract(vQ);
  float best = 9.0; float len = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 h = hash3(c + g);
    float d = length(g + h * 0.8 + 0.1 - f);
    if (d < best) { best = d; len = h.z; }
  }
  // soft clumps: hair grows in gentle tufts, so lengths vary smoothly over the coat
  vec3 q = vec3(0.8 * vQ.x + 0.6 * vQ.z, vQ.y * 0.93 + vQ.x * 0.37, 0.6 * vQ.x - 0.8 * vQ.z) * 0.07; // turned so no grid shows
  float clump = 0.5 * vnoise(q) + 0.5 * vnoise(q * 2.3 + 7.1);
  len = 0.66 + 0.34 * mix(len, clump, 0.3);
  if (vT > len) discard;
  float r = mix(0.5, 0.08, vT / len);
  float a = 1.0 - smoothstep(r - uSoft, r + uSoft, best);
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  a *= mix(1.0, pow(1.0 - ndv, 1.6) * 1.6, uRim);
  if (a < 0.03) discard;
  vec3 N = normalize(vN);
  vec3 L = normalize(vec3(-0.45, 0.8, 0.6));
  float lam = 0.72 + 0.38 * max(dot(N, L), 0.0);
  float sky = 0.8 + 0.2 * N.y;
  float ao = mix(0.82, 1.0, smoothstep(0.0, 0.7, vT));
  vec3 col = mix(uColor, uTip, vT * 0.55) * lam * sky * ao;
  // light glowing through the fur tips at the edges (warm back light)
  col += uTip * pow(1.0 - ndv, 2.5) * 0.55 * vT;
  col *= uLight;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function tidyShells(mesh, color, o = {}) {
  const n = o.shells ?? 10, len = o.len ?? 0.045, dens = o.dens ?? 70;
  mesh.updateMatrixWorld(true);
  const sc = new THREE.Vector3(); mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
  const local = mesh.scale.clone();
  const base = new THREE.Color(color), tip = base.clone().lerp(new THREE.Color(0xffffff), 0.45);
  for (let i = 1; i <= n; i++) {
    const m = new THREE.ShaderMaterial({
      uniforms: { uT: { value: i / n }, uLen: { value: len }, uS: { value: local }, uDens: { value: dens }, uDroop: { value: o.droop ?? 0.35 },
        uColor: { value: base }, uTip: { value: tip }, uRim: { value: o.rim ? 1 : 0 }, uSoft: { value: o.soft ?? 0.2 }, uLight: FUR_LIGHT },
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false
    });
    // soft blended layers drawn inside-out (all first layers, then all second layers...): smooth on phones, no dither grain
    const s = new THREE.Mesh(mesh.geometry === SPH || mesh.geometry === SPH_LO ? SPH_MID : mesh.geometry, m); s.userData.noOutline = true; s.raycast = () => {}; s.renderOrder = 10 + i;
    mesh.add(s);
  }
}
// velvet / flocked toy: very matte with a bright soft sheen at the edges, plus a fine nap
let napTex = null;
function nap() {
  if (napTex) return napTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const img = x.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * 50; img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = 255; img.data[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  napTex = new THREE.CanvasTexture(c); napTex.wrapS = napTex.wrapT = THREE.RepeatWrapping; napTex.repeat.set(6, 6);
  return napTex;
}
export function velvet(mesh, color) {
  const c = new THREE.Color(color);
  mesh.material = new THREE.MeshPhysicalMaterial({
    color: c.clone().multiplyScalar(0.92), roughness: 0.92, metalness: 0, clearcoat: 0,
    sheen: 1, sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.55), sheenRoughness: 0.32,
    normalMap: nap(), normalScale: new THREE.Vector2(0.18, 0.18), envMapIntensity: 0.55
  });
}
