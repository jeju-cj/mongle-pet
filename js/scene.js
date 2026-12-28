// Activity scenes: a short animated picture of our pet doing the day's activity (about 3 seconds),
// drawn on a small canvas inside the result popup. The pet comes from the same pictures as the widget
// (idle, happy, sit, sleep, walk frames); places and props are drawn here with shapes and emoji.

// where it happens, how the pet moves, what is around it, and what floats up
const BG = {
  class: { sky: ['#fff3e0', '#ffe3c8'], floor: '#e8c9a0' },
  park: { sky: ['#bfe8ff', '#e8f8ff'], floor: '#8fd47a', hills: '#a8dc8a' },
  beach: { sky: ['#9fdcff', '#e0f6ff'], floor: '#f3dfb0', sea: '#5fc4e8' },
  oreum: { sky: ['#b7e3ff', '#f0faff'], floor: '#86c96a', hills: '#6fae5a', peak: true },
  stage: { sky: ['#3b2a5a', '#6a4a8a'], floor: '#8a5a3a', spot: true },
  room: { sky: ['#fff0e6', '#ffe2d2'], floor: '#e9cdb4' },
  night: { sky: ['#1f2a4f', '#3e4f86'], floor: '#4a5a7a', stars: true },
  cafe: { sky: ['#fff4e2', '#f5dfc0'], floor: '#c89a6a', counter: true },
  water: { sky: ['#bfe8ff', '#e8f8ff'], floor: '#5fc4e8', pool: true },
  market: { sky: ['#ffe9b8', '#fff6dc'], floor: '#e2c49a', stalls: true },
  studio: { sky: ['#f6f6fb', '#e6e8f3'], floor: '#d8dbe8', flash: true },
  camp: { sky: ['#ffb48a', '#ffe0b8'], floor: '#e8d0a0', sea: '#5fb4d8', tent: true }
};
const SCENES = {
  basic: { bg: 'class', move: 'sit', props: ['🎓', '📣'], fx: 'stars', line: '앉아! 기다려!' },
  manner: { bg: 'class', move: 'sit', props: ['🎀', '📏'], fx: 'stars', line: '얌전히 앉아요' },
  nose: { bg: 'room', move: 'sniff', props: ['🧺', '🍪', '🍪'], fx: 'q', line: '킁킁, 어디 있지?' },
  puzzle: { bg: 'room', move: 'sniff', props: ['🧩', '🎁', '🧩'], fx: 'q', line: '이건 이렇게!' },
  social: { bg: 'park', move: 'run', props: ['🐶', '🐱', '⚽'], fx: 'hearts', line: '친구랑 우다다' },
  friend: { bg: 'room', move: 'run', props: ['🐶', '🧸', '🏠'], fx: 'hearts', line: '친구 집이다!' },
  volunteer: { bg: 'park', move: 'walk', props: ['💐', '👵', '🧺'], fx: 'hearts', line: '할머니 기분 좋아지게' },
  agility: { bg: 'park', move: 'hurdle', props: ['🚧', '🚧', '🚧'], fx: 'stars', line: '훌쩍!' },
  tower: { bg: 'room', move: 'hurdle', props: ['🗼', '📦', '📦'], fx: 'stars', line: '폴짝 폴짝' },
  frisbee: { bg: 'park', move: 'frisbee', props: ['🥏'], fx: 'stars', line: '잡았다!' },
  rescue: { bg: 'oreum', move: 'hurdle', props: ['🪨', '🧯', '🪨'], fx: 'stars', line: '구조 출동!' },
  beachrun: { bg: 'beach', move: 'run', props: ['🐚', '🦀', '🌊'], fx: 'stars', line: '바닷바람 최고' },
  swim: { bg: 'water', move: 'swim', props: ['🛟', '🦆'], fx: 'bubbles', line: '첨벙첨벙' },
  trick: { bg: 'stage', move: 'spin', props: ['🎩', '✨'], fx: 'notes', line: '빙글빙글!' },
  dance: { bg: 'stage', move: 'spin', props: ['🎵', '💃'], fx: 'notes', line: '음악에 맞춰' },
  drama: { bg: 'stage', move: 'spin', props: ['🎬', '🎥', '🌟'], fx: 'flash', line: '컷! 완벽해요' },
  show: { bg: 'stage', move: 'sit', props: ['🏆', '🎀'], fx: 'flash', line: '심사위원도 반했어요' },
  catwalk: { bg: 'stage', move: 'walk', props: ['🎀', '👑'], fx: 'flash', line: '우아하게 사뿐사뿐' },
  yoga: { bg: 'room', move: 'stretch', props: ['🧘', '🪴'], fx: 'calm', line: '쭉~ 늘이기' },
  hunt: { bg: 'room', move: 'pounce', props: ['🐭', '🪶'], fx: 'stars', line: '와락!' },
  walk: { bg: 'park', move: 'walk', props: ['🌳', '🌼', '🌳'], fx: 'leaf', line: '동네 한 바퀴' },
  beach: { bg: 'beach', move: 'walk', props: ['🐚', '⛱', '🦀'], fx: 'leaf', line: '협재 바다 냄새' },
  oreum: { bg: 'oreum', move: 'walk', props: ['🌿', '🪨', '🌾'], fx: 'leaf', line: '정상까지 영차' },
  camping: { bg: 'camp', move: 'sit', props: ['⛺', '🔥', '🌙'], fx: 'hearts', line: '모닥불 따뜻해' },
  market: { bg: 'market', move: 'sniff', props: ['🍊', '🐟', '🍡'], fx: 'q', line: '맛있는 냄새!' },
  nap: { bg: 'room', move: 'sleep', props: ['🛏', '🧸'], fx: 'zzz', line: '새근새근' },
  massage: { bg: 'room', move: 'belly', props: ['🤲', '🧴'], fx: 'hearts', line: '시원해~' },
  cuddle: { bg: 'room', move: 'belly', props: ['🤗', '🧸'], fx: 'hearts', line: '포근포근' },
  milk: { bg: 'room', move: 'sleep', props: ['🍼', '🧸'], fx: 'hearts', line: '꿀꺽꿀꺽' },
  errand: { bg: 'park', move: 'walk', props: ['🛍', '📮', '🏪'], fx: 'coins', line: '심부름 완료!' },
  flyer: { bg: 'market', move: 'sit', props: ['🪧', '📸'], fx: 'flash', line: '찰칵! 전단지 모델' },
  model: { bg: 'studio', move: 'sit', props: ['📸', '💡', '🎀'], fx: 'flash', line: '여기 보세요!' },
  cafe: { bg: 'cafe', move: 'sit', props: ['☕', '🧁', '🍰'], fx: 'coins', line: '어서 오세요' },
  catcafe: { bg: 'cafe', move: 'sit', props: ['☕', '🐱', '🧶'], fx: 'coins', line: '점장 출근' },
  shopcat: { bg: 'market', move: 'sit', props: ['🏮', '🍊'], fx: 'coins', line: '손님이 늘었어요' },
  therapy: { bg: 'room', move: 'sit', props: ['👴', '💐', '🛋'], fx: 'hearts', line: '할아버지가 웃었어요' },
  guide: { bg: 'oreum', move: 'walk', props: ['🚩', '🧳', '📷'], fx: 'coins', line: '이쪽으로 오세요' },
  patrol: { bg: 'night', move: 'sniff', props: ['🐭', '🔦', '📦'], fx: 'stars', line: '쥐 한 마리 발견!' }
};
const DUR = 3.2;

function loadImgs(sp) {
  const mk = u => { const i = new Image(); if (u) i.src = u; return i; };
  return { idle: mk(sp?.idle), happy: mk(sp?.happy), sit: mk(sp?.sit), sleep: mk(sp?.sleep), walk: (sp?.walk || []).map(mk) };
}
const ok = im => im && im.complete && im.naturalWidth > 0;

// plays the scene for one activity; resolves when it is done (or when skip() is called)
export function playScene(canvas, act, sprites, opts = {}) {
  const def = SCENES[act.id] || { bg: 'room', move: act.kind === '쉬기' ? 'sleep' : act.kind === '활동' ? 'walk' : 'sit', props: ['✨'], fx: 'stars', line: '' };
  const bg = BG[def.bg] || BG.room, img = loadImgs(sprites);
  const dpr = Math.min(2.5, window.devicePixelRatio || 1), Wc = canvas.clientWidth || 300, Hc = canvas.clientHeight || 190;
  canvas.width = Math.round(Wc * dpr); canvas.height = Math.round(Hc * dpr);
  const c = canvas.getContext('2d');
  let t0 = performance.now(), done = false, raf = 0, finish;
  const p = new Promise(res => { finish = res; });
  const great = !!opts.great, fail = !!opts.fail;
  const parts = [];
  const groundY = Hc * 0.8;
  function emoji(e, x, y, size, a = 1, rot = 0) {
    c.save(); c.globalAlpha = a; c.translate(x, y); c.rotate(rot);
    c.font = `${size}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e, 0, 0); c.restore();
  }
  function petImg(t) {
    const m = def.move;
    if (m === 'sleep' || m === 'belly') return ok(img.sleep) ? img.sleep : img.idle;
    if (['walk', 'run', 'hurdle', 'frisbee', 'sniff', 'pounce', 'swim'].includes(m) && img.walk.length && !(m === 'sniff' && Math.sin(t * 2.2) > 0.4)) {
      const f = img.walk[Math.floor(t * (m === 'walk' || m === 'sniff' ? 9 : 14)) % img.walk.length]; if (ok(f)) return f;
    }
    if (m === 'sit' || m === 'stretch') { if (t > DUR * 0.6 && ok(img.happy)) return img.happy; return ok(img.sit) ? img.sit : img.idle; }
    if (m === 'spin' && ok(img.happy)) return img.happy;
    return ok(img.happy) && t > DUR * 0.7 ? img.happy : img.idle;
  }
  function drawBg(t) {
    const g = c.createLinearGradient(0, 0, 0, Hc); g.addColorStop(0, bg.sky[0]); g.addColorStop(1, bg.sky[1]);
    c.fillStyle = g; c.fillRect(0, 0, Wc, Hc);
    const scroll = ['walk', 'run', 'hurdle', 'frisbee'].includes(def.move) ? t * (def.move === 'walk' ? 40 : 90) : 0;
    if (bg.stars) for (let i = 0; i < 18; i++) { c.fillStyle = `rgba(255,255,230,${0.4 + 0.4 * Math.sin(t * 3 + i)})`; c.fillRect((i * 53) % Wc, (i * 29) % (Hc * 0.5), 2, 2); }
    if (bg.hills) { c.fillStyle = bg.hills; for (let i = -1; i < 4; i++) { const x = ((i * 140 - scroll * 0.4) % (Wc + 280) + Wc + 280) % (Wc + 280) - 140; c.beginPath(); c.ellipse(x, groundY, 110, 46, 0, Math.PI, 0); c.fill(); } }
    if (bg.peak) { c.fillStyle = '#5f9e4c'; c.beginPath(); c.moveTo(Wc * 0.55, groundY); c.quadraticCurveTo(Wc * 0.75, Hc * 0.18, Wc * 0.98, groundY); c.fill(); }
    if (bg.sea) { c.fillStyle = bg.sea; c.fillRect(0, groundY - 26, Wc, 16); c.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 6; i++) c.fillRect(((i * 70 - t * 30) % Wc + Wc) % Wc, groundY - 20 + Math.sin(t * 3 + i) * 2, 22, 2); }
    if (bg.spot) { c.fillStyle = 'rgba(255,245,200,.28)'; c.beginPath(); c.moveTo(Wc / 2 - 20, 0); c.lineTo(Wc / 2 + 20, 0); c.lineTo(Wc / 2 + 90, groundY + 10); c.lineTo(Wc / 2 - 90, groundY + 10); c.fill(); }
    if (bg.counter) { c.fillStyle = '#a8784e'; c.fillRect(0, groundY - 46, Wc * 0.36, 46); c.fillStyle = '#c99a6a'; c.fillRect(0, groundY - 50, Wc * 0.36, 6); }
    if (bg.stalls) for (let i = 0; i < 3; i++) { const x = 20 + i * (Wc / 3); c.fillStyle = ['#ff9f7a', '#7ad3a8', '#ffd34d'][i]; c.fillRect(x, groundY - 70, 70, 14); c.fillStyle = '#c99a6a'; c.fillRect(x + 4, groundY - 56, 4, 56); c.fillRect(x + 62, groundY - 56, 4, 56); }
    if (bg.tent) emoji('⛺', Wc * 0.18, groundY - 22, 44);
    if (bg.pool) { c.fillStyle = '#4fb6e0'; c.fillRect(0, groundY - 30, Wc, Hc); c.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 8; i++) c.fillRect(((i * 50 + t * 20) % Wc), groundY - 26 + Math.sin(t * 4 + i) * 3, 18, 2); }
    else { c.fillStyle = bg.floor; c.fillRect(0, groundY, Wc, Hc - groundY); }
    if (bg.flash && Math.floor(t * 3) % 2 === 0 && t % 0.33 < 0.08) { c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(0, 0, Wc, Hc); }
  }
  function drawProps(t) {
    const n = def.props.length, scroll = ['walk', 'run'].includes(def.move) ? t * (def.move === 'walk' ? 40 : 90) : def.move === 'hurdle' ? t * 110 : 0;
    def.props.forEach((e, i) => {
      if (def.move === 'frisbee') return;
      let x = Wc * (0.2 + 0.6 * (i + 0.5) / n), y = groundY - 14;
      if (scroll) x = ((x - scroll) % (Wc + 60) + Wc + 60) % (Wc + 60) - 30;
      if (def.move === 'hurdle') y = groundY - 12;
      if (['sniff', 'pounce'].includes(def.move)) { x = Wc * (0.15 + 0.7 * i / Math.max(1, n - 1)); y = groundY - 10 + Math.sin(t * 4 + i) * 2; }
      if (def.fx === 'flash' && i === 0) { x = Wc * 0.12; y = groundY - 40; }
      emoji(e, x, y, 26);
    });
  }
  function petPos(t) {
    const m = def.move, k = Math.min(1, t / DUR);
    let x = Wc * 0.5, y = groundY - 4, rot = 0, flip = 1, s = 1;
    if (m === 'sniff' || m === 'pounce') { x = Wc * (0.2 + 0.6 * (0.5 - 0.5 * Math.cos(k * Math.PI * 2))); flip = Math.sin(k * Math.PI * 2) >= 0 ? 1 : -1; if (m === 'pounce' && k > 0.7) { const q = (k - 0.7) / 0.3; y -= Math.sin(q * Math.PI) * 40; x = Wc * 0.75; } }
    if (m === 'hurdle') { const ph = (t * 1.55) % 1; y -= Math.max(0, Math.sin(ph * Math.PI)) * 46; x = Wc * 0.38; }
    if (m === 'run') { y -= Math.abs(Math.sin(t * 14)) * 6; x = Wc * 0.42 + Math.sin(t * 1.3) * 30; }
    if (m === 'walk') { y -= Math.abs(Math.sin(t * 9)) * 2; x = Wc * 0.45; }
    if (m === 'frisbee') { x = Wc * (0.2 + 0.55 * k); if (k > 0.72) { const q = (k - 0.72) / 0.28; y -= Math.sin(Math.min(1, q * 1.6) * Math.PI) * 54; } }
    if (m === 'swim') { y = groundY - 18 + Math.sin(t * 5) * 4; x = Wc * (0.3 + 0.4 * k); }
    if (m === 'spin') { rot = k < 0.8 ? 0 : 0; flip = Math.cos(t * 7) >= 0 ? 1 : -1; s = 1 + Math.abs(Math.sin(t * 7)) * 0.06; y -= Math.abs(Math.sin(t * 3.5)) * 14; }
    if (m === 'sit') { y -= Math.abs(Math.sin(t * 3)) * 3; s = 1 + (t > DUR * 0.6 ? Math.sin((t - DUR * 0.6) * 10) * 0.03 : 0); }
    if (m === 'stretch') { s = 1; rot = Math.sin(t * 1.6) * 0.08; }
    if (m === 'sleep' || m === 'belly') { y -= Math.sin(t * 2) * 2; s = 1 + Math.sin(t * 2) * 0.02; }
    if (fail && k > 0.55 && m !== 'sleep') rot = Math.sin(t * 20) * 0.12; // 딴짓
    return { x, y, rot, flip, s };
  }
  function spawnFx(t, dt) {
    const rate = def.fx === 'leaf' ? 3 : def.fx === 'bubbles' ? 6 : 4;
    if (Math.random() < rate * dt * (great ? 2 : 1)) {
      const e = { stars: '⭐', hearts: '💗', notes: '🎵', q: '❔', zzz: '💤', coins: '🪙', flash: '✨', calm: '🍃', bubbles: '🫧', leaf: '🍃' }[def.fx] || '✨';
      parts.push({ e: fail && Math.random() < 0.5 ? '💦' : e, x: Wc * 0.5 + (Math.random() - 0.5) * 90, y: groundY - 70, vy: -24 - Math.random() * 30, vx: (Math.random() - 0.5) * 24, t: 0, life: 1.4 + Math.random() * 0.6, s: 16 + Math.random() * 8 });
    }
    if (great && Math.random() < 6 * dt) parts.push({ e: Math.random() < 0.5 ? '✨' : '🌟', x: Math.random() * Wc, y: Math.random() * Hc * 0.6, vy: -10, vx: 0, t: 0, life: 0.9, s: 14 + Math.random() * 10 });
  }
  let last = t0;
  function frame(now) {
    if (done) return;
    const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBg(t); drawProps(t);
    // frisbee flying in
    if (def.move === 'frisbee') { const k = Math.min(1, t / DUR), fx = Wc * (0.95 - 0.25 * k), fy = Hc * 0.25 + Math.sin(k * 3) * 12 + k * 30; if (k < 0.85) emoji('🥏', fx, fy, 26, 1, t * 8); }
    const P = petPos(t), im = petImg(t), sz = Hc * 0.62 * P.s;
    c.fillStyle = 'rgba(0,0,0,.16)'; c.beginPath(); c.ellipse(P.x, groundY + 2, sz * 0.32, sz * 0.07, 0, 0, 7); c.fill();
    if (ok(im)) { c.save(); c.translate(P.x, P.y - sz * 0.42); c.rotate(P.rot); c.scale(P.flip, 1); c.drawImage(im, -sz / 2, -sz / 2, sz, sz); c.restore(); }
    if (def.move === 'swim') { c.fillStyle = 'rgba(79,182,224,.75)'; c.fillRect(0, P.y - sz * 0.12, Wc, Hc); }
    if (def.move === 'belly' && def.props[0]) emoji(def.props[0], P.x + Math.sin(t * 6) * 16, P.y - sz * 0.62, 26);
    if (def.move === 'stretch') emoji('🧘', P.x + 60, P.y - 50, 24, 0.9);
    spawnFx(t, dt);
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.t > q.life) { parts.splice(i, 1); continue; } emoji(q.e, q.x, q.y, q.s, Math.min(1, (q.life - q.t) * 2)); }
    // the line of the scene and the x2 badge
    if (def.line && t > 0.4) { const a = Math.min(1, (t - 0.4) * 3); c.globalAlpha = a; c.fillStyle = 'rgba(255,255,255,.92)'; const w = Math.min(Wc - 20, c.measureText ? def.line.length * 13 + 26 : 160); c.beginPath(); c.roundRect ? c.roundRect(Wc / 2 - w / 2, 10, w, 28, 14) : c.rect(Wc / 2 - w / 2, 10, w, 28); c.fill(); c.font = '700 14px sans-serif'; c.fillStyle = '#5a4a40'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(fail ? '오늘은 딴짓을 했어요…' : def.line, Wc / 2, 24); c.globalAlpha = 1; }
    if (great && t > 1.2) { const k = Math.min(1, (t - 1.2) * 4), pulse = 1 + Math.sin(t * 9) * 0.05; c.save(); c.translate(Wc - 46, Hc - 36); c.scale(k * pulse, k * pulse); c.rotate(-0.12); c.fillStyle = '#ff7f60'; c.beginPath(); c.arc(0, 0, 30, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); c.font = '900 20px sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('×2', 0, 1); c.restore(); }
    if (t >= DUR) { done = true; finish(); return; }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return { done: p, skip() { if (!done) { done = true; cancelAnimationFrame(raf); finish(); } } };
}
export const hasScene = id => !!SCENES[id];
