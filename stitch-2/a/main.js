import { mount, hexAlpha } from '../shared/kit.js';

mount({
  id: 'a',
  title: 'HOOP',
  line: 'A ring falls onto you. Be inside it.',
  meter: 'lives',
  duration: 68,
  create(api) {
    const rings = [];
    let beadX = null;
    let streak = 0;
    let sparked = false;
    let wait = 0.15;
    const state = { streak: 0, update, draw, onMove, onLift, reset };

    function lineY() { return api.h * (api.w > api.h ? 0.62 : 0.64); }

    function spawn(easy) {
      const reach = Math.min(api.w, api.h);
      const heat = Math.min(1, Math.max(0, api.runT - 4) / 40);
      rings.push({
        x: api.w * 0.5 + (easy ? 0 : (Math.random() - 0.5) * api.w * (0.18 + heat * 0.28)),
        y: easy ? lineY() * 0.42 : -reach * 0.15,
        r: easy ? reach * 0.46 : reach * (0.2 + (1 - heat) * 0.08 + Math.random() * 0.04),
        vy: (easy ? 0.72 : 0.5 + heat * 0.55) * api.h,
        scored: false,
      });
    }

    function judge(ring) {
      ring.scored = true;
      const f = api.finger();
      if (!f) {
        if (api.runT > 5.4) miss(ring.x, lineY());
        return;
      }
      const d = Math.abs(f.x - ring.x);
      const hole = ring.r * 0.72;
      if (d < hole) clean(f.x, lineY(), hole - d < 18);
      else if (d < hole + 20) skim(f.x, lineY());
      else miss(f.x, lineY());
    }

    function clean(x, y, tight) {
      streak += 1;
      state.streak = streak;
      const mult = (1 + 0.42 * (streak - 1)) * (tight ? 1.35 : 1);
      api.addScore(Math.round(120 * mult));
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
      api.addScore(42);
      api.burst(x, y, '#d9897a', 8);
      api.sfx.skim();
    }

    function miss(x, y) {
      streak = 0;
      state.streak = 0;
      api.burst(x, y, '#d9897a', 8);
      api.sfx.miss();
      if (api.runT <= 5.4 || api.lives <= 0) return;
      api.lives -= 1;
      if (api.lives <= 0) api.end('miss');
    }

    function update(dt) {
      state.streak = streak;
      const f = api.finger();
      if (f) {
        beadX = f.x;
        if (!sparked) {
          sparked = true;
          api.burst(beadX, lineY(), '#e2b56a', 10);
          api.sfx.tone(360, 0.08, 0.02);
        }
      }
      wait -= dt;
      const pending = rings.some((ring) => !ring.scored);
      if (wait <= 0 && !pending) {
        spawn(api.runT < 1.2 && rings.length === 0);
        wait = Math.max(0.7, 1.2 - Math.min(0.45, api.runT * 0.01));
      }
      const y = lineY();
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        const prev = ring.y;
        const opener = ring.r > Math.min(api.w, api.h) * 0.4;
        if (opener && !api.finger() && ring.y > y - ring.r * 0.45) {
          ring.y = y - ring.r * 0.45;
          ring.vy = 30;
        } else ring.y += ring.vy * dt;
        if (opener && api.finger()) ring.vy = Math.max(ring.vy, api.h * 0.85);
        if (!ring.scored && prev < y && ring.y >= y) judge(ring);
        if (ring.y - ring.r > api.h + 20) rings.splice(i, 1);
      }
      api.mark = f ? 1 : 0;
    }

    function onMove(g) { beadX = g.x; }
    function onLift() { api.acted += 1; sparked = false; }

    function draw(ctx) {
      const y = lineY();
      ctx.strokeStyle = hexAlpha('#e2b56a', 0.28);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(api.w - 16, y);
      ctx.stroke();
      for (const ring of rings) {
        ctx.strokeStyle = hexAlpha('#8ec9c2', 0.9);
        ctx.lineWidth = Math.max(8, ring.r * 0.08);
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = hexAlpha('#e2b56a', 0.35);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (beadX != null && api.finger()) {
        ctx.fillStyle = '#e2b56a';
        ctx.beginPath();
        ctx.arc(beadX, y, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function reset() {
      rings.length = 0;
      beadX = null;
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
