import { mount, hexAlpha } from '../shared/kit.js';

mount({
  id: 'a',
  title: 'S3-A',
  line: 'Drag the pull. The teeth close behind it.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let teeth = [];
    let prev = null;
    let speed = 0;
    let channel = 80;
    let streak = 0;
    let lives = 4;
    let wave = 0;

    function centerX(y) {
      const wobble = Math.min(api.w * 0.18, wave * api.w * 0.012);
      return api.w * 0.5 + Math.sin(y * 0.02 + wave) * wobble;
    }
    function layout() {
      teeth = [];
      speed = 0;
      channel = Math.min(api.w, api.h) * 0.24;
      streak = 0;
      lives = 4;
      wave = 0;
      prev = null;
      api.lives = 4;
      api.acted = 0;
      for (let i = 0; i < 7; i++) {
        const y = api.h * (0.7 - i * 0.065);
        teeth.push({ y, x: centerX(y), closed: false, missed: false });
      }
    }
    function closeTooth(t) {
      t.closed = true;
      streak += 1;
      api.addScore(36 + Math.min(80, streak * 6));
      api.sfx.pop();
      api.burst(t.x, t.y, '#e2b56a', 8);
      if (streak % 4 === 0) {
        api.sfx.bloom();
        api.burst(t.x, t.y, '#8ec9c2', 18);
        api.shake(3.2);
        wave += 1;
        channel = Math.max(Math.min(api.w, api.h) * 0.09, channel * 0.9);
      }
      speed = Math.min(api.h * 0.62, Math.max(speed, api.h * 0.16) + api.h * 0.035);
    }
    function missTooth(t) {
      if (t.missed || t.closed) return;
      t.missed = true;
      streak = 0;
      api.sfx.miss();
      api.burst(t.x, t.y, '#d9897a', 8);
      if (!api.grace) {
        lives = Math.max(0, lives - 1);
        api.lives = lives;
        if (lives <= 0) api.end('frayed');
      }
    }
    function sweep(x, y) {
      if (!prev) { prev = { x, y }; return; }
      for (const t of teeth) {
        if (t.closed || t.missed) continue;
        const crossed = (prev.y - t.y) * (y - t.y) <= 0 && Math.abs(prev.y - y) > 0.5;
        if (!crossed) continue;
        if (Math.abs(x - t.x) <= channel) closeTooth(t);
        else missTooth(t);
      }
      prev = { x, y };
    }
    function reset() { layout(); }
    reset();
    return {
      reset,
      get streak() { return streak > 1 ? streak : 0; },
      onMove(g) { sweep(g.x, g.y); },
      onLift() { prev = null; api.acted += 1; },
      update(dt) {
        api.lives = lives;
        const f = api.finger();
        if (f) sweep(f.x, f.y);
        else prev = null;
        if (speed > 0) {
          for (const t of teeth) t.y += speed * dt;
          const top = teeth.reduce((m, t) => Math.min(m, t.y), api.h);
          if (top > -30) {
            const y = top - Math.min(api.h, api.w) * 0.09;
            teeth.push({ y, x: centerX(y), closed: false, missed: false });
          }
          for (const t of teeth) {
            if (!t.closed && !t.missed && f && t.y > f.y + channel * 0.35) missTooth(t);
            if (!t.closed && !t.missed && !f && t.y > api.h * 0.84) missTooth(t);
          }
          teeth = teeth.filter((t) => t.y < api.h + 40);
          if (teeth.length > 16) teeth.splice(0, teeth.length - 16);
        }
        api.mark = teeth.filter((t) => t.closed).length;
      },
      draw(g) {
        g.fillStyle = '#243246';
        g.fillRect(0, 0, api.w, api.h);
        g.strokeStyle = 'rgba(142,201,194,0.08)';
        g.lineWidth = 1;
        for (let y = 0; y < api.h; y += 18) {
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(api.w, y);
          g.stroke();
        }
        for (const t of teeth) {
          const open = t.closed ? 0 : channel * 0.55;
          const tone = t.missed ? '#d9897a' : t.closed ? '#e2b56a' : '#8ec9c2';
          g.fillStyle = tone;
          g.globalAlpha = t.missed ? 0.45 : 0.9;
          for (const side of [-1, 1]) {
            g.beginPath();
            g.moveTo(t.x + side * open, t.y);
            g.lineTo(t.x + side * (open + 22), t.y - 9);
            g.lineTo(t.x + side * (open + 22), t.y + 9);
            g.closePath();
            g.fill();
          }
          if (t.closed) {
            g.strokeStyle = hexAlpha('#e2b56a', 0.85);
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(t.x - 8, t.y);
            g.lineTo(t.x + 8, t.y);
            g.stroke();
          }
        }
        g.globalAlpha = 1;
        const f = api.finger();
        const px = f ? f.x : api.w * 0.5;
        const py = f ? f.y : api.h * 0.74;
        g.fillStyle = '#c4b49a';
        g.beginPath();
        g.roundRect(px - 11, py - 16, 22, 32, 6);
        g.fill();
        g.fillStyle = '#1a140c';
        g.beginPath();
        g.arc(px, py, 4, 0, Math.PI * 2);
        g.fill();
      },
    };
  },
});
