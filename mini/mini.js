'use strict';
// 몽글펫 미니게임: 협재오락실 게임 엔진을 혼자 하기(컴퓨터와 대결)로 돌리고, 우리 아이를 주인공으로 그려요.
// 부모 화면(몽글펫)과 postMessage로 이야기해요: init(그림·이름) → 시작 허락(start/deny) → done(결과) → paid(받은 코인)
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage'), cv = $('cv'), ctx = cv.getContext('2d');
  var q = new URLSearchParams(location.search), gid = q.get('g') || 'treat';
  if (gid === 'run') { location.replace('run.html' + location.search); return; } // 몽글런 is a 3D page of its own
  var G = GAMES.filter(function (g) { return g.id === gid; })[0] || GAMES[0];
  var LVL = { lvl: 1, delay: 3 }; // 보통
  var s = null, running = false, acc = 0, last = 0, aiMem = {}, aiQ = [], scale = 1, offX = 0, offY = 0, dpr = 1;
  var parentWin = window.parent !== window ? window.parent : null;
  function send(m) { if (parentWin) parentWin.postMessage(Object.assign({ mongleMini: 1 }, m), location.origin); }

  // ---------- 우리 아이 그림 ----------
  var PET = [null, null]; // [{ idle, happy, walk:[...] } as Image objects]
  function loadSet(sp) {
    if (!sp) return null;
    var o = { walk: [] }, mk = function (u) { var im = new Image(); im.src = u; return im; };
    if (sp.idle) o.idle = mk(sp.idle); if (sp.happy) o.happy = mk(sp.happy); if (sp.sit) o.sit = mk(sp.sit);
    (sp.walk || []).forEach(function (u) { o.walk.push(mk(u)); });
    return o;
  }
  var baseDraw = drawChar;
  drawChar = function (ctx2, who, x, y, r, o) { // eslint-disable-line no-global-assign
    o = o || {};
    var set = o.char == null ? PET[who] : null;
    if (!set || !set.idle || !set.idle.complete || !set.idle.naturalWidth) { baseDraw(ctx2, who, x, y, r, o.char != null ? o : Object.assign({}, o, { char: CHAR_IDX[who] || 0 })); return; }
    var im = set.idle, t = performance.now() / 1000;
    if (o.run && set.walk.length) im = set.walk[Math.floor(t * 9) % set.walk.length];
    else if (o.happy && set.happy) im = set.happy;
    if (!im.complete || !im.naturalWidth) im = set.idle;
    var sz = r * 2.9, face = o.face || 1, sq = o.squash || 0;
    ctx2.save(); ctx2.translate(x, y - r * 0.1);
    if (o.alpha != null) ctx2.globalAlpha = o.alpha;
    if (o.hurt) ctx2.globalAlpha *= (Math.floor(t * 14) % 2 ? 0.45 : 1);
    if (!o.noShadow) { ctx2.fillStyle = 'rgba(0,0,0,0.16)'; ctx2.beginPath(); ctx2.ellipse(0, r * 0.98, r * 0.78, r * 0.16, 0, 0, Math.PI * 2); ctx2.fill(); }
    ctx2.scale(face * (1 + sq * 0.25), 1 - sq * 0.25);
    ctx2.imageSmoothingEnabled = true;
    ctx2.drawImage(im, -sz / 2, -sz / 2, sz, sz);
    ctx2.restore();
  };
  // 비행대: 비행기 위에 우리 아이가 앉아 조종해요
  window.PET_PILOT = function (ctx2, p, x, y) { if (PET[p]) drawChar(ctx2, p, x, y - 4, 13, { noShadow: true, happy: true }); };
  var CHAR_IDX = [2, 0]; // drawn with the arcade's own look until our pet's picture is ready
  function setNames(name, rivalName, cat) {
    CHAR_IDX = [cat ? 3 : 2, 0];
    var mine = Object.assign({}, CHARS[cat ? 3 : 2], { name: name || '우리 아이' });
    var rv = Object.assign({}, CHARS[0], rivalName ? { name: rivalName } : {});
    CHAR[0] = mine; CHAR[1] = rv;
  }

  // ---------- 화면 (세로 폰이면 옆으로 돌려 그림) ----------
  function layout() {
    var portrait = innerHeight > innerWidth;
    stage.classList.toggle('rot', portrait);
    resize();
  }
  function resize() {
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    var w = cv.clientWidth, h = cv.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    scale = Math.min(w / W, h / H); offX = (w - W * scale) / 2; offY = (h - H * scale) * 0.22;
    Input.relayout();
  }
  addEventListener('resize', layout);

  // ---------- 타격감 (협재오락실과 같게) ----------
  var BUZZ = { shot: [30, 20, 60], boom: 34, goal: [20, 30, 40], score: 18, lose: [40, 30, 60], spike: 22, hit: 10, pperf: [14, 12, 22], splat: 16, wall: 6, item: 12, pop: 8, coin: 10, power: [15, 20, 15], win: [30, 40, 30, 40, 80] }, appShake = 0;
  var STOP = { shot: 9, spike: 5, boom: 4, goal: 7, lose: 8, splat: 3, hit: 2, score: 3, pperf: 4 };
  var FLASH = { shot: 0.5, spike: 0.18, boom: 0.28, goal: 0.35, lose: 0.32, win: 0.4, power: 0.15, pperf: 0.12 };
  var PUNCH = { shot: 0.06, spike: 0.035, boom: 0.03, goal: 0.045, lose: 0.04, win: 0.03, pperf: 0.022 };
  var LINES = { shot: 0.8, spike: 0.35, goal: 0.55, win: 0.7, lose: 0.45, boom: 0.3, power: 0.3 };
  var SHAKE0 = { shot: 9, boom: 6, goal: 7, spike: 4, lose: 8, splat: 3, hit: 1.5, garbage: 4, pperf: 2.5 };
  var hitStop = 0, stopCd = 0, flashA = 0, flashC = '255,255,255', punch = 0, linesT = 0;
  function playEv(st) {
    if (!st.ev || !st.ev.length) return;
    st.ev.forEach(function (e) {
      SFX.play(e);
      var sh = G.shakeOn && G.shakeOn[e] != null ? G.shakeOn[e] : SHAKE0[e];
      if (sh) appShake = Math.max(appShake, sh);
      if (BUZZ[e] && navigator.vibrate) { try { navigator.vibrate(BUZZ[e]); } catch (er) { } }
      if (G.calm && G.calm.indexOf(e) >= 0) return;
      if (STOP[e] && (STOP[e] >= 6 || stopCd <= 0)) { hitStop = Math.max(hitStop, STOP[e]); stopCd = 0.35; }
      if (FLASH[e] && FLASH[e] >= flashA) { flashA = FLASH[e]; flashC = e === 'lose' ? '255,90,90' : e === 'goal' || e === 'win' ? '255,236,170' : '255,255,255'; }
      if (PUNCH[e]) punch = Math.max(punch, PUNCH[e]);
      if (LINES[e]) linesT = Math.max(linesT, LINES[e]);
    });
    st.ev = [];
  }
  function drawFx(c, w, h) {
    if (flashA > 0.01) { c.fillStyle = 'rgba(' + flashC + ',' + flashA + ')'; c.fillRect(0, 0, w, h); }
    if (linesT > 0) {
      var a = Math.min(1, linesT * 2.5), cx = w / 2, cy = h / 2, R = Math.sqrt(cx * cx + cy * cy), n = 36, seed = Math.floor(performance.now() / 50);
      c.fillStyle = 'rgba(255,255,255,' + 0.55 * a + ')';
      for (var i = 0; i < n; i++) {
        var an = i / n * Math.PI * 2 + ((seed * 7 + i * 13) % 10) * 0.012, inner = R * (0.62 + ((seed + i * 5) % 7) * 0.035), wd = 0.012 + ((i * 3 + seed) % 4) * 0.006;
        c.beginPath(); c.moveTo(cx + Math.cos(an - wd) * R * 1.1, cy + Math.sin(an - wd) * R * 1.1); c.lineTo(cx + Math.cos(an) * inner, cy + Math.sin(an) * inner); c.lineTo(cx + Math.cos(an + wd) * R * 1.1, cy + Math.sin(an + wd) * R * 1.1); c.fill();
      }
    }
  }

  // ---------- 판 돌리기 ----------
  function aiInput() { aiQ.push(G.ai(s, 1, aiMem)); return aiQ.length > LVL.delay ? aiQ.shift() : aiQ[0]; }
  function startMatch() {
    s = G.create((Math.random() * 1e9) | 0, { lvl: LVL.lvl, noCont: true });
    aiMem = { lvl: LVL.lvl }; aiQ = [];
    Input.setup(cv, G, [{ p: 0, side: 'all' }], function (x, y) { return { x: (x - offX) / scale, y: (y - offY) / scale }; }, null);
    layout();
    $('intro').classList.remove('on'); $('result').classList.remove('on');
    running = true; last = performance.now(); acc = 0;
    SFX.init(); SFX.play('go');
    if (typeof MUSIC !== 'undefined') MUSIC.play(G.music || 'beach');
  }
  var dashN = 0, dashDown = false;
  function myInput() { var i = Object.assign({}, Input.get(0) || emptyInput()); if (G.dashBtn) { i.an = (i.an || 0) + dashN; i.a = i.a || dashDown; } return i; }
  function tick() {
    if (hitStop > 0) { hitStop--; return; }
    G.step(s, [myInput(), aiInput()]); playEv(s);
    var r = G.result(s); if (r) endMatch(r);
  }
  function raw() { // 이번 판에서 번 것 (코인 계산은 몽글펫이 해요)
    if (G.id === 'bread') return { money: s.sh[0].money, served: s.sh[0].served };
    if (G.id === 'race') return { coins: s.pl[0].coins, fin: s.pl[0].fin ? 1 : 0 };
    if (G.id === 'sky') return { score: s.pl[0].sc || 0, stage: s.stage, cleared: s.cleared ? 1 : 0 };
    return { score: s.pl[0].sc, best: s.pl[0].best };
  }
  function endMatch(r) {
    if (!running) return;
    running = false;
    if (typeof MUSIC !== 'undefined') MUSIC.stop();
    var win = r.winner === 0;
    $('resTitle').textContent = r.label ? r.label : r.winner < 0 ? '무승부!' : win ? '이겼어요! 🎉' : '아쉽게 졌어요';
    $('resSub').textContent = r.label ? (s.why || '') : win ? (CHAR[0].name + ' 최고!') : '한 판 더 해 볼까요?';
    $('resCoins').innerHTML = '<small>코인 계산 중…</small>';
    $('result').classList.add('on');
    send({ t: 'done', g: G.id, win: win, raw: raw() });
    setTimeout(function () { if ($('resCoins').textContent === '코인 계산 중…') $('resCoins').innerHTML = '<small>이번 판은 코인 없이 놀았어요</small>'; }, 2500);
  }
  function draw() {
    if (!s) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, cv.width, cv.height);
    appShake = Math.max(0, appShake - 0.6);
    flashA *= 0.82; punch *= 0.8; stopCd -= 1 / 60; linesT = Math.max(0, linesT - 1 / 60);
    var shx = appShake ? Math.sin(performance.now() * 0.09) * appShake * dpr : 0, shy = appShake ? Math.cos(performance.now() * 0.07) * appShake * 0.6 * dpr : 0;
    if (G.bands) { ctx.fillStyle = G.bands[0]; ctx.fillRect(0, 0, cv.width, cv.height / 2); ctx.fillStyle = G.bands[1]; ctx.fillRect(0, cv.height / 2, cv.width, cv.height / 2); }
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX + shx, dpr * offY + shy);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (punch > 0.002) { ctx.translate(W / 2, H / 2); ctx.scale(1 + punch, 1 + punch); ctx.translate(-W / 2, -H / 2); }
    G.render(ctx, s, { me: 0, mirror: false, swap: false });
    ctx.restore();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFx(ctx, cv.width / dpr, cv.height / dpr);
    Input.draw(ctx);
  }
  function loop(ts) {
    requestAnimationFrame(loop);
    if (running) {
      acc += Math.min(0.1, (ts - last) / 1000); last = ts;
      var n = 0;
      while (acc >= DT && n < 6) { tick(); acc -= DT; n++; if (!running) break; }
    } else last = ts;
    draw();
  }
  document.addEventListener('visibilitychange', function () { last = performance.now(); acc = 0; if (document.hidden && typeof MUSIC !== 'undefined') MUSIC.stop(); });

  // big dash button (간식 받기): an HTML button so it is always easy to see and press
  if (G.dashBtn) {
    var db = document.createElement('button'); db.className = 'dash'; db.innerHTML = '<b>휙!</b><small>달리기</small>'; stage.appendChild(db);
    var press = function (e) { e.preventDefault(); e.stopPropagation(); dashN++; dashDown = true; db.classList.add('on'); if (navigator.vibrate) navigator.vibrate(14); SFX.play('btn'); };
    var rel = function (e) { e.preventDefault(); dashDown = false; db.classList.remove('on'); };
    db.addEventListener('pointerdown', press); db.addEventListener('pointerup', rel); db.addEventListener('pointercancel', rel); db.addEventListener('pointerleave', rel);
  }
  // ---------- 처음 화면 ----------
  var allowed = false;
  $('inName').textContent = G.name; $('inSub').textContent = G.sub; $('inHelp').textContent = G.help;
  $('inPay').textContent = '몽글펫과 이어지는 중…';
  $('inGo').onclick = function () { SFX.init(); SFX.play('btn'); if (!parentWin) { startMatch(); return; } send({ t: 'ask' }); };
  $('inBack').onclick = function () { send({ t: 'close' }); };
  $('resHome').onclick = function () { send({ t: 'close' }); };
  $('resAgain').onclick = function () { SFX.play('btn'); send({ t: 'ask' }); };
  $('quit').onclick = function () { if (running && !confirm('이번 판을 그만할까요? 코인은 받지 못해요')) return; running = false; if (typeof MUSIC !== 'undefined') MUSIC.stop(); send({ t: 'close' }); };
  window.__miniBack = function () { $('quit').onclick(); return true; };
  addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || !e.data.mongleParent) return;
    var d = e.data;
    if (d.t === 'init') {
      PET[0] = loadSet(d.sprites); PET[1] = loadSet(d.rival);
      setNames(d.name, d.rivalName, d.cat);
      $('inPay').textContent = d.pay || '';
      draw();
    } else if (d.t === 'start') { $('result').classList.remove('on'); startMatch(); }
    else if (d.t === 'deny') { var b = $('result').classList.contains('on') ? $('resAgain') : $('inGo'); b.classList.add('off'); setTimeout(function () { b.classList.remove('off'); }, 600); $('result').classList.contains('on') ? ($('resSub').textContent = d.why) : ($('inPay').textContent = d.why); }
    else if (d.t === 'paid') { $('resCoins').innerHTML = (d.coins > 0 ? '+' + d.coins + ' 코인' : '') + '<small>' + (d.note || '') + '</small>'; }
  });
  // 미리보기: 컴퓨터끼리 잠깐 돌린 화면을 뒤에 깔아 둠
  s = G.create(7, { lvl: 1 }); (function () { var m = [{ lvl: 1 }, { lvl: 1 }]; for (var i = 0; i < 160; i++) { G.step(s, [G.ai(s, 0, m[0]), G.ai(s, 1, m[1])]); s.ev = []; } })();
  setNames('우리 아이', null, false);
  Input.setup(cv, G, [{ p: 0, side: 'all' }], function (x, y) { return { x: (x - offX) / scale, y: (y - offY) / scale }; }, null);
  Input.bind(cv);
  layout();
  requestAnimationFrame(loop);
  send({ t: 'ready' });
})();
