import * as THREE from 'three';

const CRUISE = 32;
const ringGeo = new THREE.TorusGeometry(2.15, 0.065, 6, 18);
const ringMat = new THREE.MeshBasicMaterial({ color: 0xe2b56a });
ringGeo.userData.shared = true;
ringMat.userData.shared = true;

export function createVolley(ctx, mode) {
  const enemies = [];
  const mines = [];
  const caught = [];
  const missiles = [];
  const bolts = [];
  const pending = [];
  let seq = 1;
  let timeScale = 0.16;
  let nextWave = 0.15;
  let wave = 0;
  const recent = [];
  const api = {
    kills: 0, locks: 0, salvoFired: 0, chain: 0, caught: 0, thrown: 0, near: 0,
    update, onDrag, onLift, reset, snapshot,
  };

  function add(def) {
    const mesh = ctx.craft(def.kind || 'plane');
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    mesh.add(ring);
    const e = {
      id: seq++,
      kind: def.kind || 'plane',
      x: def.x,
      y: def.y,
      s: ctx.player.s + def.gap,
      vx: def.vx || 0,
      vy: def.vy || 0,
      vs: def.vs == null ? -16 : def.vs,
      alive: true,
      locked: false,
      lockable: def.lockable !== false,
      mine: !!def.mine,
      mesh,
      ring,
      age: 0,
      marked: false,
    };
    (e.mine ? mines : enemies).push(e);
    ctx.place(mesh, e.x, e.y, e.s, Math.PI);
    return e;
  }

  function addBolt(x, y, gap, vx) {
    const mesh = ctx.dart();
    const b = {
      id: seq++, x, y, s: ctx.player.s + gap, vx, vs: -38,
      alive: true, mesh, age: 0, marked: false, kind: 'bolt',
    };
    bolts.push(b);
    ctx.place(mesh, x, y, b.s, 0);
  }

  function heat() {
    return Math.min(3, Math.floor(ctx.runT / 8));
  }

  function spawnWave() {
    const h = heat();
    const close = -15 - h * 4;
    const gap = 58 + (wave % 3) * 8;
    if (mode === 'shear') {
      const xs = [-15, -6, 5, 14];
      xs.forEach((x, i) => {
        add({ kind: 'plane', x, y: 24 + (i % 2) * 2.2, gap, vs: close, lockable: true });
        add({ kind: 'sub', x: x * 0.8, y: 6 + (i % 2) * 1.2, gap: gap + 4, vs: close, lockable: true });
      });
      addBolt(-18, 19.4, 48, 28);
      addBolt(18, 8.2, 56, -26);
    } else if (mode === 'volley') {
      [-14, -4, 6, 15].forEach((x, i) => {
        add({ kind: i % 2 ? 'boat' : 'plane', x, y: 18.2 + (i % 2), gap, vs: close, lockable: true });
        add({ kind: 'sub', x: x + 2, y: 6.4, gap: gap + 6, vs: close * 0.8, lockable: true });
      });
      const mineX = ctx.runT > 12 ? [-6, 4, 12, -13] : [-12, 11, -17, 16];
      mineX.forEach((x, i) => {
        add({
          kind: 'mine', x, y: 4.5 + (i % 2), gap: 40 + i * 4,
          vs: -6, vy: 6.5, mine: true, lockable: false,
        });
      });
    } else {
      [-13, 12].forEach((x) => {
        [6.6, 16.8, 26.5].forEach((y, i) => {
          const kind = i === 0 ? 'sub' : i === 1 ? 'boat' : 'plane';
          add({ kind, x, y, gap: gap + i * 2, vs: close, lockable: true });
        });
      });
      [-8, 0, 8].forEach((x, i) => {
        add({ kind: 'plane', x, y: 28 - i, gap: gap + 10, vs: close, lockable: true });
      });
      addBolt(0, 30, 34, 0);
      addBolt(-20, 9, 42, 30);
    }
    wave += 1;
  }

  function stepTime(dt) {
    const g = ctx.finger();
    const moving = !!(g && !g.button && g.flowUntil > performance.now());
    const want = moving ? 1 : 0.16;
    timeScale += (want - timeScale) * (1 - Math.exp(-Math.max(dt, 0.016) * 42));
    ctx.timeScale = timeScale;
    const deep = ctx.player.y < ctx.water;
    ctx.mood = (deep ? 0.62 : 0.94) * (timeScale > 0.55 ? 1 : 0.78);
    ctx.setTempo(timeScale > 0.55 ? 'FLOW' : 'SLOW');
    return dt * timeScale;
  }

  function paintLocks() {
    const g = ctx.finger();
    if (!g || g.button) return;
    const reach = mode === 'plunge' ? 98 : 80;
    let n = 0;
    for (const e of enemies) if (e.alive && e.locked) n += 1;
    for (const e of enemies) {
      if (!e.alive || !e.lockable || e.locked || n >= 8) continue;
      const p = ctx.screen(e.x, e.y, e.s);
      if (!p) continue;
      if (Math.hypot(p.x - g.x, p.y - g.y) <= reach) {
        e.locked = true;
        n += 1;
        ctx.sfx.lock();
      }
    }
    if (mode === 'volley') {
      for (const m of mines) {
        if (!m.alive || caught.length >= 8) continue;
        const p = ctx.screen(m.x, m.y, m.s);
        if (!p) continue;
        if (Math.hypot(p.x - g.x, p.y - g.y) <= 76) {
          m.alive = false;
          caught.push(m);
          ctx.sfx.tone(640, 0.05, 0.016);
        }
      }
    }
    api.locks = n;
    api.caught = caught.length;
  }

  function kill(e, fromChain, fat) {
    if (!e || !e.alive) return;
    e.alive = false;
    e.locked = false;
    if (e.ring) e.ring.visible = false;
    ctx.remove(e.mesh);
    ctx.explode(e.x, e.y, e.s, fat ? 1.55 : fromChain ? 1.25 : 1.05);
    api.kills += 1;
    ctx.addScore(fat ? 240 : fromChain ? 170 : 130);
    if (!fromChain) {
      recent.push(ctx.runT);
      for (let i = recent.length - 1; i >= 0; i--) {
        if (ctx.runT - recent[i] > 0.85) recent.splice(i, 1);
      }
      let n = 0;
      const chainNow = recent.length >= 2 || fat;
      if (chainNow) {
        api.chain += 1;
        ctx.callout(api.chain > 1 ? 'CHAIN ×' + api.chain : 'CHAIN');
        ctx.addScore(200);
      }
      for (const o of enemies) {
        if (!o.alive || n >= 6) continue;
        const dist = Math.hypot(o.x - e.x, o.y - e.y, o.s - e.s);
        const column = mode === 'shear' && Math.abs(o.x - e.x) < 8 && Math.abs(o.s - e.s) < 16 && Math.abs(o.y - e.y) > 6;
        if (dist < (fat ? 18 : 14) || column) {
          n += 1;
          pending.push({ id: o.id, at: ctx.runT + 0.07 * n, fat: false });
        }
      }
      if (mode === 'shear') {
        ctx.explode(e.x, ctx.water, e.s, 0.9);
      }
    }
  }

  function launch(mesh, target, delay, mine) {
    missiles.push({
      mesh,
      target,
      delay,
      mine,
      x: ctx.player.x,
      y: ctx.player.y,
      s: ctx.player.s,
      alive: true,
      age: 0,
    });
  }

  function onLift() {
    const targets = enemies.filter((e) => e.alive && e.locked);
    targets.forEach((e, i) => {
      e.locked = false;
      launch(ctx.dart(), e, i * 0.035, false);
    });
    let flung = 0;
    if (mode === 'volley' && caught.length) {
      const pack = caught.splice(0, caught.length);
      flung = pack.length;
      api.thrown += flung;
      pack.forEach((m, i) => {
        const target = targets.length ? targets[i % targets.length] : null;
        launch(m.mesh, target, 0.04 + i * 0.045, true);
      });
    }
    api.locks = enemies.filter((e) => e.alive && e.locked).length;
    api.caught = caught.length;
    const shots = targets.length + flung;
    if (!shots) return;
    api.salvoFired += shots;
    ctx.sfx.fire();
    ctx.shake(0.05);
  }

  function update(dt) {
    const sim = stepTime(dt);
    const fly = dt * (0.55 + 0.45 * timeScale);
    ctx.player.s += CRUISE * sim;
    if (ctx.runT >= nextWave && enemies.length < 16) {
      spawnWave();
      nextWave += mode === 'plunge' ? 1.55 : 1.35;
    }
    paintLocks();
    const moveBody = (e) => {
      e.age += sim;
      e.s += (CRUISE + e.vs) * sim;
      e.x += (e.vx || 0) * sim;
      e.y += (e.vy || 0) * sim;
    };
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e.alive) { enemies.splice(i, 1); continue; }
      moveBody(e);
      e.ring.visible = e.locked;
      if (e.locked) e.ring.scale.setScalar(1 + Math.sin(ctx.runT * 10 + e.id) * 0.08);
      ctx.place(e.mesh, e.x, e.y, e.s, Math.PI);
      if (e.s < ctx.player.s - 20) {
        e.alive = false;
        ctx.remove(e.mesh);
        enemies.splice(i, 1);
        continue;
      }
      if (Math.hypot(ctx.player.x - e.x, ctx.player.y - e.y, ctx.player.s - e.s) < 2.3) {
        ctx.damage();
        kill(e, false, false);
      }
    }
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i];
      if (!m.alive) { mines.splice(i, 1); continue; }
      moveBody(m);
      ctx.place(m.mesh, m.x, m.y, m.s, 0);
      if (m.y > 24 || m.s < ctx.player.s - 16) {
        m.alive = false;
        ctx.remove(m.mesh);
        mines.splice(i, 1);
        continue;
      }
      if (Math.hypot(ctx.player.x - m.x, ctx.player.y - m.y, ctx.player.s - m.s) < 2.15) {
        ctx.damage();
        m.alive = false;
        ctx.remove(m.mesh);
        ctx.explode(m.x, m.y, m.s, 1.2);
        mines.splice(i, 1);
      }
    }
    caught.forEach((m, i) => {
      const spread = (i - (caught.length - 1) / 2) * 1.15;
      ctx.place(m.mesh, ctx.player.x + spread, ctx.player.y + 0.6, ctx.player.s - 2.4 - i * 0.55, 0.4);
    });
    for (let i = pending.length - 1; i >= 0; i--) {
      const job = pending[i];
      if (ctx.runT < job.at) continue;
      pending.splice(i, 1);
      kill(enemies.find((o) => o.id === job.id), true, job.fat);
    }
    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i];
      m.age += fly;
      m.delay -= fly;
      if (m.delay > 0) {
        ctx.place(m.mesh, m.x, m.y, m.s, 0);
        continue;
      }
      let goal = m.target && m.target.alive ? m.target : null;
      if (!goal) goal = enemies.find((e) => e.alive) || null;
      if (m.target && !m.target.alive) m.target = goal;
      if (!goal) {
        ctx.explode(m.x, m.y, m.s, m.mine ? 1.2 : 0.7);
        ctx.remove(m.mesh);
        missiles.splice(i, 1);
        continue;
      }
      const dx = goal.x - m.x;
      const dy = goal.y - m.y;
      const ds = goal.s - m.s;
      const len = Math.hypot(dx, dy, ds) || 1;
      const step = Math.min(len, (m.mine ? 150 : 170) * fly);
      const prevY = m.y;
      m.x += (dx / len) * step;
      m.y += (dy / len) * step;
      m.s += (ds / len) * step;
      if ((prevY - ctx.water) * (m.y - ctx.water) < 0) ctx.splash(m.x, m.s);
      ctx.place(m.mesh, m.x, m.y, m.s, Math.atan2(dx, ds));
      if (len < 2.3 || m.age > 3.2) {
        ctx.remove(m.mesh);
        missiles.splice(i, 1);
        kill(goal, false, !!m.mine);
      }
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      if (!b.alive) { bolts.splice(i, 1); continue; }
      b.age += sim;
      b.s += (CRUISE + (b.vs || 0)) * sim;
      b.x += b.vx * sim;
      ctx.place(b.mesh, b.x, b.y, b.s, Math.atan2(b.vx, 0.2));
      const d = Math.hypot(ctx.player.x - b.x, ctx.player.y - b.y, ctx.player.s - b.s);
      if (d < 1.65) {
        b.alive = false;
        ctx.remove(b.mesh);
        ctx.explode(b.x, b.y, b.s, 0.85);
        ctx.damage();
        bolts.splice(i, 1);
        continue;
      }
      if (!b.marked && d < 4.1) {
        b.marked = true;
        api.near += 1;
        ctx.addScore(40);
        ctx.sfx.tone(480, 0.04, 0.012);
      }
      if (b.age > 4 || Math.abs(b.x) > 40) {
        b.alive = false;
        ctx.remove(b.mesh);
        bolts.splice(i, 1);
      }
    }
  }

  function onDrag() { paintLocks(); }

  function reset() {
    for (const list of [enemies, mines, caught, missiles, bolts]) {
      for (const e of list) if (e.mesh) ctx.remove(e.mesh);
      list.length = 0;
    }
    pending.length = 0;
    recent.length = 0;
    seq = 1;
    timeScale = 0.16;
    ctx.timeScale = timeScale;
    nextWave = 0.15;
    wave = 0;
    api.kills = 0;
    api.locks = 0;
    api.salvoFired = 0;
    api.chain = 0;
    api.caught = 0;
    api.thrown = 0;
    api.near = 0;
    ctx.setLocks([]);
    ctx.setTempo('SLOW');
    spawnWave();
  }

  function snapshot() {
    const marks = [];
    let n = 0;
    const out = [];
    const push = (e, kind) => {
      if (!e.alive && kind !== 'caught') return;
      const screen = ctx.screen(e.x, e.y, e.s);
      if (e.locked) {
        n += 1;
        if (screen) marks.push({ x: screen.x, y: screen.y, n });
      }
      out.push({
        id: e.id, x: e.x, y: e.y, s: e.s, alive: e.alive !== false,
        kind, locked: !!e.locked, screen,
        gap: e.s - ctx.player.s,
      });
    };
    for (const e of enemies) push(e, e.kind);
    for (const m of mines) push(m, 'mine');
    for (const m of caught) push(m, 'caught');
    for (const b of bolts) push(b, 'bolt');
    api.locks = n;
    ctx.setLocks(marks);
    return out;
  }

  reset();
  return api;
}
