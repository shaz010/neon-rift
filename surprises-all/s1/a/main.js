import { mount, hexAlpha, clamp } from '../shared/kit.js';

mount({
  id: 'a',
  title: 'CREASE',
  line: 'Drag a fold. Lift to clap mirrored pairs together.',
  meter: 'strain',
  duration: 72,
  create(api) {
    const dots = [];
    let streak = 0;
    const state = { streak: 0, update, draw, onLift, reset };

    function layout() {
      dots.length = 0;
      const cx = api.w * 0.5;
      [0.3, 0.42, 0.54, 0.66].forEach((ry, i) => {
        const y = api.h * ry;
        const spread = 64 + i * 14;
        dots.push({ t: 0, x: cx - spread, y, vx: (i % 2 ? 10 : -8), vy: 6, cool: 0 });
        dots.push({ t: 1, x: cx + spread, y: y + 8, vx: (i % 2 ? -9 : 7), vy: -5, cool: 0 });
      });
    }

    function lineOf(g) {
      if (!g || g.moved < 18) return { ax: g ? g.x : api.w * 0.5, ay: g ? g.y : api.h * 0.5, nx: 1, ny: 0 };
      const dx = g.x - g.startX;
      const dy = g.y - g.startY;
      const len = Math.hypot(dx, dy) || 1;
      return { ax: (g.x + g.startX) / 2, ay: (g.y + g.startY) / 2, nx: -dy / len, ny: dx / len };
    }

    function reflect(px, py, line) {
      const dist = (px - line.ax) * line.nx + (py - line.ay) * line.ny;
      return [px - 2 * dist * line.nx, py - 2 * dist * line.ny];
    }

    function match(line, thresh) {
      const used = new Set();
      const pairs = [];
      const cands = [];
      for (const a of dots) {
        if (a.t !== 0) continue;
        const [rx, ry] = reflect(a.x, a.y, line);
        for (const b of dots) {
          if (b.t !== 1) continue;
          cands.push({ a, b, dist: Math.hypot(b.x - rx, b.y - ry) });
        }
      }
      cands.sort((p, q) => p.dist - q.dist);
      for (const c of cands) {
        if (c.dist > thresh) break;
        if (used.has(c.a) || used.has(c.b)) continue;
        used.add(c.a);
        used.add(c.b);
        pairs.push(c);
      }
      return pairs;
    }

    function thresh() {
      return 54 - Math.min(24, api.runT * 0.32);
    }

    function tide(dt) {
      if (api.grace) return;
      api.strain = Math.min(100, api.strain + dt * (1.15 + Math.min(1, api.runT / 50)));
      if (api.strain >= 100) api.end('strain');
    }

    function missStrain(n) {
      if (api.grace) api.strain = Math.min(30, api.strain + n * 0.45);
      else {
        api.strain = Math.min(100, api.strain + n);
        if (api.strain >= 100) api.end('strain');
      }
    }

    function update(dt) {
      state.streak = streak;
      const heat = Math.min(1, api.runT / 55);
      const drift = 16 + heat * 36;
      for (const d of dots) {
        d.cool -= dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx += Math.sin(api.runT * 0.6 + d.y * 0.01) * 10 * dt;
        d.vy += Math.cos(api.runT * 0.45 + d.x * 0.01) * 10 * dt;
        const sp = Math.hypot(d.vx, d.vy) || 1;
        if (sp > drift) { d.vx = d.vx / sp * drift; d.vy = d.vy / sp * drift; }
        if (d.x < 26 || d.x > api.w - 26) {
          d.vx *= -1;
          d.x = clamp(d.x, 26, api.w - 26);
          if (d.cool <= 0) { d.cool = 2.2; if (!api.grace) missStrain(3); }
        }
        if (d.y < 120 || d.y > api.h - 130) {
          d.vy *= -1;
          d.y = clamp(d.y, 120, api.h - 130);
        }
      }
      tide(dt);
      const f = api.finger();
      api.mark = f ? match(lineOf(f), thresh()).length : 0;
    }

    function relaunch(a, b) {
      a.x = 36 + Math.random() * (api.w - 72);
      a.y = 150 + Math.random() * api.h * 0.45;
      b.x = clamp(api.w - a.x + (Math.random() * 50 - 25), 36, api.w - 36);
      b.y = clamp(a.y + (Math.random() * 40 - 20), 140, api.h - 150);
      a.vx = 12 - Math.random() * 24;
      b.vx = -a.vx;
      a.vy = 8 - Math.random() * 16;
      b.vy = -a.vy * 0.6;
    }

    function onLift(g) {
      api.acted += 1;
      const line = lineOf(g);
      const tight = thresh();
      const pairs = match(line, tight);
      const near = match(line, tight * 1.5).length - pairs.length;
      if (!pairs.length && near <= 0) {
        streak = 0;
        state.streak = 0;
        missStrain(18);
        api.sfx.miss();
        return;
      }
      if (!pairs.length) {
        api.sfx.skim();
        api.addScore(36);
        missStrain(6);
        return;
      }
      streak += 1;
      state.streak = streak;
      const mult = 1 + 0.4 * (streak - 1);
      pairs.forEach((p) => {
        api.burst(p.a.x, p.a.y, '#e2b56a', 12);
        api.burst(p.b.x, p.b.y, '#8ec9c2', 12);
        relaunch(p.a, p.b);
      });
      api.addScore(Math.round(pairs.length * 120 * mult));
      api.strain = Math.max(0, api.strain - 18 * pairs.length);
      api.sfx.bloom();
      api.sfx.pop();
      if (pairs.length >= 2) {
        api.callout('×' + pairs.length);
        api.shake(2.5 + pairs.length);
      }
    }

    function draw(ctx) {
      const f = api.finger();
      let preview = [];
      if (f) {
        const line = lineOf(f);
        preview = match(line, thresh());
        const dx = -line.ny;
        const dy = line.nx;
        ctx.strokeStyle = hexAlpha('#e2b56a', 0.8);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(line.ax - dx * 900, line.ay - dy * 900);
        ctx.lineTo(line.ax + dx * 900, line.ay + dy * 900);
        ctx.stroke();
        ctx.strokeStyle = hexAlpha('#8ec9c2', 0.4);
        ctx.lineWidth = 1.5;
        for (const p of preview) {
          ctx.beginPath();
          ctx.moveTo(p.a.x, p.a.y);
          ctx.lineTo(p.b.x, p.b.y);
          ctx.stroke();
        }
      }
      for (const d of dots) {
        const hot = preview.some((p) => p.a === d || p.b === d);
        ctx.globalAlpha = hot ? 0.95 : 0.7;
        ctx.fillStyle = d.t === 0 ? '#e2b56a' : '#8ec9c2';
        ctx.beginPath();
        ctx.arc(d.x, d.y, hot ? 9 : 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function reset() {
      streak = 0;
      state.streak = 0;
      api.acted = 0;
      api.strain = 0;
      api.mark = 0;
      layout();
    }
    reset();
    return state;
  },
});
