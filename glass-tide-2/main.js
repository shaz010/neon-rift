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

const STORE = 'glass-tide-2';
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

let player, foes, shards, spray, mist, rings, callouts, wake;
let scroll, runT, score, combo, comboT, acted, started, over, won;
let fold, foldCool, shake, freeze, surge, spawnT, boss, banner, bannerT, actShown;
let vignette, clock;

function reset() {
  player = { x: w * 0.5, y: h * 0.74, bank: 0, hp: 5, max: 5, iframe: 0 };
  foes = [];
  shards = [];
  spray = [];
  mist = [];
  rings = [];
  callouts = [];
  wake = [];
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
    rot: Math.PI,
    dead: false,
    pull: 0,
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

function hurt() {
  if (!acted || !started || runT < 1.4 || player.iframe > 0 || over || won) return;
  player.iframe = 1.05;
  player.hp -= 1;
  vignette = 0.7;
  shake = 9;
  combo = 0;
  player.y = Math.min(h - 60, player.y + 28);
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

function update(dt) {
  if (!started || over || won) return;
  runT += dt;
  const act = actIndex();
  if (act !== actShown) {
    actShown = act;
    banner = ['ACT I · CROSSCURRENT', 'ACT II · GILDED SHEAR', 'ACT III · MAELSTROM', 'ELDER LEVIATHAN'][act];
    bannerT = 2.2;
  }
  if (act === 3 && !boss) {
    boss = { x: w * 0.5, y: h * 0.24, hp: 240, max: 240, rot: Math.PI, dead: false, phase: 0, lane: 0, telegraph: 0 };
    tone(58, 0.45, 0.05, 'sine');
  }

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
      player.bank += (Math.max(-0.55, Math.min(0.55, dx * 0.012)) - player.bank) * Math.min(1, dt * 7);
    }
  } else player.bank *= 0.92;
  player.x = Math.max(34, Math.min(w - 34, player.x));
  player.y = Math.max(h * 0.4, Math.min(h - 64, player.y));

  wake.push({ x: player.x, y: player.y + 26, bank: player.bank });
  if (wake.length > 18) wake.shift();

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
    const sway = Math.sin(e.phase * 2.4) * (e.kind === 'flank' ? 70 : 28);
    if (e.kind === 'flank') e.x += sway * dt;
    else e.x += (player.x - e.x) * dt * 0.42 + sway * dt;
    e.y += (46 + act * 12) * dt;
    e.rot = Math.PI + Math.sin(e.phase * 2.2) * 0.18;
    if (e.y > h + 70) e.dead = true;
    if ((!acted || runT < 1.4) && Math.hypot(e.x - player.x, e.y - player.y) < 64) e.y -= 50 * dt;
    else if (Math.hypot(e.x - player.x, e.y - player.y) < 30 + e.size * 14) hurt();
  }
  for (let i = foes.length - 1; i >= 0; i--) if (foes[i].dead && foes[i].burst) foes.splice(i, 1);
  for (let i = foes.length - 1; i >= 0; i--) if (foes[i].dead && !foes[i].burst && foes[i].y > h + 70) foes.splice(i, 1);

  if (boss && !boss.dead) {
    boss.phase += dt;
    boss.telegraph = (boss.phase % 2.4) < 0.7 ? 1 : 0;
    boss.lane = Math.sin(boss.phase * 0.7) * w * 0.28;
    boss.x += ((w * 0.5 + boss.lane) - boss.x) * dt * 1.4;
    boss.y = h * 0.22 + Math.sin(boss.phase * 0.9) * 16;
    boss.rot = Math.PI + Math.sin(boss.phase) * 0.08;
    if (boss.telegraph && Math.abs(player.x - boss.x) < 28 && player.y < h * 0.55) hurt();
    if (Math.hypot(boss.x - player.x, boss.y - player.y) < 78) hurt();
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
  vignette = Math.max(0, vignette - dt * 0.72);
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

function drawOcean() {
  if (!bg.naturalWidth) return;
  const scale = Math.max(w / bg.naturalWidth, h / bg.naturalHeight) * 1.45;
  const dw = bg.naturalWidth * scale;
  const dh = bg.naturalHeight * scale;
  const y = (scroll * 0.28) % (dh * 2);
  const x = (w - dw) / 2;
  ctx.drawImage(bg, x, -y, dw, dh);
  ctx.save();
  ctx.translate(0, -y + dh * 2);
  ctx.scale(1, -1);
  ctx.drawImage(bg, x, 0, dw, dh);
  ctx.restore();
  ctx.drawImage(bg, x, -y + dh * 2, dw, dh);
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

const oceanLayer = document.createElement('canvas');
const oceanCtx = oceanLayer.getContext('2d');

function drawFoldedOcean() {
  if (!fold) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  oceanLayer.width = canvas.width;
  oceanLayer.height = canvas.height;
  oceanCtx.setTransform(1, 0, 0, 1, 0, 0);
  oceanCtx.drawImage(canvas, 0, 0);

  const k = Math.sin(Math.min(1, fold.t / 0.96) * Math.PI);
  const s = seamOf(fold);
  const span = Math.hypot(w, h);
  const x1 = s.mx - s.ux * span;
  const y1 = s.my - s.uy * span;
  const x2 = s.mx + s.ux * span;
  const y2 = s.my + s.uy * span;
  const nang = Math.atan2(s.ny, s.nx);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.drawImage(oceanLayer, 0, 0, w, h);

  for (const side of [-1, 1]) {
    ctx.save();
    clipSide(s, side);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(1.18, 1.18);
    ctx.translate(-w * 0.5, -h * 0.5);
    ctx.drawImage(oceanLayer, 0, 0, w, h);
    ctx.restore();
    ctx.save();
    ctx.translate(s.mx, s.my);
    ctx.rotate(nang);
    ctx.transform(1, side * k * 0.24, 0, 1, 0, 0);
    ctx.scale(1 - k * 0.38, 1 + k * 0.06);
    ctx.rotate(-nang);
    ctx.translate(-s.mx, -s.my);
    ctx.translate(-s.nx * side * k * 64, -s.ny * side * k * 64);
    ctx.globalAlpha = 0.94;
    ctx.drawImage(oceanLayer, 0, 0, w, h);
    ctx.restore();
    ctx.save();
    clipSide(s, side);
    const glass = ctx.createLinearGradient(
      s.mx + s.nx * side * Math.min(w, h) * 0.55,
      s.my + s.ny * side * Math.min(w, h) * 0.55,
      s.mx - s.nx * side * 8,
      s.my - s.ny * side * 8
    );
    glass.addColorStop(0, 'rgba(36, 120, 132, 0)');
    glass.addColorStop(0.72, 'rgba(64, 176, 170, ' + (0.08 + k * 0.1) + ')');
    glass.addColorStop(1, 'rgba(120, 214, 204, ' + (0.2 + k * 0.22) + ')');
    ctx.fillStyle = glass;
    ctx.fillRect(-span, -span, span * 2, span * 2);
    ctx.restore();
    ctx.restore();
  }

  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(214, 150, 72, ' + (0.12 + k * 0.16) + ')';
  ctx.lineWidth = 6 + k * 3;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232, 186, 96, ' + (0.55 + k * 0.16) + ')';
  ctx.lineWidth = 2.4 + k * 1.6;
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
    ctx.strokeStyle = 'rgba(126, 220, 208, ' + (0.34 + k * 0.38) + ')';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const crest = 12 + k * 22 + Math.sin(clock * 11 + i * 0.8) * 4;
      const px = x1 + (x2 - x1) * t + s.nx * side * crest;
      const py = y1 + (y2 - y1) * t + s.ny * side * crest;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const t = (i + 0.5) / 7;
    const drift = Math.sin(clock * 2.2 + i) * 16;
    ctx.fillStyle = 'rgba(224, 184, 106, ' + (0.08 + k * 0.1) + ')';
    ctx.beginPath();
    ctx.arc(x1 + (x2 - x1) * t + s.nx * drift, y1 + (y2 - y1) * t + s.ny * drift - k * 10, 16 + k * 18, 0, Math.PI * 2);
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

function drawLeviathan(e, scale) {
  const sway = Math.sin((e.phase || 0) * 2.2) * 0.16;
  drawSprite(levImg, e.x, e.y, (e.rot || Math.PI) + sway, scale);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(64, 196, 186, 0.35)';
  ctx.beginPath();
  ctx.ellipse(e.x - 8, e.y + 6, 5, 9, sway, 0, Math.PI * 2);
  ctx.ellipse(e.x + 8, e.y + 6, 5, 9, -sway, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 206, 196, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(e.x, e.y + 28 * scale * 4);
  ctx.lineTo(e.x - 16, e.y + 58 * scale * 4);
  ctx.moveTo(e.x, e.y + 28 * scale * 4);
  ctx.lineTo(e.x + 16, e.y + 58 * scale * 4);
  ctx.stroke();
  ctx.restore();
}

function drawHud() {
  ctx.save();
  ctx.font = '700 26px Palatino, Georgia, serif';
  ctx.fillStyle = '#f3ddb0';
  ctx.shadowColor = 'rgba(8, 16, 28, 0.55)';
  ctx.shadowBlur = 8;
  ctx.fillText('GT2', 16, 36);
  ctx.shadowBlur = 0;
  const x0 = 16, y0 = 48, cw = 28, ch = 12, gap = 5;
  ctx.strokeStyle = '#c4a06a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x0 - 4, y0 - 4, player.max * (cw + gap) + 3, ch + 8);
  for (let i = 0; i < player.max; i++) {
    const x = x0 + i * (cw + gap);
    ctx.fillStyle = i < player.hp ? (i % 2 ? '#e0b56a' : '#5ec4b8') : 'rgba(40, 32, 28, 0.55)';
    ctx.fillRect(x, y0, cw, ch);
    if (i < player.hp) {
      ctx.fillStyle = 'rgba(255, 236, 196, 0.35)';
      ctx.fillRect(x, y0, cw, 3);
    }
  }
  ctx.font = '700 13px Palatino, Georgia, serif';
  ctx.fillStyle = '#f0d7a2';
  ctx.fillText(combo > 1 ? String(combo) : '', 16, 82);
  if (best) ctx.fillText(String(Math.round(best)), w - 78, 36);
  if (!started) {
    ctx.font = '700 54px Palatino, Georgia, serif';
    ctx.fillStyle = '#f6e7c4';
    ctx.textAlign = 'center';
    ctx.fillText('GT2', w / 2, h * 0.62);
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

function draw() {
  clock += 0.016;
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.55);
  drawOcean();
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.globalCompositeOperation = 'screen';
  drawOcean();
  ctx.restore();
  if (fold) drawFoldedOcean();

  if (boss && !boss.dead && boss.telegraph) {
    ctx.fillStyle = 'rgba(214, 150, 84, 0.18)';
    ctx.fillRect(boss.x - 28, boss.y, 56, h - boss.y);
    ctx.strokeStyle = 'rgba(232, 186, 96, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(boss.x - 28, boss.y, 56, h - boss.y);
  }

  for (const e of foes) if (!e.dead) drawLeviathan(e, 0.2 * e.size);
  if (boss && !boss.dead) drawLeviathan(boss, 0.46);

  if (wake.length > 1) {
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.strokeStyle = side < 0 ? 'rgba(78, 196, 186, 0.45)' : 'rgba(224, 184, 106, 0.4)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      wake.forEach((p, i) => {
        const x = p.x + side * (8 + i * 0.4);
        const y = p.y + i * 3;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }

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
    ctx.globalAlpha = Math.max(0, 0.75 * (1 - p.age / p.life));
    ctx.fillStyle = p.teal ? '#6ec8be' : '#e0b56a';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 3.2, 1.8, Math.atan2(p.vy, p.vx), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const m of mist) {
    ctx.globalAlpha = Math.max(0, 0.22 * (1 - m.age / m.life));
    ctx.fillStyle = '#e0b56a';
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

  const shimmer = player.iframe > 0 ? 0.72 + Math.sin(clock * 20) * 0.18 : 1;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawSprite(gliderImg, player.x, player.y, player.bank, 0.2, 0.28);
  ctx.restore();
  drawSprite(gliderImg, player.x, player.y, player.bank, 0.18, shimmer);

  if (vignette > 0) {
    const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.28, w / 2, h / 2, h * 0.72);
    g.addColorStop(0, 'rgba(196, 110, 72, 0)');
    g.addColorStop(1, 'rgba(196, 104, 68, ' + (0.62 * vignette) + ')');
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
      scroll += dt * 16;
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
