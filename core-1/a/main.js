import * as THREE from 'three';
import { mount } from '../shared/world.js';

const SAFE = [
  [[-12, 21.2], [0, 23.5], [12, 21.2]],
  [[-15, 20.8], [-6, 22.7], [5, 21.1], [14, 23.3]],
  [[-16, 21], [-8, 23.2], [0, 21.5], [8, 23], [16, 21]],
  [[-14, 20.7], [-4, 22.9], [6, 20.9], [15, 23.1], [-9, 24], [2, 22.2]],
];
const HOT = [
  [[-14, 16.2], [-6, 18.2], [2, 16.3], [11, 18], [-2, 21.4], [16, 20.6]],
  [[-16, 15.8], [-8, 17.2], [0, 16], [8, 17.4], [15, 15.7], [-4, 21], [7, 22.4]],
  [[-12, 16], [-4, 16.2], [4, 16], [12, 16.3], [0, 19.2], [-8, 22], [8, 22.2], [-18, 18]],
];

const ringGeo = new THREE.TorusGeometry(2.15, 0.07, 6, 20);
const ringMat = new THREE.MeshBasicMaterial({ color: 0xe2b56a });
ringGeo.userData.shared = true;
ringMat.userData.shared = true;

mount({
  id: 'a',
  title: 'LOCK-ON SWEEP',
  line: 'Drag across enemies to lock them, then lift to fire.',
  duration: 48,
  setup(ctx) {
    const enemies = [];
    const missiles = [];
    const pending = [];
    let seq = 1;
    let nextWave = 0.15;
    let wave = 0;
    const recent = [];
    const api = {
      kills: 0, locks: 0, salvoFired: 0, chain: 0, dashing: false,
      update, onDrag, onLift, reset, snapshot,
    };

    function spawn(pattern) {
      const base = ctx.player.s + 62;
      pattern.forEach((pair, i) => {
        const mesh = ctx.craft('plain');
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.visible = false;
        mesh.add(ring);
        enemies.push({
          id: seq++,
          x: pair[0],
          y: pair[1],
          s: base + i * 0.3,
          alive: true,
          locked: false,
          mesh,
          ring,
          kind: 'plain',
          armored: false,
        });
      });
    }

    function paintLocks() {
      const g = ctx.finger();
      if (!g || g.button) return;
      let n = 0;
      for (const e of enemies) if (e.alive && e.locked) n += 1;
      for (const e of enemies) {
        if (!e.alive || e.locked || n >= 8) continue;
        const p = ctx.screen(e.x, e.y, e.s);
        if (!p) continue;
        if (Math.hypot(p.x - g.x, p.y - g.y) <= 80) {
          e.locked = true;
          n += 1;
          ctx.sfx.lock();
        }
      }
      api.locks = n;
    }

    function kill(e, fromChain) {
      if (!e || !e.alive) return;
      e.alive = false;
      e.locked = false;
      ctx.remove(e.mesh);
      ctx.explode(e.x, e.y, e.s, fromChain ? 1.2 : 1);
      api.kills += 1;
      ctx.addScore(fromChain ? 160 : 110);
      recent.push(ctx.runT);
      for (let i = recent.length - 1; i >= 0; i--) {
        if (ctx.runT - recent[i] > 0.75) recent.splice(i, 1);
      }
      if (!fromChain && recent.length >= 3) {
        api.chain += 1;
        ctx.callout('CHAIN');
        ctx.addScore(240);
        let n = 0;
        for (const o of enemies) {
          if (!o.alive || n >= 6) continue;
          if (Math.hypot(o.x - e.x, o.y - e.y, o.s - e.s) < 18) {
            n += 1;
            pending.push({ id: o.id, at: ctx.runT + 0.08 * n });
          }
        }
      }
    }

    function update(dt) {
      ctx.timeScale = 1;
      ctx.mood = 0.92;
      ctx.player.s += 34 * dt;
      if (ctx.runT >= nextWave) {
        const hot = ctx.runT > 12;
        const bank = hot ? HOT : SAFE;
        spawn(bank[wave % bank.length]);
        wave += 1;
        nextWave += hot ? 3.05 : 2.45;
      }
      paintLocks();
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (!e.alive) { enemies.splice(i, 1); continue; }
        e.ring.visible = e.locked;
        if (e.locked) {
          const p = 1 + Math.sin(ctx.runT * 9 + e.id) * 0.06;
          e.ring.scale.setScalar(p);
        }
        ctx.place(e.mesh, e.x, e.y, e.s, Math.PI);
        if (e.s < ctx.player.s - 18) {
          e.alive = false;
          ctx.remove(e.mesh);
          enemies.splice(i, 1);
          continue;
        }
        if (Math.hypot(ctx.player.x - e.x, ctx.player.y - e.y, ctx.player.s - e.s) < 2.35) {
          ctx.damage();
          e.alive = false;
          ctx.remove(e.mesh);
          ctx.spark(e.x, e.y, e.s);
          enemies.splice(i, 1);
        }
      }
      for (let i = pending.length - 1; i >= 0; i--) {
        const job = pending[i];
        if (ctx.runT < job.at) continue;
        pending.splice(i, 1);
        kill(enemies.find((o) => o.id === job.id), true);
      }
      for (let i = missiles.length - 1; i >= 0; i--) {
        const m = missiles[i];
        m.delay -= dt;
        if (m.delay > 0) {
          ctx.place(m.mesh, m.x, m.y, m.s, 0);
          continue;
        }
        if (!m.target.alive) {
          const next = enemies.find((e) => e.alive);
          if (next) m.target = next;
        }
        if (!m.target.alive) {
          ctx.spark(m.x, m.y, m.s);
          ctx.remove(m.mesh);
          missiles.splice(i, 1);
          continue;
        }
        const dx = m.target.x - m.x;
        const dy = m.target.y - m.y;
        const ds = m.target.s - m.s;
        const len = Math.hypot(dx, dy, ds) || 1;
        const step = Math.min(len, 90 * dt);
        m.x += (dx / len) * step;
        m.y += (dy / len) * step;
        m.s += (ds / len) * step;
        ctx.place(m.mesh, m.x, m.y, m.s, Math.atan2(dx, ds));
        if (len < 2.2) {
          const goal = m.target;
          ctx.remove(m.mesh);
          missiles.splice(i, 1);
          kill(goal, false);
        }
      }
    }

    function onDrag() { paintLocks(); }

    function onLift() {
      const targets = enemies.filter((e) => e.alive && e.locked);
      if (!targets.length) return;
      targets.forEach((e, i) => {
        e.locked = false;
        const mesh = ctx.dart();
        missiles.push({
          target: e,
          delay: i * 0.04,
          x: ctx.player.x,
          y: ctx.player.y,
          s: ctx.player.s,
          mesh,
        });
      });
      api.salvoFired += targets.length;
      api.locks = 0;
      ctx.sfx.fire();
      ctx.shake(0.045);
    }

    function reset() {
      for (const e of enemies) ctx.remove(e.mesh);
      for (const m of missiles) ctx.remove(m.mesh);
      enemies.length = 0;
      missiles.length = 0;
      pending.length = 0;
      recent.length = 0;
      api.kills = 0;
      api.locks = 0;
      api.salvoFired = 0;
      api.chain = 0;
      nextWave = 0.15;
      wave = 0;
      ctx.setLocks([]);
    }

    function snapshot() {
      const marks = [];
      let n = 0;
      const out = [];
      for (const e of enemies) {
        if (!e.alive) continue;
        const screen = ctx.screen(e.x, e.y, e.s);
        if (e.locked) {
          n += 1;
          if (screen) marks.push({ x: screen.x, y: screen.y, n });
        }
        out.push({
          id: e.id, x: e.x, y: e.y, s: e.s, alive: true,
          kind: 'plain', armored: false, locked: !!e.locked, screen,
        });
      }
      api.locks = n;
      ctx.setLocks(marks);
      return out;
    }

    return api;
  },
});
