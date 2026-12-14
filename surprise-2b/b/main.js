import { mount, hexAlpha } from '../shared/kit.js';

mount({
  id: 'b',
  title: 'VEIL',
  line: 'Drag the fading cloak. Lights settle after they rest inside it.',
  meter: 'lives',
  duration: 72,
  create(api) {
    const lights = [];
    const trail = [];
    let streak = 0;
    const state = { streak: 0, update, draw, onMove, onLift, reset };
    const R = 58;

    function layout() {
      lights.length = 0;
      const cx = api.w * 0.5;
      const cy = api.h * 0.5;
      [[0, 0], [-28, 16], [26, -12], [8, 30], [-18, -24]].forEach(([dx, dy]) => {
        lights.push({ x: cx + dx, y: cy + dy, cover: 0, vy: 12, edge: false });
      });
      for (let i = 0; i < 3; i++) {
        lights.push({
          x: 40 + Math.random() * (api.w - 80),
          y: 130 + i * 28,
          cover: 0, vy: 14, edge: false,
        });
      }
    }

    function relaunch(m) {
      m.x = 30 + Math.random() * (api.w - 60);
      m.y = 120 + Math.random() * 30;
      m.cover = 0;
      m.edge = false;
      m.vy = 14 + Math.random() * 8;
    }

    function covered(m, f) {
      if (f && Math.hypot(m.x - f.x, m.y - f.y) < R) return true;
      for (const p of trail) {
        if (Math.hypot(m.x - p.x, m.y - p.y) < R * p.a) return true;
      }
      return false;
    }

    function settle(m, skim) {
      if (api.runT - (settle.t || -10) < 0.55) streak += 1;
      else streak = 1;
      settle.t = api.runT;
      state.streak = streak;
      const mult = 1 + 0.4 * (streak - 1);
      api.addScore(Math.round((skim ? 50 : 120) * mult));
      api.burst(m.x, m.y, skim ? '#d9897a' : '#e2b56a', skim ? 8 : 14);
      if (streak >= 2 && !skim) {
        api.callout('×' + streak);
        api.shake(2 + Math.min(3, streak));
        api.sfx.bloom();
      } else if (skim) api.sfx.skim();
      else api.sfx.pop();
      if (streak >= 4) api.lives = Math.min(4, api.lives + 1);
      relaunch(m);
    }

    function escape(m) {
      if (api.lives <= 0) { relaunch(m); return; }
      api.lives -= 1;
      streak = 0;
      state.streak = 0;
      api.burst(m.x, api.h - 28, '#d9897a', 8);
      api.sfx.miss();
      relaunch(m);
      if (api.lives <= 0) api.end('escape');
    }

    function update(dt) {
      state.streak = streak;
      const f = api.finger();
      if (f) {
        trail.push({ x: f.x, y: f.y, a: 1 });
        if (trail.length > 16) trail.shift();
      }
      for (const p of trail) p.a -= dt * 1.6;
      for (let i = trail.length - 1; i >= 0; i--) if (trail[i].a <= 0) trail.splice(i, 1);
      const fall = 16 + Math.min(40, api.runT * 0.6);
      let glowing = 0;
      for (const m of lights) {
        m.y += (api.grace ? m.vy * 0.35 : fall) * dt;
        if (covered(m, f)) {
          m.cover = Math.min(1, m.cover + dt * 2.5);
          if (m.cover > 0.55 && m.cover < 1) glowing += 1;
        } else {
          if (m.cover > 0.42 && m.cover < 1) {
            m.edge = true;
            api.addScore(22);
            api.sfx.skim();
            m.cover = 0.2;
          }
          m.cover = Math.max(0, m.cover - dt * 0.7);
        }
        if (m.cover >= 1) settle(m, false);
        if (m.y > api.h - 16) {
          if (api.grace) m.y = 140;
          else escape(m);
        }
      }
      api.mark = glowing;
    }

    function onMove() {}
    function onLift() { api.acted += 1; }

    function draw(ctx) {
      const f = api.finger();
      const spots = trail.slice();
      if (f) spots.push({ x: f.x, y: f.y, a: 1 });
      for (const p of spots) {
        ctx.fillStyle = hexAlpha('#8ec9c2', 0.14 * p.a);
        ctx.beginPath();
        ctx.arc(p.x, p.y, R * (0.7 + 0.3 * p.a), 0, Math.PI * 2);
        ctx.fill();
      }
      for (const m of lights) {
        const hot = m.cover > 0.2;
        ctx.globalAlpha = 0.55 + m.cover * 0.4;
        ctx.fillStyle = hot ? '#e2b56a' : '#8ec9c2';
        ctx.beginPath();
        ctx.arc(m.x, m.y, 6 + m.cover * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = '#e2b56a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * m.cover);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function reset() {
      streak = 0;
      state.streak = 0;
      trail.length = 0;
      api.acted = 0;
      api.lives = 4;
      api.mark = 0;
      layout();
    }
    reset();
    return state;
  },
});
