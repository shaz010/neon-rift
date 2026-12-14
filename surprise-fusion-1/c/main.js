import { mount, hexAlpha, clamp } from '../shared/kit.js';

mount({
  id: 'c',
  title: 'SF-C',
  line: 'Hold to pull a pair together. Lift to clap.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let dots = [];
    let chain = 0;
    let chainT = 0;

    function killY() { return Math.max(100, api.h * 0.16); }
    function addPair(cx, y, spread, danger) {
      dots.push({ t: danger ? 2 : 0, x: cx - spread, y, vx: 0, vy: 0 });
      dots.push({ t: danger ? 3 : 1, x: cx + spread + 18, y: y + 14, vx: 0, vy: 0 });
    }
    function layout() {
      dots = [];
      const cx = api.w * 0.5;
      const cy = api.h * 0.5;
      addPair(cx, cy, Math.min(70, api.w * 0.14), false);
      addPair(cx, cy + Math.min(80, api.h * 0.12), Math.min(84, api.w * 0.16), false);
      addPair(api.w * 0.78, cy + 10, 28, true);
    }
    function reset() {
      chain = 0; chainT = 0;
      api.lives = 4; api.acted = 0;
      layout();
    }
    reset();

    function pairsNear(x) {
      const used = new Set();
      const pairs = [];
      const cands = [];
      for (const a of dots) {
        if (a.t % 2 !== 0) continue;
        for (const b of dots) {
          if (b.t !== a.t + 1) continue;
          const mid = (a.x + b.x) / 2;
          const gap = Math.abs(b.x - a.x);
          const dy = Math.abs(a.y - b.y);
          cands.push({ a, b, off: Math.abs(mid - x) + dy * 0.4, gap, dy, danger: a.t >= 2 });
        }
      }
      cands.sort((p, q) => p.off - q.off);
      for (const c of cands) {
        if (c.off > 90 || c.dy > 48) break;
        if (used.has(c.a) || used.has(c.b)) continue;
        used.add(c.a); used.add(c.b);
        pairs.push(c);
      }
      return pairs;
    }

    return {
      reset,
      get streak() { return chain > 1 ? chain : 0; },
      update(dt) {
        const f = api.finger();
        const rise = api.h * 0.02;
        for (const d of dots) {
          if (f && d.t < 2) {
            const mateX = f.x + (d.t === 0 ? -56 : 56);
            d.x += (mateX - d.x) * Math.min(1, dt * 4);
            d.y += (f.y - d.y) * Math.min(1, dt * 3);
          } else if (f && d.t >= 2) {
            const pull = Math.hypot(d.x - f.x, d.y - f.y) < 120;
            if (pull) {
              d.x += (f.x - d.x) * dt * 1.2;
              d.y += (f.y - d.y) * dt * 1.2;
            }
          }
          d.y -= rise * dt;
          if (d.y < killY()) {
            if (api.grace) d.y = killY() + 10;
            else api.end('flood');
            d.y = Math.max(d.y, killY() + 6);
          }
          if (d.y > api.h - 28) d.y = api.h - 28;
        }
        if (chainT > 0) chainT -= dt; else chain = 0;
        api.mark = f ? pairsNear(f.x).length : 0;
      },
      onLift(g) {
        api.acted += 1;
        const found = pairsNear(g.x);
        const bad = found.filter((p) => p.danger);
        const good = found.filter((p) => !p.danger);
        if (bad.length) {
          bad.forEach((p) => {
            api.burst(p.a.x, p.a.y, '#d9897a', 12);
            api.burst(p.b.x, p.b.y, '#d9897a', 12);
          });
          chain = 0; chainT = 0;
          api.sfx.miss();
          api.shake(4);
          for (const d of dots) d.y -= api.h * 0.05;
          if (!api.grace) {
            api.lives = Math.max(0, api.lives - 1);
            if (api.lives <= 0) api.end('snagged');
          }
          return;
        }
        if (!good.length) { api.sfx.skim(); return; }
        chain = chainT > 0 ? chain + 1 : 1;
        chainT = 1.3;
        good.forEach((p) => {
          api.burst(p.a.x, p.a.y, '#e2b56a', 14);
          api.burst(p.b.x, p.b.y, '#8ec9c2', 14);
          const y = api.h * (0.62 + Math.random() * 0.2);
          const sp = 48 + Math.random() * 20;
          p.a.x = api.w * 0.5 - sp; p.b.x = api.w * 0.5 + sp + 10;
          p.a.y = y; p.b.y = y + 12;
        });
        for (const d of dots) d.y = clamp(d.y + api.h * 0.06 * good.length, killY() + 8, api.h - 30);
        api.addScore(good.length * 150 * chain);
        api.sfx.bloom();
        if (good.length >= 2) { api.sfx.pop(); api.shake(3.5); }
      },
      draw(g) {
        let lead = api.h;
        for (const d of dots) if (d.y < lead) lead = d.y;
        g.fillStyle = '#2c3a48';
        g.fillRect(0, 0, api.w, api.h);
        const wash = g.createLinearGradient(0, lead, 0, api.h);
        wash.addColorStop(0, 'rgba(142,201,194,0)');
        wash.addColorStop(1, 'rgba(36,78,96,0.35)');
        g.fillStyle = wash;
        g.fillRect(0, lead, api.w, api.h - lead);
        const f = api.finger();
        if (f) {
          g.strokeStyle = hexAlpha('#e2b56a', 0.35);
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(f.x, killY());
          g.lineTo(f.x, api.h);
          g.stroke();
          for (const p of pairsNear(f.x)) {
            g.strokeStyle = hexAlpha(p.danger ? '#d9897a' : '#8ec9c2', 0.75);
            g.beginPath();
            g.moveTo(p.a.x, p.a.y);
            g.lineTo(p.b.x, p.b.y);
            g.stroke();
          }
        }
        if (chainT > 0) {
          g.strokeStyle = hexAlpha('#e2b56a', 0.6);
          g.lineWidth = 3;
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.5, 48 + 60 * (chainT / 1.3), 0, Math.PI * 2);
          g.stroke();
        }
        for (const d of dots) {
          const danger = d.t >= 2;
          if (danger) {
            g.strokeStyle = '#d9897a';
            g.lineWidth = 2;
            g.beginPath();
            g.arc(d.x, d.y, 12, 0, Math.PI * 2);
            g.stroke();
          }
          g.fillStyle = d.t === 0 ? '#e2b56a' : d.t === 1 ? '#8ec9c2' : '#d9897a';
          g.beginPath();
          g.arc(d.x, d.y, 7, 0, Math.PI * 2);
          g.fill();
        }
      },
    };
  },
});
