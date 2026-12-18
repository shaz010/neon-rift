const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const play = (window.__PLAY = { ready: false, err: '', assets: {} });

const bg = new Image();
const gliderImg = new Image();
const levImg = new Image();
bg.src = '../assets/gt_bg_ocean.jpg';
gliderImg.src = '../assets/gt_glider.png';
levImg.src = '../assets/gt_leviathan.png';

let w = 390, h = 844;
function resize() {
  w = window.innerWidth;
  h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(w * dpr));
  canvas.height = Math.max(1, Math.floor(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
window.addEventListener('resize', resize);

const STORE = 'glass-tide';
let best = 0;
try { best = Number(localStorage.getItem(STORE) || 0) || 0; } catch (e) { best = 0; }

let AC = null;
function audio() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  try {
    if (!AC) AC = new Ctor();
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
}
function tone(freq, dur, gain, type) {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function noise(freq, dur, gain) {
  if (!AC) return;
  const n = Math.floor(AC.sampleRate * dur);
  const buf = AC.createBuffer(1, n, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = AC.createBufferSource();
  src.buffer = buf;
  const f = AC.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = AC.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(AC.destination);
  src.start();
}

const fingers = new Map();
const taps = [];
function down(id, x, y) {
  fingers.set(id, { id, x, y, sx: x, sy: y, t0: performance.now(), moved: 0 });
  audio();
}
function move(id, x, y) {
  const g = fingers.get(id);
  if (!g) return;
  g.moved += Math.hypot(x - g.x, y - g.y);
  g.x = x; g.y = y;
}
function up(id, x, y) {
  const g = fingers.get(id);
  if (!g) return;
  fingers.delete(id);
  if (x != null) { g.x = x; g.y = y; }
  g.age = (performance.now() - g.t0) / 1000;
  taps.push(g);
}
window.addEventListener('pointerdown', (e) => down('p' + e.pointerId, e.clientX, e.clientY));
window.addEventListener('pointermove', (e) => {
  if (!fingers.has('p' + e.pointerId)) return;
  move('p' + e.pointerId, e.clientX, e.clientY);
});
window.addEventListener('pointerup', (e) => up('p' + e.pointerId, e.clientX, e.clientY));
window.addEventListener('pointercancel', (e) => up('p' + e.pointerId, e.clientX, e.clientY));

function hitButton(x, y) {
  if (x == null) return null;
  for (const b of document.querySelectorAll('[data-press]')) {
    const r = b.getBoundingClientRect();
    if (r.width < 2) continue;
    if (x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12 && y <= r.bottom + 12) return b;
  }
  return null;
}

let player, foes, spray, mist, scroll, runT, score, combo, comboT, acted, started, over, won;
let fold, foldCool, shake, freeze, surge, spawnT, boss, bannerT, actShown;

function reset() {
  player = { x: w * 0.5, y: h * 0.72, vx: 0, vy: 0, bank: 0, hp: 8, max: 8, iframe: 0 };
  foes = [];
  spray = [];
  mist = [];
  scroll = 0;
  runT = 0;
  score = 0;
  combo = 0;
  comboT = 0;
  acted = false;
  started = false;
  over = false;
  won = false;
  fold = null;
  foldCool = 0;
  shake = 0;
  freeze = 0;
  surge = 0;
  spawnT = 0.2;
  boss = null;
  bannerT = 0;
  actShown = 0;
  document.body.className = '';
  for (let i = 0; i < 7; i++) spawnFoe(i);
  paintHud();
}

function actIndex() {
  if (runT < 28) return 0;
  if (runT < 56) return 1;
  if (runT < 82) return 2;
  return 3;
}

function spawnFoe(seed) {
  const act = actIndex();
  const kind = boss ? 'hunter' : act === 0 ? 'hunter' : act === 1 ? (seed % 2 ? 'flank' : 'hunter') : (seed % 3 === 0 ? 'flank' : 'hunter');
  const size = kind === 'flank' ? 0.72 : 0.9 + (seed % 3) * 0.08;
  foes.push({
    kind, size,
    x: 40 + Math.random() * (w - 80),
    y: 70 + Math.random() * (h * 0.38),
    vx: 0, vy: 40 + act * 12,
    hp: kind === 'flank' ? 1 : 2,
    rot: Math.PI,
    phase: Math.random() * 6,
    dead: false,
  });
}

function showBanner(text) {
  bannerT = 2.1;
  const el = document.getElementById('banner');
  el.textContent = text;
  el.classList.add('on');
}

function paintHud() {
  document.getElementById('hp').firstElementChild.style.width = Math.max(0, (player.hp / player.max) * 100) + '%';
  document.getElementById('combo').textContent = combo > 1 ? String(combo) : '0';
  document.getElementById('act').textContent = ['I', 'II', 'III', 'ELDER'][actIndex()];
  document.getElementById('best').textContent = best ? String(best) : '';
  if (boss) document.getElementById('bossbar').firstElementChild.style.width = Math.max(0, (boss.hp / boss.max) * 100) + '%';
}

function endRun(didWin) {
  if (over || won || !acted) return;
  if (didWin) won = true; else over = true;
  if (score > best) {
    best = score;
    try { localStorage.setItem(STORE, String(best)); } catch (e) { /* ignore */ }
  }
  document.body.classList.add(didWin ? 'won' : 'over');
  document.getElementById('endscore').textContent = String(score);
  document.getElementById('endbest').textContent = best ? 'BEST ' + best : '';
  paintHud();
}

function hurt() {
  if (!acted || !started || runT < 1.3 || player.iframe > 0 || over || won) return;
  player.iframe = 1.15;
  player.hp -= 1;
  shake = 8;
  combo = 0;
  tone(90, 0.16, 0.05, 'sine');
  noise(180, 0.12, 0.045);
  paintHud();
  if (player.hp <= 0) endRun(false);
}

function burst(x, y, n, gold) {
  for (let i = 0; i < n; i++) {
    if (spray.length > 120) break;
    const a = Math.random() * Math.PI * 2;
    const s = 40 + Math.random() * 160;
    spray.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.45, age: 0, gold });
  }
}

function beginFold(x1, y1, x2, y2) {
  if (foldCool > 0 || fold) return;
  fold = { x1, y1, x2, y2, t: 0, clapped: false };
  foldCool = 0.85;
  tone(240, 0.12, 0.03, 'triangle');
}

function clap() {
  if (!fold || fold.clapped) return;
  fold.clapped = true;
  freeze = 0.08;
  shake = 10;
  surge = 1.4;
  noise(420, 0.16, 0.05);
  tone(160, 0.18, 0.04, 'sine');
  const x1 = fold.x1, y1 = fold.y1, x2 = fold.x2, y2 = fold.y2;
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  let caught = 0;
  const hit = (e) => {
    const t = Math.max(0, Math.min(1, ((e.x - x1) * dx + (e.y - y1) * dy) / (len * len)));
    const px = x1 + dx * t, py = y1 + dy * t;
    return Math.hypot(e.x - px, e.y - py) < 110 + e.size * 24;
  };
  for (const e of foes) {
    if (e.dead || !hit(e)) continue;
    e.dead = true;
    caught += 1;
    combo += 1;
    comboT = 1.6;
    score += 40 * Math.max(1, combo);
    burst(e.x, e.y, 10, true);
  }
  if (boss && !boss.dead && hit(boss)) {
    boss.hp -= 18 + combo * 2;
    combo += 1;
    comboT = 1.6;
    score += 80;
    burst(boss.x, boss.y, 16, true);
    if (boss.hp <= 0) { boss.dead = true; endRun(true); }
  }
  if (caught) score += caught * caught * 25;
  for (let i = 0; i < 18; i++) mist.push({ x: (x1 + x2) / 2 + (Math.random() - 0.5) * 80, y: (y1 + y2) / 2, life: 0.7, age: 0 });
  paintHud();
}

function begin() {
  if (started) return;
  started = true;
  acted = true;
  document.body.classList.add('play');
}

function update(dt) {
  if (!started || over || won) return;
  runT += dt;
  const act = actIndex();
  if (act !== actShown) {
    actShown = act;
    showBanner(['GLASS TIDE', 'CROSSCURRENT', 'GILDED SHEAR', 'ELDER LEVIATHAN'][act]);
  }
  if (act === 3 && !boss) {
    boss = { x: w * 0.5, y: h * 0.22, hp: 160, max: 160, size: 2.3, rot: Math.PI, dead: false, phase: 0 };
    document.body.classList.add('boss');
    tone(70, 0.4, 0.05, 'sine');
  }

  const f = [...fingers.values()][0];
  if (f && !hitButton(f.sx, f.sy)) {
    begin();
    const held = (performance.now() - f.t0) / 1000;
    const dist = Math.hypot(f.x - f.sx, f.y - f.sy);
    if (held < 0.55 && dist > 100 && f.moved > 100) beginFold(f.sx, f.sy, f.x, f.y);
    else {
      player.x += (f.x - player.x) * Math.min(1, dt * 8);
      player.y += (f.y - player.y) * Math.min(1, dt * 6);
    }
  }
  player.x = Math.max(36, Math.min(w - 36, player.x));
  player.y = Math.max(h * 0.42, Math.min(h - 70, player.y));
  player.bank += ((f ? (f.x - player.x) * 0.01 : 0) - player.bank) * Math.min(1, dt * 8);

  scroll += (70 + surge * 90 + act * 8) * dt;
  surge = Math.max(0, surge - dt);
  foldCool = Math.max(0, foldCool - dt);
  if (fold) {
    fold.t += dt;
    if (fold.t > 0.22 && !fold.clapped) clap();
    if (fold.t > 0.62) fold = null;
  }

  spawnT -= dt;
  if (spawnT <= 0 && foes.filter((e) => !e.dead).length < 8 + act * 2) {
    spawnT = Math.max(0.35, 0.7 - act * 0.08);
    spawnFoe(Math.floor(runT * 3));
  }

  for (const e of foes) {
    if (e.dead) continue;
    e.phase += dt;
    if (e.kind === 'flank') {
      e.x += Math.sin(e.phase * 2.2) * 90 * dt;
      e.y += (55 + act * 10) * dt;
    } else {
      e.x += (player.x - e.x) * dt * 0.55;
      e.y += (48 + act * 14) * dt;
    }
    for (const o of foes) {
      if (o === e || o.dead) continue;
      const sx = e.x - o.x, sy = e.y - o.y;
      const sd = Math.hypot(sx, sy);
      if (sd > 0 && sd < 54) { e.x += (sx / sd) * 40 * dt; e.y += (sy / sd) * 28 * dt; }
    }
    e.rot = Math.atan2(player.y - e.y, player.x - e.x) + Math.PI / 2;
    if (e.y > h + 80) e.dead = true;
    if (!acted || runT < 1.3) {
      if (Math.hypot(e.x - player.x, e.y - player.y) < 70) e.y -= 40 * dt;
    } else if (Math.hypot(e.x - player.x, e.y - player.y) < 34 + e.size * 16) hurt();
  }
  for (let i = foes.length - 1; i >= 0; i--) if (foes[i].dead) foes.splice(i, 1);

  if (boss && !boss.dead) {
    boss.phase += dt;
    boss.x += (player.x - boss.x) * dt * 0.35;
    boss.y = h * 0.2 + Math.sin(boss.phase * 0.8) * 24;
    boss.rot = Math.atan2(player.y - boss.y, player.x - boss.x) + Math.PI / 2;
    if (Math.hypot(boss.x - player.x, boss.y - player.y) < 70) hurt();
  }

  for (const p of spray) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  for (let i = spray.length - 1; i >= 0; i--) if (spray[i].age > spray[i].life) spray.splice(i, 1);
  for (const m of mist) m.age += dt;
  for (let i = mist.length - 1; i >= 0; i--) if (mist[i].age > mist[i].life) mist.splice(i, 1);

  if (Math.random() < 0.6) {
    spray.push({ x: player.x + (Math.random() - 0.5) * 16, y: player.y + 28, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 40, life: 0.4, age: 0, gold: Math.random() < 0.35 });
  }

  comboT = Math.max(0, comboT - dt);
  if (comboT <= 0) combo = 0;
  player.iframe = Math.max(0, player.iframe - dt);
  shake = Math.max(0, shake - dt * 18);
  bannerT = Math.max(0, bannerT - dt);
  if (bannerT <= 0) document.getElementById('banner').classList.remove('on');
  score += dt * 4;
  paintHud();

  const target = boss && !boss.dead ? boss : foes.find((e) => !e.dead);
  play.px = player.x;
  play.py = player.y;
  play.hintX = target ? target.x : player.x;
  play.hintY = target ? Math.min(h - 40, target.y + 40) : player.y;
  play.swipeX1 = 28;
  play.swipeY1 = h * 0.55;
  play.swipeX2 = w - 28;
  play.swipeY2 = h * 0.42;
}

function drawOcean(ox, oy) {
  if (!bg.naturalWidth) return;
  const scale = Math.max(w / bg.naturalWidth, h / bg.naturalHeight) * 1.08;
  const dw = bg.naturalWidth * scale;
  const dh = bg.naturalHeight * scale;
  const y = ((scroll * 0.35) % (dh * 2));
  const x = (w - dw) / 2 + ox;
  ctx.drawImage(bg, x, -y + oy, dw, dh);
  ctx.save();
  ctx.translate(0, -y + dh * 2 + oy);
  ctx.scale(1, -1);
  ctx.drawImage(bg, x, 0, dw, dh);
  ctx.restore();
  ctx.drawImage(bg, x, -y + dh * 2 + oy, dw, dh);
}

function drawSprite(img, x, y, rot, scale, alpha) {
  if (!img.naturalWidth) return;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.shadowColor = 'rgba(20, 40, 50, 0.45)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.6);
  drawOcean(0, 0);
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.globalCompositeOperation = 'screen';
  drawOcean(Math.sin(runT * 0.7) * 10, Math.cos(runT * 0.5) * 8);
  ctx.restore();

  if (fold) {
    const k = Math.sin(Math.min(1, fold.t / 0.62) * Math.PI);
    const ang = Math.atan2(fold.y2 - fold.y1, fold.x2 - fold.x1);
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const span = Math.hypot(w, h) * 1.4;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(fold.x1 - dx * span, fold.y1 - dy * span);
      ctx.lineTo(fold.x2 + dx * span, fold.y2 + dy * span);
      ctx.lineTo(fold.x2 + dx * span + nx * side * span, fold.y2 + dy * span + ny * side * span);
      ctx.lineTo(fold.x1 - dx * span + nx * side * span, fold.y1 - dy * span + ny * side * span);
      ctx.closePath();
      ctx.clip();
      ctx.translate(-nx * side * k * 78, -ny * side * k * 78);
      ctx.translate((fold.x1 + fold.x2) / 2, (fold.y1 + fold.y2) / 2);
      ctx.rotate(side * k * 0.08);
      ctx.translate(-(fold.x1 + fold.x2) / 2, -(fold.y1 + fold.y2) / 2);
      ctx.globalAlpha = 0.72;
      drawOcean(0, 0);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(232, 196, 120, ' + (0.35 + k * 0.5) + ')';
    ctx.lineWidth = 3 + k * 8;
    ctx.shadowColor = 'rgba(80, 190, 180, 0.55)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(fold.x1, fold.y1);
    ctx.lineTo(fold.x2, fold.y2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  for (const e of foes) drawSprite(levImg, e.x, e.y, e.rot, 0.22 * e.size);
  if (boss && !boss.dead) drawSprite(levImg, boss.x, boss.y, boss.rot, 0.42);

  for (const p of spray) {
    ctx.globalAlpha = Math.max(0, 0.7 * (1 - p.age / p.life));
    ctx.fillStyle = p.gold ? '#e7c98a' : '#7ed0c8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.gold ? 2.4 : 2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const m of mist) {
    ctx.globalAlpha = Math.max(0, 0.28 * (1 - m.age / m.life));
    ctx.fillStyle = '#e7c98a';
    ctx.beginPath();
    ctx.arc(m.x, m.y - m.age * 30, 16 + m.age * 20, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.28;
  drawSprite(gliderImg, player.x, player.y, player.bank, 0.2, 0.5);
  ctx.restore();
  drawSprite(gliderImg, player.x, player.y, player.bank, player.iframe > 0 ? 0.16 : 0.18);
  ctx.restore();
}

function assetsReady() {
  return bg.naturalWidth > 0 && gliderImg.naturalWidth > 0 && levImg.naturalWidth > 0;
}

let last = performance.now();
function frame(now) {
  const raw = Math.min(0.033, (now - last) / 1000);
  last = now;
  let dt = raw;
  if (freeze > 0) { dt *= 0.35; freeze -= raw; }
  try {
    for (const t of taps.splice(0)) {
      const b = hitButton(t.x, t.y);
      if (b && b.dataset.press === 'restart') reset();
      else if (!started) begin();
      else if (t.moved > 110 && t.age < 0.4) beginFold(t.sx, t.sy, t.x, t.y);
    }
    if (started && !over && !won) update(dt);
    else {
      scroll += dt * 18;
      play.px = player.x; play.py = player.y;
      play.hintX = player.x; play.hintY = player.y - 80;
    }
    draw();
    play.assets = {
      bg: bg.naturalWidth, glider: gliderImg.naturalWidth, lev: levImg.naturalWidth,
    };
    Object.assign(play, {
      ready: assetsReady(), started, acted, over, won, hp: player.hp, score: Math.round(score),
      combo, act: actIndex(), boss: !!(boss && !boss.dead), bossHp: boss ? boss.hp : 0,
      count: foes.filter((e) => !e.dead).length, runT, fold: !!fold, err: play.err || '',
      px: player.x, py: player.y,
    });
  } catch (err) {
    play.err = String(err && err.stack || err);
    play.ready = true;
    if (!play._log) { console.error(play.err); play._log = true; }
  }
  requestAnimationFrame(frame);
}
reset();
requestAnimationFrame(frame);
