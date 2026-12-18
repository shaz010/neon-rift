import { bind } from '../shared/pad.js';

const pad = bind();
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const play = (window.__PLAY = { ready: false, err: '', id: 'RY-C' });
const STORE = 'rygar-1-c';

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

let best = 0;
try { best = Number(localStorage.getItem(STORE) || 0) || 0; } catch (e) { best = 0; }

let player, enemies, shots, leaves, fx, orbs;
let runT, score, hp, iframe, combo, comboT, bestCombo, power, acted, shake, freeze, ended;
let rot, orbit, pulse, hop, hopV, waveT, wave, boss, kills, bossDone;

function center() { return { x: w * 0.5, y: h * 0.46 }; }
function stage() { return Math.min(4, 1 + Math.floor(runT / 22)); }

function reset() {
  const c = center();
  player = { x: c.x, y: c.y, r: 14 };
  enemies = [];
  shots = [];
  fx = [];
  orbs = [];
  leaves = [];
  runT = 0;
  score = 0;
  hp = 6;
  iframe = 0;
  combo = 0;
  comboT = 0;
  bestCombo = 0;
  power = 0;
  acted = false;
  shake = 0;
  freeze = 0;
  ended = false;
  rot = 0;
  orbit = 0;
  pulse = 0;
  hop = 0;
  hopV = 0;
  waveT = 1;
  wave = 1;
  boss = null;
  bossDone = false;
  kills = 0;
  for (let i = 0; i < 70; i++) {
    leaves.push({
      a: Math.random() * Math.PI * 2,
      rad: 170 + Math.random() * 80,
      s: 0.2 + Math.random() * 0.6,
      r: 4 + Math.random() * 8,
      jade: Math.random() < 0.5,
    });
  }
  for (let i = 0; i < 14; i++) spawnEnemy(i / 14 * Math.PI * 2, 90 + (i % 4) * 18);
  document.body.dataset.mode = 'run';
  const end = document.getElementById('end');
  if (end) end.hidden = true;
}

function islandR() { return Math.min(w, h) * 0.34; }

function spawnEnemy(ang, rad) {
  const c = center();
  enemies.push({
    ang, rad: rad || islandR() + 10,
    hp: 3, r: 13, hit: 0, kind: 'bug',
    x: c.x + Math.cos(ang) * (rad || islandR()),
    y: c.y + Math.sin(ang) * (rad || islandR()),
  });
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    if (fx.length > 80) return;
    const a = Math.random() * Math.PI * 2;
    const s = 20 + Math.random() * 70;
    fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.32, age: 0, color, r: 2 + Math.random() * 3 });
  }
}

function press(btn) {
  if (btn.dataset.press === 'restart') reset();
  else if (btn.dataset.press === 'back') location.href = new URL('../', location.href).href;
}

function finish() {
  if (ended || !acted) return;
  ended = true;
  if (score > best) {
    best = score;
    try { localStorage.setItem(STORE, String(best)); } catch (e) { /* ignore */ }
  }
  document.body.dataset.mode = 'end';
  const end = document.getElementById('end');
  if (end) end.hidden = false;
  const s = document.getElementById('endscore');
  const b = document.getElementById('endbest');
  if (s) s.textContent = String(score);
  if (b) b.textContent = String(best);
}

function hurt() {
  if (!acted || runT < 1.4 || iframe > 0 || ended) return;
  iframe = 0.7;
  hp -= 1;
  shake = 6;
  pad.tone(180, 0.1, 0.03, 'sine');
  if (hp <= 0) finish();
}

function strike(x, y, dmg) {
  for (const e of enemies) {
    if (e.hp <= 0 || e.hit > 0) continue;
    if (Math.hypot(e.x - x, e.y - y) < e.r + 16) {
      e.hit = 0.1;
      e.hp -= dmg;
      e.rad += 18;
      if (freeze <= 0) freeze = 0.026;
      shake = Math.min(7, shake + 2);
      combo += 1;
      comboT = 1.2;
      if (combo > bestCombo) bestCombo = combo;
      score += 7 + Math.min(combo, 20);
      pad.tone(360 + Math.min(combo, 14) * 18, 0.05, 0.025, 'triangle');
      burst(e.x, e.y, '#c9b6e0', 5);
      if (e.hp <= 0) {
        e.dead = true;
        kills += 1;
        score += 20;
        burst(e.x, e.y, '#9dceba', 10);
        if (kills % 6 === 0) orbs.push({ x: e.x, y: e.y });
        if (e.kind === 'boss') { score += 500; boss = null; bossDone = true; power = Math.min(3, power + 1); }
      }
    }
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    if (Math.hypot(shots[i].x - x, shots[i].y - y) < 18) {
      burst(shots[i].x, shots[i].y, '#b7e0cf', 3);
      shots.splice(i, 1);
      score += 4;
    }
  }
}

function update(dt) {
  runT += dt;
  const c = center();
  const R = islandR();
  rot += dt * (0.18 + stage() * 0.07);
  orbit += dt * (2.4 + power * 0.35);
  const fingers = pad.fingers().filter((f) => !pad.hitButton(f.sx, f.sy));
  const f = fingers[0];
  if (f && f.moved > 10) {
    acted = true;
    const dx = f.x - player.x;
    const dy = f.y - player.y;
    player.x += dx * Math.min(1, dt * 8);
    player.y += dy * Math.min(1, dt * 8);
  }
  for (const t of pad.drainTaps()) {
    const b = pad.hitButton(t.x, t.y);
    if (b) { press(b); continue; }
    acted = true;
    pulse = Math.PI;
    hop = 1;
    hopV = 1;
    pad.tone(440, 0.08, 0.03, 'sine');
  }
  const dx = player.x - c.x;
  const dy = player.y - c.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist > R - 16) {
    player.x = c.x + (dx / dist) * (R - 16);
    player.y = c.y + (dy / dist) * (R - 16);
  }
  if (hop > 0) {
    hop -= dt * 1.8;
    if (hop <= 0) {
      for (const e of enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) < 42) {
          e.hp -= 4;
          score += 16;
          burst(e.x, e.y, '#9dceba', 8);
          if (e.hp <= 0) e.dead = true;
        }
      }
      pad.noise(160, 0.08, 0.04);
    }
  }
  const reach = 34 + (pulse > 0 ? Math.sin(pulse) * (78 + power * 18) : 0) ;
  if (pulse > 0) pulse -= dt * 6;
  const nDisk = 1 + (power >= 2 ? 1 : 0) + (power >= 3 ? 1 : 0);
  player.blades = [];
  for (let i = 0; i < nDisk; i++) {
    const ang = orbit + i * (Math.PI * 2 / nDisk);
    const x = player.x + Math.cos(ang) * reach;
    const y = player.y + Math.sin(ang) * reach;
    player.blades.push({ x, y, ang });
    const steps = 5;
    for (let s = 1; s <= steps; s++) {
      strike(player.x + Math.cos(ang) * reach * (s / steps), player.y + Math.sin(ang) * reach * (s / steps), 1);
    }
  }
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    e.hit = Math.max(0, e.hit - dt);
    if (e.kind === 'boss') {
      e.ang += dt * 0.45;
      e.rad = R + 6;
      e.shot = (e.shot || 0.6) - dt;
      if (e.shot <= 0) {
        e.shot = 0.7;
        shots.push({ x: e.x, y: e.y, vx: (player.x - e.x) * 0.8, vy: (player.y - e.y) * 0.8 });
      }
    } else {
      e.rad -= dt * (22 + stage() * 8);
      e.ang += dt * 0.25;
    }
    e.x = c.x + Math.cos(e.ang + rot) * e.rad;
    e.y = c.y + Math.sin(e.ang + rot) * e.rad;
    if (e.rad < 18 && e.kind !== 'boss') hurt();
    if (Math.hypot(e.x - player.x, e.y - player.y) < e.r + 8) hurt();
  }
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead || enemies[i].hp <= 0) enemies.splice(i, 1);
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (Math.hypot(s.x - player.x, s.y - player.y) < 14) { shots.splice(i, 1); hurt(); }
  }
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i];
    if (Math.hypot(o.x - player.x, o.y - player.y) < 26) {
      power = Math.min(3, power + 1);
      orbs.splice(i, 1);
      pad.tone(640, 0.1, 0.03, 'triangle');
    }
  }
  waveT -= dt;
  const bugs = enemies.filter((e) => e.kind !== 'boss').length;
  if ((waveT <= 0 || bugs < 12) && !ended) {
    waveT = Math.max(1.6, 3.2 - stage() * 0.3);
    if (bugs < 12) wave += 1;
    const count = 6 + stage() * 2;
    for (let i = 0; i < count; i++) spawnEnemy(rot + i / count * Math.PI * 2, R + 8);
  }
  if (!boss && !bossDone && runT > 78) {
    boss = { ang: 0, rad: R + 8, hp: 46, r: 28, hit: 0, kind: 'boss', x: 0, y: 0, shot: 0.4 };
    enemies.push(boss);
  }
  for (const leaf of leaves) leaf.a += leaf.s * dt;
  for (const p of fx) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  for (let i = fx.length - 1; i >= 0; i--) if (fx[i].age > fx[i].life) fx.splice(i, 1);
  comboT = Math.max(0, comboT - dt);
  if (comboT <= 0) combo = 0;
  iframe = Math.max(0, iframe - dt);
  shake = Math.max(0, shake - dt * 16);
  let near = null;
  let bestD = 1e9;
  for (const e of enemies) {
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d < bestD) { bestD = d; near = e; }
  }
  if (near) {
    const dx = near.x - player.x;
    const dy = near.y - player.y;
    const len = Math.hypot(dx, dy) || 1;
    play.hintX = Math.max(24, Math.min(w - 24, player.x + (dx / len) * 70));
    play.hintY = Math.max(80, Math.min(h - 90, player.y + (dy / len) * 70));
  } else {
    play.hintX = player.x + 40;
    play.hintY = player.y;
  }
  play.px = player.x;
  play.py = player.y;
}

function draw() {
  const c = center();
  const R = islandR();
  ctx.save();
  if (shake) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  const bg = ctx.createRadialGradient(c.x, c.y, 20, c.x, c.y, h * 0.7);
  bg.addColorStop(0, '#243e38');
  bg.addColorStop(0.55, '#1a2438');
  bg.addColorStop(1, '#14101e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  for (const leaf of leaves) {
    const x = c.x + Math.cos(leaf.a + rot) * leaf.rad;
    const y = c.y + Math.sin(leaf.a + rot) * leaf.rad * 0.92;
    ctx.fillStyle = leaf.jade ? 'rgba(125, 186, 160, 0.55)' : 'rgba(160, 130, 190, 0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y, leaf.r, leaf.r * 0.55, leaf.a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#2f6a58';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, R, R * 0.96, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3e7d68';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, R * 0.72, R * 0.68, rot, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(185, 160, 212, 0.35)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, R + 6, (R + 6) * 0.96, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (const s of shots) {
    ctx.fillStyle = 'rgba(185, 160, 212, 0.8)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const e of enemies) {
    ctx.fillStyle = e.kind === 'boss' ? '#3a2858' : '#6a5080';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y, e.r + (e.kind === 'boss' ? 10 : 0), e.r * 0.75, e.ang || 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(183, 224, 207, 0.7)';
    ctx.beginPath();
    ctx.arc(e.x, e.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (player.blades) {
    ctx.strokeStyle = 'rgba(240, 210, 180, 0.8)';
    ctx.lineWidth = 2 + power;
    for (const b of player.blades) {
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - hop * 10);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = '#e7d4f2';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 8 + power, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (hop > 0) {
    ctx.fillStyle = 'rgba(20, 30, 28, 0.35)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 16, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = iframe > 0 && Math.sin(runT * 40) > 0 ? '#d7c4ae' : '#efe4d4';
  ctx.beginPath();
  ctx.arc(player.x, player.y - hop * 18, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2858';
  ctx.fillRect(player.x - 7, player.y - hop * 18 - 2, 14, 4);
  if (combo > 1) {
    ctx.strokeStyle = 'rgba(240, 210, 180, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 22, -Math.PI / 2, -Math.PI / 2 + Math.min(6, combo) * 0.4);
    ctx.stroke();
  }
  for (const o of orbs) {
    ctx.fillStyle = '#f0d8c0';
    ctx.beginPath();
    ctx.arc(o.x, o.y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of fx) {
    ctx.globalAlpha = 0.55 * (1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i < hp ? '#b7e0cf' : 'rgba(183,224,207,0.2)';
    ctx.beginPath();
    ctx.arc(c.x - 40 + i * 16, h - 78, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

let last = performance.now();
let tapQueueNote = 0;
function frame(now) {
  const raw = Math.min(0.033, (now - last) / 1000);
  last = now;
  let dt = raw;
  if (freeze > 0) { dt *= 0.45; freeze -= raw; }
  try {
    if (!ended) update(dt);
    else {
      for (const t of pad.drainTaps()) {
        const b = pad.hitButton(t.x, t.y);
        if (b) press(b);
      }
    }
    draw();
    Object.assign(play, {
      ready: true, ended, score, best, combo, hp, stage: stage(), acted,
      count: enemies.length + leaves.length + shots.length,
      runT, mode: ended ? 'end' : 'run', err: play.err || '',
      wave,
    });
    tapQueueNote = pad.drainTaps ? 0 : 0;
  } catch (err) {
    play.err = String(err && err.stack || err);
    play.ready = true;
    if (!play._logged) { console.error(play.err); play._logged = true; }
  }
  requestAnimationFrame(frame);
}
reset();
requestAnimationFrame(frame);
