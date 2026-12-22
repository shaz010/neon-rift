import * as THREE from 'three';

const canvas = document.getElementById('c');
const play = (window.__PLAY = { ready: false, err: '', three: '' });

const TABLE_W = 5.05;
const TABLE_L = 10.10;
const R = 0.152;
const HALF_W = TABLE_W / 2;
const HALF_L = TABLE_L / 2;
const BAULK_Z = HALF_L - TABLE_L / 5;
const D_R = TABLE_W * (292 / 1778);
const RAIL_INSET = 0.055;
const COLOR_ORDER = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'];

const CAM = { x: 0.3, y: 23.15, z: 3.2, lx: 0.3, ly: 0, lz: -0.4, fov: 32 };

let AC = null;
let lastClack = 0;
let lastRail = 0;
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
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function noise(freq, dur, gain) {
  if (!AC) return;
  const n = Math.max(1, Math.floor(AC.sampleRate * dur));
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
function clack(strength) {
  if (!AC) return;
  const now = AC.currentTime;
  if (now - lastClack < 0.03) return;
  lastClack = now;
  const s = Math.min(1.25, strength || 1);
  noise(3400, 0.018, 0.04 * s);
  tone(1860, 0.014, 0.016 * s, 'triangle');
  tone(940, 0.026, 0.01 * s, 'sine');
}
function railThump(strength) {
  if (!AC) return;
  const now = AC.currentTime;
  if (now - lastRail < 0.05) return;
  lastRail = now;
  const s = Math.min(1.3, strength || 1);
  const t = now;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(62, t);
  o.frequency.exponentialRampToValueAtTime(28, t + 0.22);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.11 * s, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.28);
  noise(96, 0.07, 0.028 * s);
}
function pocketThud() {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(108, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.14, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.24);
  noise(150, 0.09, 0.045);
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setClearColor(0x1a0c09, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = false;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a0c09);
scene.fog = new THREE.Fog(0x1a0c09, 18, 36);
const camera = new THREE.PerspectiveCamera(CAM.fov, 1, 0.1, 80);

scene.add(new THREE.HemisphereLight(0xf3e2c8, 0x2a1410, 0.92));
const spot = new THREE.SpotLight(0xffe6c2, 16, 42, 0.9, 0.62, 1.15);
spot.position.set(0.2, 12.5, 1.4);
spot.target.position.set(0, 0, -0.4);
scene.add(spot);
scene.add(spot.target);
const rim = new THREE.DirectionalLight(0xe7c48a, 0.42);
rim.position.set(-4.5, 6, 5);
scene.add(rim);
const fill = new THREE.DirectionalLight(0x6e9a84, 0.22);
fill.position.set(4, 4, -5);
scene.add(fill);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(16, 40),
  new THREE.MeshStandardMaterial({ color: 0x140a08, roughness: 0.92, metalness: 0.04 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.62;
scene.add(floor);

function clothTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#0c5c45';
  g.fillRect(0, 0, 512, 1024);
  const nap = g.createLinearGradient(0, 0, 80, 1024);
  nap.addColorStop(0, 'rgba(186, 214, 170, 0.16)');
  nap.addColorStop(0.45, 'rgba(8, 50, 38, 0.04)');
  nap.addColorStop(1, 'rgba(2, 24, 16, 0.22)');
  g.fillStyle = nap;
  g.fillRect(0, 0, 512, 1024);
  g.strokeStyle = 'rgba(210, 236, 200, 0.045)';
  g.lineWidth = 1;
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 1024;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 1.6, y + 10 + Math.random() * 22);
    g.stroke();
  }
  for (let i = 0; i < 6000; i++) {
    const v = 16 + Math.random() * 50;
    g.fillStyle = `rgba(${v},${70 + Math.random() * 40},${40 + Math.random() * 20},${0.05 + Math.random() * 0.09})`;
    g.fillRect(Math.random() * 512, Math.random() * 1024, 1.2, 1.2);
  }
  const sheen = g.createRadialGradient(250, 430, 30, 256, 520, 520);
  sheen.addColorStop(0, 'rgba(255, 228, 180, 0.14)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = sheen;
  g.fillRect(0, 0, 512, 1024);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}
function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3a2218';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const wobble = Math.sin(y * 0.18) * 8 + Math.sin(y * 0.05) * 14;
    g.strokeStyle = `rgba(${70 + (y % 17)}, ${32 + (y % 9)}, 18, 0.28)`;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y + wobble * 0.05);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.2, 2.4);
  return tex;
}

const woodMap = woodTexture();
const wood = new THREE.MeshStandardMaterial({ map: woodMap, color: 0x8a6248, roughness: 0.62, metalness: 0.08 });
const woodDark = new THREE.MeshStandardMaterial({ color: 0x2a1610, roughness: 0.7, metalness: 0.06 });
const brassMat = new THREE.MeshStandardMaterial({
  color: 0xd4b072, metalness: 0.86, roughness: 0.34, emissive: 0x6a4a1e, emissiveIntensity: 0.22,
});
const brassLitMat = new THREE.MeshStandardMaterial({
  color: 0xffe2a8, metalness: 0.72, roughness: 0.28, emissive: 0xffc56a, emissiveIntensity: 0.9,
});
const cream = new THREE.MeshBasicMaterial({ color: 0xead9b4 });

const apron = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W + 1.05, 0.46, TABLE_L + 1.05), wood);
apron.position.y = -0.3;
scene.add(apron);
const slate = new THREE.Mesh(
  new THREE.BoxGeometry(TABLE_W + 0.08, 0.12, TABLE_L + 0.08),
  new THREE.MeshStandardMaterial({ color: 0x241610, roughness: 0.8, metalness: 0.05 })
);
slate.position.y = -0.06;
scene.add(slate);
const cloth = new THREE.Mesh(
  new THREE.PlaneGeometry(TABLE_W, TABLE_L),
  new THREE.MeshStandardMaterial({ map: clothTexture(), color: 0xffffff, roughness: 0.88, metalness: 0.02 })
);
cloth.rotation.x = -Math.PI / 2;
cloth.position.y = 0.004;
scene.add(cloth);

function addRail(x, z, sx, sz) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.26, sz), woodDark);
  rail.position.set(x, 0.16, z);
  scene.add(rail);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.96, 0.035, sz * 0.96), brassMat);
  cap.position.set(x, 0.3, z);
  scene.add(cap);
  return rail;
}
addRail(0, -HALF_L - 0.2, TABLE_W + 0.86, 0.34);
addRail(0, HALF_L + 0.2, TABLE_W + 0.86, 0.34);
addRail(-HALF_W - 0.2, 0, 0.34, TABLE_L + 0.28);
addRail(HALF_W + 0.2, 0, 0.34, TABLE_L + 0.28);

const baulk = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W - 0.12, 0.004, 0.018), cream);
baulk.position.set(0, 0.012, BAULK_Z);
scene.add(baulk);
const dMark = new THREE.Mesh(new THREE.TorusGeometry(D_R, 0.01, 6, 48, Math.PI), cream);
dMark.rotation.x = Math.PI / 2;
dMark.position.set(0, 0.012, BAULK_Z);
scene.add(dMark);

const pockets = [
  { x: -(HALF_W - 0.06), z: -(HALF_L - 0.06), jaw: 0.34, drop: 0.18, corner: true },
  { x: (HALF_W - 0.06), z: -(HALF_L - 0.06), jaw: 0.34, drop: 0.18, corner: true },
  { x: -(HALF_W - 0.06), z: (HALF_L - 0.06), jaw: 0.34, drop: 0.18, corner: true },
  { x: (HALF_W - 0.06), z: (HALF_L - 0.06), jaw: 0.34, drop: 0.18, corner: true },
  { x: -(HALF_W - 0.04), z: 0, jaw: 0.25, drop: 0.15, corner: false },
  { x: (HALF_W - 0.04), z: 0, jaw: 0.25, drop: 0.15, corner: false },
];
pockets.forEach((p) => {
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(p.corner ? 0.2 : 0.16, p.corner ? 0.2 : 0.16, 0.02, 20), brassMat);
  plate.position.set(p.x, 0.02, p.z);
  scene.add(plate);
  const hole = new THREE.Mesh(
    new THREE.CylinderGeometry(p.corner ? 0.12 : 0.095, p.corner ? 0.1 : 0.08, 0.08, 18),
    new THREE.MeshStandardMaterial({ color: 0x120c0a, roughness: 0.72, metalness: 0.16 })
  );
  hole.position.set(p.x, 0.012, p.z);
  scene.add(hole);
  const knuckle = new THREE.MeshStandardMaterial({ color: 0x4a3024, roughness: 0.48, metalness: 0.2 });
  const offsets = p.corner
    ? [[0.16, 0.02], [0.02, 0.16]]
    : [[0, 0.16], [0, -0.16]];
  const side = p.x < 0 ? 1 : -1;
  offsets.forEach(([ox, oz]) => {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), knuckle);
    k.position.set(p.x + ox * side, 0.08, p.z + oz * (p.z < 0 ? 1 : p.corner ? -1 : 1));
    scene.add(k);
  });
});

const bankZones = [];
[
  { x: -HALF_W + 0.02, z: -HALF_L * 0.42, sx: 0.08, sz: HALF_L * 0.55 },
  { x: -HALF_W + 0.02, z: HALF_L * 0.42, sx: 0.08, sz: HALF_L * 0.55 },
  { x: HALF_W - 0.02, z: -HALF_L * 0.42, sx: 0.08, sz: HALF_L * 0.55 },
  { x: HALF_W - 0.02, z: HALF_L * 0.42, sx: 0.08, sz: HALF_L * 0.55 },
  { x: 0, z: -HALF_L + 0.02, sx: TABLE_W * 0.62, sz: 0.08 },
  { x: 0, z: HALF_L - 0.02, sx: TABLE_W * 0.46, sz: 0.08 },
].forEach((spec) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(spec.sx, 0.028, spec.sz), brassLitMat);
  mesh.position.set(spec.x, 0.04, spec.z);
  mesh.visible = false;
  scene.add(mesh);
  bankZones.push(mesh);
});

const lanes = [-1.02, 1.02].map((x) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, TABLE_L - 2.4),
    new THREE.MeshBasicMaterial({ color: 0xd7b56a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.009, -0.15);
  scene.add(mesh);
  const edge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, TABLE_L - 2.4),
    new THREE.MeshBasicMaterial({ color: 0x147454, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  edge.rotation.x = -Math.PI / 2;
  edge.position.set(x, 0.008, -0.15);
  scene.add(edge);
  return { mesh, edge, x };
});

function makeRibbon(color, width) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.006, 1),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false })
  );
  mesh.visible = false;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
const aimRibbon = makeRibbon(0xc9962e, 0.09);
const previewRibbon = makeRibbon(0xf6e2b4, 0.036);
const previewBank = makeRibbon(0xe7c27a, 0.03);
const ghost = new THREE.Mesh(
  new THREE.SphereGeometry(R, 18, 14),
  new THREE.MeshBasicMaterial({ color: 0xf6e7c4, transparent: true, opacity: 0, depthWrite: false })
);
ghost.visible = false;
scene.add(ghost);
const rivalRibbon = makeRibbon(0xd98978, 0.03);

const geoBall = new THREE.SphereGeometry(R, 28, 20);
const geoShadow = new THREE.CircleGeometry(R * 1.12, 18);
const geoHalo = new THREE.RingGeometry(R * 1.2, R * 1.85, 28);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x04110c, transparent: true, opacity: 0.4, depthWrite: false });
const haloMat = new THREE.MeshBasicMaterial({ color: 0xe8c27a, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
const ballMats = new Map();
function ballMaterial(color, emissive) {
  const key = color + ':' + emissive;
  if (!ballMats.has(key)) {
    ballMats.set(key, new THREE.MeshPhysicalMaterial({
      color, emissive, emissiveIntensity: 0.12, metalness: 0.28, roughness: 0.22,
      clearcoat: 0.62, clearcoatRoughness: 0.22,
    }));
  }
  return ballMats.get(key);
}

const balls = [];
const state = {
  mode: 'A',
  started: false,
  score: 0,
  breakScore: 0,
  rivalScore: 0,
  mult: 1,
  rack: 1,
  momentum: 0.4,
  on: 'RED',
  spin: 'STUN',
  aim: 0,
  power: 0,
  charging: false,
  actor: 'player',
  shotLive: false,
  shotLegal: false,
  shotFoul: false,
  bankHits: 0,
  rivalT: 0,
  spinVz: null,
  message: '',
  modesOpen: false,
};

function modeFlags() {
  return {
    bank: state.mode === 'A' || state.mode === 'D',
    flow: state.mode === 'B' || state.mode === 'D',
    duel: state.mode === 'C' || state.mode === 'D',
  };
}
function limX() { return HALF_W - R - RAIL_INSET; }
function limZ() { return HALF_L - R - RAIL_INSET; }
function redsLeft() { return balls.some((b) => b.live && b.kind === 'red'); }
function nextColor() {
  for (const id of COLOR_ORDER) {
    const b = balls.find((x) => x.id === id && x.live);
    if (b) return b;
  }
  return null;
}
function isLegal(b) {
  if (!b || b.cue || b.rival) return false;
  if (b.kind === 'red') return state.on === 'RED' && redsLeft();
  if (b.kind !== 'color' || state.on !== 'COLOR') return false;
  if (redsLeft()) return true;
  const n = nextColor();
  return !!(n && n.id === b.id);
}
function occupied(x, z, ignore) {
  return balls.some((b) => b !== ignore && b.live && Math.hypot(b.x - x, b.z - z) < R * 2.05);
}
function hideBall(b) {
  b.live = false;
  b.vx = 0;
  b.vz = 0;
  b.mesh.visible = false;
  b.shadow.visible = false;
  if (b.halo) b.halo.visible = false;
}
function showBall(b) {
  b.live = true;
  b.mesh.visible = true;
  b.shadow.visible = true;
}

function clearBalls() {
  for (const b of balls) {
    scene.remove(b.mesh);
    scene.remove(b.shadow);
    if (b.halo) scene.remove(b.halo);
  }
  balls.length = 0;
}
function placeBall(id, x, z, color, emissive, extra) {
  const mesh = new THREE.Mesh(geoBall, ballMaterial(color, emissive));
  scene.add(mesh);
  const shadow = new THREE.Mesh(geoShadow, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  let halo = null;
  if (!extra.cue && !extra.rival) {
    halo = new THREE.Mesh(geoHalo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.visible = false;
    scene.add(halo);
  }
  const b = {
    id, mesh, shadow, halo, x, z, vx: 0, vz: 0, live: true,
    cue: false, rival: false, kind: 'color', value: 1,
    homeX: x, homeZ: z, banked: false, immune: 0, pending: false, token: 0,
  };
  Object.assign(b, extra || {});
  b.homeX = x;
  b.homeZ = z;
  balls.push(b);
  return b;
}

function rackBalls() {
  clearBalls();
  const cueZ = BAULK_Z + D_R * 0.64;
  placeBall('cue', 0, cueZ, 0xf4efe6, 0x4a4034, { cue: true, kind: 'cue', value: 0 });
  placeBall('yellow', D_R, BAULK_Z, 0xe6c84a, 0x6a5010, { kind: 'color', value: 2 });
  placeBall('green', -D_R, BAULK_Z, 0x1f7a45, 0x0c3a22, { kind: 'color', value: 3 });
  placeBall('brown', 0, BAULK_Z, 0x6b3e24, 0x2a160c, { kind: 'color', value: 4 });
  placeBall('blue', 0, 0, 0x1d4e89, 0x0c2038, { kind: 'color', value: 5 });
  const pinkZ = -HALF_L / 2;
  placeBall('pink', 0, pinkZ, 0xe59ab0, 0x6a3040, { kind: 'color', value: 6 });
  const blackZ = -HALF_L + TABLE_L * (324 / 3569);
  placeBall('black', 0, blackZ, 0x161616, 0x2a2a2a, { kind: 'color', value: 7 });
  const apexZ = pinkZ - R * 3.15;
  const gap = R * 2.05;
  let n = 0;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i <= row; i++) {
      const x = (i - row / 2) * gap;
      const z = apexZ - row * (gap * 0.88);
      placeBall('red-' + n, x, z, 0xc23b3b, 0x4a1010, { kind: 'red', value: 1 });
      n++;
    }
  }
  if (modeFlags().duel) {
    placeBall('rival', 1.48, -3.62, 0xe0a45a, 0x7a4018, { rival: true, kind: 'rival', value: 0 });
  }
  state.on = 'RED';
  state.bankHits = 0;
  state.shotLive = false;
  state.shotLegal = false;
  state.shotFoul = false;
  state.actor = 'player';
  state.rivalT = modeFlags().duel ? 1.7 : 0;
  state.spinVz = null;
}

function setBanner(text) {
  const el = document.getElementById('banner');
  el.textContent = text || '';
  el.classList.toggle('show', !!text);
  state.message = text || '';
}
function layoutButt() {
  const track = document.getElementById('cuetrack');
  const butt = document.getElementById('cuebutt');
  const travel = Math.max(1, track.clientHeight - butt.offsetHeight - 6);
  butt.style.transform = 'translateY(' + (state.power * travel) + 'px)';
  document.getElementById('cuepct').textContent = String(Math.round(state.power * 100));
}
function hud() {
  document.getElementById('badge').textContent = 'VB4 · ' + state.mode;
  document.getElementById('score').textContent = String(Math.round(state.score));
  document.getElementById('breakscore').textContent = String(Math.round(state.breakScore));
  const rival = document.getElementById('rivalscore');
  rival.style.display = modeFlags().duel && document.body.classList.contains('playing') ? 'block' : 'none';
  rival.textContent = 'RIVAL ' + state.rivalScore;
  document.getElementById('ontarget').textContent = state.on === 'COLOR' ? 'ON: COLOR' : 'ON: RED';
  const mom = document.getElementById('momentum');
  mom.style.display = modeFlags().flow && state.started ? 'block' : 'none';
  document.getElementById('momfill').style.width = Math.round(state.momentum * 100) + '%';
  document.getElementById('rack').textContent = modeFlags().flow && state.started ? 'RACK ' + state.rack : '';
  layoutButt();
}
function syncSpinButtons() {
  document.querySelectorAll('[data-spin]').forEach((b) => b.classList.toggle('on', b.dataset.spin === state.spin));
}

function living() { return balls.filter((b) => b.live); }
function moving() { return living().some((b) => Math.hypot(b.vx, b.vz) > 0.08); }
function cueBall() { return balls.find((b) => b.cue && b.live); }
function ballById(id) { return balls.find((b) => b.id === id); }

function applyModeLook() {
  const f = modeFlags();
  bankZones.forEach((z) => { z.visible = f.bank; });
  lanes.forEach((l) => {
    l.mesh.material.opacity = f.flow ? 0.22 : 0;
    l.edge.material.opacity = f.flow ? 0.16 : 0;
  });
}

function resetMode(mode, startPlay) {
  state.mode = mode;
  state.score = 0;
  state.breakScore = 0;
  state.rivalScore = 0;
  state.mult = 1;
  state.rack = 1;
  state.momentum = 0.4;
  state.aim = 0;
  state.power = 0;
  state.charging = false;
  applyModeLook();
  rackBalls();
  if (startPlay) {
    state.started = true;
    document.body.classList.add('playing');
  }
  setBanner('');
  hud();
  sync();
}

function begin() {
  if (state.started) return;
  state.started = true;
  document.body.classList.add('playing');
  const names = { A: 'BANK THE BRASS', B: 'FLOW THE RACK', C: 'BEAT THE RIVAL', D: 'CROWN MIX' };
  setBanner(names[state.mode] || '');
  setTimeout(() => setBanner(''), 1200);
}

function shoot(angle, power) {
  const cue = cueBall();
  if (!cue || moving()) return false;
  if (!state.started) begin();
  const spd = 6.2 + THREE.MathUtils.clamp(power, 0.08, 1) * 11.8;
  cue.vx = Math.sin(angle) * spd;
  cue.vz = -Math.cos(angle) * spd;
  cue.banked = false;
  state.power = 0;
  state.charging = false;
  state.actor = 'player';
  state.shotLive = true;
  state.shotLegal = false;
  state.shotFoul = false;
  state.bankHits = 0;
  state.spinVz = null;
  for (const b of balls) b.banked = false;
  railThump(0.35);
  sync();
  return true;
}

function respotCue(b) {
  const spots = [
    [0, BAULK_Z + D_R * 0.56],
    [-D_R * 0.42, BAULK_Z + D_R * 0.3],
    [D_R * 0.42, BAULK_Z + D_R * 0.3],
    [0, BAULK_Z + D_R * 0.22],
    [-D_R * 0.2, BAULK_Z + D_R * 0.62],
  ];
  for (const [x, z] of spots) {
    if (!occupied(x, z, b)) { b.x = x; b.z = z; return; }
  }
  b.x = spots[0][0];
  b.z = spots[0][1];
}
function respotHome(b) {
  const tries = [[b.homeX, b.homeZ], [b.homeX + R * 2.3, b.homeZ], [b.homeX - R * 2.3, b.homeZ], [b.homeX, b.homeZ + R * 2.3]];
  for (const [x, z] of tries) {
    if (!occupied(x, z, b)) { b.x = x; b.z = z; return; }
  }
  b.x = b.homeX;
  b.z = b.homeZ;
}
function revive(b, place) {
  if (!balls.includes(b)) return;
  showBall(b);
  b.vx = 0;
  b.vz = 0;
  b.immune = 0.4;
  place(b);
}
function afterRemoval() {
  if (!redsLeft() && state.on === 'RED') state.on = 'COLOR';
}
function bankMult() {
  if (!modeFlags().bank) return 1;
  if (state.bankHits >= 2) return 3;
  if (state.bankHits >= 1) return 2;
  return 1;
}

function pocketBall(b) {
  if (!b.live) return;
  hideBall(b);
  pocketThud();
  if (b.cue) {
    state.shotFoul = true;
    const token = ++b.token;
    setTimeout(() => { if (b.token === token) revive(b, respotCue); }, 360);
    return;
  }
  if (b.rival) {
    const token = ++b.token;
    setTimeout(() => { if (b.token === token) revive(b, respotHome); }, 360);
    return;
  }
  const byRival = state.actor === 'rival';
  if (byRival) {
    state.rivalScore += b.value;
    if (b.kind === 'red') {
      afterRemoval();
    } else if (redsLeft()) {
      b.pending = true;
      const token = ++b.token;
      setTimeout(() => {
        b.pending = false;
        if (b.token === token) revive(b, respotHome);
      }, 280);
    } else {
      afterRemoval();
    }
    return;
  }
  if (isLegal(b)) {
    const mult = bankMult();
    const pts = b.value * mult;
    state.score += pts;
    state.breakScore += pts;
    state.mult = mult;
    state.shotLegal = true;
    if (b.kind === 'red') state.on = 'COLOR';
    else if (redsLeft()) {
      state.on = 'RED';
      b.pending = true;
      const token = ++b.token;
      setTimeout(() => {
        b.pending = false;
        if (b.token === token) revive(b, respotHome);
      }, 280);
    } else state.on = 'COLOR';
    if (modeFlags().flow) state.momentum = Math.min(1, state.momentum + 0.2);
    if (mult > 1) {
      setBanner(mult + '× BANK');
      railThump(0.9);
      setTimeout(() => { if (state.message === mult + '× BANK') setBanner(''); }, 800);
    }
  } else {
    state.shotFoul = true;
    if (b.kind !== 'red') {
      b.pending = true;
      const token = ++b.token;
      setTimeout(() => {
        b.pending = false;
        if (b.token === token) revive(b, respotHome);
      }, 280);
    }
  }
  afterRemoval();
}

function applyCueSpin(cue, nx, nz, preVx, preVz, cueIsA) {
  const speed = Math.hypot(preVx, preVz);
  if (speed < 0.15) return;
  const dx = preVx / speed;
  const dz = preVz / speed;
  const cnx = cueIsA ? nx : -nx;
  const cnz = cueIsA ? nz : -nz;
  const square = cnx * dx + cnz * dz;
  if (state.spin === 'STUN') {
    if (square > 0.82) {
      cue.vx = 0;
      cue.vz = 0;
    } else {
      const vn = cue.vx * cnx + cue.vz * cnz;
      cue.vx -= vn * cnx * 0.94;
      cue.vz -= vn * cnz * 0.94;
    }
  } else if (state.spin === 'FOLLOW') {
    const keep = 0.36 + 0.28 * Math.max(0, square);
    cue.vx += dx * speed * keep;
    cue.vz += dz * speed * keep;
  } else if (state.spin === 'SCREW') {
    const draw = 0.32 + 0.34 * Math.max(0, square);
    cue.vx -= dx * speed * draw;
    cue.vz -= dz * speed * draw;
  }
}

function collideBalls(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz) || 0.0001;
  if (dist >= R * 2) return;
  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = R * 2 - dist;
  a.x -= nx * overlap * 0.5;
  a.z -= nz * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.z += nz * overlap * 0.5;
  const rvx = b.vx - a.vx;
  const rvz = b.vz - a.vz;
  const closing = rvx * nx + rvz * nz;
  if (closing > 0) return;
  const preAx = a.vx;
  const preAz = a.vz;
  const preBx = b.vx;
  const preBz = b.vz;
  const impulse = -closing * 0.985;
  a.vx -= impulse * nx;
  a.vz -= impulse * nz;
  b.vx += impulse * nx;
  b.vz += impulse * nz;
  if (modeFlags().bank && (a.banked || b.banked || state.bankHits > 0)) {
    a.banked = true;
    b.banked = true;
  }
  if ((a.cue || b.cue) && state.spinVz == null) {
    const cue = a.cue ? a : b;
    applyCueSpin(cue, nx, nz, a.cue ? preAx : preBx, a.cue ? preAz : preBz, !!a.cue);
    state.spinVz = cue.vz;
  }
  clack(Math.min(1.3, Math.abs(closing) * 0.1));
}

function hitRails(b) {
  const lx = limX();
  const lz = limZ();
  let hit = false;
  if (b.x > lx) { b.x = lx; b.vx = -Math.abs(b.vx) * 0.9; hit = true; }
  if (b.x < -lx) { b.x = -lx; b.vx = Math.abs(b.vx) * 0.9; hit = true; }
  if (b.z < -lz) { b.z = -lz; b.vz = Math.abs(b.vz) * 0.9; hit = true; }
  if (b.z > lz) { b.z = lz; b.vz = -Math.abs(b.vz) * 0.9; hit = true; }
  if (!hit) return;
  railThump(0.72);
  if (modeFlags().bank && state.actor === 'player' && state.shotLive) {
    b.banked = true;
    state.bankHits = Math.min(4, state.bankHits + 1);
  }
}

function influencePockets(b, h) {
  if (b.immune > 0) return false;
  for (const p of pockets) {
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const d = Math.hypot(dx, dz);
    const speed = Math.hypot(b.vx, b.vz);
    if (d < p.drop || (d < p.jaw * 0.8 && speed < 2.8)) {
      pocketBall(b);
      return true;
    }
    if (d < p.jaw && d > 0.0001) {
      const pull = 90 * (1 - d / p.jaw) * h;
      b.vx += (dx / d) * pull;
      b.vz += (dz / d) * pull;
      b.inJaw = true;
    }
  }
  return false;
}

function stepPhysics(dt) {
  const steps = 6;
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    for (const b of balls) {
      if (!b.live) continue;
      b.inJaw = false;
      b.x += b.vx * h;
      b.z += b.vz * h;
      const damp = Math.pow(0.2, h);
      b.vx *= damp;
      b.vz *= damp;
      if (Math.hypot(b.vx, b.vz) < 0.12) { b.vx = 0; b.vz = 0; }
      if (b.immune > 0) b.immune -= h;
      if (modeFlags().flow) {
        for (const lane of lanes) {
          if (Math.abs(b.x - lane.x) < 0.28 && Math.abs(b.z) < HALF_L - 1.1) {
            const sp = Math.hypot(b.vx, b.vz);
            if (sp > 3.2) {
              b.vx += (b.vx / sp) * 3.2 * h;
              b.vz += (b.vz / sp) * 3.2 * h;
            }
          }
        }
      }
      if (!influencePockets(b, h) && b.live && !b.inJaw) hitRails(b);
    }
    const live = living();
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) collideBalls(live[i], live[j]);
    }
  }
}

function resolveShot() {
  if (!state.shotLive || moving()) return;
  if (balls.some((b) => b.pending)) return;
  if (state.shotFoul || !state.shotLegal) {
    state.breakScore = 0;
    state.on = redsLeft() ? 'RED' : 'COLOR';
  }
  state.shotLive = false;
  state.bankHits = 0;
  for (const b of balls) b.banked = false;
}

function orientRibbon(mesh, x1, z1, x2, z2, y) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.04) { mesh.visible = false; return; }
  mesh.visible = true;
  mesh.scale.set(1, 1, len);
  mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  mesh.rotation.y = Math.atan2(dx, dz);
}
function hideAim() {
  aimRibbon.visible = false;
  previewRibbon.visible = false;
  previewBank.visible = false;
  ghost.visible = false;
  aimRibbon.material.opacity = 0;
  previewRibbon.material.opacity = 0;
  previewBank.material.opacity = 0;
  ghost.material.opacity = 0;
}
function railCast(x, z, dx, dz, maxDist) {
  const lx = limX();
  const lz = limZ();
  let best = maxDist;
  let side = '';
  if (dx > 0.001) { const t = (lx - x) / dx; if (t > 0 && t < best) { best = t; side = 'x'; } }
  if (dx < -0.001) { const t = (-lx - x) / dx; if (t > 0 && t < best) { best = t; side = 'x'; } }
  if (dz > 0.001) { const t = (lz - z) / dz; if (t > 0 && t < best) { best = t; side = 'z'; } }
  if (dz < -0.001) { const t = (-lz - z) / dz; if (t > 0 && t < best) { best = t; side = 'z'; } }
  return { t: best, side };
}

function predictAim() {
  const cue = cueBall();
  if (!cue || moving()) { hideAim(); return; }
  const dirx = Math.sin(state.aim);
  const dirz = -Math.cos(state.aim);
  let best = 12;
  let hitBall = null;
  const cast = railCast(cue.x, cue.z, dirx, dirz, best);
  best = cast.t;
  for (const b of balls) {
    if (!b.live || b.cue) continue;
    const ox = b.x - cue.x;
    const oz = b.z - cue.z;
    const proj = ox * dirx + oz * dirz;
    if (proj <= 0) continue;
    const closest = Math.hypot(ox - dirx * proj, oz - dirz * proj);
    if (closest < R * 2) {
      const back = Math.sqrt(Math.max(0, (R * 2) * (R * 2) - closest * closest));
      const t = proj - back;
      if (t > 0.04 && t < best) { best = t; hitBall = b; }
    }
  }
  const hx = cue.x + dirx * best;
  const hz = cue.z + dirz * best;
  const sx = cue.x + dirx * (R * 0.9);
  const sz = cue.z + dirz * (R * 0.9);
  orientRibbon(aimRibbon, sx, sz, hx, hz, 0.03);
  aimRibbon.material.opacity = 0.94;
  ghost.position.set(hx, R * 0.92, hz);
  ghost.visible = true;
  ghost.material.opacity = 0.55;
  if (hitBall) {
    const ox = hitBall.x - hx;
    const oz = hitBall.z - hz;
    const ol = Math.hypot(ox, oz) || 1;
    const pdx = ox / ol;
    const pdz = oz / ol;
    const travel = railCast(hitBall.x, hitBall.z, pdx, pdz, 2.8);
    const ex = hitBall.x + pdx * travel.t;
    const ez = hitBall.z + pdz * travel.t;
    orientRibbon(previewRibbon, hitBall.x, hitBall.z, ex, ez, 0.028);
    previewRibbon.material.opacity = 0.8;
    if (travel.side && travel.t < 2.75) {
      let rx = pdx;
      let rz = pdz;
      if (travel.side === 'x') rx *= -1;
      if (travel.side === 'z') rz *= -1;
      orientRibbon(previewBank, ex, ez, ex + rx * 1.5, ez + rz * 1.5, 0.028);
      previewBank.material.opacity = 0.7;
    } else previewBank.visible = false;
  } else {
    let rx = dirx;
    let rz = dirz;
    if (cast.side === 'x') rx *= -1;
    if (cast.side === 'z') rz *= -1;
    orientRibbon(previewRibbon, hx, hz, hx + rx * 2.15, hz + rz * 2.15, 0.028);
    previewRibbon.material.opacity = 0.78;
    previewBank.visible = false;
  }
}

function rivalThink(dt) {
  if (!modeFlags().duel || !state.started) {
    rivalRibbon.visible = false;
    return;
  }
  const rival = balls.find((b) => b.rival && b.live);
  if (!rival) { rivalRibbon.visible = false; return; }
  const targets = balls.filter((b) => b.live && !b.cue && !b.rival).sort((a, b) => b.value - a.value);
  const target = targets[0];
  if (!target) { rivalRibbon.visible = false; return; }
  const ang = Math.atan2(target.x - rival.x, -(target.z - rival.z));
  const tx = rival.x + Math.sin(ang) * 1.8;
  const tz = rival.z - Math.cos(ang) * 1.8;
  orientRibbon(rivalRibbon, rival.x, rival.z, tx, tz, 0.045);
  rivalRibbon.material.opacity = 0.72;
  if (moving()) return;
  state.rivalT -= dt;
  if (state.rivalT <= 0) {
    const spd = 7.1;
    rival.vx = Math.sin(ang) * spd;
    rival.vz = -Math.cos(ang) * spd;
    state.actor = 'rival';
    state.rivalT = 2.8;
    clack(0.55);
  }
}

function checkClearance() {
  if (!state.started || moving()) return;
  if (balls.some((b) => b.pending)) return;
  if (balls.some((b) => b.live && (b.kind === 'red' || b.kind === 'color'))) return;
  const carriedBreak = state.breakScore;
  const carriedScore = state.score;
  const carriedRival = state.rivalScore;
  const spin = state.spin;
  const aim = state.aim;
  state.rack += 1;
  if (modeFlags().flow) state.momentum = Math.min(1, state.momentum + 0.34);
  rackBalls();
  state.breakScore = carriedBreak;
  state.score = carriedScore;
  state.rivalScore = carriedRival;
  state.spin = spin;
  state.aim = aim;
  state.on = 'RED';
  setBanner('CLEARANCE');
  setTimeout(() => { if (state.message === 'CLEARANCE') setBanner(''); }, 900);
}

function syncMeshes() {
  for (const b of balls) {
    b.mesh.visible = b.live;
    b.shadow.visible = b.live;
    if (!b.live) {
      if (b.halo) b.halo.visible = false;
      continue;
    }
    b.mesh.position.set(b.x, R, b.z);
    b.shadow.position.set(b.x, 0.016, b.z);
    b.mesh.rotation.x += b.vz * 0.016;
    b.mesh.rotation.z -= b.vx * 0.016;
    if (b.halo) {
      const show = isLegal(b);
      b.halo.visible = show;
      b.halo.position.set(b.x, 0.018, b.z);
    }
  }
}

function sync() {
  const cue = cueBall();
  Object.assign(play, {
    ready: true,
    mode: state.mode,
    started: state.started,
    score: Math.round(state.score),
    break: Math.round(state.breakScore),
    onTarget: state.on,
    spin: state.spin,
    rivalScore: state.rivalScore,
    mult: state.mult,
    rack: state.rack,
    momentum: state.momentum,
    moving: moving(),
    aim: state.aim,
    power: state.power,
    balls: living().length,
    cueX: cue ? cue.x : 0,
    cueZ: cue ? cue.z : 0,
    cueVx: cue ? cue.vx : 0,
    cueVz: cue ? cue.vz : 0,
    spinVz: state.spinVz,
    bankHits: state.bankHits,
    modesOpen: state.modesOpen,
    aimOpacity: aimRibbon.material.opacity,
    ghostOpacity: ghost.material.opacity,
    previewOpacity: previewRibbon.visible ? previewRibbon.material.opacity : 0,
    camX: camera.position.x,
    camY: camera.position.y,
    camZ: camera.position.z,
    camFov: camera.fov,
    camRoll: camera.rotation.z,
    three: play.three || '',
    err: play.err || '',
  });
}

function lockCamera() {
  camera.up.set(0, 1, 0);
  camera.fov = CAM.fov;
  camera.position.set(CAM.x, CAM.y, CAM.z);
  camera.lookAt(CAM.lx, CAM.ly, CAM.lz);
  camera.rotation.z = 0;
  camera.updateProjectionMatrix();
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  lockCamera();
}
resize();
window.addEventListener('resize', resize);

function aimFromDrag(dx, dt) {
  const speed = Math.abs(dx) / Math.max(dt, 0.008);
  const t = Math.min(1, speed / 780);
  const s = t * t * (3 - 2 * t);
  const gain = 0.00105 + s * 0.0058;
  return dx * gain;
}

const pointer = { down: false, x: 0, t: 0 };
function onAimDown(x) {
  audio();
  pointer.down = true;
  pointer.x = x;
  pointer.t = performance.now();
}
function onAimMove(x) {
  if (!pointer.down) return;
  const now = performance.now();
  const dt = Math.min(0.05, (now - pointer.t) / 1000);
  const dx = x - pointer.x;
  state.aim += aimFromDrag(dx, dt);
  pointer.x = x;
  pointer.t = now;
}
function onAimUp() {
  pointer.down = false;
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.target !== canvas) return;
  canvas.setPointerCapture(e.pointerId);
  onAimDown(e.clientX);
});
canvas.addEventListener('pointermove', (e) => onAimMove(e.clientX));
canvas.addEventListener('pointerup', onAimUp);
canvas.addEventListener('pointercancel', onAimUp);

const cueEl = document.getElementById('cue');
const trackEl = document.getElementById('cuetrack');
function powerFromY(clientY) {
  const rect = trackEl.getBoundingClientRect();
  const buttH = document.getElementById('cuebutt').offsetHeight || 64;
  const travel = Math.max(1, rect.height - buttH - 6);
  const y = clientY - rect.top - buttH * 0.35;
  return THREE.MathUtils.clamp(y / travel, 0, 1);
}
let cueDown = false;
cueEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  cueDown = true;
  cueEl.setPointerCapture(e.pointerId);
  state.charging = true;
  state.power = powerFromY(e.clientY);
  hud();
});
cueEl.addEventListener('pointermove', (e) => {
  if (!cueDown) return;
  e.preventDefault();
  state.power = powerFromY(e.clientY);
  hud();
});
function cueRelease() {
  if (!cueDown) return;
  cueDown = false;
  const fired = state.power >= 0.08 && !moving();
  if (fired) shoot(state.aim, state.power);
  state.charging = false;
  state.power = 0;
  hud();
}
cueEl.addEventListener('pointerup', (e) => { e.stopPropagation(); cueRelease(); });
cueEl.addEventListener('pointercancel', cueRelease);

document.querySelectorAll('[data-spin]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio();
    state.spin = btn.dataset.spin;
    syncSpinButtons();
    sync();
  });
});

document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio();
    resetMode(btn.dataset.mode, false);
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b === btn));
  });
});
document.getElementById('playbtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  begin();
});

const modepop = document.getElementById('modepop');
const modecard = document.getElementById('modecard');
function setModesOpen(open) {
  state.modesOpen = open;
  modepop.classList.toggle('show', open);
  if (open) {
    modecard.querySelectorAll('[data-jump]').forEach((b) => b.classList.toggle('on', b.dataset.jump === state.mode));
  }
  sync();
}
document.getElementById('modes').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  setModesOpen(!state.modesOpen);
});
modepop.addEventListener('pointerdown', (e) => {
  if (e.target === modepop) {
    e.preventDefault();
    setModesOpen(false);
  }
});
modecard.querySelectorAll('[data-jump]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio();
    const mode = btn.dataset.jump;
    resetMode(mode, true);
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    setModesOpen(false);
    setBanner('VB4 · ' + mode);
    setTimeout(() => { if (state.message === 'VB4 · ' + mode) setBanner(''); }, 700);
  });
});

function placeNamed(id, x, z) {
  const b = ballById(id);
  if (!b) return null;
  showBall(b);
  b.x = x;
  b.z = z;
  b.vx = 0;
  b.vz = 0;
  b.pending = false;
  b.immune = 0;
  return b;
}
function parkExcept(keepIds) {
  const keep = new Set(keepIds);
  let i = 0;
  for (const b of balls) {
    if (keep.has(b.id)) continue;
    showBall(b);
    b.vx = 0;
    b.vz = 0;
    b.pending = false;
    b.x = -1.55 + (i % 5) * 0.58;
    b.z = 3.25 + Math.floor(i / 5) * 0.58;
    i++;
  }
}

window.__VB4 = {
  setMode(mode) {
    setModesOpen(false);
    resetMode(mode, true);
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    return { ...play };
  },
  setSpin(spin) {
    state.spin = spin;
    syncSpinButtons();
    sync();
    return { ...play };
  },
  setAim(aim) {
    state.aim = aim;
    sync();
    return { ...play };
  },
  shoot(power) {
    const ok = shoot(state.aim, power == null ? 0.7 : power);
    sync();
    return ok;
  },
  place(id, x, z) { placeNamed(id, x, z); sync(); },
  lineUpRed() {
    const p = pockets[0];
    const inv = 0.70710678118;
    parkExcept(['cue', 'red-0']);
    placeNamed('red-0', p.x + inv * 0.58, p.z + inv * 0.58);
    placeNamed('cue', p.x + inv * 1.28, p.z + inv * 1.28);
    const cue = ballById('cue');
    state.aim = Math.atan2(p.x - cue.x, -(p.z - cue.z));
    state.on = 'RED';
    state.breakScore = 0;
    state.score = 0;
    state.shotLive = false;
    state.shotFoul = false;
    state.shotLegal = false;
    state.spin = 'STUN';
    syncSpinButtons();
    sync();
    return { ...play };
  },
  squareHit() {
    parkExcept(['cue', 'red-0']);
    placeNamed('cue', 0, 1.28);
    placeNamed('red-0', 0, 0.52);
    state.aim = 0;
    state.on = 'RED';
    state.breakScore = 0;
    state.shotLive = false;
    state.spinVz = null;
    sync();
    return { ...play };
  },
  getState() { sync(); return { ...play }; },
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  try {
    if (state.started) {
      stepPhysics(dt);
      resolveShot();
      rivalThink(dt);
      if (modeFlags().flow && !moving()) state.momentum = Math.max(0.08, state.momentum - dt * 0.03);
      checkClearance();
    }
    predictAim();
    syncMeshes();
    hud();
    lockCamera();
    renderer.render(scene, camera);
    play.ready = true;
    play.three = THREE.REVISION;
    sync();
  } catch (err) {
    play.err = String((err && err.stack) || err);
    play.ready = true;
    if (!play._log) { console.error(play.err); play._log = true; }
  }
  requestAnimationFrame(frame);
}
resetMode('A', false);
lockCamera();
requestAnimationFrame(frame);
