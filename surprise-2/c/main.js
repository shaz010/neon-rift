import { mount, hexAlpha, clamp } from '../shared/kit.js';

mount({
  id: 'c',
  title: 'BOB',
  line: 'Slide the pivot. Pump the swing so the weight flies through the gates.',
  meter: 'strain',
  duration: 72,
  create(api) {
    let pivotX = 0;
    let pivotV = 0;
    let theta = 0.85;
    let omega = -1.7;
    let prevX = 0;
    let prevY = 0;
    let streak = 0;
    let since = 0;
    const gates = [];
    const state = { streak: 0, update, draw, onLift, reset };

    function length() { return Math.min(api.w * 0.72, api.h * 0.46); }
    function originY() { return 118; }

    function bob() {
      const L = length();
      return {
        x: pivotX + Math.sin(theta) * L,
        y: originY() + Math.cos(theta) * L,
      };
    }

    function seedGate() {
      const L = length();
      const aim = omega < 0 ? theta - 0.38 : theta + 0.38;
      const a = clamp(aim, -1.05, 1.05);
      const shrink = Math.min(26, api.runT * 0.28);
      gates.push({
        x: pivotX + Math.sin(a) * L,
        y: originY() + Math.cos(a) * L,
        r: 72 - shrink,
        hit: false,
        age: 0,
      });
    }

    function layout() {
      pivotX = api.w * 0.5;
      theta = 0.9;
      omega = -1.85;
      gates.length = 0;
      seedGate();
      const b = bob();
      prevX = b.x;
      prevY = b.y;
    }

    function scoreGate(gate, b, skim) {
      gate.hit = true;
      streak += 1;
      state.streak = streak;
      since = 0;
      const mult = 1 + 0.42 * (streak - 1);
      api.addScore(Math.round((skim ? 55 : 140) * mult));
      api.strain = Math.max(0, api.strain - (skim ? 6 : 14));
      api.burst(b.x, b.y, skim ? '#d9897a' : '#e2b56a', skim ? 8 : 14);
      if (!skim && streak >= 2) {
        api.callout('×' + streak);
        api.shake(2 + Math.min(4, streak));
        api.sfx.bloom();
      } else if (skim) api.sfx.skim();
      else api.sfx.pop();
      api.mark += 1;
    }

    function update(dt) {
      state.streak = streak;
      const f = api.finger();
      const want = f ? clamp(f.x, 36, api.w - 36) : pivotX;
      const prevPivot = pivotX;
      pivotX += (want - pivotX) * Math.min(1, dt * 14);
      const vx = (pivotX - prevPivot) / Math.max(dt, 0.001);
      const A = clamp((vx - pivotV) / Math.max(dt, 0.001), -5000, 5000);
      pivotV = vx;
      const L = length();
      const g = 2400;
      omega += ((-g / L) * Math.sin(theta) - (A / L) * Math.cos(theta)) * dt;
      omega *= 0.999;
      theta += omega * dt;
      theta = clamp(theta, -1.35, 1.35);
      if (Math.abs(theta) > 1.32) omega *= 0.4;
      const b = bob();
      const sp = Math.hypot(b.x - prevX, b.y - prevY) / Math.max(dt, 0.001);
      for (const gate of gates) {
        gate.age += dt;
        const d = Math.hypot(b.x - gate.x, b.y - gate.y);
        const prevD = Math.hypot(prevX - gate.x, prevY - gate.y);
        if (!gate.hit && prevD >= gate.r && d < gate.r && sp > 50) scoreGate(gate, b, false);
        else if (!gate.hit && !gate.skim && d < gate.r + 22 && d > gate.r && sp > 50) {
          gate.skim = true;
          scoreGate(gate, b, true);
        }
      }
      for (let i = gates.length - 1; i >= 0; i--) {
        if (gates[i].hit || gates[i].age > 2.8) gates.splice(i, 1);
      }
      if (gates.length < 2) seedGate();
      prevX = b.x;
      prevY = b.y;
      since += dt;
      api.radius = Math.abs(theta);
      if (!api.grace) {
        const sleepy = Math.abs(theta) < 0.22 && Math.abs(omega) < 0.35;
        api.strain = Math.min(100, api.strain + dt * (sleepy ? 10 : 1.05));
        if (since > 6) api.strain = Math.min(100, api.strain + dt * 4);
        if (api.strain >= 100) api.end('drift');
      }
    }

    function onLift() { api.acted += 1; }

    function draw(ctx) {
      const b = bob();
      const y0 = originY();
      ctx.strokeStyle = hexAlpha('#c4b09a', 0.8);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pivotX, y0);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = '#e2b56a';
      ctx.beginPath();
      ctx.arc(pivotX, y0, 5, 0, Math.PI * 2);
      ctx.fill();
      for (const gate of gates) {
        ctx.strokeStyle = hexAlpha(gate.skim ? '#d9897a' : '#8ec9c2', 0.85);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(gate.x, gate.y, gate.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#e2b56a';
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function reset() {
      streak = 0;
      state.streak = 0;
      since = 0;
      pivotV = 0;
      api.acted = 0;
      api.strain = 0;
      api.mark = 0;
      api.radius = 0;
      layout();
    }
    reset();
    return state;
  },
});
