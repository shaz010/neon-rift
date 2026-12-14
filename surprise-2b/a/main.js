import { mount, hexAlpha, clamp } from '../shared/kit.js';

mount({
  id: 'a',
  title: 'STITCH',
  line: 'Slip through the gap as the two threads close.',
  meter: 'strain',
  duration: 72,
  create(api) {
    let streak = 0;
    let armY = null;
    let beat = 0;
    let stitchedThisBeat = false;
    const state = { streak: 0, update, draw, onMove, onLift, reset };

    function gapNow() {
      const speed = 0.85 + Math.min(1.4, api.runT * 0.025);
      const open = 0.5 + 0.5 * Math.sin(api.runT * speed + Math.PI / 2);
      const narrow = Math.min(46, api.runT * 0.45);
      return 150 - narrow * open * 0.15 - (1 - open) * (70 + narrow);
    }

    function rails() {
      const cx = api.w * 0.5 + Math.sin(api.runT * 0.55) * 26;
      const gap = gapNow();
      return { cx, left: cx - gap / 2, right: cx + gap / 2, gap, needle: api.h * 0.5 };
    }

    function tide(dt) {
      if (api.grace) return;
      api.strain = Math.min(100, api.strain + dt * (0.9 + Math.min(1.2, api.runT / 40)));
      if (api.strain >= 100) api.end('fray');
    }

    function hurt(n) {
      if (api.grace) api.strain = Math.min(28, api.strain + n * 0.35);
      else {
        api.strain = Math.min(100, api.strain + n);
        if (api.strain >= 100) api.end('fray');
      }
    }

    function tryStitch(x) {
      const r = rails();
      const pad = 10;
      if (x > r.left + pad && x < r.right - pad) {
        stitchedThisBeat = true;
        streak += 1;
        state.streak = streak;
        const tight = clamp(1 - r.gap / 160, 0, 1);
        const mult = (1 + 0.45 * (streak - 1)) * (1 + tight * 0.8);
        api.addScore(Math.round(110 * mult));
        api.strain = Math.max(0, api.strain - (tight > 0.45 ? 16 : 10));
        api.burst(x, r.needle, tight > 0.45 ? '#e2b56a' : '#8ec9c2', tight > 0.45 ? 16 : 10);
        api.sfx.bloom();
        if (tight > 0.45) api.sfx.pop();
        if (streak >= 2) {
          api.callout('×' + streak);
          api.shake(2 + Math.min(4, streak));
        }
        api.mark = 1;
        return;
      }
      const near = x > r.left - 22 && x < r.right + 22;
      if (near) {
        api.addScore(34);
        api.sfx.skim();
        api.burst(x, r.needle, '#d9897a', 7);
        api.mark = 0;
        return;
      }
      streak = 0;
      state.streak = 0;
      hurt(16);
      api.sfx.miss();
      api.mark = 0;
    }

    function update(dt) {
      state.streak = streak;
      beat += dt;
      const span = Math.max(0.7, 1.35 - Math.min(0.5, api.runT * 0.008));
      if (beat >= span) {
        beat = 0;
        if (!stitchedThisBeat && !api.grace) hurt(7);
        stitchedThisBeat = false;
      }
      tide(dt);
      const f = api.finger();
      if (f) {
        const r = rails();
        api.armed = f.x > r.left && f.x < r.right && Math.abs(f.y - r.needle) < 36 ? 1 : 0;
      } else api.armed = 0;
    }

    function onMove(g) {
      const y0 = armY == null ? g.startY : armY;
      const needle = api.h * 0.5;
      if (y0 !== g.y && (y0 - needle) * (g.y - needle) <= 0) tryStitch(g.x);
      armY = g.y;
    }

    function onLift() {
      api.acted += 1;
      armY = null;
    }

    function draw(ctx) {
      const r = rails();
      const f = api.finger();
      ctx.strokeStyle = hexAlpha('#e2b56a', 0.35);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(24, r.needle);
      ctx.lineTo(api.w - 24, r.needle);
      ctx.stroke();
      ctx.strokeStyle = hexAlpha('#8ec9c2', 0.9);
      ctx.lineWidth = 3;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i <= 16; i++) {
          const y = (api.h * i) / 16;
          const pinch = Math.exp(-Math.pow((y - r.needle) / 180, 2));
          const x = r.cx + side * (r.gap / 2 * pinch + (1 - pinch) * (r.gap / 2 + 70));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      if (f && api.armed) {
        ctx.fillStyle = hexAlpha('#e2b56a', 0.85);
        ctx.beginPath();
        ctx.arc(f.x, f.y, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function reset() {
      streak = 0;
      state.streak = 0;
      armY = null;
      beat = 0;
      stitchedThisBeat = false;
      api.acted = 0;
      api.strain = 0;
      api.mark = 0;
      api.armed = 0;
    }
    reset();
    return state;
  },
});
