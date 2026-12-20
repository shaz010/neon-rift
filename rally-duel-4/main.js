import * as THREE from 'three';

const canvas = document.getElementById('c');
const play = (window.__PLAY = { ready: false, err: '', three: '' });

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
function bassImpact(strength) {
  if (!AC) return;
  const t = AC.currentTime;
  const s = strength || 1;
  const boom = AC.createOscillator();
  boom.type = 'sine';
  boom.frequency.setValueAtTime(92, t);
  boom.frequency.exponentialRampToValueAtTime(34, t + 0.22);
  const bg = AC.createGain();
  bg.gain.setValueAtTime(0.0001, t);
  bg.gain.exponentialRampToValueAtTime(0.16 * s, t + 0.012);
  bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  boom.connect(bg).connect(AC.destination);
  boom.start(t);
  boom.stop(t + 0.3);
  const sub = AC.createOscillator();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(48, t);
  const sg = AC.createGain();
  sg.gain.setValueAtTime(0.0001, t);
  sg.gain.exponentialRampToValueAtTime(0.11 * s, t + 0.018);
  sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
  sub.connect(sg).connect(AC.destination);
  sub.start(t);
  sub.stop(t + 0.36);
  noise(90, 0.1, 0.045 * s);
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x0c2230, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0c2230, 16, 48);
scene.background = new THREE.Color(0x0c2230);
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 80);
scene.add(new THREE.HemisphereLight(0xb7d4dc, 0x2a1c12, 1.15));
const key = new THREE.DirectionalLight(0xffd2a0, 1.55);
key.position.set(4, 8, 6);
scene.add(key);
const rim = new THREE.DirectionalLight(0x6ec8c0, 0.45);
rim.position.set(-5, 3, -4);
scene.add(rim);

const COURT_W = 7.4;
const COURT_L = 15.2;
const R = 0.28;
const root = new THREE.Group();
scene.add(root);

const floor = new THREE.Mesh(
  new THREE.BoxGeometry(COURT_W + 0.4, 0.18, COURT_L + 0.6),
  new THREE.MeshStandardMaterial({ color: 0x1a4a54, roughness: 0.42, metalness: 0.28, emissive: 0x123840, emissiveIntensity: 0.45 })
);
floor.position.y = -0.1;
root.add(floor);
const mid = new THREE.Mesh(
  new THREE.BoxGeometry(COURT_W - 0.4, 0.02, 0.06),
  new THREE.MeshBasicMaterial({ color: 0xd7b06a })
);
mid.position.y = 0.02;
root.add(mid);

const walls = [];
for (const side of [-1, 1]) {
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 1.7, COURT_L),
    new THREE.MeshPhysicalMaterial({
      color: 0x1c4c58, transparent: true, opacity: 0.38, roughness: 0.18, metalness: 0.4,
      emissive: 0x1a6a72, emissiveIntensity: 0.25, side: THREE.DoubleSide,
    })
  );
  wall.position.set(side * (COURT_W / 2 + 0.08), 0.75, 0);
  root.add(wall);
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 1.74, COURT_L),
    new THREE.MeshBasicMaterial({ color: 0xe0b56a })
  );
  edge.position.set(side * (COURT_W / 2 + 0.2), 0.78, 0);
  root.add(edge);
  walls.push({ mesh: wall, edge, side, glow: 0 });
}

const zone = new THREE.Mesh(
  new THREE.RingGeometry(1.15, 1.55, 40),
  new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
);
zone.rotation.x = -Math.PI / 2;
zone.position.set(0, 0.04, 5.3);
root.add(zone);
const sweet = new THREE.Mesh(
  new THREE.RingGeometry(0.42, 0.62, 36),
  new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.15, side: THREE.DoubleSide })
);
sweet.rotation.x = -Math.PI / 2;
sweet.position.set(0, 0.05, 5.3);
root.add(sweet);

function makeOrb(color, emissive) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(R, 24, 18),
    new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 1.15, roughness: 0.25, metalness: 0.35 })
  );
  root.add(mesh);
  const glow = new THREE.PointLight(emissive, 2.0, 8);
  mesh.add(glow);
  const trail = [];
  for (let i = 0; i < 10; i++) {
    const g = new THREE.Mesh(
      new THREE.SphereGeometry(R * (0.7 - i * 0.05), 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.28 - i * 0.02 })
    );
    root.add(g);
    trail.push(g);
  }
  return {
    mesh, trail, live: false, towardPlayer: true, bank: 0, pierce: false, over: false, primary: true,
    wallBounces: 0, releaseT: 0, stallZ: 0,
    pos: new THREE.Vector3(0, 0.55, -5.2),
    vel: new THREE.Vector3(),
    spin: new THREE.Vector3(),
  };
}
const primary = makeOrb(0xffc878, 0xff9a3c);
const bonus = makeOrb(0xffb070, 0xff6a48);
bonus.mesh.visible = false;
bonus.trail.forEach((g) => { g.visible = false; });
const ghost = makeOrb(0xd8c8ff, 0x8a6ad0);
ghost.mesh.material.transparent = true;
ghost.mesh.material.opacity = 0.38;
ghost.mesh.visible = false;
ghost.trail.forEach((g) => { g.visible = false; });
ghost.mesh.children.forEach((c) => { if (c.isLight) c.intensity = 0.4; });

const teleRing = new THREE.Mesh(
  new THREE.RingGeometry(0.95, 1.18, 36),
  new THREE.MeshBasicMaterial({ color: 0xc9a0ff, transparent: true, opacity: 0, side: THREE.DoubleSide })
);
teleRing.rotation.x = -Math.PI / 2;
root.add(teleRing);
const flares = [-1, 1].map((side) => {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0 })
  );
  m.position.set(side * 1.6, 0.7, -5.6);
  root.add(m);
  return m;
});
const aimDots = [];
for (let i = 0; i < 18; i++) {
  const d = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0 })
  );
  root.add(d);
  aimDots.push(d);
}

const preview = [];
for (let i = 0; i < 8; i++) {
  const g = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0x8fe0d4, transparent: true, opacity: 0 })
  );
  root.add(g);
  preview.push(g);
}

const rival = new THREE.Group();
rival.position.set(0, 0.7, -6.3);
root.add(rival);
const body = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.72, 0),
  new THREE.MeshStandardMaterial({ color: 0xc46a58, emissive: 0x8a3a32, emissiveIntensity: 0.55, metalness: 0.45, roughness: 0.3 })
);
rival.add(body);
const shields = [];
for (let i = 0; i < 3; i++) {
  const sh = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.85, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xd7b06a, emissive: 0xa87438, emissiveIntensity: 0.45, metalness: 0.6, roughness: 0.25 })
  );
  rival.add(sh);
  shields.push({ mesh: sh, hp: 2, alive: true });
}

const prisms = [];
for (let i = 0; i < 3; i++) {
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({
      color: 0x7fd4c8, emissive: 0x2a8a82, emissiveIntensity: 0.7, metalness: 0.4, roughness: 0.2,
      transparent: true, opacity: 0.82,
    })
  );
  mesh.visible = false;
  root.add(mesh);
  prisms.push({ mesh, baseX: 0, cool: 0, live: false });
}

const shock = new THREE.Mesh(
  new THREE.RingGeometry(0.2, 0.38, 40),
  new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0, side: THREE.DoubleSide })
);
shock.rotation.x = -Math.PI / 2;
shock.position.y = 0.08;
root.add(shock);

const shards = [];
const state = {
  hp: 5, score: 0, act: 0, rally: 0, coreHp: 22, coreMax: 22,
  started: false, acted: false, over: false, won: false,
  hitstop: 0, shake: 0, vignette: 0, iframe: 0,
  shieldSpin: 0, serveT: 0.4, fovKick: 0, camPunch: 0,
  frenzy: 0, frenzySpawn: 0, shockT: 0, shockHit: false, shockX: 0, shockZ: 0,
  sweet: 0, overcharge: false,
  tele: '', teleT: 0, feint: false, split: false, counter: false, aim: false, lostCell: -1, serves: 0,
  tilt: false, ax: 0, az: 0, gamma: 0, beta: 45, beta0: 45, gamma0: 0, released: false, curved: false,
  stallTest: false,
};

function shieldCount() { return state.act === 0 ? 1 : 2; }
function coreFor(act) { return act === 0 ? 22 : act === 1 ? 26 : 30; }
function speedScale() {
  const r = state.rally;
  if (r < 2) return 1;
  if (r < 4) return 1.25;
  if (r < 7) return 1.5;
  return Math.min(2.35, 2 + (r - 7) * 0.05);
}
function setBanner(text, ms) {
  const el = document.getElementById('banner');
  el.textContent = text || '';
  el.classList.toggle('show', !!text);
  if (text && ms) setTimeout(() => { if (el.textContent === text) el.classList.remove('show'); }, ms);
}
function setHull() {
  const rootEl = document.getElementById('hull');
  rootEl.classList.toggle('low', state.hp <= 2);
  if (rootEl.children.length !== 5) {
    rootEl.innerHTML = '';
    for (let i = 0; i < 5; i++) rootEl.appendChild(document.createElement('i'));
  }
  [...rootEl.children].forEach((cell, i) => {
    cell.className = i >= state.hp ? (i === state.lostCell ? 'lost' : 'off') : '';
  });
}
function hud() {
  document.getElementById('score').textContent = String(Math.round(state.score));
  document.getElementById('rally').textContent = speedScale().toFixed(2).replace(/0$/, '') + 'x';
  const shieldLeft = shields.filter((s) => s.alive).reduce((n, s) => n + s.hp, 0);
  const max = state.coreMax + shieldCount() * 4;
  document.getElementById('rivalfill').style.width = Math.max(0, ((state.coreHp + shieldLeft) / max) * 100) + '%';
  document.getElementById('vignette').style.opacity = String(state.vignette * 0.9);
}
function layoutPrisms() {
  const n = state.act === 0 ? 1 : state.act === 1 ? 2 : 3;
  const spots = state.act === 0 ? [-2.45] : state.act === 1 ? [-2.5, 2.5] : [-2.55, 2.55, 0];
  prisms.forEach((p, i) => {
    p.live = i < n;
    p.mesh.visible = p.live;
    p.baseX = spots[i] || 0;
    p.mesh.position.set(p.baseX, 0.55, state.act === 2 && i === 2 ? 0.8 : 0.15);
    p.cool = 0;
  });
}
function resetShields() {
  const n = shieldCount();
  shields.forEach((s, i) => {
    s.alive = i < n;
    s.hp = 4;
    s.mesh.visible = s.alive;
    s.mesh.material.emissiveIntensity = 0.45;
  });
}
function hideBonus() {
  bonus.live = false;
  bonus.mesh.visible = false;
  bonus.trail.forEach((g) => { g.visible = false; });
}
function reset() {
  state.hp = 5; state.score = 0; state.act = 0; state.rally = 0;
  state.coreHp = 22; state.coreMax = 22;
  state.started = false; state.acted = false; state.over = false; state.won = false;
  state.hitstop = 0; state.shake = 0; state.vignette = 0; state.iframe = 0;
  state.serveT = 0.5; state.fovKick = 0; state.camPunch = 0;
  state.frenzy = 0; state.frenzySpawn = 0; state.shockT = 0; state.overcharge = false;
  state.tele = ''; state.teleT = 0; state.feint = false; state.split = false; state.counter = false; state.aim = false; state.lostCell = -1; state.serves = 0;
  state.released = false; state.curved = false;
  ghost.live = false; ghost.mesh.visible = false;
  primary.live = false; primary.pos.set(0, 0.55, -5.2); primary.vel.set(0, 0, 0); primary.spin.set(0, 0, 0);
  hideBonus();
  resetShields();
  layoutPrisms();
  rival.visible = true;
  document.body.className = '';
  setHull(); hud(); setBanner('');
  sync();
}
function begin() {
  if (state.started) return;
  state.started = true;
  state.acted = true;
  document.body.classList.add('playing');
  setBanner('ACT I · OPEN COURT', 1800);
  serve(primary, true);
}
function serve(orb, isPrimary) {
  orb.live = true;
  orb.primary = isPrimary;
  orb.towardPlayer = true;
  orb.bank = 0;
  orb.wallBounces = 0;
  orb.releaseT = 0;
  orb.pierce = false;
  orb.over = false;
  orb.feint = false;
  orb.mesh.visible = true;
  orb.trail.forEach((g) => { g.visible = true; });
  const speed = 6.2 * speedScale();
  const curve = state.act >= 2 ? (Math.random() < 0.5 ? -1.05 : 1.05) : 0;
  orb.pos.set((Math.random() - 0.5) * 1.4, 0.55, -5.1);
  orb.vel.set((Math.random() - 0.5) * 1.2 + curve * 0.4, 0, speed);
  orb.spin.set(0, curve, 0);
  tone(240 + state.rally * 8, 0.08, 0.03, 'triangle');
}
function beginTelegraph() {
  const split = state.act >= 1 && state.rally % 3 === 2;
  state.tele = split ? 'split' : 'curve';
  state.teleT = 0.72;
  setBanner(split ? 'SPLIT VOLLEY' : 'CURVEBALL FEINT', 700);
  tone(split ? 210 : 180, 0.16, 0.035, 'sine');
}
function launchTelegraph() {
  const kind = state.tele;
  state.tele = '';
  serve(primary, true);
  if (kind === 'curve') {
    primary.feint = true;
    state.feint = true;
    primary.spin.y = (Math.random() < 0.5 ? -1 : 1) * (1.7 + state.act * 0.25);
    primary.vel.x = -Math.sign(primary.spin.y) * 0.6;
  } else if (kind === 'split') {
    state.split = true;
    ghost.live = true;
    ghost.primary = false;
    ghost.towardPlayer = true;
    ghost.pos.copy(primary.pos);
    ghost.pos.x += primary.pos.x >= 0 ? -1.5 : 1.5;
    ghost.vel.copy(primary.vel);
    ghost.vel.x += primary.pos.x >= 0 ? -1.1 : 1.1;
    ghost.mesh.visible = true;
  }
}
function end(won) {
  if ((state.over || state.won) || !state.acted) return;
  primary.live = false;
  hideBonus();
  ghost.live = false;
  ghost.mesh.visible = false;
  if (won) state.won = true; else state.over = true;
  document.body.classList.remove('playing');
  document.body.classList.add(won ? 'won' : 'over');
  document.getElementById('endscore').textContent = String(Math.round(state.score));
  sync();
}
function hurt() {
  if (!state.acted || state.iframe > 0 || state.over || state.won) return;
  state.hp -= 1;
  state.lostCell = state.hp;
  state.iframe = 0.95;
  state.vignette = 1;
  setTimeout(() => { if (state.lostCell === state.hp) { state.lostCell = -1; setHull(); } }, 280);
  state.shake = 0.28;
  state.camPunch = 0.35;
  tone(90, 0.16, 0.05, 'sine');
  noise(160, 0.12, 0.04);
  setHull();
  if (state.hp <= 0) end(false);
}
function burst(pos, color, n) {
  for (let i = 0; i < (n || 8); i++) {
    const m = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.12 + Math.random() * 0.08, 0),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.3 })
    );
    m.position.copy(pos);
    root.add(m);
    shards.push({
      mesh: m, life: 0.55, age: 0,
      vel: new THREE.Vector3((Math.random() - 0.5) * 4, 1 + Math.random() * 2, (Math.random() - 0.5) * 4),
    });
  }
}
function startFrenzy(from) {
  state.frenzy = 7.6;
  state.frenzySpawn = 0.38;
  bonus.pos.copy(from);
  setBanner('FRENZY x2', 1600);
  bassImpact(1.15);
}
function shatterShield(shield, orb) {
  shield.alive = false;
  shield.hp = 0;
  shield.mesh.visible = false;
  burst(shield.mesh.getWorldPosition(new THREE.Vector3()), 0xe0b56a, 14);
  state.score += 80;
  startFrenzy(orb.pos);
}
function damageCore(mult, orb) {
  state.coreHp -= mult;
  state.score += 40 * mult * Math.max(1, state.rally);
  state.rally += 1;
  burst(orb.pos, mult > 1 ? 0xe0b56a : 0x7fd4c8, mult > 1 ? 12 : 8);
  tone(320 + mult * 40, 0.1, 0.04, 'triangle');
  if (state.coreHp <= 0) {
    state.act += 1;
    if (state.act >= 3) {
      burst(rival.position, 0xf0c27a, 24);
      rival.visible = false;
      setBanner('CORE SHATTERED', 1800);
      end(true);
      return;
    }
    state.coreMax = coreFor(state.act);
    state.coreHp = state.coreMax;
    resetShields();
    layoutPrisms();
    setBanner(state.act === 1 ? 'ACT II · SHIELD WALL' : 'ACT III · PRISM COURT', 1800);
    tone(180, 0.25, 0.04, 'sine');
  }
}
function hitRival(orb) {
  const alive = shields.filter((s) => s.alive);
  const straight = orb.bank === 0 && Math.abs(orb.spin.y) < 0.55 && Math.abs(orb.vel.x) < 1.8 && !orb.pierce;
  if (straight && alive.length) {
    let blocked = false;
    for (const s of alive) {
      const wp = new THREE.Vector3();
      s.mesh.getWorldPosition(wp);
      if (Math.abs(orb.pos.x - wp.x) < 0.7) blocked = true;
    }
    if (blocked || Math.abs(orb.pos.x) < 1.3) {
      orb.vel.z = Math.abs(orb.vel.z) * 0.92;
      orb.towardPlayer = true;
      orb.wallBounces = 0;
      tone(160, 0.08, 0.03, 'sawtooth');
      bassImpact(0.7);
      armReturn(orb);
      return;
    }
  }
  if (alive.length && !orb.pierce) {
    const target = alive[0];
    target.hp -= orb.bank >= 1 || Math.abs(orb.spin.y) > 0.55 ? 2 : 1;
    burst(orb.pos, 0xe0b56a, 8);
    bassImpact(1);
    if (target.hp <= 0) shatterShield(target, orb);
    orb.vel.z = Math.abs(orb.vel.z) * 0.96;
    orb.towardPlayer = true;
    orb.bank = 0;
    orb.wallBounces = 0;
    orb.pierce = false;
    armReturn(orb);
    return;
  }
  if (orb.pierce && alive.length) {
    const target = alive[0];
    target.hp = 0;
    shatterShield(target, orb);
  }
  const mult = !orb.primary ? 1 : orb.pierce ? 2 : orb.bank >= 2 ? 3 : orb.bank === 1 || Math.abs(orb.spin.y) > 0.55 ? 2 : 1;
  damageCore(mult, orb);
  if (state.over || state.won) return;
  orb.vel.z = Math.abs(orb.vel.z) * 0.9;
  orb.towardPlayer = true;
  orb.bank = 0;
  orb.wallBounces = 0;
  orb.pierce = false;
  orb.over = false;
  armReturn(orb);
}
function armReturn(orb) {
  if (!orb.primary || state.over || state.won) return;
  state.serves += 1;
  if (state.serves % 2 !== 0) return;
  const split = state.act >= 1 && state.serves % 4 === 0;
  state.tele = split ? 'split' : 'curve';
  state.teleT = 0.55;
  orb.live = false;
  orb.mesh.visible = false;
  setBanner(split ? 'SPLIT VOLLEY' : 'CURVEBALL FEINT', 700);
}
function strike(swipe) {
  if (state.over || state.won) return false;
  const cands = [primary, bonus].filter((o) => o.live && o.towardPlayer && o.pos.z > 3.05 && o.pos.z < 6.85);
  if (!cands.length) return false;
  cands.sort((a, b) => Math.abs(a.pos.z - 5.3) - Math.abs(b.pos.z - 5.3));
  const orb = cands[0];
  const speed = Math.hypot(swipe.dx, swipe.dy) / Math.max(0.016, swipe.dt);
  const sweetNow = orb.pos.z > 4.45 && orb.pos.z < 5.95;
  const over = speed > 1100 && sweetNow;
  const hyper = !over && speed > 1400 && orb.pos.z > 4.2 && orb.pos.z < 6.1;
  const power = over ? 14.2 : hyper ? 13.5 : Math.min(11.5, 7.2 + speed * 0.0022);
  const aimX = THREE.MathUtils.clamp(swipe.dx * 0.012, -1.2, 1.2);
  const curve = THREE.MathUtils.clamp((swipe.curve || 0) * (over ? 0.016 : 0.01), -1.8, 1.8);
  orb.vel.set(aimX * power * 0.42, 0, -power * speedScale());
  orb.spin.set(0, curve * (over ? 3.2 : 2.4), -aimX);
  orb.towardPlayer = false;
  orb.bank = 0;
  orb.wallBounces = 0;
  orb.releaseT = 0;
  orb.pierce = over;
  orb.over = over;
  state.acted = true;
  const counter = orb.primary && (state.feint || state.split) && orb.pos.z > 3.4 && orb.pos.z < 6.4;
  if (counter) {
    state.counter = true;
    state.feint = false;
    state.split = false;
    ghost.live = false;
    ghost.mesh.visible = false;
    orb.pierce = true;
    orb.vel.multiplyScalar(2);
    if (orb.vel.length() > 24) orb.vel.setLength(24);
    state.hitstop = 0.05;
    state.shake = 0.32;
    state.fovKick = 1;
    state.camPunch = 0.48;
    state.score += 70;
    setBanner('COUNTER-SHATTER', 900);
    bassImpact(1.9);
    tone(140, 0.18, 0.05, 'sine');
  } else if (over) {
    state.hitstop = 0.05;
    state.shake = 0.3;
    state.fovKick = 1;
    state.camPunch = 0.5;
    state.score += 45;
    state.overcharge = true;
    setBanner('SOLAR OVERCHARGE', 900);
    tone(520, 0.08, 0.045, 'square');
    bassImpact(1.7);
    noise(700, 0.08, 0.03);
  } else if (hyper) {
    state.hitstop = 0.045;
    state.shake = 0.22;
    state.fovKick = 1;
    state.camPunch = 0.4;
    state.score += 25;
    tone(520, 0.08, 0.045, 'square');
    bassImpact(1.25);
    noise(700, 0.08, 0.03);
  } else {
    tone(280 + speedScale() * 40, 0.07, 0.03, 'triangle');
    bassImpact(1);
  }
  return true;
}
function applyTilt(orb, dt) {
  if (!state.tilt) return;
  orb.vel.x += state.ax * dt;
  orb.vel.z += state.az * dt;
  if (Math.abs(state.ax) > 0.35 || Math.abs(state.az) > 0.35) state.curved = true;
}
function releaseStall(orb, dt) {
  const flat = Math.abs(orb.vel.z) < 2.4 || Math.abs(orb.pos.z - (orb.stallZ || 0)) < 1.8;
  if (orb.wallBounces >= 4 && flat) {
    orb.releaseT = Math.max(orb.releaseT, 0.32);
    state.released = true;
  }
  if (orb.releaseT <= 0) return;
  orb.releaseT -= dt;
  const dir = orb.towardPlayer ? 1 : -1;
  const target = dir * 5.4;
  orb.vel.z += (target - orb.vel.z) * Math.min(1, dt * 7);
  orb.vel.x *= Math.max(0.72, 1 - dt * 1.6);
  if (orb.releaseT <= 0) orb.wallBounces = 0;
}
function stepOrb(orb, dt) {
  if (!orb.live) return;
  const mag = orb.feint && orb.towardPlayer && orb.pos.z > 1.1 ? 1.55 : orb.over ? 0.85 : 0.55;
  orb.vel.x += orb.spin.y * orb.vel.z * mag * dt * 0.08;
  applyTilt(orb, dt);
  releaseStall(orb, dt);
  const spd = orb.vel.length();
  if (spd > 22) orb.vel.multiplyScalar(22 / spd);
  orb.pos.addScaledVector(orb.vel, dt);
  const limit = COURT_W / 2 - R;
  orb.pos.x = THREE.MathUtils.clamp(orb.pos.x, -limit, limit);
  orb.pos.z = THREE.MathUtils.clamp(orb.pos.z, -7.2, 7.2);
  if (orb.pos.z <= -7.19 && orb.vel.z < 0) {
    orb.vel.z = Math.abs(orb.vel.z);
    orb.towardPlayer = true;
  }
  orb.pos.y = 0.55 + Math.sin(performance.now() * 0.01) * 0.04;
  if (orb.pos.x >= limit - 0.001 || orb.pos.x <= -limit + 0.001) {
    if (Math.abs(orb.vel.x) > 0.05) {
      orb.vel.x *= -0.98;
      orb.bank += 1;
      orb.wallBounces += 1;
      if (orb.wallBounces === 1) orb.stallZ = orb.pos.z;
      const wall = orb.pos.x > 0 ? walls[1] : walls[0];
      wall.glow = 1;
      noise(420, 0.08, 0.035);
      tone(360, 0.06, 0.025, 'sine');
    }
  }
  for (const p of prisms) {
    if (!p.live || p.cool > 0) continue;
    if (orb.pos.distanceTo(p.mesh.position) < 0.72) {
      if (orb.bank >= 1 && !orb.towardPlayer) {
        p.cool = 2.4;
        p.mesh.scale.setScalar(1.45);
        state.shockT = 0.55;
        state.shockHit = false;
        state.shockX = p.mesh.position.x;
        state.shockZ = p.mesh.position.z;
        shock.position.set(p.mesh.position.x, 0.08, p.mesh.position.z);
        setBanner('PRISM SHOCKWAVE', 800);
        bassImpact(1.45);
        burst(p.mesh.position, 0x7fd4c8, 12);
        state.score += 60;
        orb.wallBounces = 0;
      } else {
        const n = orb.pos.clone().sub(p.mesh.position).normalize();
        orb.vel.reflect(n);
        orb.towardPlayer = orb.vel.z > 0;
        orb.bank += 1;
        orb.wallBounces = 0;
        p.mesh.scale.setScalar(1.25);
        tone(400, 0.06, 0.03, 'triangle');
      }
    }
  }
  if (!state.stallTest && !orb.towardPlayer && orb.pos.z < -5.5) {
    if (Math.abs(orb.pos.x) < COURT_W / 2 - 0.2) hitRival(orb);
    else {
      orb.vel.z = Math.abs(orb.vel.z);
      orb.towardPlayer = true;
    }
  }
  if (state.stallTest && orb.pos.z > 6.4) {
    orb.pos.z = 6.4;
    orb.vel.z = -Math.abs(orb.vel.z);
    orb.towardPlayer = false;
  } else if (state.stallTest && orb.pos.z < -6.4) {
    orb.pos.z = -6.4;
    orb.vel.z = Math.abs(orb.vel.z);
    orb.towardPlayer = true;
  } else if (orb.towardPlayer && orb.pos.z > 6.7) {
    if (orb.primary) {
      orb.live = false;
      hurt();
      state.serveT = 0.55;
    } else {
      hideBonus();
    }
  } else if (!orb.towardPlayer && orb.pos.z > 6.8) {
    orb.vel.z = -Math.abs(orb.vel.z);
  }
  orb.mesh.position.copy(orb.pos);
  orb.trail.forEach((g, i) => {
    g.position.lerp(orb.pos, 0.35 - i * 0.02);
    g.position.z += (i + 1) * 0.12 * (orb.towardPlayer ? -1 : 1);
    g.material.color.set(orb.over ? 0xff8a62 : 0xffc27a);
    g.material.opacity = (orb.over ? 0.5 : 0.28) - i * 0.02;
  });
}
function update(dt, input) {
  if (state.hitstop > 0) { state.hitstop -= dt; hud(); return; }
  state.shake = Math.max(0, state.shake - dt);
  state.fovKick = Math.max(0, state.fovKick - dt * 2.2);
  state.camPunch = Math.max(0, state.camPunch - dt * 1.6);
  state.iframe = Math.max(0, state.iframe - dt);
  state.vignette = Math.max(0, state.vignette - dt * 1.1);
  state.shieldSpin += dt * (1.1 + state.act * 0.35);
  state.frenzy = Math.max(0, state.frenzy - dt);
  if (state.frenzySpawn > 0) {
    state.frenzySpawn -= dt;
    if (state.frenzySpawn <= 0 && state.frenzy > 0 && !bonus.live) serve(bonus, false);
  }
  if (state.frenzy <= 0 && bonus.live && bonus.towardPlayer && bonus.pos.z < 1) hideBonus();
  shields.forEach((s, i) => {
    const n = Math.max(1, shieldCount());
    const a = state.shieldSpin + i * (Math.PI * 2 / n);
    s.mesh.position.set(Math.cos(a) * 1.15, Math.sin(a * 0.5) * 0.15, 0.85);
    s.mesh.rotation.y = a;
    s.mesh.visible = s.alive && rival.visible;
  });
  body.rotation.y += dt * 0.6;
  prisms.forEach((p, i) => {
    if (!p.live) return;
    p.cool = Math.max(0, p.cool - dt);
    p.mesh.rotation.y += dt * 1.4;
    const shift = state.act >= 2 ? Math.sin(performance.now() * 0.0016 + i) * 0.55 : 0;
    p.mesh.position.x = p.baseX + shift;
    p.mesh.position.y = 0.55 + Math.sin(performance.now() * 0.003 + i) * 0.08;
    const s = (p.cool > 0 ? 0.7 : 1) + Math.sin(performance.now() * 0.006 + i) * 0.08;
    p.mesh.scale.setScalar(s);
  });
  if (state.shockT > 0) {
    state.shockT -= dt;
    const u = 1 - state.shockT / 0.55;
    const rad = 0.3 + u * 7.2;
    shock.scale.setScalar(rad);
    shock.material.opacity = 0.75 * (1 - u);
    shock.material.color.set(u < 0.5 ? 0xf0c27a : 0x7fd4c8);
    if (!state.shockHit && rad > 5.4) {
      state.shockHit = true;
      const fake = { pos: rival.position, bank: 2, spin: { y: 1 }, pierce: false, vel: { z: -1 }, towardPlayer: false };
      const alive = shields.filter((s) => s.alive);
      if (alive.length) {
        alive[0].hp -= 2;
        if (alive[0].hp <= 0) shatterShield(alive[0], primary);
      } else damageCore(1, fake);
      bassImpact(1.35);
    }
  } else shock.material.opacity = 0;

  const incoming = [primary, bonus].find((o) => o.live && o.towardPlayer && o.pos.z > 3.6);
  state.sweet = incoming && incoming.pos.z > 4.45 && incoming.pos.z < 5.95 ? 1 : 0;
  zone.material.opacity = 0.45 + Math.sin(performance.now() * 0.006) * 0.3;
  sweet.material.opacity = state.sweet ? 0.35 + Math.sin(performance.now() * 0.02) * 0.4 : 0.08;
  sweet.scale.setScalar(state.sweet ? 1 + Math.sin(performance.now() * 0.02) * 0.12 : 1);
  walls.forEach((w) => {
    w.glow = Math.max(0, w.glow - dt * 2.4);
    w.mesh.material.emissiveIntensity = 0.25 + w.glow * 1.1;
    w.edge.material.color.setRGB(0.88, 0.7 + w.glow * 0.2, 0.4);
  });

  if (!state.started || state.over || state.won) {
    primary.mesh.position.copy(primary.pos);
    hud();
    sync();
    return;
  }
  if (!primary.live) {
    if (state.teleT > 0) {
      state.teleT -= dt;
      if (state.teleT <= 0) launchTelegraph();
    } else {
      state.serveT -= dt;
      if (state.serveT <= 0) serve(primary, true);
    }
  }
  if (input.swipe && !state.stallTest) strike(input.swipe);
  stepOrb(primary, dt);
  stepOrb(bonus, dt);
  if (ghost.live) {
    applyTilt(ghost, dt);
    ghost.pos.addScaledVector(ghost.vel, dt);
    ghost.pos.x = THREE.MathUtils.clamp(ghost.pos.x, -3.4, 3.4);
    ghost.mesh.position.copy(ghost.pos);
    if (ghost.pos.z > 6.8) { ghost.live = false; ghost.mesh.visible = false; }
  }
  teleRing.position.set(0, 0.08, -5.4);
  teleRing.material.opacity = state.tele ? 0.35 + Math.sin(performance.now() * 0.02) * 0.35 : 0;
  teleRing.material.color.set(state.tele === 'split' ? 0xffc27a : 0xc9a0ff);
  teleRing.scale.setScalar(1 + (state.tele ? Math.sin(performance.now() * 0.012) * 0.08 : 0));
  flares.forEach((f) => { f.material.opacity = state.tele === 'split' ? 0.85 : 0; });
  updateAim(input);

  const lead = [primary, bonus].find((o) => o.live && o.towardPlayer && o.pos.z > 2.2) || primary;
  preview.forEach((g, i) => {
    const show = lead.live && lead.towardPlayer && lead.pos.z > 2.2;
    g.material.opacity = show ? 0.55 - i * 0.05 : 0;
    g.position.set(lead.pos.x * (1 - i * 0.04), 0.2, lead.pos.z + i * 0.38);
  });
  hud();
  updateTiltHud();
  sync();
}
function updateShards(dt) {
  for (let i = shards.length - 1; i >= 0; i--) {
    const s = shards[i];
    s.age += dt;
    s.vel.y -= 6 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    s.mesh.rotation.x += dt * 4;
    if (s.age > s.life) {
      root.remove(s.mesh);
      shards.splice(i, 1);
    }
  }
}
function sync() {
  const lead = [primary, bonus].filter((o) => o.live && o.towardPlayer).sort((a, b) => b.pos.z - a.pos.z)[0] || primary;
  Object.assign(play, {
    ready: true, started: state.started, acted: state.acted, hp: state.hp,
    over: state.over, won: state.won, score: Math.round(state.score), act: state.act,
    rivalHp: state.coreHp, orbZ: lead.pos.z, orbX: lead.pos.x, towardPlayer: lead.towardPlayer,
    live: lead.live, sweet: state.sweet, frenzy: state.frenzy > 0, bonus: bonus.live,
    bonusZ: bonus.pos.z, shock: state.shockT > 0, overcharge: state.overcharge,
    three: play.three || '', err: play.err || '',
    tele: state.tele, feint: state.feint, split: state.split, counter: state.counter, aim: state.aim,
    ghost: ghost.live, tilt: state.tilt, ax: state.ax, az: state.az, gamma: state.gamma, beta: state.beta,
    released: state.released, curved: state.curved, wallBounces: primary.wallBounces,
    velX: primary.vel.x, velZ: primary.vel.z,
  });
}
function updateTiltHud() {
  const bar = document.getElementById('tiltbar');
  const dot = document.getElementById('tiltdot');
  bar.classList.toggle('show', state.tilt);
  if (!state.tilt) return;
  const x = 31 + THREE.MathUtils.clamp(state.gamma - state.gamma0, -28, 28) * 0.9;
  const y = 1 + THREE.MathUtils.clamp(state.beta - state.beta0, -18, 18) * 0.08;
  dot.style.left = x + 'px';
  dot.style.top = Math.max(0, Math.min(2, y)) + 'px';
}
function onOrient(e) {
  if (e.gamma == null && e.beta == null) return;
  state.gamma = e.gamma == null ? state.gamma : e.gamma;
  state.beta = e.beta == null ? state.beta : e.beta;
  const roll = THREE.MathUtils.clamp((state.gamma - state.gamma0) / 32, -1, 1);
  const pitch = THREE.MathUtils.clamp((state.beta - state.beta0) / 28, -1, 1);
  state.ax += (roll * 3.4 - state.ax) * 0.18;
  state.az += (pitch * 2.6 - state.az) * 0.18;
  updateTiltHud();
}
async function enableTilt() {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const res = await DeviceOrientationEvent.requestPermission();
      if (res !== 'granted') return false;
    }
  } catch (err) {
    return false;
  }
  state.beta0 = state.beta || 45;
  state.gamma0 = state.gamma || 0;
  state.tilt = true;
  window.addEventListener('deviceorientation', onOrient);
  document.getElementById('tiltbtn').classList.add('on');
  document.getElementById('tiltbtn').textContent = 'TILT GRAVITY ON';
  updateTiltHud();
  window.__PLAY.tilt = true;
  return true;
}
window.__RD4 = {
  enableTilt,
  forceWallLoop() {
    primary.live = true;
    primary.mesh.visible = true;
    primary.towardPlayer = true;
    primary.pos.set(0, 0.55, 0.4);
    primary.vel.set(9.2, 0, 0.08);
    primary.wallBounces = 0;
    primary.releaseT = 0;
    state.started = true;
    state.acted = true;
    state.released = false;
    state.stallTest = true;
  },
};
function updateAim(input) {
  const show = !!(input && input.aiming && state.started && !state.over && !state.won);
  state.aim = show;
  if (!show) {
    aimDots.forEach((d) => { d.material.opacity = 0; });
    return;
  }
  const dx = (input.x - input.sx);
  let x = primary.live ? primary.pos.x : 0;
  let z = 5.2;
  let vx = THREE.MathUtils.clamp(dx * 0.012, -1.2, 1.2);
  let vz = -1;
  const limit = COURT_W / 2 - R;
  let bounced = false;
  let hot = false;
  for (let i = 0; i < aimDots.length; i++) {
    x += vx * 0.42;
    z += vz * 0.42;
    if (!bounced && (x > limit || x < -limit)) {
      x = THREE.MathUtils.clamp(x, -limit, limit);
      vx *= -1;
      bounced = true;
    }
    for (const p of prisms) {
      if (p.live && Math.hypot(x - p.mesh.position.x, z - p.mesh.position.z) < 0.7) hot = true;
    }
    if (z < -5.2 && Math.abs(x) > 1.35) hot = true;
    aimDots[i].position.set(x, 0.08, z);
    aimDots[i].material.opacity = hot ? 0.95 : 0.55;
    aimDots[i].material.color.set(hot ? 0xffe2a0 : 0xf0c27a);
    aimDots[i].scale.setScalar(hot ? 1.25 : 1);
  }
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

const pointer = { down: false, x: 0, y: 0, sx: 0, sy: 0, t0: 0, lx: 0, curve: 0 };
let pendingSwipe = null;
function onDown(x, y) {
  audio();
  pointer.down = true;
  pointer.x = pointer.sx = pointer.lx = x;
  pointer.y = pointer.sy = y;
  pointer.t0 = performance.now();
  pointer.curve = 0;
  if (!state.started) begin();
}
function onMove(x, y) {
  if (!pointer.down) return;
  pointer.curve += x - pointer.lx;
  pointer.lx = x;
  pointer.x = x; pointer.y = y;
}
function onUp(x, y) {
  if (!pointer.down) return;
  pointer.down = false;
  const dt = Math.max(0.016, (performance.now() - pointer.t0) / 1000);
  const dx = (x == null ? pointer.x : x) - pointer.sx;
  const dy = (y == null ? pointer.y : y) - pointer.sy;
  if (Math.hypot(dx, dy) > 18) pendingSwipe = { dx, dy, dt, curve: pointer.curve };
  else if (state.started) pendingSwipe = { dx: dx || 8, dy: -40, dt: 0.12, curve: pointer.curve };
}
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); onDown(e.clientX, e.clientY); });
canvas.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY));
canvas.addEventListener('pointerup', (e) => onUp(e.clientX, e.clientY));
canvas.addEventListener('pointercancel', (e) => onUp(e.clientX, e.clientY));
document.getElementById('start').addEventListener('pointerdown', (e) => {
  if (e.target.closest('#tiltbtn')) return;
  begin();
});
document.getElementById('tiltbtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  enableTilt();
});
document.getElementById('playbtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  begin();
});
document.getElementById('again').addEventListener('click', (e) => { e.stopPropagation(); reset(); });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  try {
    const input = { swipe: pendingSwipe, aiming: pointer.down && pointer.y > window.innerHeight * 0.52, x: pointer.x, sx: pointer.sx };
    pendingSwipe = null;
    update(dt, input);
    updateShards(dt);
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    camera.fov = 58 + state.fovKick * 8;
    camera.updateProjectionMatrix();
    camera.position.set(shakeX, 5.1 + state.camPunch * 0.3, 11.2 + state.camPunch);
    camera.lookAt(0, 0.4, -0.6);
    renderer.render(scene, camera);
    play.ready = true;
    play.three = THREE.REVISION;
  } catch (err) {
    play.err = String(err && err.stack || err);
    play.ready = true;
    if (!play._log) { console.error(play.err); play._log = true; }
  }
  requestAnimationFrame(frame);
}
reset();
requestAnimationFrame(frame);
