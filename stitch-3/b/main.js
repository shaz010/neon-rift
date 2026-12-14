import { mount } from '../shared/kit.js';

mount({
  id: 'fence',
  title: 'FENCE',
  line: 'Slide the needle through the opening.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let walls = [];
    let threads = [];
    let needleX = 0;
    let streak = 0;
    let snag = 0;
    let scars = [];

    function needleY() { return api.h * 0.7; }
    function wallH() { return Math.max(72, Math.min(api.h * 0.3, 200)); }
    function makeWall(opener) {
      const h = wallH();
      const span = opener ? api.w * 0.64 : Math.max(api.w * 0.22, api.w * (0.52 - Math.min(0.26, api.runT * 0.006)));
      const leftMin = 36;
      const leftMax = Math.max(leftMin + 2, api.w - span - 36);
      const left = opener ? (api.w - span) / 2 : leftMin + Math.random() * (leftMax - leftMin);
      return {
        y: opener ? needleY() - h : -h - 16,
        h, gapL: left, gapR: left + span,
        vy: opener ? 0 : api.h * (0.38 + Math.min(0.25, api.runT * 0.008)),
        held: !!opener, resolved: false, hit: false,
      };
    }
    function inGap(w, x) { return x >= w.gapL + 8 && x <= w.gapR - 8; }
    function pass(w) {
      w.resolved = true;
      w.hit = false;
      streak += 1;
      api.acted += 1;
      api.addScore(1 + Math.min(3, streak - 1));
      api.sfx.bloom();
      const x = (w.gapL + w.gapR) / 2;
      api.burst(x, needleY(), '#e2b56a', 10);
      threads.push({ x, y: needleY(), age: 0 });
      if (threads.length > 14) threads.shift();
    }
    function snagWall(w) {
      w.resolved = true;
      w.hit = true;
      streak = 0;
      snag = 0.9;
      api.sfx.miss();
      api.shake(4);
      scars.push({ x: needleX, y: needleY(), age: 0 });
      if (scars.length > 8) scars.shift();
      if (!api.grace) {
        api.lives = Math.max(0, api.lives - 1);
        if (api.lives <= 0) api.end('snagged');
      }
    }
    function reset() {
      walls = [];
      threads = [];
      scars = [];
      streak = 0;
      snag = 0;
      api.lives = 4;
      api.acted = 0;
      api.armed = 1;
      needleX = api.w * 0.5;
      walls = [makeWall(true)];
    }
    reset();

    return {
      get streak() { return streak; },
      reset,
      update(dt) {
        const f = api.finger();
        if (f) needleX = f.x;
        const y = needleY();
        if (!walls.some((w) => !w.resolved)) walls.push(makeWall(false));
        for (const w of walls) {
          if (w.held && !f) w.y = y - w.h;
          else if (w.held) {
            w.held = false;
            w.vy = Math.max(w.vy, api.h * 0.42);
          }
          if (!w.held) w.y += w.vy * dt;
          if (!w.resolved && !w.held && w.y + w.h >= y) {
            if (f && inGap(w, needleX)) pass(w);
            else snagWall(w);
          }
        }
        walls = walls.filter((w) => w.y < api.h + 20);
        if (!walls.some((w) => !w.resolved)) walls.push(makeWall(false));
        if (walls.length > 3) walls = walls.slice(-3);
        for (const t of threads) t.age += dt;
        threads = threads.filter((t) => t.age < 10);
        for (const s of scars) s.age += dt;
        scars = scars.filter((s) => s.age < 2.2);
        snag = Math.max(0, snag - dt);
        const live = walls.find((w) => !w.resolved);
        api.armed = live ? 1 : 0;
        api.radius = live ? (live.gapR - live.gapL) : 0;
        api.mark = live && inGap(live, needleX) ? 1 : 0;
      },
      draw(g) {
        const y = needleY();
        g.fillStyle = '#243246';
        g.fillRect(0, 0, api.w, api.h);
        g.fillStyle = '#2c3a30';
        g.fillRect(0, y + 18, api.w, api.h);

        for (const t of threads) {
          g.globalAlpha = Math.max(0.35, 1 - t.age / 10);
          g.strokeStyle = '#e2b56a';
          g.lineWidth = 2.6;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(t.x, y - 28);
          g.lineTo(t.x, y + 22);
          g.moveTo(t.x - 16, y - 6);
          g.lineTo(t.x + 16, y - 6);
          g.moveTo(t.x - 12, y + 6);
          g.lineTo(t.x + 12, y + 6);
          g.stroke();
          g.globalAlpha = 1;
        }
        for (const s of scars) {
          g.globalAlpha = Math.max(0.25, 1 - s.age / 2.2);
          g.strokeStyle = '#d9897a';
          g.lineWidth = 3;
          g.beginPath();
          g.arc(s.x, s.y, 16, 0, Math.PI * 2);
          g.stroke();
          g.globalAlpha = 1;
        }

        for (const w of walls) drawBoards(g, w, needleX, api.w);

        const live = walls.find((item) => !item.resolved);
        const through = !!(live && inGap(live, needleX));
        drawNeedle(g, needleX, y, through, snag > 0);
      },
    };
  },
});

function drawBoards(g, w, needleX, width) {
  const bottom = w.y + w.h;
  const plank = 28;
  for (let x = 0; x < width + plank; x += plank) {
    const right = x + plank - 3;
    if (right <= w.gapL || x >= w.gapR) {
      g.fillStyle = ((x / plank) | 0) % 2 ? '#5d4d3e' : '#6e5b49';
      g.fillRect(x, w.y, plank - 4, w.h);
      g.fillStyle = 'rgba(196, 176, 150, 0.18)';
      g.fillRect(x, w.y, 3, w.h);
    }
  }
  g.strokeStyle = 'rgba(196, 180, 154, 0.55)';
  g.lineWidth = 2;
  g.strokeRect(w.gapL, w.y, w.gapR - w.gapL, w.h);
  if (w.hit) {
    g.strokeStyle = '#d9897a';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(needleX, bottom - 6, 14, 0, Math.PI * 2);
    g.stroke();
  }
}

function drawNeedle(g, x, y, through, bent) {
  g.save();
  g.translate(x, y);
  if (bent) g.rotate(-0.4);
  g.strokeStyle = '#e2b56a';
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  g.beginPath();
  if (through) {
    g.moveTo(0, 70);
    g.lineTo(0, -46);
  } else {
    g.moveTo(18, 64);
    g.quadraticCurveTo(28, 10, 0, 8);
  }
  g.stroke();
  g.strokeStyle = '#8b98a4';
  g.lineWidth = 4.5;
  g.beginPath();
  g.moveTo(0, 8);
  g.lineTo(0, -36);
  g.stroke();
  g.strokeStyle = '#c3ccd4';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(0, 8);
  g.lineTo(0, -36);
  g.stroke();
  g.fillStyle = '#c3ccd4';
  g.beginPath();
  g.moveTo(-2.4, -34);
  g.lineTo(2.4, -34);
  g.lineTo(0, -50);
  g.closePath();
  g.fill();
  g.strokeStyle = '#1a140c';
  g.lineWidth = 1.6;
  g.beginPath();
  g.ellipse(0, 2, 3.2, 6, 0, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}
