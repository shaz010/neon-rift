import { mount, hexAlpha } from '../shared/kit.js';

mount({
  id: 'b',
  title: 'JAWS',
  line: 'Walls close in. Slip the bead through.',
  meter: 'lives',
  duration: 68,
  create(api) {
    let bead = null;
    let gate = null;
    let streak = 0;
    let sparked = false;
    const state = { streak: 0, update, draw, onMove, onLift, reset };

    function make(easy) {
      const heat = Math.min(1, Math.max(0, api.runT - 4) / 36);
      const gap = easy ? api.w * 0.78 : api.w * (0.34 + (1 - heat) * 0.22);
      const cx = api.w * 0.5 + (easy ? 0 : (Math.random() - 0.5) * api.w * 0.22);
      gate = {
        y: api.h * 0.34,
        vy: api.h * (easy ? 0.42 : 0.34 + heat * 0.28),
        gap,
        cx,
        left: cx - gap / 2,
        right: cx + gap / 2,
        scored: false,
        closing: easy ? 0 : 18 + heat * 40,
      };
      bead = { x: api.w * 0.5, y: api.h * (api.w > api.h ? 0.72 : 0.7) };
    }

    function clean(tight) {
      streak += 1;
      state.streak = streak;
      const mult = (1 + 0.4 * (streak - 1)) * (tight ? 1.4 : 1);
      api.addScore(Math.round(120 * mult));
      api.burst(bead.x, bead.y, '#e2b56a', 16);
      api.burst(bead.x, bead.y, '#8ec9c2', 8);
      api.sfx.bloom();
      if (tight) api.sfx.pop();
      if (streak >= 2) {
        api.callout('×' + streak);
        api.shake(2.4 + Math.min(4, streak));
      }
    }

    function skim() {
      api.addScore(40);
      api.burst(bead.x, bead.y, '#d9897a', 8);
      api.sfx.skim();
    }

    function miss() {
      streak = 0;
      state.streak = 0;
      api.burst(bead.x, bead.y, '#d9897a', 8);
      api.sfx.miss();
      if (api.runT > 5.4 && api.lives > 0) {
        api.lives -= 1;
        if (api.lives <= 0) api.end('miss');
      }
    }

    function judge() {
      gate.scored = true;
      const x = bead.x;
      if (x > gate.left + 8 && x < gate.right - 8) {
        const tight = x < gate.left + 26 || x > gate.right - 26;
        clean(tight);
      } else if (x > gate.left - 18 && x < gate.right + 18) skim();
      else miss();
      make(false);
    }

    function update(dt) {
      state.streak = streak;
      if (!gate) make(api.runT < 1);
      const f = api.finger();
      if (f) {
        const prev = bead.x;
        bead.x += (f.x - bead.x) * Math.min(1, dt * 14);
        if (!sparked) {
          sparked = true;
          api.burst(bead.x, bead.y, '#e2b56a', 12);
          api.sfx.tone(340, 0.08, 0.022);
        }
        api.mark = Math.abs(bead.x - prev) > 0.2 ? 1 : api.mark;
      }
      const prevY = gate.y;
      const opener = gate.gap > api.w * 0.6;
      if (opener && !api.finger() && gate.y > bead.y - 80) {
        gate.y = bead.y - 80;
        gate.vy = 24;
      } else gate.y += gate.vy * dt;
      if (opener && api.finger()) gate.vy = Math.max(gate.vy, api.h * 0.75);
      const shrink = gate.closing * dt;
      gate.left += shrink * 0.5;
      gate.right -= shrink * 0.5;
      if (gate.right - gate.left < 36) {
        const mid = (gate.left + gate.right) / 2;
        gate.left = mid - 18;
        gate.right = mid + 18;
      }
      if (!gate.scored && prevY < bead.y && gate.y >= bead.y) judge();
      if (gate.y > api.h + 40) make(false);
    }

    function onMove(g) { if (bead) bead.x = g.x; }
    function onLift() { api.acted += 1; sparked = false; }

    function draw(ctx) {
      if (!gate || !bead) return;
      const top = Math.max(0, gate.y - 70);
      const bot = Math.min(api.h, gate.y + 70);
      ctx.fillStyle = hexAlpha('#1c2836', 0.92);
      ctx.fillRect(0, top, Math.max(0, gate.left), bot - top);
      ctx.fillRect(gate.right, top, Math.max(0, api.w - gate.right), bot - top);
      ctx.fillStyle = hexAlpha('#8ec9c2', 0.18);
      ctx.fillRect(gate.left, top, Math.max(0, gate.right - gate.left), bot - top);
      ctx.strokeStyle = hexAlpha('#e2b56a', 0.85);
      ctx.lineWidth = 3;
      ctx.strokeRect(gate.left, top, Math.max(0, gate.right - gate.left), bot - top);
      ctx.fillStyle = '#e2b56a';
      ctx.beginPath();
      ctx.arc(bead.x, bead.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hexAlpha('#8ec9c2', 0.4);
      ctx.beginPath();
      ctx.moveTo(bead.x, bead.y - 18);
      ctx.lineTo(bead.x - 7, bead.y - 30);
      ctx.moveTo(bead.x, bead.y - 18);
      ctx.lineTo(bead.x + 7, bead.y - 30);
      ctx.stroke();
    }

    function reset() {
      streak = 0;
      state.streak = 0;
      sparked = false;
      gate = null;
      bead = null;
      api.acted = 0;
      api.lives = 4;
      api.mark = 0;
      make(true);
    }
    reset();
    return state;
  },
});
