import { mount } from '../shared/world.js';

const CRUISE = 28;

mount({
  id: 'b',
  title: 'TIME BEND',
  line: 'Hold still and time slows. Move to dodge shots into each other.',
  duration: 48,
  setup(ctx) {
    const enemies = [];
    const shots = [];
    let seq = 1;
    let simT = 0;
    let timeScale = 0.14;
    const api = {
      kills: 0, locks: 0, salvoFired: 0, lures: 0, chain: 0, dashing: false,
      update, onDrag() {}, onLift() {}, reset, snapshot,
    };

    function addEnemy(x, y, gap, shooter) {
      const mesh = ctx.craft('plain');
      const e = {
        id: seq++, x, y, s: ctx.player.s + gap, alive: true,
        mesh, shooter, cool: shooter ? 1.4 : 99, wind: 0, kind: 'plain', armored: false,
      };
      enemies.push(e);
      ctx.place(mesh, x, y, e.s, Math.PI);
      return e;
    }
    function addShot(x, y, s, vx, vy, vs) {
      const mesh = ctx.dart();
      const m = { id: seq++, x, y, s, vx, vy, vs, alive: true, age: 0, mesh };
      shots.push(m);
      ctx.place(mesh, x, y, s, 0);
      return m;
    }
    function recentPx(g) {
      if (!g || g.button) return 0;
      return g.flowUntil > performance.now() ? 40 : 0;
    }
    function boomAt(x, y, s, scale) {
      ctx.explode(x, y, s, scale);
    }
    function killEnemy(e, scale) {
      if (!e.alive) return;
      e.alive = false;
      ctx.remove(e.mesh);
      boomAt(e.x, e.y, e.s, scale || 1);
      api.kills += 1;
      api.lures += 1;
      ctx.addScore(180);
    }
    function killShot(m, scale) {
      if (!m.alive) return;
      m.alive = false;
      ctx.remove(m.mesh);
      boomAt(m.x, m.y, m.s, scale || 0.85);
    }
    function splash(x, y, s, originId) {
      let extra = 0;
      for (const e of enemies) {
        if (!e.alive || extra >= 4) continue;
        if (Math.hypot(e.x - x, e.y - y, e.s - s) < 6.5) {
          killEnemy(e, 1.05);
          extra += 1;
        }
      }
      for (const m of shots) {
        if (!m.alive || m.id === originId || extra >= 5) continue;
        if (Math.hypot(m.x - x, m.y - y, m.s - s) < 6.5) {
          killShot(m, 0.9);
          api.lures += 1;
          ctx.addScore(80);
          extra += 1;
        }
      }
      if (extra >= 2) {
        api.chain += 1;
        ctx.callout('CHAIN');
        ctx.addScore(140);
      }
    }

    function update(dt) {
      const g = ctx.finger();
      const moving = !!(g && !g.button && recentPx(g) > 14);
      const want = moving ? 1 : 0.14;
      timeScale += (want - timeScale) * (1 - Math.exp(-Math.max(dt, 0.016) * 42));
      ctx.timeScale = timeScale;
      ctx.mood = timeScale > 0.55 ? 0.95 : 0.46;
      ctx.setTempo(timeScale > 0.55 ? 'FLOW' : 'SLOW');
      const sim = dt * timeScale;
      simT += sim;
      ctx.player.s += CRUISE * sim;

      for (const e of enemies) {
        if (!e.alive) continue;
        e.s += CRUISE * sim;
        ctx.place(e.mesh, e.x, e.y, e.s, Math.PI);
        if (!e.shooter || simT < 3.4) continue;
        e.cool -= sim;
        if (e.cool > 0) continue;
        e.cool = 2.15;
        const dx = ctx.player.x - e.x;
        const dy = ctx.player.y - e.y;
        const ds = ctx.player.s - e.s;
        const len = Math.hypot(dx, dy, ds) || 1;
        const sp = 26;
        addShot(e.x, e.y, e.s, (dx / len) * sp, (dy / len) * sp, (ds / len) * sp);
        ctx.sfx.tone(300, 0.06, 0.012);
      }

      const step = Math.max(1, Math.ceil(sim / 0.02));
      const h = sim / step;
      for (let n = 0; n < step; n++) {
        for (const m of shots) {
          if (!m.alive) continue;
          m.age += h;
          m.x += m.vx * h;
          m.y += m.vy * h;
          m.s += (CRUISE + m.vs) * h;
        }
        for (let i = 0; i < shots.length; i++) {
          const a = shots[i];
          if (!a.alive) continue;
          if (Math.hypot(a.x - ctx.player.x, a.y - ctx.player.y, a.s - ctx.player.s) < 1.65) {
            killShot(a, 0.7);
            ctx.damage();
            continue;
          }
          for (let j = i + 1; j < shots.length; j++) {
            const b = shots[j];
            if (!b.alive) continue;
            if (Math.hypot(a.x - b.x, a.y - b.y, a.s - b.s) < 2.35) {
              const x = (a.x + b.x) / 2;
              const y = (a.y + b.y) / 2;
              const s = (a.s + b.s) / 2;
              killShot(a, 1);
              killShot(b, 1);
              api.lures += 1;
              ctx.addScore(150);
              splash(x, y, s, -1);
            }
          }
          if (!a.alive) continue;
          for (const e of enemies) {
            if (!e.alive || a.age < 0.18) continue;
            if (Math.hypot(a.x - e.x, a.y - e.y, a.s - e.s) < 2.7) {
              killShot(a, 0.9);
              killEnemy(e, 1.1);
              splash(e.x, e.y, e.s, a.id);
              break;
            }
          }
        }
      }

      for (const m of shots) {
        if (!m.alive) continue;
        ctx.place(m.mesh, m.x, m.y, m.s, Math.atan2(m.vx, m.vs || 0.001));
        if (m.s < ctx.player.s - 30 || m.age > 8) {
          m.alive = false;
          ctx.remove(m.mesh);
        }
      }
      for (let i = enemies.length - 1; i >= 0; i--) {
        if (!enemies[i].alive) enemies.splice(i, 1);
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        if (!shots[i].alive) shots.splice(i, 1);
      }
    }

    function reset() {
      for (const e of enemies) ctx.remove(e.mesh);
      for (const m of shots) ctx.remove(m.mesh);
      enemies.length = 0;
      shots.length = 0;
      seq = 1;
      simT = 0;
      timeScale = 0.14;
      ctx.timeScale = timeScale;
      api.kills = 0;
      api.lures = 0;
      api.chain = 0;
      ctx.setTempo('SLOW');
      const s = ctx.player.s;
      addShot(-12, 16, s + 26, 16, 0, 0);
      addShot(12, 16, s + 26, -16, 0, 0);
      addEnemy(0, 16, 31, false);
      addEnemy(-13, 18.5, 36, true);
      addEnemy(13, 14.5, 40, true);
      addEnemy(4, 21, 46, false);
      addEnemy(-6, 13.2, 52, true);
    }

    function snapshot() {
      const out = [];
      for (const e of enemies) {
        if (!e.alive) continue;
        out.push({
          id: e.id, x: e.x, y: e.y, s: e.s, alive: true,
          kind: e.shooter ? 'shooter' : 'bait', armored: false, locked: false,
          screen: ctx.screen(e.x, e.y, e.s),
        });
      }
      for (const m of shots) {
        if (!m.alive) continue;
        out.push({
          id: m.id, x: m.x, y: m.y, s: m.s, alive: true,
          kind: 'shot', armored: false, locked: false,
          screen: ctx.screen(m.x, m.y, m.s),
        });
      }
      return out;
    }

    reset();
    return api;
  },
});
