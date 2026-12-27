/** Deterministic sub-stepped 3D snooker ball physics. */
import {
  R, POCKETS, A_ROLL, A_SLIDE, SLIP_EPS, STOP_SPEED, E_BALL, E_RAIL,
  SPIN_RIM, CORNER_GAP, MIDDLE_GAP, HALF_W, HALF_L, limX, limZ, shotSpeed,
} from './constants.js';

export function speedOf(b) {
  return Math.hypot(b.vx, b.vz);
}

export function living(balls) {
  return balls.filter((b) => b.live && !b.dropping);
}

export function moving(balls) {
  return living(balls).some((b) => speedOf(b) > STOP_SPEED);
}

export function pendingAny(balls) {
  return balls.some((b) => b.pending || b.dropping);
}

export function slipOf(b) {
  return { x: b.vx + b.wz * R, z: b.vz - b.wx * R };
}

export function setNaturalRoll(b) {
  b.wx = b.vz / R;
  b.wz = -b.vx / R;
}

export function applyStrike(cue, angle, power, spinX, spinY) {
  const sp = shotSpeed(power);
  const dirx = Math.sin(angle);
  const dirz = -Math.cos(angle);
  cue.vx = dirx * sp;
  cue.vz = dirz * sp;
  cue.wx = 0;
  cue.wy = 0;
  cue.wz = 0;
  applyStrikeSpin(cue, spinX, spinY);
}

export function applyStrikeSpin(cue, spinX, spinY) {
  const sp = speedOf(cue);
  if (sp < 1e-6) return;
  const dirx = cue.vx / sp;
  const dirz = cue.vz / sp;
  const rightx = dirz;
  const rightz = -dirx;
  const ox = Math.max(-SPIN_RIM, Math.min(SPIN_RIM, spinX || 0));
  const oy = Math.max(-SPIN_RIM, Math.min(SPIN_RIM, spinY || 0));
  const reach = Math.sqrt(Math.max(0.04, 1 - ox * ox - oy * oy));
  const rx = -dirx * reach * R + rightx * ox * R;
  const ry = oy * R;
  const rz = -dirz * reach * R + rightz * ox * R;
  const fx = dirx * sp;
  const fz = dirz * sp;
  const invI = 2.5 / (R * R);
  cue.wx = (ry * fz) * invI;
  cue.wy = (rz * fx - rx * fz) * invI;
  cue.wz = (-ry * fx) * invI;
  cue.vx += rightx * ox * sp * 0.022;
  cue.vz += rightz * ox * sp * 0.022;
}

function integrateCloth(b, h) {
  const slip = slipOf(b);
  const slipSp = Math.hypot(slip.x, slip.z);
  if (slipSp > SLIP_EPS) {
    const ax = -A_SLIDE * (slip.x / slipSp);
    const az = -A_SLIDE * (slip.z / slipSp);
    b.vx += ax * h;
    b.vz += az * h;
    b.wx += (-2.5 * az / R) * h;
    b.wz += (2.5 * ax / R) * h;
    const swerve = b.wy * 0.018 * h;
    b.vx += (-slip.z / Math.max(slipSp, 0.001)) * swerve * 8;
    b.vz += (slip.x / Math.max(slipSp, 0.001)) * swerve * 8;
  } else {
    setNaturalRoll(b);
    const sp = speedOf(b);
    if (sp > STOP_SPEED) {
      const dec = Math.min(sp, A_ROLL * h);
      b.vx -= (b.vx / sp) * dec;
      b.vz -= (b.vz / sp) * dec;
      setNaturalRoll(b);
    } else {
      b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
    }
  }
  b.wy *= Math.max(0, 1 - 1.8 * h);
}

export function nearestPocket(b) {
  let best = POCKETS[0];
  let bestD = 1e9;
  for (const p of POCKETS) {
    const d = Math.hypot(p.x - b.x, p.z - b.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { p: best, d: bestD };
}

function pocketMouth(b) {
  for (const p of POCKETS) {
    if (p.corner) {
      const open = CORNER_GAP - R * 0.35;
      if (Math.abs(b.x - p.x) < open && Math.abs(b.z - p.z) < open) return p;
    } else if (Math.sign(b.x || p.x) === Math.sign(p.x)
      && Math.abs(b.x) > HALF_W - 0.30
      && Math.abs(b.z - p.z) < MIDDLE_GAP - R * 0.2) {
      return p;
    }
  }
  return null;
}

function bounceRail(b, axis, sign, limit) {
  if (axis === 'x') {
    b.x = sign * limit;
    const incoming = Math.abs(b.vx);
    b.vx = -Math.abs(b.vx) * E_RAIL * sign;
    const running = b.wy * sign;
    const widen = running > 0 ? 0.46 : 0.22;
    b.vz += b.wy * R * widen * sign;
    if (running > 0) b.vz += Math.sign(b.vz || 1) * incoming * 0.04 * Math.min(1, Math.abs(b.wy) * R);
    else b.vz *= 1 - 0.12 * Math.min(1, Math.abs(b.wy) * R);
  } else {
    b.z = sign * limit;
    const incoming = Math.abs(b.vz);
    b.vz = -Math.abs(b.vz) * E_RAIL * sign;
    const running = -b.wy * sign;
    const widen = running > 0 ? 0.46 : 0.22;
    b.vx -= b.wy * R * widen * sign;
    if (running > 0) b.vx += Math.sign(b.vx || 1) * incoming * 0.04 * Math.min(1, Math.abs(b.wy) * R);
    else b.vx *= 1 - 0.12 * Math.min(1, Math.abs(b.wy) * R);
  }
  b.wy *= 0.68;
}

function hitRails(b, hooks) {
  if (!b.live || b.dropping) return;
  const mouth = pocketMouth(b);
  const lx = limX();
  const lz = limZ();
  let hit = false;
  let impact = 0;
  if (!mouth) {
    if (b.x > lx) { impact = Math.max(impact, Math.abs(b.vx)); bounceRail(b, 'x', 1, lx); hit = true; }
    if (b.x < -lx) { impact = Math.max(impact, Math.abs(b.vx)); bounceRail(b, 'x', -1, lx); hit = true; }
    if (b.z < -lz) { impact = Math.max(impact, Math.abs(b.vz)); bounceRail(b, 'z', -1, lz); hit = true; }
    if (b.z > lz) { impact = Math.max(impact, Math.abs(b.vz)); bounceRail(b, 'z', 1, lz); hit = true; }
  } else {
    const n = nearestPocket(b);
    if (n.d >= n.p.drop) {
      const outerX = HALF_W - R * 0.15;
      const outerZ = HALF_L - R * 0.15;
      if (mouth.corner) {
        if (Math.sign(b.x) === Math.sign(mouth.x) && Math.abs(b.x) > outerX && Math.abs(b.z - mouth.z) >= CORNER_GAP - R * 0.35) {
          impact = Math.max(impact, Math.abs(b.vx));
          bounceRail(b, 'x', Math.sign(mouth.x), lx);
          hit = true;
        }
        if (Math.sign(b.z) === Math.sign(mouth.z) && Math.abs(b.z) > outerZ && Math.abs(b.x - mouth.x) >= CORNER_GAP - R * 0.35) {
          impact = Math.max(impact, Math.abs(b.vz));
          bounceRail(b, 'z', Math.sign(mouth.z), lz);
          hit = true;
        }
      } else {
        if (b.z > lz) { impact = Math.max(impact, Math.abs(b.vz)); bounceRail(b, 'z', 1, lz); hit = true; }
        if (b.z < -lz) { impact = Math.max(impact, Math.abs(b.vz)); bounceRail(b, 'z', -1, lz); hit = true; }
      }
      const escapeX = HALF_W + 0.01;
      const escapeZ = HALF_L + 0.01;
      if (b.x > escapeX) { b.x = escapeX; b.vx = -Math.abs(b.vx) * E_RAIL; hit = true; }
      if (b.x < -escapeX) { b.x = -escapeX; b.vx = Math.abs(b.vx) * E_RAIL; hit = true; }
      if (b.z > escapeZ) { b.z = escapeZ; b.vz = -Math.abs(b.vz) * E_RAIL; hit = true; }
      if (b.z < -escapeZ) { b.z = -escapeZ; b.vz = Math.abs(b.vz) * E_RAIL; hit = true; }
    }
  }
  if (!mouth) {
    if (b.x > lx) { b.x = lx; hit = true; }
    if (b.x < -lx) { b.x = -lx; hit = true; }
    if (b.z > lz) { b.z = lz; hit = true; }
    if (b.z < -lz) { b.z = -lz; hit = true; }
  }
  if (hit && hooks && hooks.onRail) hooks.onRail(impact);
}

function hitKnuckles(b, knuckles, hooks) {
  if (!b.live || b.dropping) return;
  for (const k of knuckles) {
    const dx = b.x - k.x;
    const dz = b.z - k.z;
    const dist = Math.hypot(dx, dz) || 0.0001;
    const min = R + k.r * 0.58;
    if (dist < min) {
      const nx = dx / dist;
      const nz = dz / dist;
      b.x = k.x + nx * min;
      b.z = k.z + nz * min;
      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) {
        b.vx -= (1 + E_RAIL) * vn * nx;
        b.vz -= (1 + E_RAIL) * vn * nz;
        if (hooks && hooks.onRail) hooks.onRail(Math.abs(vn));
      }
    }
  }
}

function tryPocket(b, hooks) {
  if (!b.live || b.dropping || b.potted) return false;
  if (b.immune > 0) return false;
  const n = nearestPocket(b);
  if (n.d >= n.p.drop) return false;
  const speed = speedOf(b);
  if (speed > 0.08) {
    const toX = n.p.x - b.x;
    const toZ = n.p.z - b.z;
    const align = (b.vx * toX + b.vz * toZ) / (speed * Math.max(n.d, 0.001));
    if (align < 0.42 && n.d > n.p.drop * 0.55) return false;
  }
  if (hooks && hooks.onPocket) hooks.onPocket(b, n.p);
  return true;
}

function collideBalls(a, b, hooks, match) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz) || 0.0001;
  if (dist >= R * 2) return false;
  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = R * 2 - dist;
  a.x -= nx * overlap * 0.5;
  a.z -= nz * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.z += nz * overlap * 0.5;
  const rvx = b.vx - a.vx;
  const rvz = b.vz - a.vz;
  const closing = rvx * nx + rvz * nz;
  if (closing >= 0) return false;
  const j = -(1 + E_BALL) * 0.5 * closing;
  a.vx -= j * nx;
  a.vz -= j * nz;
  b.vx += j * nx;
  b.vz += j * nz;
  const tx = -nz;
  const tz = nx;
  const throwAmt = ((a.cue ? a.wy : 0) - (b.cue ? b.wy : 0)) * R * 0.085;
  a.vx -= tx * throwAmt;
  a.vz -= tz * throwAmt;
  b.vx += tx * throwAmt;
  b.vz += tz * throwAmt;
  a.wy *= 0.82;
  b.wy *= 0.82;
  if ((a.cue || b.cue) && match && !match.firstHit) {
    const other = a.cue ? b : a;
    match.firstHit = other.id;
  }
  if (hooks && hooks.onClack) hooks.onClack(Math.abs(closing), a, b);
  return true;
}

function toiBalls(a, b, h) {
  const px = b.x - a.x;
  const pz = b.z - a.z;
  const vx = b.vx - a.vx;
  const vz = b.vz - a.vz;
  const rr = (2 * R) * (2 * R);
  const c = px * px + pz * pz - rr;
  if (c <= 0) return 0;
  const A = vx * vx + vz * vz;
  if (A < 1e-12) return null;
  const B = 2 * (px * vx + pz * vz);
  const disc = B * B - 4 * A * c;
  if (disc < 0) return null;
  const t = (-B - Math.sqrt(disc)) / (2 * A);
  if (t >= 0 && t <= h) return t;
  return null;
}

function advanceBalls(balls, h) {
  for (const b of balls) {
    if (!b.live || b.dropping) continue;
    b.x += b.vx * h;
    b.z += b.vz * h;
    b.travel = (b.travel || 0) + Math.hypot(b.vx, b.vz) * h;
    integrateCloth(b, h);
    if (b.immune > 0) b.immune -= h;
  }
}

function resolveContacts(balls, knuckles, hooks, match) {
  const live = living(balls);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) collideBalls(live[i], live[j], hooks, match);
  }
  for (const b of live) {
    if (!b.live || b.dropping) continue;
    hitKnuckles(b, knuckles, hooks);
    if (!tryPocket(b, hooks) && b.live && !b.dropping) hitRails(b, hooks);
  }
}

export function stepPhysics(balls, dt, knuckles, hooks, match) {
  let maxSp = 0;
  for (const b of balls) if (b.live && !b.dropping) maxSp = Math.max(maxSp, speedOf(b));
  let steps = 16;
  const travel = maxSp * dt;
  if (travel > R * 0.25) steps = Math.max(16, Math.ceil(travel / (R * 0.22)));
  steps = Math.min(48, steps);
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    let remain = h;
    let guard = 0;
    while (remain > 1e-6 && guard++ < 8) {
      let toi = remain;
      const live = living(balls);
      for (let i = 0; i < live.length; i++) {
        for (let j = i + 1; j < live.length; j++) {
          const t = toiBalls(live[i], live[j], remain);
          if (t != null && t < toi) toi = t;
        }
      }
      advanceBalls(balls, toi);
      resolveContacts(balls, knuckles, hooks, match);
      remain -= toi;
    }
  }
}

export function updateDrops(balls, dt) {
  for (const b of balls) {
    if (!b.dropping) continue;
    b.live = false;
    b.dropT += dt;
    const p = b.dropPocket || nearestPocket(b).p;
    b.x += (p.x - b.x) * Math.min(1, dt * 9);
    b.z += (p.z - b.z) * Math.min(1, dt * 9);
    b.y = Math.max(-0.42, R - b.dropT * 1.55);
    if (b.dropT > 0.55) {
      b.dropping = false;
      if (b.pending) {
        b.respawnIn = Math.max(0, (b.respawnIn || 0) - dt);
      }
    }
  }
  for (const b of balls) {
    if (b.pending && !b.dropping) {
      b.respawnIn = (b.respawnIn || 0) - dt;
    }
  }
}

export function occupied(balls, x, z, ignore) {
  for (const b of balls) {
    if (!b.live || b.dropping || b === ignore || (ignore && b.id === ignore.id)) continue;
    if (Math.hypot(b.x - x, b.z - z) < R * 2.04) return true;
  }
  return false;
}

export function pathClear(balls, x1, z1, x2, z2, ignoreA, ignoreB) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  for (const b of balls) {
    if (!b.live || b.dropping) continue;
    if (ignoreA && (b === ignoreA || b.id === ignoreA.id)) continue;
    if (ignoreB && (b === ignoreB || b.id === ignoreB.id)) continue;
    const px = b.x - x1;
    const pz = b.z - z1;
    const t = px * ux + pz * uz;
    if (t < R * 0.2 || t > len - R * 0.2) continue;
    const cx = x1 + ux * t;
    const cz = z1 + uz * t;
    if (Math.hypot(b.x - cx, b.z - cz) < R * 2.02) return false;
  }
  return true;
}

export function firstBallHit(balls, x, z, dirx, dirz, ignore) {
  let best = null;
  let bestT = 1e9;
  for (const b of balls) {
    if (!b.live || b.dropping) continue;
    if (ignore && (b === ignore || b.id === ignore.id)) continue;
    const px = b.x - x;
    const pz = b.z - z;
    const t = px * dirx + pz * dirz;
    if (t <= 0) continue;
    const cx = x + dirx * t;
    const cz = z + dirz * t;
    const d = Math.hypot(b.x - cx, b.z - cz);
    if (d > R * 2) continue;
    const back = Math.sqrt(Math.max(0, (R * 2) * (R * 2) - d * d));
    const hitT = t - back;
    if (hitT > 0 && hitT < bestT) {
      bestT = hitT;
      best = b;
    }
  }
  return best ? { ball: best, t: bestT, x: x + dirx * bestT, z: z + dirz * bestT } : null;
}

export function railCast(x, z, dx, dz, maxDist) {
  const lx = limX();
  const lz = limZ();
  let tHit = maxDist;
  if (dx > 1e-6) tHit = Math.min(tHit, (lx - x) / dx);
  if (dx < -1e-6) tHit = Math.min(tHit, (-lx - x) / dx);
  if (dz > 1e-6) tHit = Math.min(tHit, (lz - z) / dz);
  if (dz < -1e-6) tHit = Math.min(tHit, (-lz - z) / dz);
  tHit = Math.max(0.02, tHit);
  return { t: tHit, x: x + dx * tHit, z: z + dz * tHit };
}
