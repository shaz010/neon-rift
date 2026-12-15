export function actAt(t) {
  if (t < 24) return 1;
  if (t < 52) return 2;
  if (t < 74) return 3;
  if (t < 112) return 4;
  return 5;
}

export function lineOf(g) {
  if (!g || g.moved < 14) return null;
  const dx = g.x - g.startX;
  const dy = g.y - g.startY;
  const len = Math.hypot(dx, dy) || 1;
  return {
    ax: (g.x + g.startX) / 2,
    ay: (g.y + g.startY) / 2,
    nx: -dy / len,
    ny: dx / len,
    dx: dx / len,
    dy: dy / len,
  };
}

export function reflect(px, py, line) {
  const dist = (px - line.ax) * line.nx + (py - line.ay) * line.ny;
  return [px - 2 * dist * line.nx, py - 2 * dist * line.ny];
}

export function matchPairs(dots, line, thresh, leftT, rightT) {
  const used = new Set();
  const cands = [];
  for (let i = 0; i < dots.length; i++) {
    const a = dots[i];
    if (a.t !== leftT || a.saved) continue;
    const rx = reflect(a.x, a.y, line);
    for (let j = 0; j < dots.length; j++) {
      const b = dots[j];
      if (b.t !== rightT || b.saved || b.spec !== a.spec) continue;
      const dist = Math.hypot(b.x - rx[0], b.y - rx[1]);
      if (dist <= thresh) cands.push({ a, b, dist, danger: leftT >= 2 });
    }
  }
  cands.sort((p, q) => p.dist - q.dist);
  const pairs = [];
  for (const c of cands) {
    if (used.has(c.a) || used.has(c.b)) continue;
    used.add(c.a);
    used.add(c.b);
    pairs.push(c);
  }
  return pairs;
}

export function classify(dots, line, thresh) {
  if (!line) return { safe: [], danger: [] };
  return {
    safe: matchPairs(dots, line, thresh, 0, 1),
    danger: matchPairs(dots, line, thresh, 2, 3),
  };
}

export function hintLine(api, a, b) {
  if (!a || !b) { api.hintX = -1; return; }
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const lx = -dy / len;
  const ly = dx / len;
  const yWant = api.h * 0.52;
  const t = Math.abs(ly) > 0.2 ? (yWant - my) / ly : 0;
  const cx = mx + lx * t;
  const cy = my + ly * t;
  const span = 110;
  api.hintX = cx - lx * span;
  api.hintY = cy - ly * span;
  api.hintX2 = cx + lx * span;
  api.hintY2 = cy + ly * span;
}

export function hexAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
