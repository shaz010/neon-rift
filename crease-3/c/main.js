import { mount, hexAlpha } from '../shared/kit.js';
import { classify, drawDot, drawFold, lineOf, reflect } from '../shared/fold.js';
import { drawField, juice, makeSwarm, redsOnLine } from '../shared/swarm.js';

mount({
  id: 'c',
  title: 'CR3-C',
  line: '',
  meter: 'lives',
  pips: 3,
  duration: 90,
  create(api) {
    const field = makeSwarm(api);
    const mandala = [];
    let shock = 0;
    let shockR = 0;
    let guide = 1.6;

    function thresh() { return 82 - Math.min(14, field.wave() * 3); }

    function pull(line, dt) {
      for (const d of field.dots) {
        if (d.saved || d.kind === 'hunter' || d.t >= 2) continue;
        const [rx, ry] = reflect(d.x, d.y, line);
        if (Math.hypot(rx - d.x, ry - d.y) > 120) continue;
        d.x += (rx - d.x) * Math.min(1, dt * 3.5);
        d.y += (ry - d.y) * Math.min(1, dt * 3.5);
      }
    }

    function nearLine(line, x, y, reach) {
      return Math.abs((x - line.ax) * line.nx + (y - line.ay) * line.ny) < reach;
    }

    function detonate(line) {
      if (!mandala.length || !line) return false;
      let mx = 0;
      let my = 0;
      mandala.forEach((n) => { mx += n.x; my += n.y; });
      mx /= mandala.length;
      my /= mandala.length;
      if (!nearLine(line, mx, my, 48)) return false;
      const n = mandala.length;
      mandala.forEach((node) => api.burst(node.x, node.y, '#e2b56a', 10));
      mandala.length = 0;
      field.bump(Math.ceil(n / 2));
      const gain = Math.round(n * 90 * (1 + Math.min(8, field.combo) * 0.25));
      api.addScore(gain);
      juice(api, n, n >= 8);
      api.shake(8);
      shock = 0.85;
      shockR = 10;
      if (gain > 700) api.callout('+' + gain);
      if (field.combo >= 4) {
        const cx = api.w * 0.5;
        const y = my;
        for (let i = 0; i < 4; i++) {
          const spread = 36 + i * 10;
          mandala.push({ x: cx - spread, y: y + i * 8, age: 0 });
          mandala.push({ x: cx + spread, y: y + i * 8, age: 0 });
        }
      }
      return true;
    }

    function reset() {
      mandala.length = 0;
      shock = 0;
      guide = 1.6;
      field.reset();
    }
    reset();

    return {
      reset,
      get streak() { return field.combo > 1 ? field.combo : 0; },
      update(dt) {
        const slow = shock > 0 ? 0.26 : 1;
        const f = api.finger();
        const line = lineOf(f);
        if (line && f && performance.now() - f.t0 > 200) pull(line, dt);
        field.step(dt, slow);
        const decay = (0.28 + field.wave() * 0.06) * dt;
        for (let i = mandala.length - 1; i >= 0; i--) {
          mandala[i].age += decay;
          if (mandala[i].age < 1) continue;
          const node = mandala.splice(i, 1)[0];
          field.dots.push({
            t: 4, kind: 'hunter', saved: false,
            x: node.x, y: node.y, vx: 0, vy: 0,
          });
        }
        if (shock > 0) {
          shock -= dt;
          shockR += Math.max(api.w, api.h) * dt * 1.3;
        }
        guide = Math.max(0, guide - dt);
        api.mark = mandala.length;
      },
      onLift(g) {
        api.acted += 1;
        const line = lineOf(g);
        if (detonate(line)) return;
        const reds = redsOnLine(field.dots, line, 28);
        if (reds.length) {
          reds.forEach((d) => { d.saved = true; api.burst(d.x, d.y, '#d9897a', 8); });
          field.breakCombo();
          mandala.length = 0;
          field.hurt('spoiled');
          return;
        }
        const hit = classify(field.dots, line, thresh());
        if (!hit.safe.length) { api.sfx.skim(); return; }
        const perfect = hit.safe.every((p) => p.dist < 20);
        field.bump(hit.safe.length);
        hit.safe.forEach((p) => {
          p.a.saved = true;
          p.b.saved = true;
          mandala.push({ x: p.a.x, y: p.a.y, age: 0 });
          mandala.push({ x: p.b.x, y: p.b.y, age: 0 });
          api.burst(p.a.x, p.a.y, '#e2b56a', 7);
          api.burst(p.b.x, p.b.y, '#8ec9c2', 7);
        });
        if (line) mandala.line = { ax: line.ax, ay: line.ay, nx: line.nx, ny: line.ny };
        const gain = Math.round(hit.safe.length * 75 * (1 + field.combo * 0.18) * (perfect ? 1.7 : 1));
        api.addScore(gain);
        juice(api, hit.safe.length, perfect);
        field.shove(api.h * 0.01 * hit.safe.length);
        if (hit.safe.length >= 4) {
          shock = 0.55;
          shockR = 16;
          api.shake(5);
        }
      },
      draw(g) {
        drawField(g, api, field.dots, shock);
        if (guide > 0) {
          g.strokeStyle = hexAlpha('#e2b56a', 0.32 * guide);
          g.setLineDash([6, 8]);
          g.beginPath();
          g.moveTo(api.w * 0.5, api.h * 0.18);
          g.lineTo(api.w * 0.5, api.h * 0.82);
          g.stroke();
          g.setLineDash([]);
        }
        if (mandala.length) {
          g.strokeStyle = hexAlpha('#e2b56a', 0.7);
          g.lineWidth = 1.5;
          g.beginPath();
          mandala.forEach((n, i) => { if (i) g.lineTo(n.x, n.y); else g.moveTo(n.x, n.y); });
          g.stroke();
          for (const n of mandala) {
            g.fillStyle = '#e2b56a';
            g.globalAlpha = 0.9;
            g.beginPath();
            g.arc(n.x, n.y, 5, 0, Math.PI * 2);
            g.fill();
          }
          g.globalAlpha = 1;
        }
        const f = api.finger();
        const line = lineOf(f);
        const pairs = classify(field.dots, line, thresh());
        drawFold(g, line, pairs);
        const hot = new Set();
        pairs.safe.forEach((p) => { hot.add(p.a); hot.add(p.b); });
        for (const d of field.dots) {
          if (d.saved || d.kind === 'hunter') continue;
          drawDot(g, d, hot.has(d));
        }
        if (shock > 0) {
          g.strokeStyle = hexAlpha('#8ec9c2', 0.4);
          g.lineWidth = 9;
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.5, shockR, 0, Math.PI * 2);
          g.stroke();
        }
      },
    };
  },
});
