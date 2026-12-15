import { mount, hexAlpha } from '../shared/kit.js';
import { classify, drawDot, drawFold, lineOf } from '../shared/fold.js';
import { drawField, juice, makeSwarm, redsOnLine } from '../shared/swarm.js';

mount({
  id: 'b',
  title: 'CR3-B',
  line: '',
  meter: 'lives',
  pips: 3,
  duration: 90,
  create(api) {
    const field = makeSwarm(api);
    const motes = [];
    let shock = 0;
    let shockR = 0;
    let guide = 1.6;

    function thresh() { return 84 - Math.min(16, field.wave() * 3); }
    function hands() {
      const all = api.fingers();
      if (all.length >= 2) {
        const fold = all.slice().sort((a, b) => b.moved - a.moved)[0];
        return { fold, ring: all.find((g) => g !== fold) || all[1] };
      }
      if (!all[0]) return { fold: null, ring: null };
      return all[0].moved > 18 ? { fold: all[0], ring: null } : { fold: null, ring: all[0] };
    }
    function ringR(ring) { return Math.min(150, 28 + (performance.now() - ring.t0) * 0.09); }
    function spawnMote(red) {
      motes.push({
        x: api.w * (0.12 + Math.random() * 0.76),
        y: api.h * (0.16 + Math.random() * 0.2),
        vy: 70 + field.wave() * 28 + Math.random() * 40,
        red: !!red,
        charged: false,
      });
    }
    function reset() {
      motes.length = 0;
      shock = 0;
      guide = 1.6;
      field.reset();
      for (let i = 0; i < 18; i++) spawnMote(i > 14);
    }
    reset();

    return {
      reset,
      get streak() { return field.combo > 1 ? field.combo : 0; },
      update(dt) {
        const slow = shock > 0 ? 0.3 : 1;
        field.step(dt, slow);
        const { ring } = hands();
        const want = 14 + field.wave() * 4;
        if (motes.length < want) spawnMote(field.wave() >= 2 && Math.random() < 0.2);
        for (let i = motes.length - 1; i >= 0; i--) {
          const m = motes[i];
          m.y += m.vy * dt * slow;
          if (ring) {
            const R = ringR(ring);
            if (Math.hypot(m.x - ring.x, m.y - ring.y) < R) m.charged = true;
          }
          if (m.y > api.h + 10) motes.splice(i, 1);
        }
        if (shock > 0) {
          shock -= dt;
          shockR += Math.max(api.w, api.h) * dt * 1.2;
        }
        guide = Math.max(0, guide - dt);
        api.mark = motes.reduce((n, m) => n + (m.charged ? 1 : 0), 0);
        api.armed = api.fingers().length;
      },
      onLift(g) {
        api.acted += 1;
        const { ring } = hands();
        const line = lineOf(g.moved > 16 ? g : null);
        if (!line) {
          if (ring && g === ring) {
            const caught = motes.filter((m) => m.charged && !m.red);
            if (caught.length) {
              caught.forEach((m) => api.burst(m.x, m.y, '#8ec9c2', 5));
              api.addScore(caught.length * 12);
              api.sfx.pop();
            }
          }
          return;
        }
        const tainted = ring && motes.some((m) => m.red && m.charged);
        const reds = redsOnLine(field.dots, line, 28);
        if (tainted || reds.length) {
          field.breakCombo();
          reds.forEach((d) => { d.saved = true; api.burst(d.x, d.y, '#d9897a', 8); });
          motes.forEach((m) => { if (m.charged && m.red) m.charged = false; });
          field.hurt('tainted');
          return;
        }
        const hit = classify(field.dots, line, thresh());
        if (!hit.safe.length) { api.sfx.skim(); return; }
        const charged = motes.filter((m) => m.charged && !m.red).length;
        const perfect = hit.safe.every((p) => p.dist < 22);
        const bonus = charged >= 6 ? 2 : charged >= 3 ? 1.5 : 1;
        field.bump(hit.safe.length + (charged >= 6 ? 3 : 0));
        const mult = (1 + Math.min(8, field.combo) * 0.2) * bonus * (perfect ? 1.6 : 1);
        hit.safe.forEach((p) => {
          p.a.saved = true;
          p.b.saved = true;
          api.burst(p.a.x, p.a.y, '#e2b56a', charged >= 6 ? 12 : 7);
          api.burst(p.b.x, p.b.y, '#8ec9c2', charged >= 6 ? 12 : 7);
        });
        motes.forEach((m) => {
          if (!m.charged || m.red) return;
          api.burst(m.x, m.y, '#e2b56a', 4);
          m.charged = false;
          m.y = -10;
        });
        const gain = Math.round(hit.safe.length * 80 * mult);
        api.addScore(gain);
        juice(api, hit.safe.length + (charged > 4 ? 3 : 0), perfect);
        field.shove(api.h * 0.01 * hit.safe.length);
        if (gain > 600) api.callout('+' + gain);
        if (hit.safe.length >= 3 || charged >= 6) {
          shock = 0.7;
          shockR = 24;
          api.shake(7);
        }
      },
      draw(g) {
        drawField(g, api, field.dots, shock);
        if (guide > 0) {
          g.strokeStyle = hexAlpha('#e2b56a', 0.3 * guide);
          g.setLineDash([6, 8]);
          g.beginPath();
          g.moveTo(api.w * 0.5, api.h * 0.18);
          g.lineTo(api.w * 0.5, api.h * 0.82);
          g.stroke();
          g.setLineDash([]);
        }
        const { fold, ring } = hands();
        const line = lineOf(fold);
        const pairs = classify(field.dots, line, thresh());
        drawFold(g, line, pairs);
        if (ring) {
          const R = ringR(ring);
          g.strokeStyle = hexAlpha('#8ec9c2', 0.85);
          g.lineWidth = 3;
          g.beginPath();
          g.arc(ring.x, ring.y, R, 0, Math.PI * 2);
          g.stroke();
        }
        for (const m of motes) {
          g.fillStyle = m.red ? '#d9897a' : m.charged ? '#e2b56a' : '#8ec9c2';
          g.globalAlpha = m.charged ? 0.95 : 0.55;
          g.beginPath();
          g.arc(m.x, m.y, m.charged ? 4.5 : 3, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
        const hot = new Set();
        pairs.safe.forEach((p) => { hot.add(p.a); hot.add(p.b); });
        for (const d of field.dots) {
          if (d.saved || d.kind === 'hunter') continue;
          drawDot(g, d, hot.has(d));
        }
        if (shock > 0) {
          g.strokeStyle = hexAlpha('#e2b56a', 0.35);
          g.lineWidth = 10;
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.5, shockR, 0, Math.PI * 2);
          g.stroke();
        }
      },
    };
  },
});
