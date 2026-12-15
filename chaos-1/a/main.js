import { mount, hexAlpha, clamp } from '../shared/kit.js';

// Time the pendulum. It rests in the gate, then swings. Tap while the bob
// is in the gate to bank the safe dots gathered there.
mount({
  id: 'a',
  title: 'CH-A',
  line: 'Tap when the weight is in the gate.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let dots = [];
    let lives = 4;
    let streak = 0;
    let swinging = false;
    let swingAt = 0;

    function pivot() { return { x: api.w * 0.5, y: api.h * 0.2 }; }
    function length() { return api.h * 0.38; }
    function angle() {
      if (!swinging) return 0;
      const speed = 1.35 + Math.min(1.8, api.runT * 0.05);
      const amp = 0.9 + Math.min(0.35, api.runT * 0.004);
      return amp * Math.sin((api.runT - swingAt) * speed);
    }
    function bob() {
      const p = pivot();
      const a = angle();
      const len = length();
      return { x: p.x + Math.sin(a) * len * 0.75, y: p.y + Math.cos(a) * len, a, p, len };
    }
    function inGate() { return Math.abs(angle()) < 0.34; }
    function layout() {
      dots = [];
      lives = 4;
      streak = 0;
      swinging = false;
      swingAt = 0;
      api.lives = 4;
      api.acted = 0;
      const b = bob();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        dots.push({ x: b.x + Math.cos(a) * 26, y: b.y + Math.sin(a) * 16, red: false, saved: false });
      }
    }
    function shove(dy) {
      const top = api.h * 0.16;
      for (const d of dots) if (!d.saved) d.y = clamp(d.y + dy, top + 8, api.h - 28);
    }
    function spoil(list) {
      list.forEach((d) => { d.saved = true; api.burst(d.x, d.y, '#d9897a', 10); });
      streak = 0;
      api.sfx.miss();
      api.shake(3);
      shove(-api.h * 0.07);
      if (!api.grace) {
        lives = Math.max(0, lives - 1);
        api.lives = lives;
        if (lives <= 0) api.end('spoiled');
      }
    }
    function bank(list) {
      const reds = list.filter((d) => d.red);
      const goods = list.filter((d) => !d.red);
      if (reds.length) { spoil(list); return; }
      if (!goods.length) { api.sfx.skim(); return; }
      streak += 1;
      goods.forEach((d) => {
        d.saved = true;
        api.burst(d.x, d.y, '#e2b56a', 12);
        api.burst(d.x, d.y, '#8ec9c2', 8);
      });
      api.addScore(goods.length * 90 * Math.min(4, streak));
      api.sfx.bloom();
      if (goods.length >= 3) { api.sfx.pop(); api.shake(4); }
      shove(api.h * 0.045 * goods.length);
      if (!swinging) { swinging = true; swingAt = api.runT; }
      refill();
    }
    function refill() {
      const have = dots.filter((d) => !d.saved).length;
      const need = 4 - have;
      for (let i = 0; i < need; i++) {
        dots.push({
          x: api.w * (0.22 + Math.random() * 0.56),
          y: api.h * (0.62 + Math.random() * 0.22),
          red: api.acted > 0 && Math.random() < 0.28,
          saved: false,
        });
      }
      dots = dots.filter((d) => !d.saved).concat(dots.filter((d) => d.saved).slice(-6));
    }
    function reset() { layout(); }
    reset();

    return {
      reset,
      get streak() { return streak > 1 ? streak : 0; },
      onLift() {
        api.acted += 1;
        const b = bob();
        if (!inGate()) { api.sfx.skim(); api.burst(b.x, b.y, '#8ec9c2', 4); return; }
        const reach = Math.min(api.w, api.h) * 0.16;
        const near = dots.filter((d) => !d.saved && Math.hypot(d.x - b.x, d.y - b.y) < reach);
        bank(near);
      },
      update(dt) {
        const rise = api.h * (0.035 + Math.min(0.05, api.runT * 0.001));
        const top = api.h * 0.16;
        for (const d of dots) {
          if (d.saved) continue;
          d.y -= rise * dt;
          if (d.y < top) {
            if (api.grace) d.y = top + 12;
            else api.end('flood');
          }
        }
        api.lives = lives;
        api.mark = inGate() ? 1 : 0;
      },
      draw(g) {
        g.fillStyle = '#243044';
        g.fillRect(0, 0, api.w, api.h);
        const b = bob();
        const gate = inGate();
        g.strokeStyle = hexAlpha(gate ? '#e2b56a' : '#8ec9c2', gate ? 0.9 : 0.35);
        g.lineWidth = gate ? 16 : 8;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(b.p.x - Math.min(api.w, api.h) * 0.16, b.p.y + length());
        g.lineTo(b.p.x + Math.min(api.w, api.h) * 0.16, b.p.y + length());
        g.stroke();
        g.strokeStyle = hexAlpha('#c4b49a', 0.8);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(b.p.x, b.p.y);
        g.lineTo(b.x, b.y);
        g.stroke();
        g.fillStyle = '#c4b49a';
        g.beginPath();
        g.arc(b.p.x, b.p.y, 6, 0, Math.PI * 2);
        g.fill();
        const glow = g.createRadialGradient(b.x, b.y, 4, b.x, b.y, 28);
        glow.addColorStop(0, gate ? 'rgba(226,181,106,0.7)' : 'rgba(142,201,194,0.35)');
        glow.addColorStop(1, 'rgba(142,201,194,0)');
        g.fillStyle = glow;
        g.beginPath();
        g.arc(b.x, b.y, 28, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = gate ? '#e2b56a' : '#8ec9c2';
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
          g.fillStyle = d.red ? '#d9897a' : '#e2b56a';
          g.beginPath();
          g.arc(d.x, d.y, 6.5, 0, Math.PI * 2);
          g.fill();
        }
      },
    };
  },
});
