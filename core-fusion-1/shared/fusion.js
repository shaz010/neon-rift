import * as THREE from 'three';

const CRUISE = 30;
const ringGeo = new THREE.TorusGeometry(2.2, 0.07, 6, 18);
const ringMat = new THREE.MeshBasicMaterial({ color: 0xe2b56a });
ringGeo.userData.shared = true;
ringMat.userData.shared = true;

export function createFusion(ctx, mode) {
  const enemies = [];
  const mines = [];
  const caught = [];
  const missiles = [];
  const bolts = [];
  const pending = [];
  let seq = 1;
  let timeScale = 0.22;
  let nextWave = 3.2;
  let wave = 0;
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
      x: def.x, y: def.y,
      s: ctx.player.s + def.gap,
      vx: def.vx || 0, vy: def.vy || 0,
      vs: def.vs == null ? -12 : def.vs,
      alive: true, locked: false,
      lockable: def.lockable !== false,
      mine: !!def.mine,
      col: def.col || 0,
      mesh, ring, age: 0,
    };
    (e.mine ? mines : enemies).push(e);
    ctx.place(mesh, e.x, e.y, e.s, Math.PI);
    return e;
  }

  function opener() {
    if (mode === 'sweep') {
      [-10, -3, 4, 11].forEach((x, i) => {
        add({ kind: 'plane', x, y: 22 + (i % 2), gap: 24, vs: -8, lockable: true });
        add({ kind: 'sub', x: x * 0.85, y: 6.2, gap: 26, vs: -8, lockable: true });
      });
    } else if (mode === 'volley') {
      [-8, 7].forEach((x, i) => {
        add({ kind: 'plane', x, y: 21, gap: 28, vs: -6, lockable: true, col: i });
        add({ kind: 'boat', x, y: 14.2, gap: 28, vs: -6, lockable: true, col: i });
        add({ kind: 'sub', x, y: 6.4, gap: 30, vs: -6, lockable: true, col: i });
      });
      [-6, 5, 0].forEach((x, i) => {
        add({ kind: 'mine', x, y: 5 + i * 0.4, gap: 18 + i * 3, vs: -4, vy: 4.2, mine: true, lockable: false });
      });
    } else {
      [0].forEach((x) => {
        add({ kind: 'plane', x, y: 26, gap: 22, vs: -4, lockable: true, col: 1 });
        add({ kind: 'boat', x, y: 16.5, gap: 22, vs: -4, lockable: true, col: 1 });
        add({ kind: 'sub', x, y: 6.5, gap: 22, vs: -4, lockable: true, col: 1 });
      });
    }
  }

  function laterWave() {
    const gap = 48 + (wave % 2) * 6;
    const drift = -10 - Math.min(8, wave);
    if (mode === 'sweep') {
      [-12, 0, 12].forEach((x) => {
        add({ kind: 'plane', x, y: 23, gap, vs: drift, lockable: true });
        add({ kind: 'sub', x: x * 0.7, y: 6, gap: gap + 2, vs: drift, lockable: true });
      });
    } else if (mode === 'volley') {
      [-11, 10].forEach((x, i) => {
        add({ kind: 'plane', x, y: 22, gap, vs: drift, lockable: true, col: i + 2 });
        add({ kind: 'sub', x, y: 6.2, gap: gap + 3, vs: drift, lockable: true, col: i + 2 });
      });
      [-9, 2, 8].forEach((x, i) => {
        add({ kind: 'mine', x, y: 5, gap: 34 + i * 4, vs: -5, vy: 5, mine: true, lockable: false });
      });
    } else {
      [-9, 9].forEach((x, col) => {
        [6.4, 16, 25].forEach((y, i) => {
          const kind = i === 0 ? 'sub' : i === 1 ? 'boat' : 'plane';
          add({ kind, x, y, gap: gap + i, vs: drift, lockable: true, col });
        });
      });
    }
    if (ctx.runT > 8) {
      addBolt(-16, 20, 36, 18);
      addBolt(16, 8, 40, -16);
    }
    wave += 1;
  }

  function addBolt(x, y, gap, vx) {
    const mesh = ctx.dart();
    const b = { id: seq++, x, y, s: ctx.player.s + gap, vx, vs: -34, alive: true, mesh, age: 0, kind: 'bolt' };
    bolts.push(b);
    ctx.place(mesh, x, y, b.s, 0);
  }

  function stepTime(dt) {
    const g = ctx.finger();
    const moving = !!(g && !g.button && g.flowUntil > performance.now());
    const want = moving ? 1 : 0.18;
    timeScale += (want - timeScale) * (1 - Math.exp(-Math.max(dt, 0.016) * 36));
    ctx.timeScale = timeScale;
    ctx.mood = (ctx.player.y < ctx.water ? 0.6 : 0.92) * (timeScale > 0.55 ? 1 : 0.76);
    ctx.setTempo(timeScale > 0.55 ? 'FLOW' : 'SLOW');
    return dt * timeScale;
  }

  function paintLocks() {
    const g = ctx.finger();
    if (!g || g.button) return;
    const reach = mode === 'column' ? 130 : mode === 'sweep' ? 118 : 96;
    let n = 0;
    for (const e of enemies) if (e.alive && e.locked) n += 1;
    for (const e of enemies) {
      if (!e.alive || !e.lockable || e.locked || n >= 9) continue;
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
        if (!m.alive || caught.length >= 6) continue;
        const p = ctx.screen(m.x, m.y, m.s);
        if (!p) continue;
        if (Math.hypot(p.x - g.x, p.y - g.y) <= 100) {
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
    ctx.explode(e.x, e.y, e.s, fat ? 1.7 : fromChain ? 1.3 : 1.05);
    if (e.y > ctx.water && mode !== 'column') ctx.explode(e.x, ctx.water, e.s, 0.85);
    api.kills += 1;
    ctx.addScore(fat ? 280 : fromChain ? 180 : 140);
    if (fromChain) return;
    let n = 0;
    for (const o of enemies) {
      if (!o.alive || o === e || n >= 5) continue;
      const column = Math.abs(o.x - e.x) < 7 && Math.abs(o.s - e.s) < 14 && Math.abs(o.y - e.y) > 4;
      const near = Math.hypot(o.x - e.x, o.y - e.y, (o.s - e.s) * 0.35) < (fat ? 16 : 11);
      if (column || (mode !== 'column' && near)) {
        n += 1;
        pending.push({ id: o.id, at: ctx.runT + 0.12 * n, fat: false });
      }
    }
    if (n) {
      api.chain += 1;
      ctx.callout(api.chain > 1 ? '×' + api.chain : 'CHAIN');
      ctx.addScore(160);
    }
  }

  function launch(mesh, target, delay, mine) {
    missiles.push({
      mesh, target, delay, mine,
      x: ctx.player.x, y: ctx.player.y, s: ctx.player.s,
      alive: true, age: 0,
    });
  }

  function onLift() {
    const targets = enemies.filter((e) => e.alive && e.locked);
    targets.forEach((e, i) => {
      e.locked = false;
      launch(ctx.dart(), e, i * 0.04, false);
    });
    let flung = 0;
    if (mode === 'volley' && caught.length) {
      const pack = caught.splice(0, caught.length);
      flung = pack.length;
      api.thrown += flung;
      pack.forEach((m, i) => {
        const target = targets.length ? targets[i % targets.length] : enemies.find((e) => e.alive) || null;
        launch(m.mesh, target, 0.05 + i * 0.05, true);
      });
    }
    api.locks = 0;
    api.caught = caught.length;
    if (!targets.length && !flung) return;
    api.salvoFired += targets.length + flung;
    ctx.sfx.fire();
    ctx.shake(0.06);
  }

  function onDrag() { paintLocks(); }

  function moveBody(e, sim) {
    e.age += sim;
    e.s += (CRUISE + e.vs) * sim;
    e.x += (e.vx || 0) * sim;
    e.y += (e.vy || 0) * sim;
  }

  function update(dt) {
    const sim = stepTime(dt);
    const fly = dt * (0.5 + 0.5 * timeScale);
    ctx.player.s += CRUISE * sim;
    if (ctx.runT >= nextWave && enemies.length < 14) {
      laterWave();
      nextWave = ctx.runT + (mode === 'column' ? 2.4 : 2);
    }
    paintLocks();
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e.alive) { enemies.splice(i, 1); continue; }
      moveBody(e, sim);
      e.ring.visible = e.locked;
      if (e.locked) e.ring.scale.setScalar(1 + Math.sin(ctx.runT * 9 + e.id) * 0.1);
      ctx.place(e.mesh, e.x, e.y, e.s, Math.PI);
      if (e.s < ctx.player.s - 18) {
        e.alive = false;
        ctx.remove(e.mesh);
        enemies.splice(i, 1);
        continue;
      }
      if (Math.hypot(ctx.player.x - e.x, ctx.player.y - e.y, ctx.player.s - e.s) < 2.2) {
        ctx.damage();
        kill(e, false, false);
      }
    }
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i];
      if (!m.alive) { mines.splice(i, 1); continue; }
      moveBody(m, sim);
      ctx.place(m.mesh, m.x, m.y, m.s, 0);
      if (m.y > 22 || m.s < ctx.player.s - 14) {
        m.alive = false;
        ctx.remove(m.mesh);
        mines.splice(i, 1);
      }
    }
    caught.forEach((m, i) => {
      const spread = (i - (caught.length - 1) / 2) * 1.2;
      ctx.place(m.mesh, ctx.player.x + spread, ctx.player.y + 0.7, ctx.player.s - 2.2, 0.4);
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
      if (m.delay > 0) { ctx.place(m.mesh, m.x, m.y, m.s, 0); continue; }
      let goal = m.target && m.target.alive ? m.target : null;
      if (!goal) goal = enemies.find((e) => e.alive) || null;
      if (!goal) {
        ctx.explode(m.x, m.y, m.s, m.mine ? 1.3 : 0.7);
        ctx.remove(m.mesh);
        missiles.splice(i, 1);
        continue;
      }
      const dx = goal.x - m.x, dy = goal.y - m.y, ds = goal.s - m.s;
      const len = Math.hypot(dx, dy, ds) || 1;
      const step = Math.min(len, (m.mine ? 140 : 160) * fly);
      const prevY = m.y;
      m.x += (dx / len) * step;
      m.y += (dy / len) * step;
      m.s += (ds / len) * step;
      if ((prevY - ctx.water) * (m.y - ctx.water) < 0) ctx.splash(m.x, m.s);
      ctx.place(m.mesh, m.x, m.y, m.s, Math.atan2(dx, ds));
      if (len < 2.4 || m.age > 3) {
        ctx.remove(m.mesh);
        missiles.splice(i, 1);
        kill(goal, false, !!m.mine || mode === 'column');
      }
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      if (!b.alive) { bolts.splice(i, 1); continue; }
      b.age += sim;
      b.s += (CRUISE + b.vs) * sim;
      b.x += b.vx * sim;
      ctx.place(b.mesh, b.x, b.y, b.s, Math.atan2(b.vx, 0.2));
      if (Math.hypot(ctx.player.x - b.x, ctx.player.y - b.y, ctx.player.s - b.s) < 1.6) {
        b.alive = false;
        ctx.remove(b.mesh);
        ctx.explode(b.x, b.y, b.s, 0.8);
        ctx.damage();
        bolts.splice(i, 1);
        continue;
      }
      if (b.age > 4) {
        b.alive = false;
        ctx.remove(b.mesh);
        bolts.splice(i, 1);
      }
    }
  }

  function reset() {
    for (const list of [enemies, mines, caught, missiles, bolts]) {
      for (const e of list) if (e.mesh) ctx.remove(e.mesh);
      list.length = 0;
    }
    pending.length = 0;
    seq = 1;
    timeScale = 0.22;
    ctx.timeScale = timeScale;
    nextWave = 3.4;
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
    opener();
  }

  function snapshot() {
    const marks = [];
    const out = [];
    let n = 0;
    const push = (e, kind) => {
      if (e.alive === false && kind !== 'caught') return;
      const screen = ctx.screen(e.x, e.y, e.s);
      if (e.locked && screen) {
        n += 1;
        marks.push({ x: screen.x, y: screen.y, n });
      }
      out.push({ id: e.id, kind, locked: !!e.locked, screen, alive: e.alive !== false });
    };
    for (const e of enemies) push(e, e.kind);
    for (const m of mines) push(m, 'mine');
    for (const m of caught) push(m, 'caught');
    api.locks = enemies.filter((e) => e.alive && e.locked).length;
    ctx.setLocks(marks);
    return out;
  }

  reset();
  return api;
}
