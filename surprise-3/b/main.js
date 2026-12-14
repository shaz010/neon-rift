import { mount, hexAlpha } from '../shared/kit.js';

mount({
  id: 'b',
  title: 'S3-B',
  line: 'Pinch inside the ring, then let go.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let seeds = [];
    let lockT = 0;
    let heat = 0;
    let chain = 0;
    let chainT = 0;
    let lives = 4;
    let midX = 0;
    let midY = 0;
    let gap = null;
    let sweet = false;
    let crushed = false;

    function band() {
      const m = Math.min(api.w, api.h);
      return { min: m * 0.1, max: m * 0.48, orbit: m * 0.3 };
    }
    function layout() {
      seeds = [];
      lockT = 0;
      heat = 0;
      chain = 0;
      chainT = 0;
      lives = 4;
      gap = null;
      sweet = false;
      crushed = false;
      api.lives = 4;
      api.acted = 0;
      midX = api.w * 0.5;
      midY = api.h * 0.5;
      const n = 8;
      const { orbit } = band();
      for (let i = 0; i < n; i++) {
        seeds.push({ ang: (i / n) * Math.PI * 2, rad: orbit, locked: false, gone: false });
      }
    }
    function reset() { layout(); }
    reset();

    return {
      reset,
      get streak() { return chain > 1 ? chain : 0; },
      update(dt) {
        const hands = api.fingers();
        const b = band();
        if (hands.length >= 2) {
          midX = (hands[0].x + hands[1].x) / 2;
          midY = (hands[0].y + hands[1].y) / 2;
          gap = Math.hypot(hands[0].x - hands[1].x, hands[0].y - hands[1].y);
        } else if (hands[0]) {
          midX = hands[0].x;
          midY = hands[0].y;
          gap = null;
        }
        sweet = gap != null && gap >= b.min && gap <= b.max;
        crushed = gap != null && gap < b.min;
        const spin = 0.55 + Math.min(1.4, api.runT * 0.04);
        for (const s of seeds) {
          if (s.locked || s.gone) continue;
          s.ang += spin * dt;
          s.rad += dt * (10 + api.runT * 1.1);
          if (s.rad > b.orbit * 1.65) {
            s.gone = true;
            api.sfx.miss();
            api.burst(midX, midY, '#d9897a', 6);
            if (!api.grace) {
              lives = Math.max(0, lives - 1);
              api.lives = lives;
              if (lives <= 0) api.end('lost');
            }
          }
        }
        if (sweet) {
          heat = Math.max(0, heat - dt * 0.8);
          lockT += dt;
          const pace = Math.max(0.09, 0.16 - api.runT * 0.002);
          if (lockT >= pace) {
            lockT = 0;
            const open = seeds.find((s) => !s.locked && !s.gone);
            if (open) {
              open.locked = true;
              api.sfx.pop();
            }
          }
        } else if (crushed) {
          heat += dt * 1.6;
          if (heat >= 1) {
            heat = 0;
            chain = 0;
            chainT = 0;
            seeds.forEach((s) => { s.locked = false; });
            api.sfx.miss();
            api.shake(3);
          }
        } else if (hands.length === 1) {
          lockT += dt * 0.35;
          if (lockT > 0.28) {
            lockT = 0;
            const open = seeds.find((s) => !s.locked && !s.gone);
            if (open) open.locked = true;
          }
        } else lockT = 0;
        if (chainT > 0) chainT -= dt;
        else chain = 0;
        if (seeds.filter((s) => !s.gone).length < 5) {
          seeds.push({ ang: Math.random() * Math.PI * 2, rad: b.orbit * 0.7, locked: false, gone: false });
        }
        api.lives = lives;
        api.mark = seeds.filter((s) => s.locked).length;
        api.armed = hands.length;
      },
      onLift() {
        api.acted += 1;
        const locked = seeds.filter((s) => s.locked);
        if (!locked.length) { api.sfx.skim(); return; }
        chain = chainT > 0 ? chain + 1 : 1;
        chainT = 1.15;
        const b = band();
        locked.forEach((s) => {
          const x = midX + Math.cos(s.ang) * 26;
          const y = midY + Math.sin(s.ang) * 26;
          api.burst(x, y, '#e2b56a', 8 + chain * 2);
          api.burst(x, y, '#8ec9c2', 6);
          s.locked = false;
          s.gone = false;
          s.rad = b.orbit * 0.75;
        });
        api.addScore(locked.length * 70 * chain);
        api.sfx.bloom();
        if (locked.length >= 3) { api.sfx.pop(); api.shake(3.5); }
      },
      draw(g) {
        g.fillStyle = '#243044';
        g.fillRect(0, 0, api.w, api.h);
        const b = band();
        const ringR = (b.min + b.max) / 2;
        g.strokeStyle = hexAlpha(sweet ? '#e2b56a' : crushed ? '#d9897a' : '#8ec9c2', sweet ? 0.9 : 0.45);
        g.lineWidth = sweet ? 10 : 6;
        g.beginPath();
        g.arc(api.w * 0.5, api.h * 0.5, ringR, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = hexAlpha('#8ec9c2', 0.25);
        g.lineWidth = b.max - b.min;
        g.beginPath();
        g.arc(api.w * 0.5, api.h * 0.5, ringR, 0, Math.PI * 2);
        g.stroke();
        const glow = g.createRadialGradient(midX, midY, 8, midX, midY, 54);
        glow.addColorStop(0, sweet ? 'rgba(226,181,106,0.55)' : 'rgba(142,201,194,0.28)');
        glow.addColorStop(1, 'rgba(142,201,194,0)');
        g.fillStyle = glow;
        g.beginPath();
        g.arc(midX, midY, 54, 0, Math.PI * 2);
        g.fill();
        for (const s of seeds) {
          if (s.gone && !s.locked) continue;
          const x = midX + Math.cos(s.ang) * (s.locked ? 22 : s.rad);
          const y = midY + Math.sin(s.ang) * (s.locked ? 22 : s.rad);
          g.fillStyle = s.locked ? '#e2b56a' : '#8ec9c2';
          g.globalAlpha = s.locked ? 0.95 : 0.7;
          g.beginPath();
          g.arc(x, y, s.locked ? 8 : 5.5, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
        for (const hand of api.fingers()) {
          g.fillStyle = hexAlpha(crushed ? '#d9897a' : '#c4b49a', 0.9);
          g.beginPath();
          g.arc(hand.x, hand.y, 16, 0, Math.PI * 2);
          g.fill();
        }
        if (chainT > 0) {
          g.strokeStyle = hexAlpha('#e2b56a', 0.4);
          g.lineWidth = 2;
          g.beginPath();
          g.arc(midX, midY, 70 + 20 * chain, 0, Math.PI * 2);
          g.stroke();
        }
      },
    };
  },
});
