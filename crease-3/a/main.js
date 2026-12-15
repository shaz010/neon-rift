import { mount, hexAlpha } from '../shared/kit.js';
import { classify, drawDot, drawFold, lineOf, reflect } from '../shared/fold.js';
import { drawField, juice, makeSwarm, redsOnLine } from '../shared/swarm.js';

mount({
  id: 'a',
  title: 'CR3-A',
  line: '',
  meter: 'lives',
  pips: 3,
  duration: 90,
  create(api) {
    const field = makeSwarm(api);
    let shock = 0;
    let shockR = 0;
    let sx = 0;
    let sy = 0;
    let guide = 1.6;

    function thresh() { return 84 - Math.min(20, field.wave() * 4); }

    function pull(line, dt) {
      for (const d of field.dots) {
        if (d.saved || d.kind === 'hunter' || d.t >= 2) continue;
        const [rx, ry] = reflect(d.x, d.y, line);
        if (Math.hypot(d.x - line.ax, d.y - line.ay) > Math.min(api.w, api.h) * 0.42) continue;
        d.x += (rx - d.x) * Math.min(1, dt * 4.5);
        d.y += (ry - d.y) * Math.min(1, dt * 4.5);
      }
    }

    function clap(pairs, perfect) {
      field.bump(pairs.length + (perfect ? 2 : 0));
      const mult = 1 + Math.min(8, field.combo) * 0.22;
      let mx = 0;
      let my = 0;
      pairs.forEach((p) => {
        mx += (p.a.x + p.b.x) / 2;
        my += (p.a.y + p.b.y) / 2;
        p.a.saved = true;
        p.b.saved = true;
        api.burst(p.a.x, p.a.y, '#e2b56a', 8);
        api.burst(p.b.x, p.b.y, '#8ec9c2', 8);
      });
      const gain = Math.round(pairs.length * 70 * mult * (perfect ? 2 : 1));
      api.addScore(gain);
      juice(api, pairs.length, perfect);
      field.shove(api.h * 0.012 * pairs.length);
      if (gain > 500) api.callout('+' + gain);
      if (pairs.length >= 3 || perfect) {
        shock = 0.72;
        shockR = 20;
        sx = mx / pairs.length;
        sy = my / pairs.length;
        api.shake(6);
      }
    }

    function spoil(reds) {
      reds.forEach((d) => { d.saved = true; api.burst(d.x, d.y, '#d9897a', 10); });
      field.breakCombo();
      field.shove(-api.h * 0.04);
      field.hurt('spoiled');
    }

    function reset() {
      shock = 0;
      guide = 1.6;
      field.reset();
    }
    reset();

    return {
      reset,
      get streak() { return field.combo > 1 ? field.combo : 0; },
      update(dt) {
        const slow = shock > 0 ? 0.28 : 1;
        const f = api.finger();
        const line = lineOf(f);
        if (line && f && performance.now() - f.t0 > 180) pull(line, dt * (shock > 0 ? 0.4 : 1));
        field.step(dt, slow);
        if (shock > 0) {
          shock -= dt;
          shockR += Math.max(api.w, api.h) * dt * 1.35;
          for (const d of field.dots) {
            if (d.saved || d.swept || d.kind === 'hunter') {
              if (d.kind === 'hunter' && !d.saved) {
                const dist = Math.hypot(d.x - sx, d.y - sy);
                if (dist < shockR) { d.saved = true; api.burst(d.x, d.y, '#d9897a', 6); }
              }
              continue;
            }
            const dist = Math.hypot(d.x - sx, d.y - sy);
            if (dist > shockR || dist < shockR - 30 || d.t >= 2) continue;
            d.swept = true;
            const [rx, ry] = reflect(d.x, d.y, { ax: sx, ay: sy, nx: 1, ny: 0 });
            if (Math.hypot(d.x - rx, d.y - ry) < 70) {
              d.saved = true;
              api.burst(d.x, d.y, d.t === 0 ? '#e2b56a' : '#8ec9c2', 6);
              api.addScore(40 * Math.max(1, field.combo));
            }
          }
        }
        guide = Math.max(0, guide - dt);
        api.mark = field.dots.reduce((n, d) => n + (!d.saved && d.kind !== 'hunter' ? 1 : 0), 0);
      },
      onLift(g) {
        api.acted += 1;
        const line = lineOf(g);
        const reds = redsOnLine(field.dots, line, 30);
        if (reds.length) { spoil(reds); return; }
        const hit = classify(field.dots, line, thresh());
        if (!hit.safe.length) { api.sfx.skim(); return; }
        const perfect = hit.safe.every((p) => p.dist < 20);
        clap(hit.safe, perfect);
      },
      draw(g) {
        drawField(g, api, field.dots, shock);
        if (guide > 0) {
          g.strokeStyle = hexAlpha('#e2b56a', 0.35 * guide);
          g.setLineDash([6, 8]);
          g.beginPath();
          g.moveTo(api.w * 0.5, api.h * 0.18);
          g.lineTo(api.w * 0.5, api.h * 0.82);
          g.stroke();
          g.setLineDash([]);
        }
        const f = api.finger();
        const line = lineOf(f);
        const pairs = classify(field.dots, line, thresh());
        drawFold(g, line, pairs);
        const hot = new Set();
        pairs.safe.concat(pairs.danger).forEach((p) => { hot.add(p.a); hot.add(p.b); });
        for (const d of field.dots) {
          if (d.saved || d.kind === 'hunter') continue;
          drawDot(g, d, hot.has(d));
        }
        if (shock > 0) {
          g.strokeStyle = hexAlpha('#8ec9c2', 0.45);
          g.lineWidth = 8;
          g.beginPath();
          g.arc(sx, sy, shockR, 0, Math.PI * 2);
          g.stroke();
        }
      },
    };
  },
});
