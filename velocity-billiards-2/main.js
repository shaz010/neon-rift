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
function bass(strength) {
  if (!AC) return;
  const t = AC.currentTime;
  const s = strength || 1;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(88, t);
  o.frequency.exponentialRampToValueAtTime(32, t + 0.24);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.15 * s, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.32);
  noise(80, 0.1, 0.04 * s);
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setClearColor(0x0c2230, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0c2230, 16, 48);
scene.background = new THREE.Color(0x0c2230);
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 80);
scene.add(new THREE.HemisphereLight(0xb7d4dc, 0x2a1c12, 1.15));
const key = new THREE.DirectionalLight(0xffd2a0, 1.55);
key.position.set(4, 8, 6);
scene.add(key);
const rim = new THREE.DirectionalLight(0x6ec8c0, 0.45);
rim.position.set(-5, 3, -4);
scene.add(rim);

const track = new THREE.Mesh(
  new THREE.BoxGeometry(13.2, 0.3, 90),
  new THREE.MeshStandardMaterial({ color: 0x1a4650, roughness: 0.48, metalness: 0.28, emissive: 0x12343c, emissiveIntensity: 0.42 })
);
track.position.set(0, -0.2, -28);
scene.add(track);
const rails = [];
for (const side of [-1, 1]) {
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.7, 90),
    new THREE.MeshStandardMaterial({ color: 0xc4a06a, emissive: 0x8a6230, emissiveIntensity: 0.4, metalness: 0.55, roughness: 0.28 })
  );
  rail.position.set(side * 6.5, 0.25, -28);
  scene.add(rail);
  rails.push(rail);
}
const arches = [];
for (let i = 0; i < 10; i++) {
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(4.6, 0.08, 8, 24, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x9ee6da })
  );
    arch.rotation.z = Math.PI;
    arch.position.set(0, 0.2, -6 - i * 8);
  scene.add(arch);
  arches.push(arch);
}

const craft = new THREE.Group();
scene.add(craft);
const hull = new THREE.Mesh(
  new THREE.ConeGeometry(0.42, 1.7, 5),
  new THREE.MeshStandardMaterial({ color: 0xd7b06a, emissive: 0x8a5a28, emissiveIntensity: 0.45, metalness: 0.55, roughness: 0.28 })
);
hull.rotation.x = Math.PI / 2;
craft.add(hull);
const wing = new THREE.Mesh(
  new THREE.BoxGeometry(1.8, 0.06, 0.55),
  new THREE.MeshStandardMaterial({ color: 0x1d4c58, emissive: 0x1a6a72, emissiveIntensity: 0.4, metalness: 0.4, roughness: 0.3 })
);
wing.position.z = 0.15;
craft.add(wing);
const ribbons = [];
for (const side of [-1, 1]) {
  const rib = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 1.6),
    new THREE.MeshBasicMaterial({ color: side < 0 ? 0x7fd4c8 : 0xf0c27a, transparent: true, opacity: 0.8 })
  );
  rib.position.set(side * 0.38, -0.05, 1.1);
  craft.add(rib);
  ribbons.push(rib);
}

const spheres = [];
const targets = [];
const hazards = [];
const gates = [];
const shards = [];
const ripples = [];

const state = {
  hp: 5, score: 0, act: 0, chain: 0, mult: 1,
  started: false, acted: false, over: false, won: false,
  x: 0, vx: 0, roll: 0, speed: 10, dist: 0,
  spawnT: 0.12, gateT: 1.4, vignette: 0, iframe: 0, shake: 0, boost: 0,
  fov: 62, hitstop: 0, rack: false, hyper: false, bank: false,
};

function setBanner(text, ms) {
  const el = document.getElementById('banner');
  el.textContent = text || '';
  el.classList.toggle('show', !!text);
  if (text && ms) setTimeout(() => { if (el.textContent === text) el.classList.remove('show'); }, ms);
}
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
function hud() {
  document.getElementById('score').textContent = String(Math.round(state.score));
  document.getElementById('mult').textContent = state.mult.toFixed(1) + 'x';
  document.getElementById('vignette').style.opacity = String(state.vignette * 0.9);
}
function clearList(list) {
  for (const item of list) scene.remove(item.mesh);
  list.length = 0;
}
function reset() {
  state.hp = 5; state.score = 0; state.act = 0; state.chain = 0; state.mult = 1;
  state.started = false; state.acted = false; state.over = false; state.won = false;
  state.x = 0; state.vx = 0; state.roll = 0; state.speed = 10; state.dist = 0;
  state.spawnT = 0.12; state.gateT = 1.2; state.vignette = 0; state.iframe = 0; state.shake = 0; state.boost = 0;
  state.fov = 62; state.hitstop = 0; state.rack = false; state.hyper = false; state.bank = false;
  clearList(spheres); clearList(targets); clearList(hazards); clearList(gates);
  for (const s of shards) scene.remove(s.mesh);
  shards.length = 0;
  for (const r of ripples) scene.remove(r.mesh);
  ripples.length = 0;
  document.body.className = '';
  setHull(); hud(); setBanner('');
  sync();
}
function begin() {
  if (state.started) return;
  state.started = true;
  state.acted = true;
  document.body.classList.add('playing');
  setBanner('ACT I · CUSHION RUN', 1800);
}
function end(won) {
  if ((state.over || state.won) || !state.acted) return;
  if (won) state.won = true; else state.over = true;
  document.body.classList.remove('playing');
  document.body.classList.add(won ? 'won' : 'over');
  document.getElementById('endscore').textContent = String(Math.round(state.score));
  sync();
}
function hurt() {
  if (!state.acted || state.iframe > 0 || state.over || state.won) return;
  state.hp -= 1;
  state.iframe = 1.0;
  state.vignette = 1;
  state.shake = 0.3;
  state.chain = 0;
  tone(86, 0.16, 0.05, 'sine');
  noise(140, 0.12, 0.04);
  setHull();
  if (state.hp <= 0) end(false);
}
function burst(pos, color, n) {
  for (let i = 0; i < (n || 7); i++) {
    const mesh = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.4 })
    );
    mesh.position.copy(pos);
    scene.add(mesh);
    shards.push({ mesh, age: 0, life: 0.5, vel: new THREE.Vector3((Math.random() - 0.5) * 3.4, 1 + Math.random() * 2, (Math.random() - 0.5) * 3.4) });
  }
}
function addSphere(x, z, keyball) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(keyball ? 0.44 : 0.36, 18, 14),
    new THREE.MeshStandardMaterial({
      color: keyball ? 0xffd27a : 0xe8c27a,
      emissive: keyball ? 0xffb040 : 0xc4843a,
      emissiveIntensity: keyball ? 1.05 : 0.7,
      metalness: 0.7, roughness: 0.22,
    })
  );
  mesh.position.set(x, 0.45, z);
  scene.add(mesh);
  spheres.push({ mesh, vx: 0, vz: 0, live: true, hit: false, key: !!keyball, banks: 0, fromCue: false });
}
function addTarget(x, z) {
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.4, 0),
    new THREE.MeshStandardMaterial({ color: 0x7fd4c8, emissive: 0x2f9a90, emissiveIntensity: 0.85, metalness: 0.4, roughness: 0.22 })
  );
  mesh.position.set(x, 0.55, z);
  scene.add(mesh);
  targets.push({ mesh, live: true });
}
function addHazard(x, z, red) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 1.3, 8),
    new THREE.MeshStandardMaterial({ color: red ? 0xc45a4a : 0x8aa0a8, emissive: red ? 0x8a3028 : 0x243840, emissiveIntensity: 0.45, metalness: 0.35, roughness: 0.4 })
  );
  mesh.position.set(x, 0.55, z);
  scene.add(mesh);
  hazards.push({ mesh, live: true });
}
function addGate(x, z) {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.07, 8, 22),
    new THREE.MeshBasicMaterial({ color: 0x8fe0d0 })
  );
  mesh.position.set(x, 0.85, z);
  scene.add(mesh);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.86, 0.035, 8, 22),
    new THREE.MeshBasicMaterial({ color: 0xf0c27a })
  );
  mesh.add(rim);
  gates.push({ mesh, live: true });
}
function spawnWave() {
  const z = -28;
  const lane = (Math.random() - 0.5) * 7;
  if (state.act >= 1 || Math.random() < 0.55) {
    addSphere(lane, z, true);
    addSphere(lane - 0.95, z - 0.35, false);
    addSphere(lane + 0.95, z - 0.35, false);
    addSphere(lane, z - 0.9, false);
    addTarget(lane, z - 6);
    addTarget(THREE.MathUtils.clamp(lane + 1.8, -5, 5), z - 7.1);
  } else {
    addSphere(lane, z, false);
    addTarget(THREE.MathUtils.clamp(lane + (Math.random() < 0.5 ? -2.4 : 2.4), -5, 5), z - 5.5);
  }
  if (state.dist > 36) {
    const gap = state.act === 0 ? 3.4 : state.act === 1 ? 2.6 : 2.1;
    const hx = (Math.random() - 0.5) * 6;
    addHazard(hx - gap, z - 2, false);
    addHazard(hx + gap, z - 2, state.act > 0);
  }
}
function rackBreak(keySphere) {
  state.rack = true;
  state.hitstop = 0.045;
  state.chain = Math.min(8, state.chain + 1);
  state.score += 120 * state.chain;
  state.boost = Math.min(1.15, state.boost + 0.45);
  state.mult = Math.min(2.4, state.mult + 0.35);
  const wave = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  wave.rotation.x = -Math.PI / 2;
  wave.position.copy(keySphere.mesh.position);
  wave.position.y = 0.08;
  scene.add(wave);
  ripples.push({ mesh: wave, age: 0 });
  setBanner('RACK BREAK', 900);
  bass(1.45);
  burst(keySphere.mesh.position, 0xf0c27a, 12);
  burst(keySphere.mesh.position, 0x7fd4c8, 8);
  for (const s of spheres) {
    if (!s.live || s === keySphere) continue;
    if (s.mesh.position.distanceTo(keySphere.mesh.position) < 2.4) {
      const n = s.mesh.position.clone().sub(keySphere.mesh.position);
      if (n.length() < 0.01) n.set(1, 0, 0);
      n.normalize();
      s.hit = true;
      s.vx = n.x * 7;
      s.vz = -14 - Math.abs(n.z) * 4;
    }
  }
}
function pocket(target, sphere) {
  target.live = false;
  target.mesh.visible = false;
  const banks = sphere.fromCue ? (sphere.banks || 0) : 0;
  const mult = banks >= 2 ? 3 : banks === 1 ? 2 : 1;
  state.chain = Math.min(8, state.chain + 1);
  state.score += 50 * state.chain * mult * state.mult;
  state.boost = Math.min(1.15, state.boost + 0.35);
  burst(target.mesh.position, banks ? 0xf0c27a : 0x7fd4c8, banks ? 10 : 7);
  if (banks) {
    state.bank = true;
    setBanner(banks >= 2 ? '3x DOUBLE BANK' : '2x BANK', 800);
    bass(1.2);
  } else {
    tone(360 + state.chain * 30, 0.09, 0.035, 'triangle');
  }
}

function update(dt, input) {
  if (state.hitstop > 0) { state.hitstop -= dt; hud(); return; }
  state.shake = Math.max(0, state.shake - dt);
  state.iframe = Math.max(0, state.iframe - dt);
  state.vignette = Math.max(0, state.vignette - dt * 1.1);
  state.boost = Math.max(0, state.boost - dt * 0.7);
  state.mult = Math.max(1, state.mult - dt * 0.04);

  const scroll = state.started && !state.over && !state.won ? state.speed : 4;
  state.dist += scroll * dt;
  track.position.z += scroll * dt;
  if (track.position.z > -10) track.position.z = -28;
  rails.forEach((r) => { r.position.z = track.position.z; });
  arches.forEach((a) => {
    a.position.z += scroll * dt;
    if (a.position.z > 8) a.position.z -= 80;
  });

  if (state.started && !state.over && !state.won) {
    const targetX = input.steerX == null ? state.x : THREE.MathUtils.clamp((input.steerX - 0.5) * 11, -5.4, 5.4);
    const prev = state.x;
    state.x += (targetX - state.x) * Math.min(1, dt * 7);
    state.vx = (state.x - prev) / Math.max(dt, 0.001);
    state.roll += ((-state.vx * 0.08) - state.roll) * Math.min(1, dt * 8);
    state.speed = 10 + state.act * 2.2 + state.boost * 6;
    state.fov += ((62 + state.boost * 12 + state.act * 2) - state.fov) * Math.min(1, dt * 3);

    const nextAct = state.dist > 240 ? 2 : state.dist > 110 ? 1 : 0;
    if (nextAct !== state.act) {
      state.act = nextAct;
      setBanner(state.act === 1 ? 'ACT II · BANKED RUSH' : 'ACT III · RACK BREAK', 1800);
    }
      if (state.dist > 1080) end(true);

    state.spawnT -= dt;
    if (state.spawnT <= 0) {
      state.spawnT = Math.max(0.62, 1.2 - state.act * 0.16);
      spawnWave();
    }
    state.gateT -= dt;
    if (state.gateT <= 0) {
      state.gateT = Math.max(1.3, 2.1 - state.act * 0.2);
      addGate((Math.random() < 0.5 ? -1 : 1) * (3.4 + Math.random() * 1.3), -26);
    }
  }

  craft.position.set(state.x, 0.45 + Math.sin(state.dist * 0.15) * 0.08, 0.2);
  craft.rotation.z = state.roll;
  craft.rotation.y = state.roll * 0.35;
  ribbons.forEach((r) => { r.scale.z = 1 + state.boost * 1.4; });

  const move = scroll * dt;
  for (const s of spheres) {
    if (!s.live) continue;
    if (s.hit) {
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.z += s.vz * dt;
    } else s.mesh.position.z += move;
    if (Math.abs(s.mesh.position.x) > 6.05) {
      s.mesh.position.x = THREE.MathUtils.clamp(s.mesh.position.x, -6.05, 6.05);
      s.vx *= -1;
      if (s.hit) s.banks = (s.banks || 0) + 1;
      const ripple = new THREE.Mesh(
        new THREE.RingGeometry(0.15, 0.28, 18),
        new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
      );
      ripple.rotation.x = -Math.PI / 2;
      ripple.position.set(s.mesh.position.x, 0.06, s.mesh.position.z);
      scene.add(ripple);
      ripples.push({ mesh: ripple, age: 0 });
      bass(0.85);
      tone(300, 0.05, 0.025, 'sine');
    }
    s.mesh.rotation.x += dt * 3;
    if (s.key) s.mesh.scale.setScalar(1 + Math.sin(performance.now() * 0.008) * 0.08);
    if (!s.hit && Math.abs(s.mesh.position.z - craft.position.z) < 0.9 && Math.abs(s.mesh.position.x - state.x) < 0.9) {
      s.hit = true;
      s.fromCue = true;
      const impact = s.mesh.position.x - state.x;
      s.vx = impact * 6 + state.vx * 0.15;
      s.vz = -16 - state.boost * 4;
      state.score += 15;
      tone(240, 0.07, 0.03, 'triangle');
      bass(0.7);
      if (s.key) rackBreak(s);
    }
    if (s.mesh.position.z > 6 || s.mesh.position.z < -60) s.live = false;
  }

  for (const t of targets) {
    if (!t.live) continue;
    t.mesh.position.z += move;
    t.mesh.rotation.y += dt * 1.6;
    t.mesh.scale.setScalar(1 + Math.sin(performance.now() * 0.007) * 0.1);
    for (const s of spheres) {
      if (!s.live || !s.hit) continue;
      if (s.mesh.position.distanceTo(t.mesh.position) < 0.88) pocket(t, s);
    }
    if (t.mesh.position.z > 6) t.live = false;
  }

  for (let i = 0; i < spheres.length; i++) {
    for (let j = i + 1; j < spheres.length; j++) {
      const a = spheres[i], b = spheres[j];
      if (!a.live || !b.live || (!a.hit && !b.hit)) continue;
      if (a.mesh.position.distanceTo(b.mesh.position) < 0.78) {
        const n = a.mesh.position.clone().sub(b.mesh.position).normalize();
        a.vx += n.x * 4; b.vx -= n.x * 4;
        a.hit = true; b.hit = true;
        a.vz = Math.min(a.vz, -12); b.vz = Math.min(b.vz, -12);
        state.score += 20;
        tone(420, 0.06, 0.03, 'square');
      }
    }
  }

  for (const g of gates) {
    if (!g.live) continue;
    g.mesh.position.z += move;
    g.mesh.rotation.z += dt * 1.4;
    if (state.started && Math.abs(g.mesh.position.z - craft.position.z) < 0.7 && Math.abs(g.mesh.position.x - state.x) < 0.72) {
      g.live = false;
      g.mesh.visible = false;
      state.hyper = true;
      state.boost = Math.min(1.25, state.boost + 0.7);
      state.mult = Math.min(2.6, state.mult + 0.5);
      state.score += 80 * state.mult;
      state.fov = 76;
      setBanner('HYPER BOOST', 800);
      bass(1.35);
      noise(180, 0.18, 0.04);
    }
    if (g.mesh.position.z > 6) g.live = false;
  }

  for (const h of hazards) {
    if (!h.live) continue;
    h.mesh.position.z += move;
    if (state.started && Math.abs(h.mesh.position.z - craft.position.z) < 0.7 && Math.abs(h.mesh.position.x - state.x) < 0.62) {
      h.live = false;
      h.mesh.visible = false;
      hurt();
    }
    if (h.mesh.position.z > 6) h.live = false;
  }

  for (let i = shards.length - 1; i >= 0; i--) {
    const s = shards[i];
    s.age += dt;
    s.vel.y -= 5 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    if (s.age > s.life) { scene.remove(s.mesh); shards.splice(i, 1); }
  }
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.age += dt;
    r.mesh.scale.setScalar(1 + r.age * 4);
    r.mesh.material.opacity = Math.max(0, 0.8 - r.age * 1.6);
    if (r.age > 0.5) { scene.remove(r.mesh); ripples.splice(i, 1); }
  }
  hud();
  sync();
}
function sync() {
  const threat = hazards.find((h) => h.live && h.mesh.position.z < 2 && h.mesh.position.z > -8);
  const ball = spheres.find((s) => s.live && !s.hit && s.mesh.position.z < 2);
  const gate = gates.find((g) => g.live && g.mesh.position.z < 2 && g.mesh.position.z > -10);
  Object.assign(play, {
    ready: true, started: state.started, acted: state.acted, hp: state.hp,
    over: state.over, won: state.won, score: Math.round(state.score), act: state.act,
    px: state.x, hintX: ball ? ball.mesh.position.x : state.x,
    dangerX: threat ? threat.mesh.position.x : null, gateX: gate ? gate.mesh.position.x : null,
    hazards: hazards.filter((h) => h.live && h.mesh.position.z > -14 && h.mesh.position.z < 2).map((h) => ({ x: h.mesh.position.x, z: h.mesh.position.z })),
    gates: gates.filter((g) => g.live && g.mesh.position.z > -16 && g.mesh.position.z < 2).map((g) => ({ x: g.mesh.position.x, z: g.mesh.position.z })),
    dist: state.dist, chain: state.chain, rack: state.rack, hyper: state.hyper, bank: state.bank,
    fov: state.fov, three: play.three || '', err: play.err || '',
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

const pointer = { down: false, steerX: null };
function onDown(x) {
  audio();
  pointer.down = true;
  pointer.steerX = x / window.innerWidth;
  if (!state.started) begin();
}
function onMove(x) {
  if (!pointer.down) return;
  pointer.steerX = x / window.innerWidth;
}
function onUp() { pointer.down = false; }
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); onDown(e.clientX); });
canvas.addEventListener('pointermove', (e) => onMove(e.clientX));
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);
document.getElementById('start').addEventListener('pointerdown', () => begin());
document.getElementById('again').addEventListener('click', (e) => { e.stopPropagation(); reset(); });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  try {
    update(dt, { steerX: pointer.down ? pointer.steerX : null });
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    camera.fov = state.fov;
    camera.updateProjectionMatrix();
    camera.position.set(state.x * 0.35 + shakeX, 2.5, 6.2);
    camera.rotation.z = state.roll * 0.45;
    camera.lookAt(state.x * 0.55, 0.6, -8);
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
