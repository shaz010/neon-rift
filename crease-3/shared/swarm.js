import { clamp } from './kit.js';

export function makeSwarm(api) {
  const dots = [];
  let lives = 3;
  let combo = 0;
  let bestCombo = 0;
  let comboT = 0;
  let spawnAcc = 0;
  let hunterAcc = 0.4;

  function wave() { return 1 + Math.floor(api.runT / 22); }
  function topY() { return api.h * 0.15; }
  function breach() { return { x: api.w * 0.5, y: api.h * 0.86 }; }

  function addPair(cx, y, spread, danger, jitter, frozen) {
    const j = jitter || 0;
    const wobble = frozen ? 0 : 16 + wave() * 8;
    const rise = frozen ? -22 : -(20 + wave() * 14 + Math.random() * 30);
    dots.push({
      t: danger ? 2 : 0, kind: danger ? 'red' : 'pair', saved: false,
      x: cx - spread, y,
      vx: (Math.random() - 0.5) * wobble,
      vy: rise,
    });
    dots.push({
      t: danger ? 3 : 1, kind: danger ? 'red' : 'pair', saved: false,
      x: cx + spread + j, y: y + j * 0.25,
      vx: (Math.random() - 0.5) * wobble,
      vy: rise,
    });
  }

  function addHunter() {
    const side = Math.random() < 0.5 ? -1 : 1;
    dots.push({
      t: 4, kind: 'hunter', saved: false,
      x: api.w * (0.5 + side * (0.38 + Math.random() * 0.1)),
      y: api.h * (0.22 + Math.random() * 0.35),
      vx: 0, vy: 0,
    });
  }

  function seed() {
    dots.length = 0;
    const cx = api.w * 0.5;
    const spread = Math.min(58, api.w * 0.11);
    for (let i = 0; i < 6; i++) addPair(cx, api.h * (0.28 + i * 0.075), spread + i * 3, false, 0, true);
    for (let i = 0; i < 7; i++) {
      addPair(
        api.w * (0.22 + Math.random() * 0.56),
        api.h * (0.34 + Math.random() * 0.4),
        26 + Math.random() * 34,
        false,
        16,
        false,
      );
    }
    addHunter();
    addHunter();
  }

  function hurt(why) {
    api.sfx.miss();
    api.shake(5);
    if (api.grace) return;
    lives = Math.max(0, lives - 1);
    api.lives = lives;
    if (lives <= 0) api.end(why || 'down');
  }

  function bump(n) {
    combo = comboT > 0 ? combo + n : n;
    comboT = Math.max(0.65, 1.45 - wave() * 0.1);
    if (combo > bestCombo) bestCombo = combo;
    api.bestCombo = bestCombo;
  }

  function breakCombo() {
    combo = 0;
    comboT = 0;
  }

  function shove(dy) {
    const top = topY();
    for (const d of dots) {
      if (!d.saved) d.y = clamp(d.y + dy, top + 8, api.h - 22);
    }
  }

  function step(dt, slow) {
    const scale = slow || 1;
    const w = wave();
    comboT = Math.max(0, comboT - dt);
    if (comboT <= 0) combo = 0;
    const b = breach();
    const hunt = (70 + w * 55) * scale;
    for (const d of dots) {
      if (d.saved) continue;
      if (d.kind === 'hunter') {
        const dx = b.x - d.x;
        const dy = b.y - d.y;
        const len = Math.hypot(dx, dy) || 1;
        d.x += (dx / len) * hunt * dt;
        d.y += (dy / len) * hunt * dt;
        if (len < 28) {
          d.saved = true;
          api.burst(d.x, d.y, '#d9897a', 12);
          hurt('breach');
        }
        continue;
      }
      d.x += d.vx * dt * scale;
      d.y += d.vy * dt * scale;
      d.vy -= (10 + w * 8) * dt * scale;
      const sp = Math.hypot(d.vx, d.vy) || 1;
      const cap = 36 + w * 26;
      if (sp > cap) { d.vx = (d.vx / sp) * cap; d.vy = (d.vy / sp) * cap; }
      if (d.x < 14 || d.x > api.w - 14) d.vx *= -1;
      if (d.y > api.h - 18) d.vy = -Math.abs(d.vy) - 10;
      if (d.y < topY()) {
        if (api.grace || scale < 0.6) d.y = topY() + 8;
        else {
          d.saved = true;
          api.burst(d.x, topY(), '#d9897a', 6);
          hurt('flood');
        }
      }
    }
    while (dots.length > 72) {
      const idx = dots.findIndex((d) => d.saved);
      if (idx < 0) break;
      dots.splice(idx, 1);
    }
    const quota = Math.min(58, 30 + (w - 1) * 10);
    const live = dots.reduce((n, d) => n + (d.saved ? 0 : 1), 0);
    spawnAcc += dt;
    if (live < quota && spawnAcc > 0.16) {
      spawnAcc = 0;
      const danger = w >= 2 && Math.random() < 0.18 + w * 0.05;
      addPair(
        api.w * (0.2 + Math.random() * 0.6),
        api.h * (0.62 + Math.random() * 0.22),
        24 + Math.random() * 40,
        danger,
        w >= 3 ? 20 : 8,
        false,
      );
    }
    hunterAcc += dt;
    const every = Math.max(0.65, 1.5 - w * 0.18);
    const hunters = dots.reduce((n, d) => n + (d.kind === 'hunter' && !d.saved ? 1 : 0), 0);
    if (hunterAcc > every && hunters < 1 + w) {
      hunterAcc = 0;
      addHunter();
    }
    api.wave = w;
    api.lives = lives;
    api.bestCombo = bestCombo;
  }

  function reset() {
    lives = 3;
    combo = 0;
    bestCombo = 0;
    comboT = 0;
    spawnAcc = 0;
    hunterAcc = 0.4;
    api.lives = 3;
    api.wave = 1;
    api.bestCombo = 0;
    seed();
  }

  return {
    dots,
    step,
    reset,
    wave,
    bump,
    breakCombo,
    shove,
    hurt,
    addPair,
    get combo() { return combo; },
    get bestCombo() { return bestCombo; },
    get lives() { return lives; },
  };
}

export function redsOnLine(dots, line, reach) {
  if (!line) return [];
  const hit = [];
  for (const d of dots) {
    if (d.saved || d.t < 2 || d.t > 3) continue;
    const dist = Math.abs((d.x - line.ax) * line.nx + (d.y - line.ay) * line.ny);
    if (dist < reach) hit.push(d);
  }
  return hit;
}

export function drawField(g, api, dots, shock) {
  g.fillStyle = '#1b2836';
  g.fillRect(0, 0, api.w, api.h);
  const by = api.h * 0.86;
  g.fillStyle = 'rgba(217,137,122,0.18)';
  g.beginPath();
  g.ellipse(api.w * 0.5, by, Math.min(api.w * 0.34, 180), 16, 0, 0, Math.PI * 2);
  g.fill();
  if (shock > 0) {
    g.fillStyle = 'rgba(142,201,194,0.08)';
    g.fillRect(0, 0, api.w, api.h);
  }
  for (const d of dots) {
    if (d.saved || d.kind !== 'hunter') continue;
    g.fillStyle = '#d9897a';
    g.beginPath();
    g.arc(d.x, d.y, 9, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(217,137,122,0.45)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(d.x, d.y);
    g.lineTo(api.w * 0.5, by);
    g.stroke();
  }
}

export function juice(api, n, perfect) {
  api.sfx.tone(190 + Math.min(10, n) * 26, 0.08, 0.028);
  api.sfx.bloom();
  if (n >= 3 || perfect) api.sfx.pop();
  if (n >= 6) api.sfx.tone(96, 0.18, 0.035);
}
