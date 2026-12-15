import { mount, hexAlpha, clamp } from '../shared/kit.js';

// Slide the pivot. The pendulum swings under it and banks whatever safe
// dots you have pulled onto its arc. Reds on the arc spoil the pass.
mount({
  id: 'c',
  title: 'CH-C',
  line: 'Slide the pivot. The swing banks what you pulled in.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let dots = [];
    let lives = 4;
    let streak = 0;
    let pivotX = 0;
    let released = false;
    let swing = -1.05;
    let dir = 1;

    function length() { return api.h * 0.4; }
    function pivotY() { return api.h * 0.18; }
    function bobPos() {
      return {
        x: pivotX + Math.sin(swing) * length() * 0.55,
        y: pivotY() + Math.cos(swing) * length(),
      };
    }
    function layout() {
      dots = [];
      lives = 4;
      streak = 0;
      released = false;
      swing = -1.05;
      dir = 1;
      pivotX = api.w * 0.5;
      api.lives = 4;
      api.acted = 0;
      const home = { x: api.w * 0.5, y: pivotY() + length() };
      for (let i = 0; i < 4; i++) {
        dots.push({
          x: home.x + (i - 1.5) * 22,
          y: home.y + (i % 2 ? 8 : -6),
          red: false, ordered: true, saved: false,
        });
      }
      dots.push({ x: api.w * 0.82, y: home.y, red: true, ordered: false, saved: false });
    }
    function shove(dy) {
      const top = api.h * 0.16;
      for (const d of dots) if (!d.saved) d.y = clamp(d.y + dy, top + 8, api.h - 24);
    }
    function hit(d) {
      if (d.red) {
        d.saved = true;
        streak = 0;
        api.burst(d.x, d.y, '#d9897a', 12);
        api.sfx.miss();
        api.shake(3);
        shove(-api.h * 0.06);
        if (!api.grace) {
          lives = Math.max(0, lives - 1);
          api.lives = lives;
          if (lives <= 0) api.end('spoiled');
        }
        return;
      }
      d.saved = true;
      streak += 1;
      api.burst(d.x, d.y, '#e2b56a', 12);
      api.burst(d.x, d.y, '#8ec9c2', 8);
      api.addScore(110 * Math.min(4, streak));
      api.sfx.bloom();
      if (streak % 3 === 0) { api.sfx.pop(); api.shake(3.5); }
      shove(api.h * 0.04);
    }
    function refill() {
      const y = pivotY() + length();
      while (dots.filter((d) => !d.saved).length < 5) {
        const red = api.acted > 0 && Math.random() < 0.3;
        dots.push({
          x: api.w * (0.2 + Math.random() * 0.6),
          y: y + 30 + Math.random() * api.h * 0.12,
          red, ordered: false, saved: false,
        });
      }
      if (dots.length > 16) dots = dots.filter((d) => !d.saved).concat(dots.filter((d) => d.saved).slice(-4));
    }
    function reset() { layout(); }
    reset();

    return {
      reset,
      get streak() { return streak > 1 ? streak : 0; },
      update(dt) {
        const f = api.finger();
        if (f) {
          pivotX = clamp(f.x, 36, api.w - 36);
          if (!released) released = true;
          const arcY = pivotY() + length();
          for (const d of dots) {
            if (d.saved || d.red) continue;
            if (Math.hypot(d.x - pivotX, d.y - arcY) < Math.min(api.w, api.h) * 0.22) {
              d.x += (pivotX - d.x) * Math.min(1, dt * 5);
              d.y += (arcY - d.y) * Math.min(1, dt * 5);
              d.ordered = true;
            }
          }
        }
        if (released) {
          const speed = 2.2 + Math.min(1.6, api.runT * 0.04);
          swing += dir * speed * dt;
          if (swing > 1.15) dir = -1;
          if (swing < -1.15) dir = 1;
        }
        const b = bobPos();
        const reach = Math.min(api.w, api.h) * 0.1;
        for (const d of dots) {
          if (d.saved) continue;
          if (Math.hypot(d.x - b.x, d.y - b.y) < reach && (d.ordered || d.red)) hit(d);
        }
        const rise = api.h * (0.028 + Math.min(0.04, api.runT * 0.001));
        const top = api.h * 0.16;
        for (const d of dots) {
          if (d.saved || d.ordered) continue;
          d.y -= rise * dt;
          if (d.y < top) {
            if (api.grace) d.y = top + 10;
            else api.end('flood');
          }
        }
        refill();
        api.lives = lives;
        api.acted = released ? 1 : 0;
        api.mark = dots.filter((d) => d.ordered && !d.saved).length;
      },
      draw(g) {
        g.fillStyle = '#243044';
        g.fillRect(0, 0, api.w, api.h);
        const y = pivotY() + length();
        g.strokeStyle = hexAlpha('#8ec9c2', 0.35);
        g.lineWidth = 2;
        g.beginPath();
        g.arc(pivotX, pivotY(), length(), 0.4, Math.PI - 0.4);
        g.stroke();
        const b = bobPos();
        g.strokeStyle = hexAlpha('#c4b49a', 0.8);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(pivotX, pivotY());
        g.lineTo(b.x, b.y);
        g.stroke();
        g.fillStyle = '#e2b56a';
        g.fillRect(pivotX - 18, pivotY() - 8, 36, 10);
        g.fillStyle = '#8ec9c2';
        g.beginPath();
        g.arc(b.x, b.y, 12, 0, Math.PI * 2);
        g.fill();
        for (const d of dots) {
          if (d.saved) continue;
          if (d.red) {
            g.strokeStyle = '#d9897a';
            g.lineWidth = 2;
            g.beginPath();
            g.arc(d.x, d.y, 11, 0, Math.PI * 2);
            g.stroke();
          }
          g.fillStyle = d.red ? '#d9897a' : d.ordered ? '#e2b56a' : '#8ec9c2';
          g.beginPath();
          g.arc(d.x, d.y, 6.5, 0, Math.PI * 2);
          g.fill();
        }
      },
    };
  },
});
