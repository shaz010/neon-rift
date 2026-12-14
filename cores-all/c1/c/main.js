import { mount } from '../shared/world.js';

const CRUISE = 26;

mount({
  id: 'c',
  title: 'BOOST RAM',
  line: 'Hold to charge, lift to ram. Armor breaks from the side or rear.',
  duration: 48,
  setup(ctx) {
    const enemies = [];
    let seq = 1;
    let dash = null;
    let lastShatter = -10;
    let spawnedMore = false;
    let clearAt = 0;
    const api = {
      kills: 0, locks: 0, salvoFired: 0, glanced: 0, chain: 0, dashing: false,
      update, onDrag() {}, onLift, reset, snapshot,
    };

    function spawn(kind, gap, x, y) {
      const mesh = ctx.craft(kind);
      const e = {
        id: seq++,
        kind,
        armored: kind === 'armored',
        x,
        y: y == null ? 16 : y,
        s: ctx.player.s + gap,
        alive: true,
        mesh,
      };
      enemies.push(e);
      ctx.place(mesh, e.x, e.y, e.s, Math.PI + (e.armored ? 0.62 : 0));
      return e;
    }

    function shatter(e) {
      if (!e.alive) return;
      e.alive = false;
      ctx.remove(e.mesh);
      ctx.explode(e.x, e.y, e.s, e.armored ? 1.25 : 1.05);
      if (ctx.runT - lastShatter <= 1.15) api.chain += 1;
      else api.chain = 1;
      lastShatter = ctx.runT;
      api.kills += 1;
      ctx.addScore(120 * api.chain);
      if (api.chain >= 2) ctx.callout('×' + api.chain);
    }

    function stepDash(dt) {
      if (!dash) {
        api.dashing = false;
        return;
      }
      api.dashing = true;
      const steps = 5;
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        if (!dash) return;
        const u = h / dash.dur;
        ctx.player.x = Math.max(-20, Math.min(20, ctx.player.x + dash.x * u));
        ctx.player.y = Math.max(11, Math.min(26, ctx.player.y + dash.y * u));
        ctx.player.s += dash.s * u;
        dash.t += h;
        for (const e of enemies) {
          if (!e.alive || dash.hit.has(e.id)) continue;
          const dx = ctx.player.x - e.x;
          const dy = ctx.player.y - e.y;
          const ds = ctx.player.s - e.s;
          if (Math.hypot(dx, dy, ds) > 9) continue;
          dash.hit.add(e.id);
          const lateral = Math.hypot(dx, dy);
          const fromFront = ctx.player.s < e.s + 1.2;
          if (e.armored && fromFront && lateral < 3.2) {
            ctx.spark(e.x, e.y - 0.2, e.s);
            ctx.sfx.glance();
            api.glanced += 1;
            ctx.player.s = e.s - 6.5;
            dash = null;
            api.dashing = false;
            ctx.setCharge(0);
            ctx.callout('GLANCE');
            return;
          }
          shatter(e);
        }
        if (dash && dash.t >= dash.dur) {
          dash = null;
          api.dashing = false;
        }
      }
    }

    function update(dt) {
      ctx.timeScale = 1;
      ctx.mood = dash ? 1 : 0.9;
      ctx.player.s += CRUISE * dt;
      const g = ctx.finger();
      if (g && !g.button && !dash) {
        g.charge = Math.min(1, (g.charge || 0) + dt / 0.52);
        ctx.setCharge(g.charge);
      } else if (!dash) {
        ctx.setCharge(0);
      }
      stepDash(dt);
      for (const e of enemies) {
        if (!e.alive) continue;
        e.s += CRUISE * dt;
        const yaw = Math.PI + (e.armored ? 0.62 : 0);
        ctx.place(e.mesh, e.x, e.y, e.s, yaw);
        if (e.armored && e.mesh.userData.weak) {
          e.mesh.userData.weak.emissiveIntensity = 0.75 + Math.sin(ctx.runT * 7) * 0.3;
        }
      }
      const plainAlive = enemies.some((e) => e.alive && !e.armored);
      const armorAlive = enemies.some((e) => e.alive && e.armored);
      if (plainAlive || armorAlive) clearAt = 0;
      else if (!clearAt) clearAt = ctx.runT;
      if (!spawnedMore && clearAt && !dash && ctx.runT - clearAt > 0.55) {
        spawnedMore = true;
        spawn('plain', 24, -3, 16);
        spawn('plain', 36, 5, 17.2);
        spawn('armored', 54, 0, 16);
      }
    }

    function onLift(g) {
      const power = Math.max(Math.min(g.charge || 0, 1), 0.34);
      dash = {
        t: 0,
        dur: 0.26,
        x: Math.max(-5, Math.min(5, g.dragX * 0.02)),
        y: Math.max(-4, Math.min(4, -g.dragY * 0.02)),
        s: 20 + 14 * power,
        hit: new Set(),
      };
      api.dashing = true;
      ctx.sfx.ram();
      ctx.shake(0.05);
      ctx.setCharge(0);
      g.charge = 0;
    }

    function reset() {
      for (const e of enemies) ctx.remove(e.mesh);
      enemies.length = 0;
      dash = null;
      api.dashing = false;
      api.kills = 0;
      api.glanced = 0;
      api.chain = 0;
      lastShatter = -10;
      spawnedMore = false;
      clearAt = 0;
      seq = 1;
      ctx.setCharge(0);
      spawn('plain', 14, 0, 16);
      spawn('plain', 22, 2.4, 16.2);
      spawn('armored', 60, 0, 16);
    }

    function snapshot() {
      return enemies.filter((e) => e.alive).map((e) => ({
        id: e.id,
        x: e.x,
        y: e.y,
        s: e.s,
        alive: true,
        kind: e.kind,
        armored: e.armored,
        locked: false,
        gap: e.s - ctx.player.s,
        screen: ctx.screen(e.x, e.y, e.s),
      }));
    }

    reset();
    return api;
  },
});
