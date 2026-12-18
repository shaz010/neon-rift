import { bind } from '../shared/pad.js';

const pad = bind();
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const play = (window.__PLAY = { ready: false, err: '', id: 'RY-B' });
const STORE = 'rygar-1-b';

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

let player, platforms, enemies, shots, motes, fx, orbs;
let runT, score, hp, iframe, combo, comboT, bestCombo, power, acted, shake, freeze, ended;
let tide, top, spawnT, kills, boss, disk, hooked, victory;

function anchor() { return h * 0.62; }
function sy(y) { return anchor() - (y - player.y); }

function reset() {
  player = { x: w * 0.5, y: 10, vx: 0, vy: 0, r: 16 };
  platforms = [];
  enemies = [];
  shots = [];
  fx = [];
  orbs = [];
  motes = [];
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
  tide = -640;
  top = 70;
  platforms.push({ x: w * 0.12, y: 0, w: w * 0.76, broken: false });
  spawnT = 0.3;
  kills = 0;
  boss = null;
  victory = false;
  disk = { x: player.x, y: player.y, tx: player.x, ty: player.y, out: 0 };
  hooked = null;
  for (let i = 0; i < 48; i++) {
    motes.push({ x: Math.random() * w, y: Math.random() * 1600 - 200, r: 1.5 + Math.random() * 2.5, s: 10 + Math.random() * 30 });
  }
  grow();
  document.body.dataset.mode = 'run';
  const end = document.getElementById('end');
  if (end) end.hidden = true;
}

function stage() { return Math.min(4, 1 + Math.floor(runT / 22)); }

function grow() {
  while (top < player.y + 1100) {
    top += 86 + Math.random() * 30;
    const wide = 100 + Math.random() * 90;
    const x = (platforms.length % 2 === 0 ? w * 0.08 : w * 0.46) + Math.random() * 24;
    platforms.push({ x, y: top, w: wide, broken: false });
    if (platforms.length % 2 === 0) {
      enemies.push({
        x: x + wide * 0.5, y: top + 18, vx: 30, hp: 3, r: 14, hit: 0, kind: 'crawl', left: x, right: x + wide, phase: Math.random(),
      });
    }
  }
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    if (fx.length > 90) return;
    const a = Math.random() * Math.PI * 2;
    const s = 20 + Math.random() * 80;
    fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3, age: 0, color, r: 2 + Math.random() * 2 });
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
  iframe = 1.15;
  hp -= 1;
  shake = 6;
  pad.tone(220, 0.1, 0.035, 'sine');
  if (hp <= 0) finish();
}

function hitAt(x, y, ang) {
  for (const e of enemies) {
    if (e.hp <= 0 || e.hit > 0) continue;
    if (Math.hypot(e.x - x, e.y - y) < e.r + 16) {
      e.hit = 0.12;
      e.hp -= 1;
      e.vy = 80;
      if (freeze <= 0) freeze = 0.028;
      shake = Math.min(7, shake + 2);
      combo += 1;
      comboT = 1.3;
      if (combo > bestCombo) bestCombo = combo;
      score += 8 + Math.min(combo, 24);
      pad.tone(480 + Math.min(combo, 12) * 20, 0.05, 0.025, 'sine');
      burst(e.x, e.y, '#b7ead4', 5);
      if (e.hp <= 0) {
        e.dead = true;
        kills += 1;
        score += 24;
        if (kills % 6 === 0) orbs.push({ x: e.x, y: e.y });
        if (e.kind === 'boss') { score += 500; boss = null; victory = true; power = Math.min(3, power + 1); }
      }
    }
  }
}

function update(dt) {
  runT += dt;
  grow();
  const fingers = pad.fingers().filter((f) => !pad.hitButton(f.sx, f.sy));
  const f = fingers[0];
  const reach = 200 + power * 46;
  if (f) {
    acted = true;
    const ty = player.y + (anchor() - f.y);
    const tx = f.x;
    disk.tx = player.x + Math.max(-reach, Math.min(reach, tx - player.x));
    disk.ty = player.y + Math.max(-40, Math.min(reach, ty - player.y));
    disk.out = Math.min(1, disk.out + dt * 8);
  } else {
    disk.out = Math.max(0, disk.out - dt * 4);
    disk.tx = player.x;
    disk.ty = player.y + 10;
    if (hooked) {
      player.vy = Math.max(player.vy, 460 + power * 40);
      hooked = null;
      pad.tone(620, 0.07, 0.02, 'sine');
    }
  }
  disk.x += (disk.tx - disk.x) * Math.min(1, dt * 14);
  disk.y += (disk.ty - disk.y) * Math.min(1, dt * 14);
  hooked = null;
  if (disk.out > 0.4) {
    for (const p of platforms) {
      if (p.broken) continue;
      const cx = p.x + p.w * 0.5;
      if (Math.abs(disk.x - cx) < p.w * 0.55 && Math.abs(disk.y - (p.y + 8)) < 28) {
        hooked = p;
        player.vy = Math.max(player.vy, 320 + (p.y - player.y) * 2);
        player.vx += (cx - player.x) * dt * 6;
      }
    }
    const ang = Math.atan2(disk.y - player.y, disk.x - player.x);
    const dist = Math.hypot(disk.x - player.x, disk.y - player.y);
    const steps = 8;
    for (let s = 1; s <= steps; s++) {
      hitAt(player.x + (disk.x - player.x) * (s / steps), player.y + (disk.y - player.y) * (s / steps), ang);
    }
    if (dist > reach) {
      disk.x = player.x + (disk.x - player.x) / dist * reach;
      disk.y = player.y + (disk.y - player.y) / dist * reach;
    }
  }
  if (runT > 0.4) {
    const guard = 36 + power * 8;
    for (let i = 0; i < 6; i++) {
      const a = runT * 5 + i;
      hitAt(player.x + Math.cos(a) * guard, player.y + Math.sin(a) * 18, a);
    }
  }
  player.vy -= (1100 - power * 40) * dt;
  if (player.vy > 340) player.vy = 340;
  player.vx *= 0.9;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = Math.max(18, Math.min(w - 18, player.x));
  if (player.vy < 0) {
    for (const p of platforms) {
      if (p.broken) continue;
      const topY = p.y + 6;
      if (player.x > p.x && player.x < p.x + p.w && player.y <= topY && player.y >= topY - 16) {
        const landed = player.y;
        player.y = topY;
        if (player.vy < -80) {
          for (const e of enemies) {
            if (e.dead) continue;
            if (Math.abs(e.x - player.x) < 24 && Math.abs(e.y - topY) < 28) {
              e.hp = 0;
              e.dead = true;
              player.vy = 280;
              score += 30;
              combo += 1;
              burst(e.x, e.y, '#d7f6ee', 8);
              pad.noise(300, 0.06, 0.04);
            }
          }
        }
        if (player.vy < 0) player.vy = 0;
        if (landed < topY - 8) player.vy = 0;
      }
    }
  }
  tide += (8 + stage() * 4) * dt * (power >= 3 ? 0.55 : 1);
  if (player.y < tide + 8) {
    player.vy = Math.max(player.vy, 280);
    hurt();
  }
  for (const e of enemies) {
    if (e.dead) continue;
    e.hit = Math.max(0, e.hit - dt);
    if (e.kind === 'boss') {
      e.x = w * 0.5 + Math.sin(runT * 0.8) * 80;
      e.y = player.y + 280;
      e.shot = (e.shot || 1) - dt;
      if (e.shot <= 0) {
        e.shot = 0.9;
        shots.push({ x: e.x, y: e.y, vx: (player.x - e.x) * 0.35, vy: -40 });
      }
    } else if (e.kind === 'moth') {
      e.y -= 20 * dt;
      e.x += Math.sin(runT * 4 + e.phase) * 50 * dt;
    } else {
      e.x += e.vx * dt;
      if (e.x < e.left || e.x > e.right) e.vx *= -1;
    }
    if (e.kind === 'boss' && Math.hypot(e.x - player.x, e.y - player.y) < 20) hurt();
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (Math.hypot(s.x - disk.x, s.y - disk.y) < 36) { shots.splice(i, 1); score += 5; continue; }
    if (Math.hypot(s.x - player.x, s.y - player.y) < 16) { shots.splice(i, 1); hurt(); }
  }
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dead || e.y < player.y - 220 || e.y < tide - 30) enemies.splice(i, 1);
  }
  const moths = enemies.filter((e) => e.kind === 'moth');
  if (moths.length > 14) enemies.splice(enemies.indexOf(moths[0]), 1);
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i];
    if (Math.hypot(o.x - disk.x, o.y - disk.y) < 26 || Math.hypot(o.x - player.x, o.y - player.y) < 24) {
      power = Math.min(3, power + 1);
      orbs.splice(i, 1);
      pad.tone(700, 0.1, 0.03, 'sine');
    }
  }
  spawnT -= dt;
  if ((spawnT <= 0 || enemies.length < 18) && enemies.length < 26 + stage() * 2) {
    spawnT = Math.max(0.28, 0.7 - stage() * 0.1);
    enemies.push({
      x: Math.random() * w, y: player.y + 180 + Math.random() * 220,
      vx: 0, hp: 2, r: 12, hit: 0, kind: 'moth', phase: Math.random() * 6,
    });
  }
  if (!boss && !victory && runT > 82) {
    boss = { x: w * 0.5, y: player.y + 320, hp: 40, r: 36, hit: 0, kind: 'boss', shot: 1 };
    enemies.push(boss);
  }
  for (const m of motes) {
    m.y += m.s * dt;
    if (m.y > player.y + 400) m.y = player.y - 500;
  }
  for (const p of fx) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  for (let i = fx.length - 1; i >= 0; i--) if (fx[i].age > fx[i].life) fx.splice(i, 1);
  comboT = Math.max(0, comboT - dt);
  if (comboT <= 0) combo = 0;
  iframe = Math.max(0, iframe - dt);
  shake = Math.max(0, shake - dt * 16);
  let hint = null;
  let bestD = 1e9;
  for (const p of platforms) {
    if (p.y < player.y + 30 || p.y > player.y + 260) continue;
    const d = p.y - player.y;
    if (d < bestD) { bestD = d; hint = p; }
  }
  if (hint) {
    play.hintX = hint.x + hint.w * 0.5;
    play.hintY = sy(hint.y);
  } else {
    play.hintX = w * 0.5;
    play.hintY = anchor() - 160;
  }
  play.px = player.x;
  play.py = sy(player.y);
}

function draw() {
  ctx.save();
  if (shake) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#071828');
  sky.addColorStop(0.5, '#123044');
  sky.addColorStop(1, '#061018');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 5; i++) {
    const x = 18 + i * (w / 5);
    ctx.fillStyle = i % 2 ? '#0e2c40' : '#0a2234';
    ctx.fillRect(x, 0, 28, h);
    ctx.fillStyle = 'rgba(183, 234, 212, 0.18)';
    for (let k = 0; k < 12; k++) ctx.fillRect(x + 8, 30 + k * 68, 10, 16);
  }
  for (const m of motes) {
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#d7f6ee';
    ctx.beginPath();
    ctx.arc(m.x, sy(m.y), m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const p of platforms) {
    const y = sy(p.y);
    if (y < -30 || y > h + 20) continue;
    ctx.fillStyle = '#1a3044';
    ctx.fillRect(p.x, y, p.w, 14);
    ctx.fillStyle = 'rgba(125, 206, 196, 0.45)';
    ctx.fillRect(p.x, y, p.w, 3);
    ctx.strokeStyle = 'rgba(90, 150, 160, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + 12, y + 14);
    ctx.lineTo(p.x + 8, y + 90);
    ctx.moveTo(p.x + p.w - 12, y + 14);
    ctx.lineTo(p.x + p.w - 6, y + 70);
    ctx.stroke();
  }
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const y = sy(e.y);
    ctx.fillStyle = e.kind === 'boss' ? '#243848' : e.kind === 'moth' ? '#8ea8c8' : '#6a88a0';
    if (e.kind === 'boss') {
      ctx.beginPath();
      ctx.ellipse(e.x, y, 50, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(183, 234, 212, 0.8)';
      ctx.fillRect(e.x - 30, y + 30, 60 * (e.hp / 40), 4);
    } else if (e.kind === 'moth') {
      ctx.beginPath();
      ctx.ellipse(e.x, y, 22, 10, Math.sin(runT * 6 + (e.phase || 0)), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(e.x, y, 14, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const s of shots) {
    ctx.fillStyle = 'rgba(183, 214, 234, 0.8)';
    ctx.beginPath();
    ctx.arc(s.x, sy(s.y), 5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const o of orbs) {
    ctx.fillStyle = '#d7f6ee';
    ctx.beginPath();
    ctx.arc(o.x, sy(o.y), 7, 0, Math.PI * 2);
    ctx.fill();
  }
  const py = sy(player.y);
  if (disk.out > 0.05) {
    ctx.strokeStyle = 'rgba(183, 234, 212, 0.9)';
    ctx.lineWidth = 2 + power;
    ctx.beginPath();
    ctx.moveTo(player.x, py);
    ctx.lineTo(disk.x, sy(disk.y));
    ctx.stroke();
    ctx.fillStyle = '#e7f6f2';
    ctx.beginPath();
    ctx.arc(disk.x, sy(disk.y), 9 + power, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = iframe > 0 && Math.sin(runT * 40) > 0 ? '#9ab' : '#d7e4ee';
  ctx.beginPath();
  ctx.moveTo(player.x, py - 16);
  ctx.lineTo(player.x - 12, py + 14);
  ctx.lineTo(player.x + 12, py + 14);
  ctx.fill();
  ctx.fillStyle = '#1a3040';
  ctx.fillRect(player.x - 6, py - 6, 12, 4);
  if (combo > 1) {
    ctx.fillStyle = 'rgba(183,234,212,0.9)';
    ctx.fillRect(player.x - 16, py - 28, Math.min(36, combo * 2.5), 3);
  }
  const tideS = sy(tide);
  const water = ctx.createLinearGradient(0, tideS, 0, h);
  water.addColorStop(0, 'rgba(80, 150, 170, 0.15)');
  water.addColorStop(1, 'rgba(20, 60, 90, 0.72)');
  ctx.fillStyle = water;
  ctx.fillRect(0, tideS, w, h - tideS);
  for (let i = 0; i < 18; i++) {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#d7f6ee';
    ctx.beginPath();
    ctx.arc((i * 47 + runT * 30) % w, tideS + 20 + (i % 5) * 28, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const p of fx) {
    ctx.globalAlpha = 0.55 * (1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, sy(p.y), p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i < hp ? '#b7ead4' : 'rgba(183,234,212,0.2)';
    ctx.fillRect(w - 20, 90 + i * 16, 8, 10);
  }
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i < stage() ? '#8ea8c8' : 'rgba(142,168,200,0.25)';
    ctx.fillRect(w - 20, h - 90 - i * 12, 8, 8);
  }
}

let last = performance.now();
function frame(now) {
  const raw = Math.min(0.033, (now - last) / 1000);
  last = now;
  let dt = raw;
  if (freeze > 0) { dt *= 0.45; freeze -= raw; }
  try {
    for (const t of pad.drainTaps()) {
      const b = pad.hitButton(t.x, t.y);
      if (b) press(b);
    }
    if (!ended) update(dt);
    draw();
    Object.assign(play, {
      ready: true, ended, score, best, combo, hp, stage: stage(), acted,
      count: enemies.length + motes.length + shots.length + platforms.length,
      runT, mode: ended ? 'end' : 'run', err: play.err || '',
    });
  } catch (err) {
    play.err = String(err && err.stack || err);
    play.ready = true;
    if (!play._logged) { console.error(play.err); play._logged = true; }
  }
  requestAnimationFrame(frame);
}
reset();
requestAnimationFrame(frame);
