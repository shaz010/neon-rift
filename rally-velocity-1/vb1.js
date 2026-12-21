import * as THREE from 'three';
import { tone, noise, setBanner, setHull, setScore, pulseVignette, showEnd, play } from './shared.js';

export function createVB1(scene, camera) {
  const root = new THREE.Group();
  scene.add(root);

  const track = new THREE.Mesh(
    new THREE.BoxGeometry(13.2, 0.3, 90),
    new THREE.MeshStandardMaterial({ color: 0x1a4650, roughness: 0.48, metalness: 0.28, emissive: 0x12343c, emissiveIntensity: 0.42 })
  );
  track.position.set(0, -0.2, -28);
  root.add(track);

  const rails = [];
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.7, 90),
      new THREE.MeshStandardMaterial({ color: 0xc4a06a, emissive: 0x8a6230, emissiveIntensity: 0.4, metalness: 0.55, roughness: 0.28 })
    );
    rail.position.set(side * 6.5, 0.25, -28);
    root.add(rail);
    rails.push(rail);
  }

  const arches = [];
  for (let i = 0; i < 10; i++) {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(4.6, 0.07, 8, 24, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x9ee6da })
    );
    arch.rotation.z = Math.PI;
    arch.position.set(0, 0.2, -6 - i * 8);
    root.add(arch);
    arches.push(arch);
  }

  const craft = new THREE.Group();
  root.add(craft);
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
  const shards = [];

  const state = {
    hp: 5, score: 0, act: 0, chain: 0,
    started: false, acted: false, over: false, won: false,
    x: 0, vx: 0, roll: 0, speed: 10, dist: 0,
    spawnT: 0.12, vignette: 0, iframe: 0, shake: 0, boost: 0,
    fov: 62,
  };

  function label() { return 'VB1'; }

  function clearList(list) {
    for (const item of list) root.remove(item.mesh);
    list.length = 0;
  }

  function reset() {
    state.hp = 5; state.score = 0; state.act = 0; state.chain = 0;
    state.started = false; state.acted = false; state.over = false; state.won = false;
    state.x = 0; state.vx = 0; state.roll = 0; state.speed = 10; state.dist = 0;
    state.spawnT = 0.12; state.vignette = 0; state.iframe = 0; state.shake = 0; state.boost = 0; state.fov = 62;
    clearList(spheres); clearList(targets); clearList(hazards);
    document.body.className = '';
    setHull(5, 5); setScore(0); pulseVignette(0); setBanner('');
    syncPlay();
  }

  function begin() {
    if (state.started) return;
    state.started = true;
    state.acted = true;
    document.body.classList.add('playing');
    setBanner('ACT I · CUSHION RUN', 1800);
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
    setHull(state.hp, 5);
    if (state.hp <= 0) end(false);
  }

  function end(won) {
    if (state.over || state.won || !state.acted) return;
    if (won) state.won = true; else state.over = true;
    showEnd(won ? 'won' : 'over', state.score, label());
    syncPlay();
  }

  function addSphere(x, z, rack) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0xe8c27a, emissive: 0xc4843a, emissiveIntensity: 0.7, metalness: 0.7, roughness: 0.22 })
    );
    mesh.position.set(x, 0.45, z);
    root.add(mesh);
    spheres.push({ mesh, vx: 0, vz: 0, live: true, rack: !!rack, hit: false });
  }

  function addTarget(x, z) {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.4, 0),
      new THREE.MeshStandardMaterial({ color: 0x7fd4c8, emissive: 0x2f9a90, emissiveIntensity: 0.85, metalness: 0.4, roughness: 0.22 })
    );
    mesh.position.set(x, 0.55, z);
    root.add(mesh);
    targets.push({ mesh, live: true });
  }

  function addHazard(x, z, red) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 1.3, 8),
      new THREE.MeshStandardMaterial({
        color: red ? 0xc45a4a : 0x8aa0a8, emissive: red ? 0x8a3028 : 0x243840, emissiveIntensity: 0.45, metalness: 0.35, roughness: 0.4,
      })
    );
    mesh.position.set(x, 0.55, z);
    root.add(mesh);
    hazards.push({ mesh, live: true, red: !!red });
  }

  function burst(pos, color) {
    for (let i = 0; i < 7; i++) {
      const mesh = new THREE.Mesh(
        new THREE.TetrahedronGeometry(0.11, 0),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.4 })
      );
      mesh.position.copy(pos);
      root.add(mesh);
      shards.push({ mesh, age: 0, life: 0.5, vel: new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3) });
    }
  }

  function spawnWave() {
    const z = -28;
    const lane = (Math.random() - 0.5) * 8;
    if (state.act >= 2 && Math.random() < 0.45) {
      for (let i = -1; i <= 1; i++) addSphere(lane + i * 0.9, z - i * 0.4, true);
      addTarget(lane, z - 6);
      addTarget(lane + 1.6, z - 7.2);
    } else {
      addSphere(lane, z, false);
      addTarget(THREE.MathUtils.clamp(lane + (Math.random() < 0.5 ? -2.4 : 2.4), -5, 5), z - 5.5);
    }
    if (state.dist > 40) {
      const gap = state.act === 0 ? 3.4 : state.act === 1 ? 2.6 : 2.1;
      const hx = (Math.random() - 0.5) * 6;
      addHazard(hx - gap, z - 2, false);
      addHazard(hx + gap, z - 2, state.act > 0);
    }
  }

  function update(dt, input) {
    state.shake = Math.max(0, state.shake - dt);
    state.iframe = Math.max(0, state.iframe - dt);
    state.vignette = Math.max(0, state.vignette - dt * 1.1);
    state.boost = Math.max(0, state.boost - dt * 0.7);
    pulseVignette(state.vignette * 0.9);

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
      state.fov += ((62 + state.boost * 14 + state.act * 2) - state.fov) * Math.min(1, dt * 3);

      const nextAct = state.dist > 220 ? 2 : state.dist > 100 ? 1 : 0;
      if (nextAct !== state.act) {
        state.act = nextAct;
        setBanner(state.act === 1 ? 'ACT II · BANKED RUSH' : 'ACT III · RACK BREAK', 1800);
      }
      if (state.dist > 560) end(true);

      state.spawnT -= dt;
      if (state.spawnT <= 0) {
        state.spawnT = Math.max(0.55, 1.15 - state.act * 0.18);
        spawnWave();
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
      } else {
        s.mesh.position.z += move;
      }
      if (Math.abs(s.mesh.position.x) > 6.05) {
        s.mesh.position.x = THREE.MathUtils.clamp(s.mesh.position.x, -6.05, 6.05);
        s.vx *= -1;
        tone(300, 0.05, 0.025, 'sine');
      }
      s.mesh.rotation.x += dt * 3;
      if (!s.hit && Math.abs(s.mesh.position.z - craft.position.z) < 0.85 && Math.abs(s.mesh.position.x - state.x) < 0.85) {
        s.hit = true;
        const impact = (s.mesh.position.x - state.x);
        s.vx = impact * 6 + state.vx * 0.15;
        s.vz = -16 - state.boost * 4;
        state.score += 15;
        tone(240, 0.07, 0.03, 'triangle');
      }
      if (s.mesh.position.z > 6 || s.mesh.position.z < -60) s.live = false;
    }

    for (const t of targets) {
      if (!t.live) continue;
      t.mesh.position.z += move;
      t.mesh.rotation.y += dt * 1.6;
      const pulse = 1 + Math.sin(performance.now() * 0.007) * 0.1;
      t.mesh.scale.setScalar(pulse);
      for (const s of spheres) {
        if (!s.live || !s.hit) continue;
        if (s.mesh.position.distanceTo(t.mesh.position) < 0.85) {
          t.live = false;
          t.mesh.visible = false;
          state.chain += 1;
          state.score += 50 * state.chain;
          state.boost = Math.min(1.4, state.boost + 0.45);
          burst(t.mesh.position, 0x7fd4c8);
          tone(360 + state.chain * 30, 0.09, 0.035, 'triangle');
        }
      }
      if (t.mesh.position.z > 6) t.live = false;
    }

    for (let i = 0; i < spheres.length; i++) {
      for (let j = i + 1; j < spheres.length; j++) {
        const a = spheres[i], b = spheres[j];
        if (!a.live || !b.live || (!a.hit && !b.hit)) continue;
        if (a.mesh.position.distanceTo(b.mesh.position) < 0.8) {
          const n = a.mesh.position.clone().sub(b.mesh.position).normalize();
          a.vx += n.x * 4; b.vx -= n.x * 4;
          a.hit = true; b.hit = true;
          a.vz = Math.min(a.vz, -12); b.vz = Math.min(b.vz, -12);
          state.chain += 1;
          state.score += 30 * state.chain;
          tone(420, 0.06, 0.03, 'square');
        }
      }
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
      if (s.age > s.life) { root.remove(s.mesh); shards.splice(i, 1); }
    }

    setScore(state.score);
    syncPlay();
  }

  function frame(dt, input) {
    update(dt, input);
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    camera.fov = state.fov;
    camera.updateProjectionMatrix();
    camera.position.set(state.x * 0.35 + shakeX, 2.5, 6.2);
    camera.rotation.z = state.roll * 0.45;
    camera.lookAt(state.x * 0.55, 0.6, -8);
  }

  function syncPlay() {
    const threat = hazards.find((h) => h.live && h.mesh.position.z < 2 && h.mesh.position.z > -8);
    const ball = spheres.find((s) => s.live && !s.hit && s.mesh.position.z < 2);
    Object.assign(play, {
      mode: 'vb1', started: state.started, acted: state.acted, hp: state.hp,
      over: state.over, won: state.won, score: Math.round(state.score), act: state.act,
      px: state.x, hintX: ball ? ball.mesh.position.x : state.x,
      dangerX: threat ? threat.mesh.position.x : null, dist: state.dist, chain: state.chain,
    });
  }

  reset();
  return { root, reset, begin, frame, label, state };
}
