import { stageOf } from './data.js';
// Save data kept on the phone (localStorage), with a backup file for moving phones.
const KEY = 'monglepet-save-v1';

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function freshSave() {
  return {
    v: 1, createdAt: Date.now(),
    pet: null, others: [], sns: null, designs: [],
    coins: 600,
    room: { wall: 'plain', floor: 'plain', items: [{ uid: 1, type: 'box', x: -1.7, z: -1.7, rot: 0.3 }], yardItems: [], store: [], owned: { wall: ['plain'], floor: ['plain'] } },
    yardOwned: false,
    wardrobe: { owned: [], wearing: {} },
    bag: { premium: 0, snack: 2, shampoo: 1, medicine: 0, toyball: 0 },
    day: { date: '', slots: [null, null, null], turns: 0, missions: [], done: [], streak: 0, lastLogin: '', widget: 0, minigame: 0, finds: 0 },
    contest: { tier: 0, lastSeason: -1, wins: 0, trophies: [] },
    album: [], dex: { endings: [], breeds: [] }, firsts: {},
    marks: { poop: [], prints: [], toys: [], coins: [], fur: 0 },
    settings: { sound: true, vibe: true, weather: true, notify: true, overlay: false },
    log: []
  };
}

export function newPet({ sp, breed, coat, eye, name, modeDays }) {
  const born = new Date();
  const m = born.getMonth();
  // birth season nudges personality, like the guardian star in raising sims
  const seasonTrait = [['active', 0.6], ['active', 0.55], ['calm', 0.55], ['cuddly', 0.6]][Math.floor(((m + 10) % 12) / 3)];
  const r = () => 0.25 + Math.random() * 0.3;
  const traits = { active: r(), shy: r(), foodie: r(), cuddly: r(), stubborn: r() };
  if (seasonTrait[0] in traits) traits[seasonTrait[0]] = seasonTrait[1];
  return {
    sp, breed, coat: coat || 0, eye: eye || 0, name: name || '몽이',
    bornAt: born.getTime(), week: 0, turns: 0, modeDays: modeDays || 56, tv: 2, restCount: 0,
    stats: { str: 5, agi: 5, smart: 5, charm: 5, calm: 5, brave: 5, social: 5, curious: 5 },
    hidden: { bond: 20, stress: 10, weight: 0.5, dirt: 0, fur: 0.3 },
    traits,
    needs: { hunger: 80, thirst: 80, clean: 90, sleepy: 80, toilet: 90, bored: 70, health: 100 },
    prefs: { toy: {}, snack: {}, spot: {}, play: {} },
    lastTick: Date.now(), lastSeen: Date.now(),
    ending: null, eventsSeen: [], firstPhotos: {}
  };
}

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 1) return migrate(s);
  } catch (e) { /* broken save: start fresh */ }
  return freshSave();
}
function migrate(s) {
  const f = freshSave();
  for (const k of Object.keys(f)) if (s[k] === undefined) s[k] = f[k];
  for (const k of Object.keys(f.day)) if (s.day[k] === undefined) s.day[k] = f.day[k];
  for (const k of Object.keys(f.marks)) if (s.marks[k] === undefined) s.marks[k] = f.marks[k];
  if (!s.room.yardItems) s.room.yardItems = [];
  if (!s.gifts) s.gifts = []; // 선물함: presents waiting to be opened (sponsors, event items)
  if (!s.giftsSent) s.giftsSent = [];
  return s;
}
let timer = 0;
export function save(s, now) {
  clearTimeout(timer);
  const write = () => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage full or off */ }
    try { window.MonglePet?.saveState?.(JSON.stringify(widgetState(s))); } catch (e) { /* not in app */ }
  };
  if (now) write(); else timer = setTimeout(write, 400);
}
// small summary the Android widget and floating pet read
export function widgetState(s) {
  const p = s.pet;
  if (!p) return { none: true };
  return { name: p.name, baby: stageOf(p.week).id === 'newborn', hunger: Math.round(p.needs.hunger), mood: Math.round(100 - p.hidden.stress), sleepy: Math.round(p.needs.sleepy), coins: s.coins, t: Date.now() };
}
export function exportBackup(s) { return btoa(unescape(encodeURIComponent(JSON.stringify(s)))); }
export function importBackup(txt) {
  const s = JSON.parse(decodeURIComponent(escape(atob(txt.trim()))));
  if (!s || s.v !== 1) throw new Error('bad');
  return migrate(s);
}
export function wipe() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }
