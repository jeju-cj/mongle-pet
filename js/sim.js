// Game rules: needs over real time, daily login and missions, the three-slot day, growth, events, contests, endings.
import { ACTS, EVENTS, ENDINGS, CONTESTS, TIERS, MISSIONS, stageOf, seasonOf, STAGE_WEEKS, josa } from './data.js';
import { today } from './save.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const stageIndex = week => STAGE_WEEKS.indexOf(stageOf(week));

// raising modes: how many real weeks until the first birthday (two 'days' can be played per real day)
export const MODES = [
  { days: 28, name: '4주', sub: '빠르게 키워요' },
  { days: 56, name: '8주', sub: '추천, 느긋하게' },
  { days: 84, name: '12주', sub: '천천히 오래' }
];
export const totalTurns = p => p.tv === 2 ? p.modeDays * 4 : p.modeDays ? p.modeDays * 2 : 52; // tv2: four real-time slots a day
// schedule slots follow the real clock; each can be done once a day, only in its own hours
export const SLOTS = [
  { name: '아침', from: 6, to: 11 }, { name: '점심', from: 11, to: 17 },
  { name: '저녁', from: 17, to: 22 }, { name: '밤', from: 22, to: 6 }
];
export function slotNow(d = new Date()) { const h = d.getHours(); return h >= 6 && h < 11 ? 0 : h >= 11 && h < 17 ? 1 : h >= 17 && h < 22 ? 2 : 3; }
export function schedToday(p) { const d = today(); if (!p.sched || p.sched.date !== d) p.sched = { date: d, done: [null, null, null, null], extra: [[], [], [], []] }; if (!p.sched.extra) p.sched.extra = [[], [], [], []]; return p.sched; }

// ---------- 몽글: the activity gauge ----------
// each time slot's first activity is free and moves the days along; after that, activities use 몽글.
// 몽글 fills back up over real time (faster at night while the pet sleeps). activities never cost coins.
export const MONGLE = { max: 100, perHour: 12, nightBoost: 1.5 };
export const COST_BY_KIND = { 돌봄: 10, 쉬기: 5, 활동: 15, 교실: 20, 아르바이트: 30 };
// harder activities that open later cost more 몽글: +5 for each stage after 아기 (청소년 class 30, 어른 job 45)
export function mongleCost(a, p) { if (a.mg !== undefined) return a.mg; return Math.max(0, (COST_BY_KIND[a.kind] ?? 15) + (a.kind !== '쉬기' ? 5 * Math.max(0, (a.min || 0) - 1) : 0) - (a.kind === '활동' && p?.gear?.includes('carrier') ? 5 : 0)); }
function nightHours(from, to) { // hours between two times that fall in 22:00–06:00
  let h = 0; for (let t = from; t < to; t += 600000) { const hr = new Date(t).getHours(); if (hr >= 22 || hr < 6) h += Math.min(600000, to - t) / 3.6e6; }
  return h;
}
export function mongleNow(p, now = Date.now()) {
  if (!p.mongle) p.mongle = { v: MONGLE.max, t: now };
  const m = p.mongle; if (now <= m.t) return Math.floor(m.v);
  const hrs = (now - m.t) / 3.6e6, nh = hrs > 30 ? hrs * 8 / 24 : nightHours(m.t, now);
  m.v = Math.min(MONGLE.max, m.v + MONGLE.perHour * (p.gear?.includes('heatmat') ? 1.3 : 1) * (hrs + nh * (MONGLE.nightBoost - 1))); m.t = now;
  return Math.floor(m.v);
}
// minutes until the gauge holds n
export function mongleWait(p, n) { const v = mongleNow(p); return v >= n ? 0 : Math.ceil((n - v) / (MONGLE.perHour * (p.gear?.includes('heatmat') ? 1.3 : 1)) * 60); }
export function migratePet(p) { if (p && p.modeDays && p.tv !== 2) { p.turns = Math.round(turnsOf(p) * 2); p.tv = 2; } }
export const turnsOf = p => p.turns ?? p.week;
// turns still needed until a game week (e.g. the next stage)
export function turnsToWeek(p, wk) { return Math.max(0, Math.ceil(wk * totalTurns(p) / 52 - 1e-9) - turnsOf(p)); }
// change the speed and keep how far along the pet is
export function setGrowthMode(p, days) {
  migratePet(p);
  const frac = turnsOf(p) / totalTurns(p);
  p.modeDays = days; p.tv = 2;
  p.turns = Math.round(frac * totalTurns(p));
  p.week = Math.floor(p.turns * 52 / totalTurns(p) + 1e-9);
}

// needs fall slowly with real time; nothing ever reaches zero and the pet never leaves
const DECAY = { hunger: 5, thirst: 7, clean: 1.6, toilet: 4, bored: 6 }; // per hour
export function tick(S, now = Date.now()) {
  const p = S.pet; if (!p) return { poops: 0 };
  const hrs = Math.min(72, Math.max(0, (now - p.lastTick) / 3.6e6));
  if (hrs <= 0) return { poops: 0 };
  const night = isNight(now);
  // pet supplies placed in the room (shop > 펫용품)
  const gear = p.gear = gearOf(S), has = id => gear.includes(id);
  const cleanK = (has('litter') ? 0.7 : 1) * (has('purifier') ? 0.6 : 1);
  const boredK = (has('nosemat') ? 0.75 : 1) * (has('rope') ? 0.8 : 1) * (has('scratcher') ? 0.8 : 1);
  const calmPerHr = (has('nosemat') ? 0.6 : 0) + (has('scratcher') ? 0.4 : 0);
  const foodie = 1 + (p.traits.foodie - 0.4) * 0.4;
  p.needs.hunger = clamp(p.needs.hunger - DECAY.hunger * foodie * hrs * (night ? 0.4 : 1), 8, 100);
  p.needs.thirst = clamp(p.needs.thirst - DECAY.thirst * hrs * (night ? 0.4 : 1), 8, 100);
  if (has('fountain')) p.needs.thirst = Math.max(p.needs.thirst, 55);
  if (has('feeder')) p.needs.hunger = Math.max(p.needs.hunger, 45);
  p.needs.clean = clamp(p.needs.clean - DECAY.clean * cleanK * hrs, 10, 100);
  p.needs.bored = clamp(p.needs.bored - DECAY.bored * boredK * (0.6 + p.traits.active * 0.8) * hrs * (night ? 0.2 : 1), 8, 100);
  p.needs.sleepy = clamp(p.needs.sleepy + (night ? 12 : -4) * hrs, 10, 100);
  // poops appear over time (about every 6 hours); cleaning them is a mission
  let poops = 0;
  p.toiletAcc = (p.toiletAcc || 0) + hrs;
  while (p.toiletAcc > 6 && S.marks.poop.length < 4) { p.toiletAcc -= 6; poops++; }
  // health slips only when several needs stay low
  const low = ['hunger', 'thirst', 'clean'].filter(k => p.needs[k] < 25).length;
  p.needs.health = clamp(p.needs.health + (low >= 2 ? -3 : 1.5) * hrs, 20, 100);
  p.hidden.stress = clamp(p.hidden.stress + ((low ? 1.5 : -0.8) - calmPerHr) * hrs, 0, 100);
  p.hidden.dirt = clamp(1 - p.needs.clean / 100, 0, 1);
  p.hidden.fur = clamp(p.hidden.fur + hrs / (24 * 20) * (has('purifier') ? 0.6 : 1), 0, 1); // fur grows over about 20 days
  p.lastTick = now;
  return { poops };
}
// which pet supplies are set out in the room
export function gearOf(S) { return (S.room?.items || []).map(i => i.type).filter(t => GEAR_IDS.includes(t)); }
export const GEAR_IDS = ['pad', 'litter', 'fountain', 'feeder', 'nosemat', 'rope', 'scratcher', 'heatmat', 'purifier', 'carrier'];
export function isNight(now = Date.now()) { const h = new Date(now).getHours(); return h >= 22 || h < 7; }
export function missedHours(S, now = Date.now()) { return S.pet ? (now - (S.pet.lastSeen || now)) / 3.6e6 : 0; }

// daily login + missions
// attendance: a 7-day stamp card; the 7th day is a big gift, and every finished week adds a little more
export const ATTEND = [50, 60, 70, 80, 100, 120, 300];
export function attendGift(streak) { return ATTEND[(streak - 1) % 7] + Math.min(50, 10 * Math.floor((streak - 1) / 7)); }
export function newDay(S) {
  const d = today();
  if (S.day.date === d) return null;
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yd = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  S.day.streak = S.day.lastLogin === yd ? S.day.streak + 1 : 1;
  S.day.lastLogin = d; S.day.date = d; S.day.turns = 0; S.day.slots = [null, null, null];
  S.day.widget = 0; S.day.minigame = 0; S.day.finds = 0; S.day.done = [];
  S.day.missions = shuffle(missionPool(S)).slice(0, 3);
  const gift = attendGift(S.day.streak);
  S.coins += gift;
  return { gift, streak: S.day.streak };
}
const NEWBORN_CANT = ['train', 'brush', 'play', 'water', 'yard'];
function missionPool(S) {
  const nb = S.pet && stageIndex(S.pet.week) === 0;
  return MISSIONS.map(m => m[0]).filter(m => m !== 'clean' && (S.yardOwned || m !== 'yard') && !(nb && NEWBORN_CANT.includes(m)));
}
// swap out today's missions the pet can't do yet (e.g. a newborn can't train)
export function fixMissions(S) {
  const pool = missionPool(S).filter(m => !S.day.missions.includes(m));
  S.day.missions = S.day.missions.map(m => (missionPool(S).includes(m) || S.day.done.includes(m)) ? m : (pool.splice(Math.floor(Math.random() * pool.length), 1)[0] || m));
}
export function mission(S, id) {
  if (!S.day.missions.includes(id) || S.day.done.includes(id)) return 0;
  S.day.done.push(id); S.coins += 20; return 20;
}
export function firstTime(S, id, coins) {
  if (S.firsts[id]) return 0;
  S.firsts[id] = Date.now(); S.coins += coins; return coins;
}

export function actsFor(S) {
  const p = S.pet, si = stageIndex(p.week);
  return ACTS.filter(a => si >= a.min && (a.max === undefined || si <= a.max) && !(a.dog && p.sp !== 'dog') && !(a.cat && p.sp !== 'cat'));
}

// resolve one slot: returns a result card
function runAct(S, a, power = 1, payCoins = false) {
  const p = S.pet;
  const stress = p.hidden.stress;
  const r = { act: a, gains: {}, coins: 0, ok: true, line: '' };
  if (payCoins && a.cost) { S.coins -= a.cost; r.coins -= a.cost; } // old day flow only; the time-slot day costs no coins
  // success: high stress or a stubborn mood can make a class go badly
  const fail = a.kind !== '쉬기' && a.kind !== '돌봄' && Math.random() < 0.08 + Math.max(0, stress - 60) / 100 + p.traits.stubborn * 0.06;
  r.ok = !fail;
  const grown = 1 + 0.08 * Math.max(0, stageIndex(p.week) - 1); // an older pet learns more from each activity
  const mult = (fail ? 0.4 : (1 + (p.hidden.bond / 200))) * Math.min(1.5, 168 / totalTurns(p)) * power * grown; // longer modes: smaller steps, same end
  for (const [k, v] of Object.entries(a.fx)) {
    const raw = v * mult * (v > 0 ? 1 + (Math.random() * 0.4 - 0.1) : 1);
    const d = Math.trunc(raw) + (Math.random() < Math.abs(raw % 1) ? Math.sign(raw) : 0);
    if (!d) continue;
    p.stats[k] = clamp(p.stats[k] + d, 0, 100); r.gains[k] = d;
  }
  p.hidden.stress = clamp(stress + (a.stress < 0 ? a.stress * Math.max(0.5, power) : a.stress) + (fail ? 3 : 0) - (a.kind === '활동' && p.gear?.includes('carrier') ? 2 : 0), 0, 100);
  if (a.bond) p.hidden.bond = clamp(p.hidden.bond + a.bond, 0, 100);
  if (a.kind === '쉬기') p.restCount = (p.restCount || 0) + 1;
  if (a.id === 'nap') p.needs.sleepy = clamp(p.needs.sleepy + 35, 0, 100); // a nap really fills 잠
  if (a.earn) {
    const keyv = a.key ? p.stats[a.key] : 30;
    const c = Math.round((a.earn[0] + (a.earn[1] - a.earn[0]) * clamp(keyv / 80, 0, 1)) * (fail ? 0.4 : 1) * Math.max(0.4, power));
    S.coins += c; r.coins += c;
  }
  // body weight: active days slim, rest days and snacks fatten
  if (a.kind === '활동' || a.fx.str) p.hidden.weight = clamp(p.hidden.weight - 0.01, 0, 1);
  if (a.kind === '쉬기') p.hidden.weight = clamp(p.hidden.weight + 0.006, 0, 1);
  p.prefs.play[a.id] = (p.prefs.play[a.id] || 0) + 1;
  r.line = fail ? failLine(a, p) : okLine(a, p);
  return r;
}
function okLine(a, p) {
  const n = p.name;
  const lines = {
    교실: [`${josa(n, '이', '가')} 선생님 말을 잘 따라 했어요.`, `${n}, 오늘 수업에서 칭찬받았어요!`],
    활동: [`${josa(n, '이', '가')} 신나게 돌아다녔어요.`, `바람 냄새를 실컷 맡았어요.`],
    쉬기: [`푹 쉬어서 얼굴이 밝아졌어요.`, `세상 편한 얼굴로 쉬었어요.`],
    돌봄: [`꿀꺽꿀꺽 잘 먹고 새근새근.`],
    아르바이트: [`일을 잘 해내서 사장님이 웃었어요.`, `오늘 일당을 받았어요!`]
  }[a.kind] || ['잘 지냈어요.'];
  return lines[Math.floor(Math.random() * lines.length)];
}
function failLine(a, p) {
  return p.hidden.stress > 60 ? '스트레스가 쌓여서 집중을 못 했어요. 쉬는 칸을 넣어 주세요.' : '오늘은 딴짓을 많이 했어요.';
}

// do one real-time slot now (아침/점심/저녁/밤): returns null if this slot is closed or already done
// a very happy pet (hardly any stress, not hungry, thirsty or bored) gets double from an activity
export function moodGreat(p) { return p.hidden.stress <= 6 && (p.hidden.bond || 0) >= 30 && ['hunger', 'thirst', 'bored'].every(k => p.needs[k] >= 70); }
// the double counts once per time slot
export function greatNow(p, now = new Date()) { const sc = schedToday(p); return moodGreat(p) && !(sc.great || [])[slotNow(now)]; }
export function runSlot(S, actId, now = new Date()) {
  const p = S.pet, sc = schedToday(p), i = slotNow(now);
  const a = ACTS.find(x => x.id === actId); if (!a) return null;
  if (i === 3 && !['쉬기', '돌봄'].includes(a.kind)) return null; // night: only rest
  const first = !sc.done[i];
  const cost = first ? 0 : mongleCost(a, p), left = mongleNow(p, now.getTime());
  if (cost > left) return { short: cost - left, wait: mongleWait(p, cost) };
  if (cost) { p.mongle.v -= cost; }
  // extra activities: a little less effect, and less again when repeating the same one in this slot
  const reps = sc.extra[i].filter(x => x === a.id).length + (sc.done[i] === a.id ? 1 : 0);
  const great = greatNow(p, now);
  if (great) { sc.great = sc.great || [false, false, false, false]; sc.great[i] = true; }
  const power = (first ? 1 : 0.7 * Math.pow(0.6, reps)) * (great ? 2 : 1);
  const result = runAct(S, a, power);
  const out = { result, slot: i, first, cost, great, mongle: mongleNow(p, now.getTime()), stageUp: null, event: null, contest: null, ending: null };
  if (!first) { sc.extra[i].push(a.id); return out; }
  sc.done[i] = a.id;
  const beforeStage = stageOf(p.week);
  p.turns = turnsOf(p) + 1;
  p.week = Math.floor(p.turns * 52 / totalTurns(p) + 1e-9);
  const afterStage = stageOf(p.week);
  out.stageUp = beforeStage.id !== afterStage.id ? afterStage : null;
  if (out.stageUp) S.coins += 200;
  const season = seasonOf(p.week), si = stageIndex(p.week);
  if (si >= 1 && p.week % 13 === 12 && S.contest.lastSeason !== p.week) out.contest = CONTESTS.find(c => c.season === season);
  if (p.week >= 52 && !p.ending) out.ending = pickEnding(S);
  else if (!out.contest && !out.stageUp && Math.random() < Math.min(0.3, 20 / totalTurns(p))) out.event = pickEvent(S);
  return out;
}

// finish a day (three slots) = one game week (old flow, kept for older saves)
export function runDay(S) {
  const p = S.pet;
  const results = S.day.slots.map(id => runAct(S, ACTS.find(a => a.id === id), 1, true));
  const beforeStage = stageOf(p.week);
  p.turns = turnsOf(p) + 1;
  p.week = Math.floor(p.turns * 52 / totalTurns(p) + 1e-9);
  S.day.turns += 1; S.day.slots = [null, null, null];
  const afterStage = stageOf(p.week);
  const out = { results, stageUp: beforeStage.id !== afterStage.id ? afterStage : null, event: null, contest: null, ending: null, birthday: false };
  if (out.stageUp) S.coins += 200;
  if (p.week % 52 === 0) out.birthday = true;
  // seasonal contest at the last week of each season (from baby stage)
  const season = seasonOf(p.week), si = stageIndex(p.week);
  if (si >= 1 && p.week % 13 === 12 && S.contest.lastSeason !== p.week) out.contest = CONTESTS.find(c => c.season === season);
  // first birthday = career ending
  if (p.week === 52 && !p.ending) out.ending = pickEnding(S);
  else if (!out.contest && !out.stageUp && Math.random() < 0.4 * Math.min(1, 1.6 * 52 / totalTurns(p))) out.event = pickEvent(S);
  return out;
}
export function pickEvent(S) {
  const p = S.pet, si = stageIndex(p.week), season = seasonOf(p.week);
  const ok = EVENTS.filter(e => si >= e.min && (e.max === undefined || si <= e.max) && !(e.once && p.eventsSeen.includes(e.id))
    && (e.season === undefined || e.season === season) && !(e.cat && p.sp !== 'cat') && !(e.id === 'sick' && p.needs.health > 70));
  if (!ok.length) return null;
  const e = ok[Math.floor(Math.random() * ok.length)];
  p.eventsSeen.push(e.id);
  return e;
}
export function applyChoice(S, fx) {
  const p = S.pet;
  for (const [k, v] of Object.entries(fx)) {
    if (k in p.stats) p.stats[k] = clamp(p.stats[k] + v, 0, 100);
    else if (k in p.traits) p.traits[k] = clamp(p.traits[k] + v, 0, 1);
    else if (k === 'stress') p.hidden.stress = clamp(p.hidden.stress + v, 0, 100);
    else if (k === 'bond') p.hidden.bond = clamp(p.hidden.bond + v, 0, 100);
    else if (k === 'coins') S.coins += v;
    else if (k in p.needs) p.needs[k] = clamp(p.needs[k] + v, 0, 100);
  }
}
export function contestScore(S, c, mini) {
  const p = S.pet;
  const base = c.stats.reduce((a, k) => a + p.stats[k], 0) / c.stats.length;
  const need = 20 + S.contest.tier * 15;
  const score = base + mini * 20 + (p.hidden.bond / 10) - p.hidden.stress / 10 + Math.random() * 8;
  const place = score > need + 18 ? 1 : score > need + 8 ? 2 : score > need ? 3 : 4 + Math.floor(Math.random() * 3);
  return { place, score: Math.round(score) };
}
export function contestReward(S, place) {
  const mult = Math.pow(1.5, S.contest.tier);
  const coins = Math.round(([0, 300, 150, 80][place] || 0) * mult);
  S.coins += coins;
  let up = false;
  if (place === 1 && S.contest.tier < TIERS.length - 1) { S.contest.tier++; up = true; }
  if (place === 1) { S.contest.wins++; S.contest.trophies.push(Date.now()); }
  S.contest.lastSeason = S.pet.week;
  return { coins, up, tier: TIERS[S.contest.tier] };
}
// which careers the pet leans toward right now (so players see their choices shaping the future)
export function endingLeads(S, n = 3) {
  const p = S.pet;
  const st = { ...p.stats, rest: Math.min(100, (p.restCount || 0) * 1.4 * 52 / totalTurns(p)), bond: p.hidden.bond };
  return ENDINGS.filter(e => (!e.sp || e.sp === p.sp) && !e.hidden && (!e.req || e.req(p, S)))
    .map(e => { let sc = 0, w = 0; for (const [k, v] of Object.entries(e.w)) { sc += (st[k] || 0) * v; w += v; } return [e.name, sc / w]; })
    .sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
}
export function pickEnding(S) {
  const p = S.pet;
  const st = { ...p.stats, rest: Math.min(100, (p.restCount || 0) * 1.4 * 52 / totalTurns(p)), bond: p.hidden.bond };
  let best = null, bestScore = -1;
  for (const e of ENDINGS) {
    if (e.sp && e.sp !== p.sp) continue;
    if (e.req && !e.req(p, S)) continue;
    let sc = 0, wsum = 0;
    for (const [k, w] of Object.entries(e.w)) { sc += (st[k] || 0) * w; wsum += w; }
    sc /= wsum; if (e.hidden) sc += 15;
    if (sc > bestScore) { bestScore = sc; best = e; }
  }
  p.ending = best.id;
  if (!S.dex.endings.includes(best.id)) S.dex.endings.push(best.id);
  return best;
}

// gentle stat shifts from direct care
export function careFx(S, kind) {
  const p = S.pet, n = p.needs;
  const fx = {
    feed: () => { n.hunger = clamp(n.hunger + 45, 0, 100); p.hidden.weight = clamp(p.hidden.weight + (n.hunger > 95 ? 0.01 : 0.002), 0, 1); },
    premium: () => { n.hunger = clamp(n.hunger + 55, 0, 100); p.hidden.stress = clamp(p.hidden.stress - 5, 0, 100); },
    water: () => { n.thirst = 100; },
    snack: () => { n.hunger = clamp(n.hunger + 10, 0, 100); p.stats.charm = clamp(p.stats.charm + 1, 0, 100); p.hidden.weight = clamp(p.hidden.weight + 0.015, 0, 1); p.hidden.stress = clamp(p.hidden.stress - 3, 0, 100); },
    bath: () => { n.clean = 100; p.hidden.dirt = 0; },
    brush: () => { n.clean = clamp(n.clean + 15, 0, 100); p.hidden.bond = clamp(p.hidden.bond + 1, 0, 100); },
    pet: () => { p.hidden.bond = clamp(p.hidden.bond + 0.5, 0, 100); p.hidden.stress = clamp(p.hidden.stress - 1, 0, 100); n.bored = clamp(n.bored + 3, 0, 100); },
    play: () => { n.bored = clamp(n.bored + 25, 0, 100); p.stats.agi = clamp(p.stats.agi + 0.3, 0, 100); p.hidden.weight = clamp(p.hidden.weight - 0.004, 0, 1); },
    sleep: () => { n.sleepy = clamp(n.sleepy + 45, 0, 100); p.hidden.stress = clamp(p.hidden.stress - 3, 0, 100); n.health = clamp((n.health ?? 100) + 3, 0, 100); },
    nap: () => { n.sleepy = clamp(n.sleepy + 35, 0, 100); },
    medicine: () => { n.health = clamp(n.health + 30, 0, 100); },
    groom: () => { p.hidden.fur = 0.2; }
  }[kind];
  if (fx) fx();
}

function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export { clamp };
