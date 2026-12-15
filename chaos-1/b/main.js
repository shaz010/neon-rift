import { mount, hexAlpha, clamp } from '../shared/kit.js';

// Carry dots in a fading cloak and deliver them through the pendulum's gate
// while the weight is lighting it.
mount({
  id: 'b',
  title: 'CH-B',
  line: 'Drag the cloth through the lit gate.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let dots = [];
    let lives = 4;
    let streak = 0;
    let swinging = false;
    let swingAt = 0;
    let fade = 1;

    function pivot() { return { x: api.w * 0.5, y: api.h * 0.2 }; }
    function length() { return api.h * 0.38; }
    function angle() {
      if (!swinging) return 0;
      const speed = 1.25 + Math.min(1.6, api.runT * 0.045);
      return (0.85 + Math.min(0.3, api.runT * 0.004)) * Math.sin((api.runT - swingAt) * speed);
    }
    function bob() {
      const p = pivot();
      const len = length();
      const a = angle();
      return { x: p.x + Math.sin(a) * len * 0.12, y: p.y + Math.cos(a) * len, a, p };
    }
    function gateLit() { return Math.abs(angle()) < 0.36; }
    function gateCenter() {
      const p = pivot();
      return { x: p.x, y: p.y + length() };
    }
    function inGate(x, y) {
      const c = gateCenter();
      return Math.hypot(x - c.x, y - c.y) < Math.min(api.w, api.h) * 0.16;
    }
    function layout() {
      dots = [];
      lives = 4;
      streak = 0;
      swinging = false;
      swingAt = 0;
      fade = 1;
      api.lives = 4;
      api.acted = 0;
      const g = gateCenter();
      for (let i = 0; i < 4; i++) {
        dots.push({
          x: api.w * 0.5 + (i - 1.5) * 28,
          y: g.y - Math.min(api.h, api.w) * 0.16,
          red: false, carried: false, saved: false,
        });
      }
    }
    function shove(dy) {
      const top = api.h * 0.16;
      for (const d of dots) if (!d.saved) d.y = clamp(d.y + dy, top + 8, api.h - 24);
    }
    function deliver(list) {
      const reds = list.filter((d) => d.red);
      if (reds.length) {
        list.forEach((d) => { d.saved = true; d.carried = false; api.burst(d.x, d.y, '#d9897a', 8); });
        streak = 0;
        api.sfx.miss();
        shove(-api.h * 0.06);
        if (!api.grace) {
          lives = Math.max(0, lives - 1);
          api.lives = lives;
          if (lives <= 0) api.end('spoiled');
        }
        return;
      }
      if (!list.length) return;
      streak += 1;
      const c = gateCenter();
      list.forEach((d) => {
        d.saved = true;
        d.carried = false;
        api.burst(c.x, c.y, '#e2b56a', 14);
        api.burst(d.x, d.y, '#8ec9c2', 8);
      });
      api.addScore(list.length * 100 * Math.min(4, streak));
      api.sfx.bloom();
      if (list.length >= 3) { api.sfx.pop(); api.shake(4); }
      shove(api.h * 0.05 * list.length);
      if (!swinging) { swinging = true; swingAt = api.runT; }
      refill();
    }
    function refill() {
      const g = gateCenter();
      while (dots.filter((d) => !d.saved).length < 4) {
        dots.push({
          x: api.w * (0.3 + Math.random() * 0.4),
          y: g.y - Math.min(api.h, api.w) * (0.12 + Math.random() * 0.15),
          red: api.acted > 0 && Math.random() < 0.25,
          carried: false, saved: false,
        });
      }
    }
    function cloakR() { return Math.min(api.w, api.h) * 0.2; }
    function gather(x, y) {
      const R = cloakR();
      for (const d of dots) {
        if (d.saved) continue;
        if (Math.hypot(d.x - x, d.y - y) < R) d.carried = true;
      }
      if (gateLit() && inGate(x, y)) {
        const ready = dots.filter((d) => d.carried && !d.saved);
        if (ready.length) deliver(ready);
      }
    }
    function reset() { layout(); }
    reset();

    return {
      reset,
      get streak() { return streak > 1 ? streak : 0; },
      onMove(g) { fade = 1; gather(g.x, g.y); },
      onLift() { api.acted += 1; },
      update(dt) {
        const f = api.finger();
        fade = f ? 1 : Math.max(0, fade - dt * 0.7);
        if (f) {
          for (const d of dots) {
            if (d.carried && !d.saved) {
              d.x += (f.x - d.x) * Math.min(1, dt * 6);
              d.y += (f.y - d.y) * Math.min(1, dt * 6);
            }
          }
          gather(f.x, f.y);
        } else if (fade <= 0) {
          dots.forEach((d) => { d.carried = false; });
        }
        const rise = api.h * (0.03 + Math.min(0.04, api.runT * 0.001));
        const top = api.h * 0.16;
        for (const d of dots) {
          if (d.saved || d.carried) continue;
          d.y -= rise * dt;
          if (d.y < top) {
            if (api.grace) d.y = top + 10;
            else api.end('flood');
          }
        }
        api.lives = lives;
        api.mark = dots.filter((d) => d.carried).length;
      },
      draw(g) {
        g.fillStyle = '#243044';
        g.fillRect(0, 0, api.w, api.h);
        const b = bob();
        const lit = gateLit();
        const c = gateCenter();
        g.strokeStyle = hexAlpha(lit ? '#e2b56a' : '#8ec9c2', lit ? 0.85 : 0.3);
        g.lineWidth = lit ? 18 : 8;
        g.lineCap = 'round';
        const half = Math.min(api.w, api.h) * 0.14;
        g.beginPath();
        g.moveTo(c.x - half, c.y);
        g.lineTo(c.x + half, c.y);
        g.stroke();
        g.strokeStyle = hexAlpha('#c4b49a', 0.75);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(b.p.x, b.p.y);
        g.lineTo(b.x, b.y);
        g.stroke();
        g.fillStyle = lit ? '#e2b56a' : '#8ec9c2';
        g.beginPath();
        g.arc(b.x, b.y, 11, 0, Math.PI * 2);
        g.fill();
        const f = api.finger();
        if (f && fade > 0.05) {
          const R = cloakR();
          const grd = g.createRadialGradient(f.x, f.y, 6, f.x, f.y, R);
          grd.addColorStop(0, 'rgba(142,201,194,' + (0.15 + fade * 0.25) + ')');
          grd.addColorStop(1, 'rgba(142,201,194,0)');
          g.fillStyle = grd;
          g.beginPath();
          g.arc(f.x, f.y, R, 0, Math.PI * 2);
          g.fill();
        }
        for (const d of dots) {
          if (d.saved) continue;
          g.globalAlpha = d.carried ? 1 : 0.7;
          if (d.red) {
            g.strokeStyle = '#d9897a';
            g.lineWidth = 2;
            g.beginPath();
            g.arc(d.x, d.y, 11, 0, Math.PI * 2);
            g.stroke();
          }
          g.fillStyle = d.red ? '#d9897a' : d.carried ? '#e2b56a' : '#8ec9c2';
          g.beginPath();
          g.arc(d.x, d.y, 6.5, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
      },
    };

    function bob() {
      const p = pivot();
      const len = length();
      const a = angle();
      return { x: p.x + Math.sin(a) * len * 0.75, y: p.y + Math.cos(a) * len, p };
    }
  },
});
