import { mount, hexAlpha, clamp } from '../shared/kit.js';

mount({
  id: 'c',
  title: 'RIM',
  line: 'Hold to grow a ring. Release when its edge kisses the motes.',
  meter: 'lives',
  duration: 72,
  create(api) {
    const motes = [];
    const ghosts = [];
    let ring = null;
    let streak = 0;
    const state = { streak: 0, update, draw, onLift, onMove, reset };

    function layout() {
      motes.length = 0;
      const cx = api.w * 0.5;
      const cy = api.h * 0.48;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.2;
        motes.push({ x: cx + Math.cos(a) * 70, y: cy + Math.sin(a) * 70, vy: 18, kissed: false });
      }
      for (let i = 0; i < 3; i++) {
        motes.push({
          x: 50 + Math.random() * (api.w - 100),
          y: 140 + i * 36,
          vy: 16,
          kissed: false,
        });
      }
    }

    function eps() {
      return 34 - Math.min(16, api.runT * 0.25);
    }

    function speed() {
      return 150 + Math.min(90, api.runT * 1.4);
    }

    function relaunch(m) {
      m.x = 28 + Math.random() * (api.w - 56);
      m.y = 110 + Math.random() * 40;
      m.vy = 20 + Math.random() * 10;
      m.kissed = false;
    }

    function escape(m) {
      if (api.lives <= 0) { relaunch(m); return; }
      api.lives -= 1;
      api.burst(m.x, api.h - 36, '#d9897a', 8);
      api.sfx.miss();
      streak = 0;
      state.streak = 0;
      relaunch(m);
      if (api.lives <= 0) api.end('escape');
    }

    function ensureRing(f) {
      if (!ring) ring = { x: f.startX, y: f.startY, r: 12 };
      ring.x += (f.x - ring.x) * 0.08;
      ring.y += (f.y - ring.y) * 0.08;
    }

    function update(dt) {
      state.streak = streak;
      const f = api.finger();
      const heat = Math.min(1, api.runT / 48);
      const fall = 20 + heat * 46;
      if (f) {
        ensureRing(f);
        ring.r += speed() * dt;
        if (ring.r > Math.max(api.w, api.h)) ring.r = 12;
      }
      api.radius = ring ? ring.r : 0;
      let glowing = 0;
      const e = eps();
      for (const m of motes) {
        m.y += Math.max(m.vy, fall) * dt * 0.55 + fall * dt * 0.45;
        if (m.y > api.h - 18) {
          if (api.grace) { m.y = 130; m.vy = 18; }
          else escape(m);
        }
        if (ring) {
          const d = Math.hypot(m.x - ring.x, m.y - ring.y);
          if (Math.abs(d - ring.r) < e) glowing += 1;
        }
      }
      api.mark = glowing;
      for (let i = ghosts.length - 1; i >= 0; i--) {
        ghosts[i].age += dt;
        if (ghosts[i].age > 0.45) ghosts.splice(i, 1);
      }
    }

    function onMove(g) {
      if (ring) {
        ring.x += (g.x - ring.x) * 0.12;
        ring.y += (g.y - ring.y) * 0.12;
      }
    }

    function onLift(g) {
      api.acted += 1;
      if (!ring) ring = { x: g.x, y: g.y, r: 12 };
      const e = eps();
      let kisses = 0;
      let skims = 0;
      for (const m of motes) {
        const d = Math.hypot(m.x - ring.x, m.y - ring.y);
        const delta = Math.abs(d - ring.r);
        if (delta < e) {
          kisses += 1;
          api.burst(m.x, m.y, '#e2b56a', 12);
          relaunch(m);
        } else if (delta < e * 1.65) {
          skims += 1;
          api.burst(m.x, m.y, '#8ec9c2', 7);
          api.addScore(28);
        }
      }
      ghosts.push({ x: ring.x, y: ring.y, r: ring.r, age: 0 });
      ring = null;
      api.radius = 0;
      api.mark = 0;
      if (kisses) {
        streak += 1;
        state.streak = streak;
        const mult = 1 + 0.45 * (streak - 1) + Math.max(0, kisses - 1) * 0.35;
        api.addScore(Math.round(kisses * 100 * mult));
        api.sfx.bloom();
        api.sfx.pop();
        if (kisses >= 2) {
          api.callout('×' + kisses);
          api.shake(2 + kisses);
        }
        if (kisses >= 3) api.lives = Math.min(4, api.lives + 1);
      } else if (skims) {
        api.sfx.skim();
      } else {
        streak = 0;
        state.streak = 0;
        api.sfx.miss();
      }
    }

    function draw(ctx) {
      const e = eps();
      for (const ghost of ghosts) {
        ctx.globalAlpha = 0.35 * (1 - ghost.age / 0.45);
        ctx.strokeStyle = '#e2b56a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (ring) {
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = '#8ec9c2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const m of motes) {
        let hot = false;
        if (ring) hot = Math.abs(Math.hypot(m.x - ring.x, m.y - ring.y) - ring.r) < e;
        ctx.globalAlpha = hot ? 0.95 : 0.7;
        ctx.fillStyle = hot ? '#e2b56a' : '#8ec9c2';
        ctx.beginPath();
        ctx.arc(m.x, m.y, hot ? 8 : 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function reset() {
      streak = 0;
      state.streak = 0;
      ring = null;
      ghosts.length = 0;
      api.acted = 0;
      api.lives = 4;
      api.radius = 0;
      api.mark = 0;
      layout();
    }
    reset();
    return state;
  },
});
