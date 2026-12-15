import { mount, hexAlpha, clamp } from '../shared/kit.js';
import { AMBER, TEAL, classify, drawDot, drawFold, lineOf } from '../shared/fold.js';

// The fold you just clapped stays as a seam. The next fold that cuts it
// detonates. Hold still on a fold and safe dots pull into the mirror.
mount({
  id: 'c',
  title: 'CR2-C',
  line: 'Fold and clap. Cut the seam you left with the next fold.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let dots = [];
    let seams = [];
    let lives = 4;
    let streak = 0;
    let shock = 0;
    let shockR = 0;
    let guide = true;

    function thresh() { return 72; }
    function addPair(cx, y, spread, danger) {
      dots.push({ t: danger ? 2 : 0, x: cx - spread, y, saved: false });
      dots.push({ t: danger ? 3 : 1, x: cx + spread, y: y + 6, saved: false });
    }
    function layout() {
      dots = [];
      seams = [];
      lives = 4;
      streak = 0;
      shock = 0;
      guide = true;
      api.lives = 4;
      api.acted = 0;
      const cx = api.w * 0.5;
      const s = Math.min(70, api.w * 0.14);
      addPair(cx, api.h * 0.4, s, false);
      addPair(cx, api.h * 0.58, s + 14, false);
    }
    function shove(dy) {
      const top = api.h * 0.16;
      for (const d of dots) if (!d.saved) d.y = clamp(d.y + dy, top + 6, api.h - 24);
    }
    function cutsSeam(line) {
      return seams.some((s) => {
        const dot = line.nx * s.nx + line.ny * s.ny;
        return Math.abs(dot) < 0.55;
      });
    }
    function reset() { layout(); }
    reset();

    return {
      reset,
      get streak() { return streak > 1 ? streak : 0; },
      update(dt) {
        const f = api.finger();
        const line = lineOf(f);
        if (line && f && f.moved > 16 && f.moved < 80) {
          for (const d of dots) {
            if (d.saved || d.t >= 2) continue;
            const pullX = line.ax + (d.x - line.ax) * 0.2;
            d.x += ((line.ax * 2 - d.x) - d.x) * 0;
            d.x += (pullX - d.x) * dt * 0.4;
          }
        }
        for (const s of seams) s.age += dt;
        seams = seams.filter((s) => s.age < 1.6);
        if (shock > 0) {
          shock -= dt;
          shockR += Math.max(api.w, api.h) * dt * 0.9;
        }
        const rise = api.h * (0.028 + Math.min(0.04, api.runT * 0.001));
        const top = api.h * 0.16;
        for (const d of dots) {
          if (d.saved) continue;
          d.y -= rise * dt * (shock > 0 ? 0.3 : 1);
          if (d.y < top) {
            if (api.grace || shock > 0) d.y = top + 8;
            else api.end('flood');
          }
        }
        api.lives = lives;
        api.mark = seams.length;
      },
      onLift(g) {
        api.acted += 1;
        const line = lineOf(g);
        const hit = classify(dots, line, thresh());
        if (hit.danger.length) {
          hit.danger.forEach((p) => {
            p.a.saved = true;
            p.b.saved = true;
            api.burst(p.a.x, p.a.y, '#d9897a', 10);
          });
          streak = 0;
          seams = [];
          api.sfx.miss();
          shove(-api.h * 0.06);
          if (!api.grace) {
            lives = Math.max(0, lives - 1);
            api.lives = lives;
            if (lives <= 0) api.end('spoiled');
          }
          return;
        }
        if (!hit.safe.length) { api.sfx.skim(); return; }
        guide = false;
        const cut = line && cutsSeam(line);
        streak = cut ? streak + 1 : 1;
        hit.safe.forEach((p) => {
          api.burst(p.a.x, p.a.y, AMBER, cut ? 18 : 12);
          api.burst(p.b.x, p.b.y, TEAL, cut ? 16 : 10);
          p.a.saved = true;
          p.b.saved = true;
        });
        api.addScore(hit.safe.length * (cut ? 200 : 120) * Math.min(4, streak));
        api.sfx.bloom();
        shove(api.h * 0.05 * hit.safe.length);
        if (line) seams.push({ ax: line.ax, ay: line.ay, nx: line.nx, ny: line.ny, age: 0 });
        if (hit.safe.length >= 2 || cut) {
          shock = 0.7;
          shockR = 14;
          api.sfx.pop();
          api.shake(4);
        }
        if (dots.filter((d) => !d.saved).length < 4) {
          addPair(api.w * 0.5, api.h * (0.36 + Math.random() * 0.28), 50 + Math.random() * 16, api.acted > 1 && Math.random() < 0.35);
        }
      },
      draw(g) {
        g.fillStyle = '#2c3a4a';
        g.fillRect(0, 0, api.w, api.h);
        if (guide) {
          g.strokeStyle = hexAlpha(AMBER, 0.28);
          g.setLineDash([5, 9]);
          g.beginPath();
          g.moveTo(api.w * 0.5, api.h * 0.22);
          g.lineTo(api.w * 0.5, api.h * 0.8);
          g.stroke();
          g.setLineDash([]);
        }
        for (const s of seams) {
          const dx = -s.ny;
          const dy = s.nx;
          g.strokeStyle = hexAlpha(AMBER, 0.85 * (1 - s.age / 1.6));
          g.lineWidth = 6;
          g.beginPath();
          g.moveTo(s.ax - dx * 700, s.ay - dy * 700);
          g.lineTo(s.ax + dx * 700, s.ay + dy * 700);
          g.stroke();
        }
        if (shock > 0) {
          g.strokeStyle = hexAlpha(TEAL, 0.4);
          g.lineWidth = 8;
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.5, shockR, 0, Math.PI * 2);
          g.stroke();
        }
        const f = api.finger();
        const line = lineOf(f);
        const pairs = classify(dots, line, thresh());
        drawFold(g, line, pairs);
        const hot = new Set();
        pairs.safe.concat(pairs.danger).forEach((p) => { hot.add(p.a); hot.add(p.b); });
        for (const d of dots) drawDot(g, d, hot.has(d));
      },
    };
  },
});
