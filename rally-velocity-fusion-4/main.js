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
  bg.gain.exponentialRampToValueAtTime(0.15 * s, t + 0.012);
  bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  boom.connect(bg).connect(AC.destination);
  boom.start(t);
  boom.stop(t + 0.3);
  noise(90, 0.1, 0.04 * s);
}
function bassSwell() {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(46, t);
  o.frequency.exponentialRampToValueAtTime(72, t + 0.55);
  o.frequency.exponentialRampToValueAtTime(32, t + 1.15);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.16, t + 0.18);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 1.25);
}
function turbineWhoosh() {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(420, t + 0.16);
  o.frequency.exponentialRampToValueAtTime(90, t + 0.38);
  const f = AC.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 680;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.045, t + 0.04);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  o.connect(f).connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.42);
  noise(240, 0.22, 0.035);
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setClearColor(0x0b1c28, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1c28);
scene.fog = new THREE.Fog(0x0b1c28, 16, 52);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
scene.add(new THREE.HemisphereLight(0xb7d4dc, 0x2a1a12, 1.2));
const key = new THREE.DirectionalLight(0xffd2a0, 1.55);
key.position.set(4, 8, 5);
scene.add(key);
const rim = new THREE.DirectionalLight(0x6ad4cc, 0.7);
rim.position.set(-6, 3, -6);
scene.add(rim);

const RAIL = 6.15;
const TRACK_LIMIT = 5.2;
const floorMat = new THREE.MeshStandardMaterial({
  color: 0x1a4652, roughness: 0.46, metalness: 0.28, emissive: 0x12343c, emissiveIntensity: 0.42,
});
const bankMat = new THREE.MeshStandardMaterial({
  color: 0x163e4a, roughness: 0.4, metalness: 0.34, emissive: 0x0e2c34, emissiveIntensity: 0.38,
});
const railMats = [];
const wallMats = [];
const trimMats = [];
const hoopMats = [];
const postMats = [];

function trackAlong(z) { return state.dist - z; }
function curveX(z) {
  const a = trackAlong(z);
  return Math.sin(a * 0.036) * 2.85 + Math.sin(a * 0.016 + 0.7) * 1.15;
}
function dipY(z) {
  const a = trackAlong(z);
  return Math.sin(a * 0.05) * 0.95 + Math.sin(a * 0.023 + 1.15) * 0.48;
}
function curveYaw(z) {
  return Math.atan2(curveX(z - 0.7) - curveX(z + 0.7), 1.4);
}
function curveBank(z) {
  const ahead = curveX(z - 1.1) - curveX(z);
  const behind = curveX(z) - curveX(z + 1.1);
  return THREE.MathUtils.clamp((ahead - behind) * 0.42, -0.38, 0.38);
}
function place(mesh, localX, baseY, z) {
  mesh.position.set(curveX(z) + localX, dipY(z) + baseY, z);
}

const segments = [];
const SEG_LEN = 6.6;
const SEG_STEP = 3.15;
for (let i = 0; i < 28; i++) {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.22, SEG_LEN), floorMat);
  floor.position.set(0, -0.18, 0);
  group.add(floor);
  for (const side of [-1, 1]) {
    const bank = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.2, SEG_LEN), bankMat);
    bank.position.set(side * 4.55, 0.18, 0);
    bank.rotation.z = side * -0.38;
    group.add(bank);
    const railMat = new THREE.MeshStandardMaterial({ color: 0xd0ae72, emissive: 0x8a6230, emissiveIntensity: 0.55, metalness: 0.58, roughness: 0.24 });
    railMats.push(railMat);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.78, SEG_LEN), railMat);
    rail.position.set(side * 6.45, 0.62, 0);
    group.add(rail);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a2830, roughness: 0.55, metalness: 0.22, emissive: 0x102028, emissiveIntensity: 0.3 });
    wallMats.push(wallMat);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.4, SEG_LEN), wallMat);
    wall.position.set(side * 7.55, 1.55, 0);
    group.add(wall);
    const trimMat = new THREE.MeshBasicMaterial({ color: 0xe0b56a });
    trimMats.push(trimMat);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, SEG_LEN), trimMat);
    trim.position.set(side * 7.28, 3.22, 0);
    group.add(trim);
  }
  scene.add(group);
  segments.push({ group, z: 6 - i * SEG_STEP });
}

const dashes = [];
for (let i = 0; i < 18; i++) {
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.03, 1.6),
    new THREE.MeshBasicMaterial({ color: 0xc9a36a })
  );
  scene.add(dash);
  dashes.push({ mesh: dash, z: -2 - i * 4.6 });
}
const arches = [];
for (let i = 0; i < 12; i++) {
  const arch = new THREE.Group();
  const hoopMat = new THREE.MeshBasicMaterial({ color: 0x8fe4d8 });
  hoopMats.push(hoopMat);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(5.9, 0.11, 8, 28, Math.PI), hoopMat);
  hoop.position.y = 0.18;
  arch.add(hoop);
  for (const side of [-1, 1]) {
    const postMat = new THREE.MeshBasicMaterial({ color: 0xe0b56a });
    postMats.push(postMat);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.12), postMat);
    post.position.set(side * 5.9, 0.62, 0);
    arch.add(post);
  }
  scene.add(arch);
  arches.push({ group: arch, z: -3 - i * 6.4 });
}

const craft = new THREE.Group();
scene.add(craft);
const bodyMat = new THREE.MeshStandardMaterial({
  color: 0xe0bc78, emissive: 0x8a5a28, emissiveIntensity: 0.5, metalness: 0.55, roughness: 0.26,
});
const body = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.65, 5), bodyMat);
body.rotation.x = Math.PI / 2;
craft.add(body);
const tip = new THREE.Mesh(
  new THREE.CylinderGeometry(0.07, 0.11, 0.42, 8),
  new THREE.MeshStandardMaterial({ color: 0xf0d7a2, emissive: 0xc49248, emissiveIntensity: 0.55, metalness: 0.5, roughness: 0.22 })
);
tip.rotation.x = Math.PI / 2;
tip.position.z = -0.95;
craft.add(tip);
const wing = new THREE.Mesh(
  new THREE.BoxGeometry(1.85, 0.06, 0.52),
  new THREE.MeshStandardMaterial({ color: 0x1d5260, emissive: 0x1c7480, emissiveIntensity: 0.45, metalness: 0.4, roughness: 0.28 })
);
wing.position.z = 0.12;
craft.add(wing);
const ribbons = [];
for (const side of [-1, 1]) {
  const rib = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 1.7),
    new THREE.MeshBasicMaterial({ color: side < 0 ? 0x7fe0d4 : 0xf0c27a, transparent: true, opacity: 0.85 })
  );
  rib.position.set(side * 0.4, -0.04, 1.15);
  craft.add(rib);
  ribbons.push(rib);
}
const strikeRing = new THREE.Mesh(
  new THREE.RingGeometry(0.85, 1.15, 36),
  new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
);
strikeRing.rotation.x = -Math.PI / 2;
scene.add(strikeRing);
const sweetRing = new THREE.Mesh(
  new THREE.RingGeometry(0.38, 0.58, 32),
  new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0.18, side: THREE.DoubleSide })
);
sweetRing.rotation.x = -Math.PI / 2;
scene.add(sweetRing);

const rival = new THREE.Group();
scene.add(rival);
const core = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.7, 0),
  new THREE.MeshStandardMaterial({ color: 0xe08a72, emissive: 0xa84838, emissiveIntensity: 0.78, metalness: 0.45, roughness: 0.28 })
);
rival.add(core);
const halo = new THREE.Mesh(
  new THREE.TorusGeometry(0.92, 0.045, 8, 24),
  new THREE.MeshBasicMaterial({ color: 0xf0c27a })
);
halo.rotation.x = Math.PI / 2;
rival.add(halo);
const shields = [];
for (let i = 0; i < 3; i++) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.78, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xd7b06a, emissive: 0xa87438, emissiveIntensity: 0.55, metalness: 0.62, roughness: 0.22 })
  );
  rival.add(mesh);
  shields.push({ mesh, hp: 2, alive: true });
}

function makeOrb(primary, counter) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(primary ? 0.3 : 0.26, 20, 16),
    new THREE.MeshStandardMaterial({
      color: counter ? 0xff8a62 : 0xffc878,
      emissive: counter ? 0xff4a28 : 0xff9a3c,
      emissiveIntensity: 1.25, roughness: 0.22, metalness: 0.35,
    })
  );
  scene.add(mesh);
  const light = new THREE.PointLight(counter ? 0xff6a3a : 0xffb15a, 1.6, 7);
  mesh.add(light);
  const spinBand = new THREE.Mesh(
    new THREE.TorusGeometry(primary ? 0.38 : 0.32, 0.035, 6, 16),
    new THREE.MeshBasicMaterial({ color: 0xf6e2b8, transparent: true, opacity: 0.0 })
  );
  mesh.add(spinBand);
  const trail = [];
  for (let i = 0; i < 10; i++) {
    const g = new THREE.Mesh(
      new THREE.SphereGeometry(0.17 - i * 0.012, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.34 - i * 0.028 })
    );
    scene.add(g);
    trail.push(g);
  }
  mesh.visible = false;
  trail.forEach((g) => { g.visible = false; });
  return {
    mesh, trail, light, spinBand, primary: !!primary, counter: !!counter, live: false, towardPlayer: true,
    bank: 0, carom: false, hyper: false, over: false, pierce: false,
    pos: new THREE.Vector3(0, 0.55, -8), vel: new THREE.Vector3(), spin: 0,
  };
}
const primary = makeOrb(true, false);
const bonus = makeOrb(false, false);
const counters = [makeOrb(false, true), makeOrb(false, true)];

const prisms = [];
for (let i = 0; i < 6; i++) {
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.46, 0),
    new THREE.MeshStandardMaterial({
      color: i % 2 ? 0xf0c27a : 0x7fe0d4, emissive: i % 2 ? 0xc4843a : 0x2a9a90,
      emissiveIntensity: 0.9, metalness: 0.45, roughness: 0.18,
    })
  );
  const side = i % 2 ? 1 : -1;
  scene.add(mesh);
  prisms.push({ mesh, cool: 0, side, x: side * 4.05, z: -4 - i * 7.4 });
}
const shock = new THREE.Mesh(
  new THREE.RingGeometry(0.2, 0.4, 36),
  new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0, side: THREE.DoubleSide })
);
shock.rotation.x = -Math.PI / 2;
scene.add(shock);

const streaks = [];
for (let i = 0; i < 16; i++) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.035, 2.4),
    new THREE.MeshBasicMaterial({ color: i % 2 ? 0x7fe0d4 : 0xf0c27a, transparent: true, opacity: 0 })
  );
  scene.add(mesh);
  streaks.push({ mesh, x: (i % 2 ? -1 : 1) * (1.4 + (i % 5) * 0.7), z: -2 - i * 1.6 });
}
const sparks = [];

const spheres = [];
const targets = [];
const hazards = [];
const shards = [];
const rings = [];
const marks = [];

const state = {
  hp: 5, score: 0, act: 0, rally: 0, rivalHp: 18, rivalMax: 18,
  started: false, acted: false, over: false, won: false,
  x: 0, vx: 0, roll: 0, speed: 11, dist: 0, surge: 0,
  hitstop: 0, shake: 0, vignette: 0, iframe: 0, fovKick: 0, rivalCd: 0,
  shieldSpin: 0, spawnT: 0.2, serveT: 0.3, rivalX: 0, rivalZ: -13.5, shatter: 0,
  frenzy: 0, frenzySpawn: 0, shockT: 0, shockHit: false,
  mode: 1, targetX: 0, sweet: 0, overcharge: false, prism: false, banked: false,
  graze: false, grazeT: 0, ring: false, counter: false, slip: 0, slipSeen: false,
  ringT: 2.4, counterT: 3.2, counterTele: 0, banner: '',
};

function rivalMaxFor(act) { return act === 0 ? 18 : act === 1 ? 24 : 30; }
function shieldCount() { return state.act === 0 ? 1 : state.act === 1 ? 2 : 3; }
function setHull() {
  const root = document.getElementById('hull');
  root.classList.toggle('low', state.hp <= 2);
  root.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const cell = document.createElement('i');
    if (i >= state.hp) cell.className = 'off';
    root.appendChild(cell);
  }
}
function setBanner(text) {
  const el = document.getElementById('banner');
  state.banner = text || '';
  el.textContent = text || '';
  el.classList.toggle('show', !!text);
  if (text) setTimeout(() => { if (el.textContent === text) { el.classList.remove('show'); if (state.banner === text) state.banner = ''; } }, 1600);
}
function hud() {
  document.getElementById('score').textContent = String(Math.round(state.score));
  document.getElementById('rally').textContent = rallyScale().toFixed(1) + 'x';
  document.getElementById('rivalfill').style.width = Math.max(0, (state.rivalHp / state.rivalMax) * 100) + '%';
  document.getElementById('vignette').style.opacity = String(state.vignette * 0.9);
}
function rallyScale() {
  if (state.rally < 2) return 1;
  if (state.rally < 4) return 1.3;
  if (state.rally < 7) return 1.6;
  return Math.min(2.4, 2.2 + (state.rally - 7) * 0.04);
}
function clearGroup(list) {
  for (const item of list) scene.remove(item.mesh || item.group);
  list.length = 0;
}
function hideOrb(orb) {
  orb.live = false;
  orb.mesh.visible = false;
  orb.trail.forEach((g) => { g.visible = false; });
  orb.spinBand.material.opacity = 0;
}
function hideBonus() { hideOrb(bonus); }
function resetShields() {
  shields.forEach((sh, i) => {
    sh.alive = i < shieldCount();
    sh.hp = 2;
    sh.mesh.visible = sh.alive;
  });
}
function reset() {
  state.hp = 5; state.score = 0; state.act = 0; state.rally = 0;
  state.rivalHp = 18; state.rivalMax = 18;
  state.started = false; state.acted = false; state.over = false; state.won = false;
  state.x = 0; state.targetX = 0; state.vx = 0; state.roll = 0; state.speed = 11; state.dist = 0; state.surge = 0;
  state.hitstop = 0; state.shake = 0; state.vignette = 0; state.iframe = 0; state.fovKick = 0; state.rivalCd = 0;
  state.spawnT = 0.2; state.serveT = 0.35; state.rivalX = 0; state.rivalZ = -13.5; state.shatter = 0;
  state.frenzy = 0; state.frenzySpawn = 0; state.shockT = 0; state.sweet = 0;
  state.overcharge = false; state.prism = false; state.banked = false;
  state.graze = false; state.grazeT = 0; state.ring = false; state.counter = false;
  state.slip = 0; state.slipSeen = false; state.ringT = 2.4; state.counterT = 3.2; state.counterTele = 0;
  rival.visible = true; rival.scale.setScalar(1);
  hideOrb(primary); primary.over = false;
  hideBonus();
  counters.forEach(hideOrb);
  resetShields();
  clearGroup(spheres); clearGroup(targets); clearGroup(hazards); clearGroup(rings); clearGroup(marks);
  document.body.className = '';
  setHull(); hud(); setBanner('');
  sync();
}
function begin() {
  if (state.started) return;
  state.started = true;
  state.acted = true;
  document.body.classList.add('playing');
  setBanner('ACT I · PURSUIT');
  serve(primary);
}
function serve(orb) {
  orb.live = true;
  orb.towardPlayer = true;
  orb.bank = 0;
  orb.carom = false;
  orb.hyper = false;
  orb.over = false;
  orb.pierce = false;
  orb.mesh.visible = true;
  orb.trail.forEach((g) => { g.visible = true; });
  const spd = 6.15 * rallyScale();
  const ox = orb.primary ? state.rivalX : THREE.MathUtils.clamp(state.rivalX + (Math.random() < 0.5 ? -1.4 : 1.4), -4.2, 4.2);
  orb.pos.set(ox, 0.55, state.rivalZ + 1.1);
  const curve = state.act >= 2 ? (Math.random() < 0.5 ? -0.82 : 0.82) : 0;
  orb.vel.set((Math.random() - 0.5) * 1.2 + curve * 0.35, 0, spd);
  orb.spin = curve;
  tone(230 + state.rally * 10, 0.08, 0.03, 'triangle');
}
function end(won) {
  if ((state.over || state.won) || !state.acted) return;
  hideOrb(primary);
  hideBonus();
  counters.forEach(hideOrb);
  if (won) state.won = true; else state.over = true;
  document.body.classList.remove('playing');
  document.body.classList.add(won ? 'won' : 'over');
  document.getElementById('endscore').textContent = String(Math.round(state.score));
  sync();
}
function hurt() {
  if (!state.acted || state.iframe > 0 || state.over || state.won) return;
  state.hp -= 1;
  state.iframe = 1.2;
  state.vignette = 1;
  state.shake = 0.34;
  tone(84, 0.16, 0.05, 'sine');
  noise(150, 0.12, 0.04);
  setHull();
  if (state.hp <= 0) end(false);
}
function burst(pos, color, n) {
  const count = n || 8;
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.12 + Math.random() * 0.08, 0),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65, roughness: 0.3, metalness: 0.4 })
    );
    mesh.position.copy(pos);
    scene.add(mesh);
    shards.push({
      mesh, age: 0, life: 0.55 + Math.random() * 0.25,
      vel: new THREE.Vector3((Math.random() - 0.5) * 5, 1.2 + Math.random() * 2.4, (Math.random() - 0.5) * 5),
    });
  }
}
function sparkTrail() {
  const z = craft.position.z + 0.4;
  for (let i = 0; i < 5; i++) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 6, 5),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xf0c27a : 0x7fe0d4, transparent: true, opacity: 0.9 })
    );
    mesh.position.set(craft.position.x + (Math.random() - 0.5) * 0.5, craft.position.y - 0.05, z);
    scene.add(mesh);
    sparks.push({ mesh, age: 0, life: 0.38, vx: (Math.random() - 0.5) * 1.4, vz: 3.2 + Math.random() * 2 });
  }
}
function startFrenzy() {
  state.frenzy = 8.2;
  state.frenzySpawn = 0.28;
  setBanner('FRENZY x2');
  bassImpact(1.2);
  burst(rival.position, 0xf0c27a, 16);
}
function startSlipstream() {
  state.slip = 2.8;
  state.slipSeen = true;
  setBanner('SLIPSTREAM OVERDRIVE');
  bassSwell();
  state.fovKick = 1;
  state.surge = Math.min(1.5, state.surge + 0.7);
}
function shatterShield(sh) {
  if (!sh.alive) return;
  sh.alive = false;
  sh.hp = 0;
  sh.mesh.visible = false;
  const wp = new THREE.Vector3();
  sh.mesh.getWorldPosition(wp);
  burst(wp, 0xe0b56a, 14);
  state.score += 90;
  startFrenzy();
  if (!shields.some((s) => s.alive)) startSlipstream();
}
function damageRival(mult, orb) {
  if (state.rivalCd > 0 || state.over || state.won) return;
  state.rivalCd = 0.38;
  let hit = mult;
  if (state.slip > 0 && !shields.some((s) => s.alive)) {
    hit = Math.max(mult, state.rivalHp);
    setBanner('FINISHING STRIKE');
  }
  state.rivalHp -= hit;
  state.score += 60 * hit * Math.max(1, state.rally);
  state.surge = Math.min(1.5, state.surge + 0.45);
  state.fovKick = 1;
  burst(orb.pos ? new THREE.Vector3(curveX(orb.pos.z) + orb.pos.x, dipY(orb.pos.z) + 0.55, orb.pos.z) : rival.position, hit > 1 ? 0xf0c27a : 0x7fe0d4, hit > 1 ? 14 : 8);
  tone(340 + hit * 40, 0.1, 0.04, 'triangle');
  bassImpact(hit > 1 ? 1.25 : 0.9);
  if (hit > 1 && orb && !orb.over && state.slip <= 0) setBanner(hit >= 3 ? 'HYPER CHAIN' : 'BANK STRIKE');
  if (state.rivalHp <= 0) {
    burst(rival.position, 0xf0c27a, 22);
    state.act += 1;
    state.slip = 0;
    if (state.act >= 3) {
      state.shatter = 1.2;
      rival.visible = false;
      setBanner('APEX SHATTERED');
      end(true);
      return;
    }
    state.rivalMax = rivalMaxFor(state.act);
    state.rivalHp = state.rivalMax;
    state.rivalZ = -13.5;
    resetShields();
    setBanner(state.act === 1 ? 'ACT II · CROSSFIRE' : 'ACT III · APEX OVERDRIVE');
  }
  state.rally += 1;
  if (orb && orb.live != null) {
    orb.live = false;
    if (orb.primary) state.serveT = 0.48;
    else if (orb.counter) hideOrb(orb);
    else hideBonus();
  }
}
function addSphere(x, z) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xe8c27a, emissive: 0xc4843a, emissiveIntensity: 0.75, metalness: 0.7, roughness: 0.22 })
  );
  scene.add(mesh);
  spheres.push({ mesh, x, z, vx: 0, vz: 0, hit: false, live: true });
}
function addTarget(x, z) {
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.36, 0),
    new THREE.MeshStandardMaterial({ color: 0x7fe0d4, emissive: 0x2f9a90, emissiveIntensity: 0.85, metalness: 0.4, roughness: 0.22 })
  );
  scene.add(mesh);
  targets.push({ mesh, x, z, live: true });
}
function addHazard(x, z, red) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 1.25, 8),
    new THREE.MeshStandardMaterial({ color: red ? 0xc45a4a : 0x6d8088, emissive: red ? 0x8a3028 : 0x243840, emissiveIntensity: 0.4, roughness: 0.4, metalness: 0.3 })
  );
  scene.add(mesh);
  hazards.push({ mesh, x, z, live: true, grazed: false });
}
function addRing(x, z) {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.09, 8, 28),
    new THREE.MeshBasicMaterial({ color: state.mode === 2 ? 0xf0c27a : 0x7fe0d4 })
  );
  scene.add(mesh);
  rings.push({ mesh, x, z, live: true, threaded: false });
  setBanner('RING GATE');
}
function addMark(x, z) {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.05, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0xff8a62, transparent: true, opacity: 0.9 })
  );
  scene.add(mesh);
  marks.push({ mesh, x, z, life: 0.9 });
}
function spawnWave() {
  const z = -26;
  const lane = (Math.random() - 0.5) * 7;
  addSphere(lane, z);
  if (state.act >= 1) addSphere(THREE.MathUtils.clamp(lane + 1.3, -4.5, 4.5), z - 1.1);
  addTarget(THREE.MathUtils.clamp(lane + (Math.random() < 0.5 ? -2.2 : 2.2), -4.8, 4.8), z - 5);
  if (state.dist > 22) {
    const gap = state.act === 0 ? 3.5 : state.act === 1 ? 2.9 : 2.45;
    const hx = (Math.random() - 0.5) * 5.2;
    addHazard(hx - gap, z - 2.2, false);
    addHazard(hx + gap, z - 2.2, state.act > 0);
  }
}
function launchCounters() {
  const spread = 2.15;
  counters.forEach((orb, i) => {
    orb.live = true;
    orb.towardPlayer = true;
    orb.bank = 0;
    orb.carom = false;
    orb.hyper = false;
    orb.over = false;
    orb.pierce = false;
    orb.mesh.visible = true;
    orb.trail.forEach((g) => { g.visible = true; });
    const side = i === 0 ? -1 : 1;
    orb.pos.set(state.rivalX, 0.55, state.rivalZ + 1.0);
    orb.vel.set(side * 1.7, 0, 7.4 + state.act);
    orb.spin = side * 0.9;
  });
  tone(180, 0.12, 0.04, 'sawtooth');
  bassImpact(0.8);
}
function inSweet(orb) {
  return orb.live && orb.towardPlayer && orb.pos.z > 0.22 && orb.pos.z < 1.28;
}
function allOrbs() { return [primary, bonus, counters[0], counters[1]]; }
function strike(swipe, auto) {
  if (state.over || state.won) return false;
  const cands = allOrbs().filter((o) => o.live && o.towardPlayer && o.pos.z > -1.5 && o.pos.z < 1.95);
  if (!cands.length) return false;
  cands.sort((a, b) => Math.abs(a.pos.z - 0.7) - Math.abs(b.pos.z - 0.7));
  const orb = cands[0];
  const sweetNow = inSweet(orb);
  const speed = swipe ? Math.hypot(swipe.dx, swipe.dy) / Math.max(0.016, swipe.dt) : 0;
  const over = !auto && sweetNow;
  const hyper = !over && !auto && swipe && speed > 900;
  const base = over ? 16.4 : hyper ? 12.4 : 8.2;
  const power = base * rallyScale();
  const swipeDx = swipe ? (swipe.dx || 0) : 0;
  const aim = auto ? THREE.MathUtils.clamp((orb.pos.x - state.rivalX) * -0.18, -0.9, 0.9) : THREE.MathUtils.clamp(swipeDx * 0.01, -1.35, 1.35);
  const spinY = THREE.MathUtils.clamp(state.vx * 0.12 + swipeDx * 0.018 + (swipe ? (swipe.curve || 0) * 0.01 : 0), -2.2, 2.2);
  orb.vel.set(aim * power * (over ? 0.55 : 0.4), 0, -power);
  orb.spin = spinY;
  orb.towardPlayer = false;
  orb.bank = 0;
  orb.carom = false;
  orb.hyper = hyper || over;
  orb.over = over;
  orb.pierce = over;
  if (orb.counter) {
    state.counter = true;
    setBanner('COUNTER-SHATTER');
    bassImpact(1.35);
  }
  if (over) {
    state.overcharge = true;
    state.hitstop = 0.05;
    state.shake = 0.3;
    state.fovKick = 1;
    state.score += 45;
    setBanner('SOLAR OVERCHARGE');
    tone(520, 0.08, 0.045, 'square');
    bassImpact(1.7);
    noise(700, 0.08, 0.03);
  } else if (hyper) {
    state.hitstop = 0.045;
    state.shake = 0.26;
    state.fovKick = 1;
    state.score += 30;
    tone(540, 0.08, 0.045, 'square');
    bassImpact(1.15);
  } else {
    tone(290 + rallyScale() * 36, 0.07, 0.03, 'triangle');
    bassImpact(0.75);
  }
  return true;
}
function firePrism(orb, prism) {
  prism.cool = 1.8;
  prism.mesh.scale.setScalar(1.4);
  orb.bank += 1;
  state.banked = true;
  state.prism = true;
  state.shockT = 0.55;
  state.shockHit = false;
  place(shock, prism.x, 0.08, prism.z);
  setBanner('PRISM SHOCKWAVE');
  bassImpact(1.45);
  burst(prism.mesh.position, 0x7fe0d4, 12);
  state.score += 60;
  for (const h of hazards) {
    if (!h.live) continue;
    if (Math.hypot(h.x - prism.x, h.z - prism.z) < 5.2) {
      h.live = false;
      h.mesh.visible = false;
      burst(h.mesh.position, 0xc45a4a, 7);
      state.score += 25;
    }
  }
  const dx = state.rivalX - orb.pos.x;
  orb.vel.x = THREE.MathUtils.clamp(dx * 1.15, -6, 6);
  orb.vel.z = -Math.max(13, Math.abs(orb.vel.z));
  orb.towardPlayer = false;
  orb.spin *= 0.35;
}
function renderOrb(orb) {
  const z = orb.pos.z;
  orb.mesh.position.set(curveX(z) + orb.pos.x, dipY(z) + orb.pos.y, z);
  orb.mesh.rotation.y += 0.16 + Math.abs(orb.spin) * 0.08;
  orb.mesh.rotation.z = orb.spin * 0.45;
  orb.spinBand.material.opacity = Math.min(0.85, Math.abs(orb.spin) * 0.4);
  orb.spinBand.rotation.x = Math.PI / 2;
  orb.spinBand.rotation.z += orb.spin * 0.2;
  orb.mesh.material.color.set(orb.counter ? 0xff8a62 : orb.over ? 0xff8a4a : 0xffc878);
  orb.mesh.material.emissive.set(orb.counter ? 0xff3a22 : orb.over ? 0xff4a28 : 0xff9a3c);
  orb.mesh.material.emissiveIntensity = orb.over || orb.counter ? 1.55 : 1.25;
  orb.light.color.set(orb.over || orb.counter ? 0xff6a3a : 0xffb15a);
  orb.trail.forEach((g, i) => {
    const tz = orb.pos.z + (i + 1) * 0.16 * (orb.towardPlayer ? -1 : 1);
    const tx = orb.pos.x - orb.spin * (i + 1) * 0.045;
    g.position.lerp(new THREE.Vector3(curveX(tz) + tx, dipY(tz) + orb.pos.y, tz), 0.42);
    g.material.color.set(orb.counter ? 0xff7a58 : orb.over ? 0xff7a48 : 0xffc27a);
    g.material.opacity = (orb.over ? 0.55 : orb.hyper ? 0.5 : 0.32) - i * 0.028;
  });
}
function stepOrb(orb, dt) {
  if (!orb.live) return;
  orb.vel.x += orb.spin * Math.abs(orb.vel.z) * 0.062 * dt * (orb.towardPlayer ? -1 : 1);
  orb.pos.addScaledVector(orb.vel, dt);
  const spd = orb.vel.length();
  const cap = orb.over ? 28 : 24;
  if (spd > cap) orb.vel.multiplyScalar(cap / spd);
  if (Math.abs(orb.pos.x) > RAIL - 0.28) {
    orb.pos.x = THREE.MathUtils.clamp(orb.pos.x, -(RAIL - 0.28), RAIL - 0.28);
    orb.vel.x *= -0.98;
    orb.spin *= -0.7;
    orb.bank += 1;
    state.banked = true;
    noise(430, 0.07, 0.03);
    bassImpact(0.7);
  }
  for (const p of prisms) {
    if (p.cool > 0) continue;
    if (Math.abs(orb.pos.x - p.x) < 1.15 && Math.abs(orb.pos.z - p.z) < 1.05) {
      if (!orb.towardPlayer) firePrism(orb, p);
      else {
        orb.vel.x *= -1;
        orb.bank += 1;
        p.cool = 0.6;
      }
    }
  }
  for (const s of spheres) {
    if (s.live && Math.hypot(orb.pos.x - s.x, orb.pos.z - s.z) < 0.64) {
      orb.carom = true;
      orb.bank += 1;
      state.banked = true;
    }
  }
  if (!orb.towardPlayer && orb.pos.z < state.rivalZ + 1.35) {
    const straight = orb.bank === 0 && Math.abs(orb.spin) < 0.45 && !orb.carom && !orb.pierce;
    let blocked = false;
    if (straight) {
      for (const sh of shields) {
        if (!sh.alive) continue;
        if (Math.abs(orb.pos.x - state.rivalX) < 0.85) blocked = true;
      }
    }
    if (blocked) {
      orb.vel.z = Math.abs(orb.vel.z) * 0.95;
      orb.towardPlayer = true;
      tone(150, 0.08, 0.03, 'sawtooth');
    } else {
      if (orb.pierce) {
        const alive = shields.find((sh) => sh.alive);
        if (alive) shatterShield(alive);
      } else if (orb.bank >= 2 || orb.carom) {
        const alive = shields.find((sh) => sh.alive);
        if (alive) {
          alive.hp -= 1;
          if (alive.hp <= 0) shatterShield(alive);
        }
      }
      if (orb.counter) {
        state.counter = true;
        setBanner('COUNTER-SHATTER');
        burst(rival.position, 0xff8a62, 18);
        bassImpact(1.6);
      }
      const chain = orb.counter ? 4 : orb.over ? 4 : orb.bank >= 2 || orb.carom ? 3 : orb.bank === 1 || Math.abs(orb.spin) > 0.45 || orb.hyper ? 2 : 1;
      damageRival(chain, orb);
    }
  }
  if (orb.towardPlayer && orb.pos.z > 2.35) {
    if (orb.primary) {
      hideOrb(orb);
      hurt();
      state.serveT = 0.5;
    } else if (orb.counter) {
      hideOrb(orb);
      hurt();
    } else hideBonus();
  }
  renderOrb(orb);
}

function layoutTrack(scroll, dt) {
  const span = segments.length * SEG_STEP;
  segments.forEach((seg) => {
    seg.z += scroll * dt;
    if (seg.z > 8) seg.z -= span;
    seg.group.position.set(curveX(seg.z), dipY(seg.z), seg.z);
    seg.group.rotation.y = curveYaw(seg.z);
    seg.group.rotation.z = curveBank(seg.z);
  });
  dashes.forEach((d) => {
    d.z += scroll * dt;
    if (d.z > 6) d.z -= dashes.length * 4.6;
    place(d.mesh, 0, 0.02, d.z);
    d.mesh.rotation.y = curveYaw(d.z);
  });
  arches.forEach((a) => {
    a.z += scroll * dt;
    if (a.z > 7) a.z -= arches.length * 6.4;
    a.group.position.set(curveX(a.z), dipY(a.z) + 0.1, a.z);
    a.group.rotation.y = curveYaw(a.z);
    a.group.rotation.z = curveBank(a.z);
    a.group.visible = a.z < 0.6;
  });
  prisms.forEach((p) => {
    p.cool = Math.max(0, p.cool - dt);
    p.z += scroll * dt;
    if (p.z > 8) p.z -= 48;
    p.mesh.rotation.y += dt * 1.5;
    place(p.mesh, p.x, 0.7, p.z);
    const s = (p.cool > 0 ? 0.75 : 1) + Math.sin(performance.now() * 0.006) * 0.08;
    p.mesh.scale.setScalar(s);
  });
}

function update(dt, input) {
  if (state.hitstop > 0) { state.hitstop -= dt; hud(); return; }
  state.shake = Math.max(0, state.shake - dt);
  state.fovKick = Math.max(0, state.fovKick - dt * 2);
  state.iframe = Math.max(0, state.iframe - dt);
  state.vignette = Math.max(0, state.vignette - dt * 1.05);
  state.surge = Math.max(0, state.surge - dt * 0.55);
  state.rivalCd = Math.max(0, state.rivalCd - dt);
  state.shatter = Math.max(0, state.shatter - dt);
  state.grazeT = Math.max(0, state.grazeT - dt);
  state.slip = Math.max(0, state.slip - dt);
  state.shieldSpin += dt * (1.15 + state.act * 0.4);
  state.frenzy = Math.max(0, state.frenzy - dt);
  if (state.frenzySpawn > 0) {
    state.frenzySpawn -= dt;
    if (state.frenzySpawn <= 0 && state.frenzy > 0 && !bonus.live) serve(bonus);
  }
  if (state.frenzy <= 0 && bonus.live && bonus.towardPlayer && bonus.pos.z < 0.2) hideBonus();

  const scroll = state.started && !state.over && !state.won ? state.speed * (state.slip > 0 ? 1.28 : 1) : 4.5;
  state.dist += scroll * dt;
  layoutTrack(scroll, dt);

  if (state.started && !state.over && !state.won) {
    let targetX = state.x;
    if (state.mode === 2) {
      if (pointer.glideHold > 0) pointer.glideHold -= dt;
      targetX = THREE.MathUtils.clamp(state.targetX, -TRACK_LIMIT, TRACK_LIMIT);
      const prev = state.x;
      state.x += (targetX - state.x) * Math.min(1, dt * 5.4);
      state.x = THREE.MathUtils.clamp(state.x, -TRACK_LIMIT, TRACK_LIMIT);
      state.vx = (state.x - prev) / Math.max(dt, 0.001);
    } else {
      targetX = input.steerX == null ? state.x : THREE.MathUtils.clamp((input.steerX - 0.5) * 11, -TRACK_LIMIT, TRACK_LIMIT);
      const prev = state.x;
      state.x += (targetX - state.x) * Math.min(1, dt * 9.0);
      state.x = THREE.MathUtils.clamp(state.x, -TRACK_LIMIT, TRACK_LIMIT);
      state.vx = (state.x - prev) / Math.max(dt, 0.001);
    }
    state.targetX = THREE.MathUtils.clamp(targetX, -TRACK_LIMIT, TRACK_LIMIT);
    state.roll += ((-state.vx * 0.11) - state.roll) * Math.min(1, dt * 8);
    state.speed = 11 + state.act * 2.2 + state.surge * 5.8 + (state.grazeT > 0 ? 2.4 : 0);
    state.spawnT -= dt;
    if (state.spawnT <= 0) {
      state.spawnT = Math.max(0.7, 1.25 - state.act * 0.16);
      spawnWave();
    }
    if (!primary.live) {
      state.serveT -= dt;
      if (state.serveT <= 0) serve(primary);
    }
    if (state.act >= 1) {
      state.ringT -= dt;
      if (state.ringT <= 0) {
        state.ringT = 3.4;
        addRing(THREE.MathUtils.clamp((Math.random() - 0.5) * 4.2, -2.6, 2.6), -24);
      }
      if (state.counterTele > 0) {
        state.counterTele -= dt;
        if (state.counterTele <= 0) launchCounters();
      } else {
        state.counterT -= dt;
        if (state.counterT <= 0 && !counters.some((o) => o.live)) {
          state.counterT = 5.2;
          state.counterTele = 0.85;
          setBanner('COUNTER SPLIT');
          addMark(state.rivalX - 1.6, state.rivalZ + 1.4);
          addMark(state.rivalX + 1.6, state.rivalZ + 1.4);
        }
      }
    }
  }

  const evade = state.act >= 1 ? Math.sin(state.dist * 0.08) * (1.2 + state.act * 0.45) : 0;
  state.rivalX += (evade - state.rivalX) * Math.min(1, dt * 1.6);
  const wantZ = state.slip > 0 ? -8.1 : -13.5;
  state.rivalZ += (wantZ - state.rivalZ) * Math.min(1, dt * 2.2);
  rival.position.set(curveX(state.rivalZ) + state.rivalX, dipY(state.rivalZ) + 0.9, state.rivalZ);
  rival.rotation.y = curveYaw(state.rivalZ);
  const nShield = shieldCount();
  shields.forEach((sh, i) => {
    sh.mesh.visible = sh.alive && i < nShield && rival.visible;
    const a = state.shieldSpin + i * (Math.PI * 2 / Math.max(1, nShield));
    sh.mesh.position.set(Math.cos(a) * 1.02, Math.sin(a * 0.6) * 0.14, 0.85);
    sh.mesh.rotation.y = a;
  });
  core.rotation.y += dt * 0.8;
  halo.rotation.z += dt * 1.1;

  state.x = THREE.MathUtils.clamp(state.x, -TRACK_LIMIT, TRACK_LIMIT);
  const craftZ = 0.15;
  craft.position.set(curveX(craftZ) + state.x, dipY(craftZ) + 0.5, craftZ);
  craft.rotation.z = state.roll + curveBank(craftZ) * 0.45;
  craft.rotation.y = curveYaw(craftZ) + state.roll * 0.35;
  bodyMat.emissiveIntensity = state.iframe > 0 ? 0.55 + Math.sin(performance.now() * 0.03) * 0.28 : 0.5;
  ribbons.forEach((r) => { r.scale.z = 1 + state.surge * 1.4 + (state.grazeT > 0 ? 0.8 : 0); });
  place(strikeRing, state.x, 0.06, 0.9);
  strikeRing.material.opacity = 0.4 + Math.sin(performance.now() * 0.007) * 0.3;
  const sweetOrb = allOrbs().find((o) => inSweet(o));
  state.sweet = sweetOrb ? 1 : 0;
  place(sweetRing, state.x, 0.07, 0.72);
  sweetRing.material.opacity = state.sweet ? 0.42 + Math.sin(performance.now() * 0.02) * 0.28 : 0.12;
  sweetRing.scale.setScalar(state.sweet ? 1 + Math.sin(performance.now() * 0.02) * 0.1 : 1);

  if (state.shockT > 0) {
    state.shockT -= dt;
    const u = 1 - state.shockT / 0.55;
    shock.scale.setScalar(0.4 + u * 8);
    shock.material.opacity = 0.7 * (1 - u);
    shock.material.color.set(u < 0.5 ? 0xf0c27a : 0x7fe0d4);
  } else shock.material.opacity = 0;

  const lineOn = state.slip > 0 || state.grazeT > 0;
  streaks.forEach((s, i) => {
    s.z += scroll * dt * 1.4;
    if (s.z > 4) s.z -= 28;
    place(s.mesh, state.x + s.x * 0.35, 0.7 + (i % 3) * 0.25, s.z);
    s.mesh.material.opacity = lineOn ? 0.55 : 0;
  });

  if (state.started && !state.over && !state.won) {
    if (input.swipe) strike(input.swipe, false);
    for (const orb of allOrbs()) {
      if (orb.live && orb.towardPlayer && orb.pos.z > 1.32 && orb.pos.z < 1.85 && Math.abs(orb.pos.x - state.x) < 1.55) {
        strike(null, true);
      }
    }
    allOrbs().forEach((orb) => stepOrb(orb, dt));
  } else if (primary.live) renderOrb(primary);

  const move = scroll * dt;
  for (const s of spheres) {
    if (!s.live) continue;
    if (s.hit) {
      s.x += s.vx * dt;
      s.z += s.vz * dt;
    } else s.z += move;
    if (Math.abs(s.x) > RAIL - 0.2) {
      s.x = THREE.MathUtils.clamp(s.x, -(RAIL - 0.2), RAIL - 0.2);
      s.vx *= -1;
    }
    place(s.mesh, s.x, 0.46, s.z);
    if (!s.hit && Math.abs(s.z - craftZ) < 0.9 && Math.abs(s.x - state.x) < 0.95) {
      s.hit = true;
      s.vx = (s.x - state.x) * 6.5 + state.vx * 0.14;
      s.vz = -15 - state.surge * 3;
      state.score += 18;
      tone(250, 0.06, 0.03, 'triangle');
    }
    if (s.hit && s.z < state.rivalZ + 1.2 && Math.abs(s.x - state.rivalX) < 1.35) {
      s.live = false;
      s.mesh.visible = false;
      burst(s.mesh.position, 0xd7b06a, 8);
      damageRival(1, primary.live ? primary : { pos: { x: s.x, z: s.z }, over: false, primary: false });
    }
    if (s.z > 5 || s.z < -40) { s.live = false; s.mesh.visible = false; }
  }
  for (const t of targets) {
    if (!t.live) continue;
    t.z += move;
    place(t.mesh, t.x, 0.55, t.z);
    t.mesh.rotation.y += dt * 1.7;
    t.mesh.scale.setScalar(1 + Math.sin(performance.now() * 0.007) * 0.1);
    for (const s of spheres) {
      if (!s.live || !s.hit) continue;
      if (Math.hypot(s.x - t.x, s.z - t.z) < 0.82) {
        t.live = false;
        t.mesh.visible = false;
        state.score += 70;
        state.surge = Math.min(1.5, state.surge + 0.4);
        burst(t.mesh.position, 0x7fe0d4);
        tone(380, 0.08, 0.03, 'triangle');
      }
    }
    if (t.z > 5) { t.live = false; t.mesh.visible = false; }
  }
  for (const h of hazards) {
    if (!h.live) continue;
    h.z += move;
    place(h.mesh, h.x, 0.55, h.z);
    const gap = Math.abs(h.x - state.x);
    if (state.started && Math.abs(h.z) < 0.7 && gap < 0.62) {
      h.live = false;
      h.mesh.visible = false;
      hurt();
    } else if (state.started && !h.grazed && Math.abs(h.z) < 0.85 && gap >= 0.62 && gap < 1.28) {
      h.grazed = true;
      state.graze = true;
      state.grazeT = 0.7;
      state.fovKick = 1;
      state.rally += 1;
      state.score += 35;
      state.surge = Math.min(1.5, state.surge + 0.35);
      setBanner('GRAZE BOOST');
      turbineWhoosh();
      sparkTrail();
    }
    for (const s of spheres) {
      if (s.live && s.hit && Math.hypot(s.x - h.x, s.z - h.z) < 0.7) {
        h.live = false;
        h.mesh.visible = false;
        burst(h.mesh.position, 0xc45a4a);
        state.score += 25;
      }
    }
    if (h.z > 5) { h.live = false; h.mesh.visible = false; }
  }
  for (const r of rings) {
    if (!r.live) continue;
    r.z += move;
    place(r.mesh, r.x, 1.05, r.z);
    r.mesh.rotation.y = curveYaw(r.z);
    r.mesh.rotation.z += dt * 1.4;
    if (!r.threaded && r.z > -0.2 && r.z < 0.7 && Math.abs(state.x - r.x) < 1.25) {
      r.threaded = true;
      state.ring = true;
      state.score += 80;
      state.surge = Math.min(1.5, state.surge + 0.55);
      state.fovKick = 1;
      setBanner('RING THREAD');
      bassImpact(1.1);
      burst(r.mesh.position, 0xf0c27a, 10);
    }
    if (r.z > 5) { r.live = false; r.mesh.visible = false; }
  }
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    m.life -= dt;
    m.z = state.rivalZ + 1.4;
    place(m.mesh, m.x, 1.1, m.z);
    m.mesh.material.opacity = Math.max(0, m.life);
    m.mesh.rotation.z += dt * 3;
    if (m.life <= 0) { scene.remove(m.mesh); marks.splice(i, 1); }
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.age += dt;
    s.mesh.position.x += s.vx * dt;
    s.mesh.position.z += s.vz * dt;
    s.mesh.material.opacity = Math.max(0, 0.9 * (1 - s.age / s.life));
    if (s.age > s.life) { scene.remove(s.mesh); sparks.splice(i, 1); }
  }
  for (let i = shards.length - 1; i >= 0; i--) {
    const s = shards[i];
    s.age += dt;
    s.vel.y -= 5 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    if (s.age > s.life) { scene.remove(s.mesh); shards.splice(i, 1); }
  }
  hud();
  sync();
}

function sync() {
  const lead = allOrbs().find((o) => o.live && o.towardPlayer) || primary;
  const ball = spheres.find((s) => s.live && !s.hit && s.z < 2);
  const threat = hazards.find((h) => h.live && h.z < 3 && h.z > -7);
  const prism = prisms.find((p) => p.z < 2 && p.z > -10);
  const ring = rings.find((r) => r.live && r.z < 2 && r.z > -12);
  Object.assign(play, {
    ready: true, started: state.started, acted: state.acted, hp: state.hp,
    over: state.over, won: state.won, score: Math.round(state.score), act: state.act,
    rivalHp: state.rivalHp, orbZ: lead.pos.z, orbX: lead.pos.x, towardPlayer: lead.towardPlayer,
    live: lead.live, px: state.x, targetX: state.targetX, hintX: ball ? ball.x : lead.pos.x,
    dangerX: threat ? threat.x : null, dangerZ: threat ? threat.z : null,
    hazards: hazards.filter((h) => h.live && h.z > -12 && h.z < 2).map((h) => ({ x: h.x, z: h.z })),
    prismX: prism ? prism.x : null, prismZ: prism ? prism.z : null,
    ringX: ring ? ring.x : null, ringZ: ring ? ring.z : null,
    sweet: state.sweet, overcharge: state.overcharge, frenzy: state.frenzy > 0, bonus: bonus.live,
    shock: state.prism, banked: state.banked, bank: lead.bank, mode: state.mode,
    graze: state.graze, ring: state.ring, counter: state.counter, slip: state.slipSeen,
    curve: curveX(0.15), dip: dipY(0.15), banner: state.banner,
    fov: camera.fov, three: THREE.REVISION, err: play.err || '',
  });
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

const pointer = { down: false, sx: 0, sy: 0, x: 0, y: 0, t0: 0, lx: 0, curve: 0, steerX: null, dragX0: 0, craftX0: 0, glideTarget: 0, glideHold: 0 };
let pendingSwipe = null;
function onDown(x, y) {
  audio();
  pointer.down = true;
  pointer.sx = pointer.x = pointer.lx = x;
  pointer.sy = pointer.y = y;
  pointer.t0 = performance.now();
  pointer.curve = 0;
  pointer.steerX = x / window.innerWidth;
  pointer.dragX0 = x;
  pointer.craftX0 = state.x;
  pointer.glideTarget = state.x;
  state.targetX = state.x;
  if (!state.started) begin();
}
function onMove(x, y) {
  if (!pointer.down) return;
  pointer.curve += x - pointer.lx;
  pointer.lx = x;
  pointer.x = x; pointer.y = y;
  pointer.steerX = x / window.innerWidth;
  if (state.mode === 2) {
    pointer.glideTarget = THREE.MathUtils.clamp(pointer.craftX0 + (x - pointer.dragX0) * 0.018, -5.2, 5.2);
    state.targetX = pointer.glideTarget;
  }
}
function onUp(x, y) {
  if (!pointer.down) return;
  pointer.down = false;
  const dt = Math.max(0.016, (performance.now() - pointer.t0) / 1000);
  const dx = (x == null ? pointer.x : x) - pointer.sx;
  const dy = (y == null ? pointer.y : y) - pointer.sy;
  const dist = Math.hypot(dx, dy);
  const speed = dist / dt;
  if (state.mode === 2) {
    if (dist < 18) {
      const tapX = x == null ? pointer.x : x;
      const mid = window.innerWidth * 0.5;
      if (Math.abs(tapX - mid) > 28) {
        const side = tapX < mid ? -1 : 1;
        state.targetX = THREE.MathUtils.clamp(state.x + side * 0.48, -5.2, 5.2);
        pointer.glideTarget = state.targetX;
        pointer.glideHold = 0.28;
      } else {
        state.targetX = THREE.MathUtils.clamp(state.x, -5.2, 5.2);
        pointer.glideTarget = state.targetX;
      }
    } else if (speed > 980 && dist > 36) {
      pendingSwipe = { dx, dy, dt, curve: pointer.curve };
      state.targetX = THREE.MathUtils.clamp(state.x, -5.2, 5.2);
    } else {
      state.targetX = THREE.MathUtils.clamp(pointer.glideTarget, -5.2, 5.2);
    }
  } else if (dist > 22) pendingSwipe = { dx, dy, dt, curve: pointer.curve };
  pointer.steerX = x / window.innerWidth;
}
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); onDown(e.clientX, e.clientY); });
canvas.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY));
canvas.addEventListener('pointerup', (e) => onUp(e.clientX, e.clientY));
canvas.addEventListener('pointercancel', (e) => onUp(e.clientX, e.clientY));
function recenterCraft() {
  state.x = 0;
  state.targetX = 0;
  state.vx = 0;
  state.roll = 0;
  pointer.down = false;
  pointer.dragX0 = 0;
  pointer.craftX0 = 0;
  pointer.glideTarget = 0;
  pointer.glideHold = 0;
  pointer.steerX = null;
  craft.position.x = curveX(0.15);
  camera.position.x = curveX(0.15);
}
function applyMode(mode) {
  state.mode = mode === 2 ? 2 : 1;
  recenterCraft();
  const glide = state.mode === 2;
  const bg = glide ? 0x1a1228 : 0x0b1c28;
  renderer.setClearColor(bg, 1);
  scene.background.set(bg);
  scene.fog.color.set(bg);
  floorMat.color.set(glide ? 0x2a2438 : 0x1a4652);
  floorMat.emissive.set(glide ? 0x1c1628 : 0x12343c);
  bankMat.color.set(glide ? 0x32283c : 0x163e4a);
  bankMat.emissive.set(glide ? 0x221828 : 0x0e2c34);
  railMats.forEach((m) => { m.color.set(glide ? 0xe0a090 : 0xd0ae72); m.emissive.set(glide ? 0xa85a48 : 0x8a6230); });
  wallMats.forEach((m) => { m.color.set(glide ? 0x241c30 : 0x1a2830); m.emissive.set(glide ? 0x181222 : 0x102028); });
  trimMats.forEach((m) => m.color.set(glide ? 0xe0a090 : 0xe0b56a));
  hoopMats.forEach((m) => m.color.set(glide ? 0xe0a060 : 0x8fe4d8));
  postMats.forEach((m) => m.color.set(glide ? 0xd4925a : 0xe0b56a));
  document.getElementById('badge').textContent = glide ? 'RV4 · M2' : 'RV4 · M1';
  ['m1', 'end-m1'].forEach((id) => document.getElementById(id).classList.toggle('on', !glide));
  ['m2', 'end-m2'].forEach((id) => document.getElementById(id).classList.toggle('on', glide));
  play.mode = state.mode;
}
function bindMode(id, mode) {
  document.getElementById(id).addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    applyMode(mode);
  });
}
bindMode('m1', 1);
bindMode('m2', 2);
bindMode('end-m1', 1);
bindMode('end-m2', 2);
document.getElementById('again').addEventListener('click', (e) => { e.stopPropagation(); const mode = state.mode; reset(); applyMode(mode); recenterCraft(); });
document.getElementById('end-m1').addEventListener('click', (e) => { e.stopPropagation(); reset(); applyMode(1); });
document.getElementById('end-m2').addEventListener('click', (e) => { e.stopPropagation(); reset(); applyMode(2); });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  try {
    const input = { swipe: pendingSwipe, steerX: pointer.steerX };
    pendingSwipe = null;
    update(dt, input);
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const slipFov = state.slip > 0 ? 14 * Math.min(1, state.slip / 0.45) : 0;
    camera.fov = 60 + state.surge * 12 + state.fovKick * 8 + slipFov + (state.grazeT > 0 ? 5 : 0);
    camera.updateProjectionMatrix();
    const camX = THREE.MathUtils.clamp(state.x, -TRACK_LIMIT, TRACK_LIMIT);
    const baseX = curveX(0.15);
    const baseY = dipY(0.15);
    camera.position.set(baseX + camX + shakeX, baseY + 2.9 + state.fovKick * 0.18, 7.85);
    camera.lookAt(curveX(-10) + camX, dipY(-10) + 1.0, -10);
    camera.rotation.z = state.roll * 0.5 + curveBank(-3.2) * 0.55;
    renderer.render(scene, camera);
    play.ready = true;
  } catch (err) {
    play.err = String(err && err.stack || err);
    play.ready = true;
    if (!play._log) { console.error(play.err); play._log = true; }
  }
  requestAnimationFrame(frame);
}
window.__RV4 = { setMode: applyMode };
reset();
applyMode(1);
requestAnimationFrame(frame);
