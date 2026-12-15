import { mount, hexAlpha, clamp } from '../shared/kit.js';
import { AMBER, TEAL, classify, drawDot, drawFold, lineOf } from '../shared/fold.js';

// One finger is the fold. The other grows a ring. The lift still claps the
// mirror. A loaded ring turns that clap into the shockwave.
mount({
  id: 'b',
  title: 'CR2-B',
  line: 'Fold with one finger. Grow a ring with the other. Lift to clap.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let dots = [];
    let motes = [];
    let lives = 4;
    let streak = 0;
    let chainT = 0;
    let shock = 0;
    let shockR = 0;
    let guide = true;

    function thresh() { return 72; }
    function addPair(cx, y, spread) {
      dots.push({ t: 0, x: cx - spread, y, saved: false });
      dots.push({ t: 1, x: cx + spread, y: y + 6, saved: false });
    }
    function layout() {
      dots = [];
      motes = [];
      lives = 4;
      streak = 0;
      chainT = 0;
      shock = 0;
      guide = true;
      api.lives = 4;
      api.acted = 0;
      const cx = api.w * 0.5;
      const s = Math.min(70, api.w * 0.14);
      addPair(cx, api.h * 0.4, s);
      addPair(cx, api.h * 0.58, s + 16);
      motes.push({ x: api.w * 0.78, y: api.h * 0.34, caught: false, vy: 28 });
      motes.push({ x: api.w * 0.22, y: api.h * 0.3, caught: false, vy: 24 });
    }
    function hands() {
      const all = api.fingers();
      if (all.length >= 2) {
        const fold = all.slice().sort((a, b) => b.moved - a.moved)[0];
        const ring = all.find((g) => g !== fold) || all[1];
        return { fold, ring };
      }
      if (!all[0]) return { fold: null, ring: null };
      if (all[0].moved > 18) return { fold: all[0], ring: null };
      return { fold: null, ring: all[0] };
    }
    function shove(dy) {
      const top = api.h * 0.16;
      for (const d of dots) if (!d.saved) d.y = clamp(d.y + dy, top + 6, api.h - 24);
    }
    function reset() { layout(); }
    reset();

    return {
      reset,
      get streak() { return streak > 1 ? streak : 0; },
      update(dt) {
        const { ring } = hands();
        for (const m of motes) {
          if (m.caught) {
            if (ring) {
              m.x += (ring.x - m.x) * 0.25;
              m.y += (ring.y - m.y) * 0.25;
            }
            continue;
          }
          m.y += m.vy * dt;
          if (m.y > api.h * 0.9) {
            m.y = api.h * 0.22;
            m.x = api.w * (0.2 + Math.random() * 0.6);
          }
          if (ring) {
            const life = 16 + (performance.now() - ring.t0) * 0.08;
            if (Math.hypot(m.x - ring.x, m.y - ring.y) < life) m.caught = true;
          }
        }
        if (chainT > 0) chainT -= dt;
        else streak = shock > 0 ? streak : 0;
        if (shock > 0) {
          shock -= dt;
          shockR += Math.max(api.w, api.h) * dt;
        }
        const rise = api.h * (0.026 + Math.min(0.035, api.runT * 0.0008));
        const top = api.h * 0.16;
        for (const d of dots) {
          if (d.saved) continue;
          d.y -= rise * dt * (shock > 0 ? 0.35 : 1);
          if (d.y < top) {
            if (api.grace || shock > 0) d.y = top + 8;
            else api.end('flood');
          }
        }
        api.lives = lives;
        api.mark = motes.filter((m) => m.caught).length;
        api.armed = api.fingers().length;
      },
      onLift(g) {
        api.acted += 1;
        const line = lineOf(g);
        const hit = classify(dots, line, thresh());
        if (hit.danger.length) {
          hit.danger.forEach((p) => { p.a.saved = true; p.b.saved = true; api.burst(p.a.x, p.a.y, '#d9897a', 10); });
          streak = 0;
          chainT = 0;
          api.sfx.miss();
          shove(-api.h * 0.05);
          if (!api.grace) {
            lives = Math.max(0, lives - 1);
            api.lives = lives;
            if (lives <= 0) api.end('spoiled');
          }
          return;
        }
        if (!hit.safe.length) {
          if (g.moved < 20) {
            const caught = motes.filter((m) => m.caught);
            caught.forEach((m) => {
              api.burst(m.x, m.y, TEAL, 8);
              m.caught = false;
              m.y = api.h * 0.24;
            });
            if (caught.length) api.addScore(caught.length * 40);
          }
          api.sfx.skim();
          return;
        }
        guide = false;
        const loaded = motes.some((m) => m.caught);
        streak = chainT > 0 ? streak + 1 : 1;
        chainT = 1.25;
        hit.safe.forEach((p) => {
          api.burst(p.a.x, p.a.y, AMBER, loaded ? 18 : 12);
          api.burst(p.b.x, p.b.y, TEAL, loaded ? 16 : 10);
          p.a.saved = true;
          p.b.saved = true;
        });
        const caught = motes.filter((m) => m.caught);
        caught.forEach((m) => {
          api.burst(m.x, m.y, AMBER, 10);
          m.caught = false;
          m.y = api.h * 0.22;
        });
        api.addScore(hit.safe.length * (loaded ? 180 : 120) * Math.min(4, streak));
        api.sfx.bloom();
        shove(api.h * 0.045 * hit.safe.length);
        if (hit.safe.length >= 2 || loaded) {
          shock = 0.75;
          shockR = 18;
          api.sfx.pop();
          api.shake(4);
        }
        if (dots.filter((d) => !d.saved).length < 4) {
          addPair(api.w * (0.4 + Math.random() * 0.2), api.h * (0.42 + Math.random() * 0.2), 52);
          if (api.acted > 1 && Math.random() < 0.4) {
            const x = api.w * 0.78;
            dots.push({ t: 2, x: x - 24, y: api.h * 0.5, saved: false });
            dots.push({ t: 3, x: x + 24, y: api.h * 0.5, saved: false });
          }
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
        const { fold, ring } = hands();
        const line = lineOf(fold);
        const pairs = classify(dots, line, thresh());
        drawFold(g, line, pairs);
        if (ring) {
          const life = 16 + (performance.now() - ring.t0) * 0.08;
          g.strokeStyle = hexAlpha(TEAL, 0.85);
          g.lineWidth = 3;
          g.beginPath();
          g.arc(ring.x, ring.y, life, 0, Math.PI * 2);
          g.stroke();
        }
        if (chainT > 0) {
          g.strokeStyle = hexAlpha(AMBER, 0.55);
          g.lineWidth = 3;
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.48, 36 + 70 * (chainT / 1.25), 0, Math.PI * 2);
          g.stroke();
        }
        if (shock > 0) {
          g.strokeStyle = hexAlpha(TEAL, 0.4);
          g.lineWidth = 8;
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.5, shockR, 0, Math.PI * 2);
          g.stroke();
        }
        const hot = new Set();
        pairs.safe.concat(pairs.danger).forEach((p) => { hot.add(p.a); hot.add(p.b); });
        for (const d of dots) drawDot(g, d, hot.has(d));
        for (const m of motes) {
          g.fillStyle = m.caught ? AMBER : TEAL;
          g.beginPath();
          g.arc(m.x, m.y, m.caught ? 7 : 5, 0, Math.PI * 2);
          g.fill();
        }
      },
    };
  },
});
