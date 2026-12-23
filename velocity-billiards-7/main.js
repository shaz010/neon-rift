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
// Championship cloth: rolling deceleration 0.62 m/s² (μ_roll ≈ 0.063) so
// medium shots glide the full baize; sliding bite 2.40 m/s² (μ_slide ≈ 0.245).
const A_ROLL = 0.62;
const A_SLIDE = 2.40;
const MU_SLIDE = A_SLIDE / G;
const MU_ROLL = A_ROLL / G;
const SLIP_EPS = 0.032;
const STOP_SPEED = 0.022;
const E_BALL = 0.95;
const E_RAIL = 0.83;
const V_MIN = 0.8;
const V_MAX = 16.5;
const POWER_EXP = 1.45;
const STRIKE_MS = 90;
const CUE_PITCH = -0.075;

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
function noiseBuffer(dur, decay) {
  const n = Math.max(1, Math.floor(AC.sampleRate * dur));
  const buf = AC.createBuffer(1, n, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
  return buf;
}
function playNoise(dur, decay, filterType, freq, q, gain, when) {
  if (!AC) return;
  const src = AC.createBufferSource();
  src.buffer = noiseBuffer(dur, decay);
  const f = AC.createBiquadFilter();
  f.type = filterType;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = AC.createGain();
  const t = when == null ? AC.currentTime : when;
  g.gain.setValueAtTime(Math.max(0.0001, gain), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(AC.destination);
  src.start(t);
}
function modalPing(freq, q, dur, gain, when) {
  if (!AC) return;
  const t = when == null ? AC.currentTime : when;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, t);
  const f = AC.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.0006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + dur + 0.01);
}
function clack(closing) {
  if (!AC) return;
  const now = AC.currentTime;
  if (now - lastClack < 0.022) return;
  lastClack = now;
  const s = Math.min(1.4, Math.max(0.1, Math.abs(closing) / 8.4));
  const bright = 0.48 + 0.52 * s;
  const detune = 1 + (Math.random() * 0.06 - 0.03);
  playNoise(0.0009, 0.4, 'highpass', 4200, 0.7, 0.09 * s * bright, now);
  playNoise(0.004, 2.4, 'bandpass', 6200 * detune, 1.8, 0.07 * s * bright, now);
  modalPing(2650 * detune, 18, 0.018 + 0.012 * s, 0.055 * s * bright, now);
  modalPing(4850 * detune, 22, 0.016 + 0.01 * s, 0.042 * s * bright, now);
  modalPing(7400 * detune, 26, 0.014 + 0.008 * s, 0.03 * s * bright, now);
  modalPing(320 * detune, 4.2, 0.028 + 0.01 * s, 0.022 * s, now);
}
function cueThock(power) {
  if (!AC) return;
  const s = 0.35 + 0.65 * Math.min(1, power || 0.5);
  const t = AC.currentTime;
  playNoise(0.012, 2.8, 'bandpass', 1800, 1.1, 0.045 * s, t);
  modalPing(420, 5.5, 0.07, 0.07 * s, t);
  modalPing(1150, 7.2, 0.045, 0.038 * s, t);
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(168, t);
  o.frequency.exponentialRampToValueAtTime(92, t + 0.06);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.055 * s, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.09);
}
function railThump(strength) {
  if (!AC) return;
  const now = AC.currentTime;
  if (now - lastRail < 0.045) return;
  lastRail = now;
  const s = Math.min(1.3, strength || 1);
  const t = now;
  const freq = 95 + 45 * Math.min(1, s);
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(58, t + 0.16);
  const lp = AC.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 280;
  lp.Q.value = 0.8;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.13 * s, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(lp).connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.22);
  playNoise(0.07, 1.8, 'lowpass', 220, 0.7, 0.035 * s, t);
}
function heatChime(heat) {
  if (!AC) return;
  const t = AC.currentTime;
  const freq = 392 * Math.pow(2, Math.min(12, heat) / 12);
  modalPing(freq, 9.5, 0.16, 0.045, t);
  modalPing(freq * 1.5, 11, 0.12, 0.028, t + 0.03);
}
function clockTick() {
  if (!AC) return;
  const t = AC.currentTime;
  modalPing(1180, 14, 0.035, 0.018, t);
}
function crowdApplause() {
  if (!AC) return;
  const t = AC.currentTime;
  playNoise(0.55, 1.15, 'bandpass', 1400, 0.7, 0.028, t);
  playNoise(0.72, 1.05, 'bandpass', 900, 0.6, 0.022, t + 0.08);
  playNoise(0.48, 1.3, 'highpass', 2200, 0.5, 0.012, t + 0.16);
}
function crowdGasp() {
  if (!AC) return;
  const t = AC.currentTime;
  playNoise(0.22, 1.6, 'bandpass', 680, 0.9, 0.03, t);
  playNoise(0.18, 1.8, 'lowpass', 420, 0.7, 0.02, t + 0.04);
}
function pocketThud() {
  if (!AC) return;
  const t = AC.currentTime;
  playNoise(0.045, 2.2, 'lowpass', 420, 0.8, 0.07, t);
  const leather = AC.createOscillator();
  leather.type = 'sine';
  leather.frequency.setValueAtTime(118, t);
  leather.frequency.exponentialRampToValueAtTime(46, t + 0.12);
  const lg = AC.createGain();
  lg.gain.setValueAtTime(0.0001, t);
  lg.gain.exponentialRampToValueAtTime(0.12, t + 0.008);
  lg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  leather.connect(lg).connect(AC.destination);
  leather.start(t);
  leather.stop(t + 0.16);
  const rattleAt = t + 0.09;
  playNoise(0.05, 1.6, 'bandpass', 260, 1.4, 0.04, rattleAt);
  const drop = AC.createOscillator();
  drop.type = 'triangle';
  drop.frequency.setValueAtTime(86, rattleAt);
  drop.frequency.exponentialRampToValueAtTime(34, rattleAt + 0.11);
  const dg = AC.createGain();
  dg.gain.setValueAtTime(0.0001, rattleAt);
  dg.gain.exponentialRampToValueAtTime(0.07, rattleAt + 0.008);
  dg.gain.exponentialRampToValueAtTime(0.0001, rattleAt + 0.13);
  drop.connect(dg).connect(AC.destination);
  drop.start(rattleAt);
  drop.stop(rattleAt + 0.15);
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x140c0e, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x140c0e);
scene.fog = new THREE.Fog(0x140c0e, 22, 42);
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
  if (typeof pockets !== 'undefined') {
    g.globalCompositeOperation = 'destination-out';
    pockets.forEach((p) => {
      const [sx, sy] = toXY(p.x, p.z);
      const rx = ((p.wellR + 0.014) / TABLE_W) * w;
      const ry = ((p.wellR + 0.014) / TABLE_L) * h;
      g.beginPath();
      g.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    });
    g.globalCompositeOperation = 'source-over';
  }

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
  map: woodMap, color: 0x3a2218, roughness: 0.48, metalness: 0.04,
  clearcoat: 0.22, clearcoatRoughness: 0.38,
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
  transparent: true, alphaTest: 0.42,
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
  clothMat.transparent = true;
  clothMat.alphaTest = 0.42;
}

const CORNER_GAP = 0.46;
const MIDDLE_GAP = 0.34;
const wellMat = new THREE.MeshBasicMaterial({ color: 0x020101, side: THREE.DoubleSide });
const stitchMat = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.7, metalness: 0.04 });
const pocketBrass = brassMat.clone();
pocketBrass.roughness = 0.46;
pocketBrass.metalness = 0.82;
pocketBrass.envMapIntensity = 0.72;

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

const pockets = [
  { x: -HALF_W, z: -HALF_L, jaw: 0.54, drop: 0.255, corner: true, wellR: 0.228 },
  { x: HALF_W, z: -HALF_L, jaw: 0.54, drop: 0.255, corner: true, wellR: 0.228 },
  { x: -HALF_W, z: HALF_L, jaw: 0.54, drop: 0.255, corner: true, wellR: 0.228 },
  { x: HALF_W, z: HALF_L, jaw: 0.54, drop: 0.255, corner: true, wellR: 0.228 },
  { x: -HALF_W, z: 0, jaw: 0.40, drop: 0.198, corner: false, wellR: 0.188 },
  { x: HALF_W, z: 0, jaw: 0.40, drop: 0.198, corner: false, wellR: 0.188 },
];

const cloth = new THREE.Mesh(new THREE.PlaneGeometry(TABLE_W, TABLE_L), clothMat);
cloth.rotation.x = -Math.PI / 2;
cloth.position.y = 0.004;
cloth.receiveShadow = true;
scene.add(cloth);

function addWoodSeg(x, z, sx, sz) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.22, sz), woodDark);
  rail.position.set(x, 0.15, z);
  rail.castShadow = true;
  rail.receiveShadow = true;
  scene.add(rail);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.98, 0.03, sz * 0.98), woodDark);
  cap.position.set(x, 0.28, z);
  scene.add(cap);
  return rail;
}
function addCushionSeg(x, z, sx, sz) {
  const cush = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.092, sz), cushionMat);
  cush.position.set(x, 0.118, z);
  cush.castShadow = true;
  cush.receiveShadow = true;
  scene.add(cush);
  const alongX = sx >= sz;
  const noseLen = Math.max(0.08, (alongX ? sx : sz) - 0.02);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, noseLen, 12), cushionMat);
  if (alongX) nose.rotation.z = Math.PI / 2;
  else nose.rotation.x = Math.PI / 2;
  const inwardX = alongX ? 0 : (x > 0 ? -sz * 0.42 : sz * 0.42);
  const inwardZ = alongX ? (z > 0 ? -sx * 0.0 : 0) : 0;
  if (alongX) {
    nose.position.set(x, 0.108, z + (z > 0 ? -sz * 0.42 : sz * 0.42));
  } else {
    nose.position.set(x + (x > 0 ? -sx * 0.42 : sx * 0.42), 0.108, z);
  }
  scene.add(nose);
  return cush;
}

const longSpan = HALF_L - CORNER_GAP - MIDDLE_GAP;
const longMid = (CORNER_GAP + HALF_L - MIDDLE_GAP) * 0.5;
const endSpan = TABLE_W - CORNER_GAP * 2;
addWoodSeg(0, -HALF_L - 0.22, endSpan + 0.08, 0.36);
addWoodSeg(0, HALF_L + 0.22, endSpan + 0.08, 0.36);
addWoodSeg(-HALF_W - 0.22, -longMid, 0.36, longSpan);
addWoodSeg(-HALF_W - 0.22, longMid, 0.36, longSpan);
addWoodSeg(HALF_W + 0.22, -longMid, 0.36, longSpan);
addWoodSeg(HALF_W + 0.22, longMid, 0.36, longSpan);

addCushionSeg(0, -HALF_L + 0.055, endSpan - 0.04, 0.11);
addCushionSeg(0, HALF_L - 0.055, endSpan - 0.04, 0.11);
addCushionSeg(-HALF_W + 0.055, -longMid, 0.11, longSpan - 0.02);
addCushionSeg(-HALF_W + 0.055, longMid, 0.11, longSpan - 0.02);
addCushionSeg(HALF_W - 0.055, -longMid, 0.11, longSpan - 0.02);
addCushionSeg(HALF_W - 0.055, longMid, 0.11, longSpan - 0.02);

const baulk = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W - 0.12, 0.003, 0.016), cream);
baulk.position.set(0, 0.01, BAULK_Z);
scene.add(baulk);
const dMark = new THREE.Mesh(new THREE.TorusGeometry(D_R, 0.009, 6, 48, Math.PI), cream);
dMark.rotation.x = Math.PI / 2;
dMark.position.set(0, 0.01, BAULK_Z);
scene.add(dMark);

const knuckles = [];
function addJaw(x, z, yaw) {
  const jaw = new THREE.Mesh(
    new THREE.TorusGeometry(0.072, 0.028, 10, 16, Math.PI * 0.78),
    cushionMat
  );
  jaw.rotation.x = Math.PI / 2;
  jaw.rotation.z = yaw;
  jaw.position.set(x, 0.112, z);
  jaw.castShadow = true;
  scene.add(jaw);
  const k = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 12), cushionMat);
  k.position.set(x, 0.10, z);
  k.castShadow = true;
  scene.add(k);
  knuckles.push({ x, z, r: 0.056 });
}

pockets.forEach((p) => {
  const plate = new THREE.Mesh(
    new THREE.RingGeometry(p.wellR + 0.004, p.wellR + (p.corner ? 0.078 : 0.066), 36),
    pocketBrass
  );
  plate.rotation.x = -Math.PI / 2;
  plate.position.set(p.x, 0.026, p.z);
  plate.castShadow = true;
  plate.receiveShadow = true;
  scene.add(plate);
  const plateLip = new THREE.Mesh(
    new THREE.CylinderGeometry(p.wellR + (p.corner ? 0.078 : 0.066), p.wellR + (p.corner ? 0.078 : 0.066), 0.012, 36, 1, true),
    pocketBrass
  );
  plateLip.position.set(p.x, 0.02, p.z);
  scene.add(plateLip);

  const well = new THREE.Mesh(
    new THREE.CylinderGeometry(p.wellR * 0.98, p.wellR * 0.72, 0.58, 28),
    wellMat
  );
  well.position.set(p.x, -0.24, p.z);
  scene.add(well);
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(p.wellR + 0.004, 28), wellMat);
  mouth.rotation.x = -Math.PI / 2;
  mouth.position.set(p.x, 0.012, p.z);
  scene.add(mouth);
  const cavity = new THREE.Mesh(
    new THREE.CylinderGeometry(p.wellR + 0.02, p.wellR + 0.01, 0.22, 24, 1, true),
    wellMat
  );
  cavity.position.set(p.x, -0.04, p.z);
  scene.add(cavity);

  const liner = new THREE.Mesh(
    new THREE.CylinderGeometry(p.wellR + 0.018, p.wellR + 0.01, 0.16, 28, 1, true),
    leatherMat
  );
  liner.position.set(p.x, -0.04, p.z);
  scene.add(liner);
  const leatherRing = new THREE.Mesh(
    new THREE.RingGeometry(p.wellR + 0.002, p.wellR + 0.02, 32),
    leatherMat
  );
  leatherRing.rotation.x = -Math.PI / 2;
  leatherRing.position.set(p.x, 0.02, p.z);
  scene.add(leatherRing);
  const stitch = new THREE.Mesh(
    new THREE.RingGeometry(p.wellR + 0.018, p.wellR + 0.026, 32),
    stitchMat
  );
  stitch.rotation.x = -Math.PI / 2;
  stitch.position.set(p.x, 0.022, p.z);
  scene.add(stitch);

  if (p.corner) {
    const sx = Math.sign(p.x);
    const sz = Math.sign(p.z);
    addJaw(p.x - sx * CORNER_GAP, p.z - sz * 0.02, sx > 0 ? Math.PI * 0.15 : Math.PI * 0.85);
    addJaw(p.x - sx * 0.02, p.z - sz * CORNER_GAP, sz > 0 ? -Math.PI * 0.35 : Math.PI * 0.35);
  } else {
    const sx = Math.sign(p.x);
    addJaw(p.x - sx * 0.02, p.z - MIDDLE_GAP, sx > 0 ? Math.PI * 0.55 : Math.PI * 0.45);
    addJaw(p.x - sx * 0.02, p.z + MIDDLE_GAP, sx > 0 ? -Math.PI * 0.55 : -Math.PI * 0.45);
  }
});

const posRing = new THREE.Mesh(
  new THREE.RingGeometry(0.28, 0.36, 40),
  new THREE.MeshBasicMaterial({ color: 0xe0b56a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false })
);
posRing.rotation.x = -Math.PI / 2;
posRing.position.y = 0.014;
posRing.visible = false;
scene.add(posRing);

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
const cueTip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.02, 14), new THREE.MeshStandardMaterial({ color: 0x3a78c4, roughness: 0.42, metalness: 0.04 }));
const cueFerrule = new THREE.Mesh(
  new THREE.CylinderGeometry(0.018, 0.018, 0.034, 14),
  brassMat.clone()
);
const cueShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.018, 1.18, 18), new THREE.MeshPhysicalMaterial({ color: 0xe8d2a8, roughness: 0.2, metalness: 0.05, clearcoat: 0.88, clearcoatRoughness: 0.1 }));
const cueSplice = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.046, 0.08, 18), new THREE.MeshPhysicalMaterial({ color: 0xc4a46a, roughness: 0.2, metalness: 0.42, clearcoat: 0.74, clearcoatRoughness: 0.12 }));
const cueButt = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.050, 0.72, 18), new THREE.MeshPhysicalMaterial({ color: 0x1a120e, roughness: 0.18, metalness: 0.1, clearcoat: 0.9, clearcoatRoughness: 0.08 }));
const cueOutline = new THREE.Mesh(
  new THREE.CylinderGeometry(0.048, 0.024, 1.68, 16),
  new THREE.MeshBasicMaterial({ color: 0x1a140e, transparent: true, opacity: 0.14, depthWrite: false })
);
cueButt.rotation.x = Math.PI / 2;
cueSplice.rotation.x = Math.PI / 2;
cueShaft.rotation.x = Math.PI / 2;
cueFerrule.rotation.x = Math.PI / 2;
cueTip.rotation.x = Math.PI / 2;
cueOutline.rotation.x = Math.PI / 2;
cueTip.position.z = -0.01;
cueFerrule.position.z = 0.017;
cueShaft.position.z = 0.624;
cueSplice.position.z = 1.254;
cueButt.position.z = 1.654;
cueOutline.position.z = 1.10;
cueGroup.rotation.order = 'YXZ';
cueGroup.add(cueOutline, cueButt, cueSplice, cueShaft, cueFerrule, cueTip);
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
  variant: 'A',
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
  camPitch: 0.72,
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
  heat: 1,
  shotClock: 15,
  clockTickAt: 0,
  posZone: null,
  nextColorDouble: false,
  slowMo: 0,
  jawRattle: false,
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
  b.dropping = false;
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
    dropping: false, dropT: 0, dropPocket: null, travel: 0, startX: x, startZ: z,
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
function variantFlags() {
  return {
    thrill: state.variant === 'A' || state.variant === 'B',
    slow: state.variant === 'B',
    pure: state.variant === 'C',
  };
}
function variantNote() {
  if (state.variant === 'B') return 'SHOOT-OUT + SLOW-MO';
  if (state.variant === 'C') return 'PURE CHAMPIONSHIP';
  return 'SHOOT-OUT THRILL';
}
function syncVariantButtons() {
  document.querySelectorAll('[data-variant]').forEach((b) => b.classList.toggle('on', b.dataset.variant === state.variant));
  const note = document.getElementById('variantnote');
  if (note) note.textContent = variantNote();
  document.body.classList.toggle('thrill', variantFlags().thrill);
}
function hud() {
  document.getElementById('badge').textContent = 'VB7 · ' + state.variant;
  document.getElementById('score').textContent = String(Math.round(state.score));
  document.getElementById('breakscore').textContent = String(Math.round(state.breakScore));
  const heat = document.getElementById('heat');
  if (heat) heat.textContent = 'HEAT x' + state.heat;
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
  const clock = document.getElementById('shotclock');
  if (clock) {
    const showClock = variantFlags().thrill && state.started && state.turn === 'PLAYER' && !moving() && !state.shotLive;
    clock.style.display = showClock ? 'block' : 'none';
    const frac = Math.max(0, state.shotClock / 15);
    document.getElementById('clockfill').style.width = Math.round(frac * 100) + '%';
    document.getElementById('clocktxt').textContent = String(Math.ceil(Math.max(0, state.shotClock)));
  }
  layoutButt();
}
function syncSpinButtons() {
  document.querySelectorAll('[data-spin]').forEach((b) => b.classList.toggle('on', b.dataset.spin === state.spin));
}

function living() { return balls.filter((b) => b.live && !b.dropping); }
function speedOf(b) { return Math.hypot(b.vx, b.vz); }
function moving() { return living().some((b) => speedOf(b) > STOP_SPEED); }
function cueBall() { return balls.find((b) => b.cue && b.live); }
function ballById(id) { return balls.find((b) => b.id === id); }
function pendingAny() { return balls.some((b) => b.pending || b.dropping); }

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
  state.heat = 1;
  state.shotClock = 15;
  state.posZone = null;
  state.nextColorDouble = false;
  state.slowMo = 0;
  posRing.visible = false;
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
  for (const b of balls) {
    b.banked = false;
    b.travel = 0;
    b.startX = b.x;
    b.startZ = b.z;
  }
  cueThock(power);
  state.cueFade = 0.28;
  state.jawRattle = false;
  hidePosZone();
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

function hidePosZone() {
  state.posZone = null;
  posRing.visible = false;
  posRing.material.opacity = 0;
}
function showPosZone() {
  if (!variantFlags().thrill) { hidePosZone(); return; }
  const color = balls.find((x) => x.live && !x.dropping && isLegal(x) && x.kind === 'color')
    || balls.find((x) => x.live && !x.dropping && x.kind === 'color');
  if (!color) { hidePosZone(); return; }
  let best = pockets[0];
  let bestD = 1e9;
  for (const p of pockets) {
    const d = Math.hypot(p.x - color.x, p.z - color.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  const dx = color.x - best.x;
  const dz = color.z - best.z;
  const len = Math.hypot(dx, dz) || 1;
  let zx = color.x + (dx / len) * 1.35;
  let zz = color.z + (dz / len) * 1.35;
  zx = THREE.MathUtils.clamp(zx, -HALF_W + 0.55, HALF_W - 0.55);
  zz = THREE.MathUtils.clamp(zz, -HALF_L + 0.55, HALF_L - 0.55);
  state.posZone = { x: zx, z: zz, r: 0.34 };
  posRing.position.set(zx, 0.014, zz);
  posRing.visible = true;
  posRing.material.opacity = 0.42;
}
function callout(text) {
  setBanner(text);
  setTimeout(() => { if (state.message === text) setBanner(''); }, 900);
}
function pocketBall(b) {
  if (!b.live || b.dropping) return;
  const n = nearestPocket(b);
  b.dropping = true;
  b.dropT = 0;
  b.dropPocket = n.p;
  b.vx *= 0.12;
  b.vz *= 0.12;
  pocketThud();
  const cpuShot = modeFlags().duel && state.turn === 'CPU';
  const thrill = variantFlags().thrill && !cpuShot;
  if (b.cue) {
    state.shotFoul = true;
    const token = ++b.token;
    b.pending = true;
    setTimeout(() => {
      b.pending = false;
      if (b.token === token) revive(b, respotCue);
    }, 620);
    return;
  }
  if (isLegal(b)) {
    let mult = cpuShot ? 1 : bankMult();
    if (thrill) mult *= Math.max(1, state.heat);
    if (thrill && state.nextColorDouble && b.kind === 'color') {
      mult *= 2;
      state.nextColorDouble = false;
    }
    const pts = b.value * mult;
    const longPot = (b.travel || Math.hypot(b.x - (b.startX || b.x), b.z - (b.startZ || b.z))) > 2.35;
    const cushionDouble = !!b.banked || state.bankHits > 0;
    if (cpuShot) state.cpuScore += pts;
    else {
      state.score += pts;
      state.breakScore += pts;
      state.mult = mult;
    }
    state.shotLegal = true;
    if (thrill) {
      state.heat += 1;
      state.shotClock = 15;
      heatChime(state.heat);
      if (longPot) callout('LONG POT!');
      else if (cushionDouble) callout('CUSHION DOUBLE!');
      else if (state.heat >= 5 || state.breakScore >= 15) callout('HOT BREAK!');
      if (longPot || b.kind === 'color' || state.breakScore >= 15) crowdApplause();
      if (b.kind === 'red') showPosZone();
      else hidePosZone();
    }
    if (b.kind === 'red') state.on = 'COLOR';
    else if (redsLeft()) {
      state.on = 'RED';
      b.pending = true;
      const token = ++b.token;
      setTimeout(() => {
        b.pending = false;
        if (b.token === token) revive(b, respotHome);
      }, 560);
    } else state.on = 'COLOR';
    if (!cpuShot && modeFlags().flow) state.momentum = Math.min(1, state.momentum + 0.2);
    if (!cpuShot && bankMult() > 1 && !thrill) {
      setBanner(bankMult() + '× BANK');
      railThump(0.9);
      setTimeout(() => { if (state.message === bankMult() + '× BANK') setBanner(''); }, 800);
    }
  } else {
    state.shotFoul = true;
    if (b.kind !== 'red') {
      b.pending = true;
      const token = ++b.token;
      setTimeout(() => {
        b.pending = false;
        if (b.token === token) revive(b, respotHome);
      }, 560);
    }
  }
  afterRemoval();
}

function updateDrops(dt) {
  for (const b of balls) {
    if (!b.dropping) continue;
    b.dropT += dt;
    const p = b.dropPocket || nearestPocket(b).p;
    b.x += (p.x - b.x) * Math.min(1, dt * 9);
    b.z += (p.z - b.z) * Math.min(1, dt * 9);
    if (b.dropT >= 0.48) hideBall(b);
  }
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
    const ax = -A_SLIDE * (slip.x / slipSp);
    const az = -A_SLIDE * (slip.z / slipSp);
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
  if (n.d >= n.p.drop) return false;
  const speed = speedOf(b);
  if (speed > 0.08) {
    const toX = n.p.x - b.x;
    const toZ = n.p.z - b.z;
    const align = (b.vx * toX + b.vz * toZ) / (speed * Math.max(n.d, 0.001));
    if (align < 0.42 && n.d > n.p.drop * 0.55) return false;
  }
  pocketBall(b);
  return true;
}

function hitKnuckles(b) {
  for (const k of knuckles) {
    const dx = b.x - k.x;
    const dz = b.z - k.z;
    const dist = Math.hypot(dx, dz) || 0.0001;
    const min = R + k.r * 0.58;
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
        if (variantFlags().thrill) {
          const near = nearestPocket(b);
          if (near.d < near.p.jaw) state.jawRattle = true;
        }
      }
    }
  }
}

function pocketMouth(b) {
  for (const p of pockets) {
    if (p.corner) {
      const open = CORNER_GAP - R * 0.35;
      if (Math.abs(b.x - p.x) < open && Math.abs(b.z - p.z) < open) return p;
    } else if (Math.sign(b.x || p.x) === Math.sign(p.x)
      && Math.abs(b.x) > HALF_W - 0.30
      && Math.abs(b.z - p.z) < MIDDLE_GAP - R * 0.2) {
      return p;
    }
  }
  return null;
}
function bounceRail(b, axis, sign, limit) {
  if (axis === 'x') {
    b.x = sign * limit;
    b.vx = -Math.abs(b.vx) * E_RAIL * sign;
    b.vz += b.wy * R * 0.18 * sign;
  } else {
    b.z = sign * limit;
    b.vz = -Math.abs(b.vz) * E_RAIL * sign;
    b.vx -= b.wy * R * 0.18 * sign;
  }
  b.wy *= 0.72;
}
function hitRails(b) {
  const mouth = pocketMouth(b);
  const lx = limX();
  const lz = limZ();
  let hit = false;
  let impact = 0;
  if (!mouth) {
    if (b.x > lx) { impact = Math.max(impact, Math.abs(b.vx)); bounceRail(b, 'x', 1, lx); hit = true; }
    if (b.x < -lx) { impact = Math.max(impact, Math.abs(b.vx)); bounceRail(b, 'x', -1, lx); hit = true; }
    if (b.z < -lz) { impact = Math.max(impact, Math.abs(b.vz)); bounceRail(b, 'z', -1, lz); hit = true; }
    if (b.z > lz) { impact = Math.max(impact, Math.abs(b.vz)); bounceRail(b, 'z', 1, lz); hit = true; }
  } else {
    const n = nearestPocket(b);
    if (n.d >= n.p.drop) {
      const outerX = HALF_W - R * 0.15;
      const outerZ = HALF_L - R * 0.15;
      if (mouth.corner) {
        if (Math.sign(b.x) === Math.sign(mouth.x) && Math.abs(b.x) > outerX && Math.abs(b.z - mouth.z) >= CORNER_GAP - R * 0.35) {
          impact = Math.max(impact, Math.abs(b.vx));
          bounceRail(b, 'x', Math.sign(mouth.x), lx);
          hit = true;
        }
        if (Math.sign(b.z) === Math.sign(mouth.z) && Math.abs(b.z) > outerZ && Math.abs(b.x - mouth.x) >= CORNER_GAP - R * 0.35) {
          impact = Math.max(impact, Math.abs(b.vz));
          bounceRail(b, 'z', Math.sign(mouth.z), lz);
          hit = true;
        }
      } else {
        if (b.z > lz) { impact = Math.max(impact, Math.abs(b.vz)); bounceRail(b, 'z', 1, lz); hit = true; }
        if (b.z < -lz) { impact = Math.max(impact, Math.abs(b.vz)); bounceRail(b, 'z', -1, lz); hit = true; }
      }
      const escapeX = HALF_W + 0.01;
      const escapeZ = HALF_L + 0.01;
      if (b.x > escapeX) { b.x = escapeX; b.vx = -Math.abs(b.vx) * E_RAIL; hit = true; }
      if (b.x < -escapeX) { b.x = -escapeX; b.vx = Math.abs(b.vx) * E_RAIL; hit = true; }
      if (b.z > escapeZ) { b.z = escapeZ; b.vz = -Math.abs(b.vz) * E_RAIL; hit = true; }
      if (b.z < -escapeZ) { b.z = -escapeZ; b.vz = Math.abs(b.vz) * E_RAIL; hit = true; }
    }
  }
  if (!mouth) {
    if (b.x > lx) { b.x = lx; hit = true; }
    if (b.x < -lx) { b.x = -lx; hit = true; }
    if (b.z > lz) { b.z = lz; hit = true; }
    if (b.z < -lz) { b.z = -lz; hit = true; }
  }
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
    b.travel = (b.travel || 0) + Math.hypot(b.vx, b.vz) * h;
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
    state.heat = 1;
    state.nextColorDouble = false;
    hidePosZone();
    if (variantFlags().thrill && state.jawRattle) crowdGasp();
    state.on = redsLeft() ? 'RED' : 'COLOR';
  } else if (variantFlags().thrill && state.turn === 'PLAYER' && state.posZone) {
    const cue = cueBall();
    if (cue && Math.hypot(cue.x - state.posZone.x, cue.z - state.posZone.z) <= state.posZone.r) {
      state.nextColorDouble = true;
      callout('PERFECT POSITION!');
    }
  }
  state.shotClock = 15;
  state.jawRattle = false;
  state.slowMo = 0;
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
  const tipLocalZ = -0.01;
  const groupY = R + tipLocalZ * Math.sin(CUE_PITCH);
  cueGroup.position.set(cue.x - dirx * back, groupY, cue.z - dirz * back);
  cueGroup.rotation.order = 'YXZ';
  cueGroup.rotation.set(CUE_PITCH, Math.atan2(-dirx, -dirz), 0);
  cueGroup.updateMatrixWorld(true);
  cueGroup.traverse((obj) => {
    if (!obj.material) return;
    if (obj === cueOutline) {
      obj.material.transparent = true;
      obj.material.opacity = 0.14 * opacity;
      obj.material.depthWrite = false;
      return;
    }
    obj.material.transparent = opacity < 0.99;
    obj.material.opacity = opacity;
  });
}

const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();
function syncMeshes(dt) {
  for (const b of balls) {
    const showing = b.live || b.dropping;
    b.mesh.visible = showing;
    b.shadow.visible = b.live && !b.dropping;
    if (!showing) {
      if (b.halo) b.halo.visible = false;
      continue;
    }
    const dropY = b.dropping ? R - Math.min(0.42, b.dropT * 0.92) : R;
    b.mesh.position.set(b.x, dropY, b.z);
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
    return { x: 0, y: portrait ? 16.4 : 15.2, z: 0.55, lx: 0, ly: 0, lz: 0, fov: portrait ? 38 : 34 };
  }
  if (state.camMode === '3D' && !cpuCam && !watching) {
    const elev = THREE.MathUtils.clamp(state.camPitch, 0, 1);
    const y = 6.2 + elev * 3.6;
    const pull = 9.1 + elev * 1.2;
    const lx = cue ? cue.x * 0.18 : 0;
    const lz = cue ? cue.z * 0.38 : -0.2;
    return { x: portrait ? pull * 0.62 : pull * 0.70, y, z: portrait ? pull * 0.96 : pull * 0.90, lx, ly: 0.1, lz, fov: portrait ? 44 : 38 };
  }
  if ((state.camMode === 'CUE' || cpuCam) && cue && !watching) {
    const dirx = Math.sin(state.aim);
    const dirz = -Math.cos(state.aim);
    const pitch = THREE.MathUtils.clamp(state.camPitch, 0, 1);
    const dist = portrait ? 2.28 + pitch * 0.18 : 2.36 + pitch * 0.16;
    const eyeY = 1.05 + pitch * 0.20 + Math.max(0, pitch - 0.45) * 3.4;
    const lookAhead = 3.4;
    return {
      x: cue.x - dirx * dist,
      y: eyeY,
      z: cue.z - dirz * dist,
      lx: cue.x + dirx * lookAhead,
      ly: 0.08 + pitch * 0.04,
      lz: cue.z + dirz * lookAhead,
      fov: portrait ? 48 : 42,
    };
  }
  if (watching || state.camMode === '3D' || cpuCam) {
    return { x: portrait ? 4.8 : 5.8, y: 8.4, z: portrait ? 7.6 : 7.2, lx: 0, ly: 0.05, lz: -0.15, fov: portrait ? 40 : 36 };
  }
  return { x: 0, y: 16.5, z: 0.55, lx: 0, ly: 0, lz: 0, fov: 34 };
}

function cameraBasis() {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  return { upY: up.y, rightY: right.y };
}
function cueTipWorld() {
  const tip = new THREE.Vector3(0, 0, -0.01);
  cueGroup.localToWorld(tip);
  return tip;
}

function updateCamera(dt) {
  const want = desiredCamera();
  const watching = moving() || state.striking || state.shotLive;
  const snap = !watching;
  const k = snap ? 1 : 1 - Math.exp(-dt * 7.2);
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
  camera.up.set(0, 1, 0);
  camera.updateProjectionMatrix();
}

function sync() {
  const cue = cueBall();
  Object.assign(play, {
    ready: true,
    mode: state.mode,
    variant: state.variant,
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
    heat: state.heat,
    shotClock: state.shotClock,
    slowMo: state.slowMo,
    pocketsOpen: 6,
    aimOpacity: aimRibbon.material.opacity,
    ghostOpacity: ghost.material.opacity,
    previewOpacity: previewRibbon.visible ? previewRibbon.material.opacity : 0,
    camX: camera.position.x,
    camY: camera.position.y,
    camZ: camera.position.z,
    camFov: camera.fov,
    camPitch: state.camPitch,
    camUpY: cameraBasis().upY,
    camRightY: cameraBasis().rightY,
    cueVisible: cueGroup.visible,
    cueTipX: cueTipWorld().x,
    cueTipY: cueTipWorld().y,
    cueTipZ: cueTipWorld().z,
    muRoll: MU_ROLL,
    aRoll: A_ROLL,
    aSlide: A_SLIDE,
    eRail: E_RAIL,
    three: play.three || '',
    err: play.err || '',
  });
}

function resize() {
  const w = Math.max(1, window.innerWidth || 390);
  const h = Math.max(1, window.innerHeight || 844);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.4));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.up.set(0, 1, 0);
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

const pointer = { down: false, x: 0, y: 0, t: 0 };
function canAim() {
  return !moving() && !state.striking && !(modeFlags().duel && state.turn === 'CPU') && !state.modesOpen && !state.styleOpen;
}
function onAimDown(x, y) {
  audio();
  if (!canAim()) return;
  pointer.down = true;
  pointer.x = x;
  pointer.y = y;
  pointer.t = performance.now();
}
function onAimMove(x, y) {
  if (!pointer.down || !canAim()) return;
  const now = performance.now();
  const dt = Math.min(0.05, (now - pointer.t) / 1000);
  const dx = x - pointer.x;
  const dy = y - pointer.y;
  state.aim += aimFromDrag(dx, dt);
  if (state.camMode === 'CUE' || state.camMode === '3D') {
    state.camPitch = THREE.MathUtils.clamp(state.camPitch - dy * 0.0024, 0, 1);
  }
  pointer.x = x;
  pointer.y = y;
  pointer.t = now;
}
function onAimUp() { pointer.down = false; }
canvas.addEventListener('pointerdown', (e) => {
  if (e.target !== canvas) return;
  canvas.setPointerCapture(e.pointerId);
  onAimDown(e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', (e) => onAimMove(e.clientX, e.clientY));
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
  if (state.camMode === 'CUE') state.camPitch = 0.72;
  if (state.camMode === '3D') state.camPitch = 0.58;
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
    setBanner('VB7 · ' + state.variant);
    setTimeout(() => { if (state.message === 'VB7 · ' + state.variant) setBanner(''); }, 700);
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
    b.x = 8.4 + (i % 4) * 0.4;
    b.z = 8.4 + Math.floor(i / 4) * 0.4;
    i++;
  }
}

function applyVariant(id) {
  if (id !== 'A' && id !== 'B' && id !== 'C') return;
  state.variant = id;
  if (!variantFlags().thrill) {
    hidePosZone();
    state.nextColorDouble = false;
    state.slowMo = 0;
  }
  syncVariantButtons();
  hud();
  resize();
  updateCamera(1);
  sync();
}
document.querySelectorAll('[data-variant]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio();
    applyVariant(btn.dataset.variant);
  });
});

function wantSlowMo() {
  if (!variantFlags().slow || !state.shotLive) return false;
  for (const b of balls) {
    if (b.dropping) return true;
    if (!b.live) continue;
    const n = nearestPocket(b);
    const sp = speedOf(b);
    if (n.d > 0.92 || sp < 0.12) continue;
    const toX = n.p.x - b.x;
    const toZ = n.p.z - b.z;
    const align = (b.vx * toX + b.vz * toZ) / (sp * Math.max(n.d, 0.001));
    if (align < 0.62) continue;
    const longPot = (b.travel || 0) > 2.2;
    const highColor = b.kind === 'color' && b.value >= 5;
    if (longPot || b.banked || highColor) return true;
  }
  return false;
}

function tickShotClock(dt) {
  if (!variantFlags().thrill || !state.started) return;
  if (state.turn !== 'PLAYER' || moving() || state.shotLive || state.striking || pendingAny()) return;
  if (state.modesOpen || state.styleOpen) return;
  state.shotClock -= dt;
  if (state.shotClock <= 5 && state.shotClock > 0) {
    const mark = Math.ceil(state.shotClock);
    if (mark !== state.clockTickAt) {
      state.clockTickAt = mark;
      clockTick();
    }
  }
  if (state.shotClock <= 0) {
    state.shotClock = 15;
    state.breakScore = 0;
    state.heat = 1;
    hidePosZone();
    callout('TIME');
    if (modeFlags().duel) {
      state.turn = 'CPU';
      state.cpuPhase = 'think';
      state.cpuT = 0.55;
      state.cpuFraming = true;
    }
  }
}

window.__VB7 = {
  setVariant(id) {
    applyVariant(id);
    return { ...play };
  },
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
    updateCueMesh(0);
    updateCamera(1);
    sync();
    return { ...play };
  },
  setCam(mode) {
    state.camMode = mode;
    if (mode === 'CUE') state.camPitch = 0.72;
    if (mode === '3D') state.camPitch = 0.58;
    hud();
    updateCamera(1);
    sync();
    return { ...play };
  },
  setPitch(pitch) {
    state.camPitch = THREE.MathUtils.clamp(pitch, 0, 1);
    updateCamera(1);
    sync();
    return { ...play };
  },
  cameraCheck() {
    updateCueMesh(0);
    updateCamera(1);
    cueGroup.updateMatrixWorld(true);
    sync();
    const basis = cameraBasis();
    const tip = cueTipWorld();
    const cue = cueBall();
    return {
      upY: basis.upY,
      rightY: basis.rightY,
      cueVisible: cueGroup.visible,
      tipX: tip.x,
      tipY: tip.y,
      tipZ: tip.z,
      cueX: cue ? cue.x : 0,
      cueZ: cue ? cue.z : 0,
      aim: state.aim,
    };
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
  previewShot(kind) {
    parkExcept(['cue', 'red-0']);
    if (kind === 'back') {
      placeNamed('cue', 0, -0.4);
      placeNamed('red-0', 0, -2.3);
      state.aim = Math.PI;
    } else {
      placeNamed('cue', 0, 1.15);
      placeNamed('red-0', 0, -1.35);
      state.aim = 0;
    }
    state.spin = 'STUN';
    state.shotLive = false;
    state.turn = 'PLAYER';
    state.camMode = kind === 'top' ? 'TOP' : kind === '3d' ? '3D' : 'CUE';
    if (state.camMode === 'CUE') state.camPitch = 0.72;
    if (state.camMode === '3D') state.camPitch = 0.58;
    updateCueMesh(0);
    updateCamera(1);
    hud();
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
window.__VB6 = window.__VB7;

applyClothMaps('emerald');
applyCueStyle('ash');

let last = performance.now();
function frame(now) {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    const slow = wantSlowMo();
    state.slowMo = slow ? 0.35 : 1;
    const dt = rawDt * state.slowMo;
    if (state.started) {
      if (state.striking) updateCueMesh(dt);
      if (!state.striking) stepPhysics(dt);
      updateDrops(dt);
      evaluateTurn();
      cpuThink(dt);
      tickShotClock(rawDt);
      if (modeFlags().flow && !moving()) state.momentum = Math.max(0.08, state.momentum - dt * 0.03);
      checkClearance();
    }
    predictAim();
    syncMeshes(dt);
    if (!state.striking) updateCueMesh(dt);
    hud();
    updateCamera(rawDt);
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
syncVariantButtons();
resetMode('A', false);
updateCamera(1);
requestAnimationFrame(frame);
