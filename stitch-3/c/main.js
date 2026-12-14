import { mount } from '../shared/kit.js';

mount({
  id: 'hem',
  title: 'HEM',
  line: 'Drag the thread through the button.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let buttons = [];
    let strokes = [];
    let drawing = false;
    let prev = null;
    let streak = 0;
    let snag = 0;
    let side = 1;

    function buttonR(opener) {
      const m = Math.min(api.w, api.h);
      const shrink = Math.min(m * 0.08, api.runT * m * 0.002);
      return opener ? m * 0.2 : Math.max(m * 0.1, m * 0.16 - shrink);
    }
    function makeButton(opener) {
      const r = buttonR(opener);
      const minX = r + 28;
      const maxX = Math.max(minX + 4, api.w - r - 28);
      let x = api.w * 0.5;
      if (!opener) {
        side = -side;
        const drift = Math.min(api.w * 0.22, 40 + api.runT * 3);
        x = api.w * 0.5 + side * drift;
        x = Math.max(minX, Math.min(maxX, x));
      }
      return {
        x, y: opener ? api.h * 0.5 : -r - 6,
        r, vy: opener ? 0 : api.h * (0.34 + Math.min(0.2, api.runT * 0.006)),
        held: !!opener, sewn: false, missed: false, age: 0,
      };
    }
    function hitButton(b, x, y, px, py) {
      if (Math.hypot(x - b.x, y - b.y) <= b.r * 0.78) return true;
      if (px == null) return false;
      const dx = x - px;
      const dy = y - py;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((b.x - px) * dx + (b.y - py) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(b.x - (px + dx * t), b.y - (py + dy * t)) <= b.r * 0.78;
    }
    function sew(b) {
      b.sewn = true;
      b.held = false;
      b.age = 0;
      streak += 1;
      api.acted += 1;
      api.addScore(1 + Math.min(3, streak - 1));
      api.sfx.bloom();
      api.burst(b.x, b.y, '#e2b56a', 12);
    }
    function miss(b) {
      b.missed = true;
      streak = 0;
      snag = 0.4;
      api.sfx.miss();
      api.shake(3.5);
      if (!api.grace) {
        api.lives = Math.max(0, api.lives - 1);
        if (api.lives <= 0) api.end('missed');
      }
    }
    function reset() {
      buttons = [];
      strokes = [];
      drawing = false;
      prev = null;
      streak = 0;
      snag = 0;
      side = 1;
      api.lives = 4;
      api.acted = 0;
      api.armed = 1;
      buttons = [makeButton(true)];
    }
    reset();

    return {
      get streak() { return streak; },
      reset,
      update(dt) {
        const f = api.finger();
        if (f) {
          if (!drawing) {
            strokes.push([]);
            drawing = true;
            if (strokes.length > 7) strokes.shift();
          }
          const pts = strokes[strokes.length - 1];
          const last = pts[pts.length - 1];
          if (!last || Math.hypot(f.x - last.x, f.y - last.y) > 5) pts.push({ x: f.x, y: f.y });
        } else {
          drawing = false;
          prev = null;
        }
        if (!buttons.some((b) => !b.sewn && !b.missed)) buttons.push(makeButton(false));
        for (const b of buttons) {
          if (b.held && !f) {
            b.x = api.w * 0.5;
            b.y = api.h * 0.5;
          } else if (b.held) {
            b.held = false;
            b.vy = api.h * 0.32;
          }
          if (!b.held && !b.sewn) b.y += b.vy * dt;
          if (b.sewn) b.age += dt;
          if (b.sewn || b.missed) continue;
          if (f && hitButton(b, f.x, f.y, prev && prev.x, prev && prev.y)) sew(b);
          else if (b.y - b.r > api.h * 0.92) miss(b);
        }
        if (f) prev = { x: f.x, y: f.y };
        buttons = buttons.filter((b) => b.y < api.h + b.r + 30 && !(b.sewn && b.age > 1.4));
        if (!buttons.some((b) => !b.sewn && !b.missed)) buttons.push(makeButton(false));
        if (buttons.length > 5) buttons.splice(0, buttons.length - 5);
        snag = Math.max(0, snag - dt);
        const live = buttons.find((b) => !b.sewn && !b.missed);
        api.armed = live ? 1 : 0;
        api.radius = live ? live.r : 0;
        api.mark = live && f && hitButton(live, f.x, f.y, null, null) ? 1 : 0;
      },
      draw(g) {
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
        g.strokeStyle = '#e2b56a';
        g.lineWidth = 2.4;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.setLineDash([7, 6]);
        for (const pts of strokes) {
          if (pts.length < 2) continue;
          g.beginPath();
          g.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
          g.stroke();
        }
        g.setLineDash([]);
        for (const b of buttons) drawButton(g, b);
        const f = api.finger();
        const live = buttons.find((b) => !b.sewn && !b.missed);
        const rest = !f && live ? live : null;
        const nx = f ? f.x : (rest ? rest.x : api.w * 0.5);
        const ny = f ? f.y : (rest ? rest.y : api.h * 0.5);
        drawNeedle(g, nx, ny, snag > 0);
      },
    };
  },
});

function drawButton(g, b) {
  g.save();
  g.translate(b.x, b.y);
  g.fillStyle = 'rgba(10, 16, 24, 0.35)';
  g.beginPath();
  g.arc(3, 5, b.r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = b.sewn ? '#3e4c46' : '#5d6b78';
  g.beginPath();
  g.arc(0, 0, b.r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = b.missed ? '#d9897a' : '#8ea0ad';
  g.lineWidth = b.missed ? 3 : 2;
  g.stroke();
  const hole = Math.max(4, b.r * 0.16);
  const o = b.r * 0.34;
  g.fillStyle = '#141c28';
  for (const [hx, hy] of [[-o, -o], [o, -o], [-o, o], [o, o]]) {
    g.beginPath();
    g.arc(hx, hy, hole, 0, Math.PI * 2);
    g.fill();
  }
  if (b.sewn) {
    g.strokeStyle = '#e2b56a';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(-o, -o);
    g.lineTo(o, o);
    g.moveTo(o, -o);
    g.lineTo(-o, o);
    g.stroke();
  }
  g.restore();
}

function drawNeedle(g, x, y, bent) {
  g.save();
  g.translate(x, y);
  if (bent) g.rotate(0.5);
  g.strokeStyle = '#e2b56a';
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-18, 22);
  g.quadraticCurveTo(-6, 8, 0, -2);
  g.stroke();
  g.strokeStyle = '#8b98a4';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, -4);
  g.lineTo(16, -28);
  g.stroke();
  g.strokeStyle = '#c3ccd4';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -4);
  g.lineTo(16, -28);
  g.stroke();
  g.fillStyle = '#c3ccd4';
  g.beginPath();
  g.moveTo(14, -26);
  g.lineTo(20, -24);
  g.lineTo(22, -36);
  g.closePath();
  g.fill();
  g.restore();
}
