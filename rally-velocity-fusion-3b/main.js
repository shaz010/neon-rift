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
const canyon = new THREE.Group();
scene.add(canyon);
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
const track = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.22, 84), floorMat);
track.position.set(0, -0.18, 0);
canyon.add(track);
for (const side of [-1, 1]) {
  const bank = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.2, 84), bankMat);
  bank.position.set(side * 4.55, 0.18, 0);
  bank.rotation.z = side * -0.38;
  canyon.add(bank);
  const railMat = new THREE.MeshStandardMaterial({ color: 0xd0ae72, emissive: 0x8a6230, emissiveIntensity: 0.55, metalness: 0.58, roughness: 0.24 });
  railMats.push(railMat);
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.78, 84),
    railMat
  );
  rail.position.set(side * 6.45, 0.62, 0);
  canyon.add(rail);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a2830, roughness: 0.55, metalness: 0.22, emissive: 0x102028, emissiveIntensity: 0.3 });
  wallMats.push(wallMat);
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 3.4, 84),
    wallMat
  );
  wall.position.set(side * 7.55, 1.55, 0);
  canyon.add(wall);
  const trimMat = new THREE.MeshBasicMaterial({ color: 0xe0b56a });
  trimMats.push(trimMat);
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 84),
    trimMat
  );
  trim.position.set(side * 7.28, 3.22, 0);
  canyon.add(trim);
}
canyon.position.z = -26;

const dashes = [];
for (let i = 0; i < 16; i++) {
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.03, 1.6),
    new THREE.MeshBasicMaterial({ color: 0xc9a36a })
  );
  dash.position.set(0, 0.02, -2 - i * 5);
  scene.add(dash);
  dashes.push(dash);
}
const arches = [];
for (let i = 0; i < 10; i++) {
  const arch = new THREE.Group();
  const hoopMat = new THREE.MeshBasicMaterial({ color: 0x8fe4d8 });
  hoopMats.push(hoopMat);
  const hoop = new THREE.Mesh(
    new THREE.TorusGeometry(5.35, 0.11, 8, 28, Math.PI),
    hoopMat
  );
  hoop.position.y = 0.18;
  arch.add(hoop);
  for (const side of [-1, 1]) {
    const postMat = new THREE.MeshBasicMaterial({ color: 0xe0b56a });
    postMats.push(postMat);
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 1.15, 0.12),
      postMat
    );
    post.position.set(side * 5.35, 0.62, 0);
    arch.add(post);
  }
  arch.position.set(0, 0.1, -3 - i * 7.2);
  scene.add(arch);
  arches.push(arch);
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

function makeOrb(primary) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(primary ? 0.3 : 0.26, 20, 16),
    new THREE.MeshStandardMaterial({ color: 0xffc878, emissive: 0xff9a3c, emissiveIntensity: 1.25, roughness: 0.22, metalness: 0.35 })
  );
  scene.add(mesh);
  const light = new THREE.PointLight(0xffb15a, 1.6, 7);
  mesh.add(light);
  const trail = [];
  for (let i = 0; i < 10; i++) {
    const g = new THREE.Mesh(
      new THREE.SphereGeometry(0.17 - i * 0.012, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.34 - i * 0.028 })
    );
    scene.add(g);
    trail.push(g);
  }
  return {
    mesh, trail, light, primary, live: false, towardPlayer: true,
    bank: 0, carom: false, hyper: false, over: false, pierce: false,
    pos: new THREE.Vector3(0, 0.55, -8), vel: new THREE.Vector3(), spin: 0,
  };
}
const primary = makeOrb(true);
const bonus = makeOrb(false);
bonus.mesh.visible = false;
bonus.trail.forEach((g) => { g.visible = false; });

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
  mesh.position.set(side * 4.05, 0.7, -4 - i * 7.4);
  scene.add(mesh);
  prisms.push({ mesh, cool: 0, side });
}
const shock = new THREE.Mesh(
  new THREE.RingGeometry(0.2, 0.4, 36),
  new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0, side: THREE.DoubleSide })
);
shock.rotation.x = -Math.PI / 2;
shock.position.y = 0.08;
scene.add(shock);

const spheres = [];
const targets = [];
const hazards = [];
const shards = [];

const state = {
  hp: 5, score: 0, act: 0, rally: 0, rivalHp: 18, rivalMax: 18,
  started: false, acted: false, over: false, won: false,
  x: 0, vx: 0, roll: 0, speed: 11, dist: 0, surge: 0,
  hitstop: 0, shake: 0, vignette: 0, iframe: 0, fovKick: 0, rivalCd: 0,
  shieldSpin: 0, spawnT: 0.2, serveT: 0.3, rivalX: 0, shatter: 0,
  frenzy: 0, frenzySpawn: 0, shockT: 0, shockHit: false,
  mode: 1, targetX: 0, sweet: 0, overcharge: false, prism: false, banked: false,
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
  el.textContent = text || '';
  el.classList.toggle('show', !!text);
  if (text) setTimeout(() => { if (el.textContent === text) el.classList.remove('show'); }, 1600);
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
function clearList(list) {
  for (const item of list) scene.remove(item.mesh);
  list.length = 0;
}
function hideBonus() {
  bonus.live = false;
  bonus.mesh.visible = false;
  bonus.trail.forEach((g) => { g.visible = false; });
}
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
  state.spawnT = 0.2; state.serveT = 0.35; state.rivalX = 0; state.shatter = 0;
  state.frenzy = 0; state.frenzySpawn = 0; state.shockT = 0; state.sweet = 0;
  state.overcharge = false; state.prism = false; state.banked = false;
  rival.visible = true; rival.scale.setScalar(1);
  primary.live = false; primary.over = false;
  hideBonus();
  resetShields();
  clearList(spheres); clearList(targets); clearList(hazards);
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
  orb.pos.set(ox, 0.55, rival.position.z + 1.1);
  const curve = state.act >= 2 ? (Math.random() < 0.5 ? -0.82 : 0.82) : 0;
  orb.vel.set((Math.random() - 0.5) * 1.2 + curve * 0.35, 0, spd);
  orb.spin = curve;
  tone(230 + state.rally * 10, 0.08, 0.03, 'triangle');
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
function startFrenzy() {
  state.frenzy = 8.2;
  state.frenzySpawn = 0.28;
  setBanner('FRENZY x2');
  bassImpact(1.2);
  burst(rival.position, 0xf0c27a, 16);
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
}
function damageRival(mult, orb) {
  if (state.rivalCd > 0 || state.over || state.won) return;
  state.rivalCd = 0.38;
  state.rivalHp -= mult;
  state.score += 60 * mult * Math.max(1, state.rally);
  state.surge = Math.min(1.5, state.surge + 0.45);
  state.fovKick = 1;
  burst(orb.pos, mult > 1 ? 0xf0c27a : 0x7fe0d4, mult > 1 ? 14 : 8);
  tone(340 + mult * 40, 0.1, 0.04, 'triangle');
  bassImpact(mult > 1 ? 1.25 : 0.9);
  if (mult > 1 && !orb.over) setBanner(mult >= 3 ? 'HYPER CHAIN' : 'BANK STRIKE');
  if (state.rivalHp <= 0) {
    burst(rival.position, 0xf0c27a, 22);
    state.act += 1;
    if (state.act >= 3) {
      state.shatter = 1.2;
      rival.visible = false;
      setBanner('APEX SHATTERED');
      end(true);
      return;
    }
    state.rivalMax = rivalMaxFor(state.act);
    state.rivalHp = state.rivalMax;
    resetShields();
    setBanner(state.act === 1 ? 'ACT II · CROSSFIRE' : 'ACT III · APEX OVERDRIVE');
  }
  state.rally += 1;
  orb.live = false;
  if (orb.primary) state.serveT = 0.48;
  else hideBonus();
}
function addSphere(x, z) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xe8c27a, emissive: 0xc4843a, emissiveIntensity: 0.75, metalness: 0.7, roughness: 0.22 })
  );
  mesh.position.set(x, 0.46, z);
  scene.add(mesh);
  spheres.push({ mesh, vx: 0, vz: 0, hit: false, live: true });
}
function addTarget(x, z) {
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.36, 0),
    new THREE.MeshStandardMaterial({ color: 0x7fe0d4, emissive: 0x2f9a90, emissiveIntensity: 0.85, metalness: 0.4, roughness: 0.22 })
  );
  mesh.position.set(x, 0.55, z);
  scene.add(mesh);
  targets.push({ mesh, live: true });
}
function addHazard(x, z, red) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 1.25, 8),
    new THREE.MeshStandardMaterial({ color: red ? 0xc45a4a : 0x6d8088, emissive: red ? 0x8a3028 : 0x243840, emissiveIntensity: 0.4, roughness: 0.4, metalness: 0.3 })
  );
  mesh.position.set(x, 0.55, z);
  scene.add(mesh);
  hazards.push({ mesh, live: true });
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
function inSweet(orb) {
  return orb.live && orb.towardPlayer && orb.pos.z > 0.22 && orb.pos.z < 1.28;
}
function strike(swipe, auto) {
  if (state.over || state.won) return false;
  const cands = [primary, bonus].filter((o) => o.live && o.towardPlayer && o.pos.z > -1.5 && o.pos.z < 1.95);
  if (!cands.length) return false;
  cands.sort((a, b) => Math.abs(a.pos.z - 0.7) - Math.abs(b.pos.z - 0.7));
  const orb = cands[0];
  const sweetNow = inSweet(orb);
  const speed = swipe ? Math.hypot(swipe.dx, swipe.dy) / Math.max(0.016, swipe.dt) : 0;
  const over = !auto && sweetNow;
  const hyper = !over && !auto && swipe && speed > 900;
  const base = over ? 16.4 : hyper ? 12.4 : 8.2;
  const power = base * rallyScale() * (over ? 1 : 1);
  const aim = auto ? THREE.MathUtils.clamp((orb.pos.x - state.rivalX) * -0.18, -0.9, 0.9) : THREE.MathUtils.clamp((swipe.dx || 0) * 0.01, -1.35, 1.35);
  const curve = auto ? 0 : THREE.MathUtils.clamp((swipe.curve || swipe.dx || 0) * 0.014, -1.6, 1.6);
  orb.vel.set(aim * power * (over ? 0.55 : 0.4), 0, -power);
  orb.spin = curve;
  orb.towardPlayer = false;
  orb.bank = 0;
  orb.carom = false;
  orb.hyper = hyper || over;
  orb.over = over;
  orb.pierce = over;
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
  shock.position.set(prism.mesh.position.x, 0.08, prism.mesh.position.z);
  setBanner('PRISM SHOCKWAVE');
  bassImpact(1.45);
  burst(prism.mesh.position, 0x7fe0d4, 12);
  state.score += 60;
  for (const h of hazards) {
    if (!h.live) continue;
    if (h.mesh.position.distanceTo(prism.mesh.position) < 5.2) {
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
  orb.spin = 0;
}
function stepOrb(orb, dt) {
  if (!orb.live) return;
  if (state.towardHold) return;
  orb.vel.x += orb.spin * orb.vel.z * 0.038 * dt;
  orb.pos.addScaledVector(orb.vel, dt);
  const spd = orb.vel.length();
  const cap = orb.over ? 28 : 24;
  if (spd > cap) orb.vel.multiplyScalar(cap / spd);
  if (Math.abs(orb.pos.x) > RAIL - 0.28) {
    orb.pos.x = THREE.MathUtils.clamp(orb.pos.x, -(RAIL - 0.28), RAIL - 0.28);
    orb.vel.x *= -0.98;
    orb.bank += 1;
    state.banked = true;
    noise(430, 0.07, 0.03);
    bassImpact(0.7);
  }
  for (const p of prisms) {
    if (p.cool > 0) continue;
    if (Math.abs(orb.pos.x - p.mesh.position.x) < 1.15 && Math.abs(orb.pos.z - p.mesh.position.z) < 1.05) {
      if (!orb.towardPlayer) firePrism(orb, p);
      else {
        const n = orb.pos.clone().sub(p.mesh.position).normalize();
        orb.vel.reflect(n);
        orb.bank += 1;
        p.cool = 0.6;
      }
    }
  }
  for (const s of spheres) {
    if (s.live && orb.pos.distanceTo(s.mesh.position) < 0.64) {
      orb.carom = true;
      orb.bank += 1;
      state.banked = true;
    }
  }
  if (!orb.towardPlayer && orb.pos.z < rival.position.z + 1.35) {
    const straight = orb.bank === 0 && Math.abs(orb.spin) < 0.45 && !orb.carom && !orb.pierce;
    let blocked = false;
    if (straight) {
      for (const sh of shields) {
        if (!sh.alive) continue;
        const wp = new THREE.Vector3();
        sh.mesh.getWorldPosition(wp);
        if (Math.abs(orb.pos.x - wp.x) < 0.7 || Math.abs(orb.pos.x - state.rivalX) < 0.55) blocked = true;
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
      const chain = orb.over ? 4 : orb.bank >= 2 || orb.carom ? 3 : orb.bank === 1 || Math.abs(orb.spin) > 0.45 || orb.hyper ? 2 : 1;
      damageRival(chain, orb);
    }
  }
  if (orb.towardPlayer && orb.pos.z > 2.35) {
    if (orb.primary) {
      orb.live = false;
      hurt();
      state.serveT = 0.5;
    } else hideBonus();
  }
  orb.mesh.position.copy(orb.pos);
  orb.mesh.rotation.y += dt * (10 + Math.abs(orb.spin) * 8);
  orb.mesh.material.color.set(orb.over ? 0xff8a4a : 0xffc878);
  orb.mesh.material.emissive.set(orb.over ? 0xff4a28 : 0xff9a3c);
  orb.mesh.material.emissiveIntensity = orb.over ? 1.55 : 1.25;
  orb.light.color.set(orb.over ? 0xff6a3a : 0xffb15a);
  orb.trail.forEach((g, i) => {
    g.position.lerp(orb.pos, 0.42);
    g.position.z += (i + 1) * 0.16 * (orb.towardPlayer ? -1 : 1);
    g.material.color.set(orb.over ? 0xff7a48 : 0xffc27a);
    g.material.opacity = (orb.over ? 0.55 : orb.hyper ? 0.5 : 0.32) - i * 0.028;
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
  state.shieldSpin += dt * (1.15 + state.act * 0.4);
  state.frenzy = Math.max(0, state.frenzy - dt);
  if (state.frenzySpawn > 0) {
    state.frenzySpawn -= dt;
    if (state.frenzySpawn <= 0 && state.frenzy > 0 && !bonus.live) serve(bonus);
  }
  if (state.frenzy <= 0 && bonus.live && bonus.towardPlayer && bonus.pos.z < 0.2) hideBonus();

  const scroll = state.started && !state.over && !state.won ? state.speed : 4.5;
  state.dist += scroll * dt;
  canyon.position.z += scroll * dt;
  if (canyon.position.z > -10) canyon.position.z = -26;
  dashes.forEach((d) => { d.position.z += scroll * dt; if (d.position.z > 6) d.position.z -= 80; });
  arches.forEach((a) => { a.position.z += scroll * dt; if (a.position.z > 7) a.position.z -= 72; });
  prisms.forEach((p) => {
    p.cool = Math.max(0, p.cool - dt);
    p.mesh.rotation.y += dt * 1.5;
    p.mesh.position.z += scroll * dt;
    if (p.mesh.position.z > 8) p.mesh.position.z -= 48;
    const s = (p.cool > 0 ? 0.75 : 1) + Math.sin(performance.now() * 0.006) * 0.08;
    p.mesh.scale.setScalar(s);
  });

  if (state.started && !state.over && !state.won) {
    const TRACK_LIMIT = 5.2;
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
    state.speed = 11 + state.act * 2.2 + state.surge * 5.8;
    state.spawnT -= dt;
    if (state.spawnT <= 0) {
      state.spawnT = Math.max(0.7, 1.25 - state.act * 0.16);
      spawnWave();
    }
    if (!primary.live) {
      state.serveT -= dt;
      if (state.serveT <= 0) serve(primary);
    }
  }

  const evade = state.act >= 1 ? Math.sin(state.dist * 0.08) * (1.2 + state.act * 0.45) : 0;
  state.rivalX += (evade - state.rivalX) * Math.min(1, dt * 1.6);
  rival.position.set(state.rivalX, 0.9, -13.5);
  const nShield = shieldCount();
  shields.forEach((sh, i) => {
    sh.mesh.visible = sh.alive && i < nShield && rival.visible;
    const a = state.shieldSpin + i * (Math.PI * 2 / Math.max(1, nShield));
    sh.mesh.position.set(Math.cos(a) * 1.02, Math.sin(a * 0.6) * 0.14, 0.85);
    sh.mesh.rotation.y = a;
  });
  core.rotation.y += dt * 0.8;
  halo.rotation.z += dt * 1.1;

  state.x = THREE.MathUtils.clamp(state.x, -5.2, 5.2);
  craft.position.set(state.x, 0.5, 0.15);
  craft.rotation.z = state.roll;
  craft.rotation.y = state.roll * 0.35;
  bodyMat.emissiveIntensity = state.iframe > 0 ? 0.55 + Math.sin(performance.now() * 0.03) * 0.28 : 0.5;
  ribbons.forEach((r) => { r.scale.z = 1 + state.surge * 1.4; });
  strikeRing.position.set(state.x, 0.06, 0.9);
  strikeRing.material.opacity = 0.4 + Math.sin(performance.now() * 0.007) * 0.3;
  const sweetOrb = [primary, bonus].find((o) => inSweet(o));
  state.sweet = sweetOrb ? 1 : 0;
  sweetRing.position.set(state.x, 0.07, 0.72);
  sweetRing.material.opacity = state.sweet ? 0.42 + Math.sin(performance.now() * 0.02) * 0.28 : 0.12;
  sweetRing.scale.setScalar(state.sweet ? 1 + Math.sin(performance.now() * 0.02) * 0.1 : 1);

  if (state.shockT > 0) {
    state.shockT -= dt;
    const u = 1 - state.shockT / 0.55;
    shock.scale.setScalar(0.4 + u * 8);
    shock.material.opacity = 0.7 * (1 - u);
    shock.material.color.set(u < 0.5 ? 0xf0c27a : 0x7fe0d4);
  } else shock.material.opacity = 0;

  if (state.started && !state.over && !state.won) {
    if (input.swipe) strike(input.swipe, false);
    for (const orb of [primary, bonus]) {
      if (orb.live && orb.towardPlayer && orb.pos.z > 1.32 && orb.pos.z < 1.85 && Math.abs(orb.pos.x - state.x) < 1.55) {
        strike(null, true);
      }
    }
    stepOrb(primary, dt);
    stepOrb(bonus, dt);
  } else {
    primary.mesh.position.copy(primary.pos);
  }

  const move = scroll * dt;
  for (const s of spheres) {
    if (!s.live) continue;
    if (s.hit) {
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.z += s.vz * dt;
    } else s.mesh.position.z += move;
    if (Math.abs(s.mesh.position.x) > RAIL - 0.2) {
      s.mesh.position.x = THREE.MathUtils.clamp(s.mesh.position.x, -(RAIL - 0.2), RAIL - 0.2);
      s.vx *= -1;
    }
    if (!s.hit && Math.abs(s.mesh.position.z - craft.position.z) < 0.9 && Math.abs(s.mesh.position.x - state.x) < 0.95) {
      s.hit = true;
      s.vx = (s.mesh.position.x - state.x) * 6.5 + state.vx * 0.14;
      s.vz = -15 - state.surge * 3;
      state.score += 18;
      tone(250, 0.06, 0.03, 'triangle');
    }
    if (s.hit && s.mesh.position.z < rival.position.z + 1.2 && Math.abs(s.mesh.position.x - state.rivalX) < 1.35) {
      s.live = false;
      s.mesh.visible = false;
      burst(s.mesh.position, 0xd7b06a, 8);
      damageRival(1, primary.live ? primary : { pos: s.mesh.position, over: false, primary: false });
    }
    if (s.mesh.position.z > 5 || s.mesh.position.z < -40) s.live = false;
  }
  for (const t of targets) {
    if (!t.live) continue;
    t.mesh.position.z += move;
    t.mesh.rotation.y += dt * 1.7;
    t.mesh.scale.setScalar(1 + Math.sin(performance.now() * 0.007) * 0.1);
    for (const s of spheres) {
      if (!s.live || !s.hit) continue;
      if (s.mesh.position.distanceTo(t.mesh.position) < 0.82) {
        t.live = false;
        t.mesh.visible = false;
        state.score += 70;
        state.surge = Math.min(1.5, state.surge + 0.4);
        burst(t.mesh.position, 0x7fe0d4);
        tone(380, 0.08, 0.03, 'triangle');
      }
    }
    if (t.mesh.position.z > 5) t.live = false;
  }
  for (const h of hazards) {
    if (!h.live) continue;
    h.mesh.position.z += move;
    if (state.started && Math.abs(h.mesh.position.z) < 0.7 && Math.abs(h.mesh.position.x - state.x) < 0.62) {
      h.live = false;
      h.mesh.visible = false;
      hurt();
    }
    for (const s of spheres) {
      if (s.live && s.hit && s.mesh.position.distanceTo(h.mesh.position) < 0.7) {
        h.live = false;
        h.mesh.visible = false;
        burst(h.mesh.position, 0xc45a4a);
        state.score += 25;
      }
    }
    if (h.mesh.position.z > 5) h.live = false;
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
  const lead = [primary, bonus].find((o) => o.live && o.towardPlayer) || primary;
  const ball = spheres.find((s) => s.live && !s.hit && s.mesh.position.z < 2);
  const threat = hazards.find((h) => h.live && h.mesh.position.z < 3 && h.mesh.position.z > -7);
  const prism = prisms.find((p) => p.mesh.position.z < 2 && p.mesh.position.z > -10);
  Object.assign(play, {
    ready: true, started: state.started, acted: state.acted, hp: state.hp,
    over: state.over, won: state.won, score: Math.round(state.score), act: state.act,
    rivalHp: state.rivalHp, orbZ: lead.pos.z, orbX: lead.pos.x, towardPlayer: lead.towardPlayer,
    live: lead.live, px: state.x, targetX: state.targetX, hintX: ball ? ball.mesh.position.x : lead.pos.x,
    dangerX: threat ? threat.mesh.position.x : null, dangerZ: threat ? threat.mesh.position.z : null,
    hazards: hazards.filter((h) => h.live && h.mesh.position.z > -12 && h.mesh.position.z < 2).map((h) => ({ x: h.mesh.position.x, z: h.mesh.position.z })),
    prismX: prism ? prism.mesh.position.x : null, prismZ: prism ? prism.mesh.position.z : null,
    sweet: state.sweet, overcharge: state.overcharge, frenzy: state.frenzy > 0, bonus: bonus.live,
    shock: state.prism, banked: state.banked, bank: lead.bank, mode: state.mode,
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
  craft.position.x = 0;
  camera.position.x = 0;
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
  document.getElementById('badge').textContent = glide ? 'RV3 · M2' : 'RV3 · M1';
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
    camera.fov = 60 + state.surge * 12 + state.fovKick * 8;
    camera.updateProjectionMatrix();
    const camX = THREE.MathUtils.clamp(state.x, -5.2, 5.2);
    camera.position.set(camX * 0.42 + shakeX, 2.35 + state.fovKick * 0.18, 6.05);
    camera.rotation.z = state.roll * 0.72;
    camera.lookAt(camX * 0.55, 0.85, -10);
    renderer.render(scene, camera);
    play.ready = true;
  } catch (err) {
    play.err = String(err && err.stack || err);
    play.ready = true;
    if (!play._log) { console.error(play.err); play._log = true; }
  }
  requestAnimationFrame(frame);
}
window.__RV3 = { setMode: applyMode };
reset();
applyMode(1);
requestAnimationFrame(frame);
