import { mount } from '../shared/kit.js';

mount({
  id: 'needle',
  title: 'NEEDLE',
  line: 'Put the needle through the hole.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let holes = [];
    let marks = [];
    let needleX = 0;
    let streak = 0;
    let snag = 0;

    function seamY() { return api.h * 0.62; }
    function holeSize(opener) {
      const m = Math.min(api.w, api.h);
      const shrink = Math.min(m * 0.16, api.runT * m * 0.004);
      const rx = opener ? m * 0.36 : Math.max(m * 0.13, m * 0.28 - shrink);
      return { rx, ry: rx * 0.5 };
    }
    function makeHole(opener) {
      const { rx, ry } = holeSize(opener);
      const minX = rx + 28;
      const maxX = Math.max(minX + 4, api.w - rx - 28);
      const x = opener ? api.w * 0.5 : minX + Math.random() * (maxX - minX);
      return {
        x, y: opener ? seamY() : -ry - 8,
        rx, ry,
        vy: opener ? 0 : api.h * (0.42 + Math.min(0.28, api.runT * 0.01)),
        held: !!opener, sewn: false, missed: false, age: 0,
      };
    }
    function inside(h, x, y) {
      const nx = (x - h.x) / h.rx;
      const ny = (y - h.y) / h.ry;
      return nx * nx + ny * ny <= 1;
    }
    function sew(h) {
      h.sewn = true;
      h.held = false;
      h.vy = api.h * 0.55;
      streak += 1;
      api.acted += 1;
      api.addScore(1 + Math.min(3, streak - 1));
      api.sfx.bloom();
      api.burst(h.x, seamY(), '#e2b56a', 12);
      marks.push({ x: h.x, y: seamY(), w: Math.min(h.rx * 0.85, 70), kind: 'sewn', age: 0 });
      if (marks.length > 16) marks.shift();
    }
    function miss(h) {
      h.missed = true;
      streak = 0;
      snag = 0.4;
      api.sfx.miss();
      api.shake(3.5);
      marks.push({ x: h.x, y: seamY(), w: Math.min(Math.max(h.rx * 0.85, 36), 70), kind: 'miss', age: 0 });
      if (marks.length > 16) marks.shift();
      if (!api.grace) {
        api.lives = Math.max(0, api.lives - 1);
        if (api.lives <= 0) api.end('snagged');
      }
    }
    function reset() {
      holes = [];
      marks = [];
      streak = 0;
      snag = 0;
      api.lives = 4;
      api.acted = 0;
      api.armed = 1;
      needleX = api.w * 0.5;
      holes = [makeHole(true)];
    }
    reset();

    return {
      get streak() { return streak; },
      reset,
      update(dt) {
        const f = api.finger();
        if (f) needleX = f.x;
        const y = seamY();
        if (!holes.some((h) => !h.sewn && !h.missed)) holes.push(makeHole(false));
        for (const h of holes) {
          if (h.held && !f) {
            h.x = api.w * 0.5;
            h.y = y;
          } else if (h.held) {
            h.held = false;
            h.vy = api.h * 0.45;
          }
          if (!h.held) h.y += h.vy * dt;
          if (h.sewn || h.missed) continue;
          const onSeam = Math.abs(h.y - y) <= h.ry * 0.72;
          if (f && onSeam && inside(h, needleX, y)) sew(h);
          else if (h.y > y + h.ry * 0.45) miss(h);
        }
        holes = holes.filter((h) => h.y < api.h + h.ry + 24 && !(h.sewn && h.y > y + h.ry + 80));
        if (!holes.some((h) => !h.sewn && !h.missed)) holes.push(makeHole(false));
        for (const m of marks) m.age += dt;
        marks = marks.filter((m) => m.age < 8);
        snag = Math.max(0, snag - dt);
        const live = holes.find((h) => !h.sewn && !h.missed);
        api.armed = live ? 1 : 0;
        api.radius = live ? live.rx : 0;
        api.mark = live && inside(live, needleX, y) ? 1 : 0;
      },
      draw(g) {
        const y = seamY();
        g.fillStyle = '#314052';
        g.fillRect(0, 0, api.w, api.h);
        g.strokeStyle = 'rgba(186, 198, 190, 0.09)';
        g.lineWidth = 1;
        for (let row = 8; row < api.h; row += 11) {
          g.beginPath();
          g.moveTo(0, row);
          g.lineTo(api.w, row);
          g.stroke();
        }
        g.strokeStyle = 'rgba(196, 180, 154, 0.45)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(api.w, y);
        g.stroke();

        for (const m of marks) {
          g.save();
          g.globalAlpha = Math.max(0.25, 1 - m.age / 8);
          g.strokeStyle = m.kind === 'miss' ? '#d9897a' : '#e2b56a';
          g.lineWidth = m.kind === 'miss' ? 2 : 2.4;
          const gap = m.kind === 'miss' ? 16 : 0;
          g.beginPath();
          g.moveTo(m.x - m.w, m.y);
          g.lineTo(m.x - gap, m.y);
          g.moveTo(m.x + gap, m.y);
          g.lineTo(m.x + m.w, m.y);
          if (m.kind !== 'miss') {
            g.moveTo(m.x - m.w * 0.72, m.y - 5);
            g.lineTo(m.x + m.w * 0.72, m.y - 5);
            g.moveTo(m.x - m.w * 0.72, m.y + 5);
            g.lineTo(m.x + m.w * 0.72, m.y + 5);
          }
          g.stroke();
          g.restore();
        }

        const live = holes.find((h) => !h.sewn && !h.missed) || holes[0];

        for (const h of holes) {
          g.save();
          g.translate(h.x, h.y);
          g.fillStyle = '#121a24';
          g.beginPath();
          g.ellipse(0, 0, h.rx, h.ry, 0, 0, Math.PI * 2);
          g.fill();
          g.setLineDash(h.missed ? [] : [6, 4]);
          g.strokeStyle = h.missed ? '#d9897a' : '#c4b49a';
          g.lineWidth = h.missed ? 3.5 : 2;
          g.beginPath();
          g.ellipse(0, 0, h.rx + 7, h.ry + 7, 0, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
          if (h.sewn) {
            g.strokeStyle = '#e2b56a';
            g.lineWidth = 2.6;
            g.lineCap = 'round';
            for (let i = -1; i <= 1; i++) {
              const yy = i * Math.min(8, h.ry * 0.28);
              const half = Math.min(h.rx * 0.62, 78);
              g.beginPath();
              g.moveTo(-half, yy);
              g.lineTo(half, yy);
              g.stroke();
            }
          }
          g.restore();
        }

        const sewnNow = holes.find((h) => h.sewn && Math.abs(h.y - y) < h.ry + 36);
        const aimed = live && !live.missed && Math.abs(live.y - y) < live.ry * 1.05 && inside(live, needleX, y);
        drawNeedle(g, needleX, y, !!(sewnNow || aimed), snag > 0);
      },
    };
  },
});

function drawNeedle(g, x, y, through, bent) {
  g.save();
  g.translate(x, y);
  if (bent) g.rotate(0.35);
  g.strokeStyle = '#e2b56a';
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, -150);
  g.quadraticCurveTo(bent ? 30 : 8, -90, 0, -52);
  if (through) g.lineTo(0, 34);
  else g.quadraticCurveTo(34, -10, 26, 42);
  g.stroke();
  g.strokeStyle = '#8b98a4';
  g.lineWidth = 4.5;
  g.beginPath();
  g.moveTo(0, -58);
  g.lineTo(0, 16);
  g.stroke();
  g.strokeStyle = '#c3ccd4';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(0, -58);
  g.lineTo(0, 16);
  g.stroke();
  g.fillStyle = '#c3ccd4';
  g.beginPath();
  g.moveTo(-2.4, 14);
  g.lineTo(2.4, 14);
  g.lineTo(0, 28);
  g.closePath();
  g.fill();
  g.strokeStyle = '#1a140c';
  g.lineWidth = 1.6;
  g.beginPath();
  g.ellipse(0, -50, 3.2, 6, 0, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}
