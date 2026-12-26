// 마이 디자인: draw pixel patterns on a blank template, then use them as wallpaper, floor, a rug or the pet's T-shirt.
// Patterns are 32×32 pixels with a 16-colour palette (colour 0 is see-through). Original tool, made for this game.
import * as THREE from 'three';

export const N = 32;
export const DEFAULT_PAL = ['transparent', '#ffffff', '#3a2a24', '#ff6f61', '#ffb3ba', '#ffd27a', '#ff9f43', '#a8dc8f', '#2f9e8f', '#7ec8ff', '#3d6fd6', '#b79cff', '#c98a5a', '#f1dccd', '#9a8178', '#000000'];
export const KINDS = { pattern: { name: '무늬', use: '벽지·바닥·러그' }, shirt: { name: '티셔츠', use: '아이 옷' } };
export const MAX_DESIGNS = 10;

export const STORE = { list: [] }; // the save's designs, read by the room and the pet model
export function setDesigns(list) { STORE.list = list || []; }
export const byId = id => STORE.list.find(d => d.id === id);

export function blank(kind) { return { id: 'd' + Date.now().toString(36), name: kind === 'shirt' ? '내 티셔츠' : '내 무늬', kind, px: (kind === 'shirt' ? '3' : '1').repeat(N * N), pal: DEFAULT_PAL.slice() }; }
const idx = (d, i) => parseInt(d.px[i], 16);

// draw a design into a 2d context at a scale (1 = 32px)
export function paint(ctx, d, s = 1, bgForClear = null) {
  ctx.clearRect(0, 0, N * s, N * s);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = idx(d, y * N + x);
    if (c === 0) { if (bgForClear) { ctx.fillStyle = ((x + y) % 2) ? bgForClear[0] : bgForClear[1]; ctx.fillRect(x * s, y * s, s, s); } continue; }
    ctx.fillStyle = d.pal[c]; ctx.fillRect(x * s, y * s, s, s);
  }
}
export function dataUrl(d, s = 4) { const c = document.createElement('canvas'); c.width = c.height = N * s; paint(c.getContext('2d'), d, s); return c.toDataURL('image/png'); }
// a crisp pixel texture for three.js
const cache = new Map();
export function texture(id, repeat = [1, 1], base = '#ffffff') {
  const d = byId(id); if (!d) return null;
  const key = id + d.px + d.pal.join() + repeat.join() + base;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = N * 4;
  const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, c.width, c.height);
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = N * 4; paint(tmp.getContext('2d'), d, 4); x.drawImage(tmp, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
  cache.set(key, t);
  return t;
}

// ---------- the editor ----------
// openEditor(design, onSave(design), onClose)
export function openEditor(design, onSave, onClose, buzz = () => {}) {
  const d = JSON.parse(JSON.stringify(design));
  let color = d.kind === 'shirt' ? 1 : 2, tool = 'pen', size = 1, mirror = false, undo = [], drawing = false;
  const root = document.createElement('div'); root.className = 'designer';
  root.innerHTML = `
    <div class="dz-head"><input class="dz-name" maxlength="10" value="${d.name.replace(/"/g, '')}" aria-label="디자인 이름"><button class="tx dz-x" aria-label="닫기">✕</button></div>
    <p class="dz-hint">${KINDS[d.kind].name} 도안 · ${d.kind === 'shirt' ? '점선 안이 옷 몸판이에요. 그린 무늬가 옷 전체에 감겨요' : '그린 무늬가 벽지·바닥·러그에 반복해서 깔려요'}</p>
    <div class="dz-stage"><canvas class="dz-cv" width="${N * 12}" height="${N * 12}"></canvas></div>
    <div class="dz-tools">
      <button data-tool="pen" class="on">펜</button><button data-tool="erase">지우개</button><button data-tool="fill">채우기</button><button data-tool="pick">스포이트</button>
      <button data-size="1">굵기 1</button><button data-mirror="1">좌우 대칭</button><button data-undo="1">되돌리기</button><button data-clear="1">전체 지우기</button>
    </div>
    <div class="dz-pal"></div>
    <p class="dz-hint">색을 한 번 더 누르면 그 색을 바꿀 수 있어요</p>
    <div class="dz-foot"><button class="pill ghost dz-cancel">그만두기</button><button class="pill dz-save">저장하기</button></div>
    <input type="color" class="dz-color" hidden>`;
  document.body.appendChild(root);
  const cv = root.querySelector('.dz-cv'), ctx = cv.getContext('2d'), S = 12;
  const draw = () => {
    paint(ctx, d, S, ['#efe6df', '#f8f2ec']);
    ctx.strokeStyle = 'rgba(0,0,0,.07)'; ctx.lineWidth = 1;
    for (let i = 0; i <= N; i++) { ctx.beginPath(); ctx.moveTo(i * S + 0.5, 0); ctx.lineTo(i * S + 0.5, N * S); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * S + 0.5); ctx.lineTo(N * S, i * S + 0.5); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.moveTo(N * S / 2, 0); ctx.lineTo(N * S / 2, N * S); ctx.moveTo(0, N * S / 2); ctx.lineTo(N * S, N * S / 2); ctx.stroke();
    if (d.kind === 'shirt') { // T-shirt template guide
      ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(58,42,36,.55)'; ctx.lineWidth = 2;
      const u = S; ctx.beginPath();
      ctx.moveTo(10 * u, 3 * u); ctx.lineTo(13 * u, 5 * u); ctx.lineTo(19 * u, 5 * u); ctx.lineTo(22 * u, 3 * u); ctx.lineTo(29 * u, 8 * u); ctx.lineTo(26 * u, 12 * u); ctx.lineTo(24 * u, 11 * u);
      ctx.lineTo(24 * u, 29 * u); ctx.lineTo(8 * u, 29 * u); ctx.lineTo(8 * u, 11 * u); ctx.lineTo(6 * u, 12 * u); ctx.lineTo(3 * u, 8 * u); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    }
  };
  const pal = root.querySelector('.dz-pal');
  const drawPal = () => {
    pal.innerHTML = d.pal.map((c, i) => `<button data-c="${i}" class="${i === color ? 'on' : ''}" style="${i ? `background:${c}` : ''}" aria-label="${i ? '색 ' + i : '투명'}">${i ? '' : '⌀'}</button>`).join('');
    pal.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      const i = +b.dataset.c;
      if (i === color && i > 0) { const inp = root.querySelector('.dz-color'); inp.value = d.pal[i].length === 7 ? d.pal[i] : '#ffffff'; inp.oninput = () => { d.pal[i] = inp.value; drawPal(); draw(); }; inp.click(); return; }
      color = i; if (tool === 'erase' || tool === 'pick') setTool('pen'); drawPal(); buzz(4);
    });
  };
  const setTool = t => { tool = t; root.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); };
  const save = () => { undo.push(d.px); if (undo.length > 30) undo.shift(); };
  const setPx = (x, y, c) => { if (x < 0 || y < 0 || x >= N || y >= N) return; const i = y * N + x; d.px = d.px.slice(0, i) + c.toString(16) + d.px.slice(i + 1); };
  const stamp = (x, y) => {
    const c = tool === 'erase' ? 0 : color;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) { setPx(x + dx, y + dy, c); if (mirror) setPx(N - 1 - x - dx, y + dy, c); }
  };
  const fill = (x, y) => {
    const from = idx(d, y * N + x), to = color; if (from === to) return;
    const st = [[x, y]], arr = d.px.split('');
    while (st.length) { const [a, b] = st.pop(); if (a < 0 || b < 0 || a >= N || b >= N) continue; const i = b * N + a; if (parseInt(arr[i], 16) !== from) continue; arr[i] = to.toString(16); st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
    d.px = arr.join('');
  };
  const cell = e => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * N), Math.floor((e.clientY - r.top) / r.height * N)]; };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); cv.setPointerCapture?.(e.pointerId);
    const [x, y] = cell(e);
    if (tool === 'pick') { color = idx(d, y * N + x); setTool('pen'); drawPal(); return; }
    save();
    if (tool === 'fill') { fill(x, y); draw(); buzz(8); return; }
    drawing = true; stamp(x, y); draw();
  });
  cv.addEventListener('pointermove', e => { if (!drawing) return; const [x, y] = cell(e); stamp(x, y); draw(); });
  const end = () => { drawing = false; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  root.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  root.querySelector('[data-size]').onclick = e => { size = size === 1 ? 2 : size === 2 ? 3 : 1; e.target.textContent = '굵기 ' + size; };
  root.querySelector('[data-mirror]').onclick = e => { mirror = !mirror; e.target.classList.toggle('on', mirror); };
  root.querySelector('[data-undo]').onclick = () => { if (undo.length) { d.px = undo.pop(); draw(); } };
  root.querySelector('[data-clear]').onclick = () => { save(); d.px = (d.kind === 'shirt' ? '3' : '1').repeat(N * N); draw(); };
  const close = () => { root.remove(); onClose?.(); };
  root.querySelector('.dz-x').onclick = close; root.querySelector('.dz-cancel').onclick = close;
  root.querySelector('.dz-save').onclick = () => { d.name = root.querySelector('.dz-name').value.trim() || d.name; root.remove(); onSave(d); };
  drawPal(); draw();
  return root;
}
