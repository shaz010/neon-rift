const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const play = (window.__PLAY = { ready: false, err: '', assets: {} });

const bg = new Image();
const kiteImg = new Image();
const headImg = new Image();
bg.src = '../assets/st_bg_clouds.jpg';
kiteImg.src = '../assets/st_kite.png';
headImg.src = '../assets/st_serpent_head.png';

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

const STORE = 'silk-thunder';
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
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.012);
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
  fingers.set(id, { id, x, y, sx: x, sy: y, t0: performance.now() });
  audio();
}
function move(id, x, y) {
  const g = fingers.get(id);
  if (!g) return;
  g.x = x; g.y = y;
}
function up(id, x, y) {
  const g = fingers.get(id);
  if (!g) return;
  fingers.delete(id);
  if (x != null) { g.x = x; g.y = y; }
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

let player, serpents, trail, shards, scroll, runT, score, combo, comboT;
let acted, started, over, won, shake, freeze, slow, spawnT, boss, bannerT, actShown, snapCool, lag;

function reset() {
  player = { x: w * 0.5, y: h * 0.68, bank: 0, hp: 32, max: 32, iframe: 0, face: -Math.PI / 2 };
  serpents = [];
  trail = [];
  shards = [];
  scroll = 0;
  runT = 0;
  score = 0;
  combo = 0;
  comboT = 0;
  acted = false;
  started = false;
  over = false;
  won = false;
  shake = 0;
  freeze = 0;
  slow = 0;
  spawnT = 0.2;
  boss = null;
  bannerT = 0;
  actShown = 0;
  snapCool = 0;
  lag = [];
  document.body.className = '';
  for (let i = 0; i < 4; i++) spawnSerpent(i);
  paintHud();
}

function actIndex() {
  if (runT < 28) return 0;
  if (runT < 56) return 1;
  if (runT < 82) return 2;
  return 3;
}

function spawnSerpent(seed) {
  const act = actIndex();
  const segs = [];
  const x = 50 + Math.random() * (w - 100);
  const y = 80 + Math.random() * (h * 0.35);
  for (let i = 0; i < 8 + act; i++) segs.push({ x, y: y + i * 16 });
  serpents.push({
    segs, hp: 1, phase: seed + Math.random() * 4, speed: 18 + act * 4,
    dead: false, boss: false,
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
  document.getElementById('act').textContent = ['I', 'II', 'III', 'COLOSSUS'][actIndex()];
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
  player.iframe = 1.35;
  player.hp -= 1;
  shake = 8;
  combo = 0;
  tone(100, 0.14, 0.045, 'sine');
  noise(200, 0.1, 0.04);
  paintHud();
  if (player.hp <= 0) endRun(false);
}

function cross(ax, ay, bx, by, cx, cy, dx, dy) {
  const den = (ax - bx) * (cy - dy) - (ay - by) * (cx - dx);
  if (Math.abs(den) < 0.0001) return null;
  const t = ((ax - cx) * (cy - dy) - (ay - cy) * (cx - dx)) / den;
  const u = -((ax - bx) * (ay - cy) - (ay - by) * (ax - cx)) / den;
  if (t <= 0.02 || t >= 0.98 || u <= 0.02 || u >= 0.98) return null;
  return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t };
}

function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const yi = poly[i].y, yj = poly[j].y, xi = poly[i].x, xj = poly[j].x;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 0.0001) + xi) hit = !hit;
  }
  return hit;
}

function trySnap() {
  if (snapCool > 0 || trail.length < 16) return;
  const n = trail.length;
  const tip = trail[n - 1];
  for (let i = 0; i < n - 12; i++) {
    const near = Math.hypot(trail[i].x - tip.x, trail[i].y - tip.y) < 38;
    for (let j = i + 8; j < n - 1; j++) {
      const hit = near && j === n - 2 ? tip : cross(trail[i].x, trail[i].y, trail[i + 1].x, trail[i + 1].y, trail[j].x, trail[j].y, trail[j + 1].x, trail[j + 1].y);
      if (!hit) continue;
      const poly = trail.slice(i, j + 1);
      if (poly.length < 8) continue;
      let caught = 0;
      for (const s of serpents) {
        if (s.dead) continue;
        const head = s.segs[0];
        if (!inside(poly, head.x, head.y)) continue;
        s.dead = true;
        caught += 1;
        combo += 1;
        comboT = 1.7;
        score += 50 * Math.max(1, combo);
        for (let k = 0; k < 8; k++) shards.push({ x: head.x, y: head.y, vx: (Math.random() - 0.5) * 180, vy: (Math.random() - 0.5) * 180, rot: Math.random() * 6, life: 0.55, age: 0, scale: 0.05 + Math.random() * 0.04 });
      }
      if (boss && !boss.dead && inside(poly, boss.segs[0].x, boss.segs[0].y)) {
        boss.hp -= 22 + combo * 2;
        combo += 1;
        comboT = 1.7;
        score += 90;
        caught += 1;
        if (boss.hp <= 0) { boss.dead = true; endRun(true); }
      }
      if (!caught) continue;
      snapLoop();
      return;
    }
  }
  const target = boss && !boss.dead ? boss : serpents.find((s) => !s.dead);
  if (target && trail.length > 24) {
    const head = target.segs[0];
    let wind = 0;
    let near = 0;
    for (let i = 1; i < trail.length; i++) {
      const a0 = Math.atan2(trail[i - 1].y - head.y, trail[i - 1].x - head.x);
      const a1 = Math.atan2(trail[i].y - head.y, trail[i].x - head.x);
      let d = a1 - a0;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      wind += d;
      if (Math.hypot(trail[i].x - head.x, trail[i].y - head.y) < 120) near += 1;
    }
    if (Math.abs(wind) > 5.4 && near > 16) {
      if (target === boss) {
        boss.hp -= 24;
        combo += 1;
        comboT = 1.7;
        score += 90;
        if (boss.hp <= 0) { boss.dead = true; endRun(true); }
      } else {
        target.dead = true;
        combo += 1;
        comboT = 1.7;
        score += 50 * Math.max(1, combo);
      }
      snapLoop();
    }
  }
}

function snapLoop() {
  snapCool = 0.45;
  freeze = 0.09;
      slow = 0.16;
  shake = 9;
  noise(680, 0.14, 0.045);
  tone(320, 0.12, 0.035, 'triangle');
  trail = trail.slice(-6);
  paintHud();
}

function begin() {
  if (started) return;
  started = true;
  acted = true;
  document.body.classList.add('play');
}

function follow(segs, tx, ty, speed, dt) {
  const head = segs[0];
  const dx = tx - head.x, dy = ty - head.y;
  const d = Math.hypot(dx, dy) || 1;
  head.x += (dx / d) * speed * dt;
  head.y += (dy / d) * speed * dt;
  head.rot = Math.atan2(dy, dx) + Math.PI / 2;
  for (let i = 1; i < segs.length; i++) {
    const prev = segs[i - 1];
    const cur = segs[i];
    const vx = prev.x - cur.x, vy = prev.y - cur.y;
    const dist = Math.hypot(vx, vy) || 1;
    const gap = 15;
    if (dist > gap) {
      cur.x += (vx / dist) * (dist - gap);
      cur.y += (vy / dist) * (dist - gap);
    }
    cur.rot = Math.atan2(vy, vx) + Math.PI / 2;
  }
}

function update(dt) {
  if (!started || over || won) return;
  if (slow > 0) { dt *= 0.45; slow -= dt; }
  runT += dt;
  const act = actIndex();
  if (act !== actShown) {
    actShown = act;
    showBanner(['SILK DAWN', 'SHEAR WIND', 'MONSOON', 'COLOSSUS'][act]);
  }
  if (act === 3 && !boss) {
    const segs = [];
    for (let i = 0; i < 16; i++) segs.push({ x: w * 0.5, y: 90 + i * 18 });
    boss = { segs, hp: 150, max: 150, dead: false, phase: 0, speed: 70 };
    document.body.classList.add('boss');
    tone(80, 0.35, 0.045, 'sine');
  }

  const f = [...fingers.values()][0];
  if (f && !hitButton(f.sx, f.sy)) {
    begin();
    const dx = f.x - player.x, dy = f.y - player.y;
    player.x += dx * Math.min(1, dt * 12);
    player.y += dy * Math.min(1, dt * 12);
    if (Math.hypot(dx, dy) > 4) player.face = Math.atan2(dy, dx);
    player.bank += (Math.max(-0.7, Math.min(0.7, dx * 0.01)) - player.bank) * Math.min(1, dt * 8);
  }
  player.x = Math.max(28, Math.min(w - 28, player.x));
  player.y = Math.max(70, Math.min(h - 48, player.y));

  lag.push({ x: player.x, y: player.y });
  if (lag.length > 36) lag.shift();
  trail.push({ x: player.x, y: player.y });
  if (trail.length > 110) trail.shift();
  trySnap();

  scroll += (36 + act * 6) * dt;
  spawnT -= dt;
  if (spawnT <= 0 && serpents.filter((s) => !s.dead).length < 4 + act) {
    spawnT = 1.1;
    spawnSerpent(runT);
  }

  for (const s of serpents) {
    if (s.dead) continue;
    s.phase += dt;
    const head = s.segs[0];
    const chase = lag[0] || player;
    const tx = chase.x + Math.sin(s.phase * 1.3) * 36;
    const ty = chase.y + Math.cos(s.phase * 0.9) * 24;
    follow(s.segs, tx, ty, s.speed, dt);
    if (!acted || runT < 1.3) {
      if (Math.hypot(head.x - player.x, head.y - player.y) < 64) head.y -= 30 * dt;
    } else if (Math.hypot(head.x - player.x, head.y - player.y) < 20) hurt();
  }
  for (let i = serpents.length - 1; i >= 0; i--) if (serpents[i].dead) serpents.splice(i, 1);

  if (boss && !boss.dead) {
    boss.phase += dt;
    follow(boss.segs, w * 0.5 + Math.sin(boss.phase * 0.6) * 70, 150 + Math.cos(boss.phase * 0.5) * 30, 36, dt);
    const head = boss.segs[0];
    if (Math.hypot(head.x - player.x, head.y - player.y) < 26) hurt();
  }

  for (const p of shards) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 4; }
  for (let i = shards.length - 1; i >= 0; i--) if (shards[i].age > shards[i].life) shards.splice(i, 1);

  comboT = Math.max(0, comboT - dt);
  if (comboT <= 0) combo = 0;
  player.iframe = Math.max(0, player.iframe - dt);
  shake = Math.max(0, shake - dt * 16);
  snapCool = Math.max(0, snapCool - dt);
  bannerT = Math.max(0, bannerT - dt);
  if (bannerT <= 0) document.getElementById('banner').classList.remove('on');
  score += dt * 3;
  paintHud();

  const target = boss && !boss.dead ? boss.segs[0] : (serpents[0] && serpents[0].segs[0]);
  play.px = player.x;
  play.py = player.y;
  play.tx = target ? target.x : player.x;
  play.ty = target ? target.y : player.y;
  play.loopR = 78;
}

function drawClouds() {
  if (!bg.naturalWidth) return;
  const scale = Math.max(w / bg.naturalWidth, h / bg.naturalHeight) * 1.06;
  const dw = bg.naturalWidth * scale;
  const dh = bg.naturalHeight * scale;
  const y = ((scroll * 0.4) % (dh * 2));
  const x = (w - dw) / 2;
  ctx.drawImage(bg, x, -y, dw, dh);
  ctx.save();
  ctx.translate(0, -y + dh * 2);
  ctx.scale(1, -1);
  ctx.drawImage(bg, x, 0, dw, dh);
  ctx.restore();
  ctx.drawImage(bg, x, -y + dh * 2, dw, dh);
}

function drawSprite(img, x, y, rot, scale, alpha) {
  if (!img.naturalWidth) return;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.shadowColor = 'rgba(40, 20, 30, 0.4)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function drawSerpent(s, bossScale) {
  for (let i = s.segs.length - 1; i >= 1; i--) {
    const seg = s.segs[i];
    const scale = (bossScale ? 0.11 : 0.055) * (1 - i / (s.segs.length + 4));
    drawSprite(headImg, seg.x, seg.y, seg.rot || 0, Math.max(0.028, scale), 0.92);
  }
  const head = s.segs[0];
  drawSprite(headImg, head.x, head.y, head.rot || 0, bossScale ? 0.22 : 0.12);
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.55);
  drawClouds();
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.globalCompositeOperation = 'screen';
  ctx.translate(Math.sin(runT * 0.4) * 8, 0);
  drawClouds();
  ctx.restore();

  for (const s of serpents) if (!s.dead) drawSerpent(s, false);
  if (boss && !boss.dead) drawSerpent(boss, true);

  if (trail.length > 1) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(196, 74, 78, 0.42)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 176, 110, 0.9)';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  for (const p of shards) {
    drawSprite(headImg, p.x, p.y, p.rot, p.scale, Math.max(0, 1 - p.age / p.life));
  }

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawSprite(kiteImg, player.x, player.y, player.face + Math.PI / 2 + player.bank, 0.2, 0.35);
  ctx.restore();
  drawSprite(kiteImg, player.x, player.y, player.face + Math.PI / 2 + player.bank, player.iframe > 0 ? 0.15 : 0.17);
  ctx.restore();
}

function assetsReady() {
  return bg.naturalWidth > 0 && kiteImg.naturalWidth > 0 && headImg.naturalWidth > 0;
}

let last = performance.now();
function frame(now) {
  const raw = Math.min(0.033, (now - last) / 1000);
  last = now;
  let dt = raw;
  if (freeze > 0) { dt *= 0.3; freeze -= raw; }
  try {
    for (const t of taps.splice(0)) {
      const b = hitButton(t.sx, t.sy);
      if (b && b.dataset.press === 'restart') reset();
      else if (!started) begin();
    }
    if (started && !over && !won) update(dt);
    else {
      scroll += dt * 12;
      play.px = player.x; play.py = player.y;
      play.tx = player.x; play.ty = player.y - 120;
    }
    draw();
    play.assets = { bg: bg.naturalWidth, kite: kiteImg.naturalWidth, head: headImg.naturalWidth };
    Object.assign(play, {
      ready: assetsReady(), started, acted, over, won, hp: player.hp, score: Math.round(score),
      combo, act: actIndex(), boss: !!(boss && !boss.dead), bossHp: boss ? boss.hp : 0,
      count: serpents.filter((s) => !s.dead).length, runT, err: play.err || '',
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
