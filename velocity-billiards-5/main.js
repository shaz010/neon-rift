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
const RAIL_INSET = 0.048;
const COLOR_ORDER = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'];

const G = 9.81;
const MU_SLIDE = 0.20;
const MU_ROLL = 0.105;
const A_ROLL = MU_ROLL * G;
const SLIP_EPS = 0.035;
const STOP_SPEED = 0.025;
const E_BALL = 0.94;
const E_RAIL = 0.80;
const V_MIN = 0.8;
const V_MAX = 16.5;
const POWER_EXP = 1.45;
const STRIKE_MS = 90;

const CLOTHS = {
  emerald: { name: 'Emerald', cloth: '#0d6a4a', dark: '#084833', nap: '#9fd0b0', cushion: 0x0b5a40 },
  championship: { name: 'Championship', cloth: '#3a5f78', dark: '#243e52', nap: '#b7d0e0', cushion: 0x2f5168 },
  burgundy: { name: 'Burgundy', cloth: '#6a2438', dark: '#431624', nap: '#e0b0bc', cushion: 0x5a1e30 },
  obsidian: { name: 'Obsidian', cloth: '#2a3038', dark: '#161a20', nap: '#b8c0c8', cushion: 0x222830 },
};
const CUES = {
  ash: { butt: 0x1a120e, splice: 0xc4a46a, shaft: 0xe8d2a8, ferrule: 0xd4b072, tip: 0x3a78c4 },
  rosewood: { butt: 0x5a2418, splice: 0xd4b072, shaft: 0xc48a62, ferrule: 0xe0c080, tip: 0x3a78c4 },
  maple: { butt: 0xd8c49a, splice: 0xe8d090, shaft: 0xf0e2c4, ferrule: 0xf0d48a, tip: 0x3a78c4 },
  carbon: { butt: 0x121418, splice: 0x3a4048, shaft: 0x2a3038, ferrule: 0x8a9098, tip: 0x3a78c4 },
};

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
function bandNoise(freq, q, dur, gain) {
  if (!AC) return;
  const n = Math.max(1, Math.floor(AC.sampleRate * dur));
  const buf = AC.createBuffer(1, n, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.6);
  const src = AC.createBufferSource();
  src.buffer = buf;
  const f = AC.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = AC.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(AC.destination);
  src.start();
}
function clack(closing) {
  if (!AC) return;
  const now = AC.currentTime;
  if (now - lastClack < 0.028) return;
  lastClack = now;
  const s = Math.min(1.35, Math.max(0.12, Math.abs(closing) / 9));
  const bright = 0.55 + 0.45 * s;
  bandNoise(2800, 7.5, 0.016 + 0.01 * s, 0.055 * s * bright);
  bandNoise(5400, 9.0, 0.012 + 0.008 * s, 0.038 * s * bright);
  const o = AC.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(420 + 180 * s, now);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.018 * s, now + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
  o.connect(g).connect(AC.destination);
  o.start(now);
  o.stop(now + 0.05);
}
function cueThock(power) {
  if (!AC) return;
  const s = 0.35 + 0.65 * Math.min(1, power || 0.5);
  const t = AC.currentTime;
  bandNoise(680, 1.4, 0.05, 0.05 * s);
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(168, t);
  o.frequency.exponentialRampToValueAtTime(92, t + 0.07);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.09 * s, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.1);
}
function railThump(strength) {
  if (!AC) return;
  const now = AC.currentTime;
  if (now - lastRail < 0.045) return;
  lastRail = now;
  const s = Math.min(1.3, strength || 1);
  const t = now;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(110, t);
  o.frequency.exponentialRampToValueAtTime(62, t + 0.16);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.12 * s, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.22);
  bandNoise(140, 1.1, 0.08, 0.03 * s);
}
function pocketThud() {
  if (!AC) return;
  const t = AC.currentTime;
  const thud = (delay, gain) => {
    const o = AC.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(96, t + delay);
    o.frequency.exponentialRampToValueAtTime(38, t + delay + 0.14);
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t + delay);
    g.gain.exponentialRampToValueAtTime(gain, t + delay + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.16);
    o.connect(g).connect(AC.destination);
    o.start(t + delay);
    o.stop(t + delay + 0.18);
  };
  thud(0, 0.13);
  thud(0.055, 0.08);
  bandNoise(180, 0.9, 0.1, 0.04);
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x0c1420, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c1420);
scene.fog = new THREE.Fog(0x0c1420, 22, 42);
const camera = new THREE.PerspectiveCamera(42, 1, 0.08, 90);

function makeStudioEnv() {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x3a2a1c);
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(28, 16, 28),
    new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.92, metalness: 0.02, side: THREE.BackSide })
  );
  room.position.y = 6;
  env.add(room);
  const woodFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 28),
    new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.86, metalness: 0.04 })
  );
  woodFloor.rotation.x = -Math.PI / 2;
  env.add(woodFloor);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xfff4dc, emissive: 0xffe6b8, emissiveIntensity: 6.4, roughness: 0.35, metalness: 0,
  });
  const canopyA = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 1.5), canopyMat);
  canopyA.position.set(0, 7.4, -2.1);
  env.add(canopyA);
  const canopyB = canopyA.clone();
  canopyB.position.set(0, 7.4, 2.1);
  env.add(canopyB);
  const warm = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd8a0, emissive: 0xffc888, emissiveIntensity: 2.2 })
  );
  warm.position.set(-6, 4.2, 5);
  env.add(warm);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.04, 0.1, 40).texture;
  pmrem.dispose();
  return tex;
}
scene.environment = makeStudioEnv();

scene.add(new THREE.HemisphereLight(0xffe8c8, 0x1a1410, 0.38));
const key = new THREE.SpotLight(0xfff1d6, 28, 36, 0.72, 0.48, 1.05);
key.position.set(0.15, 9.4, 0.4);
key.target.position.set(0, 0, 0);
key.castShadow = true;
key.shadow.mapSize.set(512, 512);
key.shadow.camera.near = 2;
key.shadow.camera.far = 18;
key.shadow.bias = -0.00025;
scene.add(key);
scene.add(key.target);
const fill = new THREE.DirectionalLight(0xffe0b8, 0.28);
fill.position.set(-4.2, 5.5, 4.4);
scene.add(fill);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(18, 48),
  new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.9, metalness: 0.04 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.64;
floor.receiveShadow = true;
scene.add(floor);

const clothMaps = { color: null, bump: null, rough: null };
function paintCloth(styleId) {
  const pal = CLOTHS[styleId] || CLOTHS.emerald;
  const w = 1024;
  const h = 2048;
  const colorC = document.createElement('canvas');
  colorC.width = w; colorC.height = h;
  const g = colorC.getContext('2d');
  g.fillStyle = pal.cloth;
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    g.strokeStyle = y % 4 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y + 0.4);
    g.stroke();
  }
  for (let x = 0; x < w; x += 3) {
    g.strokeStyle = 'rgba(0,0,0,0.035)';
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 0.3, h);
    g.stroke();
  }
  for (let i = 0; i < 9000; i++) {
    const v = Math.random();
    g.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    g.fillRect(Math.random() * w, Math.random() * h, 1.4, 2.2);
  }
  const nap = g.createLinearGradient(0, 0, 0, h);
  nap.addColorStop(0, 'rgba(255,255,255,0.05)');
  nap.addColorStop(0.5, 'rgba(0,0,0,0)');
  nap.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = nap;
  g.fillRect(0, 0, w, h);

  const toXY = (x, z) => [((x + HALF_W) / TABLE_W) * w, ((z + HALF_L) / TABLE_L) * h];
  g.strokeStyle = 'rgba(236, 226, 196, 0.92)';
  g.lineWidth = 3;
  const [bx0, bz] = toXY(-HALF_W + 0.04, BAULK_Z);
  const [bx1] = toXY(HALF_W - 0.04, BAULK_Z);
  g.beginPath();
  g.moveTo(bx0, bz);
  g.lineTo(bx1, bz);
  g.stroke();
  const [dx, dz] = toXY(0, BAULK_Z);
  const dPx = (D_R / TABLE_W) * w;
  g.beginPath();
  g.arc(dx, dz, dPx, 0, Math.PI, false);
  g.stroke();
  const spots = [
    [0, BAULK_Z], [D_R, BAULK_Z], [-D_R, BAULK_Z], [0, 0],
    [0, -HALF_L / 2], [0, -HALF_L + TABLE_L * (324 / 3569)],
  ];
  g.fillStyle = 'rgba(236, 226, 196, 0.9)';
  spots.forEach(([x, z]) => {
    const [sx, sy] = toXY(x, z);
    g.beginPath();
    g.arc(sx, sy, 4.2, 0, Math.PI * 2);
    g.fill();
  });

  const bumpC = document.createElement('canvas');
  bumpC.width = 512; bumpC.height = 1024;
  const bg = bumpC.getContext('2d');
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 512, 1024);
  for (let y = 0; y < 1024; y++) {
    const shade = 118 + ((y * 13) % 18);
    bg.fillStyle = `rgb(${shade},${shade},${shade})`;
    bg.fillRect(0, y, 512, 1);
  }
  for (let x = 0; x < 512; x += 2) {
    bg.fillStyle = 'rgba(90,90,90,0.35)';
    bg.fillRect(x, 0, 1, 1024);
  }

  const roughC = document.createElement('canvas');
  roughC.width = 256; roughC.height = 512;
  const rg = roughC.getContext('2d');
  rg.fillStyle = '#c8c8c8';
  rg.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 4000; i++) {
    const v = 170 + Math.random() * 50;
    rg.fillStyle = `rgb(${v},${v},${v})`;
    rg.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }

  const color = new THREE.CanvasTexture(colorC);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = 8;
  color.wrapS = color.wrapT = THREE.ClampToEdgeWrapping;
  const bump = new THREE.CanvasTexture(bumpC);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 6);
  const rough = new THREE.CanvasTexture(roughC);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  rough.repeat.set(3, 6);
  return { color, bump, rough };
}
function woodTexture(base, grain) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const wobble = Math.sin(y * 0.11) * 10 + Math.sin(y * 0.037) * 18;
    g.strokeStyle = grain;
    g.globalAlpha = 0.18 + ((y * 7) % 9) * 0.02;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(160, y + wobble * 0.04, 340, y - wobble * 0.03, 512, y + wobble * 0.02);
    g.stroke();
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.4, 2.6);
  tex.anisotropy = 8;
  return tex;
}
function cueBallTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f4efe4';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = 'rgba(180, 168, 140, 0.28)';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(128, 64, 118, 18, 0, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#c23b3b';
  g.beginPath();
  g.arc(168, 52, 5.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(90, 160, 210, 0.55)';
  g.beginPath();
  g.arc(92, 70, 2.2, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const woodMap = woodTexture('#5a3424', 'rgba(40, 18, 10, 0.7)');
const wood = new THREE.MeshPhysicalMaterial({
  map: woodMap, color: 0x8a5a3c, roughness: 0.28, metalness: 0.06,
  clearcoat: 0.72, clearcoatRoughness: 0.18, envMapIntensity: 1.05,
});
const woodDark = new THREE.MeshPhysicalMaterial({
  map: woodMap, color: 0x3a2218, roughness: 0.34, metalness: 0.05,
  clearcoat: 0.55, clearcoatRoughness: 0.22,
});
const brassMat = new THREE.MeshPhysicalMaterial({
  color: 0xd8b56a, metalness: 1.0, roughness: 0.28, envMapIntensity: 1.35,
  clearcoat: 0.35, clearcoatRoughness: 0.2,
});
const brassLitMat = new THREE.MeshPhysicalMaterial({
  color: 0xffe2a8, metalness: 0.92, roughness: 0.22, emissive: 0xffc56a, emissiveIntensity: 0.35,
});
const leatherMat = new THREE.MeshStandardMaterial({ color: 0x1a100c, roughness: 0.78, metalness: 0.04 });
const cream = new THREE.MeshBasicMaterial({ color: 0xead9b4 });

const clothMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff, roughness: 0.86, metalness: 0.0, sheen: 0.55, sheenRoughness: 0.7,
  sheenColor: new THREE.Color(0xb7d8c4), envMapIntensity: 0.35,
});
const cushionMat = new THREE.MeshPhysicalMaterial({
  color: 0x0b5a40, roughness: 0.72, metalness: 0.02, sheen: 0.4, sheenColor: new THREE.Color(0x88b89a),
});

function applyClothMaps(styleId) {
  const maps = paintCloth(styleId);
  if (clothMaps.color) clothMaps.color.dispose();
  if (clothMaps.bump) clothMaps.bump.dispose();
  if (clothMaps.rough) clothMaps.rough.dispose();
  clothMaps.color = maps.color;
  clothMaps.bump = maps.bump;
  clothMaps.rough = maps.rough;
  clothMat.map = maps.color;
  clothMat.bumpMap = maps.bump;
  clothMat.bumpScale = 0.018;
  clothMat.roughnessMap = maps.rough;
  clothMat.needsUpdate = true;
  const pal = CLOTHS[styleId] || CLOTHS.emerald;
  cushionMat.color.set(pal.cushion);
  clothMat.sheenColor.set(pal.nap);
}

const apron = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W + 1.18, 0.5, TABLE_L + 1.18), wood);
apron.position.y = -0.32;
apron.castShadow = true;
apron.receiveShadow = true;
scene.add(apron);
const slate = new THREE.Mesh(
  new THREE.BoxGeometry(TABLE_W + 0.1, 0.12, TABLE_L + 0.1),
  new THREE.MeshStandardMaterial({ color: 0x241810, roughness: 0.8, metalness: 0.05 })
);
slate.position.y = -0.06;
scene.add(slate);
const cloth = new THREE.Mesh(new THREE.PlaneGeometry(TABLE_W, TABLE_L), clothMat);
cloth.rotation.x = -Math.PI / 2;
cloth.position.y = 0.004;
cloth.receiveShadow = true;
scene.add(cloth);

function addRail(x, z, sx, sz) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.22, sz), woodDark);
  rail.position.set(x, 0.15, z);
  rail.castShadow = true;
  rail.receiveShadow = true;
  scene.add(rail);
  const cush = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.92, 0.1, sz * 0.92), cushionMat);
  cush.position.set(x * 0.92, 0.12, z * 0.92);
  scene.add(cush);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.98, 0.03, sz * 0.98), wood);
  cap.position.set(x, 0.28, z);
  scene.add(cap);
  return rail;
}
addRail(0, -HALF_L - 0.22, TABLE_W + 0.92, 0.36);
addRail(0, HALF_L + 0.22, TABLE_W + 0.92, 0.36);
addRail(-HALF_W - 0.22, 0, 0.36, TABLE_L + 0.32);
addRail(HALF_W + 0.22, 0, 0.36, TABLE_L + 0.32);

const baulk = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W - 0.12, 0.003, 0.016), cream);
baulk.position.set(0, 0.01, BAULK_Z);
scene.add(baulk);
const dMark = new THREE.Mesh(new THREE.TorusGeometry(D_R, 0.009, 6, 48, Math.PI), cream);
dMark.rotation.x = Math.PI / 2;
dMark.position.set(0, 0.01, BAULK_Z);
scene.add(dMark);

const pockets = [
  { x: -(HALF_W - 0.01), z: -(HALF_L - 0.01), jaw: 0.52, drop: 0.255, corner: true },
  { x: (HALF_W - 0.01), z: -(HALF_L - 0.01), jaw: 0.52, drop: 0.255, corner: true },
  { x: -(HALF_W - 0.01), z: (HALF_L - 0.01), jaw: 0.52, drop: 0.255, corner: true },
  { x: (HALF_W - 0.01), z: (HALF_L - 0.01), jaw: 0.52, drop: 0.255, corner: true },
  { x: -(HALF_W - 0.005), z: 0, jaw: 0.38, drop: 0.198, corner: false },
  { x: (HALF_W - 0.005), z: 0, jaw: 0.38, drop: 0.198, corner: false },
];
const knuckles = [];
pockets.forEach((p) => {
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(p.corner ? 0.22 : 0.17, p.corner ? 0.22 : 0.17, 0.018, 24),
    brassMat
  );
  plate.position.set(p.x, 0.018, p.z);
  plate.castShadow = true;
  scene.add(plate);
  const hole = new THREE.Mesh(
    new THREE.CylinderGeometry(p.corner ? 0.125 : 0.098, p.corner ? 0.1 : 0.08, 0.1, 20),
    leatherMat
  );
  hole.position.set(p.x, 0.0, p.z);
  scene.add(hole);
  const side = p.x < 0 ? 1 : -1;
  const zside = p.z < 0 ? 1 : p.corner ? -1 : 1;
  const offsets = p.corner ? [[0.31, 0.01], [0.01, 0.31]] : [[0.02, 0.22], [0.02, -0.22]];
  offsets.forEach(([ox, oz]) => {
    const kx = p.x + ox * side;
    const kz = p.z + oz * zside;
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), cushionMat);
    k.position.set(kx, 0.09, kz);
    k.castShadow = true;
    scene.add(k);
    knuckles.push({ x: kx, z: kz, r: 0.058 });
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
const aimRibbon = makeRibbon(0xe0c070, 0.07);
const previewRibbon = makeRibbon(0xf6e2b4, 0.032);
const previewBank = makeRibbon(0xe7c27a, 0.028);
const ghost = new THREE.Mesh(
  new THREE.SphereGeometry(R, 20, 16),
  new THREE.MeshBasicMaterial({ color: 0xf6e7c4, transparent: true, opacity: 0, depthWrite: false })
);
ghost.visible = false;
scene.add(ghost);

const cueGroup = new THREE.Group();
// Local -Z points at the cue ball; local +Z runs back toward the player/camera.
const cueTip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.011, 0.016, 12), new THREE.MeshStandardMaterial({ color: 0x3a78c4, roughness: 0.62 }));
const cueFerrule = new THREE.Mesh(
  new THREE.CylinderGeometry(0.012, 0.012, 0.028, 12),
  brassMat.clone()
);
const cueShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.012, 1.18, 16), new THREE.MeshPhysicalMaterial({ color: 0xe8d2a8, roughness: 0.38, metalness: 0.04, clearcoat: 0.28 }));
const cueSplice = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.08, 16), new THREE.MeshPhysicalMaterial({ color: 0xc4a46a, roughness: 0.3, metalness: 0.35, clearcoat: 0.4 }));
const cueButt = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.028, 0.72, 16), new THREE.MeshPhysicalMaterial({ color: 0x1a120e, roughness: 0.32, metalness: 0.08, clearcoat: 0.6 }));
cueButt.rotation.x = Math.PI / 2;
cueSplice.rotation.x = Math.PI / 2;
cueShaft.rotation.x = Math.PI / 2;
cueFerrule.rotation.x = Math.PI / 2;
cueTip.rotation.x = Math.PI / 2;
cueTip.position.z = -0.008;
cueFerrule.position.z = 0.014;
cueShaft.position.z = 0.618;
cueSplice.position.z = 1.248;
cueButt.position.z = 1.648;
cueGroup.add(cueButt, cueSplice, cueShaft, cueFerrule, cueTip);
cueGroup.visible = false;
scene.add(cueGroup);

function applyCueStyle(id) {
  const s = CUES[id] || CUES.ash;
  cueButt.material.color.setHex(s.butt);
  cueSplice.material.color.setHex(s.splice);
  cueShaft.material.color.setHex(s.shaft);
  cueFerrule.material.color.setHex(s.ferrule);
  cueTip.material.color.setHex(s.tip);
}

const geoBall = new THREE.SphereGeometry(R, 28, 20);
const geoShadow = new THREE.CircleGeometry(R * 1.18, 20);
const geoHalo = new THREE.RingGeometry(R * 1.22, R * 1.78, 28);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x05080c, transparent: true, opacity: 0.42, depthWrite: false });
const haloMat = new THREE.MeshBasicMaterial({ color: 0xe8c27a, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
const ballMats = new Map();
const cueMap = cueBallTexture();
function ballMaterial(color, cue) {
  const key = cue ? 'cue' : String(color);
  if (!ballMats.has(key)) {
    ballMats.set(key, new THREE.MeshPhysicalMaterial({
      color: cue ? 0xffffff : color,
      map: cue ? cueMap : null,
      metalness: 0.04,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.25,
      reflectivity: 0.7,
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
  cpuScore: 0,
  mult: 1,
  rack: 1,
  momentum: 0.4,
  on: 'RED',
  spin: 'STUN',
  aim: 0,
  power: 0,
  charging: false,
  turn: 'PLAYER',
  shotLive: false,
  shotLegal: false,
  shotFoul: false,
  firstHit: null,
  bankHits: 0,
  message: '',
  modesOpen: false,
  styleOpen: false,
  camMode: 'CUE',
  cloth: 'emerald',
  cueStyle: 'ash',
  striking: false,
  strikeT: 0,
  cueFade: 0,
  cpuT: 0,
  cpuPhase: 'idle',
  cpuAim: 0,
  cpuPower: 0.55,
  cpuSpin: 'STUN',
  cpuFraming: false,
};

const camRig = {
  x: 6.2, y: 7.4, z: 8.6,
  lx: 0, ly: 0.1, lz: -0.3,
};

function modeFlags() {
  return {
    bank: state.mode === 'D',
    flow: state.mode === 'B',
    duel: state.mode === 'C' || state.mode === 'D',
    classic: state.mode === 'A',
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
  if (!b || b.cue) return false;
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
  b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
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
function placeBall(id, x, z, color, extra) {
  const mesh = new THREE.Mesh(geoBall, ballMaterial(color, !!(extra && extra.cue)));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  const shadow = new THREE.Mesh(geoShadow, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  let halo = null;
  if (!extra.cue) {
    halo = new THREE.Mesh(geoHalo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.visible = false;
    scene.add(halo);
  }
  const b = {
    id, mesh, shadow, halo, x, z, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0, live: true,
    cue: false, kind: 'color', value: 1,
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
  placeBall('cue', 0, cueZ, 0xf4efe6, { cue: true, kind: 'cue', value: 0 });
  placeBall('yellow', D_R, BAULK_Z, 0xf0d24a, { kind: 'color', value: 2 });
  placeBall('green', -D_R, BAULK_Z, 0x1f7a45, { kind: 'color', value: 3 });
  placeBall('brown', 0, BAULK_Z, 0x7a4528, { kind: 'color', value: 4 });
  placeBall('blue', 0, 0, 0x1d4e89, { kind: 'color', value: 5 });
  const pinkZ = -HALF_L / 2;
  placeBall('pink', 0, pinkZ, 0xe59ab0, { kind: 'color', value: 6 });
  const blackZ = -HALF_L + TABLE_L * (324 / 3569);
  placeBall('black', 0, blackZ, 0x141414, { kind: 'color', value: 7 });
  const apexZ = pinkZ - R * 3.15;
  const gap = R * 2.05;
  let n = 0;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i <= row; i++) {
      const x = (i - row / 2) * gap;
      const z = apexZ - row * (gap * 0.88);
      placeBall('red-' + n, x, z, 0xc4232c, { kind: 'red', value: 1 });
      n++;
    }
  }
  state.on = 'RED';
  state.bankHits = 0;
  state.shotLive = false;
  state.shotLegal = false;
  state.shotFoul = false;
  state.firstHit = null;
  state.turn = 'PLAYER';
  state.cpuPhase = 'idle';
  state.cpuFraming = false;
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
  document.getElementById('cuefill').style.height = Math.round(state.power * 100) + '%';
}
function hud() {
  document.getElementById('badge').textContent = 'VB5 · ' + state.mode;
  document.getElementById('score').textContent = String(Math.round(state.score));
  document.getElementById('breakscore').textContent = String(Math.round(state.breakScore));
  const rival = document.getElementById('rivalscore');
  rival.style.display = modeFlags().duel && document.body.classList.contains('playing') ? 'block' : 'none';
  rival.textContent = 'CPU ' + state.cpuScore;
  document.getElementById('ontarget').textContent = state.on === 'COLOR' ? 'ON: COLOR' : 'ON: RED';
  document.getElementById('cam').textContent = 'CAM: ' + state.camMode;
  const mom = document.getElementById('momentum');
  mom.style.display = modeFlags().flow && state.started ? 'block' : 'none';
  document.getElementById('momfill').style.width = Math.round(state.momentum * 100) + '%';
  document.getElementById('rack').textContent = modeFlags().flow && state.started ? 'RACK ' + state.rack : '';
  document.getElementById('tipdot').dataset.spin = state.spin;
  layoutButt();
}
function syncSpinButtons() {
  document.querySelectorAll('[data-spin]').forEach((b) => b.classList.toggle('on', b.dataset.spin === state.spin));
}

function living() { return balls.filter((b) => b.live); }
function speedOf(b) { return Math.hypot(b.vx, b.vz); }
function moving() { return living().some((b) => speedOf(b) > STOP_SPEED); }
function cueBall() { return balls.find((b) => b.cue && b.live); }
function ballById(id) { return balls.find((b) => b.id === id); }
function pendingAny() { return balls.some((b) => b.pending); }

function applyModeLook() {
  const f = modeFlags();
  bankZones.forEach((z) => { z.visible = f.bank; });
}

function resetMode(mode, startPlay) {
  state.mode = mode;
  state.score = 0;
  state.breakScore = 0;
  state.cpuScore = 0;
  state.rivalScore = 0;
  state.mult = 1;
  state.rack = 1;
  state.momentum = 0.4;
  state.aim = 0;
  state.power = 0;
  state.charging = false;
  state.striking = false;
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
  const names = { A: 'CLASSIC SNOOKER', B: 'SPEED BREAK', C: 'VS CPU DUEL', D: 'CROWN MIX' };
  setBanner(names[state.mode] || '');
  setTimeout(() => setBanner(''), 1200);
}

function shotSpeed(power) {
  const p = THREE.MathUtils.clamp(power, 0, 1);
  return V_MIN + (V_MAX - V_MIN) * Math.pow(p, POWER_EXP);
}

function applyStrikeSpin(cue, spin) {
  const sp = speedOf(cue);
  if (sp < 1e-6) return;
  const natWx = cue.vz / R;
  const natWz = -cue.vx / R;
  if (spin === 'STUN') {
    cue.wx = 0; cue.wy = 0; cue.wz = 0;
  } else if (spin === 'FOLLOW') {
    cue.wx = natWx * 1.72;
    cue.wz = natWz * 1.72;
    cue.wy = 0;
  } else {
    cue.wx = -natWx * 1.62;
    cue.wz = -natWz * 1.62;
    cue.wy = 0;
  }
}

function fireShot(angle, power, spin) {
  const cue = cueBall();
  if (!cue || moving() || state.striking) return false;
  if (!state.started) begin();
  const spd = shotSpeed(power);
  cue.vx = Math.sin(angle) * spd;
  cue.vz = -Math.cos(angle) * spd;
  applyStrikeSpin(cue, spin || state.spin);
  cue.banked = false;
  state.power = 0;
  state.charging = false;
  state.shotLive = true;
  state.shotLegal = false;
  state.shotFoul = false;
  state.firstHit = null;
  state.bankHits = 0;
  for (const b of balls) b.banked = false;
  cueThock(power);
  state.cueFade = 0.28;
  sync();
  return true;
}

function shoot(angle, power) {
  if (state.turn !== 'PLAYER' && modeFlags().duel) return false;
  return fireShot(angle, power, state.spin);
}

function beginStrike(angle, power, spin) {
  if (moving() || state.striking) return false;
  state.striking = true;
  state.strikeT = 0;
  state._strike = { angle, power, spin };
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
  b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
  b.immune = 0.35;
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
  const cpuShot = modeFlags().duel && state.turn === 'CPU';
  if (b.cue) {
    state.shotFoul = true;
    const token = ++b.token;
    b.pending = true;
    setTimeout(() => {
      b.pending = false;
      if (b.token === token) revive(b, respotCue);
    }, 360);
    return;
  }
  if (isLegal(b)) {
    const mult = cpuShot ? 1 : bankMult();
    const pts = b.value * mult;
    if (cpuShot) state.cpuScore += pts;
    else {
      state.score += pts;
      state.breakScore += pts;
      state.mult = mult;
    }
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
    if (!cpuShot && modeFlags().flow) state.momentum = Math.min(1, state.momentum + 0.2);
    if (!cpuShot && mult > 1) {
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

function slipOf(b) {
  return { x: b.vx + b.wz * R, z: b.vz - b.wx * R };
}
function setNaturalRoll(b) {
  b.wx = b.vz / R;
  b.wz = -b.vx / R;
}

function integrateCloth(b, h) {
  const slip = slipOf(b);
  const slipSp = Math.hypot(slip.x, slip.z);
  if (slipSp > SLIP_EPS) {
    const ax = -MU_SLIDE * G * (slip.x / slipSp);
    const az = -MU_SLIDE * G * (slip.z / slipSp);
    b.vx += ax * h;
    b.vz += az * h;
    b.wx += (-2.5 * az / R) * h;
    b.wz += (2.5 * ax / R) * h;
  } else {
    setNaturalRoll(b);
    const sp = speedOf(b);
    if (sp > STOP_SPEED) {
      const dec = Math.min(sp, A_ROLL * h);
      b.vx -= (b.vx / sp) * dec;
      b.vz -= (b.vz / sp) * dec;
      setNaturalRoll(b);
    } else {
      b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
    }
  }
  b.wy *= Math.max(0, 1 - 1.8 * h);
}

function nearestPocket(b) {
  let best = null;
  let bestD = 1e9;
  for (const p of pockets) {
    const d = Math.hypot(p.x - b.x, p.z - b.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { p: best, d: bestD };
}
function inMouth(b) {
  const n = nearestPocket(b);
  return n.d < n.p.jaw ? n.p : null;
}

function tryPocket(b) {
  if (b.immune > 0) return false;
  const n = nearestPocket(b);
  if (n.d < n.p.drop) {
    pocketBall(b);
    return true;
  }
  return false;
}

function hitKnuckles(b) {
  for (const k of knuckles) {
    const dx = b.x - k.x;
    const dz = b.z - k.z;
    const dist = Math.hypot(dx, dz) || 0.0001;
    const min = R + k.r * 0.42;
    if (dist < min) {
      const nx = dx / dist;
      const nz = dz / dist;
      b.x = k.x + nx * min;
      b.z = k.z + nz * min;
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) {
        b.vx -= (1 + E_RAIL) * vn * nx;
        b.vz -= (1 + E_RAIL) * vn * nz;
        railThump(Math.min(1.1, Math.abs(vn) / 8));
      }
    }
  }
}

function pocketGapX(b) {
  return pockets.some((p) => p.corner
    ? Math.abs(b.z - p.z) < 0.46 && Math.sign(b.x) === Math.sign(p.x)
    : Math.abs(b.z - p.z) < 0.30 && Math.sign(b.x) === Math.sign(p.x));
}
function pocketGapZ(b) {
  return pockets.some((p) => p.corner && Math.abs(b.x - p.x) < 0.46 && Math.sign(b.z) === Math.sign(p.z));
}
function hitRails(b) {
  const mouth = inMouth(b);
  if (mouth || pocketGapX(b) || pocketGapZ(b)) {
    const n = nearestPocket(b);
    if (n.d >= n.p.drop) {
      const lx = HALF_W + 0.03;
      const lz = HALF_L + 0.03;
      if (b.x > lx) { b.x = lx; b.vx = -Math.abs(b.vx) * E_RAIL; }
      if (b.x < -lx) { b.x = -lx; b.vx = Math.abs(b.vx) * E_RAIL; }
      if (b.z > lz) { b.z = lz; b.vz = -Math.abs(b.vz) * E_RAIL; }
      if (b.z < -lz) { b.z = -lz; b.vz = Math.abs(b.vz) * E_RAIL; }
    }
    return;
  }
  const lx = limX();
  const lz = limZ();
  let hit = false;
  let impact = 0;
  if (b.x > lx) { impact = Math.max(impact, Math.abs(b.vx)); b.x = lx; b.vx = -Math.abs(b.vx) * E_RAIL; hit = true; }
  if (b.x < -lx) { impact = Math.max(impact, Math.abs(b.vx)); b.x = -lx; b.vx = Math.abs(b.vx) * E_RAIL; hit = true; }
  if (b.z < -lz) { impact = Math.max(impact, Math.abs(b.vz)); b.z = -lz; b.vz = Math.abs(b.vz) * E_RAIL; hit = true; }
  if (b.z > lz) { impact = Math.max(impact, Math.abs(b.vz)); b.z = lz; b.vz = -Math.abs(b.vz) * E_RAIL; hit = true; }
  if (!hit) return;
  railThump(Math.min(1.2, impact / 8));
  if (modeFlags().bank && state.turn === 'PLAYER' && state.shotLive) {
    b.banked = true;
    state.bankHits = Math.min(4, state.bankHits + 1);
  }
}

function collideBalls(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz) || 0.0001;
  if (dist >= R * 2) return false;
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
  if (closing >= 0) return false;
  const j = -(1 + E_BALL) * 0.5 * closing;
  a.vx -= j * nx;
  a.vz -= j * nz;
  b.vx += j * nx;
  b.vz += j * nz;
  if (modeFlags().bank && (a.banked || b.banked || state.bankHits > 0)) {
    a.banked = true;
    b.banked = true;
  }
  if ((a.cue || b.cue) && !state.firstHit) {
    const other = a.cue ? b : a;
    state.firstHit = other.id;
    if (!isLegal(other)) state.shotFoul = true;
  }
  clack(Math.abs(closing));
  return true;
}

function toiBalls(a, b, h) {
  const px = b.x - a.x;
  const pz = b.z - a.z;
  const vx = b.vx - a.vx;
  const vz = b.vz - a.vz;
  const rr = (2 * R) * (2 * R);
  const c = px * px + pz * pz - rr;
  if (c <= 0) return 0;
  const A = vx * vx + vz * vz;
  if (A < 1e-12) return null;
  const B = 2 * (px * vx + pz * vz);
  const disc = B * B - 4 * A * c;
  if (disc < 0) return null;
  const t = (-B - Math.sqrt(disc)) / (2 * A);
  if (t >= 0 && t <= h) return t;
  return null;
}

function advanceBalls(h) {
  for (const b of balls) {
    if (!b.live) continue;
    b.x += b.vx * h;
    b.z += b.vz * h;
    integrateCloth(b, h);
    if (b.immune > 0) b.immune -= h;
  }
}

function resolveContacts() {
  const live = living();
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) collideBalls(live[i], live[j]);
  }
  for (const b of live) {
    if (!b.live) continue;
    hitKnuckles(b);
    if (!tryPocket(b) && b.live) hitRails(b);
  }
}

function stepPhysics(dt) {
  let maxSp = 0;
  for (const b of balls) if (b.live) maxSp = Math.max(maxSp, speedOf(b));
  let steps = 16;
  const travel = maxSp * dt;
  if (travel > R * 0.25) steps = Math.max(16, Math.ceil(travel / (R * 0.22)));
  steps = Math.min(48, steps);
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    let remain = h;
    let guard = 0;
    while (remain > 1e-6 && guard++ < 8) {
      let toi = remain;
      const live = living();
      for (let i = 0; i < live.length; i++) {
        for (let j = i + 1; j < live.length; j++) {
          const t = toiBalls(live[i], live[j], remain);
          if (t != null && t < toi) toi = t;
        }
      }
      if (toi < remain - 1e-7 && toi > 1e-7) {
        advanceBalls(toi);
        resolveContacts();
        remain -= toi;
      } else {
        advanceBalls(remain);
        resolveContacts();
        remain = 0;
      }
    }
  }
}

function evaluateTurn() {
  if (!state.shotLive || moving() || pendingAny() || state.striking) return;
  if (state.firstHit == null && !state.shotFoul) state.shotFoul = true;
  const keep = state.shotLegal && !state.shotFoul;
  if (!keep) {
    if (state.turn === 'PLAYER') state.breakScore = 0;
    state.on = redsLeft() ? 'RED' : 'COLOR';
  }
  state.shotLive = false;
  state.bankHits = 0;
  for (const b of balls) b.banked = false;
  if (modeFlags().duel) {
    if (!keep) {
      state.turn = state.turn === 'PLAYER' ? 'CPU' : 'PLAYER';
      setBanner(state.turn === 'PLAYER' ? 'YOUR TURN' : 'CPU TURN');
      setTimeout(() => {
        if (state.message === 'YOUR TURN' || state.message === 'CPU TURN') setBanner('');
      }, 900);
      if (state.turn === 'CPU') {
        state.cpuPhase = 'think';
        state.cpuT = 0.55;
        state.cpuFraming = true;
      } else {
        state.cpuPhase = 'idle';
        state.cpuFraming = false;
      }
    } else if (state.turn === 'CPU') {
      state.cpuPhase = 'think';
      state.cpuT = 0.45;
      state.cpuFraming = true;
    }
  }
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
  const show = cue && !moving() && !state.striking && (state.turn === 'PLAYER' || state.cpuPhase !== 'idle' || !modeFlags().duel);
  if (!show) { hideAim(); return; }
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

function pathClear(x1, z1, x2, z2, ignoreA, ignoreB) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  for (const b of balls) {
    if (!b.live || b === ignoreA || b === ignoreB) continue;
    const ox = b.x - x1;
    const oz = b.z - z1;
    const proj = ox * ux + oz * uz;
    if (proj <= 0.05 || proj >= len - 0.05) continue;
    const closest = Math.hypot(ox - ux * proj, oz - uz * proj);
    if (closest < R * 2.02) return false;
  }
  return true;
}

function cpuChooseShot() {
  const cue = cueBall();
  if (!cue) return { aim: 0, power: 0.4, spin: 'STUN' };
  const legal = balls.filter((b) => b.live && isLegal(b));
  let best = null;
  for (const target of legal) {
    for (const p of pockets) {
      const px = p.x - target.x;
      const pz = p.z - target.z;
      const plen = Math.hypot(px, pz) || 1;
      const pdx = px / plen;
      const pdz = pz / plen;
      const gx = target.x - pdx * R * 2;
      const gz = target.z - pdz * R * 2;
      const cx = gx - cue.x;
      const cz = gz - cue.z;
      const clen = Math.hypot(cx, cz) || 1;
      const cdx = cx / clen;
      const cdz = cz / clen;
      const cut = cdx * pdx + cdz * pdz;
      if (cut < 0.28) continue;
      if (!pathClear(cue.x, cue.z, gx, gz, cue, target)) continue;
      if (!pathClear(target.x, target.z, p.x, p.z, cue, target)) continue;
      const score = cut * 3.2 - clen * 0.12 - plen * 0.08 + (target.kind === 'red' ? 0.2 : 0.05);
      if (!best || score > best.score) {
        best = {
          score,
          aim: Math.atan2(cdx, -cdz),
          power: THREE.MathUtils.clamp(0.28 + clen * 0.07 + plen * 0.05, 0.32, 0.78),
          spin: cut > 0.92 ? 'STUN' : 'FOLLOW',
        };
      }
    }
  }
  if (best) return best;
  const target = legal[0] || balls.find((b) => b.live && !b.cue);
  if (!target) return { aim: 0, power: 0.35, spin: 'STUN' };
  return {
    aim: Math.atan2(target.x - cue.x, -(target.z - cue.z)),
    power: 0.38,
    spin: 'STUN',
  };
}

function cpuThink(dt) {
  if (!modeFlags().duel || !state.started || state.turn !== 'CPU') {
    if (state.turn !== 'CPU') state.cpuFraming = false;
    return;
  }
  if (moving() || pendingAny() || state.shotLive || state.striking) return;
  state.cpuFraming = true;
  if (state.cpuPhase === 'idle') {
    state.cpuPhase = 'think';
    state.cpuT = 0.4;
  }
  if (state.cpuPhase === 'think') {
    state.cpuT -= dt;
    if (state.cpuT <= 0) {
      const shot = cpuChooseShot();
      state.cpuAim = shot.aim;
      state.cpuPower = shot.power;
      state.cpuSpin = shot.spin;
      state.cpuPhase = 'aim';
      state.cpuT = 0.7;
    }
    return;
  }
  if (state.cpuPhase === 'aim') {
    let d = state.cpuAim - state.aim;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    state.aim += d * Math.min(1, dt * 4.2);
    state.cpuT -= dt;
    if (state.cpuT <= 0) {
      state.aim = state.cpuAim;
      state.cpuPhase = 'pull';
      state.cpuT = 0.42;
    }
    return;
  }
  if (state.cpuPhase === 'pull') {
    state.cpuT -= dt;
    state.charging = true;
    state.power = THREE.MathUtils.clamp(1 - Math.max(0, state.cpuT) / 0.42, 0, 1) * state.cpuPower;
    if (state.cpuT <= 0) {
      state.charging = false;
      beginStrike(state.aim, state.cpuPower, state.cpuSpin);
      state.cpuPhase = 'watch';
    }
  }
}

function checkClearance() {
  if (!state.started || moving() || pendingAny() || state.shotLive) return;
  if (balls.some((b) => b.live && (b.kind === 'red' || b.kind === 'color'))) return;
  const carriedBreak = state.breakScore;
  const carriedScore = state.score;
  const carriedCpu = state.cpuScore;
  const spin = state.spin;
  const aim = state.aim;
  const cam = state.camMode;
  const clothId = state.cloth;
  const cueId = state.cueStyle;
  state.rack += 1;
  if (modeFlags().flow) state.momentum = Math.min(1, state.momentum + 0.34);
  rackBalls();
  state.breakScore = carriedBreak;
  state.score = carriedScore;
  state.cpuScore = carriedCpu;
  state.spin = spin;
  state.aim = aim;
  state.camMode = cam;
  state.cloth = clothId;
  state.cueStyle = cueId;
  state.on = 'RED';
  setBanner('CLEARANCE');
  setTimeout(() => { if (state.message === 'CLEARANCE') setBanner(''); }, 900);
}

function updateCueMesh(dt) {
  const cue = cueBall();
  const aiming = cue && !moving() && state.started && !state.modesOpen && !state.styleOpen;
  const pulling = state.charging || state.cpuPhase === 'pull';
  if (state.striking) {
    state.strikeT += dt * 1000;
    const u = Math.min(1, state.strikeT / STRIKE_MS);
    const ease = u * u;
    const pull = (state._strike ? state._strike.power : 0.5) * 0.42;
    const back = R + 0.03 + pull * (1 - ease);
    placeCueMesh(cue, state._strike ? state._strike.angle : state.aim, back, 1);
    if (state.strikeT >= STRIKE_MS) {
      const s = state._strike;
      state.striking = false;
      if (s) fireShot(s.angle, s.power, s.spin);
      state._strike = null;
    }
    return;
  }
  if (state.cueFade > 0) {
    state.cueFade -= dt;
    if (cue) placeCueMesh(cue, state.aim, R + 0.01, Math.max(0, state.cueFade / 0.28));
    if (state.cueFade <= 0) cueGroup.visible = false;
    return;
  }
  if (!aiming || (modeFlags().duel && state.turn === 'CPU' && state.cpuPhase === 'think')) {
    if (!(modeFlags().duel && state.turn === 'CPU' && (state.cpuPhase === 'aim' || state.cpuPhase === 'pull'))) {
      if (!aiming) cueGroup.visible = false;
    }
  }
  if (cue && !moving() && (state.started || true)) {
    const showCpu = modeFlags().duel && state.turn === 'CPU' && (state.cpuPhase === 'aim' || state.cpuPhase === 'pull' || state.cpuPhase === 'think');
    const showPlayer = !modeFlags().duel || state.turn === 'PLAYER';
    if ((showPlayer || showCpu) && !moving()) {
      const pull = pulling ? state.power * 0.42 : 0;
      placeCueMesh(cue, state.aim, R + 0.03 + pull, 1);
      return;
    }
  }
  cueGroup.visible = false;
}
function placeCueMesh(cue, angle, back, opacity) {
  if (!cue) { cueGroup.visible = false; return; }
  cueGroup.visible = opacity > 0.02;
  const dirx = Math.sin(angle);
  const dirz = -Math.cos(angle);
  cueGroup.position.set(cue.x - dirx * back, R + 0.03, cue.z - dirz * back);
  cueGroup.rotation.set(0.08, Math.atan2(-dirx, -dirz), 0);
  cueGroup.traverse((obj) => {
    if (obj.material) {
      obj.material.transparent = opacity < 0.99;
      obj.material.opacity = opacity;
    }
  });
}

const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();
function syncMeshes(dt) {
  for (const b of balls) {
    b.mesh.visible = b.live;
    b.shadow.visible = b.live;
    if (!b.live) {
      if (b.halo) b.halo.visible = false;
      continue;
    }
    b.mesh.position.set(b.x, R, b.z);
    b.shadow.position.set(b.x, 0.012, b.z);
    const wx = b.wx;
    const wy = b.wy;
    const wz = b.wz;
    const mag = Math.hypot(wx, wy, wz);
    if (mag > 1e-5) {
      _axis.set(wx / mag, wy / mag, wz / mag);
      _q.setFromAxisAngle(_axis, mag * dt);
      b.mesh.quaternion.premultiply(_q);
    }
    if (b.halo) {
      const show = isLegal(b) && state.started;
      b.halo.visible = show;
      b.halo.position.set(b.x, 0.016, b.z);
    }
  }
}

function desiredCamera() {
  const cue = cueBall();
  const portrait = camera.aspect < 0.85;
  if (!state.started) {
    return { x: portrait ? 5.4 : 6.2, y: 7.6, z: portrait ? 9.2 : 8.4, lx: 0, ly: 0.05, lz: -0.2, fov: portrait ? 40 : 36 };
  }
  const watching = moving() || state.striking || state.shotLive;
  const cpuCam = modeFlags().duel && state.turn === 'CPU' && (state.cpuFraming || state.cpuPhase !== 'idle');
  if (state.camMode === 'TOP' && !cpuCam) {
    return { x: 0, y: portrait ? 17.6 : 15.8, z: 0.42, lx: 0, ly: 0, lz: 0, fov: portrait ? 36 : 32 };
  }
  if (state.camMode === '3D' && !cpuCam && !watching) {
    return { x: portrait ? 5.6 : 6.4, y: 7.2, z: portrait ? 8.8 : 8.2, lx: 0, ly: 0.08, lz: -0.25, fov: portrait ? 40 : 36 };
  }
  if ((state.camMode === 'CUE' || cpuCam) && cue && !watching) {
    const dirx = Math.sin(state.aim);
    const dirz = -Math.cos(state.aim);
    const dist = portrait ? 2.48 : 2.64;
    return {
      x: cue.x - dirx * dist,
      y: 1.18,
      z: cue.z - dirz * dist,
      lx: cue.x + dirx * 2.6,
      ly: 0.06,
      lz: cue.z + dirz * 2.6,
      fov: portrait ? 48 : 42,
    };
  }
  if (watching || state.camMode === '3D' || cpuCam) {
    return { x: portrait ? 4.8 : 5.8, y: 8.4, z: portrait ? 7.6 : 7.2, lx: 0, ly: 0.05, lz: -0.15, fov: portrait ? 40 : 36 };
  }
  return { x: 0, y: 16.5, z: 0.4, lx: 0, ly: 0, lz: 0, fov: 34 };
}

function updateCamera(dt) {
  const want = desiredCamera();
  const k = 1 - Math.exp(-dt * 5.4);
  camRig.x += (want.x - camRig.x) * k;
  camRig.y += (want.y - camRig.y) * k;
  camRig.z += (want.z - camRig.z) * k;
  camRig.lx += (want.lx - camRig.lx) * k;
  camRig.ly += (want.ly - camRig.ly) * k;
  camRig.lz += (want.lz - camRig.lz) * k;
  camera.fov += (want.fov - camera.fov) * k;
  camera.up.set(0, 1, 0);
  camera.position.set(camRig.x, camRig.y, camRig.z);
  camera.lookAt(camRig.lx, camRig.ly, camRig.lz);
  camera.rotation.z = 0;
  camera.updateProjectionMatrix();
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
    cpuScore: state.cpuScore,
    rivalScore: state.cpuScore,
    mult: state.mult,
    rack: state.rack,
    momentum: state.momentum,
    moving: moving(),
    aim: state.aim,
    power: state.power,
    charging: state.charging,
    balls: living().length,
    live: living().map((b) => ({ id: b.id, x: b.x, z: b.z, vx: b.vx, vz: b.vz })),
    cueX: cue ? cue.x : 0,
    cueZ: cue ? cue.z : 0,
    cueVx: cue ? cue.vx : 0,
    cueVz: cue ? cue.vz : 0,
    cueWx: cue ? cue.wx : 0,
    cueWz: cue ? cue.wz : 0,
    cueSpeed: cue ? speedOf(cue) : 0,
    turn: state.turn,
    camMode: state.camMode,
    cloth: state.cloth,
    cueStyle: state.cueStyle,
    modesOpen: state.modesOpen,
    styleOpen: state.styleOpen,
    cpuFraming: state.cpuFraming,
    cpuPhase: state.cpuPhase,
    firstHit: state.firstHit,
    shotLive: state.shotLive,
    shotLegal: state.shotLegal,
    shotFoul: state.shotFoul,
    striking: state.striking,
    bankHits: state.bankHits,
    aimOpacity: aimRibbon.material.opacity,
    ghostOpacity: ghost.material.opacity,
    previewOpacity: previewRibbon.visible ? previewRibbon.material.opacity : 0,
    camX: camera.position.x,
    camY: camera.position.y,
    camZ: camera.position.z,
    camFov: camera.fov,
    camRoll: camera.rotation.z,
    cueVisible: cueGroup.visible,
    three: play.three || '',
    err: play.err || '',
  });
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.4));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  updateCamera(1);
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
function canAim() {
  return !moving() && !state.striking && !(modeFlags().duel && state.turn === 'CPU') && !state.modesOpen && !state.styleOpen;
}
function onAimDown(x) {
  audio();
  if (!canAim()) return;
  pointer.down = true;
  pointer.x = x;
  pointer.t = performance.now();
}
function onAimMove(x) {
  if (!pointer.down || !canAim()) return;
  const now = performance.now();
  const dt = Math.min(0.05, (now - pointer.t) / 1000);
  const dx = x - pointer.x;
  state.aim += aimFromDrag(dx, dt);
  pointer.x = x;
  pointer.t = now;
}
function onAimUp() { pointer.down = false; }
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
  if (!canAim()) return;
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
  const p = state.power;
  const fired = p >= 0.06 && canAim();
  state.charging = false;
  if (fired) beginStrike(state.aim, p, state.spin);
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

const CAM_ORDER = ['CUE', 'TOP', '3D'];
document.getElementById('cam').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  const i = CAM_ORDER.indexOf(state.camMode);
  state.camMode = CAM_ORDER[(i + 1) % CAM_ORDER.length];
  hud();
  sync();
});

const modepop = document.getElementById('modepop');
const modecard = document.getElementById('modecard');
function setModesOpen(open) {
  state.modesOpen = open;
  modepop.classList.toggle('show', open);
  if (open) {
    setStyleOpen(false);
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
    setBanner('VB5 · ' + mode);
    setTimeout(() => { if (state.message === 'VB5 · ' + mode) setBanner(''); }, 700);
  });
});

const stylepop = document.getElementById('stylepop');
const stylecard = document.getElementById('stylecard');
function setStyleOpen(open) {
  state.styleOpen = open;
  stylepop.classList.toggle('show', open);
  if (open) {
    state.modesOpen = false;
    modepop.classList.remove('show');
    stylecard.querySelectorAll('[data-cloth]').forEach((b) => b.classList.toggle('on', b.dataset.cloth === state.cloth));
    stylecard.querySelectorAll('[data-cue]').forEach((b) => b.classList.toggle('on', b.dataset.cue === state.cueStyle));
  }
  sync();
}
function openStyle(e) {
  e.preventDefault();
  e.stopPropagation();
  audio();
  setStyleOpen(!state.styleOpen);
}
document.getElementById('stylebtn').addEventListener('pointerdown', openStyle);
document.getElementById('startstyle').addEventListener('pointerdown', openStyle);
stylepop.addEventListener('pointerdown', (e) => {
  if (e.target === stylepop) {
    e.preventDefault();
    setStyleOpen(false);
  }
});
stylecard.querySelectorAll('[data-cloth]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio();
    state.cloth = btn.dataset.cloth;
    applyClothMaps(state.cloth);
    stylecard.querySelectorAll('[data-cloth]').forEach((b) => b.classList.toggle('on', b === btn));
    sync();
  });
});
stylecard.querySelectorAll('[data-cue]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio();
    state.cueStyle = btn.dataset.cue;
    applyCueStyle(state.cueStyle);
    stylecard.querySelectorAll('[data-cue]').forEach((b) => b.classList.toggle('on', b === btn));
    sync();
  });
});

function placeNamed(id, x, z) {
  const b = ballById(id);
  if (!b) return null;
  showBall(b);
  b.x = x;
  b.z = z;
  b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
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
    b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
    b.pending = false;
    b.x = -1.55 + (i % 5) * 0.58;
    b.z = 3.25 + Math.floor(i / 5) * 0.58;
    i++;
  }
}

window.__VB5 = {
  setMode(mode) {
    setModesOpen(false);
    setStyleOpen(false);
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
  setCam(mode) {
    state.camMode = mode;
    hud();
    sync();
    return { ...play };
  },
  setCloth(id) {
    state.cloth = id;
    applyClothMaps(id);
    sync();
    return { ...play };
  },
  setCueStyle(id) {
    state.cueStyle = id;
    applyCueStyle(id);
    sync();
    return { ...play };
  },
  shoot(power) {
    const ok = shoot(state.aim, power == null ? 0.7 : power);
    sync();
    return ok;
  },
  place(id, x, z) { placeNamed(id, x, z); sync(); },
  openLane() {
    parkExcept(['cue']);
    placeNamed('cue', 0, 3.4);
    state.aim = 0;
    state.spin = 'STUN';
    state.shotLive = false;
    state.turn = 'PLAYER';
    syncSpinButtons();
    sync();
    return { ...play };
  },
  lineUpRed() {
    const p = pockets[0];
    const inv = 0.70710678118;
    parkExcept(['cue', 'red-0']);
    placeNamed('red-0', p.x + inv * 0.62, p.z + inv * 0.62);
    placeNamed('cue', p.x + inv * 1.38, p.z + inv * 1.38);
    const cue = ballById('cue');
    state.aim = Math.atan2(p.x - cue.x, -(p.z - cue.z));
    state.on = 'RED';
    state.breakScore = 0;
    state.score = 0;
    state.shotLive = false;
    state.shotFoul = false;
    state.shotLegal = false;
    state.firstHit = null;
    state.spin = 'STUN';
    state.turn = 'PLAYER';
    state.cpuPhase = 'idle';
    syncSpinButtons();
    sync();
    return { ...play };
  },
  missShot() {
    parkExcept(['cue', 'red-0']);
    placeNamed('cue', 0, 3.2);
    placeNamed('red-0', 1.6, -3.4);
    state.aim = 0.9;
    state.on = 'RED';
    state.shotLive = false;
    state.turn = 'PLAYER';
    state.cpuPhase = 'idle';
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
    state.firstHit = null;
    state.turn = 'PLAYER';
    sync();
    return { ...play };
  },
  getState() { sync(); return { ...play }; },
};

applyClothMaps('emerald');
applyCueStyle('ash');

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    if (state.started) {
      if (state.striking) updateCueMesh(dt);
      if (!state.striking) stepPhysics(dt);
      evaluateTurn();
      cpuThink(dt);
      if (modeFlags().flow && !moving()) state.momentum = Math.max(0.08, state.momentum - dt * 0.03);
      checkClearance();
    }
    predictAim();
    syncMeshes(dt);
    if (!state.striking) updateCueMesh(dt);
    hud();
    updateCamera(dt);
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
updateCamera(1);
requestAnimationFrame(frame);
