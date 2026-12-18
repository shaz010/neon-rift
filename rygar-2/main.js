const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const play = (window.__PLAY = { ready: false, err: '' });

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

const STORE = 'rygar-2';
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
const touchLive = new Set();
let lastTouch = -1e9;
function down(id, x, y) {
  fingers.set(id, { id, x, y, sx: x, sy: y, moved: 0, t0: performance.now(), jumped: false });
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
  if (g.moved < 24 && g.age < 0.4) taps.push(g);
}
window.addEventListener('touchstart', (e) => {
  lastTouch = performance.now();
  touchLive.clear();
  for (let i = 0; i < e.touches.length; i++) touchLive.add(e.touches[i].identifier);
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    down('t' + t.identifier, t.clientX, t.clientY);
  }
}, { capture: true, passive: true });
window.addEventListener('touchmove', (e) => {
  lastTouch = performance.now();
  let across = false;
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    const g = fingers.get('t' + t.identifier);
    move('t' + t.identifier, t.clientX, t.clientY);
    if (g && Math.abs(t.clientX - g.sx) > Math.abs(t.clientY - g.sy) + 8 && g.moved > 12) across = true;
  }
  if (across && e.cancelable) e.preventDefault();
}, { capture: true, passive: false });
function endTouch(e) {
  lastTouch = performance.now();
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    up('t' + t.identifier, t.clientX, t.clientY);
  }
}
window.addEventListener('touchend', endTouch, { capture: true, passive: true });
window.addEventListener('touchcancel', endTouch, { capture: true, passive: true });
function dup(e) {
  return e.pointerType === 'touch' && (touchLive.size > 0 || performance.now() - lastTouch < 70);
}
window.addEventListener('pointerdown', (e) => {
  if (dup(e)) return;
  down('p' + e.pointerId, e.clientX, e.clientY);
}, true);
window.addEventListener('pointermove', (e) => {
  const id = 'p' + e.pointerId;
  if (!fingers.has(id)) return;
  if (e.pointerType !== 'touch' && e.buttons === 0) { up(id, e.clientX, e.clientY); return; }
  move(id, e.clientX, e.clientY);
}, true);
window.addEventListener('pointerup', (e) => {
  const id = 'p' + e.pointerId;
  if (!fingers.has(id)) return;
  if (dup(e)) { fingers.delete(id); return; }
  up(id, e.clientX, e.clientY);
}, true);

function hitButton(x, y) {
  if (x == null) return null;
  for (const b of document.querySelectorAll('[data-press]')) {
    const r = b.getBoundingClientRect();
    if (r.width < 2) continue;
    if (x >= r.left - 16 && x <= r.right + 16 && y >= r.top - 16 && y <= r.bottom + 16) return b;
  }
  return null;
}

const STAGES = ['OUTER RUINS', 'SUNKEN CAUSEWAY', 'SANCTUM GATE'];
let player, cam, enemies, shots, drops, sparks, platforms, totems;
let runT, score, combo, comboT, airCombo, acted, started, over, won;
let weapon, shake, freeze, bannerT, banner, boss, spawnT, kills, stageShown;

function groundY() { return h * 0.8; }

function reset() {
  player = { x: 160, y: groundY() - 58, vx: 0, vy: 0, face: 1, hp: 8, max: 8, grounded: true, iframe: 0, step: 0 };
  cam = 0;
  enemies = [];
  shots = [];
  drops = [];
  sparks = [];
  platforms = [];
  totems = [];
  runT = 0;
  score = 0;
  combo = 0;
  comboT = 0;
  airCombo = 0;
  acted = false;
  started = false;
  over = false;
  won = false;
  weapon = 0;
  shake = 0;
  freeze = 0;
  bannerT = 0;
  banner = '';
  boss = null;
  spawnT = 0.15;
  kills = 0;
  stageShown = 0;
  document.body.className = '';
  document.getElementById('endscore').textContent = '0';
  for (let i = 0; i < 6; i++) platforms.push(makeLedge(280 + i * 220, i));
  for (let i = 0; i < 3; i++) totems.push({ x: 520 + i * 640, y: groundY() - 54, hp: 3, broken: false });
  for (let i = 0; i < 14; i++) spawnEnemy(230 + (i % 7) * 22, i % 4 === 0 ? 'fly' : 'beast');
  paintHud();
}

function makeLedge(x, i) {
  const lift = 78 + (i % 3) * 62;
  return { x, y: groundY() - lift, w: 108 + (i % 2) * 36 };
}

function stageIndex() {
  if (runT < 26) return 0;
  if (runT < 52) return 1;
  if (runT < 74) return 2;
  return 3;
}

function spawnEnemy(x, kind, ledge) {
  const gy = groundY();
  const e = {
    kind, x, y: gy - 22, vx: -36 - stageIndex() * 10, vy: 0,
    hp: kind === 'shield' ? 6 : kind === 'shaman' ? 4 : kind === 'fly' ? 2 : 3,
    r: kind === 'beast' ? 22 : 18, hit: 0, stun: 0, phase: Math.random() * 6,
    shot: 1.2 + Math.random(), face: -1, dead: false,
  };
  if (kind === 'fly') e.y = gy - 150 - Math.random() * 150;
  if (ledge) e.y = ledge.y - 20;
  enemies.push(e);
  return e;
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    if (sparks.length > 90) return;
    const a = Math.random() * Math.PI * 2;
    const s = 40 + Math.random() * 120;
    sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, life: 0.32, age: 0, color, r: 2 + Math.random() * 3 });
  }
}

function showBanner(text) {
  banner = text;
  bannerT = 2.2;
  const el = document.getElementById('banner');
  el.textContent = text;
  el.classList.add('on');
}

function paintHud() {
  document.getElementById('hp').firstElementChild.style.width = Math.max(0, (player.hp / player.max) * 100) + '%';
  document.getElementById('combo').textContent = combo > 1 ? String(combo) : '0';
  document.getElementById('power').textContent = ['DISK', 'REACH', 'FLAME', 'TWIN'][weapon];
  document.getElementById('best').textContent = best ? String(best) : '';
  if (boss) document.getElementById('bossbar').firstElementChild.style.width = Math.max(0, (boss.hp / boss.max) * 100) + '%';
}

function endRun(didWin) {
  if (over || won) return;
  if (!acted) return;
  if (didWin) won = true;
  else over = true;
  if (score > best) {
    best = score;
    try { localStorage.setItem(STORE, String(best)); } catch (e) { /* ignore */ }
  }
  document.body.classList.add(didWin ? 'won' : 'over');
  document.getElementById('endscore').textContent = String(score);
  document.getElementById('endbest').textContent = best ? 'BEST ' + best : '';
  paintHud();
}

function hurt(fromX) {
  if (!acted || !started || runT < 1.1 || player.iframe > 0 || over || won) return;
  player.iframe = 0.85;
  player.hp -= 1;
  player.vx = (player.x < fromX ? -1 : 1) * 220;
  player.vy = -180;
  player.grounded = false;
  shake = 7;
  combo = 0;
  tone(80, 0.14, 0.05, 'sine');
  noise(160, 0.12, 0.05);
  paintHud();
  if (player.hp <= 0) endRun(false);
}

function hitEnemy(e, ang, dmg) {
  if (e.dead || e.hit > 0) return;
  if (e.kind === 'shield' && Math.sign(Math.cos(ang)) === e.face && Math.abs(Math.cos(ang)) > 0.4) {
    e.hit = 0.08;
    burst(e.x, e.y, '#c4b49a', 4);
    tone(140, 0.05, 0.03, 'triangle');
    return;
  }
  e.hit = 0.1;
  e.hp -= dmg;
  e.vx = Math.cos(ang) * (e.kind === 'boss' ? 40 : 320);
  e.vy = -160;
  e.stun = 0.25;
  if (freeze <= 0) freeze = 0.035;
  shake = Math.min(8, shake + 2.4);
  combo += 1;
  comboT = 1.4;
  score += 8 + Math.min(combo, 40);
  tone(170 + Math.min(combo, 16) * 14, 0.05, 0.03, 'triangle');
  burst(e.x, e.y, weapon >= 2 ? '#e09a62' : '#e7c48a', 7);
  if (e.hp <= 0) kill(e);
  paintHud();
}

function kill(e) {
  if (e.dead) return;
  e.dead = true;
  kills += 1;
  score += e.kind === 'boss' ? 800 : 30;
  burst(e.x, e.y, '#e7c48a', 14);
  noise(380, 0.1, 0.045);
  if (e.kind === 'shield' || e.kind === 'shaman' || kills % 8 === 0) {
    drops.push({ x: e.x, y: e.y - 8, kind: Math.min(3, weapon + 1), vy: -40 });
  }
  if (e.kind === 'boss') endRun(true);
}

function strike(x, y, ang, dmg) {
  for (const e of enemies) {
    if (e.dead) continue;
    if (Math.hypot(e.x - x, e.y - y) < e.r + 20) hitEnemy(e, ang, dmg);
  }
  for (const t of totems) {
    if (t.broken) continue;
    if (Math.hypot(t.x - x, t.y - y) < 28) {
      t.hp -= 1;
      burst(t.x, t.y, '#e7c48a', 5);
      if (t.hp <= 0) {
        t.broken = true;
        drops.push({ x: t.x, y: t.y - 10, kind: Math.min(3, weapon + 1), vy: -30 });
        score += 40;
      }
    }
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    if (Math.hypot(shots[i].x - x, shots[i].y - y) < 22) {
      burst(shots[i].x, shots[i].y, '#e7c48a', 3);
      shots.splice(i, 1);
      score += 3;
    }
  }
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
  const gy = groundY();
  const st = stageIndex();
  if (st !== stageShown && st < 3) {
    stageShown = st;
    showBanner(STAGES[st]);
    tone(220 + st * 40, 0.2, 0.03, 'triangle');
  }
  if (st === 3 && !boss) {
    boss = {
      kind: 'boss', x: player.x + 280, y: gy - 78, hp: 220, max: 220, r: 46,
      hit: 0, phase: 1, timer: 1.2, state: 'idle', attack: 'wave', vx: 0, dead: false, face: -1,
    };
    enemies.push(boss);
    document.body.classList.add('boss');
    showBanner('SANCTUM WARDEN');
    tone(70, 0.4, 0.05, 'sine');
  }

  const liveFingers = [...fingers.values()].filter((f) => !hitButton(f.sx, f.sy));
  const f = liveFingers[0];
  const sx = player.x - cam;
  if (f) {
    begin();
    acted = true;
    const dx = f.x - sx;
    const held = (performance.now() - f.t0) / 1000;
    if (f.sy > h * 0.72) player.vx = Math.max(-260, Math.min(320, (f.x - w * 0.5) * 2.2));
    if (Math.abs(dx) > 8) player.face = dx > 0 ? 1 : -1;
    if (!f.jumped && held < 0.18 && f.sy < player.y - 28 && player.grounded) {
      f.jumped = true;
      player.vy = -780;
      player.grounded = false;
      airCombo = 0;
      tone(260, 0.06, 0.025, 'sine');
    }
  } else player.vx *= 0.82;

  player.vy += 2500 * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.step += Math.abs(player.vx) * dt * 0.04;
  let landed = false;
  if (player.y > gy - 58) {
    player.y = gy - 58;
    if (!player.grounded && player.vy > 200) noise(90, 0.05, 0.03);
    player.vy = 0;
    player.grounded = true;
    landed = true;
  }
  for (const p of platforms) {
    if (player.vy > 0 && player.x > p.x && player.x < p.x + p.w && player.y + 58 >= p.y && player.y + 58 <= p.y + 20) {
      player.y = p.y - 58;
      player.vy = 0;
      player.grounded = true;
    }
  }
  if (player.grounded) airCombo = 0;
  cam += (player.x - w * 0.32 - cam) * Math.min(1, dt * 5);

  if (player.vy > 80) {
    for (const e of enemies) {
      if (e.dead || e.kind === 'fly') continue;
      const feet = player.y + 58;
      if (Math.abs(e.x - player.x) < e.r + 16 && feet > e.y - e.r && feet < e.y + 8) {
        e.hp -= 2;
        e.stun = 0.45;
        e.hit = 0.1;
        player.vy = -560;
        player.grounded = false;
        airCombo += 1;
        combo += 1 + airCombo;
        comboT = 1.5;
        score += 20 + airCombo * 8;
        burst(e.x, e.y - e.r, '#e7c48a', 8);
        noise(220, 0.07, 0.045);
        if (e.hp <= 0) kill(e);
      }
    }
  }

  const reach = 78 + weapon * 36;
  let aim = player.face > 0 ? 0 : Math.PI;
  let lashing = false;
  if (f && (performance.now() - f.t0) / 1000 > 0.04) {
    aim = Math.atan2(f.y - (player.y + 18), f.x - sx);
    lashing = true;
  }
  player.aim = aim;
  player.lash = lashing ? 1 : 0.22;
  const disks = weapon >= 3 ? 2 : 1;
  for (let d = 0; d < disks; d++) {
    const ang = aim + d * Math.PI + Math.sin(runT * 14) * (lashing ? 0.28 : 0.05);
    const rad = 24 + reach * player.lash;
    if (lashing) {
      for (let s = 1; s <= 7; s++) {
        const k = s / 7;
        strike(player.x + Math.cos(ang) * rad * k, player.y + 16 + Math.sin(ang) * rad * k, ang, 1);
      }
    }
    if (d === 0) {
      player.diskX = player.x + Math.cos(ang) * rad;
      player.diskY = player.y + 16 + Math.sin(ang) * rad;
      player.diskAng = ang;
      player.diskRad = rad;
    }
  }
  if (!lashing) {
    player.diskX = player.x + player.face * 28;
    player.diskY = player.y + 28;
  }

  for (const e of enemies) {
    if (e.dead) continue;
    e.hit = Math.max(0, e.hit - dt);
    e.stun = Math.max(0, e.stun - dt);
    if (e.kind === 'boss') {
      updateBoss(e, dt, gy);
    } else if (e.stun <= 0) {
      if (e.kind === 'fly') {
        e.x += e.vx * dt;
        e.y += Math.sin(runT * 3.2 + e.phase) * 46 * dt;
      } else {
        e.x += (e.kind === 'beast' ? e.vx * 1.35 : e.vx) * dt;
        e.y += e.vy * dt;
        e.vy += 1600 * dt;
        const floor = floorUnder(e.x, gy);
        if (e.y > floor - 18) { e.y = floor - 18; e.vy = 0; }
        if (e.kind === 'shaman') {
          e.shot -= dt;
          if (e.shot <= 0) {
            e.shot = Math.max(0.7, 1.5 - st * 0.2);
            shots.push({ x: e.x, y: e.y - 10, vx: (player.x - e.x) > 0 ? 180 : -180, vy: -40 });
          }
        }
      }
    }
    if ((!acted || runT < 1.4) && e.x < player.x + 110) e.x = player.x + 110;
    if (e.kind !== 'boss' && Math.hypot(e.x - player.x, e.y - (player.y + 20)) < e.r + 12 && player.vy < 60) hurt(e.x);
  }

  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (Math.hypot(s.x - player.x, s.y - (player.y + 20)) < 16) { shots.splice(i, 1); hurt(s.x); continue; }
    if (s.x < cam - 30 || s.x > cam + w + 30) shots.splice(i, 1);
  }

  spawnT -= dt;
  const live = enemies.filter((e) => !e.dead && e.kind !== 'boss').length;
  const onScreen = enemies.filter((e) => !e.dead && e.x > cam - 10 && e.x < cam + w + 10).length;
  const want = boss ? 10 : 14 + st * 2;
  if (onScreen < 8) spawnT = Math.min(spawnT, 0);
  if (spawnT <= 0 && (live < want || onScreen < 8) && live < want + 8) {
    spawnT = boss ? 1.1 : Math.max(0.28, 0.55 - st * 0.08);
    if (live < 12) spawnEnemy(cam + w * 0.62 + Math.random() * Math.max(30, w * 0.3), st >= 1 ? 'fly' : 'beast');
    const x = cam + w * 0.55 + Math.random() * Math.max(40, w * 0.4);
    const roll = Math.random();
    let kind = 'beast';
    if (st >= 1 && roll < 0.25) kind = 'fly';
    else if (st >= 1 && roll < 0.45) kind = 'shield';
    else if (st >= 2 && roll < 0.68) kind = 'shaman';
    const ledge = platforms.find((p) => p.x > player.x + 80 && p.x < player.x + 420);
    spawnEnemy(x, kind, kind !== 'fly' && ledge && Math.random() < 0.35 ? ledge : null);
    if (platforms.length < 40 && platforms[platforms.length - 1].x < player.x + 900) {
      platforms.push(makeLedge(platforms[platforms.length - 1].x + 200 + Math.random() * 80, platforms.length));
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    if (enemies[i].dead || (enemies[i].kind !== 'boss' && enemies[i].x < cam - 60)) enemies.splice(i, 1);
  }
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.vy += 400 * dt;
    d.y += d.vy * dt;
    if (d.y > gy - 16) { d.y = gy - 16; d.vy = 0; }
    if (Math.hypot(d.x - player.x, d.y - (player.y + 24)) < 32) {
      weapon = Math.max(weapon, d.kind);
      drops.splice(i, 1);
      score += 50;
      tone(520, 0.12, 0.035, 'sine');
      burst(player.x, player.y, '#e7c48a', 10);
      paintHud();
    }
  }
  for (const s of sparks) {
    s.age += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
  for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].age > sparks[i].life) sparks.splice(i, 1);

  comboT = Math.max(0, comboT - dt);
  if (comboT <= 0) combo = 0;
  player.iframe = Math.max(0, player.iframe - dt);
  shake = Math.max(0, shake - dt * 16);
  bannerT = Math.max(0, bannerT - dt);
  if (bannerT <= 0) document.getElementById('banner').classList.remove('on');

  const near = nearest();
  play.hintX = near ? Math.max(24, Math.min(w - 16, near.x - cam)) : Math.min(w - 20, sx + 140);
  play.hintY = near ? Math.max(90, Math.min(h - 24, near.y)) : player.y;
  play.px = sx;
  play.py = player.y;
  play.jumpX = sx;
  play.jumpY = Math.max(110, player.y - 120);
  play.boss = !!boss && !boss.dead;
  play.bossTelegraph = boss && boss.state === 'telegraph' ? boss.attack : '';
  paintHud();
}

function floorUnder(x, gy) {
  let floor = gy;
  for (const p of platforms) {
    if (x > p.x && x < p.x + p.w && p.y < floor) floor = p.y;
  }
  return floor;
}

function nearest() {
  let bestE = null;
  let bestD = 1e9;
  for (const e of enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d < bestD) { bestD = d; bestE = e; }
  }
  return bestE;
}

function updateBoss(b, dt, gy) {
  b.phase = b.hp > 146 ? 1 : b.hp > 73 ? 2 : 3;
  b.timer -= dt;
  const dx = player.x - b.x;
  if (b.state === 'idle') {
    if (Math.abs(dx) > 90) b.x += Math.sign(dx) * (70 + b.phase * 16) * dt;
    if (b.x > player.x + 160) b.x = player.x + 160;
    if (b.x < player.x - 160) b.x = player.x - 160;
    if (b.timer <= 0) {
      b.state = 'telegraph';
      b.timer = 0.75;
      b.attack = b.phase === 1 ? 'wave' : b.phase === 2 ? 'volley' : (Math.random() < 0.5 ? 'leap' : 'volley');
    }
  } else if (b.state === 'telegraph') {
    if (b.timer <= 0) {
      b.state = 'attack';
      b.timer = 0.45;
      if (b.attack === 'wave') {
        shots.push({ x: b.x, y: gy - 12, vx: -220, vy: 0, wave: true });
        shots.push({ x: b.x, y: gy - 12, vx: 220, vy: 0, wave: true });
        noise(70, 0.16, 0.05);
      } else if (b.attack === 'volley') {
        for (let i = -2; i <= 2; i++) shots.push({ x: b.x, y: b.y - 20, vx: Math.sign(dx || -1) * 200, vy: i * 46 });
      } else {
        b.vy = -420;
        b.vx = Math.sign(dx || -1) * 180;
      }
    }
  } else {
    if (b.attack === 'leap') {
      b.vy = (b.vy || 0) + 1400 * dt;
      b.x += (b.vx || 0) * dt;
      b.y += b.vy * dt;
      if (b.y > gy - 78) { b.y = gy - 78; b.vy = 0; }
    }
    if (b.timer <= 0) { b.state = 'idle'; b.timer = Math.max(0.45, 1.15 - b.phase * 0.15); }
  }
  if (Math.hypot(b.x - player.x, b.y - player.y) < 28) hurt(b.x);
}

function drawTemple(scroll, base, color, scale) {
  ctx.fillStyle = color;
  for (let i = -1; i < 9; i++) {
    const x = i * 86 - (scroll % 86);
    const bh = (70 + ((i * 29) % 90)) * scale;
    ctx.fillRect(x, base - bh, 54 * scale, bh);
    ctx.beginPath();
    ctx.moveTo(x - 6, base - bh);
    ctx.lineTo(x + 27 * scale, base - bh - 22 * scale);
    ctx.lineTo(x + 54 * scale + 6, base - bh);
    ctx.fill();
  }
}

function drawWarrior() {
  const x = player.x - cam;
  const y = player.y;
  const face = player.face;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * 1.35, 1.35);
  const flap = Math.sin(player.step * 8) * (player.grounded ? 6 : 2);
  ctx.fillStyle = '#6a3040';
  ctx.beginPath();
  ctx.moveTo(-4, 16);
  ctx.quadraticCurveTo(-28 - flap, 34, -18, 56);
  ctx.lineTo(-2, 50);
  ctx.fill();
  ctx.fillStyle = '#3a2a28';
  ctx.fillRect(-8, 40, 7, 18);
  ctx.fillRect(3, 40, 7, 18);
  ctx.fillStyle = '#c4a070';
  ctx.fillRect(-11, 18, 24, 24);
  ctx.fillStyle = '#8a6248';
  ctx.fillRect(-11, 28, 24, 4);
  ctx.fillStyle = '#e0c2a0';
  ctx.beginPath();
  ctx.arc(2, 10, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a4030';
  ctx.beginPath();
  ctx.moveTo(-8, 8);
  ctx.lineTo(2, -4);
  ctx.lineTo(12, 8);
  ctx.fill();
  ctx.restore();

  if (player.diskX != null) {
    const dx = player.diskX - cam;
    const dy = player.diskY;
    ctx.strokeStyle = 'rgba(224, 176, 106, 0.35)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(x + 6 * face, y + 22, player.diskRad || 30, player.diskAng - 0.7, player.diskAng + 0.15);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(231, 196, 138, 0.9)';
    ctx.lineWidth = 3;
    const segs = 8;
    for (let i = 0; i < segs; i++) {
      const k = i / segs;
      const k2 = (i + 0.55) / segs;
      ctx.beginPath();
      ctx.moveTo(x + (dx - x) * k, y + 22 + (dy - y - 22) * k);
      ctx.lineTo(x + (dx - x) * k2, y + 22 + (dy - y - 22) * k2);
      ctx.stroke();
    }
    ctx.fillStyle = weapon >= 2 ? '#e09a62' : '#e7c48a';
    ctx.beginPath();
    ctx.arc(dx, dy, 12 + weapon, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6248';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + runT * 6;
      ctx.beginPath();
      ctx.moveTo(dx + Math.cos(a) * 10, dy + Math.sin(a) * 10);
      ctx.lineTo(dx + Math.cos(a) * 16, dy + Math.sin(a) * 16);
      ctx.stroke();
    }
  }
}

function drawEnemy(e) {
  const x = e.x - cam;
  const y = e.y;
  if (e.kind === 'boss') {
    ctx.fillStyle = e.state === 'telegraph' ? '#6a4058' : '#3a2838';
    ctx.beginPath();
    ctx.moveTo(x - 42, y + 40);
    ctx.lineTo(x - 34, y - 78);
    ctx.lineTo(x + 34, y - 78);
    ctx.lineTo(x + 42, y + 40);
    ctx.fill();
    ctx.fillStyle = '#5a3848';
    ctx.beginPath();
    ctx.moveTo(x - 52, y - 74);
    ctx.lineTo(x - 28, y - 118);
    ctx.lineTo(x, y - 86);
    ctx.lineTo(x + 28, y - 118);
    ctx.lineTo(x + 52, y - 74);
    ctx.fill();
    ctx.fillStyle = '#e0b06a';
    ctx.fillRect(x - 18, y - 52, 12, 8);
    ctx.fillRect(x + 8, y - 52, 12, 8);
    ctx.fillStyle = '#8a6248';
    ctx.fillRect(x - 58, y - 10, 16, 52);
    ctx.fillRect(x + 42, y - 10, 16, 52);
    ctx.fillStyle = '#c4a070';
    ctx.fillRect(x - 22, y - 20, 44, 8);
    if (e.state === 'telegraph') {
      ctx.strokeStyle = 'rgba(224, 150, 100, 0.7)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y + 20, 70, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }
  if (e.kind === 'fly') {
    const flap = Math.sin(runT * 10 + e.phase) * 8;
    ctx.fillStyle = '#c4896a';
    ctx.beginPath();
    ctx.ellipse(x, y, 16, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a5848';
    ctx.beginPath();
    ctx.ellipse(x - 4, y - 6, 18, 5 + flap * 0.2, -0.4, 0, Math.PI * 2);
    ctx.ellipse(x + 6, y - 6, 16, 5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (e.kind === 'shield') {
    ctx.fillStyle = '#6a5848';
    ctx.fillRect(x - 10, y - 16, 20, 32);
    ctx.fillStyle = '#8a9098';
    ctx.beginPath();
    ctx.ellipse(x + e.face * 14, y, 8, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0c2a0';
    ctx.beginPath();
    ctx.arc(x, y - 20, 7, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (e.kind === 'shaman') {
    ctx.fillStyle = '#5a4868';
    ctx.beginPath();
    ctx.moveTo(x, y - 22);
    ctx.lineTo(x - 14, y + 16);
    ctx.lineTo(x + 14, y + 16);
    ctx.fill();
    ctx.strokeStyle = '#c4a070';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 14);
    ctx.lineTo(x + 16, y - 24);
    ctx.stroke();
    ctx.fillStyle = '#e0b06a';
    ctx.beginPath();
    ctx.arc(x + 16, y - 26, 4, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#8a4038';
  ctx.beginPath();
  ctx.ellipse(x, y, 26, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6a3028';
  ctx.beginPath();
  ctx.moveTo(x + 10, y - 8);
  ctx.quadraticCurveTo(x + 28, y - 28, x + 34, y - 6);
  ctx.lineTo(x + 18, y - 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 4, y - 12);
  ctx.quadraticCurveTo(x + 8, y - 32, x + 18, y - 10);
  ctx.fill();
  ctx.fillStyle = '#e0b06a';
  ctx.beginPath();
  ctx.arc(x + 14, y - 4, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2420';
  ctx.fillRect(x - 16, y + 8, 6, 12);
  ctx.fillRect(x + 6, y + 8, 6, 12);
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.5);
  const gy = groundY();
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2a243c');
  sky.addColorStop(0.48, '#a86a48');
  sky.addColorStop(1, '#4a3028');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  drawTemple(cam * 0.18, gy - 150, '#3a2c40', 1.15);
  drawTemple(cam * 0.4, gy - 70, '#4a3438', 0.9);
  ctx.strokeStyle = 'rgba(90, 58, 52, 0.85)';
  ctx.lineWidth = 10;
  for (let i = -1; i < 6; i++) {
    const x = i * 150 - ((cam * 0.62) % 150);
    ctx.beginPath();
    ctx.arc(x + 40, gy - 8, 46, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#5a3c34';
    ctx.fillRect(x - 8, gy - 54, 12, 54);
    ctx.fillRect(x + 76, gy - 54, 12, 54);
  }
  for (let i = 0; i < 48; i++) {
    const x = (i * 71 + runT * 28) % w;
    const y = (i * 47 + runT * 16) % (gy - 20);
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = i % 2 ? '#e7c48a' : '#c47858';
    ctx.beginPath();
    ctx.arc(x, y, 1.6 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(90, 60, 70, 0.18)';
  ctx.fillRect(0, gy - 36, w, 36);
  ctx.fillStyle = '#5a3c32';
  ctx.fillRect(0, gy, w, h - gy);
  ctx.fillStyle = '#6e4c3c';
  for (let i = Math.floor(cam / 32); i < cam / 32 + w / 32 + 2; i++) {
    ctx.fillRect(i * 32 - (cam % 32), gy, 30, 7);
  }
  for (const p of platforms) {
    const x = p.x - cam;
    if (x > w || x + p.w < 0) continue;
    ctx.fillStyle = '#7a5644';
    ctx.fillRect(x, p.y, p.w, 14);
    ctx.fillStyle = '#c4a070';
    ctx.fillRect(x, p.y, p.w, 3);
    ctx.fillStyle = '#4a342c';
    ctx.fillRect(x + 8, p.y + 14, 8, gy - p.y - 14);
  }
  for (const t of totems) {
    if (t.broken) continue;
    const x = t.x - cam;
    ctx.fillStyle = '#6a4a38';
    ctx.fillRect(x - 10, t.y - 36, 20, 48);
    ctx.fillStyle = '#e0b06a';
    ctx.fillRect(x - 6, t.y - 28, 12, 8);
  }
  for (const s of shots) {
    ctx.fillStyle = s.wave ? 'rgba(196, 106, 74, 0.8)' : 'rgba(196, 140, 110, 0.9)';
    ctx.beginPath();
    ctx.arc(s.x - cam, s.y, s.wave ? 10 : 6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const e of enemies) if (!e.dead) drawEnemy(e);
  for (const d of drops) {
    ctx.fillStyle = '#e7c48a';
    ctx.beginPath();
    ctx.arc(d.x - cam, d.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(231, 196, 138, 0.6)';
    ctx.beginPath();
    ctx.arc(d.x - cam, d.y, 13, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (player.iframe <= 0 || Math.sin(runT * 30) > 0) drawWarrior();
  for (const s of sparks) {
    ctx.globalAlpha = Math.max(0, 0.65 * (1 - s.age / s.life));
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x - cam, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

let last = performance.now();
function frame(now) {
  const raw = Math.min(0.033, (now - last) / 1000);
  last = now;
  let dt = raw;
  if (freeze > 0) { dt *= 0.4; freeze -= raw; }
  try {
    for (const t of taps.splice(0)) {
      const b = hitButton(t.x, t.y);
      if (b && b.dataset.press === 'restart') reset();
      else if (!started) begin();
    }
    if (started && !over && !won) update(dt);
    draw();
    const live = enemies.filter((e) => !e.dead).length;
    Object.assign(play, {
      ready: true, started, acted, over, won, hp: player.hp, score, combo, weapon,
      stage: stageIndex(), boss: !!(boss && !boss.dead), bossHp: boss ? boss.hp : 0,
      count: live + shots.length, runT, err: play.err || '',
      px: player.x - cam, py: player.y,
      hintX: play.hintX || (player.x - cam + 120), hintY: play.hintY || player.y,
      jumpX: player.x - cam, jumpY: Math.max(110, player.y - 120),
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
