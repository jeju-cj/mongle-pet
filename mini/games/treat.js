'use strict';
// 간식 받기 — 하늘에서 떨어지는 간식을 받아 먹고, 똥·밤송이는 피해요. 60초 동안 점수가 높은 쪽이 이겨요.
// 콤보가 쌓이면 점수가 두 배·세 배, 마지막 15초는 간식 폭풍(점수 두 배, 더 많이 떨어짐).
(function () {
  var TIME = 60, FEVER = 15, GROUND = 446, SPEED = 430, DASH = 980;
  var GOOD = [
    { k: 'cookie', e: '🍪', pts: 10, w: 34, r: 22 },
    { k: 'bone', e: '🦴', pts: 15, w: 26, r: 22 },
    { k: 'gyul', e: '🍊', pts: 5, w: 30, r: 21 },
    { k: 'fish', e: '🐟', pts: 15, w: 18, r: 22 },
    { k: 'gold', e: '🌟', pts: 50, w: 4, r: 24, gold: true }
  ];
  var BAD = [
    { k: 'poop', e: '💩', pts: -10, w: 7, r: 22, bad: true, stun: 0.6 },
    { k: 'chest', e: '🌰', pts: -5, w: 4, r: 20, bad: true, stun: 0.8 }
  ];
  function pickKind(s) {
    var fever = s.time <= FEVER, list = GOOD.concat(BAD), tot = 0;
    list.forEach(function (d) { tot += d.bad ? d.w * (fever ? 0.6 : 1) * (1 + s.t / 60) : d.w * (d.gold && fever ? 3 : 1); });
    var r = rnd(s) * tot;
    for (var i = 0; i < list.length; i++) { var w = list[i].bad ? list[i].w * (fever ? 0.6 : 1) * (1 + s.t / 60) : list[i].w * (list[i].gold && fever ? 3 : 1); if ((r -= w) <= 0) return list[i]; }
    return GOOD[0];
  }
  function create(seed, opts) {
    var s = { seed: seed | 0, t: 0, time: TIME, over: -2, msg: '', start: 2.2, it: [], fx: [], tx: [], nid: 1, next: 0.4, lvl: (opts && opts.lvl) || 1 };
    s.pl = [0, 1].map(function (p) { return { x: p ? W * 0.68 : W * 0.32, y: GROUND, vx: 0, face: p ? -1 : 1, sc: 0, combo: 0, best: 0, stun: 0, dash: 0, dashCd: 0, jump: 0, munch: 0, got: 0 }; });
    return s;
  }
  function spawn(s) {
    var d = pickKind(s), fever = s.time <= FEVER;
    var vy = (105 + rnd(s) * 60 + s.t * 1.4) * (fever ? 1.1 : 1); // 몽글펫 보통: 천천히 떨어져요
    s.it.push({ id: s.nid++, d: d, x: 60 + rnd(s) * (W - 120), y: -30, vy: vy, vx: (rnd(s) - 0.5) * 50, rot: rnd(s) * 6, spin: (rnd(s) - 0.5) * 5 });
  }
  function step(s, inp) {
    s.t += DT;
    if (s.over > -2) { s.overT = (s.overT || 0) + DT; tickFx(s); return; }
    if (s.start > 0) { s.start -= DT; tickFx(s); return; }
    var fever0 = s.time > FEVER;
    s.time -= DT;
    if (fever0 && s.time <= FEVER) { ev(s, 'power'); s.tx.push({ x: W / 2, y: H / 2 - 40, t: 0, txt: '간식 폭풍!', c: '#ffd24a', big: true }); }
    if (s.time <= 0) {
      s.time = 0;
      var a = s.pl[0].sc, b = s.pl[1].sc;
      s.over = a === b ? -1 : a > b ? 0 : 1;
      s.msg = s.over < 0 ? '무승부!' : CHAR[s.over].name + ' 승리!';
      ev(s, s.over === 0 ? 'win' : 'lose');
      return;
    }
    // 떨어뜨리기
    s.next -= DT;
    if (s.next <= 0) { spawn(s); s.next = (s.time <= FEVER ? 0.24 : 0.5 - Math.min(0.2, s.t / 200)) * (0.75 + rnd(s) * 0.5); }
    for (var p = 0; p < 2; p++) movePl(s, p, inp[p] || emptyInput());
    for (var i = s.it.length - 1; i >= 0; i--) {
      var it = s.it[i];
      it.vy += 70 * DT; it.y += it.vy * DT; it.x += it.vx * DT; it.rot += it.spin * DT;
      if (it.x < 30 || it.x > W - 30) it.vx = -it.vx;
      var caught = false, who = -1, wd = 1e9;
      for (var q = 0; q < 2; q++) { // 둘 다 닿으면 더 가까운 쪽이 먹어요
        var o = s.pl[q];
        if (o.stun > 0) continue;
        var dx = it.x - o.x, dy = it.y - (o.y - 40);
        if (Math.abs(dx) < 60 && dy > -50 && dy < 34 && Math.abs(dx) < wd) { wd = Math.abs(dx); who = q; }
      }
      if (who >= 0) { catchIt(s, who, it); caught = true; }
      if (caught) { s.it.splice(i, 1); continue; }
      if (it.y > GROUND + 18) {
        if (!it.d.bad) { s.fx.push({ k: 'drop', x: it.x, y: GROUND + 14, t: 0, e: it.d.e }); }
        else s.fx.push({ k: 'puff', x: it.x, y: GROUND + 10, t: 0 });
        s.it.splice(i, 1);
      }
    }
    tickFx(s);
  }
  function movePl(s, p, inp) {
    var o = s.pl[p];
    o.munch = Math.max(0, o.munch - DT); o.dashCd = Math.max(0, o.dashCd - DT);
    if (o.stun > 0) { o.stun -= DT; o.vx *= 0.85; o.x += o.vx * DT; return; }
    var want = 0;
    var top = SPEED * (p === 1 ? 0.68 : 1.08); // 컴퓨터 상대는 조금 느려요 (보통 난이도)
    if (inp.tp) { var d = inp.tx - o.x; want = Math.abs(d) < 6 ? 0 : clamp(d * 9, -top, top); }
    else if (inp.dx) want = inp.dx * top;
    if (pressed(s, p, inp, 'a') && o.dashCd <= 0) { o.dash = 0.18; o.dashCd = 0.6; ev(s, 'jump'); s.fx.push({ k: 'dust', x: o.x, y: GROUND + 6, t: 0, dir: o.face }); }
    if (o.dash > 0) { o.dash -= DT; want = (want ? sign(want) : o.face) * DASH; }
    o.vx += (want - o.vx) * Math.min(1, DT * 14);
    o.x = clamp(o.x + o.vx * DT, 40, W - 40);
    if (Math.abs(o.vx) > 20) o.face = o.vx > 0 ? 1 : -1;
    o.run = Math.abs(o.vx) > 40 ? (o.run || 0) + DT * Math.abs(o.vx) / 60 : 0;
  }
  function catchIt(s, p, it) {
    var o = s.pl[p], d = it.d;
    if (d.bad) {
      o.sc = Math.max(0, o.sc + d.pts); o.combo = 0; o.stun = d.stun; o.vx = -o.face * 160;
      ev(s, d.k === 'poop' ? 'splat' : 'hit'); impact(s, it.x, it.y, 1.1, '#b07a4f');
      s.tx.push({ x: o.x, y: o.y - 110, t: 0, txt: (d.k === 'poop' ? '으악! ' : '아야! ') + d.pts, c: '#ff8a7a' });
      return;
    }
    o.combo++; o.best = Math.max(o.best, o.combo); o.got++;
    var mul = (o.combo >= 15 ? 3 : o.combo >= 6 ? 2 : 1) * (s.time <= FEVER ? 2 : 1);
    var pts = d.pts * mul;
    o.sc += pts; o.munch = 0.35;
    ev(s, d.gold ? 'power' : 'item'); if (o.combo === 6 || o.combo === 15) ev(s, 'pperf');
    impact(s, it.x, it.y, d.gold ? 1.4 : 0.7, d.gold ? '#ffe08a' : '#ffffff');
    for (var k = 0; k < (d.gold ? 10 : 4); k++) s.fx.push({ k: 'crumb', x: it.x, y: it.y, vx: (rnd(s) - 0.5) * 260, vy: -rnd(s) * 260, t: 0, c: d.gold ? '#ffd24a' : '#f3c27a' });
    s.tx.push({ x: o.x, y: o.y - 110, t: 0, txt: '+' + pts + (mul > 1 ? ' ×' + mul : ''), c: d.gold ? '#ffe08a' : '#ffffff' });
  }
  function tickFx(s) {
    for (var i = s.fx.length - 1; i >= 0; i--) { var f = s.fx[i]; f.t += DT; if (f.k === 'crumb') { f.vy += 700 * DT; f.x += f.vx * DT; f.y += f.vy * DT; } if (f.t > 0.7) s.fx.splice(i, 1); }
    for (var j = s.tx.length - 1; j >= 0; j--) { s.tx[j].t += DT; if (s.tx[j].t > (s.tx[j].big ? 1.6 : 0.9)) s.tx.splice(j, 1); }
  }
  // 컴퓨터: 닿을 수 있는 간식 중 점수/거리 좋은 쪽으로, 나쁜 건 피함
  function ai(s, p, mem) {
    var o = s.pl[p], inp = emptyInput(), lv = mem.lvl || 1;
    if (s.start > 0 || s.over > -2) return inp;
    var best = null, bv = -1e9;
    s.it.forEach(function (it) {
      var tt = (GROUND - 40 - it.y) / Math.max(60, it.vy); if (tt < 0.05) return;
      var fx = it.x + it.vx * tt, need = Math.abs(fx - o.x) / (SPEED * (0.75 + lv * 0.25));
      if (it.d.bad) return;
      var v = it.d.pts / (0.3 + tt) - (need > tt ? 40 : 0);
      if (v > bv) { bv = v; best = { x: fx, tt: tt }; }
    });
    var tx = best ? best.x : W / 2 + (p ? 120 : -120);
    s.it.forEach(function (it) { if (!it.d.bad) return; var tt = (GROUND - 40 - it.y) / Math.max(60, it.vy); if (tt > 0 && tt < 0.6 && Math.abs(it.x - tx) < 60) tx += (tx < it.x ? -1 : 1) * 90; });
    if (rnd(mem.r || (mem.r = { seed: 77 + p })) < 0.25 / lv) tx += (rnd(mem.r) - 0.5) * 120; // 사람처럼 조금 서툼
    inp.tp = true; inp.tx = clamp(tx, 40, W - 40);
    if (best && Math.abs(best.x - o.x) > 220 && best.tt < 0.7 && lv >= 1) { mem.an = (mem.an || 0) + 1; }
    inp.an = mem.an || 0;
    return inp;
  }
  function result(s) { return s.over > -2 && s.overT > 2.2 ? { winner: s.over } : null; }

  // ---------- 그리기 ----------
  function render(ctx, s, view) {
    var fever = s.time <= FEVER && s.over < -1 && s.start <= 0;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    if (fever) { g.addColorStop(0, '#ff9a6b'); g.addColorStop(1, '#ffd9a8'); } else { g.addColorStop(0, '#8fd3ff'); g.addColorStop(1, '#dff4ff'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 구름
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (var c = 0; c < 4; c++) { var cx = ((c * 280 + s.t * (12 + c * 4)) % (W + 200)) - 100, cy = 70 + c * 38; ctx.beginPath(); ctx.ellipse(cx, cy, 60, 20, 0, 0, 7); ctx.ellipse(cx + 34, cy - 12, 36, 20, 0, 0, 7); ctx.ellipse(cx - 30, cy - 6, 30, 16, 0, 0, 7); ctx.fill(); }
    // 땅 (잔디 + 귤밭 울타리)
    ctx.fillStyle = '#7ccf6a'; ctx.fillRect(0, GROUND + 20, W, H - GROUND);
    ctx.fillStyle = '#5fb653'; for (var x = 0; x < W; x += 24) { ctx.beginPath(); ctx.moveTo(x, GROUND + 22); ctx.lineTo(x + 6, GROUND + 10); ctx.lineTo(x + 12, GROUND + 22); ctx.fill(); }
    ctx.fillStyle = '#f2d7b0'; ctx.fillRect(0, GROUND + 52, W, 4);
    // 바닥에 떨어진 것
    s.fx.forEach(function (f) {
      var a = 1 - f.t / 0.7;
      if (f.k === 'drop') { ctx.globalAlpha = a; ctx.font = '26px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(f.e, f.x, f.y); ctx.globalAlpha = 1; }
      else if (f.k === 'puff' || f.k === 'dust') { ctx.fillStyle = 'rgba(255,255,255,' + a * 0.8 + ')'; for (var k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(f.x + (k - 1.5) * 14 * (1 + f.t * 2) - (f.dir || 0) * f.t * 40, f.y - f.t * 20, 9 * a + 3, 0, 7); ctx.fill(); } }
      else if (f.k === 'crumb') { ctx.fillStyle = f.c; ctx.globalAlpha = a; ctx.fillRect(f.x - 3, f.y - 3, 6, 6); ctx.globalAlpha = 1; }
    });
    // 떨어지는 간식
    s.it.forEach(function (it) {
      ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(Math.sin(it.rot) * 0.4);
      // 떨어질 자리 그림자
      if (it.d.gold) { ctx.fillStyle = 'rgba(255,230,120,' + (0.35 + 0.25 * Math.sin(s.t * 12)) + ')'; ctx.beginPath(); ctx.arc(0, 0, it.d.r + 10, 0, 7); ctx.fill(); }
      ctx.font = (it.d.r * 2) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(it.d.e, 0, 0);
      ctx.restore();
      ctx.fillStyle = it.d.bad ? 'rgba(120,40,20,0.18)' : 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.ellipse(it.x, GROUND + 20, Math.max(0.5, 18 * Math.min(1, it.y / GROUND)), 5, 0, 0, 7); ctx.fill();
    });
    // 선수
    for (var p = 0; p < 2; p++) {
      var o = s.pl[p], bob = o.run ? Math.abs(Math.sin(o.run * 2.4)) * 6 : 0, sq = o.munch > 0 ? Math.sin(o.munch / 0.35 * Math.PI) * 0.35 : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(o.x, GROUND + 20, 34, 8, 0, 0, 7); ctx.fill();
      drawChar(ctx, p, o.x, o.y - 26 - bob, 34, { noShadow: true, face: o.face, hurt: o.stun > 0, squash: sq, run: o.run > 0, happy: o.munch > 0 });
      if (o.stun > 0) for (var st = 0; st < 3; st++) { var an = s.t * 6 + st * 2.1; txt(ctx, '✦', o.x + Math.cos(an) * 30, o.y - 86 + Math.sin(an) * 8, 16, '#ffe08a'); }
      if (o.combo >= 3) txtOutline(ctx, o.combo + ' 콤보', o.x, o.y - 98, 16 + Math.min(10, o.combo), o.combo >= 15 ? '#ff7f60' : o.combo >= 6 ? '#ffd24a' : '#fff');
      if (view.me === p) txt(ctx, '▼ 나', o.x, o.y - 128, 13, '#3e4f86');
    }
    drawImpacts(ctx, s);
    s.tx.forEach(function (t) { var k = t.t / (t.big ? 1.6 : 0.9); ctx.globalAlpha = 1 - Math.max(0, k - 0.6) / 0.4; txtOutline(ctx, t.txt, t.x, t.y - k * (t.big ? 20 : 40), t.big ? 56 : 22, t.c); ctx.globalAlpha = 1; });
    var tl = Math.ceil(s.time);
    scoreHud(ctx, view, s.pl[0].sc, s.pl[1].sc, fever ? '간식 폭풍 ×2' : '');
    // 남은 시간: 크게 (10초부터 빨갛게 콩닥콩닥)
    if (s.start <= 0 && s.over < -1) {
      var hurry = s.time <= 10, beat = hurry ? 1 + Math.max(0, Math.sin((s.time % 1) * Math.PI)) * 0.18 : 1;
      ctx.save(); ctx.translate(W - 86, 52); ctx.scale(beat, beat);
      ctx.fillStyle = hurry ? 'rgba(255,90,70,0.92)' : 'rgba(20,28,50,0.6)'; ctx.beginPath(); ctx.arc(0, 0, 40, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (s.time / TIME)); ctx.stroke();
      txtOutline(ctx, String(tl), 0, -2, 38, '#fff'); txt(ctx, '초', 0, 26, 12, '#fff');
      ctx.restore();
    }
    if (s.start > 0) banner(ctx, s.start > 1.1 ? '간식 받기!' : '시작!', '끌어서 움직이고, 버튼으로 휙 달려요. 💩🌰는 피해요');
    if (s.over > -2 && s.overT > 0.8) banner(ctx, s.msg, '최고 콤보 ' + s.pl[0].best);
  }
  GAMES.push({
    id: 'treat', music: 'beach', name: '간식 받기', sub: '떨어지는 간식을 받아요', color: '#ff9a6b',
    controls: 'drag', mirror: false, labels: { a: '', b: '' }, dragOffset: 0, dashBtn: true,
    bands: ['#8fd3ff', '#7ccf6a'],
    shakeOn: { splat: 5, hit: 3, power: 3 }, calm: ['item'],
    help: '하늘에서 간식이 떨어져요. 화면을 끌면 우리 아이가 따라가고, 오른쪽 아래 휙! 버튼을 누르면 빠르게 달려요. 연달아 받으면 콤보로 점수가 두 배, 세 배가 되고, 마지막 15초는 간식 폭풍이라 점수가 두 배예요. 💩와 🌰는 맞으면 잠깐 어지러워요.',
    create: create, step: step, render: render, ai: ai, result: result
  });
})();
