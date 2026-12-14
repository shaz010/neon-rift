import { hexAlpha, clamp } from './kit.js';

const AMBER = '#e2b56a';
const TEAL = '#8ec9c2';
const CORAL = '#d9897a';

export function createCrease(api, opts) {
  const chainOn = !!opts.chain;
  const shockOn = !!opts.shock;
  const dangerOn = !!opts.danger;
  const floodOn = !!opts.flood;
  let dots = [];
  let rings = [];
  let chain = 0;
  let chainT = 0;
  let shock = 0;
  let shockR = 0;
  let shockX = 0;
  let shockY = 0;
  let lives = 4;
  let guide = true;
  let spawnIn = 2.4;

  function killY() { return Math.max(108, api.h * 0.18); }
  function riseSpeed() {
    return api.h * (0.028 + Math.min(0.04, api.runT * 0.0007));
  }

  function addPair(cx, y, spread, danger) {
    const left = danger ? 2 : 0;
    const right = danger ? 3 : 1;
    dots.push({ t: left, x: cx - spread, y, vx: 0, vy: 0, swept: false });
    dots.push({ t: right, x: cx + spread, y: y + 6, vx: 0, vy: 0, swept: false });
  }

  function layout() {
    dots = [];
    const cx = api.w * 0.5;
    const cy = api.h * 0.5;
    addPair(cx, cy - Math.min(78, api.h * 0.16), Math.min(78, api.w * 0.16), false);
    addPair(cx, cy + Math.min(58, api.h * 0.12), Math.min(96, api.w * 0.2), false);
    if (dangerOn) addPair(api.w * 0.78, cy + api.h * 0.02, Math.min(34, api.w * 0.06), true);
  }

  function lineOf(g) {
    if (!g || g.moved < 18) {
      return { ax: g ? g.x : api.w * 0.5, ay: g ? g.y : api.h * 0.5, nx: 1, ny: 0 };
    }
    const dx = g.x - g.startX;
    const dy = g.y - g.startY;
    const len = Math.hypot(dx, dy) || 1;
    return { ax: (g.x + g.startX) / 2, ay: (g.y + g.startY) / 2, nx: -dy / len, ny: dx / len };
  }

  function reflect(px, py, line) {
    const dist = (px - line.ax) * line.nx + (py - line.ay) * line.ny;
    return [px - 2 * dist * line.nx, py - 2 * dist * line.ny];
  }

  function pairsOf(line, thresh, leftT, rightT) {
    const used = new Set();
    const cands = [];
    for (const a of dots) {
      if (a.t !== leftT) continue;
      const [rx, ry] = reflect(a.x, a.y, line);
      for (const b of dots) {
        if (b.t !== rightT) continue;
        cands.push({ a, b, dist: Math.hypot(b.x - rx, b.y - ry), danger: leftT >= 2 });
      }
    }
    cands.sort((p, q) => p.dist - q.dist);
    const pairs = [];
    for (const c of cands) {
      if (c.dist > thresh) break;
      if (used.has(c.a) || used.has(c.b)) continue;
      used.add(c.a);
      used.add(c.b);
      pairs.push(c);
    }
    return pairs;
  }

  function thresh() { return 62 - Math.min(22, api.runT * 0.28); }

  function classify(line, reach) {
    const safe = pairsOf(line, reach, 0, 1);
    const danger = dangerOn ? pairsOf(line, reach, 2, 3) : [];
    return { safe, danger };
  }

  function bloom(x, y, color, scale) {
    const n = Math.min(22, 8 + scale * 3);
    api.burst(x, y, color, n);
    rings.push({ x, y, r: 6, max: 28 + scale * 16, color, life: 0.45, age: 0, wide: scale > 2 });
    if (rings.length > 24) rings.splice(0, rings.length - 24);
  }

  function relaunch(a, b, low) {
    const y = low ? api.h * (0.66 + Math.random() * 0.18) : api.h * (0.36 + Math.random() * 0.28);
    const spread = 46 + Math.random() * 48;
    const cx = api.w * (0.34 + Math.random() * 0.32);
    a.x = clamp(cx - spread, 30, api.w - 30);
    b.x = clamp(cx + spread, 30, api.w - 30);
    a.y = clamp(y, killY() + 30, api.h - 40);
    b.y = clamp(y + (Math.random() * 14 - 7), killY() + 30, api.h - 40);
    a.vx = (Math.random() - 0.5) * 22;
    b.vx = -a.vx * 0.8;
    a.vy = (Math.random() - 0.5) * 14;
    b.vy = -a.vy * 0.6;
    a.swept = false;
    b.swept = false;
  }

  function pushAll(px) {
    const floor = api.h - 36;
    for (const d of dots) d.y = clamp(d.y + px, killY() + 8, floor);
  }

  function breakChain() {
    chain = 0;
    chainT = 0;
  }

  function punish() {
    breakChain();
    api.sfx.miss();
    api.shake(4);
    if (floodOn) pushAll(-api.h * 0.07);
    if (!api.grace) {
      lives = Math.max(0, lives - 1);
      api.lives = lives;
      if (lives <= 0) api.end('snagged');
    }
  }

  function whiff() {
    if (chainOn) breakChain();
    api.sfx.miss();
    if (floodOn) pushAll(-api.h * 0.03);
    if (!floodOn && !dangerOn) {
      api.strain = Math.min(100, api.strain + (api.grace ? 6 : 16));
      if (!api.grace && api.strain >= 100) api.end('strain');
    }
  }

  function clapSafe(pairs) {
    guide = false;
    if (chainOn) {
      chain = chainT > 0 ? chain + 1 : 1;
      chainT = 1.35;
    } else {
      chain = 1;
    }
    const scale = chain;
    let midX = 0;
    let midY = 0;
    pairs.forEach((p) => {
      midX += (p.a.x + p.b.x) / 2;
      midY += (p.a.y + p.b.y) / 2;
      bloom(p.a.x, p.a.y, AMBER, scale);
      bloom(p.b.x, p.b.y, TEAL, scale);
      relaunch(p.a, p.b, floodOn);
    });
    midX /= pairs.length;
    midY /= pairs.length;
    api.addScore(Math.round(pairs.length * 140 * scale));
    api.strain = Math.max(0, api.strain - 16 * pairs.length * scale);
    api.sfx.bloom();
    if (pairs.length >= 2) api.sfx.pop();
    if (floodOn) pushAll(api.h * 0.065 * pairs.length);
    if (shockOn && pairs.length >= 2 && shock <= 0) {
      shock = 0.82;
      shockR = 12;
      shockX = midX;
      shockY = midY;
      api.shake(3.5);
      api.sfx.pop();
    }
    if (chain > 1) api.callout('×' + chain);
  }

  function reset() {
    rings = [];
    chain = 0;
    chainT = 0;
    shock = 0;
    shockR = 0;
    lives = 4;
    guide = true;
    spawnIn = 2.4;
    api.lives = 4;
    api.strain = 0;
    api.acted = 0;
    api.mark = 0;
    api.armed = 1;
    layout();
  }
  reset();

  function update(dt) {
    const slow = shock > 0 ? 0.32 : 1;
    const step = dt * slow;
    const heat = Math.min(1, api.runT / 50);
    const drift = 14 + heat * 28;
    for (const d of dots) {
      d.x += d.vx * step;
      d.y += d.vy * step;
      d.vx += Math.sin(api.runT * 0.7 + d.y * 0.02) * 12 * step;
      d.vy += Math.cos(api.runT * 0.5 + d.x * 0.02) * 10 * step;
      const sp = Math.hypot(d.vx, d.vy) || 1;
      if (sp > drift) { d.vx = d.vx / sp * drift; d.vy = d.vy / sp * drift; }
      if (d.x < 28 || d.x > api.w - 28) {
        d.vx *= -1;
        d.x = clamp(d.x, 28, api.w - 28);
      }
      if (floodOn) d.y -= riseSpeed() * dt;
      const floor = api.h - 32;
      if (d.y > floor) { d.y = floor; d.vy = -Math.abs(d.vy); }
      if (d.y < killY()) {
        if (floodOn && !api.grace && shock <= 0) api.end('flood');
        d.y = killY() + 8;
        d.vy = Math.abs(d.vy) + 6;
      }
    }
    if (chainOn) {
      chainT = Math.max(0, chainT - dt);
      if (chainT <= 0) chain = 0;
    } else {
      chain = 0;
      chainT = 0;
    }
    if (shock > 0) {
      shock -= dt;
      const reach = Math.max(api.w, api.h) * 0.72;
      shockR += reach * dt / 0.82;
      for (const d of dots) {
        if (d.swept) continue;
        const dist = Math.hypot(d.x - shockX, d.y - shockY);
        if (dist > shockR || dist < shockR - 36) continue;
        d.swept = true;
        if (d.t >= 2) {
          d.y = clamp(d.y + api.h * 0.12, killY() + 20, api.h - 40);
        } else {
          bloom(d.x, d.y, d.t === 0 ? AMBER : TEAL, Math.max(2, chain));
          api.addScore(70 * Math.max(1, chain));
          d.y = clamp(d.y + api.h * 0.14, killY() + 24, api.h - 40);
          d.vy += 20;
        }
      }
      if (shock <= 0) {
        shock = 0;
        for (const d of dots) d.swept = false;
        if (floodOn) pushAll(api.h * 0.08);
      }
    }
    if (!floodOn && !dangerOn) {
      if (!api.grace) {
        api.strain = Math.min(100, api.strain + dt * (2.1 + Math.min(1.4, api.runT / 40)));
        if (api.strain >= 100) api.end('strain');
      }
    }
    spawnIn -= dt;
    const cap = floodOn ? 14 : 10;
    if (spawnIn <= 0 && dots.length < cap) {
      spawnIn = floodOn ? 2.1 : 3.2;
      const red = dangerOn && dots.filter((d) => d.t >= 2).length < 4 && Math.random() < 0.45;
      const cx = api.w * (0.3 + Math.random() * 0.4);
      const y = floodOn ? api.h * (0.72 + Math.random() * 0.16) : api.h * (0.4 + Math.random() * 0.3);
      addPair(cx, y, 40 + Math.random() * 36, red);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      r.r += (r.max - 6) * dt / r.life;
      if (r.age >= r.life) rings.splice(i, 1);
    }
    api.lives = lives;
    api.armed = dots.length;
    const f = api.finger();
    api.mark = f ? classify(lineOf(f), thresh()).safe.length : 0;
  }

  function onLift(g) {
    api.acted += 1;
    const line = lineOf(g);
    const tight = thresh();
    const hit = classify(line, tight);
    const near = classify(line, tight * 1.45);
    if (hit.danger.length) {
      hit.danger.forEach((p) => {
        bloom(p.a.x, p.a.y, CORAL, 2);
        bloom(p.b.x, p.b.y, CORAL, 2);
        relaunch(p.a, p.b, false);
      });
      punish();
      return;
    }
    if (!hit.safe.length) {
      if (near.safe.length || near.danger.length) {
        api.sfx.skim();
        api.addScore(24);
        return;
      }
      whiff();
      return;
    }
    clapSafe(hit.safe);
  }

  function draw(ctx) {
    const f = api.finger();
    ctx.fillStyle = 'rgba(142, 201, 194, 0.05)';
    ctx.beginPath();
    ctx.arc(api.w * 0.2, api.h * 0.2, api.w * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(226, 181, 106, 0.05)';
    ctx.beginPath();
    ctx.arc(api.w * 0.82, api.h * 0.78, api.w * 0.22, 0, Math.PI * 2);
    ctx.fill();

    if (floodOn && dots.length) {
      let lead = api.h;
      for (const d of dots) if (d.y < lead) lead = d.y;
      const wash = ctx.createLinearGradient(0, lead, 0, api.h);
      wash.addColorStop(0, 'rgba(142, 201, 194, 0)');
      wash.addColorStop(0.4, 'rgba(80, 140, 150, 0.1)');
      wash.addColorStop(1, 'rgba(36, 78, 96, 0.32)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, lead, api.w, api.h - lead);
      const near = clamp(1 - (lead - killY()) / 220, 0, 0.5);
      if (near > 0.04) {
        ctx.strokeStyle = hexAlpha(CORAL, near);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, killY());
        ctx.lineTo(api.w, killY());
        ctx.stroke();
      }
    }

    if (guide) {
      ctx.strokeStyle = hexAlpha(AMBER, 0.28);
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 10]);
      ctx.beginPath();
      ctx.moveTo(api.w * 0.5, killY() + 10);
      ctx.lineTo(api.w * 0.5, api.h - 24);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    let preview = { safe: [], danger: [] };
    if (f) {
      const line = lineOf(f);
      preview = classify(line, thresh());
      const dx = -line.ny;
      const dy = line.nx;
      const big = preview.safe.length >= 2;
      ctx.strokeStyle = hexAlpha(preview.danger.length ? CORAL : AMBER, big ? 0.95 : 0.75);
      ctx.lineWidth = big ? 5 : 2;
      ctx.beginPath();
      ctx.moveTo(line.ax - dx * 900, line.ay - dy * 900);
      ctx.lineTo(line.ax + dx * 900, line.ay + dy * 900);
      ctx.stroke();
      for (const p of preview.safe.concat(preview.danger)) {
        ctx.strokeStyle = hexAlpha(p.danger ? CORAL : TEAL, 0.7);
        ctx.lineWidth = p.danger ? 2.5 : 1.6;
        ctx.beginPath();
        ctx.moveTo(p.a.x, p.a.y);
        ctx.lineTo(p.b.x, p.b.y);
        ctx.stroke();
      }
    }

    if (chainT > 0) {
      const k = chainT / 1.35;
      ctx.strokeStyle = hexAlpha(AMBER, 0.25 + 0.55 * k);
      ctx.lineWidth = 3 + Math.min(4, chain);
      ctx.beginPath();
      ctx.arc(api.w * 0.5, api.h * 0.5, 54 + 70 * k, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (shock > 0) {
      ctx.strokeStyle = hexAlpha(TEAL, 0.28 + shock);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(shockX, shockY, shockR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = hexAlpha(AMBER, 0.35);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(shockX, shockY, Math.max(0, shockR - 16), 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const r of rings) {
      const k = 1 - r.age / r.life;
      ctx.strokeStyle = hexAlpha(r.color, Math.min(0.55, 0.5 * k));
      ctx.lineWidth = r.wide ? 4 : 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const d of dots) {
      const hot = preview.safe.concat(preview.danger).some((p) => p.a === d || p.b === d);
      const danger = d.t >= 2;
      ctx.globalAlpha = hot ? 0.95 : 0.78;
      if (danger) {
        ctx.strokeStyle = hexAlpha(CORAL, 0.85);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(d.x, d.y, hot ? 16 : 13, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = d.t === 0 ? AMBER : d.t === 1 ? TEAL : CORAL;
      ctx.beginPath();
      ctx.arc(d.x, d.y, hot ? 9 : 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  return {
    update, draw, onLift, reset,
    get streak() { return chain > 1 ? chain : 0; },
  };
}
