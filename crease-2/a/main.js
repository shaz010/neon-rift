import { mount, hexAlpha, clamp } from '../shared/kit.js';
import { AMBER, TEAL, classify, drawDot, drawFold, lineOf, reflect } from '../shared/fold.js';

// The fold pulls messy pairs into a mirror, then the lift claps them.
mount({
  id: 'a',
  title: 'CR2-A',
  line: 'Drag the fold. Hold, and they slide into line. Lift to clap.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let dots = [];
    let lives = 4;
    let streak = 0;
    let chainT = 0;
    let shock = 0;
    let shockR = 0;
    let shockX = 0;
    let shockY = 0;
    let guide = true;

    function thresh() { return 70 - Math.min(18, api.runT * 0.25); }
    function addPair(cx, y, spread, danger, skew) {
      const t0 = danger ? 2 : 0;
      const t1 = danger ? 3 : 1;
      dots.push({ t: t0, x: cx - spread, y, saved: false });
      dots.push({ t: t1, x: cx + spread + (skew || 0), y: y + (skew ? 18 : 6), saved: false });
    }
    function layout() {
      dots = [];
      lives = 4;
      streak = 0;
      chainT = 0;
      shock = 0;
      guide = true;
      api.lives = 4;
      api.acted = 0;
      const cx = api.w * 0.5;
      const s = Math.min(72, api.w * 0.15);
      addPair(cx, api.h * 0.4, s, false, 0);
      addPair(cx, api.h * 0.58, s + 14, false, 0);
    }
    function shove(dy) {
      const top = api.h * 0.16;
      for (const d of dots) if (!d.saved) d.y = clamp(d.y + dy, top + 6, api.h - 24);
    }
    function spoil(list) {
      list.forEach((p) => {
        p.a.saved = true;
        p.b.saved = true;
        api.burst(p.a.x, p.a.y, '#d9897a', 10);
      });
      streak = 0;
      chainT = 0;
      api.sfx.miss();
      api.shake(3);
      shove(-api.h * 0.06);
      if (!api.grace) {
        lives = Math.max(0, lives - 1);
        api.lives = lives;
        if (lives <= 0) api.end('spoiled');
      }
    }
    function clap(pairs) {
      guide = false;
      streak = chainT > 0 ? streak + 1 : 1;
      chainT = 1.3;
      let mx = 0;
      let my = 0;
      pairs.forEach((p) => {
        mx += (p.a.x + p.b.x) / 2;
        my += (p.a.y + p.b.y) / 2;
        api.burst(p.a.x, p.a.y, AMBER, 12 + streak * 2);
        api.burst(p.b.x, p.b.y, TEAL, 12 + streak * 2);
        p.a.saved = true;
        p.b.saved = true;
      });
      api.addScore(pairs.length * 120 * Math.min(4, streak));
      api.sfx.bloom();
      shove(api.h * 0.05 * pairs.length);
      if (pairs.length >= 2) {
        shock = 0.8;
        shockR = 16;
        shockX = mx / pairs.length;
        shockY = my / pairs.length;
        api.sfx.pop();
        api.shake(4);
      }
      refill();
    }
    function refill() {
      const cx = api.w * (0.35 + Math.random() * 0.3);
      const y = api.h * (0.4 + Math.random() * 0.25);
      const skew = api.acted > 0 ? 26 : 0;
      const danger = api.acted > 0 && Math.random() < 0.3;
      if (dots.filter((d) => !d.saved).length < 6) addPair(cx, y, 48 + Math.random() * 20, danger, skew);
      dots = dots.filter((d) => !d.saved).concat(dots.filter((d) => d.saved).slice(-4));
    }
    function reset() { layout(); }
    reset();

    return {
      reset,
      get streak() { return streak > 1 ? streak : 0; },
      update(dt) {
        const f = api.finger();
        const line = lineOf(f);
        const held = f && performance.now() - f.t0 > 320;
        if (line && held) {
          for (const d of dots) {
            if (d.saved || d.t >= 2) continue;
            const [rx, ry] = reflect(d.x, d.y, line);
            let mate = null;
            let best = 1e9;
            for (const o of dots) {
              if (o.saved || o.t !== d.t + 1 && o.t !== d.t - 1) continue;
              const dist = Math.hypot(o.x - rx, o.y - ry);
              if (dist < best) { best = dist; mate = o; }
            }
            if (mate && best < 90) {
              d.x += (rx - d.x) * Math.min(1, dt * 3.2);
              d.y += (ry - d.y) * Math.min(1, dt * 3.2);
            }
          }
        }
        if (chainT > 0) chainT -= dt;
        else if (chainT <= 0) streak = shock > 0 ? streak : (chainT === 0 ? 0 : streak);
        if (chainT <= 0 && shock <= 0) streak = 0;
        if (shock > 0) {
          shock -= dt;
          shockR += Math.max(api.w, api.h) * dt * 0.85;
          for (const d of dots) {
            if (d.saved || d.swept) continue;
            const dist = Math.hypot(d.x - shockX, d.y - shockY);
            if (dist < shockR && dist > shockR - 28 && d.t < 2) {
              d.swept = true;
              d.saved = true;
              api.burst(d.x, d.y, d.t === 0 ? AMBER : TEAL, 8);
              api.addScore(60 * Math.max(1, streak));
            }
          }
        }
        const rise = api.h * (0.028 + Math.min(0.04, api.runT * 0.001));
        const top = api.h * 0.16;
        const slow = shock > 0 ? 0.35 : 1;
        for (const d of dots) {
          if (d.saved) continue;
          d.y -= rise * dt * slow;
          if (d.y < top) {
            if (api.grace || shock > 0) d.y = top + 8;
            else api.end('flood');
          }
        }
        api.lives = lives;
        const seen = classify(dots, line, thresh());
        api.mark = seen.safe.length;
      },
      onLift(g) {
        api.acted += 1;
        const line = lineOf(g);
        const hit = classify(dots, line, thresh());
        if (hit.danger.length) { spoil(hit.danger); return; }
        if (hit.safe.length) { clap(hit.safe); return; }
        api.sfx.skim();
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
        if (chainT > 0) {
          g.strokeStyle = hexAlpha(AMBER, 0.3 + chainT * 0.4);
          g.lineWidth = 3 + Math.min(4, streak);
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.5, 40 + 80 * (chainT / 1.3), 0, Math.PI * 2);
          g.stroke();
        }
        if (shock > 0) {
          g.strokeStyle = hexAlpha(TEAL, 0.45);
          g.lineWidth = 7;
          g.beginPath();
          g.arc(shockX, shockY, shockR, 0, Math.PI * 2);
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
