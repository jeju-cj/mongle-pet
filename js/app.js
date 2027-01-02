// 몽글펫: app controller — adoption, HUD, sheets (care, day, decorate, shop, more), photo, weather, native bridge.
import { load, save, newPet, exportBackup, importBackup, wipe, today } from './save.js';
import { BREEDS, EYES, WEAR, wearPrice, wearFree } from './model.js';
import { WALLS, FLOORS, CATALOG } from './room.js';
import { BUILD, NOTES } from './updates.js';
import { STATS, TRAITS, ACTS, GOODS, MISSIONS, ENDINGS, TIERS, GESTURES, stageOf, STAGE_WEEKS, ageText, SEASONS, seasonOf, josa, growthOf } from './data.js';
import * as sim from './sim.js';
import * as W from './world.js';
import { portrait, petSprites, facePortrait, wearThumb } from './sprites.js';
import * as SNS from './sns.js';
import { playScene } from './scene.js';
import { playAct3D } from './actstage.js';
import * as D from './design.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = n => Number(n).toLocaleString('ko-KR');
const native = window.MonglePet || null; // Android bridge (APK only)
// swipe an overlay away in any of the given directions ('up', 'down', 'left', 'right'); a short touch stays a tap
function swipeAway(el, dirs, onClose, canStart = () => true) {
  let sx = 0, sy = 0, on = false, live = false, t0 = 0;
  const begin = (x, y, tgt) => { if (!canStart(tgt)) return; sx = x; sy = y; on = true; live = false; t0 = performance.now(); };
  const moveTo = (x, y, ev) => {
    if (!on) return;
    let dx = x - sx, dy = y - sy;
    if (!live) {
      if (Math.hypot(dx, dy) < 10) return;
      const horiz = Math.abs(dx) > Math.abs(dy);
      const dir = horiz ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      if (!dirs.includes(dir)) { on = false; return; }
      live = horiz ? 'x' : 'y'; el.classList.add('swiping'); el.classList.remove('snapback');
    }
    if (live === 'x') { if (!dirs.includes('left')) dx = Math.max(0, dx); if (!dirs.includes('right')) dx = Math.min(0, dx); el.style.transform = `translateX(${dx}px)`; el.style.opacity = String(1 - Math.min(0.7, Math.abs(dx) / 300)); }
    else { if (!dirs.includes('up')) dy = Math.max(0, dy); if (!dirs.includes('down')) dy = Math.min(0, dy); el.style.transform = `translateY(${dy}px)`; el.style.opacity = String(1 - Math.min(0.7, Math.abs(dy) / 240)); }
    if (ev && ev.cancelable) ev.preventDefault();
  };
  const finish = (x, y) => {
    if (!on) return; on = false;
    if (!live) return;
    el.classList.remove('swiping');
    const d = live === 'x' ? Math.abs(x - sx) : Math.abs(y - sy), v = d / Math.max(1, performance.now() - t0);
    el.dataset.swiped = '1'; setTimeout(() => { delete el.dataset.swiped; }, 50);
    if (d > 70 || (v > 0.5 && d > 25)) { W.buzz(6); el.style.transform = ''; el.style.opacity = ''; onClose(); }
    else { el.classList.add('snapback'); el.style.transform = ''; el.style.opacity = ''; }
    live = false;
  };
  let lx = 0, ly = 0;
  el.addEventListener('touchstart', e => { const t = e.touches[0]; lx = t.clientX; ly = t.clientY; begin(lx, ly, e.target); }, { passive: true });
  el.addEventListener('touchmove', e => { const t = e.touches[0]; lx = t.clientX; ly = t.clientY; moveTo(lx, ly, e); }, { passive: false });
  el.addEventListener('touchend', () => finish(lx, ly)); el.addEventListener('touchcancel', () => finish(lx, ly));
  el.addEventListener('click', e => { if (el.dataset.swiped) { e.stopPropagation(); e.preventDefault(); } }, true);
}
let G = load();
const persist = (now) => save(G, now);

// ---------- feedback helpers ----------
let toastT = 0;
$('toast').onclick = () => { $('toast').hidden = true; };
$('modal').addEventListener('click', e => { if (e.target.id === 'modal' && $('modal-card').querySelector('#ph-close')) $('modal').hidden = true; });
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2200); }
function coinFx(n) {
  showCoins();
  const c = $('coins'), f = document.createElement('i');
  f.className = 'cfloat' + (n < 0 ? ' minus' : ''); f.textContent = (n > 0 ? '+' : '−') + won(Math.abs(n)); c.appendChild(f); setTimeout(() => f.remove(), 1100);
  if (n > 0) tone2();
}
function tone2() { try { const a = W.audio(); if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(1320, a.currentTime); o.frequency.exponentialRampToValueAtTime(2200, a.currentTime + 0.15); g.gain.setValueAtTime(0.07, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.2); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.22); } catch (e) { /* ignore */ } }
function showCoins() { $('coin-n').textContent = won(G.coins); }
function noMoney(need, el) {
  W.say(`코인이 ${won(need)} 모자라요`); W.buzz([10, 40, 10]);
  for (const x of [el, $('coins')]) if (x) { x.classList.remove('shake'); void x.offsetWidth; x.classList.add('shake'); }
}
function give(n, why) { if (!n) return; G.coins += n; coinFx(n); if (why) toast(why); persist(); }

// ---------- HUD ----------
const NEEDS = [['hunger', '배'], ['thirst', '물'], ['clean', '청결'], ['bored', '놀이'], ['sleepy', '잠'], ['health', '건강']];
function hud() {
  const p = G.pet; if (!p) return;
  if (G.gifts) giftChip();
  const st = stageOf(p.week);
  $('pet-name').textContent = p.name;
  $('pet-sub').textContent = `${st.name} · ${ageText(p.week)} · ${BREEDS[p.sp].find(b => b.id === p.breed).name}`;
  $('needs').innerHTML = NEEDS.map(([k, n]) => `<div class="need ${p.needs[k] < 30 ? 'low' : ''}"><span>${n}</span><i><em style="width:${Math.round(p.needs[k])}%"></em></i></div>`).join('')
    + `<div class="need ${p.hidden.stress > 60 ? 'low' : ''}"><span>기분</span><i><em style="width:${Math.round(100 - p.hidden.stress)}%;background:#ff8fa0"></em></i></div>`;
  hudMongle(); hudStar();
  renderQuest();
  showCoins();
  $('btn-place').setAttribute('aria-label', W.getPlace() === 'room' ? '마당으로 나가기' : '방으로 들어가기');
}
// 펫스타그램 shortcut (only once the account is open), with our pet's face big on the icon
let starKey = '';
function hudStar() {
  const b = $('star-btn'), on = !!G.sns?.on && !!G.pet;
  b.hidden = !on; document.body.classList.toggle('has-star', on);
  if (!on) return;
  const p = G.pet, key = [p.id, p.sp, p.breed, p.coat, p.eye, p.week >> 2, JSON.stringify(G.wardrobe.wearing)].join('|');
  if (key !== starKey) { starKey = key; setTimeout(() => { const u = facePortrait(p.sp, p.breed, { coat: p.coat, eye: p.eye, g: Math.max(0.3, Math.min(1, 0.3 + p.week / 74)), outfit: G.wardrobe.wearing }); if (u) $('star-face').src = u; }, 300); }
  const news = (G.sns.offers || []).some(o => !o.done && !o.seen);
  $('star-dot').hidden = !news;
}
$('star-btn').onclick = () => { W.buzz(10); W.audio(); const b = $('star-btn'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); openStar(); };
// the 펫스타그램 popup
let starOpen = false;
function openStar() {
  if (!G.sns?.on) { moreTab = 'sns'; openSheet('more'); return; }
  closeSheet(); if (questOpen) toggleQuest(false);
  (G.sns.offers || []).forEach(o => { o.seen = true; });
  starOpen = true; $('starpop').hidden = false; renderStar(); hudStar();
}
function renderStar() { if (!starOpen) return; const b = $('sp-body'); b.innerHTML = snsHtml(); bindSheet(b); }
function closeStar() { starOpen = false; $('starpop').hidden = true; $('sp-card').style.transform = ''; }
$('sp-x').onclick = () => { W.buzz(6); closeStar(); };
$('starpop').addEventListener('click', e => { if (e.target.id === 'starpop') closeStar(); });
function refreshSns() { if (sheetName === 'more' && moreTab === 'sns') renderSheet(); renderStar(); }
// ---------- 창고: things put away, like a game's item window. Take one out, or sell it back for 40% ----------
const SELL_RATE = 0.4;
const sellPrice = c => Math.floor((c.price || 0) * SELL_RATE / 5) * 5;
let invOpen = false, invSure = '';
let invTab = 'items';
function openInv(tab) {
  closeSheet(); if (questOpen) toggleQuest(false); if (starOpen) closeStar(); if (shopOpen) closeShop(); W.closeFm();
  invTab = tab || (G.gifts.length ? 'gifts' : 'items');
  invOpen = true; invSure = ''; $('invpop').hidden = false; renderInv();
}
function closeInv() { invOpen = false; $('invpop').hidden = true; $('inv-card').style.transform = ''; }
function renderInv() {
  if (!invOpen) return;
  const gn = G.gifts.length;
  $('inv-tabs').innerHTML = `<button data-it="items" class="${invTab === 'items' ? 'on' : ''}">📦 물건</button><button data-it="gifts" class="${invTab === 'gifts' ? 'on' : ''}">🎁 선물함${gn ? `<em>${gn}</em>` : ''}</button>`;
  $('inv-tabs').querySelectorAll('[data-it]').forEach(x => x.onclick = () => { W.buzz(6); invTab = x.dataset.it; invSure = ''; renderInv(); });
  if (invTab === 'gifts') return renderGifts();
  const st = G.room.store, counts = {};
  for (const t of st) counts[t] = (counts[t] || 0) + 1;
  const ids = Object.keys(counts).filter(t => CATALOG.some(c => c.id === t));
  const pics = W.itemThumbs(ids), place = W.getPlace();
  const b = $('inv-body');
  const bagIds = GOODS.filter(g => G.bag[g.id] > 0), bagPics = W.propThumbs(bagIds.map(g => g.id));
  const bagHtml = bagIds.length ? `<p class="inv-note">가방 · 돌보기에서 써요</p><div class="inv-bag">${bagIds.map(g => `<div class="inv-bg">${bagPics[g.id] ? `<img src="${bagPics[g.id]}" alt="">` : ''}<b>${esc(g.name)}</b><em>${G.bag[g.id]}${g.id === 'premium' ? '끼' : g.id === 'shampoo' ? '번' : '개'}</em></div>`).join('')}</div>` : '';
  b.innerHTML = bagHtml + (ids.length ? `<p class="inv-note">꺼내면 ${place === 'yard' ? '마당' : '방'}에 바로 놓여요. 팔면 산 값의 40%를 돌려받아요.</p><div class="inv-grid">${ids.map(t => {
    const c = CATALOG.find(x => x.id === t), sp = sellPrice(c), gearOut = c.gear && place !== 'room';
    return `<div class="inv-it"><div class="inv-pic">${pics[t] ? `<img src="${pics[t]}" alt="">` : ''}${counts[t] > 1 ? `<em>×${counts[t]}</em>` : ''}</div><b>${esc(c.name)}</b>
      <div class="inv-btns"><button class="pill" data-inv-out="${t}" ${gearOut ? 'disabled' : ''}>${gearOut ? '방에서만' : '꺼내기'}</button>${sp ? `<button class="pill ghost ${invSure === t ? 'sure' : ''}" data-inv-sell="${t}">${invSure === t ? `정말 팔까요? +${won(sp)}` : `팔기 +${won(sp)}`}</button>` : '<span class="inv-free">무료 물건</span>'}</div></div>`;
  }).join('')}</div>` : `<div class="inv-empty"><div class="inv-box">📦</div><p>창고가 비어 있어요</p><small>방에서 가구를 꾹 누르고 [창고]를 누르면 여기로 와요</small></div>`);
  b.querySelectorAll('[data-inv-out]').forEach(x => x.onclick = () => {
    const t = x.dataset.invOut, c = CATALOG.find(k => k.id === t);
    if (c.gear && G.room.items.some(i => i.type === t)) { showTip('🐾', `${c.name}${josa(c.name, '은', '는').slice(-1)} 이미 방에 있어요`, null, '', 3500); return; }
    const r = W.addItem(t); if (r.need) return;
    W.buzz([10, 30, 10]); persist(true); hud(); closeInv();
    showTip('📦', `${c.name}${josa(c.name, '을', '를').slice(-1)} 꺼냈어요. 꾹 누르면 옮기거나 돌릴 수 있어요`, null, '', 5000);
  });
  b.querySelectorAll('[data-inv-sell]').forEach(x => x.onclick = () => {
    const t = x.dataset.invSell, c = CATALOG.find(k => k.id === t);
    if (invSure !== t) { invSure = t; W.buzz(8); renderInv(); return; }
    const i = G.room.store.indexOf(t); if (i < 0) return;
    G.room.store.splice(i, 1); const sp = sellPrice(c); G.coins += sp; invSure = '';
    W.buzz([8, 30, 14]); persist(true); hud(); coinFx(sp); renderInv();
    showTip('🪙', `${c.name}${josa(c.name, '을', '를').slice(-1)} 팔고 ${won(sp)}코인을 받았어요`, null, '', 3500);
  });
}
$('inv-x').onclick = () => { W.buzz(6); closeInv(); };
$('invpop').addEventListener('click', e => { if (e.target.id === 'invpop') closeInv(); });
W.hooks.onStored = def => showTip('📦', `${def.name}${josa(def.name, '을', '를').slice(-1)} 창고에 넣었어요. 창고에서 다시 꺼내거나 팔 수 있어요`, () => openInv(), '창고 열기', 6000);
// ---------- 가게: a floating shop window. Categories down the left, a board of items with pictures and prices on the right ----------
const SHOP_TABS = [['mart', '마트', '🛒'], ['gear', '펫용품', '🐾'], ['wear', '옷·소품', '👕'], ['furn', '가구', '🪑'], ['salon', '미용실', '✂'], ['estate', '부동산', '🏡'], ['adopt', '입양', '💗']];
const FURN_NOTE = {
  box: '아이가 쏙 들어가서 자요. 처음부터 있는 침대예요',
  tangerine: '방이 상큼하게 밝아져요',
  teddy: '아이 옆에 두는 폭신한 친구예요',
  plant: '방에 초록 잎을 더해요',
  bed: '아이가 올라가서 폭신하게 자요',
  toybox: '장난감이 가득한 상자예요',
  lamp: '밤에 방을 따뜻하게 밝혀요',
  rug: '바닥에 까는 동그란 러그예요. 아이가 위를 걸어 다녀요',
  table: '작은 티 테이블이에요',
  shelf: '책과 소품을 올려 두는 책장이에요',
  house: '아이만의 작은 집이에요',
  tower: '고양이가 좋아하는 높은 캣타워예요',
  sofa: '방이 아늑해지는 미니 소파예요'
};
const WEAR_NOTE = {
  ribbon: '머리 위에 크고 또렷한 물방울 리본을 달아요',
  tag: '목에 반짝이는 금색 이름표를 걸어요',
  scarf: '목에 파란 반다나를 둘러요',
  glasses: '눈 앞에 동그란 안경을 씌워요',
  beanie: '머리에 폭신한 니트 털모자를 씌워요',
  crown: '머리 위에 동그란 귤 모자를 얹어요',
  tshirt: '파랑·하양 줄무늬 티를 입어요. 앞발에 소매가 있어요',
  raincoat: '반짝이는 노란 우비와 모자를 입어요',
  sweater: '눈꽃 무늬 겨울 니트와 목폴라를 입어요',
  hanbok: '분홍 저고리에 색동 소매, 파란 고름의 꼬까 한복이에요',
  sheep: '머리부터 폭 씌우는 보슬보슬 아기 양 옷이에요. 분홍 귀와 리본, 네 발 소매까지 있고, 따로 산 모자·리본·이름표는 옷 위에 올라가요'
};
let shopOpen = false, shopSel = null, shopDraw = 0;
function openShop(tab) {
  closeSheet(); if (questOpen) toggleQuest(false); if (starOpen) closeStar(); if (invOpen) closeInv(); W.closeFm();
  if (tab) shopTab = tab;
  shopOpen = true; shopSel = null; $('shoppop').hidden = false; renderShop(); sheetTip('shop');
}
function closeShop() { shopOpen = false; $('shoppop').hidden = true; $('shop-card').style.transform = ''; }
function shopItems() {
  const cat = G.pet.sp === 'cat', w = G.wardrobe, R = G.room;
  const inRoom = t => R.items.filter(i => i.type === t).length + (R.yardItems || []).filter(i => i.type === t).length, inStore = t => R.store.filter(x => x === t).length;
  if (shopTab === 'mart') return GOODS.map(g => ({ id: g.id, kind: 'good', name: g.name, price: g.price, note: g.note, badge: G.bag[g.id] ? `가방 ${G.bag[g.id]}` : '', pic: ['prop', g.id] }));
  if (shopTab === 'gear') return CATALOG.filter(c => c.gear && !(c.cat && !cat)).map(c => { const n = inRoom(c.id) + inStore(c.id); return { id: c.id, kind: 'gear', name: c.name, price: c.price, note: c.note, badge: inRoom(c.id) ? '방에 있어요' : inStore(c.id) ? '창고에 있어요' : '', own: n > 0, pic: ['item', c.id] }; });
  if (shopTab === 'furn') return CATALOG.filter(c => !c.gear && !c.custom && !(c.id === 'tower' && !cat)).map(c => ({ id: c.id, kind: 'furn', name: c.name, price: c.price, note: FURN_NOTE[c.id] || '방을 꾸며요', badge: inStore(c.id) ? `창고 ${inStore(c.id)}` : inRoom(c.id) ? `방에 ${inRoom(c.id)}` : '', pic: ['item', c.id] }));
  if (shopTab === 'wear') return WEAR.filter(x => !x.custom).sort((a, b) => wearFree(b) - wearFree(a)).map(x => { const own = w.owned.includes(x.id), on = w.wearing[x.slot] === x.id; const free = wearFree(x) && !own; return { id: x.id, kind: 'wear', name: x.name, price: wearPrice(x), orig: free ? x.price : 0, note: (WEAR_NOTE[x.id] || '') + (free ? ` · ${x.promo || '선물'}로 1월 31일까지 무료예요` : ''), badge: on ? '입는 중' : own ? '보유' : free ? `${x.promo || '선물'} 무료` : '', own, on, slot: x.slot, pic: ['wear', x.id, x.slot] }; });
  if (shopTab === 'salon') return [{ id: 'salon', kind: 'salon', name: '털 다듬기', price: 200, note: `털이 자라면 덥수룩해져요. 지금 털 길이 ${Math.round(G.pet.hidden.fur * 100)}%예요. 다듬으면 깔끔해져요`, badge: '', pic: ['prop', 'salon'] }];
  if (shopTab === 'estate') return [{ id: 'yard', kind: 'estate', name: '마당', price: 2000, note: '귤나무·풀장·꽃밭이 있는 마당이 열려요. 밖에서도 함께 놀아요', badge: G.yardOwned ? '열림' : '', own: G.yardOwned, pic: ['prop', 'yard'] }];
  if (shopTab === 'adopt') { const n = 1 + G.others.length, price = ADOPT_PRICE[n]; return [{ id: 'adopt', kind: 'adopt', name: '새 가족 입양', price: n < MAX_PETS ? price : 0, note: n < MAX_PETS ? `지금 ${n}마리, 최대 ${MAX_PETS}마리예요. 아이마다 따로 자라고, 이름표를 눌러 바꿔 가며 돌봐요` : '이미 세 아이와 함께 살고 있어요', badge: n >= MAX_PETS ? '가득' : '', own: n >= MAX_PETS, pic: ['prop', 'adopt'] }]; }
  return [];
}
function shopPic(p) {
  if (p[0] === 'item') return W.itemThumbs([p[1]])[p[1]];
  if (p[0] === 'prop') return W.propThumbs([p[1]])[p[1]];
  return '';
}
function renderShop() {
  if (!shopOpen) return;
  const items = shopItems();
  $('shop-coins').textContent = won(G.coins);
  $('shop-tabs').innerHTML = SHOP_TABS.map(([id, n, ic]) => `<button data-st="${id}" class="${shopTab === id ? 'on' : ''}"><i>${ic}</i><span>${n}</span></button>`).join('');
  const board = $('shop-board');
  board.innerHTML = items.map(it => {
    const pic = it.pic[0] === 'wear' ? '' : shopPic(it.pic);
    const poor = !it.own && it.price > G.coins;
    return `<button class="sb-it ${it.on ? 'on' : ''} ${poor ? 'poor' : ''}" data-si="${it.id}"><div class="sb-pic" data-pic="${it.pic.join(':')}">${pic ? `<img src="${pic}" alt="">` : '<i class="sb-load"></i>'}${it.badge ? `<em>${esc(it.badge)}</em>` : ''}</div><b>${esc(it.name)}</b><span class="sb-price">${it.own && it.kind !== 'furn' && it.kind !== 'good' ? '✓' : it.price ? `<i class="coin-i"></i>${won(it.price)}` : it.orig ? `<s><i class="coin-i"></i>${won(it.orig)}</s> 무료` : '무료'}</span></button>`;
  }).join('');
  $('shop-tabs').querySelectorAll('[data-st]').forEach(b => b.onclick = () => { W.buzz(6); shopTab = b.dataset.st; shopSel = null; board.scrollTop = 0; renderShop(); });
  board.querySelectorAll('[data-si]').forEach(b => b.onclick = () => { W.buzz(8); shopSel = b.dataset.si; renderShopDetail(); });
  renderShopDetail();
  // the pet wearing each item: drawn one by one after the window is up, so it opens at once
  const job = ++shopDraw, wants = [...board.querySelectorAll('[data-pic^="wear:"]')];
  const p = G.pet, opts = { coat: p.coat, eye: p.eye, g: Math.max(0.3, Math.min(1, 0.3 + p.week / 74)), weight: p.hidden.weight };
  const next = () => {
    if (job !== shopDraw || !shopOpen || !wants.length) return;
    const el = wants.shift(), [, id, slot] = el.dataset.pic.split(':');
    const u = wearThumb(p.sp, p.breed, opts, slot, id);
    if (u) el.querySelector('.sb-load')?.replaceWith(Object.assign(new Image(), { src: u, alt: '' }));
    setTimeout(next, 30);
  };
  setTimeout(next, 60);
}
function renderShopDetail() {
  const d = $('shop-detail');
  const it = shopSel && shopItems().find(x => x.id === shopSel);
  if (!it) { d.hidden = true; return; }
  const p = G.pet;
  const pic = it.pic[0] === 'wear' ? wearThumb(p.sp, p.breed, { coat: p.coat, eye: p.eye, g: Math.max(0.3, Math.min(1, 0.3 + p.week / 74)), weight: p.hidden.weight }, it.slot, it.id) : shopPic(it.pic);
  let btn = '';
  if (it.kind === 'good') btn = `<button class="pill" data-sd="buy">사기 · ${won(it.price)}코인</button>`;
  if (it.kind === 'gear') btn = it.own ? `<button class="pill ghost" disabled>${esc(it.badge)}</button>` : `<button class="pill" data-sd="buy">사서 방에 놓기 · ${won(it.price)}코인</button>`;
  if (it.kind === 'furn') btn = `<button class="pill" data-sd="buy">${it.badge.startsWith('창고') ? '창고에서 꺼내 놓기' : `사서 놓기 · ${it.price ? won(it.price) + '코인' : '무료'}`}</button>`;
  if (it.kind === 'wear') btn = it.own ? `<button class="pill" data-sd="wear">${it.on ? '벗기기' : '입히기'}</button>` : `<button class="pill" data-sd="buy">${it.price ? `사서 입히기 · ${won(it.price)}코인` : '무료로 받아서 입히기'}</button>`;
  if (it.kind === 'salon') btn = `<button class="pill" data-sd="buy">다듬기 · 200코인</button>`;
  if (it.kind === 'estate') btn = it.own ? `<button class="pill" data-sd="go">마당으로 가기</button>` : `<button class="pill" data-sd="buy">마당 열기 · 2,000코인</button>`;
  if (it.kind === 'adopt') btn = it.own ? '' : `<button class="pill" data-sd="buy">입양하기 · ${won(it.price)}코인</button>`;
  d.innerHTML = `<button class="sd-x" data-sd="x" aria-label="닫기">✕</button><div class="sd-pic">${pic ? `<img src="${pic}" alt="">` : ''}</div><h4>${esc(it.name)}</h4><p>${esc(it.note)}</p>${it.badge ? `<small class="sd-badge">${esc(it.badge)}</small>` : ''}<div class="sd-btns">${btn}</div>`;
  d.hidden = false; d.classList.remove('in'); void d.offsetWidth; d.classList.add('in');
  d.querySelectorAll('[data-sd]').forEach(b => b.onclick = () => shopAct(it, b.dataset.sd, b));
}
function shopAct(it, act, el) {
  if (act === 'x') { shopSel = null; renderShopDetail(); return; }
  const pay = n => { if (G.coins < n) { noMoney(n - G.coins, el); return false; } G.coins -= n; coinFx(-n); return true; };
  if (it.kind === 'good') { const g = GOODS.find(x => x.id === it.id); if (!pay(g.price)) return; G.bag[g.id] = (G.bag[g.id] || 0) + g.qty; W.buzz(10); persist(); }
  if (it.kind === 'gear') {
    if (W.getPlace() !== 'room') { showTip('🏠', '방에 있을 때 놓을 수 있어요', null, '', 3500); return; }
    const r = W.addItem(it.id); if (r.need) { noMoney(r.need, el); return; }
    W.buzz(15); hud(); persist(true); closeShop(); showTip('🐾', `${it.name}${josa(it.name, '을', '를').slice(-1)} 방에 놓았어요. ${it.note}`, null, '', 6000); return;
  }
  if (it.kind === 'furn') { const r = W.addItem(it.id); if (r.need) { noMoney(r.need, el); return; } firstReward('deco'); W.buzz(12); hud(); persist(true); closeShop(); showTip('🪑', `${it.name}${josa(it.name, '을', '를').slice(-1)} 놓았어요. 꾹 누르면 옮기거나 돌릴 수 있어요`, null, '', 5000); return; }
  if (it.kind === 'wear') {
    const x = WEAR.find(w => w.id === it.id), w = G.wardrobe;
    if (act === 'buy') { const c = wearPrice(x); if (c && !pay(c)) return; if (!w.owned.includes(x.id)) w.owned.push(x.id); w.wearing[x.slot] = x.id; }
    else if (w.wearing[x.slot] === x.id) delete w.wearing[x.slot]; else w.wearing[x.slot] = x.id;
    W.rebuildPet(); W.say(w.wearing[x.slot] ? '어때, 잘 어울려?' : '시원하다!'); W.buzz(10); persist(); refreshSprites();
  }
  if (it.kind === 'salon') { if (!pay(200)) return; sim.careFx(G, 'groom'); W.rebuildPet(); W.say('머리 했어!'); persist(); }
  if (it.kind === 'estate') {
    if (act === 'go' || G.yardOwned) { closeShop(); W.goPlace('yard'); return; }
    if (!pay(2000)) return; G.yardOwned = true; persist(true); closeShop(); toast('마당이 열렸어요!'); W.goPlace('yard'); return;
  }
  if (it.kind === 'adopt') { const price = ADOPT_PRICE[1 + G.others.length]; if (G.coins < price) return noMoney(price - G.coins, el); closeShop(); AD.extra = price; AD.modeDays = 56; adoptStep(1); return; }
  hud(); renderShop();
}
$('shop-x').onclick = () => { W.buzz(6); closeShop(); };
$('shoppop').addEventListener('click', e => { if (e.target.id === 'shoppop') closeShop(); });
// 몽글 at the top middle: one cloud that fills up, the number inside it
function hudMongle() {
  const b = $('hud-mongle'); if (!b || !G.pet) return;
  const v = sim.mongleNow(G.pet), f = v / sim.MONGLE.max, y = 4 + 28 * (1 - f);
  b.innerHTML = `<svg viewBox="0 0 64 40"><defs><clipPath id="mgh-k"><path d="M14 36a10 10 0 0 1-1-20A15 15 0 0 1 41 10a12 12 0 1 1 9 26Z"/></clipPath></defs><path d="M14 36a10 10 0 0 1-1-20A15 15 0 0 1 41 10a12 12 0 1 1 9 26Z" class="mgh-bg"/><rect x="0" y="${y.toFixed(1)}" width="64" height="40" class="mgh-fill" clip-path="url(#mgh-k)"/><path d="M14 36a10 10 0 0 1-1-20A15 15 0 0 1 41 10a12 12 0 1 1 9 26Z" class="mgh-line"/><text x="32" y="28" text-anchor="middle">${v}</text></svg><small>몽글</small>`;
  b.classList.toggle('full', v >= sim.MONGLE.max);
}
// ---------- 놀이터: mini-games from 협재오락실, starring our own pet (mini/index.html in a full-screen frame) ----------
const MINI_COST = 10, MINI_CAP = 400, MINI_GAME_CAP = 150;
const MINIS = [
  { id: 'run', name: '몽글런', sub: '3D로 끝없이 달리기', icon: '💨', c: '#7a5cff', isNew: true },
  { id: 'treat', name: '간식 받기', sub: '떨어지는 간식 받기', icon: '🍪', c: '#ff9a6b' },
  { id: 'bread', name: '붕어빵 가게', sub: '아이가 사장님', icon: '🐟', c: '#d9893a' },
  { id: 'race', name: '몽글 레이싱', sub: '달려서 동전 줍기', icon: '🏃', c: '#e8433a' },
  { id: 'sky', name: '몽글 비행대', sub: '날면서 점수 모으기', icon: '✈', c: '#1d7fa6' }
];
let miniEl = null, miniSprites = null, miniSpritesKey = '';
function miniCoins(g, win, r) { // how many game coins one round is worth (normal level, before the daily limit)
  let c = 0;
  // tuned so one normal round pays about 70–130 coins in every game (AI-vs-AI runs, Dec 29)
  if (g === 'bread') c = r.money / 600 + (win ? 20 : 0);
  else if (g === 'race') c = r.coins * 1.3 + (r.fin ? 10 : 0) + (win ? 25 : 0);
  else if (g === 'sky') c = 20 + 25 * Math.max(0, (r.stage || 1) - 1) + (win ? 15 : 0); // by how far they flew
  else if (g === 'run') c = r.coins / 6 + r.dist / 15 + (win ? 15 : 0);
  else c = r.score / 25 + (win ? 20 : 0);
  return Math.max(0, Math.min(MINI_GAME_CAP, Math.round(c || 0)));
}
// a long game played far: a progress bonus on top, outside the daily limit (비행대: stage 4 and up, and clearing all 10 stages)
function miniBonus(g, win, r) {
  const b = { coins: 0, lines: [] };
  if (g === 'sky') {
    const st = r.stage || 1;
    if (st >= 4) { const c = (st - 3) * 30; b.coins += c; b.lines.push(`${st}스테이지까지 +${c}`); }
    if (r.cleared) { b.coins += 200; b.lines.push('끝판 클리어 +200'); if (!G.miniClears?.sky) { G.miniClears = { ...(G.miniClears || {}), sky: 1 }; b.coins += 300; b.lines.push('첫 클리어 기념 +300'); } }
  }
  return b;
}
function petDesc(p = G.pet) { // what the 3D scenes need to build our pet
  return { sp: p.sp, breed: p.breed, coat: p.coat, eye: p.eye, g: growthOf(p.week), weight: p.hidden.weight, outfit: p === G.pet ? G.wardrobe.wearing : {}, old: p.week > 364 ? Math.min(1, (p.week - 364) / 200) : 0 };
}
function petSpriteSet(p, wear) {
  try { return petSprites(p.sp, p.breed, { coat: p.coat, eye: p.eye, g: Math.max(0.3, Math.min(1, 0.3 + p.week / 74)), weight: p.hidden.weight, outfit: wear || {} }); } catch (e) { return null; }
}
function petSpritesNow() { // the current pet's pictures, made once and reused while nothing about the pet changed
  const p = G.pet, key = [p.id, p.week, p.breed, p.coat, JSON.stringify(G.wardrobe.wearing)].join('|');
  if (miniSpritesKey !== key) { miniSprites = petSpriteSet(p, G.wardrobe.wearing); miniSpritesKey = key; }
  return miniSprites;
}
function openMini(id) {
  const p = G.pet;
  if (stageOf(p.week).id === 'newborn') { showTip('💤', `갓난아기는 아직 놀이터에 못 가요. 일과를 ${toStage()}번 더 하면 갈 수 있어요`, () => openSheet('day'), '하루 일과', 5000); return; }
  closeSheet();
  petSpritesNow();
  miniEl = document.createElement('div'); miniEl.className = 'mini-wrap';
  miniEl.innerHTML = `<iframe src="${id === 'run' ? 'mini/run.html?' : `mini/index.html?g=${id}&`}v=${BUILD}" title="미니게임" allow="autoplay"></iframe>`;
  document.body.appendChild(miniEl);
  W.setPaused?.(true);
}
function closeMini() { if (!miniEl) return; miniEl.remove(); miniEl = null; W.setPaused?.(false); hud(); persist(true); }
function miniPost(m) { miniEl?.querySelector('iframe')?.contentWindow?.postMessage({ mongleParent: 1, ...m }, location.origin); }
function miniPayLine() { const left = Math.max(0, MINI_CAP - (G.day.minigame || 0)); return `한 판에 몽글 ${MINI_COST} (지금 ${sim.mongleNow(G.pet)}) · 오늘 받을 수 있는 코인 ${left}`; }
addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data?.mongleMini || !miniEl) return;
  const d = e.data, p = G.pet;
  if (d.t === 'ready') {
    const o = G.others.find(x => x && stageOf(x.week).id !== 'newborn');
    miniPost({ t: 'init', sprites: miniSprites, pet: petDesc(), name: p.name, cat: p.sp === 'cat', rival: o ? petSpriteSet(o) : null, rivalName: o ? o.name : '귤이', pay: miniPayLine() });
  } else if (d.t === 'ask') {
    const mg = sim.mongleNow(p);
    if (mg < MINI_COST) { miniPost({ t: 'deny', why: `몽글이 ${MINI_COST - mg} 모자라요. ${sim.mongleWait(p, MINI_COST)}분쯤 뒤면 차요` }); return; }
    p.mongle.v -= MINI_COST; persist(); miniPost({ t: 'start' });
  } else if (d.t === 'done') {
    const raw = d.raw || {}, want = miniCoins(d.g, !!d.win, raw), left = Math.max(0, MINI_CAP - (G.day.minigame || 0)), base = Math.min(want, left);
    const bonus = miniBonus(d.g, !!d.win, raw), got = base + bonus.coins;
    G.coins += got; G.day.minigame = (G.day.minigame || 0) + base;
    p.needs.bored = Math.min(100, p.needs.bored + 25); p.hidden.bond = Math.min(100, p.hidden.bond + 1); p.hidden.stress = Math.max(0, p.hidden.stress - 3);
    persist(true); showCoins();
    const leftNow = Math.max(0, MINI_CAP - G.day.minigame);
    miniPost({ t: 'paid', coins: got, note: (bonus.lines.length ? `${bonus.lines.join(' · ')} (하루 한도와 따로) · ` : '') + (base < want ? `오늘 놀이터 기본 코인은 다 받았어요` : `오늘 더 받을 수 있는 코인 ${leftNow} · 몽글 ${sim.mongleNow(p)}`) });
  } else if (d.t === 'close') closeMini();
});
// attendance stamp card (7 days)
const whenFree = async () => { while (!$('modal').hidden) await new Promise(r => setTimeout(r, 400)); }; // start popups one at a time
async function attendCard(nd) {
  await whenFree();
  coinFx(nd.gift); W.buzz([10, 30, 20]);
  const day = ((nd.streak - 1) % 7) + 1, wk = Math.floor((nd.streak - 1) / 7);
  const stamps = sim.ATTEND.map((v, i) => { const amt = v + Math.min(50, 10 * wk); return `<div class="st ${i + 1 < day ? 'got' : i + 1 === day ? 'got now' : ''} ${i === 6 ? 'big' : ''}"><small>${i + 1}일</small><b>${i + 1 <= day ? '🐾' : won(amt)}</b>${i + 1 === day ? `<em>+${won(amt)}</em>` : ''}</div>`; }).join('');
  const next = sim.attendGift(nd.streak + 1);
  await modal(`<h3>출석 도장 · ${nd.streak}일 연속</h3><div class="stamps">${stamps}</div><p class="label">오늘 ${won(nd.gift)}코인을 받았어요. 내일 또 오면 ${won(next)}코인${day === 6 ? ', 7일째 큰 선물이에요' : ''}</p>`, [['받기', 1]]);
}
function wxText() {
  const w = W.weatherNow();
  const n = { clear: '맑음', rain: '비', snow: '눈', cloudy: '흐림' }[w.weather] || '맑음';
  const t = { day: '낮', evening: '저녁', night: '밤' }[w.phase];
  $('wx-chip').textContent = `${wxPlace} ${n}${wxTemp != null ? ' ' + Math.round(wxTemp) + '°' : ''} · ${t}`;
}

// ---------- world hooks ----------
W.hooks.onSave = () => persist();
W.hooks.onSpend = n => coinFx(-n);
W.hooks.onCoin = n => { coinFx(n); W.buzz(12); persist(true); };
W.hooks.onMood = () => {};
W.hooks.onPet = () => hud();
W.hooks.onPlace = p => { hud(); yardBar(); if (p === 'yard') { missionDone('yard'); if (!G.yardTipSeen) { G.yardTipSeen = 1; persist(); setTimeout(() => showTip('🌳', '마당 놀이 4가지가 생겼어요! 아래 버튼을 눌러 귤 따기·물놀이·보물찾기·원반을 해 보세요. 방보다 보상이 커요', null, '', 9000), 1400); } } };
// ---------- 마당 놀이: bigger rewards than indoor play, full rewards 3 times a day for each game ----------
const YARD_FULL = 3;
const YARD_INFO = {
  orange: { name: '귤 따기', how: '나무를 톡톡 눌러 흔들고, 떨어지는 귤을 눌러 주워요. 공중에서 잡으면 2배, 황금귤은 5배!' },
  pool: { name: '물놀이', how: '물을 눌러 첨벙첨벙, 오리를 누르면 폴짝 도망가요. 우리 아이가 오리를 잡으면 점수!' },
  dig: { name: '보물찾기', how: '흙더미를 누르면 달려가요. 도착하면 여러 번 눌러서 파요. 코인·간식·샴푸·선물 상자가 나와요' },
  disc: { name: '원반 던지기', how: '잔디를 눌러 원반을 던져요. 빨간 고리가 작아질 때 맞춰 누르면 퍼펙트 캐치!' }
};
function yardCount() { const d = today(); if (!G.yardPlays || G.yardPlays.date !== d) G.yardPlays = { date: d, n: {} }; return G.yardPlays.n; }
function yardBar() {
  const bar = $('yardbar'); if (!bar) return;
  const show = W.getPlace() === 'yard' && !W.yardBusy() && G.pet && stageOf(G.pet.week).id !== 'newborn';
  bar.hidden = !show; if (!show) return;
  const n = yardCount();
  bar.querySelectorAll('[data-yp]').forEach(b => { const left = Math.max(0, YARD_FULL - (n[b.dataset.yp] || 0)); b.classList.toggle('spent', !left); b.dataset.left = left ? `${left}` : ''; });
}
$('yardbar').querySelectorAll('[data-yp]').forEach(b => b.onclick = () => {
  W.audio(); W.buzz(10);
  const k = b.dataset.yp;
  if (W.isBusy()) { toast('지금 하는 걸 먼저 마쳐요'); return; }
  if (!W.yardPlay(k)) return;
  closeSheet(); if (questOpen) toggleQuest(false);
  showTip(b.querySelector('i').textContent, YARD_INFO[k].how, null, '', 5500);
});
W.hooks.onYard = (ev, r) => {
  if (ev === 'start') { $('yardbar').hidden = true; return; }
  if (ev !== 'end') return;
  const n = yardCount(), full = (n[r.kind] || 0) < YARD_FULL, k = full ? 1 : 0.2;
  if (!r.quit || r.score) n[r.kind] = (n[r.kind] || 0) + 1;
  let coins = 0; const got = [], fx = {};
  if (r.kind === 'orange') { coins = Math.min(150, r.score * 4); Object.assign(fx, { bored: 30, agi: 2, str: 1, curious: 1, stress: -6 }); }
  if (r.kind === 'pool') { coins = Math.min(140, r.score * 14 + r.bonus * 2); Object.assign(fx, { bored: 30, clean: 35, str: 2, brave: 2, stress: -10 }); }
  if (r.kind === 'dig') { coins = 10; for (const f of r.finds) { if (f.kind === 'coin') coins += f.n; else if (full && f.kind === 'bag') { G.bag[f.id] = (G.bag[f.id] || 0) + f.n; got.push(`${GOODS.find(g => g.id === f.id).name} ${f.n}`); } else if (full && f.kind === 'store') { addGift('마당 보물', `땅속 보물 · ${CATALOG.find(c => c.id === f.id).name}`, [['store', f.id, 1]], true); got.push(`선물 상자(${CATALOG.find(c => c.id === f.id).name}) → 선물함`); } } Object.assign(fx, { bored: 25, curious: 3, smart: 1, stress: -6 }); }
  if (r.kind === 'disc') { coins = Math.min(140, r.score * 14 + r.perfect * 12); Object.assign(fx, { bored: 35, agi: 3, str: 2, stress: -8 }); }
  if (!r.score && r.quit) return yardBar();
  coins = Math.round(coins * k / 5) * 5;
  const gfx = {}; for (const [a, v] of Object.entries(fx)) gfx[a] = ['bored', 'clean', 'stress'].includes(a) ? v : Math.round(v * k * 10) / 10;
  sim.applyChoice(G, gfx); G.pet.hidden.bond = Math.min(100, (G.pet.hidden.bond || 0) + (full ? 2 : 0.5));
  if (coins) { G.coins += coins; coinFx(coins); }
  persist(true); hud();
  const statTxt = Object.entries(gfx).filter(([a, v]) => STATS.some(s => s[0] === a) && v > 0).map(([a, v]) => `${STATS.find(s => s[0] === a)[1]} +${v}`).join(' · ');
  const scoreTxt = r.kind === 'orange' ? `귤 ${r.score}개${r.gold ? ` (황금귤 ${r.gold})` : ''}` : r.kind === 'pool' ? `오리 ${r.score}번 잡기 · 첨벙 ${r.bonus}` : r.kind === 'dig' ? `보물 ${r.finds.length}개` : `원반 ${r.score}/5 잡기${r.perfect ? ` · 퍼펙트 ${r.perfect}` : ''}`;
  const left = Math.max(0, YARD_FULL - n[r.kind]);
  setTimeout(async () => {
    const v = await modal(`<div class="yres"><div class="yres-ic">${{ orange: '🍊', pool: '💦', dig: '🌼', disc: '🥏' }[r.kind]}</div><h3>${YARD_INFO[r.kind].name} 끝!</h3><p class="yres-sc">${esc(scoreTxt)}</p><p class="yres-coin"><i class="coin-i"></i>+${won(coins)}</p>${got.length ? `<p class="yres-got">${got.map(esc).join('<br>')}</p>` : ''}<p class="yres-fx">놀이 가득${r.kind === 'pool' ? ' · 청결 +35' : ''}${statTxt ? ` · ${esc(statTxt)}` : ''}</p><small>${full ? (left ? `오늘 큰 보상 ${left}번 더 받을 수 있어요` : '오늘 큰 보상은 다 받았어요. 내일 다시 커져요') : '오늘 큰 보상은 다 받아서 조금만 받았어요. 내일 다시 커져요'}</small></div>`, [['한 번 더', 'again'], ['닫기', '']]);
    if (v === 'again' && W.getPlace() === 'yard') { if (W.yardPlay(r.kind)) showTip('🌳', YARD_INFO[r.kind].how, null, '', 4000); return; }
    yardBar();
  }, r.kind === 'pool' ? 1200 : 700);
};
W.hooks.onSnap = url => openPhoto(url);
W.hooks.onAutoShot = url => { addAlbum(url, '오늘의 한 컷'); toast('오늘의 한 컷을 앨범에 남겼어요'); };
W.hooks.onCare = kind => {
  const p = G.pet;
  const map = { feed: 'feed', premium: 'feed', water: 'water', bath: 'bath', brush: 'brush', play: 'play', pet: 'pet', clean: 'clean', train: 'train', snack: null, tidy: null };
  sim.careFx(G, kind === 'tidy' || kind === 'clean' ? 'x' : kind);
  if (kind === 'clean' || kind === 'tidy') { G.marks.fur = 0; }
  if (kind === 'play') W.scatterToy && Math.random() < 0.3 && W.scatterToy();
  if (map[kind]) missionDone(map[kind]);
  if (kind === 'feed' || kind === 'premium') { p.prefs.snack[kind] = (p.prefs.snack[kind] || 0) + 1; }
  firstReward(kind);
  nudgeGuide();
  hud(); persist();
};
function missionDone(id) {
  const c = sim.mission(G, id);
  if (c) { coinFx(c); toast(`미션 완료: ${MISSIONS.find(m => m[0] === id)[1]} (+${c})`); }
  hud();
}
const FIRSTS = { feed: ['처음 밥 준 날', 30], bath: ['첫 목욕', 50], brush: ['첫 빗질', 30], play: ['첫 공놀이', 30], pet: ['처음 기분 가득', 50], train: ['첫 손동작 성공', 80], clean: ['첫 청소', 30], photo: ['첫 인증샷', 50], deco: ['첫 가구', 30] };
function firstReward(kind) {
  const f = FIRSTS[kind]; if (!f) return;
  const c = sim.firstTime(G, kind, f[1]);
  if (c) setTimeout(() => { coinFx(c); toast(`${f[0]}! +${c}`); }, 900);
}

// ---------- sheets ----------
let sheetName = null;
const TITLES = { care: '돌보기', day: '하루 일과', deco: '집 꾸미기', shop: '가게', more: '더보기' };
function openSheet(name) {
  if (name === 'shop') { openShop(); return; }
  if (sheetName === name) { closeSheet(); return; }
  if (questOpen) { questOpen = false; $('quest').hidden = true; }
  W.closeFm(); sheetName = name; W.setMode(name === 'deco' ? 'deco' : 'care');
  $('sheet').hidden = false; $('sheet-title').textContent = TITLES[name];
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.sheet === name));
  renderSheet();
  requestAnimationFrame(() => W.setInset($('sheet').offsetHeight));
  sheetTip(name);
}
function closeSheet() {
  sheetName = null; $('sheet').hidden = true; W.setMode('care'); W.setInset(0);
  $('sheet').style.transform = '';
  document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('on'));
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { W.audio(); openSheet(b.dataset.sheet); });
$('sheet-close').onclick = closeSheet;
// swipe the menu down to close it (from the grip or title, or from the list when it is scrolled to the top)
(() => {
  const sh = $('sheet'), body = $('sheet-body');
  let y0 = null, x0 = 0, dy = 0, t0 = 0, live = false, fromBody = false;
  const start = (x, y, target) => { fromBody = body.contains(target); if (fromBody && body.scrollTop > 2) { y0 = null; return; } y0 = y; x0 = x; dy = 0; t0 = performance.now(); live = false; };
  const move = (x, y, ev) => {
    if (y0 === null) return;
    const d = y - y0;
    if (!live) { if (Math.abs(x - x0) > 14 && Math.abs(x - x0) > Math.abs(d)) { y0 = null; return; } if (d > 10) { live = true; sh.classList.add('dragging'); sh.classList.remove('snap'); } else if (d < -6) { y0 = null; return; } else return; }
    dy = Math.max(0, d); sh.style.transform = `translateY(${dy}px)`;
    if (ev && ev.cancelable) ev.preventDefault();
  };
  const end = () => {
    if (y0 === null) return; y0 = null;
    if (!live) return;
    sh.classList.remove('dragging');
    const fast = dy / Math.max(1, performance.now() - t0) > 0.6;
    if (dy > sh.offsetHeight * 0.28 || (fast && dy > 30)) { W.buzz(8); closeSheet(); }
    else { sh.classList.add('snap'); sh.style.transform = ''; }
    live = false;
  };
  sh.addEventListener('touchstart', e => start(e.touches[0].clientX, e.touches[0].clientY, e.target), { passive: true });
  sh.addEventListener('touchmove', e => move(e.touches[0].clientX, e.touches[0].clientY, e), { passive: false });
  sh.addEventListener('touchend', end); sh.addEventListener('touchcancel', end);
  sh.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !body.contains(e.target)) start(e.clientX, e.clientY, e.target); });
  window.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') move(e.clientX, e.clientY); });
  window.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') end(); });
  // a tap that ended a swipe should not also press a button
  sh.addEventListener('click', e => { if (live) e.stopPropagation(); }, true);
})();
let shopTab = 'mart', moreTab = 'status', slotSel = 0;
function renderSheet() {
  const body = $('sheet-body');
  if (sheetName === 'care') body.innerHTML = careHtml();
  else if (sheetName === 'day') body.innerHTML = dayHtml();
  else if (sheetName === 'deco') body.innerHTML = decoHtml();
  else if (sheetName === 'shop') body.innerHTML = shopHtml();
  else if (sheetName === 'more') body.innerHTML = moreHtml();
  bindSheet(body);
}

// care
function careHtml() {
  const b = G.bag, nb = stageOf(G.pet.week).id === 'newborn';
  const t = (id, name, sub, off) => `<button class="tile ${off ? 'off' : ''}" data-care="${id}">${name}${sub ? `<small>${sub}</small>` : ''}</button>`;
  return `<div class="grid">
    ${t('feed', nb ? '젖병' : '밥', '기본 사료 무료')}
    ${t('premium', '좋은 사료', `${b.premium}끼 남음`, !b.premium || nb)}
    ${t('water', '물', '', nb)}
    ${t('snack', '간식', `${b.snack}개`, !b.snack || nb)}
    ${t('bath', '목욕', b.shampoo ? `샴푸 ${b.shampoo}` : '물로만')}
    ${t('brush', '빗질', '', nb)}
    ${t('ball', '공놀이', '', nb)}
    ${t('call', '이름 부르기', '')}
    ${t('train', '손동작 훈련', '', nb)}
    ${t('medicine', '감기약', `${b.medicine}개`, !b.medicine)}
    ${t('cuddle', '토닥토닥', '')}
    ${t('sleep', '재우기', `잠 ${Math.round(G.pet.needs.sleepy)}%`)}
    ${t('walkbtn', '마당 나가기', G.yardOwned ? '' : '마당이 필요해요')}
  </div>
  <p class="label">놀이터 · 한 판에 몽글 ${MINI_COST} · 오늘 받을 코인 ${Math.max(0, MINI_CAP - (G.day.minigame || 0))}/${MINI_CAP}</p>
  <div class="minis">${MINIS.map(m => `<button class="mg-g ${nb ? 'off' : ''} ${m.isNew ? 'feat' : ''}" data-mini="${m.id}" style="--c:${m.c}">${m.isNew ? '<em class="mg-new">NEW</em>' : ''}<i>${m.icon}</i><b>${m.name}</b><small>${m.sub}</small></button>`).join('')}</div>
  <p class="label">오늘 미션</p>
  <div class="chips">${G.day.missions.map(m => `<button data-mission="${m}" class="${G.day.done.includes(m) ? 'on' : ''}">${esc(MISSIONS.find(x => x[0] === m)[1])}<small>${G.day.done.includes(m) ? '완료' : '+20 · 누르면 시작'}</small></button>`).join('')}</div>
  <p class="label">방 바닥의 똥·발자국·장난감은 톡 누르면 치워져요.</p>`;
}
// tapping a mission starts it, or shows how to do it in the game
function startMission(m) {
  if (G.day.done.includes(m)) { showTip('✓', '이 미션은 오늘 이미 끝냈어요', null, '', 3500); return; }
  const tip = (i, t) => { closeSheet(); toggleQuest(false); showTip(i, t, null, '', 8000); };
  const go = {
    feed: () => doCare('feed'), water: () => doCare('water'), bath: () => doCare('bath'), brush: () => doCare('brush'),
    play: () => doCare('ball'), train: () => doCare('train'),
    pet: () => tip('☝', '아이 머리를 손가락으로 살살 왔다 갔다 문질러요. 하트가 계속 나오다 기분이 가득 차면 완료예요'),
    photo: () => { closeSheet(); toggleQuest(false); W.takePhoto(); },
    clean: () => { closeSheet(); toggleQuest(false); if (W.showMarks()) hint('반짝이는 똥을 톡 누르면 치워져요'); },
    yard: () => { if (!G.yardOwned) { tip('🌳', '마당은 가게 > 부동산에서 열 수 있어요'); return; } closeSheet(); toggleQuest(false); W.goPlace('yard'); }
  }[m];
  if (go) go();
}
function doCare(id, el) {
  const p = G.pet, b = G.bag;
  W.audio();
  if (stageOf(p.week).id === 'newborn' && ['premium', 'water', 'snack', 'brush', 'ball', 'train'].includes(id)) { showTip('💤', `갓난아기라 아직 못 해요. 일과를 ${toStage()}번 더 해서 아기가 되면 할 수 있어요`, () => openSheet('day'), '하루 일과'); return; }
  if (id === 'feed') { if (!W.feedPet('feed')) toast('지금은 바빠요'); else closeSheet(); }
  else if (id === 'premium') { if (!b.premium) { toast('가게 마트에서 좋은 사료를 살 수 있어요'); return; } if (W.feedPet('premium')) { b.premium--; closeSheet(); } }
  else if (id === 'water') { if (W.waterPet()) closeSheet(); }
  else if (id === 'snack') { if (!b.snack) { toast('가게에서 간식을 살 수 있어요'); return; } if (W.snackPet()) { b.snack--; closeSheet(); } }
  else if (id === 'bath') { if (W.startBath()) { if (b.shampoo) { b.shampoo--; p.hidden.stress = Math.max(0, p.hidden.stress - 4); } closeSheet(); } }
  else if (id === 'brush') { if (W.startBrush()) closeSheet(); }
  else if (id === 'ball') { W.throwBall(); closeSheet(); }
  else if (id === 'call') { W.callName(); closeSheet(); }
  else if (id === 'train') { startGestures(); closeSheet(); }
  else if (id === 'medicine') { if (!b.medicine) { toast('가게 마트에서 살 수 있어요'); return; } b.medicine--; sim.careFx(G, 'medicine'); W.say('약 먹고 힘이 나요'); hud(); closeSheet(); }
  else if (id === 'sleep') { if (p.needs.sleepy >= 92) { toast('아직 안 졸려요. 잠이 줄면 재워 주세요'); return; } if (!W.putToBed()) { toast('지금은 바빠요'); return; } sim.careFx(G, 'sleep'); hud(); closeSheet(); }
  else if (id === 'cuddle') { p.hidden.bond = Math.min(100, p.hidden.bond + 1); p.hidden.stress = Math.max(0, p.hidden.stress - 2); W.trick('belly', 3); closeSheet(); }
  else if (id === 'walkbtn') { if (!G.yardOwned) { toast('가게 > 부동산에서 마당을 열 수 있어요'); return; } W.goPlace(W.getPlace() === 'yard' ? 'room' : 'yard'); closeSheet(); }
  persist();
}

// day schedule: four slots that follow the real clock. The first activity of each slot is free;
// more activities in the same slot use 몽글, a cloud gauge that fills back up over time.
const hh = h => `${h}시`;
const CLOUD = 'M7 21a6 6 0 0 1-.6-12A8 8 0 0 1 21.6 6.5 6.5 6.5 0 1 1 25 21Z';
function mongleHtml(v, small) {
  const cells = Array.from({ length: 5 }, (_, i) => {
    const f = Math.max(0, Math.min(1, (v - i * 20) / 20));
    return `<svg viewBox="0 0 32 24" class="mgc"><defs><clipPath id="mgk${small ? 's' : ''}${i}"><path d="${CLOUD}"/></clipPath></defs><path d="${CLOUD}" class="mg-bg"/><rect x="0" y="${24 - 24 * f}" width="32" height="24" class="mg-fill" clip-path="url(#mgk${small ? 's' : ''}${i})"/><path d="${CLOUD}" class="mg-line"/></svg>`;
  }).join('');
  return `<div class="mongle ${small ? 'sm' : ''}"><b>몽글</b><span class="mgcells">${cells}</span><em>${v}/${sim.MONGLE.max}</em></div>`;
}
function dayHtml() {
  const p = G.pet, acts = sim.actsFor(G), sc = sim.schedToday(p), cur = sim.slotNow();
  const kinds = ['돌봄', '교실', '활동', '쉬기', '아르바이트'];
  const fx = a => Object.entries(a.fx).map(([k, v]) => `${STATS.find(s => s[0] === k)[1]} ${v > 0 ? '+' : ''}${v}`).join(' · ') + (a.stress ? ` · 스트레스 ${a.stress > 0 ? '+' : ''}${a.stress}` : '');
  const slotCard = (sl, i) => {
    const done = sc.done[i] && ACTS.find(x => x.id === sc.done[i]);
    const more = sc.extra[i].length ? ` +${sc.extra[i].length}` : '';
    const state = done ? esc(done.name) + more : i === cur ? '지금 할 수 있어요' : (i < cur && new Date().getHours() >= 6) ? '지나갔어요' : `${hh(sl.from)}부터`;
    return `<div class="slot ${i === cur ? 'sel' : ''} ${done ? 'done' : ''}"><b>${sl.name}</b><small>${hh(sl.from)}~${hh(sl.to)}</small>${state}</div>`;
  };
  const free = !sc.done[cur], night = cur === 3, mg = sim.mongleNow(p);
  const list = acts.filter(a => !night || ['쉬기', '돌봄'].includes(a.kind));
  const tag = a => {
    if (free) return `<em class="free">무료</em>`;
    const c = sim.mongleCost(a, G.pet);
    return c <= mg ? `<em class="mg">☁ ${c}</em>` : `<em class="mg short">☁ ${c} · ${sim.mongleWait(p, c)}분 뒤</em>`;
  };
  const earn = a => a.earn ? ` · 코인 +${a.earn[0]}~${a.earn[1]}` : '';
  return `<p class="label">${free ? `지금은 <b>${sim.SLOTS[cur].name}</b> 시간이에요. 첫 활동은 무료예요.` : `${sim.SLOTS[cur].name} 첫 활동을 했어요. 몽글이 있으면 더 할 수 있어요.`}</p>
  ${mongleHtml(mg)}
  ${sim.greatNow(p) ? '<p class="great">기분 최고! 지금 하는 활동 하나는 효과와 보상이 2배예요</p>' : ''}
  <div class="slots s4">${sim.SLOTS.map(slotCard).join('')}</div>
  <p class="label">스트레스 ${Math.round(p.hidden.stress)} · 몽글은 1시간에 ${sim.MONGLE.perHour}씩, 밤에는 더 빨리 차요 · 같은 활동을 또 하면 효과가 줄어요${night ? ' · 밤에는 쉬는 일만 할 수 있어요' : ''}</p>
  ${kinds.map(k => { const l = list.filter(a => a.kind === k); if (!l.length) return ''; return `<p class="label">${k}</p>` + l.map(a => `<button class="act ${!free && sim.mongleCost(a, G.pet) > mg ? 'off' : ''}" data-act="${a.id}"><b>${esc(a.name)}</b><span>${esc((fx(a) || '푹 쉬어요') + earn(a))}</span>${tag(a)}</button>`).join(''); }).join('')}`;
}
async function runSlotUI(actId, el) {
  const out = sim.runSlot(G, actId);
  if (!out) { showTip('🌙', '밤에는 쉬기와 돌봄만 할 수 있어요', null, '', 4000); renderSheet(); return; }
  if (out.short) { W.buzz([10, 30, 10]); el?.classList.add('shake'); setTimeout(() => el?.classList.remove('shake'), 400); showTip('☁', `몽글이 ${out.short} 모자라요. ${out.wait}분쯤 뒤면 차요`, null, '', 4000); return; }
  closeSheet();
  persist(true);
  const r = out.result;
  W.trick(r.act.scene === 'walk' ? 'sniff' : r.act.scene === 'sleep' ? 'yawn' : r.act.scene, 2.5);
  if (r.coins) coinFx(r.coins);
  const head = `${sim.SLOTS[out.slot].name} · ${esc(r.act.name)}${out.first ? ' <small class="free">무료</small>' : ''}${out.great ? ' <small class="x2">기분 최고 ×2</small>' : ''}`;
  const gainsHtml = `<div class="gains">${Object.entries(r.gains).map(([k, v], i) => `<span class="${v < 0 ? 'minus' : ''}" style="animation-delay:${i * 0.12}s">${STATS.find(s => s[0] === k)[1]} ${v > 0 ? '+' : ''}${v}</span>`).join('')}${r.coins ? `<span class="${r.coins < 0 ? 'minus' : 'coin'}">코인 ${r.coins > 0 ? '+' : '−'}${won(Math.abs(r.coins))}</span>` : ''}${out.cost ? `<span class="minus">몽글 −${out.cost}</span>` : ''}</div>`;
  const shown = modal(`<h3>${head}</h3><div class="actstage" id="act-st"></div><div id="act-res" class="actres wait"><p>${esc(r.line)}</p>${gainsHtml}${mongleHtml(out.mongle, true)}</div>`, [['좋아요', 1]]);
  $('modal-card').classList.add('actcard');
  const stEl = $('act-st'), resShow = () => { const res = $('act-res'); if (res) { res.classList.remove('wait'); res.classList.add('show'); } };
  let sc = null;
  try { sc = playAct3D(stEl, r.act, petDesc(), { great: out.great, fail: !r.ok, sound: G.settings?.sound !== false }); W.setPaused?.(true); } catch (e) { sc = null; }
  if (!sc) { // no 3D here: the simple picture version
    stEl.outerHTML = '<canvas class="actscene" id="act-cv"></canvas>';
    try { sc = playScene($('act-cv'), r.act, petSpritesNow(), { great: out.great, fail: !r.ok }); } catch (e) { sc = null; }
  }
  if (sc) sc.done.then(() => { resShow(); if (out.great) W.buzz([20, 40, 20, 40, 60]); else W.buzz(12); }); else resShow();
  await shown; sc?.skip(); sc?.stop?.(); $('modal-card').classList.remove('actcard'); W.setPaused?.(false);
  showCoins(); W.rebuildPet(); hud();
  if (out.stageUp) {
    W.say('쑥 자랐어요!');
    const si = STAGE_WEEKS.findIndex(x => x.id === out.stageUp.id), fresh = sim.actsFor(G).filter(x => x.min === si);
    await modal(`<h3>${esc(josa(G.pet.name, '이', '가'))} ${josa(out.stageUp.name, '이', '가')} 됐어요!</h3><p>몸이 자라고 할 수 있는 일이 늘었어요. 성장 축하 코인 +200</p>${fresh.length ? `<p class="label">새로 열린 활동</p><div class="gains">${fresh.map(x => `<span>${esc(x.name)}</span>`).join('')}</div>` : ''}`, [['좋아요', 1]]);
    G.pet.firstPhotos[out.stageUp.id] = Date.now();
    if (fresh.length) setTimeout(() => showTip('✨', `새 활동 ${fresh.length}개가 열렸어요: ${fresh.slice(0, 3).map(x => x.name).join(', ')}${fresh.length > 3 ? ' 외' : ''}`, () => openSheet('day'), '하루 일과', 8000), 1200);
  }
  if (out.event) await runEvent(out.event);
  if (out.contest) await runContest(out.contest);
  if (out.ending) await showEnding(out.ending);
  hud(); persist(true); nudgeGuide();
  const nx = sim.SLOTS[(out.slot + 1) % 4];
  const cheap = sim.actsFor(G).filter(a => out.slot !== 3 || ['쉬기', '돌봄'].includes(a.kind)).some(a => sim.mongleCost(a, G.pet) <= out.mongle);
  if (out.first && !G.firsts.mongle) { G.firsts.mongle = Date.now(); persist(); setTimeout(() => showTip('☁', `더 놀고 싶으면 몽글을 써서 더 할 수 있어요. 몽글은 시간이 지나면 다시 차요`, () => openSheet('day'), '하루 일과', 8000), 600); }
  else setTimeout(() => showTip('☁', cheap ? `몽글 ${out.mongle} 남았어요. 지금 더 할 수 있어요` : `몽글을 다 썼어요. 다음 일과는 ${nx.name}(${hh(nx.from)})`, cheap ? () => openSheet('day') : null, cheap ? '하루 일과' : '', 5000), 600);
}
async function runEvent(e) {
  const pick = await modal(`<h3>${SEASONS[seasonOf(G.pet.week)]}의 일</h3><p>${esc(e.text)}</p>`, e.choices.map((c, i) => [c[0], i]));
  const c = e.choices[pick];
  sim.applyChoice(G, c[1]);
  if (c[1].coins) coinFx(c[1].coins);
  if (e.id === 'tissue') W.scatterToy();
  await modal(`<p>${esc(c[2])}</p>`, [['확인', 1]]);
}
async function runContest(c) {
  await modal(`<h3>${esc(c.name)} (${TIERS[G.contest.tier]})</h3><p>대회 날이에요! 막대가 초록 칸에 왔을 때 눌러 주세요. 세 번 해요.</p>`, [['시작', 1]]);
  let hits = 0;
  for (let i = 0; i < 3; i++) hits += await timingGame(i);
  const res = sim.contestScore(G, c, hits / 3);
  const rw = sim.contestReward(G, res.place);
  if (rw.coins) coinFx(rw.coins);
  if (res.place === 1) { W.trick('bow', 2); W.zoomies(3); }
  await modal(`<h3>${res.place <= 3 ? res.place + '등!' : res.place + '등'}</h3><p>${res.place <= 3 ? `상금 ${won(rw.coins)}코인${rw.up ? `, 다음엔 ${rw.tier}에 나가요.` : ''}` : '아쉽지만 다음 계절에 또 나가요.'}${res.place === 1 ? ' 트로피를 받았어요!' : ''}</p>`, [['좋아요', 1]]);
}
function timingGame(round) {
  return new Promise(res => {
    const card = $('modal-card');
    card.innerHTML = `<h3>${round + 1}번째</h3><div class="meter"><i id="tg-zone"></i><b id="tg-bar"></b></div><button class="pill" id="tg-go" style="width:100%">지금!</button>`;
    $('modal').hidden = false;
    const zone = $('tg-zone'), bar = $('tg-bar');
    const z0 = 20 + Math.random() * 55, zw = 18 - round * 3; zone.style.left = z0 + '%'; zone.style.width = zw + '%';
    let x = 0, dir = 1, raf = 0, last = performance.now();
    const spd = 70 + round * 25;
    const step = now => { const dt = (now - last) / 1000; last = now; x += dir * spd * dt; if (x > 100) { x = 100; dir = -1; } if (x < 0) { x = 0; dir = 1; } bar.style.left = x + '%'; raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    $('tg-go').onclick = () => {
      cancelAnimationFrame(raf);
      const hit = x >= z0 && x <= z0 + zw ? 1 : Math.abs(x - (z0 + zw / 2)) < zw ? 0.5 : 0;
      W.buzz(hit ? 25 : [10, 30, 10]); W.say(hit === 1 ? '완벽해!' : hit ? '좋아!' : '앗!');
      setTimeout(() => { $('modal').hidden = true; res(hit); }, 500);
    };
  });
}
async function showEnding(e) {
  const p = G.pet;
  W.trick('bow', 3); W.zoomies(3);
  const pics = G.album.slice(-6).map(a => `<img src="${a.url}" alt="">`).join('');
  await modal(`<h3>1살 생일, ${esc(p.name)}의 진로</h3><p><b>${esc(e.name)}</b></p><p>${esc(e.text)}</p>${pics ? `<div class="album">${pics}</div>` : ''}<p class="label">엔딩 뒤에도 계속 함께 살아요. 도감에 엔딩이 기록됐어요.</p>`, [['계속 함께하기', 1]]);
}

// decorate
function decoHtml() {
  const R = G.room, place = W.getPlace();
  const price = n => n ? `<small>${won(n)}</small>` : '<small>무료</small>';
  return `<p class="label">${place === 'yard' ? '마당' : '방'}을 꾸며요. 가구를 누르면 위에 메뉴가 떠요. 끌어서 옮겨요.</p>
  <button class="pill inv-open" data-inv>📦 창고 열기${R.store.length ? ` · ${R.store.length}개` : ''}${G.gifts.length ? ` · 🎁 ${G.gifts.length}` : ''}</button>
  <p class="label">가구 사서 놓기</p>
  <div class="chips">${CATALOG.filter(c => !c.custom && !c.gear).map(c => { const st = R.store.filter(t => t === c.id).length; return `<button data-add="${c.id}" class="${st ? 'stock' : G.coins < c.price ? 'poor' : ''}">${c.name}${st ? `<small>창고 ${st}</small>` : price(c.price)}</button>`; }).join('')}</div>
  ${designsHtml()}
  ${place === 'room' ? `<p class="label">벽지</p><div class="chips">${WALLS.map(w => `<button data-wall="${w.id}" class="${w.id === R.wall ? 'on' : ''}">${w.name}${R.owned.wall.includes(w.id) ? '<small>보유</small>' : price(w.price)}</button>`).join('')}</div>
  <p class="label">바닥</p><div class="chips">${FLOORS.map(f => `<button data-floor="${f.id}" class="${f.id === R.floor ? 'on' : ''}">${f.name}${R.owned.floor.includes(f.id) ? '<small>보유</small>' : price(f.price)}</button>`).join('')}</div>` : ''}`;
}
let selDef = null;
W.hooks.onSelect = def => { selDef = def; if (sheetName === 'deco') renderSheet(); };

// shop
function shopHtml() {
  const tabs = [['mart', '마트'], ['gear', '펫용품'], ['wear', '옷·액세서리'], ['furn', '가구'], ['salon', '미용실'], ['estate', '부동산'], ['adopt', '입양센터']];
  let inner = '';
  if (shopTab === 'mart') inner = `<div class="grid3">${GOODS.map(g => `<button class="tile ${G.coins < g.price ? 'off' : ''}" data-buy="${g.id}">${g.name}<small>${esc(g.note)}</small><small>${won(g.price)}코인 · 보유 ${G.bag[g.id] || 0}</small></button>`).join('')}</div>`;
  if (shopTab === 'wear') {
    const w = G.wardrobe;
    inner = `<p class="label">산 옷은 다시 누르면 입히고 벗겨요.</p><div class="grid3">${WEAR.filter(x => !x.custom).map(x => { const own = w.owned.includes(x.id), on = w.wearing[x.slot] === x.id; return `<button class="tile ${on ? 'on' : ''} ${!own && G.coins < wearPrice(x) ? 'off' : ''}" data-wear="${x.id}">${x.name}<small>${own ? (on ? '입는 중' : '보유') : wearPrice(x) ? won(wearPrice(x)) + '코인' : '무료'}</small></button>`; }).join('')}</div>`;
  }
  if (shopTab === 'gear') {
    const cat = G.pet.sp === 'cat', placed = t => G.room.items.filter(i => i.type === t).length + G.room.store.filter(x => x === t).length;
    inner = `<p class="label">사서 방에 놓으면 바로 효과가 있어요. 꾸미기에서 옮길 수 있어요.</p><div class="gear">${CATALOG.filter(c => c.gear && !(c.cat && !cat)).map(c => { const n = placed(c.id); return `<button class="gi ${n ? 'own' : G.coins < c.price ? 'off' : ''}" data-gear="${c.id}"><b>${c.name}</b><span>${esc(c.note)}</span><em>${n ? '방에 있어요' : won(c.price) + '코인'}</em></button>`; }).join('')}</div>`;
  }
  if (shopTab === 'furn') inner = `<p class="label">가구는 꾸미기에서 사서 바로 놓아요.</p><button class="pill" data-go="deco">꾸미기 열기</button>`;
  if (shopTab === 'salon') inner = `<p class="label">털이 자라면 덥수룩해져요. 지금 털 길이 ${Math.round(G.pet.hidden.fur * 100)}%</p><button class="pill" data-salon="1">털 다듬기 (200코인)</button>`;
  if (shopTab === 'estate') inner = `<div class="grid3"><button class="tile ${G.yardOwned ? 'on' : ''}" data-estate="yard">마당<small>${G.yardOwned ? '열림' : '2,000코인'}</small><small>귤나무·풀장·꽃밭</small></button><button class="tile off" disabled>다락방<small>곧 열려요</small></button></div>`;
  if (shopTab === 'adopt') { const n = 1 + G.others.length, price = ADOPT_PRICE[n]; inner = `<p class="label">코인을 모으면 새 가족을 데려올 수 있어요. 지금 ${n}마리, 최대 ${MAX_PETS}마리. 아이마다 따로 자라고, 이름표를 눌러 바꿔 가며 돌봐요.</p>${n < MAX_PETS ? `<button class="tile ${G.coins < price ? 'off' : ''}" data-adopt="1" style="width:100%">새 가족 입양<small>${won(price)}코인</small></button>` : '<p class="label">이미 세 아이와 함께 살고 있어요.</p>'}`; }
  return `<div class="chips" style="margin-bottom:8px">${tabs.map(([id, n]) => `<button data-shoptab="${id}" class="${shopTab === id ? 'on' : ''}">${n}</button>`).join('')}</div>${inner}`;
}

// more
function moreHtml() {
  if (moreTab === 'sns' && G.sns?.on) moreTab = 'status'; // once open, 펫스타그램 lives behind the button at the top right
  const tabs = [['status', '상태'], ...(G.sns?.on ? [] : [['sns', '펫스타그램 열기']]), ['album', '앨범'], ['dex', '도감'], ['settings', '설정']];
  const p = G.pet; let inner = '';
  if (moreTab === 'status') {
    const T = sim.totalTurns(p), done = sim.turnsOf(p), pct = Math.min(100, Math.round(done / T * 100));
    const stg = [['아기', 2], ['어린이', 9], ['청소년', 27], ['어른', 52]];
    const nxt = stg.find(x => p.week < x[1]);
    const cal = `<p class="label">성장 달력 · ${(p.modeDays || 26) / 7}주 모드</p><div class="growbar"><i style="width:${pct}%"></i>${stg.map(([n, w]) => `<b style="left:${Math.round(w / 52 * 100)}%" class="${p.week >= w ? 'on' : ''}"><span>${n}</span></b>`).join('')}</div>
      <p class="label">${done >= T ? '1살이 됐어요!' : `1살까지 일과 ${T - done}번 (하루 4번이면 약 ${Math.ceil((T - done) / 4)}일)`}${nxt ? ` · ${nxt[0]}까지 ${sim.turnsToWeek(p, nxt[1])}번` : ''}</p>`;
    const bars = STATS.map(([k, n]) => `<div class="bar"><span>${n}</span><i><em style="width:${Math.round(p.stats[k])}%"></em></i><b>${Math.round(p.stats[k])}</b></div>`).join('');
    const tr = TRAITS.map(([k, n]) => [n, p.traits[k]]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]).join(', ');
    const hearts = '♥'.repeat(Math.max(1, Math.round(p.hidden.bond / 20)));
    const fav = Object.entries(p.prefs.play).filter(([k]) => !k.startsWith('g_')).sort((a, b) => b[1] - a[1])[0];
    inner = cal + `<div class="bars">${bars}</div><p class="label">성격: ${esc(tr)} · 유대감 ${hearts} · 체형 ${p.hidden.weight > 0.65 ? '통통' : p.hidden.weight < 0.35 ? '날씬' : '보통'}${fav ? ` · 좋아하는 일: ${esc(ACTS.find(a => a.id === fav[0])?.name || '')}` : ''}</p>
      <p class="label">지금 가까운 진로: ${esc(sim.endingLeads(G).join(' · '))} (어떤 일과를 하느냐에 따라 바뀌어요)</p>
      <p class="label">대회 ${TIERS[G.contest.tier]} · 우승 ${G.contest.wins}번 · 연속 접속 ${G.day.streak}일</p>`;
  }
  if (moreTab === 'sns') inner = snsHtml();
  if (moreTab === 'album') inner = G.album.length ? `<div class="album">${G.album.slice().reverse().map(a => `<img src="${a.url}" alt="${esc(a.cap || '')}">`).join('')}</div>` : '<p class="label">인증샷과 오늘의 한 컷이 여기에 모여요.</p>';
  if (moreTab === 'dex') {
    const all = ENDINGS.filter(e => !e.sp || e.sp === p.sp);
    inner = `<p class="label">엔딩 ${G.dex.endings.length}/${all.length}</p><div class="chips" style="flex-wrap:wrap">${all.map(e => `<button class="${G.dex.endings.includes(e.id) ? 'on' : ''}">${G.dex.endings.includes(e.id) || !e.hidden ? esc(e.name) : '???'}</button>`).join('')}</div>`;
  }
  if (moreTab === 'settings') {
    const s = G.settings, t = (k, n) => `<button data-set="${k}" class="${s[k] ? 'on' : ''}">${n} ${s[k] ? '켬' : '끔'}</button>`;
    inner = `<div class="chips" style="flex-wrap:wrap">${t('sound', '소리')}${t('vibe', '진동')}${t('weather', '실제 날씨')}${native ? t('notify', '알림') : ''}</div>
      ${native ? (() => { const walkOn = native.hasWalkWidget?.(); return `<p class="label">밖에서 펫 보기 (배경화면은 그대로예요)</p><div class="chips" style="flex-wrap:wrap">
        <button data-petout="widget" class="${walkOn ? 'on' : ''}">바탕화면에서만<small>${walkOn ? '위젯 있음' : '산책 위젯'}</small></button>
        <button data-petout="all" class="${s.overlay ? 'on' : ''}">모든 화면 위</button>
        <button data-petout="off">화면 위 펫 끄기</button></div>`; })() : ''}
      <p class="label">키우기 모드 (1살까지 진짜 시간)</p><div class="chips">${sim.MODES.map(m => `<button data-gmode="${m.days}" class="${(G.pet.modeDays || 26) === m.days ? 'on' : ''}">${m.name}<small>${m.sub}</small></button>`).join('')}</div>
      <p class="label">날씨 미리보기</p><div class="chips">${[['auto', '실제'], ['clear', '맑음'], ['rain', '비'], ['snow', '눈'], ['night', '밤']].map(([m, n]) => `<button data-wxm="${m}">${n}</button>`).join('')}</div>
      <p class="label">다른 폰으로 옮기기</p><div class="row"><button class="pill ghost" id="bk-out">백업 코드 복사</button><button class="pill ghost" id="bk-in">백업 코드 붙여넣기</button></div>
      <p class="label">도움말</p><button class="pill ghost" id="howto2">하는 법 다시 보기</button>
      <p class="label">처음부터</p><button class="pill ghost" id="reset-all">처음부터 다시 키우기</button>`;
  }
  return `<div class="chips" style="margin-bottom:8px">${tabs.map(([id, n]) => `<button data-moretab="${id}" class="${moreTab === id ? 'on' : ''}">${n}</button>`).join('')}</div>${inner}`;
}

// ---------- 펫스타그램 (optional) ----------
function snsHtml() {
  const sn = SNS.open(G);
  if (!sn.on) return `<p class="label">하고 싶을 때만 하는 선택 놀이예요. ${esc(G.pet.name)}의 계정을 만들어 인증샷을 올리면 팔로워가 늘고, 인기가 많아지면 협찬이 들어와 코인을 벌 수 있어요.</p>
    <button class="pill" id="sns-make" style="width:100%">계정 만들기</button>`;
  const t = SNS.tierOf(sn.followers), nx = SNS.TIERS[t + 1];
  const offers = sn.offers.filter(o => !o.done && o.until > Date.now());
  return `<div class="row"><b>@${esc(sn.handle)}</b><span class="label" style="margin:0">${SNS.TIERS[t].name} · 팔로워 ${won(sn.followers)}${nx ? ` (다음 ${nx.name}: ${won(nx.at)})` : ''}</span></div>
    <p class="label">오늘의 유행 태그 #${SNS.trendToday()} · 오늘 올릴 수 있는 글 ${SNS.postsLeft(G)}개 · 지금까지 번 코인 ${won(sn.earned)}</p>
    ${SNS.postsLeft(G) > 0 ? `<button class="pill mint" id="sns-post" style="width:100%">새 게시물 올리기 <small>(오늘 ${SNS.postsLeft(G)}개 남음)</small></button>` : `<button class="pill done-today" id="sns-post" style="width:100%">오늘은 다 올렸어요 · 내일 다시 올려요</button>`}
    ${offers.length ? `<p class="label">협찬 제안</p>${offers.map(o => `<button class="act" data-offer="${o.id}"><b>${esc(o.brand)}</b><span>#${o.tag} 사진을 올리면 ${esc(o.item)}${/[0-9]개$|끼$/.test(o.item) ? '를' : josa(o.item, '을', '를').slice(-1)} 보내 줘요</span><em>+${won(o.reward)}</em></button>`).join('')}` : (t < 1 ? '<p class="label">팔로워 100명이 넘으면 협찬 제안이 들어와요.</p>' : '')}
    ${sn.posts.length ? `<p class="label">내 게시물</p><div class="album">${sn.posts.map(p => `<figure class="snsp"><img src="${p.url}" alt=""><figcaption>♥ ${won(p.likes)} · #${esc(p.tag)}${p.sponsor ? ' · 협찬' : ''}<br><small>${esc(p.comments[0] || '')}</small></figcaption></figure>`).join('')}</div>` : '<p class="label">아직 올린 글이 없어요.</p>'}`;
}
async function snsPostFlow(offerId, url) {
  const sn = SNS.open(G);
  if (SNS.postsLeft(G) <= 0) { showTip('📱', `오늘은 ${SNS.POSTS_PER_DAY}개를 다 올렸어요. 내일 또 올려요`, null, '', 5000); return; }
  if (!url) {
    if (!G.album.length) { showTip('📷', '먼저 오른쪽 아래 카메라로 사진을 찍어요', () => { closeSheet(); W.takePhoto(); }, '찍기', 6000); return; }
    const pics = G.album.slice(-12).reverse();
    const wait = modal(`<h3>올릴 사진 고르기</h3><div class="album">${pics.map((a, i) => `<img src="${a.url}" data-pic="${i}" alt="">`).join('')}</div>`, [['그만두기', -1]]);
    let chosen = -1;
    $('modal-card').querySelectorAll('[data-pic]').forEach(im => im.onclick = () => { chosen = +im.dataset.pic; $('modal-card').querySelector('[data-v="0"]').click(); });
    await wait;
    if (chosen < 0) return;
    url = pics[chosen].url;
  }
  const offer = offerId ? sn.offers.find(o => o.id === offerId) : null;
  const tr = SNS.trendToday();
  const tags = offer ? [offer.tag] : SNS.TAGS;
  const tag = await modal(`<h3>태그 고르기</h3><p>${offer ? `${esc(offer.brand)} 협찬 글이에요.` : `오늘의 유행은 #${tr}. 옷을 입히면 #패션, 방을 꾸미면 #집꾸미기가 잘 돼요.`}</p>`, tags.map(t => [`#${t}${t === tr ? ' (유행)' : ''}`, t]).concat([['그만두기', '']]));
  if (!tag) return;
  const r = SNS.post(G, url.length > 60000 ? await thumb(url) : url, tag, offer?.id);
  if (!r) return;
  if (r.reward) { G.coins += r.reward; coinFx(r.reward); }
  const gift = r.offer ? sponsorGift(r.pst) : false;
  persist(true); giftChip();
  showTip(gift ? '🎁' : '📱', r.reward ? `협찬 글을 올렸어요! +${won(r.reward)}코인${gift ? `. ${r.offer.brand}에서 보낸 선물이 선물함에 왔어요` : ''}` : '올렸어요! 좋아요와 팔로워는 몇 시간 동안 천천히 늘어나요', gift ? () => openInv('gifts') : null, gift ? '열어 보기' : '', 8000);
  refreshSns();
}
// ---------- 선물함: sponsor presents and special event items wait here until you open them ----------
// a gift: { id, from, title, goods: [[kind, id, n]] }  kind = bag (mart goods), store (furniture to 창고), wear (clothes to the closet)
function addGift(from, title, goods, quiet) {
  G.gifts.push({ id: Date.now() + Math.random(), from, title, goods, t: Date.now() });
  giftChip();
  if (!quiet) { W.buzz([10, 40, 10]); showTip('🎁', `${from}에서 선물이 왔어요! 창고 > 선물함에서 열어 보세요`, () => openInv('gifts'), '열어 보기', 8000); }
}
// what a sponsor sends
function sponsorGift(pst) {
  if (!pst || !pst.sponsor || pst.gift) return false;
  const w = G.wardrobe, b = pst.sponsor;
  const g = {
    '귤밭사료': ['좋은 사료 14끼', [['bag', 'premium', 14]]],
    '몽글간식': ['수제 간식 6개', [['bag', 'snack', 6]]],
    '한라산 캠핑': ['새 공과 샴푸', [['bag', 'toyball', 1], ['bag', 'shampoo', 5]]],
    '포근침구': ['폭신 방석', [['store', 'bed', 1]]],
    '돌하르방 가구': (() => { const f = ['table', 'shelf', 'plant'][Math.floor(Math.random() * 3)]; return [CATALOG.find(x => x.id === f).name, [['store', f, 1]]]; })(),
    '협재펫웨어': (() => { const pick = WEAR.filter(x => !x.custom && !x.freeUntil && !w.owned.includes(x.id)); if (!pick.length) return ['간식 6개', [['bag', 'snack', 6]]]; const x = pick[Math.floor(Math.random() * pick.length)]; return [x.name, [['wear', x.id, 1]]]; })()
  }[b];
  if (!g) return false;
  addGift(b, `협찬 선물 · ${g[0]}`, g[1], true); pst.gift = true; return true;
}
function goodsName([kind, id, n]) {
  if (kind === 'bag') { const g = GOODS.find(x => x.id === id); return `${g.name} ${n}${id === 'premium' ? '끼' : id === 'shampoo' ? '번' : '개'}`; }
  if (kind === 'store') return CATALOG.find(x => x.id === id).name;
  if (kind === 'wear') return WEAR.find(x => x.id === id).name;
  return '';
}
function openGift(gid) {
  const i = G.gifts.findIndex(x => x.id === gid); if (i < 0) return;
  const g = G.gifts[i], w = G.wardrobe, where = new Set();
  for (const [kind, id, n] of g.goods) {
    if (kind === 'bag') { G.bag[id] = (G.bag[id] || 0) + n; where.add('가방'); }
    if (kind === 'store') { for (let k = 0; k < n; k++) G.room.store.push(id); where.add('창고'); }
    if (kind === 'wear') { if (!w.owned.includes(id)) w.owned.push(id); where.add('옷장'); }
  }
  G.gifts.splice(i, 1); persist(true); giftChip();
  W.buzz([12, 40, 12, 40, 20]); W.say('선물이다!');
  const names = g.goods.map(goodsName).join(', ');
  const wear = g.goods.find(x => x[0] === 'wear');
  renderInv();
  showTip('🎁', `${names}${josa(names, '을', '를').slice(-1)} 받았어요. ${[...where].join('·')}에 넣었어요`, wear ? () => { closeInv(); openShop('wear'); } : null, wear ? '입혀 보기' : '', 6000);
}
function renderGifts() {
  const b = $('inv-body'), list = G.gifts;
  if (!list.length) { b.innerHTML = `<div class="inv-empty"><div class="inv-box">🎁</div><p>선물함이 비어 있어요</p><small>펫스타그램 협찬품과 새해 선물 같은 특별한 선물이 여기로 와요</small></div>`; return; }
  const props = {}, items = [], wears = [];
  for (const g of list) for (const [k, id] of g.goods) { if (k === 'bag') props[id] = 1; if (k === 'store') items.push(id); if (k === 'wear') wears.push(id); }
  const pp = W.propThumbs(Object.keys(props)), ip = W.itemThumbs(items), p = G.pet;
  const pic = g => { const [k, id] = g.goods[0]; if (k === 'bag') return pp[id]; if (k === 'store') return ip[id]; return wearThumb(p.sp, p.breed, { coat: p.coat, eye: p.eye, g: Math.max(0.3, Math.min(1, 0.3 + p.week / 74)), weight: p.hidden.weight }, 'body', id); };
  b.innerHTML = `<p class="inv-note">눌러서 열면 가방·창고·옷장으로 들어가요</p><div class="gift-list">${list.map(g => { const u = pic(g); return `<button class="gift-it" data-gift="${g.id}"><div class="gift-pic">${u ? `<img src="${u}" alt="">` : '🎁'}</div><div class="gift-tx"><small>${esc(g.from)}</small><b>${esc(g.title)}</b><span>${esc(g.goods.map(goodsName).join(', '))}</span></div><span class="pill">열기</span></button>`; }).join('')}</div>`;
  b.querySelectorAll('[data-gift]').forEach(x => x.onclick = () => { x.classList.add('opening'); setTimeout(() => openGift(+x.dataset.gift), 260); });
}
function giftChip() {
  const c = $('gift-chip'), n = G.gifts.length;
  c.hidden = !n; if (!n) return;
  c.textContent = `🎁 선물 ${n}`;
  const mc = $('mission-chip'), m = mc.getBoundingClientRect(), st = (c.offsetParent || mc.offsetParent || document.body).getBoundingClientRect();
  c.style.top = (m.bottom - st.top + 8) + 'px';
}
$('gift-chip').onclick = () => { W.audio(); W.buzz(8); openInv('gifts'); };
// gifts that arrive by themselves: sponsor posts from before the 선물함, and event presents (each sent once)
const EVENT_GIFTS = [{ id: 'ny2027-sheep', until: Date.parse('2027-02-01T00:00:00+09:00'), from: '몽글펫', title: '새해 선물 · 아기 양 옷', goods: [['wear', 'sheep', 1]] }];
function catchUpGifts() {
  const posts = (G.sns?.posts || []).filter(p => p.sponsor && !p.gift);
  let n = posts.reverse().filter(sponsorGift).length;
  for (const e of EVENT_GIFTS) if (!G.giftsSent.includes(e.id) && Date.now() < e.until) { G.giftsSent.push(e.id); if (!G.wardrobe.owned.includes('sheep')) { addGift(e.from, e.title, e.goods, true); n++; } }
  persist(true); giftChip();
  if (n) setTimeout(() => showTip('🎁', `선물함에 선물 ${n}개가 와 있어요`, () => openInv('gifts'), '열어 보기', 9000), 4000);
}
function snsTick() {
  if (!G.sns?.on) return;
  const r = SNS.update(G);
  if (r.coins) { G.coins += r.coins; coinFx(r.coins); }
  if (r.offer) setTimeout(() => showTip('📦', `${r.offer.brand}에서 협찬 제안이 왔어요! (+${won(r.offer.reward)})`, () => openStar(), '보기', 8000), 1500);
  if (r.coins || r.newFollowers || r.offer) { persist(); refreshSns(); hud(); }
}
// ---------- 마이 디자인 ----------
function designsHtml() {
  const list = G.designs || [];
  return `<p class="label">마이 디자인: 도안에 픽셀로 그려서 벽지·바닥·러그·티셔츠로 써요 (${list.length}/${D.MAX_DESIGNS})</p>
    <div class="dz-list">${list.map(d => `<button class="dz-item" data-dz="${d.id}"><img src="${D.dataUrl(d, 2)}" alt=""><small>${esc(d.name)}</small></button>`).join('')}
    ${list.length < D.MAX_DESIGNS ? '<button class="dz-item dz-new" data-dz-new="1"><b>+</b><small>새 도안</small></button>' : ''}</div>`;
}
async function newDesign() {
  const kind = await modal('<h3>어떤 도안에 그릴까요?</h3><p>무늬는 벽지·바닥·러그에, 티셔츠는 아이 옷에 잘 어울려요. 둘 다 어디든 쓸 수 있어요.</p>', [['무늬', 'pattern'], ['티셔츠', 'shirt'], ['그만두기', '']]);
  if (!kind) return;
  editDesign(D.blank(kind), true);
}
function editDesign(d, isNew) {
  closeSheet();
  D.openEditor(d, saved => {
    G.designs = G.designs || [];
    const i = G.designs.findIndex(x => x.id === saved.id);
    if (i >= 0) G.designs[i] = saved; else G.designs.push(saved);
    D.setDesigns(G.designs); persist(true);
    W.refreshRoom(); W.rebuildPet();
    showTip('🎨', isNew ? '저장했어요! 꾸미기 > 마이 디자인에서 눌러 벽지·바닥·러그·옷으로 써 보세요' : '고친 그림이 바로 적용됐어요', () => openSheet('deco'), '쓰러 가기', 7000);
    if (!G.firsts.design) { const c = sim.firstTime(G, 'design', 50); coinFx(c); }
  }, () => openSheet('deco'), W.buzz);
}
async function designActions(id) {
  const d = (G.designs || []).find(x => x.id === id); if (!d) return;
  const inRoom = W.getPlace() === 'room';
  const opts = [['그림 고치기', 'edit']];
  if (inRoom) opts.push(['벽지로 쓰기', 'wall'], ['바닥으로 쓰기', 'floor']);
  opts.push(['러그로 놓기 (100코인)', 'rug'], ['티셔츠로 입히기', 'tee'], ['지우기', 'del'], ['닫기', '']);
  const a = await modal(`<h3>${esc(d.name)}</h3><img class="dz-big" src="${D.dataUrl(d, 6)}" alt="">`, opts);
  if (a === 'edit') return editDesign(d, false);
  if (a === 'wall' || a === 'floor') { G.room[a] = 'd:' + id; W.refreshRoom(); persist(true); W.say('새 무늬 좋아!'); }
  if (a === 'rug') { const r = W.addItem('drug', { design: id }); if (r.need) return noMoney(r.need); persist(true); }
  if (a === 'tee') { G.wardrobe.wearing.body = 'mytee'; G.wardrobe.wearing.design = id; W.rebuildPet(); refreshSprites(); persist(true); W.say('내가 그린 옷이다!'); }
  if (a === 'del') {
    const ok = await modal(`<p>${esc(d.name)} 도안을 지울까요? 이 무늬를 쓰던 벽지·바닥·러그·옷은 기본으로 돌아가요.</p>`, [['지우기', 1], ['그만두기', 0]]);
    if (!ok) return;
    G.designs = G.designs.filter(x => x.id !== id); D.setDesigns(G.designs);
    if (G.room.wall === 'd:' + id) G.room.wall = 'plain';
    if (G.room.floor === 'd:' + id) G.room.floor = 'plain';
    G.room.items = G.room.items.filter(it => it.design !== id); G.room.yardItems = G.room.yardItems.filter(it => it.design !== id);
    if (G.wardrobe.wearing.design === id) { delete G.wardrobe.wearing.body; delete G.wardrobe.wearing.design; }
    W.refreshRoom(); W.rebuildPet(); persist(true);
  }
  if (a && a !== 'del' && sheetName) renderSheet();
}
function bindSheet(body) {
  body.querySelectorAll('[data-care]').forEach(b => b.onclick = () => doCare(b.dataset.care, b));
  body.querySelectorAll('[data-mini]').forEach(b => b.onclick = () => { W.buzz(10); openMini(b.dataset.mini); });
  body.querySelectorAll('[data-mission]').forEach(b => b.onclick = () => { W.buzz(6); startMission(b.dataset.mission); });
  body.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { W.buzz(8); runSlotUI(b.dataset.act, b); });
  body.querySelectorAll('[data-gear]').forEach(b => b.onclick = () => {
    const id = b.dataset.gear, c = CATALOG.find(x => x.id === id);
    if (G.room.items.some(i => i.type === id)) { showTip('🐾', `${c.name}${josa(c.name, '은', '는').slice(-1)} 이미 방에 있어요. ${c.note}`, null, '', 4500); return; }
    if (W.getPlace() !== 'room') { showTip('🏠', '방에 있을 때 놓을 수 있어요', null, '', 3500); return; }
    const r = W.addItem(id); if (r.need) { noMoney(r.need, b); return; }
    W.buzz(15); closeSheet(); hud(); persist(true);
    showTip('🐾', `${c.name}${josa(c.name, '을', '를').slice(-1)} 방에 놓았어요. ${c.note}`, null, '', 6000);
  });
  body.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { const r = W.addItem(b.dataset.add); if (r.need) noMoney(r.need, b); else { firstReward('deco'); persist(); renderSheet(); hud(); } });
  body.querySelectorAll('[data-wall]').forEach(b => b.onclick = () => { const r = W.buyTheme('wall', b.dataset.wall, WALLS.find(w => w.id === b.dataset.wall).price); if (r.need) noMoney(r.need, b); else { persist(); renderSheet(); } });
  body.querySelectorAll('[data-floor]').forEach(b => b.onclick = () => { const r = W.buyTheme('floor', b.dataset.floor, FLOORS.find(f => f.id === b.dataset.floor).price); if (r.need) noMoney(r.need, b); else { persist(); renderSheet(); } });
  body.querySelectorAll('[data-dz]').forEach(b => b.onclick = () => designActions(b.dataset.dz));
  body.querySelectorAll('[data-dz-new]').forEach(b => b.onclick = () => newDesign());
  body.querySelectorAll('[data-rot]').forEach(b => b.onclick = () => W.rotateSel(+b.dataset.rot));
  const sd = body.querySelector('#sel-del'); if (sd) sd.onclick = () => { W.delSel(); renderSheet(); };
  body.querySelectorAll('[data-inv]').forEach(b => b.onclick = () => { W.buzz(8); openInv(); });
  body.querySelectorAll('[data-shoptab]').forEach(b => b.onclick = () => { shopTab = b.dataset.shoptab; renderSheet(); });
  const sm = body.querySelector('#sns-make'); if (sm) sm.onclick = async () => {
    const handle = (G.pet.name + '_jeju').replace(/\s/g, '');
    const r = await modal(`<h3>펫스타그램 계정 만들기</h3><p>@${esc(handle)} 이름으로 만들어요. 게임 안에서만 있는 SNS라 진짜 인터넷에는 올라가지 않아요.</p>`, [['만들기', 1], ['그만두기', 0]]);
    if (!r) return; SNS.create(G, handle); persist(true); moreTab = 'status'; closeSheet(); hudStar();
    const sb = $('star-btn'); sb.classList.remove('pop'); void sb.offsetWidth; sb.classList.add('pop'); W.buzz([10, 40, 10]);
    showTip('📱', '계정이 생겼어요! 이제 오른쪽 위 펫스타 버튼으로 들어가요', () => openStar(), '열기', 7000);
  };
  const sp = body.querySelector('#sns-post'); if (sp) sp.onclick = () => snsPostFlow();
  body.querySelectorAll('[data-offer]').forEach(b => b.onclick = () => snsPostFlow(+b.dataset.offer));
  body.querySelectorAll('[data-moretab]').forEach(b => b.onclick = () => { moreTab = b.dataset.moretab; renderSheet(); });
  body.querySelectorAll('[data-go]').forEach(b => b.onclick = () => openSheet(b.dataset.go));
  body.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
    const g = GOODS.find(x => x.id === b.dataset.buy);
    if (G.coins < g.price) return noMoney(g.price - G.coins, b);
    G.coins -= g.price; G.bag[g.id] = (G.bag[g.id] || 0) + g.qty; coinFx(-g.price); W.buzz(10); persist(); renderSheet();
  });
  body.querySelectorAll('[data-wear]').forEach(b => b.onclick = () => {
    const x = WEAR.find(w => w.id === b.dataset.wear), w = G.wardrobe;
    if (!w.owned.includes(x.id)) { const c = wearPrice(x); if (G.coins < c) return noMoney(c - G.coins, b); if (c) { G.coins -= c; coinFx(-c); } w.owned.push(x.id); }
    if (w.wearing[x.slot] === x.id) delete w.wearing[x.slot]; else w.wearing[x.slot] = x.id;
    W.rebuildPet(); W.say(w.wearing[x.slot] ? '어때, 잘 어울려?' : '시원하다!'); persist(); renderSheet(); refreshSprites();
  });
  body.querySelectorAll('[data-salon]').forEach(b => b.onclick = () => { if (G.coins < 200) return noMoney(200 - G.coins, b); G.coins -= 200; coinFx(-200); sim.careFx(G, 'groom'); W.rebuildPet(); W.say('머리 했어!'); persist(); renderSheet(); });
  body.querySelectorAll('[data-adopt]').forEach(b => b.onclick = () => { const price = ADOPT_PRICE[1 + G.others.length]; if (G.coins < price) return noMoney(price - G.coins, b); closeSheet(); AD.extra = price; AD.modeDays = 56; adoptStep(1); });
  body.querySelectorAll('[data-estate]').forEach(b => b.onclick = () => {
    if (G.yardOwned) { W.goPlace('yard'); closeSheet(); return; }
    if (G.coins < 2000) return noMoney(2000 - G.coins, b);
    G.coins -= 2000; G.yardOwned = true; coinFx(-2000); persist(true); toast('마당이 열렸어요!'); W.goPlace('yard'); closeSheet();
  });
  body.querySelectorAll('[data-set]').forEach(b => b.onclick = () => {
    const k = b.dataset.set; G.settings[k] = !G.settings[k]; persist(); renderSheet();
    if (k === 'weather') fetchWeather();
    if (k === 'overlay') native?.setOverlay?.(G.settings.overlay);
    if (k === 'notify') native?.setNotify?.(G.settings.notify);
  });
  body.querySelectorAll('[data-petout]').forEach(b => b.onclick = () => {
    const k = b.dataset.petout;
    if (k === 'widget') {
      if (G.settings.overlay) { G.settings.overlay = false; native?.setOverlay?.(false); }
      refreshSprites();
      const asked = native?.pinWalkWidget?.();
      showTip('🏠', asked ? '뜨는 창에서 [추가]를 누르면 바탕화면에 산책 위젯이 놓여요. 다른 앱 위에는 안 떠요' : '바탕화면 빈 곳을 길게 누르고 [위젯] > 몽글펫 산책을 놓아 주세요. 다른 앱 위에는 안 떠요', null, '', 9000);
    }
    if (k === 'all') { native?.setOverlayMode?.('all'); G.settings.overlay = true; native?.setOverlay?.(true); }
    if (k === 'off') { G.settings.overlay = false; native?.setOverlay?.(false); }
    persist(); renderSheet();
  });
  body.querySelectorAll('[data-gmode]').forEach(b => b.onclick = () => { sim.setGrowthMode(G.pet, +b.dataset.gmode); persist(true); hud(); renderSheet(); showTip('🌱', `이제 ${b.textContent.slice(0, 3).trim()} 동안 천천히 자라서 1살이 돼요. 지금까지 자란 만큼은 그대로예요`, null, '', 6000); });
  body.querySelectorAll('[data-wxm]').forEach(b => b.onclick = () => { W.setWeatherMode(b.dataset.wxm); wxText(); });
  const bo = body.querySelector('#bk-out'); if (bo) bo.onclick = async () => { const code = exportBackup(G); try { await navigator.clipboard.writeText(code); toast('백업 코드를 복사했어요. 새 폰에서 붙여넣기 하세요.'); } catch (e) { modal(`<p>아래 코드를 길게 눌러 복사하세요.</p><textarea style="width:100%;height:120px;user-select:text">${esc(code)}</textarea>`, [['닫기', 1]]); } };
  const bi = body.querySelector('#bk-in'); if (bi) bi.onclick = async () => {
    const r = await modal('<p>백업 코드를 붙여넣어 주세요. 지금 키우는 아이는 덮어써져요.</p><textarea id="bk-txt" style="width:100%;height:120px;user-select:text"></textarea>', [['불러오기', 1], ['취소', 0]]);
    if (!r) return;
    try { G = importBackup(lastModalText || ''); persist(true); location.reload(); } catch (e) { toast('코드가 올바르지 않아요'); }
  };
  const h2 = body.querySelector('#howto2'); if (h2) h2.onclick = () => howTo();
  const ra = body.querySelector('#reset-all'); if (ra) ra.onclick = async () => {
    const r = await modal('<h3>처음부터 다시 키울까요?</h3><p>지금 아이와 집, 코인이 모두 지워지고 되돌릴 수 없어요.</p>', [['지우고 다시 시작', 1], ['취소', 0]]);
    if (r) { wipe(); location.reload(); }
  };
}

// ---------- modal ----------
let lastModalText = '';
function modal(html, buttons) {
  return new Promise(res => {
    const card = $('modal-card');
    card.innerHTML = html + `<div class="choices">${buttons.map(([t, v], i) => `<button class="pill ${i ? 'ghost' : ''}" data-v="${i}">${esc(t)}</button>`).join('')}</div>`;
    $('modal').hidden = false;
    card.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
      const ta = card.querySelector('textarea'); lastModalText = ta ? ta.value : '';
      $('modal').hidden = true; W.buzz(6); res(buttons[+b.dataset.v][1]);
    });
  });
}

// ---------- photo ----------
$('btn-photo').onclick = () => { W.audio(); closeSheet(); W.takePhoto(); };
function polaroidCanvas(url, frame) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => {
      const w = 1080, pad = 54, ih = Math.round((w - pad * 2) * img.height / img.width);
      const c = document.createElement('canvas'); c.width = w; c.height = ih + pad + 190;
      const x = c.getContext('2d');
      x.fillStyle = frame === 'pink' ? '#ffe3ea' : frame === 'film' ? '#1d1a1c' : '#ffffff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, pad, pad, w - pad * 2, ih);
      x.fillStyle = frame === 'film' ? '#f6efe6' : '#3a2a24'; x.font = '64px Jua, sans-serif'; x.textAlign = 'center';
      const d = new Date();
      x.fillText(`${G.pet.name} · ${stageOf(G.pet.week).name}`, w / 2, ih + pad + 92);
      x.font = '40px Jua, sans-serif'; x.fillStyle = frame === 'film' ? '#c9b8a8' : '#9a8178';
      x.fillText(`${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} · 몽글펫`, w / 2, ih + pad + 150);
      if (frame === 'pink') { x.fillStyle = '#ff6f8a'; for (const [hx, hy, s] of [[90, 90, 30], [w - 110, 120, 22], [140, ih + 40, 18]]) { x.beginPath(); x.moveTo(hx, hy + s * 0.9); x.bezierCurveTo(hx - s * 1.4, hy, hx - s * 0.6, hy - s, hx, hy - s * 0.3); x.bezierCurveTo(hx + s * 0.6, hy - s, hx + s * 1.4, hy, hx, hy + s * 0.9); x.fill(); } }
      if (frame === 'film') { x.fillStyle = '#f6efe6'; for (let i = 0; i < 12; i++) { x.fillRect(20, 30 + i * (c.height / 12), 16, 24); x.fillRect(w - 36, 30 + i * (c.height / 12), 16, 24); } }
      res(c);
    };
    img.src = url;
  });
}
async function openPhoto(url) {
  if (!url) { toast('사진을 찍지 못했어요'); return; }
  let frame = 'white';
  const draw = async () => (await polaroidCanvas(url, frame)).toDataURL('image/jpeg', 0.92);
  let out = await draw();
  const render = () => {
    $('modal-card').innerHTML = `<figure class="polaroid"><img src="${out}" alt="인증샷"></figure>
      <div class="chips" style="justify-content:center;margin-bottom:10px">${[['white', '폴라로이드'], ['pink', '하트'], ['film', '필름']].map(([f, n]) => `<button data-frame="${f}" class="${frame === f ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="choices"><button class="pill" id="ph-save">${native ? '갤러리에 저장' : '사진 저장'}</button><button class="pill mint" id="ph-share">공유하기</button>${G.sns?.on ? '<button class="pill" id="ph-sns">펫스타그램에 올리기</button>' : ''}<button class="pill ghost" id="ph-close">닫기</button></div>`;
    $('modal').hidden = false;
    $('modal-card').querySelectorAll('[data-frame]').forEach(b => b.onclick = async () => { frame = b.dataset.frame; out = await draw(); render(); });
    $('ph-save').onclick = e => savePhoto(out, e.currentTarget || $('ph-save'));
    $('ph-share').onclick = () => sharePhoto(out);
    const ps = $('ph-sns'); if (ps) ps.onclick = async () => { $('modal').hidden = true; await snsPostFlow(null, await thumb(out)); };
    $('ph-close').onclick = () => { $('modal').hidden = true; };
  };
  render();
  addAlbum(await thumb(url), stageOf(G.pet.week).name);
  missionDone('photo'); firstReward('photo');
}
function thumb(url) {
  return new Promise(res => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); const s = 240; c.width = c.height = s; const x = c.getContext('2d'); const k = Math.max(s / img.width, s / img.height); x.drawImage(img, (s - img.width * k) / 2, (s - img.height * k) / 2, img.width * k, img.height * k); res(c.toDataURL('image/jpeg', 0.7)); }; img.onerror = () => res(''); img.src = url; });
}
async function addAlbum(url, cap) {
  if (!url) return;
  if (url.length > 60000) url = await thumb(url);
  G.album.push({ url, cap, t: Date.now() }); if (G.album.length > 40) G.album.shift(); persist();
}
// save with a visible 'saving…' then 'saved' state on the button and a check badge over the photo
function savePhoto(dataUrl, btn) {
  const name = `monglepet_${Date.now()}.jpg`;
  if (btn) { if (btn.classList.contains('busy')) return; btn.classList.remove('ok', 'fail'); btn.classList.add('busy'); btn.disabled = true; btn.innerHTML = '<i class="spin"></i>저장중'; }
  const finish = ok => {
    W.buzz(ok ? [12, 40, 20] : [30, 40, 30]);
    if (btn) { btn.classList.remove('busy'); btn.classList.add(ok ? 'ok' : 'fail'); btn.innerHTML = ok ? '✓ 완료' : '다시 저장하기'; btn.disabled = !!ok; }
    const fig = document.querySelector('.polaroid');
    if (fig && ok) { const b = document.createElement('div'); b.className = 'savedbadge'; b.innerHTML = '<b>✓</b><span>완료</span>'; fig.appendChild(b); setTimeout(() => b.remove(), 1800); }
    if (!ok) toast('저장하지 못했어요. 다시 눌러 주세요');
  };
  // let the 'saving' state paint before the (blocking) native call
  setTimeout(() => {
    let ok = false;
    try {
      if (native?.saveImage) ok = !!native.saveImage(dataUrl.split(',')[1], name);
      else { const a = document.createElement('a'); a.href = dataUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove(); ok = true; }
    } catch (e) { ok = false; }
    setTimeout(() => finish(ok), 350);
  }, 60);
}
async function sharePhoto(dataUrl) {
  if (native?.shareImage) { native.shareImage(dataUrl.split(',')[1]); return; }
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], 'monglepet.jpg', { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: '몽글펫 인증샷' });
    else savePhoto(dataUrl);
  } catch (e) { /* cancelled */ }
}

// ---------- place, mission chip, status ----------
$('btn-place').onclick = () => { W.audio(); if (!G.yardOwned) { toast('가게 > 부동산에서 2,000코인에 마당을 열 수 있어요'); return; } W.goPlace(W.getPlace() === 'yard' ? 'room' : 'yard'); };
$('mission-chip').onclick = () => { W.audio(); toggleQuest(); };

// ---------- quest panel: what to do now, what you can do ----------
let questOpen = false, questSeen = '';
swipeAway($('quest'), ['up', 'left', 'right'], () => toggleQuest(false), () => $('quest').scrollTop < 2);
swipeAway($('sp-card'), ['down'], () => closeStar(), () => $('sp-body').scrollTop < 2);
swipeAway($('inv-card'), ['down'], () => closeInv(), () => $('inv-body').scrollTop < 2);
swipeAway($('shop-card'), ['down'], () => closeShop(), () => $('shop-board').scrollTop < 2 && $('shop-detail').hidden);
function toggleQuest(force) {
  questOpen = force ?? !questOpen;
  $('quest').hidden = !questOpen; $('mission-chip').setAttribute('aria-expanded', questOpen);
  if (questOpen) { closeSheet(); questSeen = questKey(); $('mission-chip').classList.remove('new'); }
  renderQuest();
}
const toStage = () => { const p = G.pet, si = sim.stageIndex(p.week); const nx = [2, 9, 27, 52][si]; return nx ? sim.turnsToWeek(p, nx) : 0; };
function questList() {
  const p = G.pet, n = p.needs, f = G.firsts, nb = stageOf(p.week).id === 'newborn';
  const tut = [
    { id: 'feed', t: nb ? '젖병 주기' : '밥 주기', h: '아래 돌보기 → ' + (nb ? '젖병' : '밥'), done: f.feed, go: () => openSheet('care') },
    { id: 'rub', t: '머리 쓰다듬기', h: '아이 머리를 손가락으로 살살 문질러요', done: f.rub, go: () => hint('머리를 손가락으로 왔다 갔다 문질러 보세요. 하트가 나와요') },
    { id: 'day', t: '하루 일과 하기', h: '아래 하루 일과 → 지금 시간대 할 일 하나 고르기', done: sim.turnsOf(p) >= 1, go: () => openSheet('day') },
    { id: 'photo', t: '인증샷 찍기', h: '오른쪽 아래 카메라 버튼', done: f.photo, go: () => hint('오른쪽 아래 카메라 버튼을 누르면 찍혀요') },
    { id: 'deco', t: '가구 하나 사서 놓기', h: '아래 꾸미기 → 가구 고르기', done: f.deco || G.room.items.length > 1, go: () => openSheet('deco') },
    ...(nb ? [] : [{ id: 'belly', t: '배 보여 주기', h: '아이 몸을 톡톡톡 세 번 빠르게 눌러요', done: f.belly, go: () => hint('몸(머리 말고)을 톡톡톡 빠르게 세 번 눌러 보세요') }])
  ];
  const now = [];
  if (W.poopCount()) now.push({ t: `똥 치우기 (${W.poopCount()}개)`, h: '눌러서 어디 있는지 보기', go: () => { toggleQuest(false); W.showMarks(); hint('반짝이는 똥을 톡 누르면 치워져요'); } });
  if (n.hunger < 40) now.push({ t: '배고파해요', h: '돌보기 → ' + (nb ? '젖병' : '밥'), go: () => openSheet('care') });
  if (!nb && n.thirst < 40) now.push({ t: '목말라해요', h: '돌보기 → 물', go: () => openSheet('care') });
  if (n.clean < 40) now.push({ t: '꼬질꼬질해요', h: '돌보기 → 목욕', go: () => openSheet('care') });
  if (!nb && n.bored < 40) now.push({ t: '심심해해요', h: '돌보기 → 공놀이', go: () => openSheet('care') });
  if (p.hidden.stress > 60) now.push({ t: '스트레스가 많아요', h: '하루 일과에 낮잠·마사지 넣기', go: () => openSheet('day') });
  const cs = sim.slotNow();
  if (!sim.schedToday(p).done[cs]) now.push({ t: `${sim.SLOTS[cs].name} 일과 하기`, h: `지금(${sim.SLOTS[cs].from}~${sim.SLOTS[cs].to}시)만 할 수 있어요`, go: () => openSheet('day') });
  const miss = G.day.missions.map(id => ({ id, name: MISSIONS.find(m => m[0] === id)[1], done: G.day.done.includes(id) }));
  return { tut: tut.filter(x => !x.done).slice(0, 2), tutLeft: tut.filter(x => !x.done).length, tutTotal: tut.length, now, miss, nb };
}
function questKey() { const q = questList(); return [q.tut.map(x => x.id), q.now.map(x => x.t), q.miss.filter(m => !m.done).length].join('|'); }
function renderQuest() {
  if (!G.pet) return;
  const q = questList();
  const todo = q.tut.length + q.now.length + q.miss.filter(m => !m.done).length;
  const chip = $('mission-chip');
  chip.textContent = todo ? `할 일 ${todo}` : '할 일 ✓';
  if (!questOpen && questKey() !== questSeen && todo) chip.classList.add('new');
  if (!questOpen) return;
  const p = G.pet;
  const row = (i, t, h, extra, cls, k) => `<button class="qi ${cls || ''}" data-q="${k}"><i>${i}</i><span>${esc(t)}<small>${esc(h)}</small></span>${extra ? `<em>${extra}</em>` : ''}</button>`;
  const acts = [];
  let html = `<div class="qhead"><h4>할 일</h4><button class="tx" id="q-x" aria-label="할 일 닫기">✕</button></div>`;
  if (q.nb) html += `<p class="qn">${esc(josa(p.name, '은', '는'))} 갓난아기라 하루 대부분 자요. 젖병을 주고 시간대마다 일과를 하면 ${toStage()}번 뒤 아기가 돼서 같이 놀 수 있어요.</p>`;
  if (q.tut.length) { html += `<h4>처음 해 보기 (${q.tutTotal - q.tutLeft}/${q.tutTotal})</h4>`; q.tut.forEach(x => { acts.push(x.go); html += row('★', x.t, x.h, '', '', acts.length - 1); }); }
  if (q.now.length) { html += '<h4>지금 하면 좋아요</h4>'; q.now.forEach(x => { acts.push(x.go); html += row('!', x.t, x.h, '', '', acts.length - 1); }); }
  html += '<h4>오늘 미션 (하나에 +20)</h4>';
  q.miss.forEach(m => { acts.push(() => startMission(m.id)); html += row(m.done ? '✓' : '·', m.name, m.done ? '완료' : '', m.done ? '' : '+20', m.done ? 'done' : '', acts.length - 1); });
  html += `<button class="pill ghost" id="q-help" style="width:100%;margin-top:4px">어떻게 하는지 보기</button>`;
  const el = $('quest'); el.innerHTML = html;
  el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { W.buzz(6); acts[+b.dataset.q](); });
  el.querySelector('#q-help').onclick = () => { toggleQuest(false); howTo(); };
  el.querySelector('#q-x').onclick = () => toggleQuest(false);
}
// ---------- the pet asks for what it needs ("밥 주세요") ----------
let askNow = null, askT = 0;
function pickAsk() {
  const p = G.pet, n = p.needs, nb = stageOf(p.week).id === 'newborn', sleeping = W.weatherNow().phase === 'night';
  const care = () => openSheet('care');
  const list = [];
  if (n.hunger < 55) list.push([n.hunger, nb ? '응애… 젖병 주세요' : '배고파요, 밥 주세요', () => doCare('feed')]);
  if (!nb && n.thirst < 55) list.push([n.thirst, '목말라요, 물 주세요', () => doCare('water')]);
  if (W.poopCount()) list.push([45, '똥 치워 주세요…', () => { W.showMarks(); hint('반짝이는 똥을 톡 누르면 치워져요'); }]);
  if (n.clean < 50) list.push([n.clean, '꼬질꼬질해요, 씻겨 주세요', () => doCare('bath')]);
  if (!nb && n.bored < 55) list.push([n.bored, '심심해요, 놀아 주세요', () => doCare('ball')]);
  if (p.hidden.stress > 60) list.push([100 - p.hidden.stress, '쓰다듬어 주세요', () => hint('머리를 살살 문질러 주세요')]);
  if (!nb && n.sleepy < 30) list.push([n.sleepy, '졸려요, 재워 주세요', () => doCare('sleep')]);
  if (p.needs.health < 60) list.push([p.needs.health, '몸이 안 좋아요…', () => { if (G.bag.medicine) doCare('medicine'); else { shopTab = 'mart'; openSheet('shop'); } }]);
  if (list.length) { list.sort((a, b) => a[0] - b[0]); return { t: list[0][1], go: list[0][2], urgent: list[0][0] < 30 }; }
  if (sleeping) return null;
  const extra = [];
  if (!sim.schedToday(p).done[sim.slotNow()]) extra.push([`${sim.SLOTS[sim.slotNow()].name}엔 뭐 하고 놀아요?`, () => openSheet('day')]);
  else if (sim.slotNow() !== 3 && sim.mongleNow(p) >= 60) extra.push(['몽글이 가득해요! 더 놀아요', () => openSheet('day')]);
  if (G.day.missions.includes('photo') && !G.day.done.includes('photo')) extra.push(['사진 찍어 주세요!', () => W.takePhoto()]);
  if (!nb && G.day.missions.includes('train') && !G.day.done.includes('train')) extra.push(['새 재주 배우고 싶어요', () => doCare('train')]);
  if (!nb && G.day.missions.includes('brush') && !G.day.done.includes('brush')) extra.push(['빗질해 주세요', () => doCare('brush')]);
  if (!extra.length) return null;
  const e = extra[Math.floor(Math.random() * extra.length)];
  return { t: e[0], go: e[1], urgent: false };
}
function askTick() {
  if (!G.pet || !started) return;
  if (sheetName || questOpen || !$('modal').hidden || gestureOn || W.isBusy() || document.hidden) return;
  const a = pickAsk(); if (!a) return;
  const now = Date.now();
  if (now - askT < (a.urgent ? 14000 : 40000)) return;
  askT = now; askNow = { ...a, until: now + 6000 };
  W.ask(a.t);
}
$('bubble').addEventListener('click', () => {
  if (!askNow || Date.now() > askNow.until) return;
  const go = askNow.go; askNow = null; $('bubble').hidden = true; W.buzz(8); go();
});
setInterval(askTick, 4000);
// ---------- top banner tips: step-by-step guidance inside the game ----------
let tipNow = null, tipTimer = 0, tipLast = 0;
function showTip(icon, text, go, btn = '해 보기', ms = 7000) {
  const el = $('tip');
  $('tip-i').textContent = icon; $('tip-t').textContent = text; $('tip-go').textContent = go ? btn : '';
  el.classList.remove('out'); el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  tipNow = go || null; tipLast = Date.now(); W.buzz(6);
  clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, ms);
}
function hideTip() { const el = $('tip'); if (el.hidden) return; el.classList.add('out'); setTimeout(() => { el.hidden = true; el.classList.remove('out'); }, 300); }
$('tip').onclick = e => { if (e.target.id === 'tip-x') { tipNow = null; hideTip(); return; } const go = tipNow; tipNow = null; hideTip(); if (go) go(); };
swipeAway($('tip'), ['up', 'left', 'right'], () => { tipNow = null; clearTimeout(tipTimer); $('tip').hidden = true; });
const seenTip = id => (G.firsts['tip_' + id] ? true : (G.firsts['tip_' + id] = Date.now(), false));
// the next thing to learn, in order; null when the basics are done
function nextGuide() {
  const p = G.pet, f = G.firsts, nb = stageOf(p.week).id === 'newborn';
  if (!f.feed) return ['🍼', nb ? '아래 [돌보기]를 눌러 젖병을 줘 보세요' : '아래 [돌보기]를 눌러 밥을 줘 보세요', () => openSheet('care')];
  if (sim.turnsOf(p) < 1) return ['☀', `지금은 ${sim.SLOTS[sim.slotNow()].name} 시간이에요. [하루 일과]에서 할 일을 하나 골라요. 일과를 할수록 자라요`, () => openSheet('day')];
  if (nb && !sim.schedToday(p).done[sim.slotNow()]) return ['☀', `${sim.SLOTS[sim.slotNow()].name} 일과를 할 수 있어요. 일과를 ${toStage()}번 더 하면 깨어 노는 아기가 돼요`, () => openSheet('day')];
  if (nb) return ['💤', `갓난아기라 대부분 자요. 일과를 ${toStage()}번 더 하면 아기가 돼요. 다음 일과는 ${sim.SLOTS[(sim.slotNow() + 1) % 4].name}에 열려요`, null];
  if (!f.rub) return ['☝', '아이 머리를 손가락으로 살살 문질러 쓰다듬어 보세요', null];
  if (!f.belly) return ['✦', '아이 몸을 톡톡톡 빠르게 세 번 누르면 배를 보여 줘요', null];
  if (!f.photo) return ['📷', '오른쪽 아래 카메라로 인증샷을 찍어 앨범에 남겨요', () => W.takePhoto()];
  if (!(f.deco || G.room.items.length > 1)) return ['🪑', `코인 ${won(G.coins)}개가 있어요. [꾸미기]에서 가구를 사서 방을 채워요`, () => openSheet('deco')];
  if (!f.play) return ['⚽', '[돌보기] > 공놀이로 같이 놀아 줘요', () => doCare('ball')];
  if (!f.bath) return ['🫧', '[돌보기] > 목욕: 아이를 문질러 거품을 내 줘요', () => doCare('bath')];
  return null;
}
const TIPS = [
  ['?', '오른쪽 위 [할 일]에 지금 할 수 있는 일이 모여 있어요', () => toggleQuest(true)],
  ['↔', '빈 곳을 끌면 방이 돌아가고, 두 손가락으로 확대·축소해요', null],
  ['●', '코인은 오늘 미션, 아르바이트, 계절 대회로 모아요', () => toggleQuest(true)],
  ['🏆', '계절 마지막 주마다 대회가 열려요. 능력치를 키워 두세요', () => { moreTab = 'status'; openSheet('more'); }],
  ['👕', '[가게]에서 옷과 액세서리를 사서 입혀 줄 수 있어요', () => { shopTab = 'wear'; openSheet('shop'); }],
  ['🌳', '[가게] > 부동산에서 마당을 열면 밖에서도 놀아요', () => { shopTab = 'estate'; openSheet('shop'); }],
  ['📱', '홈 화면에 몽글펫 위젯을 놓으면 밖에서도 밥을 줄 수 있어요', null],
  ...(native ? [['🏠', '더보기 > 설정 > 바탕화면에서만: 산책 위젯을 놓으면 바탕화면에서 걸어 다녀요', () => { moreTab = 'settings'; openSheet('more'); }]] : []),
  ['🌧', '게임 날씨와 시간은 지금 내 동네 날씨·시간을 따라가요', null]
];
let tipIx = 0;
const nudgeGuide = () => { tipLast = Math.min(tipLast, Date.now() - 33000); };
function tipTick() {
  if (!G.pet || !started || !$('modal').hidden || gestureOn || document.hidden) return;
  const now = Date.now();
  const g = nextGuide();
  const gap = g ? 35000 : 180000;
  if (now - tipLast < gap) return;
  if (g) showTip(...g);
  else { const t = TIPS[tipIx++ % TIPS.length]; showTip(t[0], t[1], t[2]); }
}
setInterval(tipTick, 5000);
// tips that explain a screen the first time it opens
function sheetTip(name) {
  const t = {
    care: ['🍼', '누르면 바로 해 줘요. 회색 버튼은 눌러 보면 언제부터 되는지 알려 줘요'],
    day: ['☀', '아침·점심·저녁·밤마다 첫 활동은 무료예요. 더 하고 싶으면 몽글을 써요'],
    deco: ['🪑', '가구를 사면 방에 놓여요. 방에서 가구를 꾹 누르면 옮기기·돌리기·색깔·창고 메뉴가 떠요'],
    shop: ['🛒', '마트 물건은 가방에 들어가고, 돌보기에서 써요'],
    more: ['📖', '상태에서 능력치와 성격을, 도감에서 모은 엔딩을 볼 수 있어요']
  }[name];
  if (t && !seenTip('sheet_' + name)) setTimeout(() => showTip(t[0], t[1], null, '', 8000), 350);
}
let hintT = 0;
function hint(t) { showTip('☝', t, null, '', 6000); }
W.hooks.onHint = kind => {
  const now = Date.now(); if (now - hintT < 4000) return; hintT = now;
  if (kind === 'newborn') showTip('💤', `갓난아기라 자는 중이에요. 일과를 ${toStage()}번 더 하면 깨어 노는 아기가 돼요`, () => openSheet('day'), '하루 일과');
  else showTip('💤', W.weatherNow().phase === 'night' ? '밤이라 자고 있어요. 아침 7시쯤 일어나요' : '낮잠 자는 중이에요. 조금 있으면 일어나요', null, '', 5000);
};
W.hooks.onRub = () => { if (!G.firsts.rub) { const c = sim.firstTime(G, 'rub', 30); coinFx(c); toast(`처음 쓰다듬기! +${c}`); hud(); persist(); } };
W.hooks.onBelly = () => { if (!G.firsts.belly) { const c = sim.firstTime(G, 'belly', 30); coinFx(c); toast(`배를 보여 줬어요! +${c}`); hud(); persist(); } };
function howTo() {
  return modal(`<h3>몽글펫 하는 법</h3><div class="howto">
    <div><b>☝</b><span>머리를 살살 문지르면 쓰다듬기, 하트가 나와요</span></div>
    <div><b>✦</b><span>몸을 톡톡톡 세 번 누르면 배를 보여 줘요 (아기부터)</span></div>
    <div><b>↔</b><span>빈 곳을 끌면 방을 돌려 보고, 두 손가락으로 확대·축소해요</span></div>
    <div><b>🍼</b><span>돌보기: 밥·물·목욕·빗질·공놀이. 목욕과 빗질은 아이를 문질러요</span></div>
    <div><b>☀</b><span>하루 일과: 아침·점심·저녁·밤, 진짜 그 시간에 해요. 시간대마다 첫 활동은 무료이고 이때 조금씩 자라요. 더 하고 싶으면 몽글(구름 게이지)을 쓰고, 몽글은 시간이 지나면 다시 차요. 같은 활동을 또 하면 효과가 줄어요 (키우기 모드에 따라 4·8·12주 뒤 1살)</span></div>
    <div><b>●</b><span>코인: 미션·아르바이트·대회로 모아서 가구·옷을 사요</span></div>
    <div><b>?</b><span>오른쪽 위 "할 일"에 지금 할 수 있는 일이 늘 떠 있어요</span></div></div>`, [['알겠어요', 1]]);
}
$('hud-name').onclick = () => { W.audio(); if (G.others.length) familyModal(); else { moreTab = 'status'; openSheet('more'); } };
// ---------- family: more than one pet, cared for one at a time ----------
function tickOthers() { for (const o of G.others) sim.tick({ pet: o, marks: { poop: [1, 1, 1, 1] } }); }
async function familyModal() {
  closeSheet();
  const all = [G.pet, ...G.others];
  const rows = all.map((p, i) => `<button class="qi" data-pk="${i}"><i>${i ? '' : '★'}</i><span>${esc(p.name)}<small>${stageOf(p.week).name} · ${BREEDS[p.sp].find(b => b.id === p.breed).name} · 배 ${Math.round(p.needs.hunger)} · 기분 ${Math.round(100 - p.hidden.stress)}</small></span><em>${i ? '돌보기' : '지금'}</em></button>`).join('');
  const wait = modal(`<h3>우리 아이들</h3><div>${rows}</div>`, [['상태 보기', 'status'], ['닫기', -1]]);
  let chosen = -1;
  $('modal-card').querySelectorAll('[data-pk]').forEach(b => b.onclick = () => { chosen = +b.dataset.pk; $('modal-card').querySelector('[data-v="1"]').click(); });
  const pick = await wait;
  if (chosen > 0) { switchPet(chosen - 1); return; }
  if (pick === 'status') { moreTab = 'status'; openSheet('more'); return; }
}
function switchPet(ix) {
  tickOthers();
  const next = G.others[ix];
  G.pet.lastSeen = Date.now();
  G.others[ix] = G.pet; G.pet = next;
  sim.tick(G); sim.migratePet(G.pet);
  W.rebuildPet(); hud(); refreshSprites(); persist(true);
  W.say(G.pet.cat ? '냐앙~ 나 차례야?' : '멍! 나랑 놀아 줘!');
}

// ---------- gesture training ----------
let gestureOn = false, gPts = [], gStart = 0, downCount = 0, downT = 0;
// hand-gesture training: four cards show how to draw each move (animated), and every try gets a clear answer
const GS_ICON = {
  sit: '<svg viewBox="0 0 48 48"><path class="gs-path" d="M24 8v26"/><path class="gs-head" d="M16 28l8 8 8-8"/><circle class="gs-dot gs-a-down" cx="24" cy="10" r="5"/></svg>',
  down: '<svg viewBox="0 0 48 48"><path class="gs-path" d="M16 8v24M32 8v24"/><path class="gs-head" d="M10 26l6 6 6-6M26 26l6 6 6-6"/><circle class="gs-dot gs-a-down2" cx="16" cy="10" r="4.5"/></svg>',
  spin: '<svg viewBox="0 0 48 48"><path class="gs-path" d="M24 9a15 15 0 1 1-14.3 10.5"/><path class="gs-head" d="M6 13l3.7 6.5 6.6-3.4"/><g class="gs-a-spin"><circle class="gs-dot" cx="24" cy="9" r="4.5"/></g></svg>',
  paw: '<svg viewBox="0 0 48 48"><circle class="gs-ring gs-a-press" cx="24" cy="24" r="14"/><circle class="gs-dot gs-a-hold" cx="24" cy="24" r="6"/></svg>'
};
const gsWins = {};
function startGestures() {
  gestureOn = true; $('gesture').hidden = false;
  $('gesture-cards').innerHTML = GESTURES.map(g => `<button class="gs-c" data-g="${g.id}">${GS_ICON[g.id] || ''}<b>${g.name}</b><small>${g.hint}</small><em>${gsWins[g.id] ? gsWins[g.id] + '번 성공' : ''}</em></button>`).join('');
  $('gesture-cards').querySelectorAll('[data-g]').forEach(b => b.onclick = () => { b.classList.remove('demo'); void b.offsetWidth; b.classList.add('demo'); gsMsg(`${GESTURES.find(x => x.id === b.dataset.g).name}: ${GESTURES.find(x => x.id === b.dataset.g).hint}`, ''); });
  gsMsg('아이가 보고 있어요. 위 그림처럼 화면에 그려 보세요', '');
  W.say('뭐 가르쳐 줄 거야?');
}
function gsMsg(t, cls) { const m = $('gesture-msg'); m.textContent = t; m.className = 'gs-msg ' + (cls || ''); if (cls) { void m.offsetWidth; m.classList.add('pop'); } }
function gsResult(g, ok) {
  const card = $('gesture-cards').querySelector(`[data-g="${g}"]`), name = GESTURES.find(x => x.id === g).name;
  if (ok === null) { gsMsg('지금은 바빠요. 아이가 쉬고 나면 다시 해요', 'warn'); return; }
  if (ok) {
    gsWins[g] = (gsWins[g] || 0) + 1;
    if (card) { card.classList.remove('win'); void card.offsetWidth; card.classList.add('win'); card.querySelector('em').textContent = gsWins[g] + '번 성공'; }
    gsMsg(`${name} 성공! 잘했어요`, 'ok');
  } else {
    if (card) { card.classList.remove('miss'); void card.offsetWidth; card.classList.add('miss'); }
    gsMsg(`'${name}' 동작은 맞게 그렸어요. 아이가 아직 헷갈려해요, 연습할수록 잘해요`, 'warn');
  }
}
$('gesture-end').onclick = () => { gestureOn = false; $('gesture').hidden = true; };
const stageEl = $('stage');
stageEl.addEventListener('pointerdown', e => {
  if (questOpen && !$('quest').contains(e.target) && e.target.id !== 'mission-chip') toggleQuest(false);
  if (e.target.id === 'c' && sheetName && sheetName !== 'deco' && !gestureOn) closeSheet();
}, true);
stageEl.addEventListener('pointerdown', e => { if (!gestureOn) return; gPts = [[e.clientX, e.clientY]]; gStart = performance.now(); }, true);
stageEl.addEventListener('pointermove', e => {
  if (!gestureOn || !gPts.length) return;
  gPts.push([e.clientX, e.clientY]);
  const d = document.createElement('i'); d.className = 'trail'; const r = stageEl.getBoundingClientRect(); d.style.left = (e.clientX - r.left) + 'px'; d.style.top = (e.clientY - r.top) + 'px'; stageEl.appendChild(d); setTimeout(() => d.remove(), 500);
}, true);
stageEl.addEventListener('pointerup', () => {
  if (!gestureOn || !gPts.length) return;
  const pts = gPts; gPts = [];
  const dur = performance.now() - gStart;
  const [x0, y0] = pts[0], [x1, y1] = pts[pts.length - 1];
  const dx = x1 - x0, dy = y1 - y0;
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let g = null;
  if (len < 15 && dur > 450) g = 'paw';
  else if (len > 160 && Math.hypot(dx, dy) < len * 0.35) g = 'spin';
  else if (dy > 60 && Math.abs(dx) < dy * 0.7) { const now = performance.now(); downCount = now - downT < 900 ? downCount + 1 : 1; downT = now; g = downCount >= 2 ? 'down' : 'sit'; }
  if (!g) {
    if (len > 20 || dur > 200) { W.buzz([8, 40, 8]); gsMsg(dy < -40 ? '위로는 없어요. 아래로 쭉 쓸어 보세요' : '무슨 동작인지 몰랐어요. 위 그림처럼 그려 보세요', 'bad'); }
    return;
  }
  setTimeout(() => gsResult(g, W.doGesture(g)), g === 'sit' ? 450 : 0);
}, true);

// ---------- real weather (Open-Meteo, no key) ----------
let wxTemp = null, wxPlace = '협재';
async function fetchWeather() {
  if (!G.settings.weather) { W.setRealWeather('clear'); wxTemp = null; wxText(); return; }
  const go = async (lat, lon) => {
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,weather_code`);
      const j = await r.json();
      const c = j.current.weather_code;
      const w = [71, 73, 75, 77, 85, 86].includes(c) ? 'snow' : (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95 ? 'rain' : 'clear';
      wxTemp = j.current.temperature_2m; W.setRealWeather(w); wxText();
    } catch (e) { wxText(); }
  };
  const fallback = () => { wxPlace = '협재'; go(33.39, 126.24); };
  if (native?.getLocation) { const loc = native.getLocation(); if (loc) { const [a, b] = loc.split(',').map(Number); wxPlace = '우리 동네'; return go(a, b); } return fallback(); }
  if (!navigator.geolocation) return fallback();
  navigator.geolocation.getCurrentPosition(p => { wxPlace = '우리 동네'; go(p.coords.latitude, p.coords.longitude); }, fallback, { maximumAge: 3.6e6, timeout: 8000, enableHighAccuracy: false });
}

window.monglePetWeather = () => fetchWeather();
// Android back button: close what is open first
window.__appBack = () => {
  if (starOpen) { closeStar(); return true; }
  if (miniEl) { const w = miniEl.querySelector('iframe')?.contentWindow; if (w?.__miniBack) w.__miniBack(); else closeMini(); return true; }
  if (!$('modal').hidden) { if ($('modal-card').querySelector('#ph-close')) $('modal').hidden = true; return true; }
  if (gestureOn) { gestureOn = false; $('gesture').hidden = true; return true; }
  if (sheetName) { closeSheet(); return true; }
  return false;
};
// ---------- widget & floating pet sprites (APK) ----------
let spriteTimer = 0;
function refreshSprites() {
  if (!native?.setSprites || !G.pet) return;
  clearTimeout(spriteTimer);
  spriteTimer = setTimeout(() => {
    const p = G.pet;
    const sp = petSprites(p.sp, p.breed, { coat: p.coat, eye: p.eye, g: Math.max(0.3, Math.min(1, 0.3 + p.week / 74)), weight: p.hidden.weight, outfit: G.wardrobe.wearing });
    if (sp) native.setSprites(JSON.stringify(sp));
  }, 800);
}
window.monglePetAction = (kind) => { // called by the Android widget buttons
  if (!G.pet) return;
  sim.tick(G);
  if (kind === 'feed') { sim.careFx(G, 'feed'); W.say('위젯 밥 맛있어!'); }
  if (kind === 'pet') { sim.careFx(G, 'pet'); W.trick('belly', 3); }
  if (G.day.widget < 3) { G.day.widget++; give(5); }
  hud(); persist(true);
};

// ---------- adoption ----------
const AD = { sp: 'dog', breed: 'pom', coat: 0, eye: 0, name: '', modeDays: 56, extra: 0 };
export const ADOPT_PRICE = [0, 3000, 8000]; // second and third child
const MAX_PETS = 3;
function adoptStep(step) {
  const el = $('adopt'); el.hidden = false;
  if (step === 1) {
    el.innerHTML = `<h1>귤밭 입양센터</h1><p>${AD.extra ? `함께 살 새 가족을 골라요. 데려오면 ${won(AD.extra)}코인이 들어요.` : '함께 살 아이를 골라 주세요. 갓난아기 때부터 키워요.'}</p>${AD.extra ? '<button class="pill ghost" id="ad-cancel" style="margin-bottom:8px">그만두기</button>' : ''}
      <div class="breeds"><button class="breed" data-sp="dog"><img alt="" src="${portrait('dog', 'pom')}"><b>강아지</b></button><button class="breed" data-sp="cat"><img alt="" src="${portrait('cat', 'cheese')}"><b>고양이</b></button></div>`;
    el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { AD.sp = b.dataset.sp; AD.breed = BREEDS[AD.sp][0].id; AD.coat = 0; adoptStep(2); });
    const cx = el.querySelector('#ad-cancel'); if (cx) cx.onclick = () => { AD.extra = 0; el.hidden = true; };
  }
  if (step === 2) {
    el.innerHTML = `<h1>품종 고르기</h1><p>${AD.sp === 'dog' ? '강아지' : '고양이'} ${BREEDS[AD.sp].length}종이 기다려요.</p>
      <div class="breeds">${BREEDS[AD.sp].map(b => `<button class="breed ${AD.breed === b.id ? 'on' : ''}" data-b="${b.id}"><img alt="" src="${portrait(AD.sp, b.id)}"><b>${b.name}</b></button>`).join('')}</div>
      <div class="row" style="margin-top:14px"><button class="pill ghost" id="ad-back">뒤로</button><button class="pill" id="ad-next">다음</button></div>`;
    el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { AD.breed = b.dataset.b; AD.coat = 0; el.querySelectorAll('[data-b]').forEach(x => x.classList.toggle('on', x === b)); });
    $('ad-back').onclick = () => adoptStep(1); $('ad-next').onclick = () => adoptStep(3);
  }
  if (step === 3) {
    const br = BREEDS[AD.sp].find(b => b.id === AD.breed);
    const draw = () => { $('ad-prev').src = portrait(AD.sp, AD.breed, { coat: AD.coat, eye: AD.eye }); };
    el.innerHTML = `<h1>${br.name} 꾸미기</h1><p>털색과 눈 색을 골라요.</p><img id="ad-prev" class="preview" alt="미리 보기">
      <p class="label">털색</p><div class="chips">${br.coats.map((c, i) => `<button data-coat="${i}" class="${AD.coat === i ? 'on' : ''}">${c[0]}</button>`).join('')}</div>
      <p class="label">눈 색</p><div class="chips">${EYES.map((c, i) => `<button data-eye="${i}" class="${AD.eye === i ? 'on' : ''}">${c[0]}</button>`).join('')}</div>
      <div class="row" style="margin-top:14px"><button class="pill ghost" id="ad-back">뒤로</button><button class="pill" id="ad-next">다음</button></div>`;
    draw();
    el.querySelectorAll('[data-coat]').forEach(b => b.onclick = () => { AD.coat = +b.dataset.coat; el.querySelectorAll('[data-coat]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
    el.querySelectorAll('[data-eye]').forEach(b => b.onclick = () => { AD.eye = +b.dataset.eye; el.querySelectorAll('[data-eye]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
    $('ad-back').onclick = () => adoptStep(2); $('ad-next').onclick = () => adoptStep(4);
  }
  if (step === 4) {
    el.innerHTML = `<h1>이름 지어 주기</h1><p>불러 줄 이름이에요. 나중에 바꿀 수 없으니 예쁘게 지어 주세요.</p><img class="preview" alt="" src="${portrait(AD.sp, AD.breed, { coat: AD.coat, eye: AD.eye }, 'happy')}">
      <input id="ad-name" class="namein" maxlength="8" placeholder="예: 몽이" autocomplete="off">
      <p class="label">키우기 모드: 1살이 될 때까지 걸리는 진짜 시간</p>
      <div class="chips" style="justify-content:center">${sim.MODES.map(m => `<button data-mode="${m.days}" class="${AD.modeDays === m.days ? 'on' : ''}">${m.name}<small>${m.sub}</small></button>`).join('')}</div>
      <div class="row" style="margin-top:14px"><button class="pill ghost" id="ad-back">뒤로</button><button class="pill" id="ad-done">데려오기</button></div>`;
    el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { AD.modeDays = +b.dataset.mode; el.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === b)); });
    $('ad-back').onclick = () => adoptStep(3);
    $('ad-done').onclick = () => {
      const name = $('ad-name').value.trim().slice(0, 8);
      if (!name) { $('ad-name').classList.add('shake'); setTimeout(() => $('ad-name').classList.remove('shake'), 400); return; }
      AD.name = name;
      if (AD.extra) { // a new sibling joins the family
        if (G.coins < AD.extra) { noMoney(AD.extra - G.coins, $('ad-done')); return; }
        G.coins -= AD.extra; coinFx(-AD.extra);
        G.pet.lastSeen = Date.now();
        G.others.push(G.pet);
        G.pet = newPet(AD);
        if (!G.dex.breeds.includes(AD.breed)) G.dex.breeds.push(AD.breed);
        AD.extra = 0; el.hidden = true; persist(true);
        W.rebuildPet(); hud(); refreshSprites();
        showTip('🏠', `${josa(name, '이', '가')} 새 가족이 됐어요! 이름표를 누르면 아이들을 바꿔 가며 돌볼 수 있어요`, null, '', 8000);
        return;
      }
      G.pet = newPet(AD);
      if (!G.dex.breeds.includes(AD.breed)) G.dex.breeds.push(AD.breed);
      sim.newDay(G);
      persist(true);
      el.hidden = true;
      startGame(true);
    };
  }
}

// ---------- boot ----------
let started = false;
function startGame(fresh) {
  if (started) return; started = true;
  const p = G.pet;
  const t = sim.tick(G);
  const nd = sim.newDay(G);
  sim.fixMissions(G);
  sim.migratePet(G.pet);
  G.designs = G.designs || []; D.setDesigns(G.designs);
  W.initWorld(G);
  if (t.poops) W.addPoops(t.poops);
  hud(); wxText(); fetchWeather(); refreshSprites();
  setInterval(fetchWeather, 30 * 60 * 1000);
  catchUpGifts(); snsTick(); tickOthers();
  setInterval(() => { snsTick(); tickOthers(); hudStar(); }, 60 * 1000);
  setInterval(() => { const r = sim.tick(G); if (r.poops) W.addPoops(r.poops); const nd2 = sim.newDay(G); if (nd2) { if ($('modal').hidden) attendCard(nd2); else { coinFx(nd2.gift); toast(`출석 ${nd2.streak}일째 +${won(nd2.gift)}`); } } hud(); wxText(); persist(); }, 60 * 1000);
  setInterval(() => { p.lastSeen = Date.now(); persist(); }, 20 * 1000);
  if (fresh || !G.firsts.howto) setTimeout(async () => { if (fresh) await modal(`<h3>${esc(josa(p.name, '이', '가'))} 왔어요!</h3><p>아직 눈도 못 뜬 갓난아기예요. 하루 대부분 자니까 젖병을 주고 하루 일과를 짜 주세요. 집은 텅 비어 있으니 코인을 모아 하나씩 채워 가요.</p>`, [['잘 부탁해', 1]]); G.firsts.howto = Date.now(); persist(); tipLast = 0; tipTick(); }, 600);
  else if (nd) setTimeout(() => attendCard(nd), 1200);
  if (!fresh && !p.modeDays) setTimeout(async () => { // pets from before modes existed
    await whenFree();
    const pick = await modal(`<h3>키우기 모드가 생겼어요</h3><p>${esc(josa(p.name, '이', '가'))} 1살이 될 때까지 걸리는 진짜 시간을 골라 주세요. 지금까지 자란 만큼은 그대로예요.</p>`, sim.MODES.map(m => [`${m.name} · ${m.sub}`, m.days]));
    sim.setGrowthMode(p, pick); persist(true); hud();
  }, 1500);
  // what's new, once per version (new players skip it)
  if (fresh) { G.seenBuild = BUILD; G.seenNotes = 'new'; }
  const noteV = NOTES[BUILD] ? BUILD : Object.keys(NOTES).sort((x, y) => x.localeCompare(y, undefined, { numeric: true })).pop();
  if (!fresh && G.seenBuild !== BUILD && !NOTES[BUILD] && (G.seenNotes === noteV || G.seenBuild === noteV)) G.seenBuild = BUILD; // small fix: nothing new to show
  else if (G.seenBuild !== BUILD && NOTES[noteV]) setTimeout(async () => {
    while (!$('modal').hidden) await new Promise(r => setTimeout(r, 500)); // after any other popup
    G.seenBuild = BUILD; G.seenNotes = noteV; persist(true);
    await modal(`<h3>신규 업데이트 <small class="ver">v${noteV}</small></h3><ul class="upd">${NOTES[noteV].map(l => { const [k, ...r] = l.split(' : '); return `<li><b>${esc(k)}</b>${r.length ? ' : ' + esc(r.join(' : ')) : ''}</li>`; }).join('')}</ul>`, [['확인', 1]]);
  }, 1800);
  if (G.settings.overlay && native?.canOverlay?.()) native.setOverlay(true); // keep the floating pet on after app updates
  native?.ready?.();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && sheetName === 'more') renderSheet(); });
$('hud-mongle').onclick = () => { W.buzz(8); openSheet('day'); };
setInterval(hudMongle, 30 * 1000);
// new version on the web: when the player comes back to the app, load it right away (saved first)
let verChecked = 0;
async function checkUpdate() {
  if (Date.now() - verChecked < 60 * 1000 || !navigator.onLine) return;
  verChecked = Date.now();
  try {
    const j = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json();
    if (!j.v || j.v === BUILD) return;
    if (sessionStorage.getItem('mp-reload') === j.v) return; // tried once already this session
    sessionStorage.setItem('mp-reload', j.v);
    if (G.pet) G.pet.lastSeen = Date.now();
    persist(true);
    location.reload();
  } catch (e) { /* offline or not reachable: keep playing */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheetName && !miniEl && $('modal').hidden) checkUpdate(); });
setTimeout(checkUpdate, 4000);
window.addEventListener('pagehide', () => { if (G.pet) G.pet.lastSeen = Date.now(); persist(true); });
setTimeout(() => {
  $('loading').hidden = true;
  if (!G.pet) adoptStep(1); else startGame(false);
}, 50);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
export { G };
