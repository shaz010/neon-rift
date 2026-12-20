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
function spinWhip(amount) {
  const a = Math.min(1, Math.abs(amount) / 5);
  if (a < 0.22) return;
  noise(780 + a * 920, 0.08, 0.028 * a);
  tone(520 + a * 340, 0.06, 0.02 * a, 'sawtooth');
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
const CAM_POS = { x: 0, y: 5.1, z: 11.2 };
const CAM_LOOK = { x: 0, y: 0.4, z: -0.6 };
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

const paddle = new THREE.Mesh(
  new THREE.BoxGeometry(1.35, 0.16, 0.28),
  new THREE.MeshStandardMaterial({ color: 0xe0b090, emissive: 0xa86858, emissiveIntensity: 0.45, metalness: 0.55, roughness: 0.28 })
);
paddle.position.set(0, 0.32, 5.45);
root.add(paddle);

function makeOrb(color, emissive) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(R, 24, 18),
    new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 1.15, roughness: 0.25, metalness: 0.35 })
  );
  root.add(mesh);
  const seam = new THREE.Mesh(
    new THREE.TorusGeometry(R * 1.02, 0.038, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xfff6e4 })
  );
  seam.rotation.x = Math.PI / 2;
  mesh.add(seam);
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(R * 1.02, 0.028, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xe07a68 })
  );
  band.rotation.x = Math.PI / 2;
  band.rotation.z = Math.PI / 2;
  mesh.add(band);
  const arc = new THREE.Mesh(
    new THREE.TorusGeometry(R * 1.55, 0.025, 6, 18, Math.PI * 1.15),
    new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0 })
  );
  arc.rotation.x = Math.PI / 2;
  mesh.add(arc);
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
    mesh, trail, arc, live: false, towardPlayer: true, bank: 0, pierce: false, over: false, primary: true,
    pos: new THREE.Vector3(0, 0.55, -5.2),
    vel: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    spinY: 0,
    spinAngle: 0,
  };
}
const primary = makeOrb(0xffc878, 0xff9a3c);
const bonus = makeOrb(0xffb070, 0xff6a48);
bonus.mesh.visible = false;
bonus.trail.forEach((g) => { g.visible = false; });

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
const rivalMark = new THREE.Mesh(
  new THREE.BoxGeometry(0.16, 0.16, 0.55),
  new THREE.MeshStandardMaterial({ color: 0xf0c27a, emissive: 0xc4843a, emissiveIntensity: 0.7, metalness: 0.4, roughness: 0.3 })
);
rivalMark.position.set(0, 0.15, 0.62);
rival.add(rivalMark);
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
  const mark = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.1, 0.38),
    new THREE.MeshBasicMaterial({ color: 0xfff1d2 })
  );
  mark.position.set(0, 0.08, 0.34);
  mesh.add(mark);
  root.add(mesh);
  prisms.push({ mesh, baseX: 0, cool: 0, live: false, x: 0, z: 0.15, vx: 0, vz: 0, spinY: 0, angle: 0 });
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
  hitstop: 0, vignette: 0, iframe: 0,
  shieldSpin: 0, serveT: 0.4,
  frenzy: 0, frenzySpawn: 0, shockT: 0, shockHit: false, shockX: 0, shockZ: 0,
  sweet: 0, overcharge: false,
  paddleX: 0, paddleVx: 0, paddleTarget: 0,
  rivalX: 0, rivalVx: 0, rivalSpin: 0, rivalAngle: 0,
  lastKick: '',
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
  rootEl.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const cell = document.createElement('i');
    if (i >= state.hp) cell.className = 'off';
    rootEl.appendChild(cell);
  }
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
    p.x = p.baseX;
    p.z = state.act === 2 && i === 2 ? 0.8 : 0.15;
    p.vx = 0;
    p.vz = 0;
    p.spinY = 0;
    p.angle = 0;
    p.mesh.position.set(p.x, 0.55, p.z);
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
function resetOrbSpin(orb) {
  orb.spinY = 0;
  orb.spinAngle = 0;
  orb.spin.set(0, 0, 0);
}
function reset() {
  state.hp = 5; state.score = 0; state.act = 0; state.rally = 0;
  state.coreHp = 22; state.coreMax = 22;
  state.started = false; state.acted = false; state.over = false; state.won = false;
  state.hitstop = 0; state.vignette = 0; state.iframe = 0;
  state.serveT = 0.5;
  state.frenzy = 0; state.frenzySpawn = 0; state.shockT = 0; state.overcharge = false;
  state.paddleX = 0; state.paddleVx = 0; state.paddleTarget = 0;
  state.rivalX = 0; state.rivalVx = 0; state.rivalSpin = 0; state.rivalAngle = 0;
  state.lastKick = '';
  primary.live = false; primary.pos.set(0, 0.55, -5.2); primary.vel.set(0, 0, 0); resetOrbSpin(primary);
  hideBonus();
  resetShields();
  layoutPrisms();
  rival.visible = true;
  rival.position.x = 0;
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
  orb.pierce = false;
  orb.over = false;
  orb.mesh.visible = true;
  orb.trail.forEach((g) => { g.visible = true; });
  const speed = 6.2 * speedScale();
  const curve = state.act >= 2 ? (Math.random() < 0.5 ? -1.05 : 1.05) : 0;
  orb.pos.set((Math.random() - 0.5) * 1.4, 0.55, -5.1);
  orb.vel.set((Math.random() - 0.5) * 1.2 + curve * 0.4, 0, speed);
  orb.spinY = curve;
  orb.spin.set(0, curve, 0);
  tone(240 + state.rally * 8, 0.08, 0.03, 'triangle');
}
function end(won) {
  if ((state.over || state.won) || !state.acted) return;
  primary.live = false;
  hideBonus();
  if (won) state.won = true; else state.over = true;
  document.body.classList.remove('playing');
  document.body.classList.add(won ? 'won' : 'over');
  document.getElementById('endscore').textContent = String(Math.round(state.score));
  sync();
}
function hurt() {
  if (!state.acted || state.iframe > 0 || state.over || state.won) return;
  state.hp -= 1;
  state.iframe = 0.95;
  state.vignette = 1;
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
function applySpinContact(orb, targetSpin, nx, nz, pushTarget) {
  const len = Math.hypot(nx, nz) || 1;
  const tx = -nz / len;
  const tz = nx / len;
  const kick = -orb.spinY * 2.6;
  pushTarget(tx * kick, tz * kick);
  orb.vel.x -= tx * kick * 0.42;
  orb.vel.z -= tz * kick * 0.42;
  const nextSpin = targetSpin() - 1.15 * orb.spinY;
  state.lastKick = 'spin-contact';
  spinWhip(orb.spinY);
  orb.spinY *= 0.7;
  orb.spin.y = orb.spinY;
  return nextSpin;
}
function hitRival(orb) {
  const alive = shields.filter((s) => s.alive);
  const straight = orb.bank === 0 && Math.abs(orb.spinY) < 0.55 && Math.abs(orb.vel.x) < 1.8 && !orb.pierce;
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
      tone(160, 0.08, 0.03, 'sawtooth');
      bassImpact(0.7);
      return;
    }
  }
  const nx = orb.pos.x - state.rivalX;
  const nz = orb.pos.z - rival.position.z;
  state.rivalSpin = applySpinContact(orb, () => state.rivalSpin, nx, nz, (kx, kz) => {
    state.rivalVx += kx;
    state.lastKick = 'rival';
  });
  bassImpact(1);
  if (alive.length && !orb.pierce) {
    const target = alive[0];
    target.hp -= orb.bank >= 1 || Math.abs(orb.spinY) > 0.55 ? 2 : 1;
    burst(orb.pos, 0xe0b56a, 8);
    if (target.hp <= 0) shatterShield(target, orb);
    orb.vel.z = Math.abs(orb.vel.z) * 0.96;
    orb.towardPlayer = true;
    orb.bank = 0;
    orb.pierce = false;
    return;
  }
  if (orb.pierce && alive.length) {
    const target = alive[0];
    target.hp = 0;
    shatterShield(target, orb);
  }
  const mult = !orb.primary ? 1 : orb.pierce ? 2 : orb.bank >= 2 ? 3 : orb.bank === 1 || Math.abs(orb.spinY) > 0.55 ? 2 : 1;
  damageCore(mult, orb);
  if (state.over || state.won) return;
  orb.vel.z = Math.abs(orb.vel.z) * 0.9;
  orb.towardPlayer = true;
  orb.bank = 0;
  orb.pierce = false;
  orb.over = false;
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
  const brush = THREE.MathUtils.clamp(state.paddleVx + swipe.dx / Math.max(0.016, swipe.dt) * 0.012, -16, 16);
  orb.vel.set(aimX * power * 0.42, 0, -power * speedScale());
  orb.spinY = curve * (over ? 3.2 : 2.4) - brush * 0.48;
  orb.spin.set(0, orb.spinY, -aimX);
  orb.towardPlayer = false;
  orb.bank = 0;
  orb.pierce = over;
  orb.over = over;
  state.acted = true;
  state.lastKick = 'paddle-spin';
  if (Math.abs(brush) > 1.2) spinWhip(brush);
  if (over) {
    state.hitstop = 0.05;
    state.score += 45;
    state.overcharge = true;
    setBanner('SOLAR OVERCHARGE', 900);
    tone(520, 0.08, 0.045, 'square');
    bassImpact(1.7);
    noise(700, 0.08, 0.03);
  } else if (hyper) {
    state.hitstop = 0.045;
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
function collideBalls() {
  if (!primary.live || !bonus.live) return;
  const dx = bonus.pos.x - primary.pos.x;
  const dz = bonus.pos.z - primary.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > R * 2.05 || dist < 0.0001) return;
  const nx = dx / dist;
  const nz = dz / dist;
  const tx = -nz;
  const tz = nx;
  const rel = primary.spinY - bonus.spinY;
  const kick = -rel * 1.8;
  bonus.vel.x += tx * kick;
  bonus.vel.z += tz * kick;
  primary.vel.x -= tx * kick;
  primary.vel.z -= tz * kick;
  const pSpin = primary.spinY;
  primary.spinY -= 0.9 * bonus.spinY;
  bonus.spinY -= 0.9 * pSpin;
  primary.spin.y = primary.spinY;
  bonus.spin.y = bonus.spinY;
  primary.pos.x -= nx * 0.04;
  primary.pos.z -= nz * 0.04;
  bonus.pos.x += nx * 0.04;
  bonus.pos.z += nz * 0.04;
  state.lastKick = 'ball-ball';
  spinWhip(rel);
  bassImpact(0.8);
}
function stepOrb(orb, dt) {
  if (!orb.live) return;
  const mag = orb.over ? 0.85 : 0.55;
  orb.vel.x += orb.spinY * orb.vel.z * mag * dt * 0.11;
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
      const side = orb.pos.x > 0 ? 1 : -1;
      orb.vel.x *= -0.98;
      orb.vel.z += orb.spinY * side * 1.35;
      orb.spinY *= 0.78;
      orb.spin.y = orb.spinY;
      orb.bank += 1;
      const wall = orb.pos.x > 0 ? walls[1] : walls[0];
      wall.glow = 1;
      state.lastKick = 'wall-english';
      noise(420, 0.08, 0.035);
      tone(360, 0.06, 0.025, 'sine');
      spinWhip(orb.spinY);
    }
  }
  for (const p of prisms) {
    if (!p.live || p.cool > 0) continue;
    const dx = orb.pos.x - p.x;
    const dz = orb.pos.z - p.z;
    if (Math.hypot(dx, dz) < 0.72) {
      if (orb.bank >= 1 && !orb.towardPlayer) {
        p.cool = 2.4;
        p.mesh.scale.setScalar(1.45);
        p.spinY -= 1.15 * orb.spinY;
        state.shockT = 0.55;
        state.shockHit = false;
        state.shockX = p.x;
        state.shockZ = p.z;
        shock.position.set(p.x, 0.08, p.z);
        setBanner('PRISM SHOCKWAVE', 800);
        bassImpact(1.45);
        spinWhip(orb.spinY);
        burst(p.mesh.position, 0x7fd4c8, 12);
        state.score += 60;
      } else {
        const n = new THREE.Vector3(dx, 0, dz).normalize();
        orb.vel.reflect(n);
        p.spinY = applySpinContact(orb, () => p.spinY, dx, dz, (kx, kz) => {
          p.vx += kx;
          p.vz += kz * 0.35;
          state.lastKick = 'prism';
        });
        orb.towardPlayer = orb.vel.z > 0;
        orb.bank += 1;
        p.mesh.scale.setScalar(1.25);
        tone(400, 0.06, 0.03, 'triangle');
        bassImpact(0.9);
      }
      p.cool = Math.max(p.cool, 0.18);
    }
  }
  if (!orb.towardPlayer && orb.pos.z < -5.5) {
    if (Math.abs(orb.pos.x - state.rivalX) < COURT_W / 2 - 0.2) hitRival(orb);
    else {
      orb.vel.z = Math.abs(orb.vel.z);
      orb.towardPlayer = true;
    }
  }
  if (orb.towardPlayer && orb.pos.z > 6.7) {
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
  orb.spinY *= Math.pow(0.42, dt);
  orb.spin.y = orb.spinY;
  orb.spinAngle += orb.spinY * dt;
  orb.mesh.position.copy(orb.pos);
  orb.mesh.rotation.y = orb.spinAngle;
  const heavy = Math.abs(orb.spinY) > 1.15;
  orb.arc.material.opacity = heavy ? Math.min(0.9, 0.25 + Math.abs(orb.spinY) * 0.08) : 0;
  orb.arc.rotation.z = orb.spinY >= 0 ? 0.4 : Math.PI + 0.4;
  orb.trail.forEach((g, i) => {
    g.position.lerp(orb.pos, 0.35 - i * 0.02);
    g.position.z += (i + 1) * 0.12 * (orb.towardPlayer ? -1 : 1);
    g.material.color.set(orb.over ? 0xff8a62 : 0xffc27a);
    g.material.opacity = (orb.over ? 0.5 : 0.28) - i * 0.02;
  });
}
function update(dt, input) {
  if (state.hitstop > 0) { state.hitstop -= dt; hud(); return; }
  state.iframe = Math.max(0, state.iframe - dt);
  state.vignette = Math.max(0, state.vignette - dt * 1.1);
  state.shieldSpin += dt * (1.1 + state.act * 0.35);
  state.frenzy = Math.max(0, state.frenzy - dt);
  const prevPaddle = state.paddleX;
  state.paddleX += (state.paddleTarget - state.paddleX) * Math.min(1, dt * 16);
  const instantVx = (state.paddleX - prevPaddle) / Math.max(dt, 0.001);
  state.paddleVx += (instantVx - state.paddleVx) * Math.min(1, dt * 12);
  paddle.position.x = state.paddleX;
  if (state.frenzySpawn > 0) {
    state.frenzySpawn -= dt;
    if (state.frenzySpawn <= 0 && state.frenzy > 0 && !bonus.live) serve(bonus, false);
  }
  if (state.frenzy <= 0 && bonus.live && bonus.towardPlayer && bonus.pos.z < 1) hideBonus();
  state.rivalVx += (0 - state.rivalX) * 10 * dt;
  state.rivalVx *= Math.pow(0.12, dt);
  state.rivalX = THREE.MathUtils.clamp(state.rivalX + state.rivalVx * dt, -1.6, 1.6);
  state.rivalSpin *= Math.pow(0.28, dt);
  state.rivalAngle += state.rivalSpin * dt;
  rival.position.x = state.rivalX;
  rival.rotation.y = state.rivalAngle;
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
    const shift = state.act >= 2 ? Math.sin(performance.now() * 0.0016 + i) * 0.55 : 0;
    const homeX = p.baseX + shift;
    const homeZ = state.act === 2 && i === 2 ? 0.8 : 0.15;
    p.vx += (homeX - p.x) * 16 * dt;
    p.vz += (homeZ - p.z) * 16 * dt;
    p.vx *= Math.pow(0.08, dt);
    p.vz *= Math.pow(0.08, dt);
    p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -3.2, 3.2);
    p.z += p.vz * dt;
    p.spinY *= Math.pow(0.22, dt);
    p.angle += (1.4 + p.spinY) * dt;
    p.mesh.rotation.y = p.angle;
    p.mesh.position.x = p.x;
    p.mesh.position.z = p.z;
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
      const fake = { pos: rival.position, bank: 2, spinY: 1, spin: { y: 1 }, pierce: false, vel: { z: -1 }, towardPlayer: false };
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
    state.serveT -= dt;
    if (state.serveT <= 0) serve(primary, true);
  }
  if (input.swipe) strike(input.swipe);
  stepOrb(primary, dt);
  stepOrb(bonus, dt);
  collideBalls();

  const lead = [primary, bonus].find((o) => o.live && o.towardPlayer && o.pos.z > 2.2) || primary;
  preview.forEach((g, i) => {
    const show = lead.live && lead.towardPlayer && lead.pos.z > 2.2;
    g.material.opacity = show ? 0.55 - i * 0.05 : 0;
    g.position.set(lead.pos.x * (1 - i * 0.04), 0.2, lead.pos.z + i * 0.38);
  });
  hud();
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
  const prism = prisms.find((p) => p.live) || prisms[0];
  Object.assign(play, {
    ready: true, started: state.started, acted: state.acted, hp: state.hp,
    over: state.over, won: state.won, score: Math.round(state.score), act: state.act,
    rivalHp: state.coreHp, orbZ: lead.pos.z, orbX: lead.pos.x, towardPlayer: lead.towardPlayer,
    live: lead.live, sweet: state.sweet, frenzy: state.frenzy > 0, bonus: bonus.live,
    bonusZ: bonus.pos.z, shock: state.shockT > 0, overcharge: state.overcharge,
    three: play.three || '', err: play.err || '',
    paddleX: state.paddleX, paddleVx: state.paddleVx,
    spinY: primary.spinY, ballX: primary.pos.x, ballZ: primary.pos.z,
    ballVx: primary.vel.x, ballVz: primary.vel.z, ballLive: primary.live,
    bonusSpin: bonus.spinY, bonusX: bonus.pos.x,
    prismX: prism.x, prismVx: prism.vx, prismSpin: prism.spinY, prismZ: prism.z,
    rivalX: state.rivalX, rivalSpin: state.rivalSpin,
    lastKick: state.lastKick,
    camX: camera.position.x, camY: camera.position.y, camZ: camera.position.z,
    camFov: camera.fov, camRoll: camera.rotation.z,
  });
}
function getState() { return { ...play }; }
function triggerSpinShot(spinY) {
  if (!state.started) begin();
  const prism = prisms.find((p) => p.live) || prisms[0];
  primary.live = true;
  primary.mesh.visible = true;
  primary.trail.forEach((g) => { g.visible = true; });
  primary.towardPlayer = false;
  primary.bank = 0;
  primary.pierce = false;
  primary.over = false;
  primary.pos.set(prism.x, 0.55, prism.z + 2.6);
  primary.vel.set(0, 0, -8.4);
  primary.spinY = Number(spinY) || 0;
  primary.spin.set(0, primary.spinY, 0);
  state.lastKick = 'trigger-spin';
  state.acted = true;
  sync();
  return getState();
}
window.__RD6 = { getState, triggerSpinShot };
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

function courtXFromClient(x) {
  const nx = (x / Math.max(1, window.innerWidth)) * 2 - 1;
  return THREE.MathUtils.clamp(nx * (COURT_W / 2 - 0.35), -COURT_W / 2 + 0.4, COURT_W / 2 - 0.4);
}
const pointer = { down: false, x: 0, y: 0, sx: 0, sy: 0, t0: 0, lx: 0, curve: 0 };
let pendingSwipe = null;
function onDown(x, y) {
  audio();
  pointer.down = true;
  pointer.x = pointer.sx = pointer.lx = x;
  pointer.y = pointer.sy = y;
  pointer.t0 = performance.now();
  pointer.curve = 0;
  state.paddleTarget = courtXFromClient(x);
  if (!state.started) begin();
}
function onMove(x, y) {
  if (!pointer.down) return;
  pointer.curve += x - pointer.lx;
  pointer.lx = x;
  pointer.x = x; pointer.y = y;
  state.paddleTarget = courtXFromClient(x);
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
  if (e.target.closest('#playbtn')) return;
  begin();
});
document.getElementById('playbtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  begin();
});
document.getElementById('again').addEventListener('click', (e) => { e.stopPropagation(); reset(); });

let last = performance.now();
function lockCamera() {
  camera.fov = 58;
  camera.up.set(0, 1, 0);
  camera.position.set(CAM_POS.x, CAM_POS.y, CAM_POS.z);
  camera.lookAt(CAM_LOOK.x, CAM_LOOK.y, CAM_LOOK.z);
  camera.rotation.z = 0;
  camera.updateProjectionMatrix();
}
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  try {
    const input = { swipe: pendingSwipe };
    pendingSwipe = null;
    update(dt, input);
    updateShards(dt);
    lockCamera();
    renderer.render(scene, camera);
    play.ready = true;
    play.three = THREE.REVISION;
    sync();
  } catch (err) {
    play.err = String(err && err.stack || err);
    play.ready = true;
    if (!play._log) { console.error(play.err); play._log = true; }
  }
  requestAnimationFrame(frame);
}
reset();
lockCamera();
requestAnimationFrame(frame);
