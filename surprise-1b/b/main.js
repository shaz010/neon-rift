import { mount, hexAlpha, clamp } from '../shared/kit.js';

mount({
  id: 'b',
  title: 'WELL',
  line: 'Hold to gather. Lift and they spring away from your finger.',
  meter: 'lives',
  duration: 72,
  create(api) {
    const motes = [];
    const goals = [];
    let streak = 0;
    let spring = 0;
    let sx = 0;
    let sy = 0;
    let comboT = -10;
    let comboN = 0;
    const state = { streak: 0, update, draw, onLift, reset };

    function layout() {
      motes.length = 0;
      goals.length = 0;
      const cx = api.w * 0.5;
      goals.push({ x: cx, y: api.h * 0.3, r: 96, vx: 16, vy: 8 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        motes.push({
          x: cx + Math.cos(a) * 34,
          y: api.h * 0.46 + Math.sin(a) * 22,
          vx: 0, vy: 0, scored: false, skimmed: false,
        });
      }
    }

    function relaunch(m) {
      m.x = 30 + Math.random() * (api.w - 60);
      m.y = 120 + Math.random() * 70;
      m.vx = 0;
      m.vy = 16;
      m.scored = false;
      m.skimmed = false;
    }

    function award(m, skim) {
      if (api.runT - comboT < 0.48) comboN += 1;
      else comboN = 1;
      comboT = api.runT;
      streak = comboN;
      state.streak = streak;
      const mult = 1 + 0.5 * (comboN - 1);
      api.addScore(Math.round((skim ? 60 : 130) * mult));
      api.burst(m.x, m.y, skim ? '#d9897a' : '#e2b56a', skim ? 8 : 14);
      if (comboN >= 2) {
        api.callout('×' + comboN);
        api.shake(2 + comboN);
        api.sfx.bloom();
        if (comboN >= 3) api.lives = Math.min(4, api.lives + 1);
      } else if (skim) api.sfx.skim();
      else api.sfx.pop();
      relaunch(m);
    }

    function spill(m) {
      if (api.lives <= 0) { relaunch(m); return; }
      api.lives -= 1;
      api.burst(m.x, api.h - 30, '#d9897a', 8);
      api.sfx.miss();
      relaunch(m);
      streak = 0;
      state.streak = 0;
      if (api.lives <= 0) api.end('spill');
    }

    function update(dt) {
      state.streak = streak;
      const f = api.finger();
      const heat = Math.min(1, api.runT / 50);
      if (spring > 0) spring -= dt;
      for (const goal of goals) {
        goal.x += goal.vx * dt;
        goal.y += goal.vy * dt;
        if (goal.x < 70 || goal.x > api.w - 70) goal.vx *= -1;
        if (goal.y < 140 || goal.y > api.h * 0.42) goal.vy *= -1;
        goal.r = 96 - heat * 36;
      }
      api.armed = 0;
      for (const m of motes) {
        let ax = 0;
        let ay = 0;
        if (f && spring <= 0) {
          ax = (f.x - m.x) * 3.4;
          ay = (f.y - m.y) * 3.4;
        } else if (spring > 0) {
          const dx = m.x - sx;
          const dy = m.y - sy;
          const dist = Math.hypot(dx, dy) || 1;
          const power = 980 * clamp(1.5 - dist / 240, 0.45, 1.6);
          ax = (dx / dist) * power;
          ay = (dy / dist) * power;
        } else if (!api.grace) {
          ay = 16 + heat * 28;
        }
        m.vx += ax * dt;
        m.vy += ay * dt;
        m.vx *= 0.986;
        m.vy *= 0.986;
        const sp = Math.hypot(m.vx, m.vy);
        if (sp > 460) { m.vx = m.vx / sp * 460; m.vy = m.vy / sp * 460; }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x < 16) { m.x = 16; m.vx = Math.abs(m.vx); }
        if (m.x > api.w - 16) { m.x = api.w - 16; m.vx = -Math.abs(m.vx); }
        if (m.y < 108) { m.y = 108; m.vy = Math.abs(m.vy) * 0.45; }
        if (m.y > api.h - 20) {
          if (api.grace) { m.y = api.h - 20; m.vy = -Math.abs(m.vy) * 0.35; }
          else spill(m);
        }
        for (const goal of goals) {
          const d = Math.hypot(m.x - goal.x, m.y - goal.y);
          if (!m.scored && d < goal.r) award(m, false);
          else if (!m.scored && !m.skimmed && spring > 0 && d < goal.r + 26) {
            m.skimmed = true;
            award(m, true);
          }
        }
        if (f) {
          for (const goal of goals) {
            const dx = m.x - f.x;
            const dy = m.y - f.y;
            const gx = goal.x - m.x;
            const gy = goal.y - m.y;
            if (dx * gx + dy * gy > 0 && Math.hypot(dx, dy) < 170) api.armed += 1;
          }
        }
      }
    }

    function onLift(g) {
      api.acted += 1;
      spring = 0.7;
      sx = g.x;
      sy = g.y;
      for (const m of motes) {
        const dx = m.x - sx;
        const dy = m.y - sy;
        const dist = Math.hypot(dx, dy) || 1;
        const kick = 340 * clamp(1.25 - dist / 260, 0.25, 1.3);
        m.vx += (dx / dist) * kick;
        m.vy += (dy / dist) * kick;
      }
      api.sfx.tone(190, 0.14, 0.032);
    }

    function draw(ctx) {
      const f = api.finger();
      for (const goal of goals) {
        ctx.strokeStyle = hexAlpha('#e2b56a', 0.85);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(goal.x, goal.y, goal.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = hexAlpha('#8ec9c2', 0.35);
        ctx.beginPath();
        ctx.arc(goal.x, goal.y, goal.r + 18, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const m of motes) {
        let hot = false;
        if (f) {
          for (const goal of goals) {
            const dx = m.x - f.x;
            const dy = m.y - f.y;
            if ((goal.x - m.x) * dx + (goal.y - m.y) * dy > 0 && Math.hypot(dx, dy) < 170) hot = true;
          }
        }
        ctx.globalAlpha = hot ? 0.95 : 0.72;
        ctx.fillStyle = hot ? '#e2b56a' : '#8ec9c2';
        ctx.beginPath();
        ctx.arc(m.x, m.y, hot ? 8 : 6, 0, Math.PI * 2);
        ctx.fill();
        if (f || spring > 0) {
          const ox = spring > 0 ? sx : f.x;
          const oy = spring > 0 ? sy : f.y;
          const dx = m.x - ox;
          const dy = m.y - oy;
          const dist = Math.hypot(dx, dy) || 1;
          ctx.globalAlpha = 0.28;
          ctx.strokeStyle = '#c4b09a';
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(m.x + (dx / dist) * 18, m.y + (dy / dist) * 18);
          ctx.stroke();
        }
      }
      if (f) {
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#e2b56a';
        ctx.beginPath();
        ctx.arc(f.x, f.y, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function reset() {
      streak = 0;
      state.streak = 0;
      spring = 0;
      comboN = 0;
      api.acted = 0;
      api.lives = 4;
      api.armed = 0;
      layout();
    }
    reset();
    return state;
  },
});
