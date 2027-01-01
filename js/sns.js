// 펫스타그램: an optional in-game pet SNS. All simulated on the phone: no real accounts, no server.
// Post photos, pick a hashtag, followers and likes grow over real time, become a star, get sponsor deals for coins.
import { today } from './save.js';

export const TIERS = [
  { name: '새싹 계정', at: 0 }, { name: '동네 인기', at: 100 }, { name: '셀럽', at: 1000 },
  { name: '스타', at: 5000 }, { name: '슈퍼스타', at: 20000 }
];
export const TAGS = ['일상', '먹방', '패션', '산책', '꿀잠', '집꾸미기', '재주'];
const BRANDS = [
  ['귤밭사료', '좋은 사료 14끼', '먹방'], ['몽글간식', '수제 간식 6개', '먹방'], ['협재펫웨어', '새 옷', '패션'],
  ['한라산 캠핑', '새 공과 샴푸', '산책'], ['포근침구', '폭신 방석', '꿀잠'], ['돌하르방 가구', '원목 가구', '집꾸미기']
];
const COMMENTS = ['너무 귀여워요', '오늘도 힐링', '심장 아파요 귀여워서', '이름이 뭐예요?', '우리 애랑 친구해요', '팬이에요', '표정 장인', '사랑스러워', '매일 보러 와요', '저 털 만지고 싶다'];
export const POSTS_PER_DAY = 3;

export function open(S) {
  if (!S.sns) S.sns = { on: false, handle: '', followers: 0, posts: [], offers: [], day: { date: '', posts: 0 }, earned: 0, coinsDay: { date: '', n: 0 } };
  return S.sns;
}
export function create(S, handle) { const s = open(S); s.on = true; s.handle = handle; s.followers = 3; return s; }
export const tierOf = f => { let t = 0; TIERS.forEach((x, i) => { if (f >= x.at) t = i; }); return t; };
export function trendToday() { const d = today(); let h = 0; for (const c of d) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TAGS[h % TAGS.length]; }
export function postsLeft(S) { const s = open(S); if (s.day.date !== today()) s.day = { date: today(), posts: 0 }; return POSTS_PER_DAY - s.day.posts; }

// how many likes a post can reach: who the pet is, what it wears, how the home looks, and picking the trend
export function targetLikes(S, tag, offer) {
  const s = open(S), p = S.pet;
  const outfit = Object.keys(S.wardrobe.wearing || {}).filter(k => k !== 'design').length;
  const deco = (S.room.items || []).length + (S.room.wall !== 'plain' ? 2 : 0) + (S.room.floor !== 'plain' ? 2 : 0);
  let fit = 1;
  if (tag === '패션') fit = outfit ? 1.2 + outfit * 0.15 : 0.6;
  if (tag === '집꾸미기') fit = deco > 4 ? 1.3 : 0.7;
  if (tag === '재주') fit = 0.6 + p.stats.smart / 80;
  if (tag === '산책') fit = 0.7 + p.stats.str / 120;
  if (tag === '먹방') fit = 0.8 + p.traits.foodie * 0.8;
  if (tag === '꿀잠') fit = 0.9;
  const trend = tag === trendToday() ? 1.6 : 1;
  const base = 8 + s.followers * 0.09 + p.stats.charm * 1.2 + p.stats.social * 0.4 + outfit * 6 + deco * 1.5;
  return Math.round(base * fit * trend * (offer ? 1.2 : 1) * (0.75 + Math.random() * 0.5));
}
export function post(S, url, tag, offerId) {
  const s = open(S);
  if (postsLeft(S) <= 0) return null;
  const offer = offerId ? s.offers.find(o => o.id === offerId && !o.done) : null;
  const target = targetLikes(S, tag, offer);
  const pst = { id: Date.now(), url, tag, t: Date.now(), likes: 0, target, paid: 0, comments: [], sponsor: offer ? offer.brand : null };
  s.posts.unshift(pst); if (s.posts.length > 30) s.posts.pop();
  s.day.posts++;
  let reward = 0;
  if (offer) { offer.done = true; reward = offer.reward; }
  return { pst, reward, offer };
}
// likes and followers grow with real time; coins come from likes (with a daily limit) and sponsor deals
export function update(S, now = Date.now()) {
  const s = open(S); if (!s.on) return { coins: 0, newFollowers: 0, offer: null };
  let gained = 0, coins = 0;
  if (s.coinsDay.date !== today()) s.coinsDay = { date: today(), n: 0 };
  for (const p of s.posts) {
    const age = (now - p.t) / 3.6e6;
    const want = Math.round(p.target * (1 - Math.exp(-age / 5)));
    if (want > p.likes) {
      const d = want - p.likes; p.likes = want; gained += d;
      while (p.comments.length < Math.min(6, Math.floor(p.likes / 15) + 1)) p.comments.push(COMMENTS[(p.id + p.comments.length * 7) % COMMENTS.length]);
    }
    const pay = Math.floor(p.likes / 10) - p.paid; // 1 coin per 10 likes
    if (pay > 0) { const room = Math.max(0, 250 - s.coinsDay.n); const c = Math.min(pay, room); p.paid += pay; coins += c; s.coinsDay.n += c; }
  }
  const nf = Math.round(gained * 0.18);
  s.followers += nf;
  coins = Math.round(coins * (1 + tierOf(s.followers) * 0.25));
  // sponsor offers from 동네 인기 up, at most two open at once, each lasts two days
  s.offers = s.offers.filter(o => !o.done && o.until > now);
  let offer = null;
  if (tierOf(s.followers) >= 1 && s.offers.length < 2 && Math.random() < 0.25) {
    const b = BRANDS[Math.floor(Math.random() * BRANDS.length)];
    offer = { id: now, brand: b[0], item: b[1], tag: b[2], reward: Math.round(150 * Math.pow(1.8, tierOf(s.followers) - 1) / 10) * 10, until: now + 2 * 864e5 };
    s.offers.push(offer);
  }
  s.earned += coins;
  return { coins, newFollowers: nf, offer };
}
