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
function bassBoom(strength) {
  if (!AC) return;
  const t = AC.currentTime;
  const s = strength || 1;
  const boom = AC.createOscillator();
  boom.type = 'sine';
  boom.frequency.setValueAtTime(78, t);
  boom.frequency.exponentialRampToValueAtTime(28, t + 0.34);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.18 * s, t + 0.016);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  boom.connect(g).connect(AC.destination);
  boom.start(t);
  boom.stop(t + 0.44);
  noise(70, 0.16, 0.04 * s);
}
function crackSound() {
  tone(620, 0.05, 0.04, 'triangle');
  tone(280, 0.09, 0.035, 'square');
  noise(1400, 0.08, 0.03);
  bassBoom(0.7);
}
function whoosh(progress) {
  if (!AC) return;
  tone(180 + progress * 420, 0.08, 0.02, 'sine');
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setClearColor(0x0b1024, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1024);
scene.fog = new THREE.Fog(0x0b1024, 18, 42);
const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 80);
scene.add(new THREE.HemisphereLight(0x8aa0c8, 0x1a1420, 1.05));
const key = new THREE.DirectionalLight(0xffd2a0, 1.35);
key.position.set(3, 9, 6);
scene.add(key);
const rim = new THREE.DirectionalLight(0x6ec8c0, 0.45);
rim.position.set(-5, 4, -3);
scene.add(rim);

const SURF_Y = 2.35;
const HALF_W = 4.35;
const HALF_L = 5.7;
const BALL_R = 0.28;

const surfaceGeo = new THREE.PlaneGeometry(HALF_W * 2, HALF_L * 2, 52, 68);
surfaceGeo.rotateX(-Math.PI / 2);
const surfaceMat = new THREE.MeshStandardMaterial({
  color: 0x1a3c48, roughness: 0.48, metalness: 0.22, vertexColors: true, flatShading: false,
  transparent: true, opacity: 0.92, depthWrite: true,
});
const surface = new THREE.Mesh(surfaceGeo, surfaceMat);
surface.position.y = SURF_Y;
scene.add(surface);
const colors = new Float32Array(surfaceGeo.attributes.position.count * 3);
surfaceGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

const contour = new THREE.LineSegments(
  new THREE.WireframeGeometry(surfaceGeo),
  new THREE.LineBasicMaterial({ color: 0x9ad4cc, transparent: true, opacity: 0.28 })
);
contour.position.y = SURF_Y + 0.015;
scene.add(contour);

const rails = [];
for (const spec of [
  { x: 0, z: -HALF_L, sx: HALF_W * 2 + 0.3, sz: 0.16 },
  { x: 0, z: HALF_L, sx: HALF_W * 2 + 0.3, sz: 0.16 },
  { x: -HALF_W, z: 0, sx: 0.16, sz: HALF_L * 2 },
  { x: HALF_W, z: 0, sx: 0.16, sz: HALF_L * 2 },
]) {
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(spec.sx, 0.28, spec.sz),
    new THREE.MeshStandardMaterial({ color: 0xc4a06a, emissive: 0x6a4a28, emissiveIntensity: 0.35, metalness: 0.45, roughness: 0.32 })
  );
  rail.position.set(spec.x, SURF_Y + 0.22, spec.z);
  scene.add(rail);
  rails.push(rail);
}

const pockets = [
  { x: -2.15, z: -2.35, phase: 0.2, color: 0xf0a060, depth: 0.95 },
  { x: 1.15, z: 0.85, phase: 2.1, color: 0xe07a78, depth: 0.9 },
  { x: -1.35, z: 2.45, phase: 4.0, color: 0xb48ad8, depth: 0.92 },
];
const pocketRings = pockets.map((p) => {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.98, 32),
    new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false, depthTest: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 3;
  scene.add(ring);
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.86, 28),
    new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, depthTest: false })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.renderOrder = 2;
  scene.add(glow);
  ring.userData.glow = glow;
  return ring;
});

const sun = new THREE.Group();
sun.position.set(0, -2.05, 4.15);
scene.add(sun);
const sunCore = new THREE.Mesh(
  new THREE.SphereGeometry(0.72, 28, 20),
  new THREE.MeshStandardMaterial({ color: 0xffb15a, emissive: 0xff8a32, emissiveIntensity: 1.35, roughness: 0.28, metalness: 0.2 })
);
sun.add(sunCore);
const sunHalo = new THREE.Mesh(
  new THREE.TorusGeometry(1.05, 0.045, 8, 36),
  new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0.75 })
);
sunHalo.rotation.x = Math.PI / 2.4;
sun.add(sunHalo);
const sunLight = new THREE.PointLight(0xffb15a, 2.4, 12);
sun.add(sunLight);

const shafts = pockets.map((p) => {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.34, 1, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.46, side: THREE.DoubleSide })
  );
  scene.add(mesh);
  return mesh;
});

const anvil = new THREE.Group();
scene.add(anvil);
const anvilRock = new THREE.Mesh(
  new THREE.DodecahedronGeometry(0.72, 0),
  new THREE.MeshStandardMaterial({ color: 0x3a3a42, roughness: 0.82, metalness: 0.18, emissive: 0x1a1820, emissiveIntensity: 0.25 })
);
anvilRock.scale.set(1.15, 0.78, 0.95);
anvil.add(anvilRock);
const anvilCap = new THREE.Mesh(
  new THREE.DodecahedronGeometry(0.38, 0),
  new THREE.MeshStandardMaterial({ color: 0x4a4650, roughness: 0.74, metalness: 0.2 })
);
anvilCap.position.set(0.18, 0.38, -0.08);
anvil.add(anvilCap);

const ball = new THREE.Mesh(
  new THREE.SphereGeometry(BALL_R, 24, 18),
  new THREE.MeshStandardMaterial({ color: 0xffc878, emissive: 0xff9a3c, emissiveIntensity: 1.05, metalness: 0.62, roughness: 0.22 })
);
scene.add(ball);
const ballLight = new THREE.PointLight(0xffb15a, 1.4, 6);
ball.add(ballLight);

const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1.05, 1.05, 1.05),
  new THREE.MeshPhysicalMaterial({
    color: 0x9ad8e0, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.15,
    emissive: 0x3a88a0, emissiveIntensity: 0.35, side: THREE.DoubleSide,
  })
);
cube.visible = false;
scene.add(cube);
const cubeEdges = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.08, 1.08, 1.08)),
  new THREE.LineBasicMaterial({ color: 0xf0d7a2, transparent: true, opacity: 0.85 })
);
cubeEdges.visible = false;
scene.add(cubeEdges);

const trail = [];
for (let i = 0; i < 12; i++) {
  const g = new THREE.Mesh(
    new THREE.SphereGeometry(0.12 - i * 0.006, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0 })
  );
  scene.add(g);
  trail.push(g);
}
const sparks = [];
const shards = [];

const state = {
  started: false, score: 0, streak: 1, phase: 'idle',
  x: 0.15, z: 3.55, vx: 0, vz: 0, hop: 0, hopV: 0,
  shaftT: 0, shaftFrom: new THREE.Vector3(), potIndex: 0,
  burstT: 0, crystal: false, cracked: false,
  tilt: false, ax: 0, az: 0, beta: 0, gamma: 0, baseBeta: 0, baseGamma: 0,
  needsCalibration: false, recenterPending: false, calibrated: false,
  dragX: 0, dragZ: 0, banner: '', time: 0,
  potted: false, sunHit: false, anvilHit: false,
};

function setBanner(text) {
  const el = document.getElementById('banner');
  state.banner = text || '';
  el.textContent = text || '';
  el.classList.toggle('show', !!text);
  if (text) setTimeout(() => { if (el.textContent === text) { el.classList.remove('show'); if (state.banner === text) state.banner = ''; } }, 1400);
}
function hud() {
  document.getElementById('score').textContent = String(Math.round(state.score));
  document.getElementById('streak').textContent = state.streak.toFixed(1) + 'x';
}
function tiltCurve(delta) {
  const mag = Math.abs(delta);
  if (mag <= 2.5) return 0;
  const t = Math.min(1, (mag - 2.5) / (24 - 2.5));
  return Math.sign(delta) * t;
}
function updateTilt(dt) {
  let targetX = 0;
  let targetZ = 0;
  if (state.tilt && state.calibrated) {
    targetX = tiltCurve(state.gamma - state.baseGamma) * 12.5;
    targetZ = tiltCurve(state.beta - state.baseBeta) * 9.5;
  } else {
    targetX = state.dragX;
    targetZ = state.dragZ;
  }
  const k = Math.min(1, dt * 10);
  state.ax += (targetX - state.ax) * k;
  state.az += (targetZ - state.az) * k;
}
function migratePockets(t) {
  pockets[0].x = -2.15 + Math.sin(t * 0.18 + pockets[0].phase) * 0.62;
  pockets[0].z = -2.35 + Math.cos(t * 0.14 + pockets[0].phase) * 0.55;
  pockets[1].x = 1.15 + Math.sin(t * 0.15 + pockets[1].phase) * 0.42;
  pockets[1].z = 0.85 + Math.cos(t * 0.17 + pockets[1].phase) * 0.4;
  pockets[2].x = -1.45 + Math.sin(t * 0.13 + pockets[2].phase) * 0.7;
  pockets[2].z = 2.35 + Math.cos(t * 0.16 + pockets[2].phase) * 0.48;
}
function waveHeight(x, z, t) {
  return 0.16 * Math.sin(x * 0.62 + t * 0.32)
    + 0.13 * Math.sin(z * 0.48 - t * 0.26)
    + 0.07 * Math.sin((x + z) * 0.34 + t * 0.18);
}
function bowlHeight(x, z) {
  let h = 0;
  for (const p of pockets) {
    const dx = x - p.x;
    const dz = z - p.z;
    h -= p.depth * Math.exp(-(dx * dx + dz * dz) / (2 * 0.72 * 0.72));
  }
  return h;
}
function heightAt(x, z, t) {
  return waveHeight(x, z, t) + bowlHeight(x, z);
}
function gradientAt(x, z, t) {
  const e = 0.08;
  return {
    x: (heightAt(x + e, z, t) - heightAt(x - e, z, t)) / (2 * e),
    z: (heightAt(x, z + e, t) - heightAt(x, z - e, t)) / (2 * e),
  };
}
function deformSurface(t) {
  const pos = surfaceGeo.attributes.position;
  const col = surfaceGeo.attributes.color;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z, t);
    pos.setY(i, h);
    const ridge = THREE.MathUtils.clamp((h + 0.35) / 0.9, 0, 1);
    let r = 0.10 + ridge * 0.08;
    let g = 0.22 + ridge * 0.16;
    let b = 0.28 + ridge * 0.12;
    for (const p of pockets) {
      const d = Math.hypot(x - p.x, z - p.z);
      const w = Math.max(0, 1 - d / 1.35);
      const c = new THREE.Color(p.color);
      r += (c.r - r) * w * 0.92;
      g += (c.g - g) * w * 0.92;
      b += (c.b - b) * w * 0.92;
    }
    col.setXYZ(i, r, g, b);
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
  surfaceGeo.computeVertexNormals();
  contour.geometry.dispose();
  contour.geometry = new THREE.WireframeGeometry(surfaceGeo);
}
function placeShafts() {
  shafts.forEach((mesh, i) => {
    const p = pockets[i];
    const top = new THREE.Vector3(p.x, SURF_Y + heightAt(p.x, p.z, state.time) - 0.05, p.z);
    const bot = sun.position.clone();
    const mid = top.clone().add(bot).multiplyScalar(0.5);
    const dir = bot.clone().sub(top);
    const len = dir.length();
    mesh.position.copy(mid);
    mesh.scale.set(1, len, 1);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    let lip = waveHeight(p.x, p.z, state.time);
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      lip = Math.max(lip, waveHeight(p.x + Math.cos(ang) * 1.15, p.z + Math.sin(ang) * 1.15, state.time));
    }
    const ringY = SURF_Y + lip + 0.58;
    pocketRings[i].position.set(p.x, ringY, p.z);
    pocketRings[i].userData.glow.position.set(p.x, ringY - 0.01, p.z);
  });
}
function placeAnvil() {
  const x = 2.15;
  const z = -2.35;
  anvil.position.set(x, SURF_Y + heightAt(x, z, state.time) + 0.42, z);
}
function spawnSparks(origin) {
  const palette = [0xf0c27a, 0xe08a72, 0x7fd4c8, 0xb48ad8, 0xe08ab0];
  for (let i = 0; i < 78; i++) {
    const color = palette[i % palette.length];
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11 + Math.random() * 0.08, 6, 5),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.98 })
    );
    mesh.position.copy(origin);
    scene.add(mesh);
    sparks.push({
      mesh, age: 0, life: 0.85 + Math.random() * 0.5,
      vel: new THREE.Vector3((Math.random() - 0.5) * 7.2, 2.2 + Math.random() * 4.6, (Math.random() - 0.5) * 6.4),
    });
  }
}
function spawnShards(origin) {
  for (let i = 0; i < 18; i++) {
    const mesh = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.2 + Math.random() * 0.12, 0),
      new THREE.MeshStandardMaterial({ color: 0xb7eef2, emissive: 0x4aa8b8, emissiveIntensity: 0.7, transparent: true, opacity: 0.92, roughness: 0.18 })
    );
    mesh.position.copy(origin);
    scene.add(mesh);
    shards.push({
      mesh, age: 0, life: 1.15,
      vel: new THREE.Vector3((Math.random() - 0.5) * 3.4, 2.2 + Math.random() * 2.4, 0.6 + Math.random() * 2.2),
    });
  }
}
function beginPot(index) {
  if (state.phase !== 'surface') return;
  const p = pockets[index];
  state.phase = 'shaft';
  state.shaftT = 0;
  state.potIndex = index;
  state.potted = true;
  state.shaftFrom.set(p.x, SURF_Y + heightAt(p.x, p.z, state.time) - 0.1, p.z);
  state.vx = 0;
  state.vz = 0;
  state.score += 100 * state.streak;
  setBanner('DIP POT');
  bassBoom(0.85);
  whoosh(0.2);
}
function strikeSun() {
  state.phase = 'burst';
  state.burstT = 0;
  state.sunHit = true;
  state.score += 160 * state.streak;
  setBanner('SUN STRIKE');
  bassBoom(1.45);
  spawnSparks(sun.position.clone());
}
function birthCrystal() {
  state.phase = 'crystal';
  state.crystal = true;
  state.cracked = false;
  state.x = -0.15;
  state.z = 1.15;
  state.vx = 0;
  state.vz = 0;
  cube.visible = true;
  cubeEdges.visible = true;
  setBanner('CRYSTAL SHELL');
}
function crackShell() {
  if (!state.crystal) return;
  state.crystal = false;
  state.cracked = true;
  state.anvilHit = true;
  state.phase = 'surface';
  state.streak = Math.min(4, state.streak + 0.5);
  state.score += 180 * state.streak;
  cube.visible = false;
  cubeEdges.visible = false;
  spawnShards(anvil.position.clone());
  setBanner('SHELL CRACKED');
  crackSound();
}
function begin() {
  if (state.started) return;
  state.started = true;
  state.phase = 'surface';
  document.body.classList.add('playing');
  setBanner('GUIDE THE DIP');
}
function tapPulse() {
  if (!state.started) return;
  audio();
  state.hopV = 2.4;
  const dir = Math.hypot(state.vx, state.vz) > 0.2 ? Math.atan2(state.vx, state.vz) : 0;
  state.vx += Math.sin(dir) * 1.1;
  state.vz += Math.cos(dir) * 1.1;
  tone(420, 0.05, 0.025, 'triangle');
  if (state.crystal && Math.hypot(state.x - anvil.position.x, state.z - anvil.position.z) < 1.35) crackShell();
}

function update(dt) {
  state.time += dt;
  updateTilt(dt);
  migratePockets(state.time);
  deformSurface(state.time);
  placeShafts();
  placeAnvil();
  sunHalo.rotation.z += dt * 0.4;
  sunCore.rotation.y += dt * 0.3;

  if (state.started && state.phase === 'surface') {
    const g = gradientAt(state.x, state.z, state.time);
    state.vx += (-g.x * 11 + state.ax) * dt;
    state.vz += (-g.z * 11 + state.az) * dt;
    state.vx *= Math.pow(0.28, dt);
    state.vz *= Math.pow(0.28, dt);
    state.x += state.vx * dt;
    state.z += state.vz * dt;
    const limX = HALF_W - 0.38;
    const limZ = HALF_L - 0.38;
    if (state.x > limX) { state.x = limX; state.vx *= -0.35; }
    if (state.x < -limX) { state.x = -limX; state.vx *= -0.35; }
    if (state.z > limZ) { state.z = limZ; state.vz *= -0.35; }
    if (state.z < -limZ) { state.z = -limZ; state.vz *= -0.35; }
    for (let i = 0; i < pockets.length; i++) {
      if (Math.hypot(state.x - pockets[i].x, state.z - pockets[i].z) < 0.48) beginPot(i);
    }
  } else if (state.phase === 'shaft') {
    state.shaftT += dt * (0.38 + state.shaftT * 1.15);
    if (state.shaftT >= 1) {
      state.shaftT = 1;
      strikeSun();
    } else if (Math.floor(state.shaftT * 8) !== Math.floor((state.shaftT - dt) * 8)) {
      whoosh(state.shaftT);
    }
  } else if (state.phase === 'burst') {
    state.burstT += dt;
    if (state.burstT > 0.85) birthCrystal();
  } else if (state.phase === 'crystal') {
    const g = gradientAt(state.x, state.z, state.time);
    state.vx += (-g.x * 8 + state.ax * 0.85) * dt;
    state.vz += (-g.z * 8 + state.az * 0.85) * dt;
    state.vx *= Math.pow(0.34, dt);
    state.vz *= Math.pow(0.34, dt);
    state.x += state.vx * dt;
    state.z += state.vz * dt;
    state.x = THREE.MathUtils.clamp(state.x, -HALF_W + 0.55, HALF_W - 0.55);
    state.z = THREE.MathUtils.clamp(state.z, -HALF_L + 0.55, HALF_L - 0.55);
    const dist = Math.hypot(state.x - anvil.position.x, state.z - anvil.position.z);
    const speed = Math.hypot(state.vx, state.vz);
    if (dist < 1.05 && speed > 1.15) crackShell();
  }

  state.hopV -= 9.5 * dt;
  state.hop = Math.max(0, state.hop + state.hopV * dt);
  if (state.hop === 0) state.hopV = 0;

  let bx = state.x;
  let by = SURF_Y + heightAt(state.x, state.z, state.time) + BALL_R + state.hop;
  let bz = state.z;
  if (state.phase === 'shaft') {
    const u = state.shaftT * state.shaftT;
    bx = THREE.MathUtils.lerp(state.shaftFrom.x, sun.position.x, u);
    by = THREE.MathUtils.lerp(state.shaftFrom.y, sun.position.y, u);
    bz = THREE.MathUtils.lerp(state.shaftFrom.z, sun.position.z, u);
  } else if (state.phase === 'burst') {
    bx = sun.position.x;
    by = sun.position.y;
    bz = sun.position.z;
  }
  ball.position.set(bx, by, bz);
  ball.visible = state.phase !== 'burst';
  const dropping = state.phase === 'shaft';
  ball.material.depthTest = !dropping;
  ball.renderOrder = dropping ? 8 : 0;
  ball.scale.setScalar(dropping ? 1.35 : 1);
  surfaceMat.opacity = dropping ? 0.55 : 0.92;
  surfaceMat.depthWrite = !dropping;
  trail.forEach((g) => {
    g.material.depthTest = !dropping;
    g.renderOrder = dropping ? 7 : 0;
  });
  cube.position.copy(ball.position);
  cube.rotation.y += dt * 0.8;
  cubeEdges.position.copy(cube.position);
  cubeEdges.rotation.copy(cube.rotation);
  trail.forEach((g, i) => {
    const show = state.phase === 'shaft' || state.phase === 'surface' || state.phase === 'crystal';
    g.material.opacity = show ? 0.42 - i * 0.03 : 0;
    g.position.lerp(ball.position, 0.28);
    g.position.y -= i * 0.01;
  });

  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.age += dt;
    s.vel.y -= 2.4 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    s.mesh.material.opacity = Math.max(0, 0.95 * (1 - s.age / s.life));
    if (s.age > s.life) { scene.remove(s.mesh); sparks.splice(i, 1); }
  }
  for (let i = shards.length - 1; i >= 0; i--) {
    const s = shards[i];
    s.age += dt;
    s.vel.y -= 5 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    s.mesh.rotation.x += dt * 5;
    s.mesh.material.opacity = Math.max(0, 0.92 * (1 - s.age / s.life));
    if (s.age > s.life) { scene.remove(s.mesh); shards.splice(i, 1); }
  }
  hud();
  sync();
}
function sync() {
  Object.assign(play, {
    ready: true, started: state.started, score: Math.round(state.score), streak: state.streak,
    phase: state.phase, x: state.x, z: state.z, vx: state.vx, vz: state.vz,
    tilt: state.tilt, ax: state.ax, az: state.az, calibrated: state.calibrated,
    crystal: state.crystal, potted: state.potted, sunHit: state.sunHit, anvilHit: state.anvilHit,
    pockets: pockets.map((p) => ({ x: p.x, z: p.z })),
    three: THREE.REVISION, err: play.err || '', banner: state.banner,
    hop: state.hop,
  });
}
function updateTiltHud() {
  const bar = document.getElementById('tiltbar');
  const dot = document.getElementById('tiltdot');
  bar.classList.toggle('show', state.tilt);
  document.getElementById('recenter').classList.toggle('show', state.tilt);
  if (!state.tilt) return;
  const x = 31 + THREE.MathUtils.clamp(state.gamma - state.baseGamma, -24, 24) * 1.05;
  dot.style.left = x + 'px';
}
function onOrient(e) {
  if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;
  state.beta = e.beta;
  state.gamma = e.gamma;
  if (state.needsCalibration || state.recenterPending) {
    state.baseBeta = e.beta;
    state.baseGamma = e.gamma;
    state.needsCalibration = false;
    state.recenterPending = false;
    state.calibrated = true;
    state.ax = 0;
    state.az = 0;
  }
  updateTiltHud();
}
function requestRecenter() {
  if (!state.tilt) return;
  state.recenterPending = true;
  state.needsCalibration = true;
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
  state.tilt = true;
  state.needsCalibration = true;
  state.calibrated = false;
  window.addEventListener('deviceorientation', onOrient);
  document.getElementById('tiltbtn').classList.add('on');
  document.getElementById('tiltbtn').textContent = 'TILT GRAVITY ON';
  updateTiltHud();
  return true;
}
function forcePot() {
  if (!state.started) begin();
  beginPot(0);
}
function forceAnvilHit() {
  if (!state.started) begin();
  if (!state.crystal) birthCrystal();
  state.x = anvil.position.x - 0.15;
  state.z = anvil.position.z + 1.25;
  state.vx = -0.4;
  state.vz = 0.8;
  crackShell();
}
window.__SD1 = { enableTilt, getState: () => ({ ...play }), forcePot, forceAnvilHit, recenter: requestRecenter };

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

const pointer = { down: false, x: 0, y: 0, sx: 0, sy: 0, t0: 0 };
function onDown(x, y) {
  audio();
  pointer.down = true;
  pointer.x = pointer.sx = x;
  pointer.y = pointer.sy = y;
  pointer.t0 = performance.now();
  if (!state.started) begin();
}
function onMove(x, y) {
  if (!pointer.down || state.tilt) return;
  pointer.x = x;
  pointer.y = y;
  state.dragX = THREE.MathUtils.clamp((x - pointer.sx) * 0.045, -12.5, 12.5);
  state.dragZ = THREE.MathUtils.clamp((y - pointer.sy) * 0.04, -9.5, 9.5);
}
function onUp(x, y) {
  if (!pointer.down) return;
  pointer.down = false;
  const dx = (x == null ? pointer.x : x) - pointer.sx;
  const dy = (y == null ? pointer.y : y) - pointer.sy;
  state.dragX = 0;
  state.dragZ = 0;
  if (Math.hypot(dx, dy) < 16) tapPulse();
}
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); onDown(e.clientX, e.clientY); });
canvas.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY));
canvas.addEventListener('pointerup', (e) => onUp(e.clientX, e.clientY));
canvas.addEventListener('pointercancel', (e) => onUp(e.clientX, e.clientY));
document.getElementById('start').addEventListener('pointerdown', (e) => {
  if (e.target.closest('#tiltbtn') || e.target.closest('#playbtn')) return;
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
document.getElementById('recenter').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  requestRecenter();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  try {
    update(dt);
    camera.fov = 56;
    camera.up.set(0, 1, 0);
    camera.position.set(0, 6.8, 15.4);
    camera.lookAt(0, 0.15, 1.1);
    camera.rotation.z = 0;
    renderer.render(scene, camera);
    play.ready = true;
  } catch (err) {
    play.err = String(err && err.stack || err);
    play.ready = true;
    if (!play._log) { console.error(play.err); play._log = true; }
  }
  requestAnimationFrame(frame);
}
deformSurface(0);
migratePockets(0);
placeShafts();
placeAnvil();
ball.position.set(state.x, SURF_Y + 0.4, state.z);
hud();
requestAnimationFrame(frame);
