import { mount, hexAlpha, clamp } from '../shared/kit.js';

mount({
  id: 'a',
  title: 'SF-A',
  line: 'Cover a pair with the cloak, then lift.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let dots = [];
    let chain = 0;
    let chainT = 0;
    let shock = 0;
    let shockR = 0;
    const R0 = () => Math.min(api.w, api.h) * 0.24;

    function addPair(cx, y, spread, danger) {
      dots.push({ t: danger ? 2 : 0, x: cx - spread, y, settle: 0 });
      dots.push({ t: danger ? 3 : 1, x: cx + spread, y: y + 4, settle: 0 });
    }
    function layout() {
      dots = [];
      const cx = api.w * 0.5;
      const cy = api.h * 0.5;
      const s = Math.min(api.w, api.h) * 0.11;
      addPair(cx, cy - s * 0.55, s, false);
      addPair(cx, cy + s * 0.7, s * 1.15, false);
    }
    function bloom(x, y, color, n) { api.burst(x, y, color, n); }
    function reset() {
      chain = 0; chainT = 0; shock = 0; shockR = 0;
      api.lives = 4; api.acted = 0;
      layout();
    }
    reset();
    return {
      reset,
      get streak() { return chain > 1 ? chain : 0; },
      update(dt) {
        const f = api.finger();
        const R = R0();
        for (const d of dots) {
          const inside = f && Math.hypot(d.x - f.x, d.y - f.y) < R;
          d.settle = clamp(d.settle + (inside ? 2.8 : -1.4) * dt, 0, 1);
        }
        if (chainT > 0) chainT = Math.max(0, chainT - dt);
        else chain = 0;
        if (shock > 0) {
          shock -= dt;
          shockR += Math.max(api.w, api.h) * dt * 0.9;
        }
        api.mark = dots.filter((d) => d.settle > 0.45).length;
      },
      onLift() {
        api.acted += 1;
        const ready = [];
        const used = new Set();
        for (const a of dots) {
          if (a.t !== 0 || a.settle < 0.42 || used.has(a)) continue;
          let best = null;
          for (const b of dots) {
            if (b.t !== 1 || b.settle < 0.42 || used.has(b)) continue;
            const dist = Math.hypot(b.x - (api.w - (a.x - api.w * 0) ), b.y - a.y);
            const mirror = Math.hypot((a.x + b.x) / 2 - api.w * 0.5, b.y - a.y);
            const score = Math.hypot(b.x - a.x, b.y - a.y);
            if (!best || score < best.score) best = { b, score, mirror, dist };
          }
          if (best && best.score < Math.min(api.w, api.h) * 0.55 && Math.abs(best.b.y - a.y) < 40) {
            used.add(a); used.add(best.b);
            ready.push([a, best.b]);
          }
        }
        if (!ready.length) {
          api.sfx.miss();
          chain = 0; chainT = 0;
          return;
        }
        chain = chainT > 0 ? chain + 1 : 1;
        chainT = 1.3;
        ready.forEach(([a, b]) => {
          bloom(a.x, a.y, '#e2b56a', 12 + chain * 2);
          bloom(b.x, b.y, '#8ec9c2', 12 + chain * 2);
          const y = api.h * (0.4 + Math.random() * 0.25);
          const sp = 40 + Math.random() * 30;
          const cx = api.w * (0.35 + Math.random() * 0.3);
          a.x = cx - sp; b.x = cx + sp; a.y = y; b.y = y + 4;
          a.settle = 0; b.settle = 0;
        });
        api.addScore(ready.length * 140 * chain);
        api.sfx.bloom();
        if (ready.length >= 2) {
          shock = 0.7; shockR = 20;
          api.sfx.pop();
          api.shake(4);
        }
      },
      draw(g) {
        g.fillStyle = '#2c3a4a';
        g.fillRect(0, 0, api.w, api.h);
        const f = api.finger();
        const R = R0();
        if (f) {
          const grd = g.createRadialGradient(f.x, f.y, 8, f.x, f.y, R);
          grd.addColorStop(0, 'rgba(142,201,194,0.28)');
          grd.addColorStop(1, 'rgba(142,201,194,0)');
          g.fillStyle = grd;
          g.beginPath();
          g.arc(f.x, f.y, R, 0, Math.PI * 2);
          g.fill();
        }
        if (chainT > 0) {
          g.strokeStyle = hexAlpha('#e2b56a', 0.35 + chainT);
          g.lineWidth = 3 + chain;
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.5, 40 + 80 * (chainT / 1.3), 0, Math.PI * 2);
          g.stroke();
        }
        if (shock > 0) {
          g.strokeStyle = hexAlpha('#8ec9c2', 0.45);
          g.lineWidth = 6;
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.5, shockR, 0, Math.PI * 2);
          g.stroke();
        }
        for (const d of dots) {
          const hot = d.settle > 0.42;
          g.globalAlpha = 0.45 + d.settle * 0.5;
          g.fillStyle = d.t === 0 ? '#e2b56a' : '#8ec9c2';
          g.beginPath();
          g.arc(d.x, d.y, hot ? 9 : 6, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
      },
    };
  },
});
