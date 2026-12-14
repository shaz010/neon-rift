import { mount, hexAlpha, clamp } from '../shared/kit.js';

mount({
  id: 'b',
  title: 'SF-B',
  line: 'One finger folds. The other grows a ring.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let dots = [];
    let motes = [];
    let chainT = 0;
    let chain = 0;

    function layout() {
      dots = [];
      motes = [];
      const cx = api.w * 0.5;
      const cy = api.h * 0.48;
      const s = Math.min(78, api.w * 0.16);
      [[cy - 50, s], [cy + 46, s + 16]].forEach(([y, spread]) => {
        dots.push({ t: 0, x: cx - spread, y });
        dots.push({ t: 1, x: cx + spread, y: y + 6 });
      });
      motes.push({ x: api.w * 0.78, y: api.h * 0.58, caught: false, vy: 18 });
      motes.push({ x: api.w * 0.22, y: api.h * 0.62, caught: false, vy: 16 });
    }
    function lineOf(g) {
      if (!g || g.moved < 16) return null;
      const dx = g.x - g.startX;
      const dy = g.y - g.startY;
      const len = Math.hypot(dx, dy) || 1;
      return { ax: (g.x + g.startX) / 2, ay: (g.y + g.startY) / 2, nx: -dy / len, ny: dx / len };
    }
    function reflect(px, py, line) {
      const dist = (px - line.ax) * line.nx + (py - line.ay) * line.ny;
      return [px - 2 * dist * line.nx, py - 2 * dist * line.ny];
    }
    function match(line) {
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
        if (c.dist > 64) break;
        if (used.has(c.a) || used.has(c.b)) continue;
        used.add(c.a); used.add(c.b);
        pairs.push(c);
      }
      return pairs;
    }
    function hands() {
      const all = api.fingers();
      let fold = null;
      let ring = null;
      if (all.length >= 2) {
        fold = all.slice().sort((a, b) => b.moved - a.moved)[0];
        ring = all.find((g) => g !== fold) || all[1];
      } else if (all[0]) {
        if (all[0].moved > 18) fold = all[0];
        else ring = all[0];
      }
      return { fold, ring, all };
    }
    function reset() {
      chain = 0; chainT = 0;
      api.lives = 4; api.acted = 0;
      layout();
    }
    reset();
    return {
      reset,
      get streak() { return chain > 1 ? chain : 0; },
      update(dt) {
        const { ring } = hands();
        for (const m of motes) {
          if (m.caught) {
            if (ring) { m.x += (ring.x - m.x) * 0.2; m.y += (ring.y - m.y) * 0.2; }
            continue;
          }
          m.y += m.vy * dt;
          if (m.y > api.h - 30) { m.y = api.h * 0.3; m.x = api.w * (0.2 + Math.random() * 0.6); }
          if (ring) {
            const life = 18 + (performance.now() - ring.t0) * 0.09;
            if (Math.hypot(m.x - ring.x, m.y - ring.y) < life) m.caught = true;
          }
        }
        if (chainT > 0) chainT -= dt; else chain = 0;
        api.mark = motes.filter((m) => m.caught).length;
      },
      onLift(g) {
        api.acted += 1;
        const line = lineOf(g);
        let gained = 0;
        if (line) {
          const pairs = match(line);
          if (pairs.length) {
            chain = chainT > 0 ? chain + 1 : 1;
            chainT = 1.25;
            pairs.forEach((p) => {
              api.burst(p.a.x, p.a.y, '#e2b56a', 12);
              api.burst(p.b.x, p.b.y, '#8ec9c2', 12);
              const y = api.h * (0.38 + Math.random() * 0.2);
              const sp = 50 + Math.random() * 24;
              p.a.x = api.w * 0.5 - sp; p.b.x = api.w * 0.5 + sp;
              p.a.y = y; p.b.y = y + 6;
            });
            gained += pairs.length * 150 * chain;
            api.sfx.bloom();
            if (pairs.length >= 2 || motes.some((m) => m.caught)) {
              api.sfx.pop();
              api.shake(3);
              gained += 80;
            }
          }
        }
        const mine = g.moved < 24;
        if (mine) {
          const caught = motes.filter((m) => m.caught && Math.hypot(m.x - g.x, m.y - g.y) < 160);
          caught.forEach((m) => {
            api.burst(m.x, m.y, '#8ec9c2', 10);
            m.caught = false;
            m.y = api.h * 0.28;
            m.x = api.w * (0.25 + Math.random() * 0.5);
          });
          if (caught.length) {
            gained += caught.length * 90;
            api.sfx.pop();
          }
        }
        if (gained) api.addScore(gained);
        else api.sfx.skim();
      },
      draw(g) {
        g.fillStyle = '#2a3646';
        g.fillRect(0, 0, api.w, api.h);
        const { fold, ring } = hands();
        if (fold) {
          const line = lineOf(fold);
          if (line) {
            const dx = -line.ny, dy = line.nx;
            g.strokeStyle = hexAlpha('#e2b56a', 0.85);
            g.lineWidth = 3;
            g.beginPath();
            g.moveTo(line.ax - dx * 800, line.ay - dy * 800);
            g.lineTo(line.ax + dx * 800, line.ay + dy * 800);
            g.stroke();
            for (const p of match(line)) {
              g.strokeStyle = hexAlpha('#8ec9c2', 0.7);
              g.beginPath();
              g.moveTo(p.a.x, p.a.y);
              g.lineTo(p.b.x, p.b.y);
              g.stroke();
            }
          }
        }
        if (ring) {
          const life = 18 + (performance.now() - ring.t0) * 0.09;
          g.strokeStyle = hexAlpha('#8ec9c2', 0.8);
          g.lineWidth = 3;
          g.beginPath();
          g.arc(ring.x, ring.y, life, 0, Math.PI * 2);
          g.stroke();
        }
        if (chainT > 0) {
          g.strokeStyle = hexAlpha('#e2b56a', 0.55);
          g.lineWidth = 3;
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.42, 36 + 70 * (chainT / 1.25), 0, Math.PI * 2);
          g.stroke();
        }
        for (const d of dots) {
          g.fillStyle = d.t === 0 ? '#e2b56a' : '#8ec9c2';
          g.beginPath();
          g.arc(d.x, d.y, 7, 0, Math.PI * 2);
          g.fill();
        }
        for (const m of motes) {
          g.fillStyle = m.caught ? '#e2b56a' : '#d9897a';
          g.beginPath();
          g.arc(m.x, m.y, m.caught ? 8 : 6, 0, Math.PI * 2);
          g.fill();
        }
      },
    };
  },
});
