// 'SNS AI 강아지' look on top of the game model: dense clean fluff, glossy deep eyes, a real wet nose.
import * as THREE from 'three';
import { tidyShells, velvet } from './fur.js';

function irisTex(color) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const col = new THREE.Color(color), hex = '#' + col.getHexString();
  const dark = '#' + col.clone().multiplyScalar(0.35).getHexString(), light = '#' + col.clone().lerp(new THREE.Color(0xffe6b0), 0.45).getHexString();
  const g = x.createRadialGradient(128, 128, 20, 128, 128, 128);
  g.addColorStop(0, '#050302'); g.addColorStop(0.28, '#050302'); g.addColorStop(0.34, dark); g.addColorStop(0.6, hex); g.addColorStop(0.86, light); g.addColorStop(0.95, dark); g.addColorStop(1, '#0a0605');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  // fine streaks running out from the pupil
  for (let i = 0; i < 140; i++) { const a = Math.random() * Math.PI * 2, r0 = 40 + Math.random() * 20, r1 = 90 + Math.random() * 30; x.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,235,190' : '30,15,5'},${0.12 + Math.random() * 0.15})`; x.lineWidth = 1 + Math.random() * 1.5; x.beginPath(); x.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); x.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function aiLook(P, breed, o = {}) {
  // coat: a soft matte undercoat and clean tapered fluff over it
  for (const [m, c] of P.fur) {
    velvet(m, new THREE.Color(c).multiplyScalar(0.9).getHex());
    tidyShells(m, c, { len: o.len ?? 0.04, dens: o.dens ?? 150, shells: o.shells ?? 12, droop: o.droop ?? 0.3, soft: o.soft ?? 0.3 });
  }
  // eyes: deep glossy eyes with a detailed iris, a clear cornea and big catchlights
  const eyeColor = P.breed.eye || 0x6a3a1c;
  P.eyes.forEach((eg, ei) => {
    const [ball, iris, pupil, hl, hl2] = eg.children;
    iris.material = new THREE.MeshBasicMaterial({ map: irisTex(eyeColor) }); iris.scale.set(1.25, 1.35, 1);
    pupil.visible = false;
    const hs = Math.max(hl.scale.x, hl.scale.y); hl.scale.set(hs * 1.05, hs * 1.05, hl.scale.z); hl.position.z += 0.002; hl2.scale.set(hs * 0.5, hs * 0.5, hl2.scale.z);
    const cornea = new THREE.Mesh(ball.geometry, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.15, envMapIntensity: 0.35 }));
    cornea.scale.copy(ball.scale).multiplyScalar(1.06); cornea.position.copy(ball.position); cornea.position.z += ball.scale.z * 0.15; eg.add(cornea);
    // a soft dark rim around the eye, like real eyelids
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 8, 40), new THREE.MeshBasicMaterial({ color: 0x4a2e22 }));
    rim.scale.set(ball.scale.x * 1.0, ball.scale.y * 1.0, ball.scale.x); rim.position.z = ball.scale.z * 0.45; eg.add(rim);
    eg.position.z += ball.scale.z * 0.35; // sit the eye out in front of the fluff
    const lid = P.lids?.[ei]; if (lid) { lid.position.z += ball.scale.z * 0.85; lid.scale.setScalar(eg.scale.x); }
  });
  // ears get the same fluff (shorter)
  for (const piv of P.ears) piv.traverse(m => { if (m.isMesh && m.material && !m.material.isShaderMaterial && m.material.color) { const c = m.material.color.getHex(); velvet(m, new THREE.Color(c).multiplyScalar(0.85).getHex()); tidyShells(m, c, { len: (o.len ?? 0.04) * 0.6, dens: o.dens ?? 150, shells: Math.max(6, Math.round((o.shells ?? 12) * 0.65)), droop: 0.1, soft: 0.22 }); } });
  // nose: leathery and a little wet, with nostrils
  if (P.nose && !P.cat) {
    const n = P.nose; n.material = new THREE.MeshPhysicalMaterial({ color: 0x241918, roughness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.25 });
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0x050303 })); h.scale.set(0.22, 0.16, 0.12); h.position.set(s * 0.42, -0.25, 0.86); n.add(h); }
  }
  // less cartoon blush
  P.head.traverse(m => { if (m.isMesh && m.material && m.material.opacity && m.material.color && m.material.color.getHex() === 0xff8fa0) m.material.opacity *= 0.35; });
}
