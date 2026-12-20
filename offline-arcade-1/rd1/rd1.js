import * as THREE from 'three';
import { tone, noise, setBanner, setHull, setScore, pulseVignette, showEnd, play } from './shared.js';

const COURT_W = 7.4;
const COURT_L = 15.2;
const R = 0.28;

export function createRD1(scene, camera) {
  const root = new THREE.Group();
  scene.add(root);

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(COURT_W + 0.4, 0.18, COURT_L + 0.6),
    new THREE.MeshStandardMaterial({ color: 0x1a4a54, roughness: 0.42, metalness: 0.28, emissive: 0x123840, emissiveIntensity: 0.45 })
  );
  floor.position.y = -0.1;
  root.add(floor);

  const lineMat = new THREE.MeshBasicMaterial({ color: 0xd7b06a });
  const mid = new THREE.Mesh(new THREE.BoxGeometry(COURT_W - 0.4, 0.02, 0.06), lineMat);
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

  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(R, 24, 18),
    new THREE.MeshStandardMaterial({ color: 0xffc878, emissive: 0xff9a3c, emissiveIntensity: 1.15, roughness: 0.25, metalness: 0.35 })
  );
  root.add(orb);
  const orbGlow = new THREE.PointLight(0xffb15a, 2.2, 8);
  orb.add(orbGlow);

  const trail = [];
  for (let i = 0; i < 10; i++) {
    const g = new THREE.Mesh(
      new THREE.SphereGeometry(R * (0.7 - i * 0.05), 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.28 - i * 0.02 })
    );
    root.add(g);
    trail.push(g);
  }

  const preview = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x8fe0d4, transparent: true, opacity: 0.0 })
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
  const shields = [];
  for (let i = 0; i < 3; i++) {
    const sh = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.85, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xd7b06a, emissive: 0xa87438, emissiveIntensity: 0.45, metalness: 0.6, roughness: 0.25 })
    );
    rival.add(sh);
    shields.push(sh);
  }

  const prisms = [];
  for (const x of [-1.7, 1.7]) {
    const p = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({ color: 0x7fd4c8, emissive: 0x2a8a82, emissiveIntensity: 0.7, metalness: 0.4, roughness: 0.2 })
    );
    p.position.set(x, 0.55, 0.2);
    p.visible = false;
    root.add(p);
    prisms.push(p);
  }

  const shards = [];
  const state = {
    hp: 5, score: 0, act: 0, rally: 0, rivalHp: 6, rivalMax: 6,
    started: false, acted: false, over: false, won: false,
    pos: new THREE.Vector3(0, 0.55, -5.2),
    vel: new THREE.Vector3(0, 0, 0),
    spin: new THREE.Vector3(),
    live: false, bank: 0, towardPlayer: false,
    hitstop: 0, shake: 0, vignette: 0, iframe: 0,
    shieldSpin: 0, bannerT: 0, serveT: 0.4,
    fovKick: 0, camPunch: 0,
  };

  function label() { return 'RD1'; }

  function reset() {
    state.hp = 5; state.score = 0; state.act = 0; state.rally = 0;
    state.rivalHp = 6; state.rivalMax = 6;
    state.started = false; state.acted = false; state.over = false; state.won = false;
    state.live = false; state.bank = 0; state.hitstop = 0; state.shake = 0;
    state.vignette = 0; state.iframe = 0; state.serveT = 0.5; state.fovKick = 0; state.camPunch = 0;
    state.pos.set(0, 0.55, -5.2); state.vel.set(0, 0, 0); state.spin.set(0, 0, 0);
    prisms.forEach((p) => { p.visible = false; });
    document.body.className = '';
    setHull(5, 5); setScore(0); pulseVignette(0); setBanner('');
    syncPlay();
  }

  function begin() {
    if (state.started) return;
    state.started = true;
    state.acted = true;
    document.body.classList.add('playing');
    setBanner('ACT I · OPEN COURT', 1800);
    serve();
  }

  function serve() {
    state.live = true;
    state.towardPlayer = true;
    state.bank = 0;
    const speed = 6.2 * speedScale();
    state.pos.set((Math.random() - 0.5) * 1.4, 0.55, -5.1);
    state.vel.set((Math.random() - 0.5) * 1.2, 0, speed);
    state.spin.set(0, 0, 0);
    tone(240 + state.rally * 8, 0.08, 0.03, 'triangle');
  }

  function speedScale() {
    const r = state.rally;
    if (r < 2) return 1;
    if (r < 4) return 1.25;
    if (r < 7) return 1.5;
    return Math.min(2.35, 2 + (r - 7) * 0.05);
  }

  function hurt() {
    if (!state.acted || state.iframe > 0 || state.over || state.won) return;
    state.hp -= 1;
    state.iframe = 0.9;
    state.vignette = 1;
    state.shake = 0.28;
    state.camPunch = 0.35;
    tone(90, 0.16, 0.05, 'sine');
    noise(160, 0.12, 0.04);
    setHull(state.hp, 5);
    if (state.hp <= 0) end(false);
  }

  function end(won) {
    if (state.over || state.won || !state.acted) return;
    state.live = false;
    if (won) state.won = true; else state.over = true;
    showEnd(won ? 'won' : 'over', state.score, label());
    syncPlay();
  }

  function burst(x, y, z, color) {
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(
        new THREE.TetrahedronGeometry(0.12 + Math.random() * 0.08, 0),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.3 })
      );
      m.position.set(x, y, z);
      root.add(m);
      shards.push({
        mesh: m, life: 0.55, age: 0,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4, 1 + Math.random() * 2, (Math.random() - 0.5) * 4),
      });
    }
  }

  function damageRival(mult) {
    const dmg = mult;
    state.rivalHp -= dmg;
    state.score += 40 * mult * Math.max(1, state.rally);
    burst(state.pos.x, state.pos.y, state.pos.z, mult > 1 ? 0xe0b56a : 0x7fd4c8);
    tone(320 + mult * 40, 0.1, 0.04, 'triangle');
    if (state.rivalHp <= 0) {
      state.act += 1;
      if (state.act >= 3) { end(true); return; }
      state.rivalMax = state.act === 1 ? 9 : 12;
      state.rivalHp = state.rivalMax;
      prisms.forEach((p) => { p.visible = state.act >= 2; });
      setBanner(state.act === 1 ? 'ACT II · SHIELD WALL' : 'ACT III · PRISM COURT', 1800);
      tone(180, 0.25, 0.04, 'sine');
    }
    state.rally += 1;
    state.live = false;
    state.serveT = 0.45;
  }

  function strike(swipe) {
    if (!state.live || !state.towardPlayer || state.over || state.won) return false;
    if (state.pos.z < 3.3 || state.pos.z > 6.6) return false;
    const speed = Math.hypot(swipe.dx, swipe.dy) / Math.max(0.016, swipe.dt);
    const hyper = speed > 1400 && state.pos.z > 4.2 && state.pos.z < 6.1;
    const power = hyper ? 13.5 : Math.min(11.5, 7.2 + speed * 0.0022);
    const aimX = THREE.MathUtils.clamp(swipe.dx * 0.012, -1.15, 1.15);
    const curve = THREE.MathUtils.clamp(swipe.curve * 0.01, -1.4, 1.4);
    state.vel.set(aimX * power * 0.42, 0, -power * speedScale());
    state.spin.set(0, curve * 2.4, -aimX);
    state.towardPlayer = false;
    state.bank = 0;
    state.acted = true;
    if (hyper) {
      state.hitstop = 0.045;
      state.shake = 0.22;
      state.fovKick = 1;
      state.camPunch = 0.4;
      state.score += 25;
      tone(520, 0.08, 0.045, 'square');
      noise(700, 0.08, 0.03);
    } else {
      tone(280 + speedScale() * 40, 0.07, 0.03, 'triangle');
    }
    return true;
  }

  function update(dt, input) {
    if (state.hitstop > 0) { state.hitstop -= dt; return; }
    state.shake = Math.max(0, state.shake - dt);
    state.fovKick = Math.max(0, state.fovKick - dt * 2.2);
    state.camPunch = Math.max(0, state.camPunch - dt * 1.6);
    state.iframe = Math.max(0, state.iframe - dt);
    state.vignette = Math.max(0, state.vignette - dt * 1.1);
    pulseVignette(state.vignette * 0.9);
    state.shieldSpin += dt * (1.1 + state.act * 0.35);
    shields.forEach((sh, i) => {
      const a = state.shieldSpin + i * (Math.PI * 2 / 3);
      sh.position.set(Math.cos(a) * 1.15, Math.sin(a * 0.5) * 0.15, 0.85);
      sh.rotation.y = a;
    });
    body.rotation.y += dt * 0.6;
    prisms.forEach((p, i) => {
      p.rotation.y += dt * 1.4;
      p.position.y = 0.55 + Math.sin(performance.now() * 0.003 + i) * 0.08;
      const s = 1 + Math.sin(performance.now() * 0.006 + i) * 0.08;
      p.scale.setScalar(s);
    });
    zone.material.opacity = 0.45 + Math.sin(performance.now() * 0.006) * 0.3;
    walls.forEach((w) => {
      w.glow = Math.max(0, w.glow - dt * 2.4);
      w.mesh.material.emissiveIntensity = 0.25 + w.glow * 1.1;
      w.edge.material.color.setRGB(0.88, 0.7 + w.glow * 0.2, 0.4);
    });

    if (!state.started || state.over || state.won) {
      orb.position.copy(state.pos);
      syncPlay();
      return;
    }

    if (!state.live) {
      state.serveT -= dt;
      if (state.serveT <= 0) serve();
    } else {
      if (input.swipe) strike(input.swipe);
      const mag = 0.55;
      state.vel.x += state.spin.y * state.vel.z * mag * dt * 0.08;
      const spd = state.vel.length();
      if (spd > 22) state.vel.multiplyScalar(22 / spd);
      state.pos.addScaledVector(state.vel, dt);
      state.pos.x = THREE.MathUtils.clamp(state.pos.x, -COURT_W / 2 + R, COURT_W / 2 - R);
      state.pos.z = THREE.MathUtils.clamp(state.pos.z, -7.2, 7.2);
      state.pos.y = 0.55 + Math.sin(performance.now() * 0.01) * 0.04;

      const limit = COURT_W / 2 - R;
      if (state.pos.x > limit || state.pos.x < -limit) {
        state.pos.x = THREE.MathUtils.clamp(state.pos.x, -limit, limit);
        state.vel.x *= -0.98;
        state.bank += 1;
        const wall = state.pos.x > 0 ? walls[1] : walls[0];
        wall.glow = 1;
        noise(420, 0.08, 0.035);
        tone(360, 0.06, 0.025, 'sine');
      }

      if (state.act >= 2) {
        for (const p of prisms) {
          if (state.pos.distanceTo(p.position) < 0.7) {
            const n = state.pos.clone().sub(p.position).normalize();
            state.vel.reflect(n);
            state.bank += 1;
            p.scale.setScalar(1.25);
            tone(400, 0.06, 0.03, 'triangle');
          }
        }
      }

      if (!state.towardPlayer && state.pos.z < -5.5) {
        const straight = state.bank === 0 && Math.abs(state.spin.y) < 0.55 && Math.abs(state.vel.x) < 1.8;
        let blocked = false;
        if (straight) {
          for (const sh of shields) {
            const wp = new THREE.Vector3();
            sh.getWorldPosition(wp);
            if (Math.abs(state.pos.x - wp.x) < 0.62 && Math.abs(state.pos.z - wp.z) < 0.7) {
              blocked = true;
              break;
            }
          }
        }
        if (blocked) {
          state.vel.z = Math.abs(state.vel.z) * 0.92;
          state.towardPlayer = true;
          tone(160, 0.08, 0.03, 'sawtooth');
        } else if (Math.abs(state.pos.x) < COURT_W / 2 - 0.2) {
          const mult = state.bank >= 2 ? 3 : state.bank === 1 || Math.abs(state.spin.y) > 0.55 ? 2 : 1;
          damageRival(mult);
        } else {
          state.vel.z = Math.abs(state.vel.z);
          state.towardPlayer = true;
        }
      }

      if (state.towardPlayer && state.pos.z > 6.7) {
        state.live = false;
        hurt();
        state.serveT = 0.55;
      } else if (!state.towardPlayer && state.pos.z > 6.8) {
        state.vel.z = -Math.abs(state.vel.z);
      }
    }

    orb.position.copy(state.pos);
    trail.forEach((g, i) => {
      g.position.lerp(state.pos, 0.35 - i * 0.02);
      g.position.z += (i + 1) * 0.12 * (state.towardPlayer ? -1 : 1);
    });

    const showPreview = state.live && state.towardPlayer && state.pos.z > 2.2;
    preview.forEach((g, i) => {
      g.material.opacity = showPreview ? 0.55 - i * 0.05 : 0;
      g.position.set(state.pos.x * (1 - i * 0.04), 0.2, state.pos.z + i * 0.38);
    });

    setScore(state.score);
    syncPlay();
  }

  function updateShards(dt) {
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.age += dt;
      s.vel.y -= 6 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += dt * 4;
      s.mesh.material.opacity = 1;
      if (s.age > s.life) {
        root.remove(s.mesh);
        shards.splice(i, 1);
      }
    }
  }

  function frame(dt, input) {
    update(dt, input);
    updateShards(dt);
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    camera.fov = 58 + state.fovKick * 8;
    camera.updateProjectionMatrix();
    camera.position.set(shakeX, 5.1 + state.camPunch * 0.3, 11.2 + state.camPunch);
    camera.lookAt(0, 0.4, -0.6);
  }

  function syncPlay() {
    Object.assign(play, {
      mode: 'rd1', started: state.started, acted: state.acted, hp: state.hp,
      over: state.over, won: state.won, score: Math.round(state.score), act: state.act,
      orbZ: state.pos.z, towardPlayer: state.towardPlayer, live: state.live,
      rivalHp: state.rivalHp,
    });
  }

  reset();
  return { root, reset, begin, frame, label, state };
}
