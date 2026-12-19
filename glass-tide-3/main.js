const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const play = (window.__PLAY = { ready: false, err: '', assets: {} });

const bg = new Image();
const gliderImg = new Image();
const levImg = new Image();
const poster = new Image();
bg.src = './assets/gt_bg_ocean.jpg';
gliderImg.src = './assets/gt_glider.png';
levImg.src = './assets/gt_leviathan.png';
poster.src = './assets/gt_poster.jpg';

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

const STORE = 'glass-tide-3';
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
  if (fingers.has('p' + e.pointerId)) move('p' + e.pointerId, e.clientX, e.clientY);
});
window.addEventListener('pointerup', (e) => up('p' + e.pointerId, e.clientX, e.clientY));
window.addEventListener('pointercancel', (e) => up('p' + e.pointerId, e.clientX, e.clientY));

function hitButton(x, y) {
  if (x == null) return null;
  for (const b of document.querySelectorAll('[data-press]')) {
    const r = b.getBoundingClientRect();
    if (r.width < 2) continue;
    if (x >= r.left - 10 && x <= r.right + 10 && y >= r.top - 10 && y <= r.bottom + 10) return b;
  }
  return null;
}

let player, foes, shards, spray, mist, rings, callouts, wake, seaBits;
let scroll, runT, score, combo, comboT, acted, started, over, won;
let fold, foldCool, shake, freeze, surge, spawnT, boss, banner, bannerT, actShown;
let vignette, clock, lastHit;

function reset() {
  player = { x: w * 0.5, y: h * 0.74, bank: 0, vx: 0, hp: 5, max: 5, iframe: 0, recoil: 0 };
  foes = [];
  shards = [];
  spray = [];
  mist = [];
  rings = [];
  callouts = [];
  wake = [];
  seaBits = [];
  for (let i = 0; i < 28; i++) {
    seaBits.push({
      x: Math.random() * w,
      y: h * 0.42 + Math.random() * h * 0.58,
      s: 0.6 + Math.random() * 1.4,
      gold: i % 3 === 0,
    });
  }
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
  spawnT = 0.15;
  boss = null;
  banner = '';
  bannerT = 0;
  actShown = -1;
  vignette = 0;
  clock = 0;
  lastHit = '';
  document.body.className = '';
  for (let i = 0; i < 8; i++) spawnFoe(i, true);
}

function actIndex() {
  if (runT < 30) return 0;
  if (runT < 60) return 1;
  if (runT < 88) return 2;
  return 3;
}

function spawnFoe(seed, opening) {
  const act = Math.max(0, actIndex());
  const kind = seed % 3 === 0 ? 'flank' : 'hunter';
  foes.push({
    kind,
    size: kind === 'flank' ? 0.78 : 0.95 + (seed % 3) * 0.06,
    x: 36 + ((seed * 67) % Math.max(40, w - 72)),
    y: opening ? 80 + (seed % 4) * 70 : -30 - (seed % 3) * 40,
    phase: seed * 0.7,
    rot: 0,
    dead: false,
    pull: 0,
    trail: [],
  });
}

function endRun(didWin) {
  if (over || won || !acted) return;
  if (didWin) won = true; else over = true;
  score = Math.round(score);
  if (score > best) {
    best = score;
    try { localStorage.setItem(STORE, String(best)); } catch (e) { /* ignore */ }
  }
  document.body.classList.add(didWin ? 'won' : 'over');
  document.getElementById('endscore').textContent = String(score);
  document.getElementById('endbest').textContent = best ? 'BEST ' + best : '';
}

function overlaps(ax, ay, ar, bx, by, br) {
  return Math.hypot(ax - bx, ay - by) < ar + br;
}

function hurt(reason) {
  if (!acted || !started || runT < 1.4 || player.iframe > 0 || over || won) return;
  player.iframe = 1.15;
  player.hp -= 1;
  player.recoil = 1;
  vignette = 1;
  shake = 11;
  combo = 0;
  player.y = Math.min(h - 60, player.y + 34);
  lastHit = reason || 'hit';
  tone(78, 0.18, 0.05, 'sine');
  noise(150, 0.14, 0.045);
  if (player.hp <= 0) endRun(false);
}

function beginFold(x1, y1, x2, y2) {
  if (fold || foldCool > 0) return;
  if (Math.hypot(x2 - x1, y2 - y1) < 90) return;
  fold = { x1, y1, x2, y2, t: 0, clapped: false };
  foldCool = 0.72;
  tone(210, 0.1, 0.028, 'triangle');
}

function seamOf(f) {
  const dx = f.x2 - f.x1, dy = f.y2 - f.y1;
  const len = Math.hypot(dx, dy) || 1;
  return { ux: dx / len, uy: dy / len, nx: -dy / len, ny: dx / len, mx: (f.x1 + f.x2) / 2, my: (f.y1 + f.y2) / 2, len };
}

function distToSeam(x, y, f) {
  const s = seamOf(f);
  return Math.abs((x - s.mx) * s.nx + (y - s.my) * s.ny);
}

function shatter(e, mult) {
  for (let i = 0; i < 7; i++) {
    shards.push({
      x: e.x, y: e.y,
      vx: (Math.random() - 0.5) * 220,
      vy: (Math.random() - 0.5) * 220 - 30,
      rot: Math.random() * 6,
      spin: (Math.random() - 0.5) * 8,
      life: 0.7, age: 0,
      scale: 0.12 + Math.random() * 0.08,
      sx: Math.random() * 0.6,
      bronze: i % 2 === 0,
    });
  }
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    spray.push({ x: e.x, y: e.y, vx: Math.cos(a) * (50 + Math.random() * 140), vy: Math.sin(a) * (50 + Math.random() * 140), life: 0.45, age: 0, teal: i % 2 === 0 });
  }
  callouts.push({ x: e.x, y: e.y - 10, text: mult >= 6 ? 'x' + mult : mult >= 3 ? 'x' + mult : 'CRUSH', life: 0.8, age: 0 });
}

function clap() {
  if (!fold || fold.clapped) return;
  fold.clapped = true;
  freeze = 0.05;
  shake = 12;
  surge = 1.2;
  const s = seamOf(fold);
  rings.push({ x: s.mx, y: s.my, r: 12, life: 0.55, age: 0 });
  noise(90, 0.22, 0.06);
  tone(62, 0.28, 0.05, 'sine');
  noise(520, 0.12, 0.04);
  let caught = 0;
  const band = 92;
  for (const e of foes) {
    if (e.dead || distToSeam(e.x, e.y, fold) > band) continue;
    e.dead = true;
    caught += 1;
  }
  if (boss && !boss.dead && distToSeam(boss.x, boss.y, fold) < 130) {
    boss.hp -= Math.min(28, 14 + Math.floor(combo / 4));
    caught += 1;
    shatter(boss, Math.max(3, combo + 2));
    if (boss.hp <= 0) { boss.dead = true; endRun(true); }
  }
  combo += caught;
  comboT = 1.8;
  const mult = Math.max(1, combo);
  score += caught * 40 * mult;
  for (const e of foes) if (e.dead && e.pull >= 0 && !e.burst) { e.burst = true; shatter(e, mult); }
  if (caught >= 3) callouts.push({ x: s.mx, y: s.my - 28, text: 'x' + mult, life: 0.9, age: 0 });
  for (let i = 0; i < 16; i++) mist.push({ x: s.mx + (Math.random() - 0.5) * 70, y: s.my + (Math.random() - 0.5) * 40, life: 0.8, age: 0 });
}

function begin() {
  if (started) return;
  started = true;
  acted = true;
}

function driftSea(dt) {
  const speed = 70 + surge * 60;
  for (const bit of seaBits) {
    bit.y += speed * bit.s * dt;
    bit.x += Math.sin(clock * 1.4 + bit.y * 0.02) * 12 * dt;
    if (bit.y > h + 8) {
      bit.y = h * 0.4;
      bit.x = Math.random() * w;
    }
  }
}

function update(dt) {
  driftSea(dt);
  if (!started || over || won) return;
  runT += dt;
  const act = actIndex();
  if (act !== actShown) {
    actShown = act;
    banner = ['ACT I · CROSSCURRENT', 'ACT II · GILDED SHEAR', 'ACT III · MAELSTROM', 'ELDER LEVIATHAN'][act];
    bannerT = 2.2;
  }
  if (act === 3 && !boss) {
    boss = { x: w * 0.5, y: h * 0.24, hp: 240, max: 240, rot: 0, dead: false, phase: 0, lane: 0, telegraph: 0, trail: [] };
    tone(58, 0.45, 0.05, 'sine');
  }

  const prevX = player.x;
  const f = [...fingers.values()][0];
  if (f && !hitButton(f.sx, f.sy)) {
    begin();
    const held = (performance.now() - f.t0) / 1000;
    const dist = Math.hypot(f.x - f.sx, f.y - f.sy);
    if (held < 0.5 && dist > 100) beginFold(f.sx, f.sy, f.x, f.y);
    else {
      const dx = f.x - player.x;
      player.x += dx * Math.min(1, dt * 8);
      player.y += (f.y - player.y) * Math.min(1, dt * 6);
    }
  }
  player.x = Math.max(34, Math.min(w - 34, player.x));
  player.y = Math.max(h * 0.4, Math.min(h - 64, player.y));
  player.vx = dt > 0 ? (player.x - prevX) / dt : 0;
  const targetBank = Math.max(-0.85, Math.min(0.85, player.vx * 0.0062));
  player.bank += (targetBank - player.bank) * Math.min(1, dt * 9);
  if (player.recoil > 0) player.recoil = Math.max(0, player.recoil - dt * 2.4);

  wake.push({ x: player.x, y: player.y + 30, bank: player.bank });
  if (wake.length > 16) wake.shift();
  if (started) {
    spray.push({
      x: player.x + (Math.random() - 0.5) * 10,
      y: player.y + 28,
      vx: (Math.random() - 0.5) * 40 - player.bank * 30,
      vy: 40 + Math.random() * 50,
      life: 0.35, age: 0, teal: Math.random() > 0.45,
    });
  }

  scroll += (64 + surge * 80 + act * 8) * dt;
  surge = Math.max(0, surge - dt);
  foldCool = Math.max(0, foldCool - dt);
  if (fold) {
    fold.t += dt;
    const s = seamOf(fold);
    for (const e of foes) {
      if (e.dead) continue;
      const d = distToSeam(e.x, e.y, fold);
      if (d < 120) {
        const side = Math.sign((e.x - s.mx) * s.nx + (e.y - s.my) * s.ny) || 1;
        e.x -= s.nx * side * 160 * dt;
        e.y -= s.ny * side * 160 * dt;
        e.pull = 1;
      }
    }
    if (fold.t > 0.34 && !fold.clapped) clap();
    if (fold.t > 0.96) fold = null;
  }

  spawnT -= dt;
  const live = foes.filter((e) => !e.dead).length;
  if (spawnT <= 0 && live < 7 + act * 2) {
    spawnT = Math.max(0.32, 0.62 - act * 0.08);
    spawnFoe(Math.floor(runT * 5) + live, false);
  }

  for (const e of foes) {
    if (e.dead) continue;
    e.phase += dt;
    const sway = Math.sin(e.phase * 2.1) * (e.kind === 'flank' ? 54 : 22);
    const undulate = Math.sin(e.phase * 3.4) * 10;
    if (e.kind === 'flank') e.x += sway * dt;
    else e.x += (player.x - e.x) * dt * 0.42 + sway * dt;
    e.x += undulate * dt;
    e.y += (46 + act * 12) * dt;
    e.rot = Math.sin(e.phase * 2.2) * 0.36;
    e.trail.push({ x: e.x, y: e.y });
    if (e.trail.length > 10) e.trail.shift();
    if (e.y > h + 70) e.dead = true;
    const touching = overlaps(e.x, e.y, 16 + e.size * 8, player.x, player.y, 16);
    if ((!acted || runT < 1.4) && touching) e.y -= 50 * dt;
    else if (touching) hurt('leviathan');
  }
  for (let i = foes.length - 1; i >= 0; i--) if (foes[i].dead && foes[i].burst) foes.splice(i, 1);
  for (let i = foes.length - 1; i >= 0; i--) if (foes[i].dead && !foes[i].burst && foes[i].y > h + 70) foes.splice(i, 1);

  if (boss && !boss.dead) {
    boss.phase += dt;
    boss.telegraph = (boss.phase % 2.4) < 0.7 ? 1 : 0;
    boss.lane = Math.sin(boss.phase * 0.7) * w * 0.28;
    boss.x += ((w * 0.5 + boss.lane) - boss.x) * dt * 1.4;
    boss.y = h * 0.22 + Math.sin(boss.phase * 0.9) * 16;
    boss.rot = Math.sin(boss.phase * 1.5) * 0.2;
    boss.trail.push({ x: boss.x, y: boss.y });
    if (boss.trail.length > 12) boss.trail.shift();
    const inLane = boss.telegraph && Math.abs(player.x - boss.x) < 22 && player.y < h * 0.52 && player.y > boss.y;
    if (inLane) hurt('lane');
    if (overlaps(boss.x, boss.y, 36, player.x, player.y, 16)) hurt('boss');
  }

  stepBits(shards, dt);
  stepBits(spray, dt);
  for (const m of mist) m.age += dt;
  for (let i = mist.length - 1; i >= 0; i--) if (mist[i].age > mist[i].life) mist.splice(i, 1);
  for (const r of rings) { r.age += dt; r.r += 180 * dt; }
  for (let i = rings.length - 1; i >= 0; i--) if (rings[i].age > rings[i].life) rings.splice(i, 1);
  for (const c of callouts) { c.age += dt; c.y -= 28 * dt; }
  for (let i = callouts.length - 1; i >= 0; i--) if (callouts[i].age > callouts[i].life) callouts.splice(i, 1);

  comboT = Math.max(0, comboT - dt);
  if (comboT <= 0) combo = 0;
  player.iframe = Math.max(0, player.iframe - dt);
  vignette = Math.max(0, vignette - dt * 0.85);
  shake = Math.max(0, shake - dt * 16);
  bannerT = Math.max(0, bannerT - dt);
  score += dt * 3;

  const target = boss && !boss.dead ? boss : foes.find((e) => !e.dead);
  play.px = player.x;
  play.py = player.y;
  play.hintX = target ? target.x : player.x;
  play.hintY = target ? target.y : player.y;
}

function stepBits(list, dt) {
  for (const p of list) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.spin) p.rot += p.spin * dt; }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].age > list[i].life) list.splice(i, 1);
}

function drawBackdrop(scaleMul) {
  if (!bg.naturalWidth) return;
  const scale = Math.max(w / bg.naturalWidth, h / bg.naturalHeight) * 1.12 * (scaleMul || 1);
  const dw = bg.naturalWidth * scale;
  const dh = bg.naturalHeight * scale;
  ctx.drawImage(bg, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

function drawSeaMotion() {
  const horizon = h * 0.38;
  const seaH = h - horizon + 40;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-80, horizon, w + 160, seaH);
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 8; i++) {
    const y = horizon + ((scroll * (0.62 + i * 0.05) + i * 86) % seaH);
    const gold = i % 2 === 0;
    ctx.strokeStyle = gold ? 'rgba(232, 190, 108, 0.28)' : 'rgba(126, 220, 208, 0.34)';
    ctx.lineWidth = gold ? 1.8 : 2.2;
    ctx.beginPath();
    for (let n = 0; n < 5; n++) {
      const cx = ((n * 92 + i * 28 + scroll * 0.15) % (w + 80)) - 40;
      const crest = 10 + (i % 3) * 4;
      ctx.moveTo(cx - 34, y + 4);
      ctx.quadraticCurveTo(cx, y - crest, cx + 34, y + 4);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const y = horizon + 18 + ((scroll * 0.48 + i * 96) % seaH);
    const g = ctx.createLinearGradient(0, y - 18, 0, y + 18);
    g.addColorStop(0, 'rgba(64, 176, 168, 0)');
    g.addColorStop(0.5, i % 2 ? 'rgba(92, 206, 196, 0.2)' : 'rgba(222, 172, 88, 0.16)');
    g.addColorStop(1, 'rgba(64, 176, 168, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-40, y - 18, w + 80, 36);
  }
  for (const bit of seaBits) {
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = bit.gold ? '#e8c078' : '#9ee0d6';
    ctx.beginPath();
    ctx.ellipse(bit.x, bit.y, 2.8 * bit.s, 1.3 * bit.s, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawOcean(scaleMul) {
  drawBackdrop(scaleMul);
  drawSeaMotion();
}

function clipSide(s, side) {
  const span = Math.hypot(w, h) * 2;
  ctx.beginPath();
  ctx.moveTo(s.mx - s.ux * span, s.my - s.uy * span);
  ctx.lineTo(s.mx + s.ux * span, s.my + s.uy * span);
  ctx.lineTo(s.mx + s.ux * span + s.nx * side * span, s.my + s.uy * span + s.ny * side * span);
  ctx.lineTo(s.mx - s.ux * span + s.nx * side * span, s.my - s.uy * span + s.ny * side * span);
  ctx.closePath();
  ctx.clip();
}

function drawFoldedOcean() {
  if (!fold || !bg.naturalWidth) return;
  const k = Math.sin(Math.min(1, fold.t / 0.96) * Math.PI);
  const s = seamOf(fold);
  const span = Math.hypot(w, h);
  const x1 = s.mx - s.ux * span;
  const y1 = s.my - s.uy * span;
  const x2 = s.mx + s.ux * span;
  const y2 = s.my + s.uy * span;
  const nang = Math.atan2(s.ny, s.nx);

  ctx.save();
  drawOcean(1.2);

  for (const side of [-1, 1]) {
    ctx.save();
    clipSide(s, side);
    ctx.save();
    ctx.translate(-s.nx * side * k * 42, -s.ny * side * k * 42);
    ctx.translate(s.mx, s.my);
    ctx.rotate(nang);
    ctx.scale(1 - k * 0.16, 1 + k * 0.03);
    ctx.rotate(-nang);
    ctx.translate(-s.mx, -s.my);
    drawOcean(1.28);
    ctx.restore();
    const mist = ctx.createLinearGradient(
      s.mx + s.nx * side * Math.min(w, h) * 0.5,
      s.my + s.ny * side * Math.min(w, h) * 0.5,
      s.mx,
      s.my
    );
    mist.addColorStop(0, 'rgba(48, 140, 148, 0)');
    mist.addColorStop(1, 'rgba(126, 214, 204, ' + (0.14 + k * 0.2) + ')');
    ctx.fillStyle = mist;
    ctx.fillRect(-span, -span, span * 2, span * 2);
    ctx.restore();
  }

  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(214, 150, 72, ' + (0.16 + k * 0.18) + ')';
  ctx.lineWidth = 10 + k * 6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(236, 190, 98, ' + (0.62 + k * 0.18) + ')';
  ctx.lineWidth = 2.6 + k * 1.6;
  ctx.beginPath();
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const rip = Math.sin(clock * 16 + i * 0.7) * (2 + k * 3);
    const px = x1 + (x2 - x1) * t + s.nx * rip;
    const py = y1 + (y2 - y1) * t + s.ny * rip;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.strokeStyle = 'rgba(126, 220, 208, ' + (0.38 + k * 0.34) + ')';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const crest = 14 + k * 22 + Math.sin(clock * 11 + i * 0.8) * 4;
      const px = x1 + (x2 - x1) * t + s.nx * side * crest;
      const py = y1 + (y2 - y1) * t + s.ny * side * crest;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    const drift = Math.sin(clock * 2.2 + i) * 18;
    ctx.fillStyle = 'rgba(168, 220, 210, ' + (0.1 + k * 0.12) + ')';
    ctx.beginPath();
    ctx.arc(x1 + (x2 - x1) * t + s.nx * drift, y1 + (y2 - y1) * t + s.ny * drift - k * 10, 18 + k * 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(232, 186, 96, ' + (0.08 + k * 0.1) + ')';
    ctx.beginPath();
    ctx.arc(x1 + (x2 - x1) * t - s.nx * drift * 0.4, y1 + (y2 - y1) * t - s.ny * drift * 0.4, 10 + k * 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSprite(img, x, y, rot, scale, alpha) {
  if (!img.naturalWidth) return;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.shadowColor = 'rgba(12, 28, 36, 0.4)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 7;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function drawFrothWake(x, y, sway, length, spread) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway * 0.35);
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const side of [-1, 1]) {
    ctx.strokeStyle = side < 0 ? 'rgba(196, 240, 232, 0.78)' : 'rgba(240, 220, 168, 0.62)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * spread * 0.35, -length * 0.45, side * spread, -length);
    ctx.stroke();
  }
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    ctx.fillStyle = i % 2 ? 'rgba(214, 242, 234, 0.42)' : 'rgba(236, 210, 146, 0.32)';
    ctx.beginPath();
    ctx.ellipse(-spread * t * 0.72, -length * t, 3.6, 1.7, -0.4, 0, Math.PI * 2);
    ctx.ellipse(spread * t * 0.72, -length * t, 3.6, 1.7, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLeviathan(e, scale) {
  const phase = e.phase || 0;
  const sway = Math.sin(phase * 2.4) * 0.34;
  const bob = Math.sin(phase * 3.2) * 7;
  const undulate = Math.sin(phase * 3.6) * 8;
  const heading = (e.rot || 0) + sway;
  const tail = 46 * scale * 5.2;
  drawFrothWake(e.x + undulate, e.y - tail, sway, 28 + scale * 70, 14 + scale * 28);
  drawSprite(levImg, e.x + undulate, e.y + bob * 0.25, heading, scale);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(64, 196, 186, 0.42)';
  ctx.beginPath();
  ctx.ellipse(e.x + undulate - 8, e.y + 4, 5, 9, sway, 0, Math.PI * 2);
  ctx.ellipse(e.x + undulate + 8, e.y + 4, 5, 9, -sway, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHud() {
  ctx.save();
  ctx.font = '700 26px Palatino, Georgia, serif';
  ctx.fillStyle = '#f3ddb0';
  ctx.shadowColor = 'rgba(8, 16, 28, 0.55)';
  ctx.shadowBlur = 8;
  ctx.fillText('GT3', 16, 36);
  ctx.shadowBlur = 0;
  const x0 = 16, y0 = 48, cw = 28, ch = 12, gap = 5;
  ctx.strokeStyle = '#c4a06a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x0 - 4, y0 - 4, player.max * (cw + gap) + 3, ch + 8);
  const low = player.hp <= 2;
  for (let i = 0; i < player.max; i++) {
    const x = x0 + i * (cw + gap);
    ctx.fillStyle = i < player.hp ? (low ? '#e08a72' : '#e0b56a') : 'rgba(40, 32, 28, 0.55)';
    ctx.fillRect(x, y0, cw, ch);
    if (i < player.hp) {
      ctx.fillStyle = 'rgba(255, 236, 196, 0.35)';
      ctx.fillRect(x, y0, cw, 3);
    }
  }
  if (combo > 1) {
    ctx.font = '700 13px Palatino, Georgia, serif';
    const label = 'CHAIN  x' + combo;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(42, 30, 22, 0.55)';
    ctx.fillRect(14, 68, tw + 14, 20);
    ctx.strokeStyle = '#c4a06a';
    ctx.lineWidth = 1;
    ctx.strokeRect(14, 68, tw + 14, 20);
    ctx.fillStyle = '#f0d7a2';
    ctx.fillText(label, 21, 83);
  }
  if (best) {
    ctx.font = '700 13px Palatino, Georgia, serif';
    ctx.fillStyle = '#f0d7a2';
    ctx.fillText('BEST ' + Math.round(best), w - 108, 36);
  }
  if (!started) {
    ctx.font = '700 54px Palatino, Georgia, serif';
    ctx.fillStyle = '#f6e7c4';
    ctx.textAlign = 'center';
    ctx.fillText('GT3', w / 2, h * 0.62);
    ctx.font = 'italic 16px Palatino, Georgia, serif';
    ctx.fillText('swipe to fold the tide', w / 2, h * 0.62 + 28);
    ctx.textAlign = 'left';
  }
  if (bannerT > 0) {
    ctx.font = 'italic 700 22px Palatino, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f6e7c4';
    ctx.fillText(banner, w / 2, h * 0.28);
    ctx.textAlign = 'left';
  }
  if (boss && !boss.dead) {
    const bx = 18, by = h - 28, bw = w - 36;
    ctx.strokeStyle = '#c4a06a';
    ctx.strokeRect(bx, by, bw, 12);
    ctx.fillStyle = '#d7a15a';
    ctx.fillRect(bx + 2, by + 2, (bw - 4) * Math.max(0, boss.hp / boss.max), 8);
  }
  ctx.restore();
}

function drawGliderWake() {
  const sternX = player.x;
  const sternY = player.y + 28;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const side of [-1, 1]) {
    ctx.strokeStyle = side < 0 ? 'rgba(92, 220, 208, 0.82)' : 'rgba(236, 196, 108, 0.76)';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(sternX, sternY);
    if (wake.length > 1) {
      wake.forEach((p, i) => {
        const spread = 7 + i * 1.9;
        ctx.lineTo(p.x + side * spread + p.bank * 12, p.y + i * 4.4);
      });
    } else {
      ctx.quadraticCurveTo(sternX + side * 10, sternY + 22, sternX + side * 28 + player.bank * 16, sternY + 52);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const p = wake[Math.max(0, wake.length - 1 - i * 2)] || { x: sternX, y: sternY + i * 8, bank: player.bank };
    ctx.fillStyle = i % 2 ? 'rgba(150, 226, 216, 0.45)' : 'rgba(236, 200, 120, 0.38)';
    ctx.beginPath();
    ctx.ellipse(p.x + (i % 2 ? -1 : 1) * (8 + i * 2), p.y + 6, 3.4, 1.6, p.bank, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function draw() {
  clock += 0.016;
  if (!started) driftSea(0.016);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.55);
  drawOcean();
  if (fold) drawFoldedOcean();

  if (boss && !boss.dead && boss.telegraph) {
    ctx.fillStyle = 'rgba(214, 150, 84, 0.18)';
    ctx.fillRect(boss.x - 22, boss.y, 44, h - boss.y);
    ctx.strokeStyle = 'rgba(232, 186, 96, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(boss.x - 22, boss.y, 44, h - boss.y);
  }

  for (const e of foes) if (!e.dead) drawLeviathan(e, 0.2 * e.size);
  if (boss && !boss.dead) drawLeviathan(boss, 0.46);

  drawGliderWake();

  for (const sh of shards) {
    if (!levImg.naturalWidth) continue;
    const dw = levImg.naturalWidth * sh.scale;
    const dh = levImg.naturalHeight * sh.scale;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - sh.age / sh.life);
    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.rot);
    ctx.beginPath();
    ctx.rect(-dw * 0.28, -dh * 0.18, dw * 0.56, dh * 0.36);
    ctx.clip();
    ctx.drawImage(levImg, -dw / 2 + sh.sx * 10, -dh / 2, dw, dh);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = sh.bronze ? 'rgba(196, 132, 64, 0.38)' : 'rgba(64, 176, 168, 0.34)';
    ctx.fillRect(-dw * 0.28, -dh * 0.18, dw * 0.56, dh * 0.36);
    ctx.restore();
  }
  for (const p of spray) {
    ctx.globalAlpha = Math.max(0, 0.8 * (1 - p.age / p.life));
    ctx.fillStyle = p.teal ? '#6ec8be' : '#e0b56a';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 3.4, 1.8, Math.atan2(p.vy, p.vx), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const m of mist) {
    ctx.globalAlpha = Math.max(0, 0.24 * (1 - m.age / m.life));
    ctx.fillStyle = '#b7e4dc';
    ctx.beginPath();
    ctx.arc(m.x, m.y - m.age * 24, 12 + m.age * 18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const r of rings) {
    ctx.strokeStyle = 'rgba(224, 184, 106, ' + (0.55 * (1 - r.age / r.life)) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(78, 196, 186, ' + (0.4 * (1 - r.age / r.life)) + ')';
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  for (const c of callouts) {
    ctx.globalAlpha = Math.max(0, 1 - c.age / c.life);
    ctx.font = '700 22px Palatino, Georgia, serif';
    ctx.fillStyle = '#f0d7a2';
    ctx.textAlign = 'center';
    ctx.fillText(c.text, c.x, c.y);
    ctx.textAlign = 'left';
  }
  ctx.globalAlpha = 1;

  const shimmer = player.iframe > 0 ? 0.55 + Math.sin(clock * 22) * 0.28 : 1;
  const recoilY = player.recoil * 10;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawSprite(gliderImg, player.x, player.y + recoilY, player.bank, 0.2, 0.28);
  ctx.restore();
  drawSprite(gliderImg, player.x, player.y + recoilY, player.bank, 0.18, shimmer);
  if (player.iframe > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(224, 150, 96, ' + (0.35 + Math.sin(clock * 18) * 0.15) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + recoilY, 28, 40, player.bank, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (vignette > 0) {
    const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.26, w / 2, h / 2, h * 0.74);
    g.addColorStop(0, 'rgba(196, 110, 72, 0)');
    g.addColorStop(1, 'rgba(196, 96, 64, ' + (0.7 * vignette) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  drawHud();
}

function assetsReady() {
  return bg.naturalWidth > 0 && gliderImg.naturalWidth > 0 && levImg.naturalWidth > 0 && poster.naturalWidth > 0;
}

let last = performance.now();
function frame(now) {
  const raw = Math.min(0.033, (now - last) / 1000);
  last = now;
  let dt = raw;
  if (freeze > 0) { dt = 0; freeze -= raw; }
  try {
    for (const t of taps.splice(0)) {
      const b = hitButton(t.x, t.y);
      if (b && b.dataset.press === 'restart') reset();
      else if (!started) begin();
      else if (t.moved > 100 && t.age < 0.5) beginFold(t.sx, t.sy, t.x, t.y);
    }
    if (started && !over && !won) update(dt);
    else {
      scroll += dt * 28;
      driftSea(dt);
      play.px = player.x;
      play.py = player.y;
      play.hintX = player.x;
      play.hintY = player.y - 80;
    }
    draw();
    play.assets = { bg: bg.naturalWidth, glider: gliderImg.naturalWidth, lev: levImg.naturalWidth, poster: poster.naturalWidth };
    Object.assign(play, {
      ready: assetsReady(), started, acted, over, won,
      hp: player.hp, score: Math.round(score), combo, act: actIndex(),
      boss: !!(boss && !boss.dead), bossHp: boss ? Math.round(boss.hp) : 0,
      count: foes.filter((e) => !e.dead).length, runT, fold: !!fold,
      bank: player.bank, lastHit, vignette,
      err: play.err || '', px: player.x, py: player.y,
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
