// Game data: growth, schedule activities, events, endings, shop.

// Growth stages by game week (1 game week = one finished day of three schedule slots)
export const STAGE_WEEKS = [
  { id: 'newborn', name: '갓난아기', from: 0, g: 0 },
  { id: 'baby', name: '아기', from: 2, g: 0.3 },
  { id: 'kid', name: '어린이', from: 9, g: 0.55 },
  { id: 'teen', name: '청소년', from: 27, g: 0.8 },
  { id: 'adult', name: '어른', from: 52, g: 1 },
  { id: 'senior', name: '노년', from: 364, g: 1 }
];
export function stageOf(week) {
  let s = STAGE_WEEKS[0];
  for (const st of STAGE_WEEKS) if (week >= st.from) s = st;
  return s;
}
// smooth growth inside a stage so the pet visibly grows week by week
export function growthOf(week) {
  const pts = [[0, 0], [2, 0.3], [9, 0.55], [27, 0.8], [52, 1]];
  if (week >= 52) return 1;
  for (let i = 0; i < pts.length - 1; i++) {
    const [w0, g0] = pts[i], [w1, g1] = pts[i + 1];
    if (week < w1) return g0 + (g1 - g0) * ((week - w0) / (w1 - w0));
  }
  return 1;
}
export function ageText(week) {
  if (week < 9) return `${week}주`;
  if (week < 52) return `${Math.floor(week / 4.33)}개월`;
  const y = Math.floor(week / 52), m = Math.floor((week % 52) / 4.33);
  return m ? `${y}살 ${m}개월` : `${y}살`;
}
// Korean particle: name + 이/가 depending on the last syllable
export function josa(w, withB, noB) { const c = String(w).charCodeAt(String(w).length - 1); const has = c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 > 0; return w + (has ? withB : noB); }
export const SEASONS = ['봄', '여름', '가을', '겨울'];
export function seasonOf(week) { return Math.floor(((week + 13) % 52) / 13); } // pets are born in spring

export const STATS = [
  ['str', '체력'], ['agi', '민첩'], ['smart', '똑똑함'], ['charm', '애교'],
  ['calm', '침착함'], ['brave', '용기'], ['social', '사교성'], ['curious', '호기심']
];
export const TRAITS = [['active', '활발'], ['shy', '소심'], ['foodie', '먹보'], ['cuddly', '애교쟁이'], ['stubborn', '고집쟁이']];

// Schedule activities. fx: stat changes, stress change, coins (+ earns, − costs), min stage index
export const ACTS = [
  // classes
  { id: 'basic', kind: '교실', name: '기본 훈련', cost: 20, min: 1, fx: { smart: 2, calm: 2 }, stress: 2, scene: 'sit' },
  { id: 'nose', kind: '교실', name: '노즈워크', cost: 20, min: 1, fx: { smart: 3, curious: 2 }, stress: 1, scene: 'sniff' },
  { id: 'social', kind: '교실', name: '친구 놀이방', cost: 20, min: 1, fx: { social: 3, brave: 1 }, stress: -1, scene: 'zoom' },
  { id: 'agility', kind: '교실', name: '어질리티', cost: 30, min: 2, fx: { agi: 3, str: 2 }, stress: 2, scene: 'zoom' },
  { id: 'swim', kind: '교실', name: '수영', cost: 30, min: 2, fx: { str: 3, brave: 2 }, stress: 2, scene: 'zoom', dog: true },
  { id: 'trick', kind: '교실', name: '트릭 교실', cost: 30, min: 2, fx: { smart: 2, charm: 2 }, stress: 2, scene: 'spin' },
  { id: 'manner', kind: '교실', name: '매너 교실', cost: 30, min: 2, fx: { calm: 3, charm: -1 }, stress: 3, scene: 'sit' },
  { id: 'tower', kind: '교실', name: '캣타워 점프', cost: 30, min: 2, fx: { agi: 3, brave: 1 }, stress: 1, scene: 'zoom', cat: true },
  { id: 'hunt', kind: '교실', name: '사냥놀이', cost: 20, min: 1, fx: { agi: 2, curious: 2 }, stress: 0, scene: 'bow', cat: true },
  // teen classes (청소년부터): harder, bigger steps
  { id: 'frisbee', kind: '교실', name: '프리스비 교실', min: 3, fx: { agi: 4, str: 2 }, stress: 3, scene: 'zoom', dog: true },
  { id: 'catwalk', kind: '교실', name: '캣워크 교실', min: 3, fx: { charm: 3, calm: 2, agi: 1 }, stress: 2, scene: 'sit', cat: true },
  { id: 'dance', kind: '교실', name: '댄스 교실', min: 3, fx: { charm: 3, agi: 2 }, stress: 2, scene: 'spin' },
  { id: 'puzzle', kind: '교실', name: '퍼즐 장난감 교실', min: 3, fx: { smart: 4, curious: 2 }, stress: 2, scene: 'sniff' },
  // adult classes (어른부터)
  { id: 'rescue', kind: '교실', name: '구조견 훈련', min: 4, fx: { brave: 4, str: 3, smart: 2 }, stress: 4, scene: 'zoom', dog: true },
  { id: 'show', kind: '교실', name: '펫쇼 연습', min: 4, fx: { charm: 4, calm: 3 }, stress: 3, scene: 'bow' },
  { id: 'yoga', kind: '교실', name: '펫 요가', min: 4, fx: { calm: 4, agi: 2 }, stress: -4, scene: 'down' },
  // activities
  { id: 'walk', kind: '활동', name: '동네 산책', cost: 0, min: 1, fx: { str: 2, social: 1, curious: 1 }, stress: -2, scene: 'walk' },
  { id: 'beach', kind: '활동', name: '협재 해변 산책', cost: 0, min: 2, fx: { str: 2, brave: 1, curious: 2 }, stress: -3, scene: 'walk' },
  { id: 'friend', kind: '활동', name: '친구 집 놀러 가기', cost: 0, min: 2, fx: { social: 3, charm: 1 }, stress: -2, scene: 'bow' },
  { id: 'oreum', kind: '활동', name: '오름 등산', min: 3, fx: { str: 4, brave: 2, curious: 1 }, stress: -3, scene: 'walk' },
  { id: 'market', kind: '활동', name: '오일장 구경', min: 3, fx: { social: 3, curious: 3 }, stress: -2, scene: 'sniff' },
  { id: 'camping', kind: '활동', name: '바닷가 캠핑', min: 4, fx: { brave: 2, curious: 3, social: 2, str: 1 }, stress: -6, bond: 2, scene: 'walk' },
  { id: 'beachrun', kind: '활동', name: '해변 달리기', min: 4, fx: { str: 4, agi: 3 }, stress: -3, scene: 'zoom' },
  { id: 'volunteer', kind: '활동', name: '봉사 활동', min: 4, fx: { social: 3, calm: 2, charm: 1 }, stress: -2, bond: 2, scene: 'bow' },
  // rest
  { id: 'nap', kind: '쉬기', name: '낮잠', cost: 0, min: 0, fx: {}, stress: -6, scene: 'sleep' },
  { id: 'massage', kind: '쉬기', name: '마사지', cost: 15, min: 0, fx: { charm: 1 }, stress: -8, scene: 'belly' },
  { id: 'cuddle', kind: '쉬기', name: '품에 안기기', cost: 0, min: 0, fx: { charm: 1 }, stress: -4, bond: 3, scene: 'belly' },
  // newborn care
  { id: 'milk', kind: '돌봄', name: '젖병 먹이기', cost: 0, min: 0, max: 0, fx: { str: 1 }, stress: -2, bond: 2, scene: 'sleep' },
  // part-time jobs (adult earns more)
  { id: 'errand', kind: '아르바이트', name: '심부름 놀이', earn: [40, 70], min: 2, max: 3, fx: { smart: 1, calm: 1 }, stress: 3, scene: 'walk' },
  { id: 'flyer', kind: '아르바이트', name: '전단지 모델', earn: [70, 120], min: 3, fx: { charm: 1, social: 1 }, stress: 3, key: 'charm', scene: 'bow' },
  { id: 'shopcat', kind: '아르바이트', name: '가게 마스코트', earn: [70, 120], min: 3, fx: { calm: 1, charm: 1 }, stress: 2, key: 'charm', scene: 'sit', cat: true },
  { id: 'drama', kind: '아르바이트', name: '드라마 출연', earn: [200, 320], min: 4, fx: { charm: 3, brave: 1 }, stress: 6, key: 'charm', scene: 'spin' },
  { id: 'guide', kind: '아르바이트', name: '관광 안내견', earn: [180, 280], min: 4, fx: { social: 2, smart: 1 }, stress: 4, key: 'social', scene: 'walk', dog: true },
  { id: 'catcafe', kind: '아르바이트', name: '고양이 카페 점장', earn: [180, 280], min: 4, fx: { social: 2, calm: 1 }, stress: 4, key: 'social', scene: 'sit', cat: true },
  { id: 'model', kind: '아르바이트', name: '펫 모델 촬영', earn: [110, 200], min: 4, fx: { charm: 2 }, stress: 4, key: 'charm', scene: 'bow' },
  { id: 'cafe', kind: '아르바이트', name: '카페 마스코트', earn: [110, 180], min: 4, fx: { social: 2 }, stress: 4, key: 'social', scene: 'sit' },
  { id: 'therapy', kind: '아르바이트', name: '치료견 방문', earn: [140, 210], min: 4, fx: { calm: 2, charm: 1 }, stress: 3, key: 'calm', scene: 'sit', dog: true },
  { id: 'patrol', kind: '아르바이트', name: '쥐잡이 순찰', earn: [110, 190], min: 4, fx: { agi: 2, brave: 1 }, stress: 3, key: 'agi', scene: 'sniff', cat: true }
];

// Random events. cond(state) picks when they can happen. choices change traits/stats.
export const EVENTS = [
  { id: 'tooth', min: 2, max: 3, once: true, text: '이갈이 중이라 슬리퍼를 물어뜯었어요!', choices: [
    ['괜찮아, 이 장난감을 물자', { cuddly: 0.05, calm: 2 }, '장난감을 물고 꼬리를 흔들어요.'],
    ['안 돼! 하고 단호하게', { stubborn: -0.05, calm: 3, stress: 3 }, '조금 시무룩하지만 알아들은 것 같아요.']] },
  { id: 'thunder', min: 1, text: '천둥이 쳐서 소파 밑에 숨었어요.', choices: [
    ['꼭 안아 주기', { shy: -0.03, bond: 4, brave: 1 }, '품 안에서 떨림이 멈췄어요.'],
    ['간식으로 관심 돌리기', { foodie: 0.05, brave: 2 }, '간식을 먹다 천둥을 잊었어요.']] },
  { id: 'tissue', min: 1, text: '휴지를 다 뜯어서 방이 눈밭이 됐어요.', choices: [
    ['웃으면서 같이 치우기', { active: 0.05, stubborn: 0.03, charm: 2 }, '뿌듯한 얼굴로 쳐다봐요.'],
    ['차분하게 혼내기', { calm: 3, stress: 2 }, '고개를 숙이고 반성해요.']] },
  { id: 'cup', min: 2, cat: true, text: '식탁 위 컵을 앞발로 톡톡 밀고 있어요.', choices: [
    ['컵을 치워 주기', { calm: 2 }, '아쉬운 듯 꼬리를 탁탁.'],
    ['떨어뜨리게 두기', { curious: 3, stubborn: 0.05 }, '쨍그랑! 만족한 얼굴이에요.']] },
  { id: 'firstsnow', min: 1, season: 3, once: true, text: '첫눈이 왔어요! 창밖을 보며 꼬리가 바빠요.', choices: [
    ['마당에 나가 뛰어놀기', { active: 0.05, str: 2, brave: 2 }, '눈밭에 발자국을 잔뜩 남겼어요.'],
    ['창가에서 같이 구경하기', { calm: 2, bond: 3 }, '나란히 앉아 눈을 봤어요.']] },
  { id: 'neighbor', min: 2, text: '이웃 할망네 진돗개 백구가 놀러 왔어요.', choices: [
    ['같이 놀게 하기', { social: 3, shy: -0.04 }, '금세 친해져서 우다다 뛰어다녀요.'],
    ['멀리서 인사만', { calm: 1, shy: 0.03 }, '꼬리만 살랑살랑 흔들었어요.']] },
  { id: 'puberty', min: 3, max: 3, once: true, text: '사춘기가 왔나 봐요. 불러도 못 들은 척해요.', choices: [
    ['기다려 주기', { bond: 3, stubborn: 0.04 }, '한참 뒤에 슬그머니 옆에 와서 누워요.'],
    ['훈련을 더 하기', { calm: 3, stress: 4 }, '투덜거리지만 따라와요.']] },
  { id: 'sick', min: 1, text: '콧물이 나고 기운이 없어요.', choices: [
    ['동물병원 가기 (100코인)', { health: 40, coins: -100 }, '주사 한 대 맞고 금방 나았어요.'],
    ['따뜻하게 재우기', { health: 15, bond: 2 }, '푹 자고 조금 나아졌어요.']] },
  { id: 'dream', min: 1, text: '자면서 다리를 꿈틀꿈틀, 꿈에서 뛰어다니나 봐요.', choices: [
    ['살짝 토닥여 주기', { bond: 2 }, '잠결에 꼬리를 한 번 흔들어요.'],
    ['몰래 사진 찍기', { coins: 10 }, '오늘의 한 컷이 앨범에 남았어요.']] },
  { id: 'present', min: 2, text: '산책길에서 반짝이는 조개를 물어 왔어요.', choices: [
    ['칭찬해 주기', { charm: 2, curious: 2 }, '자랑스러워해요.'],
    ['기념품 가게에 팔기 (+20코인)', { coins: 20 }, '조개가 20코인이 됐어요.']] },
  { id: 'shed', min: 2, season: 0, text: '털갈이 철이라 방에 털이 날려요.', choices: [
    ['빗질 해 주기', { calm: 2, bond: 2 }, '시원한지 눈을 지그시 감아요.'],
    ['목욕시키기', { clean: 30 }, '보송보송해졌어요.']] }
];

// Endings at the first birthday (week 52). score = weighted stats; req = extra conditions
export const ENDINGS = [
  { id: 'rescue', name: '구조견', sp: 'dog', w: { str: 1, brave: 1.2, calm: 0.8 }, text: '한라산 구조대의 든든한 구조견이 됐어요.' },
  { id: 'guide', name: '안내견', sp: 'dog', w: { calm: 1.3, smart: 1, bond: 0.02 }, text: '누군가의 눈이 되어 주는 안내견이 됐어요.' },
  { id: 'detect', name: '탐지견', sp: 'dog', w: { curious: 1.2, smart: 1 }, text: '제주공항 탐지견으로 일해요.' },
  { id: 'therapy', name: '치료견', sp: 'dog', w: { charm: 1, calm: 1, social: 0.8 }, text: '병원 아이들을 웃게 하는 치료견이 됐어요.' },
  { id: 'agility', name: '어질리티 챔피언', w: { agi: 1.4, str: 0.8 }, text: '장애물을 날듯이 넘는 챔피언이 됐어요.' },
  { id: 'star', name: '펫 모델 스타', w: { charm: 1.5, social: 0.5 }, text: '광고에 나오는 펫 모델 스타가 됐어요.' },
  { id: 'surf', name: '서핑독', sp: 'dog', w: { brave: 1.2, str: 1, agi: 0.5 }, text: '협재 바다의 서핑독이 됐어요.' },
  { id: 'guard', name: '귤밭 지킴이', sp: 'dog', w: { brave: 1, str: 1, calm: 0.4 }, text: '할망네 귤밭을 지키는 듬직한 지킴이가 됐어요.' },
  { id: 'insider', name: '동네 인싸', w: { social: 1.6, charm: 0.4 }, text: '동네에서 모르는 친구가 없는 인싸가 됐어요.' },
  { id: 'sofa', name: '소파 대장', w: { rest: 1 }, text: '세상에서 소파를 제일 사랑하는 소파 대장이 됐어요.' },
  { id: 'cafe', name: '고양이 카페 스타', sp: 'cat', w: { charm: 1.2, social: 1 }, text: '고양이 카페에서 제일 인기 많은 스타가 됐어요.' },
  { id: 'hunter', name: '사냥왕', sp: 'cat', w: { agi: 1.2, curious: 1 }, text: '날벌레도 놓치지 않는 사냥왕이 됐어요.' },
  { id: 'catshow', name: '캣쇼 챔피언', sp: 'cat', w: { calm: 1, charm: 1 }, text: '우아한 걸음의 캣쇼 챔피언이 됐어요.' },
  { id: 'library', name: '도서관 고양이', sp: 'cat', w: { calm: 1.2, smart: 1 }, text: '작은 책방의 마스코트 도서관 고양이가 됐어요.' },
  { id: 'napmaster', name: '낮잠 명인', sp: 'cat', w: { rest: 1 }, text: '햇살 아래 낮잠의 명인이 됐어요.' },
  { id: 'space', name: '우주 고양이', sp: 'cat', hidden: true, w: { curious: 1, smart: 1, brave: 1 }, req: s => s.stats.curious > 70 && s.stats.smart > 70 && s.stats.brave > 60, text: '별을 보던 아이가 우주 탐사대 고양이가 됐어요. (숨은 엔딩)' },
  { id: 'influencer', name: '펫스타그램 스타', w: { charm: 1, social: 1 }, req: (p, S) => (S?.sns?.followers || 0) >= 5000, text: '팔로워가 줄을 서는 펫스타그램 스타가 됐어요. 광고 촬영이 끊이지 않아요.' },
  { id: 'hallabong', name: '한라봉 홍보대사', hidden: true, w: { charm: 1, social: 1, str: 0.5 }, req: s => s.hidden.bond > 90 && s.stats.charm > 60, text: '제주 한라봉 홍보대사가 됐어요. (숨은 엔딩)' }
];

// Contests by season: stats that count
export const CONTESTS = [
  { season: 0, name: '봄 어질리티 대회', stats: ['agi', 'str'] },
  { season: 1, name: '여름 협재 수영 대회', stats: ['str', 'brave'] },
  { season: 2, name: '가을 펫 패션쇼', stats: ['charm', 'calm'] },
  { season: 3, name: '겨울 트릭 대회', stats: ['smart', 'calm'] }
];
export const TIERS = ['초급', '중급', '상급', '마스터', '챔피언'];

// Shop consumables (mart)
export const GOODS = [
  { id: 'premium', name: '좋은 사료', price: 30, note: '기분이 더 좋아져요 (7끼)', qty: 7 },
  { id: 'snack', name: '간식', price: 10, note: '애교 +1, 기분 업', qty: 1 },
  { id: 'shampoo', name: '샴푸', price: 25, note: '목욕하면 기분도 좋아요 (5번)', qty: 5 },
  { id: 'medicine', name: '감기약', price: 60, note: '아플 때 건강 +30', qty: 1 },
  { id: 'toyball', name: '새 공', price: 40, note: '공놀이가 더 신나요', qty: 1 }
];

// Daily care missions (3 per day)
export const MISSIONS = [
  ['feed', '밥 주기'], ['water', '물 갈아 주기'], ['bath', '목욕시키기'], ['brush', '빗질하기'],
  ['play', '공놀이 하기'], ['pet', '쓰다듬어 기분 가득 채우기'], ['photo', '인증샷 찍기'], ['yard', '마당에 나가기'],
  ['clean', '똥 치우기'], ['train', '손동작 훈련하기']
];

// Gesture tricks (realism: hand-gesture training)
export const GESTURES = [
  { id: 'sit', name: '앉아', hint: '아래로 쓸기' },
  { id: 'spin', name: '돌아', hint: '동그라미 그리기' },
  { id: 'paw', name: '손', hint: '아이 앞을 꾹 누르기' },
  { id: 'down', name: '엎드려', hint: '아래로 두 번 쓸기' }
];
