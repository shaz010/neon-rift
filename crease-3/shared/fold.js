import { hexAlpha } from './kit.js';

export const AMBER = '#e2b56a';
export const TEAL = '#8ec9c2';
export const CORAL = '#d9897a';

export function lineOf(g) {
  if (!g || g.moved < 16) return null;
  const dx = g.x - g.startX;
  const dy = g.y - g.startY;
  const len = Math.hypot(dx, dy) || 1;
  return {
    ax: (g.x + g.startX) / 2,
    ay: (g.y + g.startY) / 2,
    nx: -dy / len,
    ny: dx / len,
  };
}

export function reflect(px, py, line) {
  const dist = (px - line.ax) * line.nx + (py - line.ay) * line.ny;
  return [px - 2 * dist * line.nx, py - 2 * dist * line.ny];
}

export function matchPairs(dots, line, thresh, leftT, rightT) {
  const used = new Set();
  const cands = [];
  for (const a of dots) {
    if (a.t !== leftT || a.saved) continue;
    const [rx, ry] = reflect(a.x, a.y, line);
    for (const b of dots) {
      if (b.t !== rightT || b.saved) continue;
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

export function classify(dots, line, thresh) {
  if (!line) return { safe: [], danger: [] };
  return {
    safe: matchPairs(dots, line, thresh, 0, 1),
    danger: matchPairs(dots, line, thresh, 2, 3),
  };
}

export function drawFold(g, line, pairs) {
  if (!line) return;
  const dx = -line.ny;
  const dy = line.nx;
  const big = pairs.safe.length >= 2;
  g.strokeStyle = hexAlpha(pairs.danger.length ? CORAL : AMBER, big ? 0.95 : 0.8);
  g.lineWidth = big ? 5 : 2.5;
  g.beginPath();
  g.moveTo(line.ax - dx * 900, line.ay - dy * 900);
  g.lineTo(line.ax + dx * 900, line.ay + dy * 900);
  g.stroke();
  for (const p of pairs.safe.concat(pairs.danger)) {
    g.strokeStyle = hexAlpha(p.danger ? CORAL : TEAL, 0.75);
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(p.a.x, p.a.y);
    g.lineTo(p.b.x, p.b.y);
    g.stroke();
  }
}

export function drawDot(g, d, hot) {
  if (d.saved) return;
  const danger = d.t >= 2;
  g.globalAlpha = hot ? 0.95 : 0.78;
  if (danger) {
    g.strokeStyle = CORAL;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(d.x, d.y, hot ? 14 : 11, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = d.t === 0 ? AMBER : d.t === 1 ? TEAL : CORAL;
  g.beginPath();
  g.arc(d.x, d.y, hot ? 8 : 6, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
}
