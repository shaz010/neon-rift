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
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.01);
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
function clack(strength) {
  const s = strength || 1;
  tone(1480, 0.035, 0.03 * s, 'triangle');
  tone(920, 0.05, 0.022 * s, 'sine');
  noise(1800, 0.04, 0.025 * s);
}
function railThump(strength) {
  const s = strength || 1;
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(78, t);
  o.frequency.exponentialRampToValueAtTime(32, t + 0.2);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.14 * s, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.26);
  noise(140, 0.06, 0.02 * s);
}
function pocketChime() {
  tone(392, 0.16, 0.03, 'sine');
  tone(262, 0.22, 0.024, 'triangle');
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setClearColor(0x07140f, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = false;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07140f);
scene.fog = new THREE.Fog(0x07140f, 18, 36);
const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 60);
const CAM = { x: 0, y: 12.4, z: 8.6, lx: 0, ly: 0, lz: -0.4, fov: 46 };

scene.add(new THREE.HemisphereLight(0xd5c4a4, 0x102018, 0.72));
const spot = new THREE.SpotLight(0xffe2b0, 28, 32, 0.78, 0.4, 1.05);
spot.position.set(0, 11, 1.2);
spot.target.position.set(0, 0, 0);
scene.add(spot);
scene.add(spot.target);
const rim = new THREE.DirectionalLight(0xc4a06a, 0.55);
rim.position.set(-4, 5, 6);
scene.add(rim);
const fill = new THREE.DirectionalLight(0x7ec8b0, 0.28);
fill.position.set(5, 3, -4);
scene.add(fill);

const TABLE_W = 6.4;
const TABLE_L = 11.0;
const R = 0.23;
const HALF_W = TABLE_W / 2;
const HALF_L = TABLE_L / 2;

function baizeTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#146044';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const v = 28 + Math.random() * 36;
    g.fillStyle = `rgba(${v},${78 + Math.random() * 36},${52 + Math.random() * 22},${0.1 + Math.random() * 0.14})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1.4, 1.4);
  }
  const grd = g.createRadialGradient(128, 110, 20, 128, 128, 150);
  grd.addColorStop(0, 'rgba(255, 220, 160, 0.28)');
  grd.addColorStop(1, 'rgba(4, 16, 12, 0.22)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 3.6);
  return tex;
}

const slate = new THREE.Mesh(
  new THREE.BoxGeometry(TABLE_W, 0.16, TABLE_L),
  new THREE.MeshStandardMaterial({ map: baizeTexture(), color: 0x2f8a62, roughness: 0.78, metalness: 0.05 })
);
slate.position.y = -0.08;
scene.add(slate);

const brass = new THREE.MeshStandardMaterial({ color: 0xc4a06a, emissive: 0x6a4a22, emissiveIntensity: 0.28, metalness: 0.82, roughness: 0.28 });
const railH = 0.28;
function addRail(x, z, sx, sz) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, railH, sz), brass);
  rail.position.set(x, 0.12, z);
  scene.add(rail);
  return rail;
}
addRail(0, -HALF_L - 0.16, TABLE_W + 0.7, 0.28);
addRail(0, HALF_L + 0.16, TABLE_W + 0.7, 0.28);
addRail(-HALF_W - 0.16, 0, 0.28, TABLE_L + 0.2);
addRail(HALF_W + 0.16, 0, 0.28, TABLE_L + 0.2);

const pockets = [
  [-HALF_W + 0.08, -HALF_L + 0.08], [HALF_W - 0.08, -HALF_L + 0.08],
  [-HALF_W + 0.08, HALF_L - 0.08], [HALF_W - 0.08, HALF_L - 0.08],
  [-HALF_W + 0.02, 0], [HALF_W - 0.02, 0],
];
const pocketGlows = pockets.map(([x, z], i) => {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.035, 8, 22),
    new THREE.MeshBasicMaterial({ color: i % 2 ? 0xd7a15a : 0x7fd4c8, transparent: true, opacity: 0.8 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, 0.03, z);
  scene.add(ring);
  const hole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.22, 0.12, 18),
    new THREE.MeshStandardMaterial({ color: 0x120c0a, roughness: 0.7, metalness: 0.2 })
  );
  hole.position.set(x, -0.02, z);
  scene.add(hole);
  return ring;
});

const bankZones = [];
for (const spec of [
  { x: -HALF_W + 0.16, z: 0, sx: 0.12, sz: TABLE_L - 1.5 },
  { x: HALF_W - 0.16, z: 0, sx: 0.12, sz: TABLE_L - 1.5 },
  { x: 0, z: -HALF_L + 0.16, sx: TABLE_W - 1.5, sz: 0.12 },
]) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(spec.sx * 1.8, 0.035, spec.sz),
    new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0 })
  );
  mesh.position.set(spec.x, 0.04, spec.z);
  scene.add(mesh);
  bankZones.push(mesh);
}

const lanes = [-1.45, 1.45].map((x) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, TABLE_L - 1.6),
    new THREE.MeshBasicMaterial({ color: 0xe0a060, transparent: true, opacity: 0, side: THREE.DoubleSide })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.012, 0);
  scene.add(mesh);
  return { mesh, x };
});

const aimLine = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
  new THREE.LineBasicMaterial({ color: 0xf0d7a2, transparent: true, opacity: 0 })
);
scene.add(aimLine);
const bankLine = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
  new THREE.LineBasicMaterial({ color: 0xe0b56a, transparent: true, opacity: 0 })
);
scene.add(bankLine);
const ghost = new THREE.Mesh(
  new THREE.SphereGeometry(R, 16, 12),
  new THREE.MeshBasicMaterial({ color: 0xf6e7c4, transparent: true, opacity: 0 })
);
scene.add(ghost);
const rivalLine = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
  new THREE.LineBasicMaterial({ color: 0xe08a72, transparent: true, opacity: 0 })
);
scene.add(rivalLine);

const shadowMat = new THREE.MeshBasicMaterial({ color: 0x04110c, transparent: true, opacity: 0.38, depthWrite: false });
function makeBall(color, emissive) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(R, 28, 20),
    new THREE.MeshPhysicalMaterial({
      color, emissive, emissiveIntensity: 0.18, metalness: 0.42, roughness: 0.16,
      clearcoat: 0.7, clearcoatRoughness: 0.18,
    })
  );
  scene.add(mesh);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(R * 1.15, 18), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  return { mesh, shadow, x: 0, z: 0, vx: 0, vz: 0, live: true, cue: false, rival: false, value: 1, banked: false, streak: 0 };
}

const balls = [];
const state = {
  mode: 'A', started: false, score: 0, rivalScore: 0, mult: 1, rack: 1,
  momentum: 0.35, moving: false, bankArmed: false, pots: 0,
  aim: 0, power: 0, charging: false,
  rivalT: 0, rivalShot: null, message: '',
};

function modeFlags() {
  return {
    bank: state.mode === 'A' || state.mode === 'D',
    flow: state.mode === 'B' || state.mode === 'D',
    duel: state.mode === 'C' || state.mode === 'D',
  };
}

function clearBalls() {
  for (const b of balls) {
    scene.remove(b.mesh);
    scene.remove(b.shadow);
  }
  balls.length = 0;
}
function placeBall(x, z, color, emissive, extra) {
  const b = makeBall(color, emissive);
  b.x = x; b.z = z;
  Object.assign(b, extra || {});
  balls.push(b);
  return b;
}
function rackBalls() {
  clearBalls();
  placeBall(0, 3.55, 0xf4efe4, 0xd8c8a8, { cue: true, value: 0 });
  const flags = modeFlags();
  const rows = Math.min(4, 2 + Math.floor((state.rack - 1) / 2));
  const palette = [0xe0b56a, 0x7fd4c8, 0xe08a72, 0xb48ad8, 0xf0c27a, 0x8eb7d8];
  let n = 0;
  const apexZ = -2.3 - Math.min(0.6, state.rack * 0.05);
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i <= row; i++) {
      const x = (i - row / 2) * (R * 2.08);
      const z = apexZ - row * (R * 1.82);
      const gold = flags.duel && n === 0;
      const crimson = flags.duel && n === 1;
      placeBall(x, z, gold ? 0xf0c27a : crimson ? 0xd46558 : palette[n % palette.length], gold ? 0xc4843a : 0x3a2a18, {
        value: gold ? 3 : crimson ? 2 : 1,
      });
      n++;
    }
  }
  if (flags.duel) placeBall(0, -4.15, 0xc46a58, 0x8a3a32, { rival: true, value: 0 });
  state.rivalT = flags.duel ? 1.6 : 0;
  state.rivalShot = null;
  state.bankArmed = false;
  state.pots = 0;
}

function setBanner(text) {
  const el = document.getElementById('banner');
  el.textContent = text || '';
  el.classList.toggle('show', !!text);
}
function hud() {
  document.getElementById('badge').textContent = 'VB3 · ' + state.mode;
  document.getElementById('score').textContent = String(Math.round(state.score));
  document.getElementById('mult').textContent = state.mult.toFixed(1).replace(/\.0$/, '') + '×';
  const rival = document.getElementById('rivalscore');
  rival.style.display = modeFlags().duel ? 'block' : 'none';
  rival.textContent = 'RIVAL ' + state.rivalScore;
  const mom = document.getElementById('momentum');
  mom.style.display = modeFlags().flow ? 'block' : 'none';
  document.getElementById('momfill').style.width = Math.round(state.momentum * 100) + '%';
  document.getElementById('powerfill').style.width = Math.round(state.power * 100) + '%';
  document.getElementById('rack').textContent = modeFlags().flow ? 'RACK ' + state.rack : '';
}

function living() { return balls.filter((b) => b.live); }
function moving() { return living().some((b) => Math.hypot(b.vx, b.vz) > 0.08); }
function cueBall() { return balls.find((b) => b.cue && b.live); }

function applyModeLook() {
  const f = modeFlags();
  bankZones.forEach((z) => { z.material.opacity = f.bank ? 0.72 : 0; });
  lanes.forEach((l) => { l.mesh.material.opacity = f.flow ? 0.34 : 0; });
  slate.material.color.set(f.flow && !f.bank ? 0x246e52 : 0x2f8a62);
}

function resetMode(mode, startPlay) {
  state.mode = mode;
  state.score = 0;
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
  setBanner(state.mode === 'A' ? 'BANK THE BRASS' : state.mode === 'B' ? 'FLOW THE RACK' : state.mode === 'C' ? 'BEAT THE RIVAL' : 'CROWN MIX');
  setTimeout(() => setBanner(''), 1400);
}

function shoot(angle, power) {
  const cue = cueBall();
  if (!cue || moving()) return false;
  if (!state.started) begin();
  const p = THREE.MathUtils.clamp(power, 0.12, 1) * (16.5 + (modeFlags().flow ? state.rack * 0.4 : 0));
  cue.vx = Math.sin(angle) * p;
  cue.vz = -Math.cos(angle) * p;
  cue.banked = false;
  state.bankArmed = false;
  state.power = 0;
  state.charging = false;
  railThump(0.45);
  sync();
  return true;
}

function pocketBall(b) {
  b.live = false;
  b.vx = 0; b.vz = 0;
  b.mesh.visible = false;
  b.shadow.visible = false;
  pocketChime();
  if (b.cue) {
    setTimeout(() => {
      b.live = true;
      b.mesh.visible = true;
      b.shadow.visible = true;
      b.x = 0; b.z = 3.55; b.vx = 0; b.vz = 0;
    }, 420);
    return;
  }
  if (b.rival) {
    b.live = true;
    b.mesh.visible = true;
    b.shadow.visible = true;
    b.x = 0; b.z = -4.15; b.vx = 0; b.vz = 0;
    return;
  }
  if (modeFlags().duel && state.rivalShot != null && performance.now() - (state.rivalAt || 0) < 2200) {
    state.rivalScore += 100 * b.value;
  }
  const bankBonus = modeFlags().bank && (b.banked || state.bankArmed);
  const mult = bankBonus ? (state.bankArmed && b.banked ? 3 : 2) : 1;
  state.mult = mult;
  state.score += 100 * b.value * mult * (modeFlags().flow ? state.rack : 1);
  state.pots += 1;
  if (modeFlags().flow) state.momentum = Math.min(1, state.momentum + 0.22);
  if (bankBonus) {
    setBanner(mult + '× BANK');
    railThump(1.2);
    setTimeout(() => setBanner(''), 900);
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
  const impulse = -closing * 0.98;
  a.vx -= impulse * nx;
  a.vz -= impulse * nz;
  b.vx += impulse * nx;
  b.vz += impulse * nz;
  if (modeFlags().bank && (a.banked || b.banked || state.bankArmed)) {
    a.banked = true;
    b.banked = true;
    const boost = 1.18;
    a.vx *= boost; a.vz *= boost; b.vx *= boost; b.vz *= boost;
  }
  clack(Math.min(1.4, Math.abs(closing) * 0.12));
}

function hitRails(b) {
  const limX = HALF_W - R - 0.02;
  const limZ = HALF_L - R - 0.02;
  let hit = false;
  let bank = false;
  if (b.x > limX) { b.x = limX; b.vx = -Math.abs(b.vx) * 0.94; hit = true; bank = true; }
  if (b.x < -limX) { b.x = -limX; b.vx = Math.abs(b.vx) * 0.94; hit = true; bank = true; }
  if (b.z < -limZ) { b.z = -limZ; b.vz = Math.abs(b.vz) * 0.94; hit = true; bank = true; }
  if (b.z > limZ) { b.z = limZ; b.vz = -Math.abs(b.vz) * 0.94; hit = true; }
  if (!hit) return;
  railThump(0.8);
  if (modeFlags().bank && bank) {
    b.banked = true;
    state.bankArmed = true;
    b.vx *= 1.08;
    b.vz *= 1.08;
  }
}

function inPocket(b) {
  return pockets.some(([x, z]) => Math.hypot(b.x - x, b.z - z) < 0.34);
}

function stepPhysics(dt) {
  const steps = 4;
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    for (const b of balls) {
      if (!b.live) continue;
      b.x += b.vx * h;
      b.z += b.vz * h;
      const damp = Math.pow(0.38, h);
      b.vx *= damp;
      b.vz *= damp;
      if (Math.hypot(b.vx, b.vz) < 0.05) { b.vx = 0; b.vz = 0; }
      if (modeFlags().flow) {
        for (const lane of lanes) {
          if (Math.abs(b.x - lane.x) < 0.42 && Math.abs(b.z) < HALF_L - 0.8) {
            const sp = Math.hypot(b.vx, b.vz);
            if (sp > 0.4) {
              b.vx *= 1 + 0.55 * h;
              b.vz *= 1 + 0.55 * h;
              b.streak = 0.25;
            }
          }
        }
      }
      hitRails(b);
      if (inPocket(b) && Math.hypot(b.vx, b.vz) < 9.5) pocketBall(b);
    }
    const live = living();
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) collideBalls(live[i], live[j]);
    }
  }
}

function predictAim() {
  const cue = cueBall();
  const show = modeFlags().bank && cue && !moving() && state.started;
  if (!show) {
    aimLine.material.opacity = 0;
    bankLine.material.opacity = 0;
    ghost.material.opacity = 0;
    return;
  }
  const dirx = Math.sin(state.aim);
  const dirz = -Math.cos(state.aim);
  let best = 8;
  let kind = 'none';
  const limX = HALF_W - R;
  const limZ = HALF_L - R;
  if (dirx > 0.001) best = Math.min(best, (limX - cue.x) / dirx);
  if (dirx < -0.001) best = Math.min(best, (-limX - cue.x) / dirx);
  if (dirz > 0.001) best = Math.min(best, (limZ - cue.z) / dirz);
  if (dirz < -0.001) best = Math.min(best, (-limZ - cue.z) / dirz);
  let hitBall = null;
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
      if (t > 0.05 && t < best) { best = t; hitBall = b; kind = 'ball'; }
    }
  }
  if (!hitBall) kind = 'rail';
  const hx = cue.x + dirx * best;
  const hz = cue.z + dirz * best;
  const fade = THREE.MathUtils.clamp(1.15 - best / 7.5, 0.12, 0.85);
  aimLine.geometry.setFromPoints([new THREE.Vector3(cue.x, 0.08, cue.z), new THREE.Vector3(hx, 0.08, hz)]);
  aimLine.material.opacity = fade;
  ghost.position.set(hx, R, hz);
  ghost.material.opacity = fade * 0.55;
  if (kind === 'rail') {
    let rx = dirx, rz = dirz;
    if (Math.abs(hx) > limX - 0.05) rx *= -1;
    if (Math.abs(hz) > limZ - 0.05) rz *= -1;
    bankLine.geometry.setFromPoints([
      new THREE.Vector3(hx, 0.08, hz),
      new THREE.Vector3(hx + rx * 2.4, 0.08, hz + rz * 2.4),
    ]);
    bankLine.material.opacity = fade * 0.8;
  } else bankLine.material.opacity = 0;
}

function rivalThink(dt) {
  if (!modeFlags().duel || !state.started || moving()) {
    rivalLine.material.opacity = 0;
    return;
  }
  const rival = balls.find((b) => b.rival && b.live);
  if (!rival) return;
  state.rivalT -= dt;
  const targets = balls.filter((b) => b.live && !b.cue && !b.rival).sort((a, b) => b.value - a.value);
  const target = targets[0];
  if (!target) return;
  const ang = Math.atan2(target.x - rival.x, -(target.z - rival.z));
  rivalLine.geometry.setFromPoints([
    new THREE.Vector3(rival.x, 0.1, rival.z),
    new THREE.Vector3(rival.x + Math.sin(ang) * 2.2, 0.1, rival.z - Math.cos(ang) * 2.2),
  ]);
  rivalLine.material.opacity = 0.7;
  if (state.rivalT <= 0) {
    rival.vx = Math.sin(ang) * 7.4;
    rival.vz = -Math.cos(ang) * 7.4;
    state.rivalT = 2.4;
    state.rivalShot = ang;
    state.rivalAt = performance.now();
    clack(0.7);
  }
}

function maybeNextRack() {
  if (moving()) return;
  const left = balls.filter((b) => b.live && !b.cue && !b.rival);
  if (left.length) return;
  if (!modeFlags().flow && state.rack >= 1 && state.pots > 0) {
    setBanner('RACK CLEAR');
  }
  state.rack += 1;
  state.mult = Math.min(4, 1 + state.rack * 0.25);
  if (modeFlags().flow) state.momentum = Math.min(1, state.momentum + 0.3);
  rackBalls();
  setBanner('RACK ' + state.rack);
  setTimeout(() => setBanner(''), 1100);
}

function syncMeshes() {
  for (const b of balls) {
    b.mesh.visible = b.live;
    b.shadow.visible = b.live;
    b.mesh.position.set(b.x, R, b.z);
    b.shadow.position.set(b.x, 0.015, b.z);
    b.mesh.rotation.x += b.vz * 0.02;
    b.mesh.rotation.z -= b.vx * 0.02;
    if (b.streak > 0) b.streak -= 0.016;
  }
}

function sync() {
  const cue = cueBall();
  Object.assign(play, {
    ready: true,
    mode: state.mode,
    started: state.started,
    score: Math.round(state.score),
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
    bankArmed: state.bankArmed,
    camX: camera.position.x, camY: camera.position.y, camZ: camera.position.z,
    camFov: camera.fov, camRoll: camera.rotation.z,
    three: play.three || '',
    err: play.err || '',
  });
}

function lockCamera() {
  camera.fov = CAM.fov;
  camera.up.set(0, 1, 0);
  camera.position.set(CAM.x, CAM.y, CAM.z);
  camera.lookAt(CAM.lx, CAM.ly, CAM.lz);
  camera.rotation.z = 0;
  camera.updateProjectionMatrix();
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  lockCamera();
}
resize();
window.addEventListener('resize', resize);

const pointer = { down: false, x: 0, y: 0, sx: 0, sy: 0 };
function onDown(x, y) {
  audio();
  pointer.down = true;
  pointer.x = pointer.sx = x;
  pointer.y = pointer.sy = y;
  if (!state.started) begin();
  state.charging = true;
}
function onMove(x, y) {
  if (!pointer.down) return;
  const dx = x - pointer.x;
  state.aim += dx * 0.01;
  pointer.x = x;
  pointer.y = y;
  const pull = Math.max(0, y - pointer.sy);
  state.power = THREE.MathUtils.clamp(pull / 180, 0, 1);
  hud();
}
function onUp() {
  if (!pointer.down) return;
  pointer.down = false;
  if (state.power > 0.08 && !moving()) shoot(state.aim, state.power);
  state.charging = false;
  state.power = 0;
  hud();
}
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); onDown(e.clientX, e.clientY); });
canvas.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY));
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);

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
document.getElementById('modes').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  const order = ['A', 'B', 'C', 'D'];
  const next = order[(order.indexOf(state.mode) + 1) % 4];
  resetMode(next, true);
  setBanner('VB3 · ' + next);
  setTimeout(() => setBanner(''), 800);
});

window.__VB3 = {
  setMode(mode) {
    resetMode(mode, true);
    return play;
  },
  getState() { return { ...play }; },
  shoot(angle, power) { return shoot(angle, power == null ? 0.7 : power); },
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  try {
    if (state.started) {
      stepPhysics(dt);
      rivalThink(dt);
      if (modeFlags().flow && !moving()) state.momentum = Math.max(0.08, state.momentum - dt * 0.035);
      maybeNextRack();
    }
    predictAim();
    syncMeshes();
    pocketGlows.forEach((g, i) => { g.rotation.z += dt * (0.3 + i * 0.02); });
    hud();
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
resetMode('A', false);
lockCamera();
requestAnimationFrame(frame);
