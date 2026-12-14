import { mount, hexAlpha } from '../shared/kit.js';

mount({
  id: 'c',
  title: 'TUNNEL',
  line: 'Rings fly at you. Stay in the hole.',
  meter: 'lives',
  duration: 68,
  create(api) {
    const rings = [];
    let dot = null;
    let streak = 0;
    let sparked = false;
    let wait = 0.2;
    const state = { streak: 0, update, draw, onMove, onLift, reset };

    function center() {
      return { x: api.w * 0.5, y: api.h * 0.48 };
    }

    function spawn(easy) {
      const heat = Math.min(1, Math.max(0, api.runT - 4) / 40);
      const c = center();
      const spread = easy ? 0 : (Math.random() - 0.5) * api.w * (0.16 + heat * 0.2);
      rings.push({
        x: c.x + spread,
        y: c.y + (easy ? 0 : (Math.random() - 0.5) * api.h * 0.08),
        z: easy ? 0.55 : 0.08,
        hole: easy ? 0.42 : 0.16 + (1 - heat) * 0.08,
        vz: easy ? 0.55 : 0.32 + heat * 0.38,
        scored: false,
      });
    }

    function radiusOf(ring) {
      const reach = Math.min(api.w, api.h) * 0.46;
      return 18 + ring.z * reach;
    }

    function holeOf(ring) {
      return radiusOf(ring) * (0.55 + ring.hole);
    }

    function clean(x, y, tight) {
      streak += 1;
      state.streak = streak;
      const mult = (1 + 0.4 * (streak - 1)) * (tight ? 1.35 : 1);
      api.addScore(Math.round(130 * mult));
      api.burst(x, y, '#e2b56a', 16);
      api.burst(x, y, '#8ec9c2', 8);
      api.sfx.bloom();
      if (tight) api.sfx.pop();
      if (streak >= 2) {
        api.callout('×' + streak);
        api.shake(2.2 + Math.min(4, streak));
      }
    }

    function skim(x, y) {
      api.addScore(44);
      api.burst(x, y, '#d9897a', 8);
      api.sfx.skim();
    }

    function miss(x, y) {
      streak = 0;
      state.streak = 0;
      api.burst(x, y, '#d9897a', 8);
      api.sfx.miss();
      if (api.runT > 5.4 && api.lives > 0) {
        api.lives -= 1;
        if (api.lives <= 0) api.end('miss');
      }
    }

    function judge(ring) {
      ring.scored = true;
      const p = dot || center();
      const d = Math.hypot(p.x - ring.x, p.y - ring.y);
      const hole = holeOf(ring);
      if (!api.finger() && !dot) {
        if (!api.grace) miss(ring.x, ring.y);
        return;
      }
      if (d < hole) clean(p.x, p.y, hole - d < 16);
      else if (d < hole + 22) skim(p.x, p.y);
      else miss(p.x, p.y);
    }

    function update(dt) {
      state.streak = streak;
      const f = api.finger();
      if (f) {
        if (!dot) dot = { x: f.x, y: f.y };
        dot.x += (f.x - dot.x) * Math.min(1, dt * 12);
        dot.y += (f.y - dot.y) * Math.min(1, dt * 12);
        if (!sparked) {
          sparked = true;
          api.burst(dot.x, dot.y, '#e2b56a', 12);
          api.sfx.tone(380, 0.08, 0.02);
        }
      }
      wait -= dt;
      const pending = rings.some((ring) => !ring.scored);
      if (wait <= 0 && !pending) {
        spawn(api.runT < 1 && rings.length === 0);
        wait = Math.max(0.62, 1.1 - Math.min(0.4, api.runT * 0.01));
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        const prev = ring.z;
        const opener = ring.hole > 0.3;
        if (opener && !api.finger() && ring.z > 0.78) {
          ring.z = 0.78;
        } else ring.z += ring.vz * dt;
        if (opener && api.finger()) ring.vz = Math.max(ring.vz, 0.9);
        if (!ring.scored && prev < 1 && ring.z >= 1) judge(ring);
        if (ring.z > 1.35) rings.splice(i, 1);
      }
    }

    function onMove() {}
    function onLift() { api.acted += 1; sparked = false; }

    function draw(ctx) {
      const ordered = rings.slice().sort((a, b) => a.z - b.z);
      for (const ring of ordered) {
        const r = radiusOf(ring);
        ctx.globalAlpha = 0.35 + ring.z * 0.55;
        ctx.strokeStyle = '#8ec9c2';
        ctx.lineWidth = 4 + ring.z * 10;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.25 + ring.z * 0.4;
        ctx.strokeStyle = '#e2b56a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, holeOf(ring), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const p = dot || (api.finger() ? { x: api.finger().x, y: api.finger().y } : null);
      if (p && api.finger()) {
        ctx.fillStyle = '#e2b56a';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function reset() {
      rings.length = 0;
      dot = null;
      streak = 0;
      state.streak = 0;
      sparked = false;
      wait = 0.05;
      api.acted = 0;
      api.lives = 4;
      api.mark = 0;
      spawn(true);
    }
    reset();
    return state;
  },
});
