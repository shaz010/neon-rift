import { mount, hexAlpha } from '../shared/kit.js';

mount({
  id: 'c',
  title: 'S3-C',
  line: 'Drag the corner. Coals light as the cloth peels.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let coals = [];
    let streak = 0;
    let lives = 4;
    let tide = 0;
    let curl = null;

    function anchor() { return { x: api.w * 0.16, y: api.h * 0.74 }; }
    function goal() { return { x: api.w * 0.78, y: api.h * 0.28 }; }
    function placeCoals() {
      coals = [];
      const a = anchor();
      const b = goal();
      for (let i = 1; i <= 6; i++) {
        const t = i / 7;
        coals.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          lit: false,
          lost: false,
        });
      }
    }
    function reset() {
      streak = 0;
      lives = 4;
      tide = 0;
      curl = null;
      api.lives = 4;
      api.acted = 0;
      placeCoals();
    }
    reset();

    function nearSeg(px, py, ax, ay, bx, by, reach) {
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy || 1;
      let t = ((px - ax) * dx + (py - ay) * dy) / l2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(px - (ax + dx * t), py - (ay + dy * t)) <= reach;
    }
    function light(c) {
      c.lit = true;
      streak += 1;
      api.addScore(48 + Math.min(90, streak * 8));
      api.burst(c.x, c.y, '#e2b56a', 12);
      api.sfx.pop();
      if (streak % 3 === 0) {
        api.sfx.bloom();
        api.burst(c.x, c.y, '#8ec9c2', 16);
        api.shake(3);
      }
    }
    function peel(x, y) {
      curl = { x, y };
      const a = anchor();
      const reach = Math.min(api.w, api.h) * 0.14;
      const depth = Math.hypot(x - a.x, y - a.y);
      for (const c of coals) {
        if (c.lit || c.lost) continue;
        const cd = Math.hypot(c.x - a.x, c.y - a.y);
        if (depth + 8 >= cd && nearSeg(c.x, c.y, a.x, a.y, x, y, reach)) light(c);
      }
    }
    function spawnMore() {
      const open = coals.filter((c) => !c.lit && !c.lost);
      if (open.length >= 3) return;
      const last = coals[coals.length - 1];
      const a = anchor();
      const b = goal();
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const step = Math.min(api.w, api.h) * 0.1;
      const side = (coals.length % 2 ? 1 : -1) * step * 0.35;
      coals.push({
        x: last.x + (dx / len) * step - (dy / len) * side,
        y: last.y + (dy / len) * step + (dx / len) * side,
        lit: false,
        lost: false,
      });
      if (coals.length > 14) coals.splice(0, coals.length - 14);
    }

    return {
      reset,
      get streak() { return streak > 1 ? streak : 0; },
      onMove(g) { peel(g.x, g.y); },
      onLift() { api.acted += 1; },
      update(dt) {
        const f = api.finger();
        if (f) peel(f.x, f.y);
        tide += dt * (0.045 + Math.min(0.08, api.runT * 0.0015));
        const far = { x: api.w * 0.9, y: api.h * 0.16 };
        const reach = tide * Math.hypot(api.w, api.h) * 0.55;
        for (const c of coals) {
          if (c.lit || c.lost) continue;
          if (Math.hypot(c.x - far.x, c.y - far.y) < reach) {
            c.lost = true;
            streak = 0;
            api.sfx.miss();
            api.burst(c.x, c.y, '#d9897a', 8);
            if (!api.grace) {
              lives = Math.max(0, lives - 1);
              api.lives = lives;
              if (lives <= 0) api.end('dark');
            }
          }
        }
        spawnMore();
        api.lives = lives;
        api.mark = coals.filter((c) => c.lit).length;
      },
      draw(g) {
        g.fillStyle = '#2a3544';
        g.fillRect(0, 0, api.w, api.h);
        const a = anchor();
        const far = { x: api.w * 0.9, y: api.h * 0.16 };
        const reach = tide * Math.hypot(api.w, api.h) * 0.55;
        if (reach > 8) {
          const shade = g.createRadialGradient(far.x, far.y, 10, far.x, far.y, reach);
          shade.addColorStop(0, 'rgba(16,22,32,0.55)');
          shade.addColorStop(1, 'rgba(16,22,32,0)');
          g.fillStyle = shade;
          g.beginPath();
          g.arc(far.x, far.y, reach, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = 'rgba(20, 28, 40, 0.55)';
        g.fillRect(0, 0, api.w, api.h);
        if (curl) {
          const grd = g.createLinearGradient(a.x, a.y, curl.x, curl.y);
          grd.addColorStop(0, 'rgba(49,64,82,0.15)');
          grd.addColorStop(1, 'rgba(142,201,194,0.05)');
          g.strokeStyle = grd;
          g.lineWidth = Math.min(api.w, api.h) * 0.2;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(curl.x, curl.y);
          g.stroke();
          g.strokeStyle = hexAlpha('#e2b56a', 0.9);
          g.lineWidth = 4;
          g.beginPath();
          g.arc(curl.x, curl.y, 18, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = '#e2b56a';
        g.beginPath();
        g.moveTo(a.x - 6, a.y + 18);
        g.lineTo(a.x + 28, a.y + 6);
        g.lineTo(a.x + 4, a.y - 22);
        g.closePath();
        g.fill();
        for (const c of coals) {
          g.globalAlpha = c.lost ? 0.35 : c.lit ? 1 : 0.55;
          g.fillStyle = c.lost ? '#d9897a' : c.lit ? '#e2b56a' : '#c47a4a';
          g.beginPath();
          g.arc(c.x, c.y, c.lit ? 9 : 7, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
      },
    };
  },
});
