import { bind } from '../shared/pad.js';

const pad = bind();
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const play = (window.__PLAY = { ready: false, err: '', id: 'RY-A' });
const STORE = 'rygar-1-a';

let w = 390, h = 844, dpr = 1;
function resize() {
  w = window.innerWidth;
  h = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(w * dpr));
  canvas.height = Math.max(1, Math.floor(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
window.addEventListener('resize', resize);

let best = 0;
try { best = Number(localStorage.getItem(STORE) || 0) || 0; } catch (e) { best = 0; }

const dust = [];
let player, cam, enemies, shots, orbs, fx, runT, score, hp, iframe, combo, comboT, bestCombo;
let power, lash, acted, shake, freeze, ended, why, kills, spawnT, boss, victory, platforms;

function reset() {
  player = { x: 180, y: h * 0.78 - 46, vx: 0, vy: 0, ground: true, h: 46 };
  cam = 0;
  enemies = [];
  shots = [];
  orbs = [];
  fx = [];
  runT = 0;
  score = 0;
  hp = 6;
  iframe = 0;
  combo = 0;
  comboT = 0;
  bestCombo = 0;
  power = 0;
  lash = { t: 0, aim: 0 };
  acted = false;
  shake = 0;
  freeze = 0;
  ended = false;
  why = '';
  kills = 0;
  spawnT = 0.2;
  boss = null;
  victory = false;
  platforms = [];
  for (let i = 0; i < 8; i++) platforms.push({ x: 420 + i * 280, y: 0, w: 120, lift: 90 + (i % 3) * 70 });
  document.body.dataset.mode = 'run';
  const end = document.getElementById('end');
  if (end) end.hidden = true;
  for (let i = 0; i < 6; i++) spawn(i % 3 === 0 ? 'fly' : 'walk', 300 + i * 55);
}

function groundY() { return h * 0.78; }

function stage() { return Math.min(4, 1 + Math.floor(runT / 24)); }

function spawn(kind, x) {
  const gy = groundY();
  const e = {
    kind, x, y: gy - 16, vx: -40 - stage() * 14, vy: 0,
    r: kind === 'brute' ? 26 : kind === 'boss' ? 48 : 16,
    hp: kind === 'brute' ? 5 : kind === 'fly' ? 2 : kind === 'boss' ? 160 : 3,
    max: 0, hit: 0, phase: Math.random() * 6, shot: 1,
  };
  e.max = e.hp;
  if (kind === 'fly') e.y = gy - 150 - Math.random() * 160;
  if (kind === 'boss') e.y = gy - 70;
  enemies.push(e);
  return e;
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    if (fx.length > 100) return;
    const a = Math.random() * Math.PI * 2;
    const s = 30 + Math.random() * 90;
    fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0.35, age: 0, color, r: 2 + Math.random() * 3 });
  }
}

function screenX(wx) { return wx - cam; }

function press(btn) {
  const act = btn.dataset.press;
  if (act === 'restart') reset();
  else if (act === 'back') location.href = new URL('../', location.href).href;
}

function finish(whyNow) {
  if (ended) return;
  if (!acted) return;
  ended = true;
  why = whyNow;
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
  iframe = 1.05;
  hp -= 1;
  shake = 6;
  pad.tone(90, 0.12, 0.04, 'sine');
  pad.noise(180, 0.1, 0.04);
  if (hp <= 0) finish('down');
}

function hitEnemy(e, ang, dmg) {
  if (e.hit > 0 || e.hp <= 0) return;
  e.hit = 0.12;
  e.hp -= dmg;
  e.vx = Math.cos(ang) * 280;
  e.vy = -140;
  if (freeze <= 0) freeze = 0.028;
  shake = Math.min(7, shake + 2.2);
  combo += 1;
  comboT = 1.35;
  if (combo > bestCombo) bestCombo = combo;
  score += 6 + Math.min(combo, 30);
  pad.tone(160 + Math.min(combo, 18) * 16, 0.05, 0.028, 'triangle');
  burst(e.x, e.y, e.kind === 'boss' ? '#e2b56a' : '#d9896a', 6);
  if (e.hp <= 0) {
    e.dead = true;
    kills += 1;
    score += 20;
    burst(e.x, e.y, '#e7c49a', 12);
    pad.noise(420, 0.08, 0.04);
    if (kills % 7 === 0) orbs.push({ x: e.x, y: e.y - 10, vy: -30 });
    if (e.kind === 'boss') {
      victory = true;
      score += 500;
      boss = null;
      power = Math.min(3, power + 1);
    }
  }
}

function strikeAt(x, y, ang, dmg) {
  for (const e of enemies) {
    if (e.dead) continue;
    if (Math.hypot(e.x - x, e.y - y) < e.r + 18) hitEnemy(e, ang, dmg);
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    if (Math.hypot(s.x - x, s.y - y) < 34) {
      burst(s.x, s.y, '#e2b56a', 4);
      shots.splice(i, 1);
      score += 4;
    }
  }
}

function weapon(dt) {
  const reach = 86 + power * 38;
  const fingers = pad.fingers().filter((f) => !pad.hitButton(f.sx, f.sy));
  const f = fingers[0];
  const psx = screenX(player.x);
  const psy = player.y + 8;
  if (f && f.age > 0.05) {
    acted = true;
    const ang = Math.atan2(f.y - psy, f.x - psx);
    if (lash.t <= 0) { lash.t = 0.001; lash.aim = ang; }
    else lash.aim += (ang - lash.aim) * Math.min(1, dt * 8);
  }
  if (lash.t > 0) {
    lash.t += dt / 0.28;
    if (lash.t >= 1) lash.t = 0;
  }
  const disks = [];
  const extend = lash.t > 0 ? Math.sin(lash.t * Math.PI) : 0.15;
  const sweep = lash.t > 0 ? Math.sin(lash.t * Math.PI * 2) * (0.35 + power * 0.12) : 0;
  const count = power >= 3 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const ang = lash.aim + sweep + i * 2.4;
    const rad = 22 + reach * extend;
    disks.push({ ang, rad });
    const tipX = player.x + Math.cos(ang) * rad;
    const tipY = player.y - 10 + Math.sin(ang) * rad;
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const k = s / steps;
      strikeAt(player.x + Math.cos(ang) * rad * k, player.y - 10 + Math.sin(ang) * rad * k, ang, 1);
    }
    if (i === 0) {
      player.diskX = tipX;
      player.diskY = tipY;
      player.diskAng = ang;
    }
  }
  player.disks = disks;
  for (const o of orbs) {
    if (player.diskX && Math.hypot(o.x - player.diskX, o.y - player.diskY) < 28) o.take = true;
    if (Math.hypot(o.x - player.x, o.y - (player.y - 10)) < 30) o.take = true;
  }
}

function update(dt) {
  runT += dt;
  const gy = groundY();
  const fingers = pad.fingers().filter((f) => !pad.hitButton(f.sx, f.sy));
  const f = fingers[0];
  const psx = screenX(player.x);
  if (f) {
    acted = true;
    const dx = f.x - psx;
    player.vx = Math.max(-240, Math.min(300, dx * 3.2));
    if (!f.jumped && f.age < 0.16 && f.sy < player.y - 36 && player.ground) {
      f.jumped = true;
      player.vy = -760;
      player.ground = false;
      pad.tone(240, 0.06, 0.02, 'sine');
    }
  } else {
    player.vx *= 0.86;
  }
  player.vy += 2400 * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  if (player.y > gy - player.h) {
    if (player.vy > 80) pad.noise(90, 0.05, 0.03);
    player.y = gy - player.h;
    player.vy = 0;
    player.ground = true;
  }
  for (const p of platforms) {
    const top = gy - p.lift;
    if (player.vy > 0 && player.x > p.x && player.x < p.x + p.w && player.y + player.h >= top && player.y + player.h <= top + 22) {
      player.y = top - player.h;
      player.vy = 0;
      player.ground = true;
    }
  }
  cam += (player.x - w * 0.34 - cam) * Math.min(1, dt * 6);
  if (player.vy > 40) {
    for (const e of enemies) {
      if (e.dead) continue;
      const feet = player.y + player.h;
      if (Math.abs(e.x - player.x) < e.r + 16 && feet > e.y - e.r && feet < e.y + 12) {
        hitEnemy(e, -Math.PI / 2, 3);
        player.vy = -520;
        player.ground = false;
        pad.noise(240, 0.07, 0.05);
      }
    }
  }
  weapon(dt);
  for (const e of enemies) {
    if (e.dead) continue;
    e.hit = Math.max(0, e.hit - dt);
    e.x += e.vx * dt;
    if (e.kind === 'fly') {
      e.y += Math.sin(runT * 3 + e.phase) * 40 * dt;
      e.vx = -70 - stage() * 16;
    } else if (e.kind === 'boss') {
      e.vx = -30;
      e.shot -= dt;
      if (e.shot <= 0) {
        e.shot = 1.7;
        shots.push({ x: e.x, y: e.y - 10, vx: -110, vy: 20 });
      }
      if (!acted) e.x = Math.max(e.x, cam + w * 0.62);
    } else {
      e.y += e.vy * dt;
      e.vy += 1800 * dt;
      if (e.y > gy - e.r) { e.y = gy - e.r; e.vy = 0; }
      if (e.kind === 'spit') {
        e.shot -= dt;
        if (e.shot <= 0) {
          e.shot = 1.5;
          shots.push({ x: e.x, y: e.y - 8, vx: -200, vy: -30 });
        }
      }
    }
    if (!acted && e.x < player.x + 70) e.x = player.x + 70;
    const body = Math.hypot(e.x - player.x, e.y - (player.y + 10));
    if (e.kind !== 'boss' && body < e.r + 12 && player.vy <= 20) hurt();
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (Math.hypot(s.x - player.x, s.y - (player.y + 8)) < 18) { shots.splice(i, 1); hurt(); continue; }
    if (s.x < cam - 40 || s.y > h + 40) shots.splice(i, 1);
  }
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (enemies[i].dead || enemies[i].x < cam - 80) enemies.splice(i, 1);
  }
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i];
    o.y += o.vy * dt;
    if (o.take) {
      power = Math.min(3, power + 1);
      burst(o.x, o.y, '#f0d2a0', 10);
      pad.tone(520, 0.12, 0.03, 'sine');
      orbs.splice(i, 1);
    }
  }
  spawnT -= dt;
  const live = enemies.filter((e) => !e.dead && e.kind !== 'boss').length;
  const cap = 16 + stage() * 4;
  if ((spawnT <= 0 || live < 12) && live < cap && !ended) {
    spawnT = Math.max(0.22, 0.48 - stage() * 0.06);
    const x = player.x + 200 + Math.random() * 260;
    const roll = Math.random();
    const st = stage();
    if (st >= 2 && roll < 0.28) spawn('fly', x);
    else if (st >= 2 && roll < 0.48) spawn('spit', x);
    else if (st >= 3 && roll < 0.66) spawn('brute', x);
    else spawn('walk', x);
  }
  if (!boss && !victory && runT > 78) {
    boss = spawn('boss', cam + w * 0.78);
  }
  for (const p of fx) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  for (let i = fx.length - 1; i >= 0; i--) if (fx[i].age > fx[i].life) fx.splice(i, 1);
  comboT = Math.max(0, comboT - dt);
  if (comboT <= 0) combo = 0;
  iframe = Math.max(0, iframe - dt);
  shake = Math.max(0, shake - dt * 18);
  let near = null;
  let bestD = 1e9;
  for (const e of enemies) {
    if (e.dead) continue;
    const sx = screenX(e.x);
    const sy = e.y;
    if (sx < 20 || sx > w - 10 || sy < 80 || sy > h - 20) continue;
    const d = Math.hypot(sx - psxSafe(), sy - (player.y + 8));
    if (d < bestD) { bestD = d; near = e; }
  }
  play.hintX = near ? Math.max(30, Math.min(w - 20, screenX(near.x))) : Math.min(w - 30, psxSafe() + 120);
  play.hintY = near ? Math.max(90, Math.min(h - 30, near.y)) : player.y - 10;
  play.px = psxSafe();
  play.py = player.y;
  play.jumpX = psxSafe();
  play.jumpY = Math.max(100, player.y - 130);
}

function psxSafe() { return screenX(player.x); }

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.6);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2a1c3a');
  sky.addColorStop(0.42, '#a56a48');
  sky.addColorStop(1, '#5a382c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const gy = groundY();
  for (let layer = 0; layer < 3; layer++) {
    const par = 0.2 + layer * 0.25;
    const span = 78 - layer * 10;
    const scroll = cam * par;
    ctx.fillStyle = ['#241824', '#3a2830', '#4a342c'][layer];
    for (let i = -1; i < 12; i++) {
      const x = i * span - (scroll % span);
      const bh = 120 + ((i * 53 + layer * 20) % 180);
      ctx.fillRect(x, gy - 30 - bh, span * 0.62, bh);
      ctx.fillStyle = 'rgba(226, 168, 96, 0.45)';
      ctx.fillRect(x + 10, gy - bh * 0.55, 12, 18);
      ctx.fillStyle = ['#241824', '#3a2830', '#4a342c'][layer];
    }
  }
  for (let i = 0; i < 56; i++) {
    const x = (i * 67 + runT * 36) % w;
    const y = (i * 41 + runT * 22) % (gy - 10);
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = i % 2 ? '#e7c49a' : '#c47858';
    ctx.beginPath();
    ctx.arc(x, y, 1.8 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#5a3a30';
  ctx.fillRect(0, gy, w, h - gy);
  ctx.fillStyle = '#6e4a38';
  for (let i = Math.floor(cam / 36); i < cam / 36 + w / 36 + 2; i++) {
    ctx.globalAlpha = 0.35;
    ctx.fillRect(i * 36 - cam % 36, gy, 34, 8 + (i % 4) * 3);
  }
  ctx.globalAlpha = 1;
  for (const p of platforms) {
    const x = screenX(p.x);
    if (x > w || x + p.w < 0) continue;
    ctx.fillStyle = '#7a5340';
    ctx.fillRect(x, gy - p.lift, p.w, 12);
    ctx.fillStyle = 'rgba(226, 181, 106, 0.35)';
    ctx.fillRect(x, gy - p.lift, p.w, 3);
  }
  if (!boss || boss.hp > 0) {
    const gx = screenX((boss ? boss.x : cam + 2200) );
    ctx.strokeStyle = 'rgba(226, 181, 106, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(Math.max(w * 0.7, Math.min(w + 40, gx)), gy - 70, 46, Math.PI, 0);
    ctx.stroke();
  }
  for (const s of shots) {
    ctx.fillStyle = 'rgba(226, 150, 90, 0.85)';
    ctx.beginPath();
    ctx.arc(screenX(s.x), s.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const e of enemies) {
    if (e.dead) continue;
    const x = screenX(e.x);
    ctx.fillStyle = e.kind === 'boss' ? '#6a4038' : e.kind === 'fly' ? '#a86858' : e.kind === 'brute' ? '#4a3030' : '#8a5848';
    ctx.beginPath();
    if (e.kind === 'fly') {
      ctx.ellipse(x, e.y, e.r + 10, e.r * 0.55, 0, 0, Math.PI * 2);
    } else if (e.kind === 'boss') {
      ctx.fillRect(x - 40, e.y - 60, 80, 90);
      ctx.fillStyle = '#e2b56a';
      ctx.globalAlpha = 0.8;
      ctx.fillRect(x - 18, e.y - 40, 12, 10);
      ctx.fillRect(x + 6, e.y - 40, 12, 10);
      ctx.globalAlpha = 1;
    } else {
      ctx.ellipse(x, e.y, e.r, e.r * 0.85, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    if (e.kind === 'boss') {
      ctx.fillStyle = 'rgba(226, 181, 106, 0.85)';
      ctx.fillRect(x - 36, e.y + 36, 72 * (e.hp / e.max), 4);
    }
  }
  for (const o of orbs) {
    ctx.fillStyle = '#f0d2a0';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(screenX(o.x), o.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  const px = screenX(player.x);
  const py = player.y;
  if (player.disks) {
    ctx.strokeStyle = 'rgba(226, 181, 106, 0.85)';
    ctx.lineWidth = 3 + power;
    for (const d of player.disks) {
      const tx = px + Math.cos(d.ang) * d.rad;
      const ty = py - 10 + Math.sin(d.ang) * d.rad;
      ctx.beginPath();
      ctx.moveTo(px + 8, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = '#e7c49a';
      ctx.beginPath();
      ctx.arc(tx, ty, 11 + power * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90, 50, 30, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(226, 181, 106, 0.85)';
      ctx.lineWidth = 3 + power;
    }
  }
  ctx.fillStyle = iframe > 0 && Math.sin(runT * 40) > 0 ? '#a08070' : '#3a2824';
  ctx.beginPath();
  ctx.moveTo(px, py - 8);
  ctx.lineTo(px - 16, py + player.h);
  ctx.lineTo(px + 18, py + player.h);
  ctx.fill();
  ctx.fillStyle = '#d7b48a';
  ctx.beginPath();
  ctx.arc(px + 2, py - 14, 8, 0, Math.PI * 2);
  ctx.fill();
  if (combo > 1) {
    ctx.fillStyle = 'rgba(226, 181, 106, 0.9)';
    ctx.fillRect(px - 20, py - 36, Math.min(40, combo * 3), 4);
  }
  for (const p of fx) {
    ctx.globalAlpha = Math.max(0, 0.6 * (1 - p.age / p.life));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(screenX(p.x), p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  const st = stage();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i < st ? '#e2b56a' : 'rgba(226,181,106,0.25)';
    ctx.fillRect(16 + i * 16, h - 28, 10, 6);
  }
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i < hp ? '#e7c49a' : 'rgba(231,196,154,0.2)';
    ctx.beginPath();
    ctx.arc(w - 24 - i * 14, h - 26, 4, 0, Math.PI * 2);
    ctx.fill();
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
    const alive = enemies.filter((e) => !e.dead).length + shots.length + 36;
    Object.assign(play, {
      ready: true, ended, score, best, combo, hp, stage: stage(), acted,
      count: alive, runT, mode: ended ? 'end' : 'run', err: play.err || '',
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
