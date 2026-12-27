/** CPU snooker: Easy, Medium, and Pro shot selection. */
import { POCKETS, R, clamp } from './constants.js';
import { pathClear } from './physics.js';
import { isLegal } from './rules.js';

function noise(level) {
  if (level === 'easy') return 0.085;
  if (level === 'pro') return 0.008;
  return 0.032;
}

function powerJitter(level) {
  if (level === 'easy') return 0.12;
  if (level === 'pro') return 0.02;
  return 0.05;
}

export function cpuChooseShot(balls, match, cue) {
  if (!cue) return { aim: 0, power: 0.4, spinX: 0, spinY: 0 };
  const level = match.difficulty || 'medium';
  const legal = balls.filter((b) => b.live && isLegal(match, balls, b));
  let best = null;
  for (const target of legal) {
    for (const p of POCKETS) {
      const px = p.x - target.x;
      const pz = p.z - target.z;
      const plen = Math.hypot(px, pz) || 1;
      const pdx = px / plen;
      const pdz = pz / plen;
      const gx = target.x - pdx * R * 2;
      const gz = target.z - pdz * R * 2;
      const cx = gx - cue.x;
      const cz = gz - cue.z;
      const clen = Math.hypot(cx, cz) || 1;
      const cdx = cx / clen;
      const cdz = cz / clen;
      const cut = cdx * pdx + cdz * pdz;
      const minCut = level === 'easy' ? 0.42 : level === 'pro' ? 0.22 : 0.30;
      if (cut < minCut) continue;
      if (!pathClear(balls, cue.x, cue.z, gx, gz, cue, target)) continue;
      if (!pathClear(balls, target.x, target.z, p.x, p.z, cue, target)) continue;
      const score = cut * 3.2 - clen * 0.12 - plen * 0.08 + (target.kind === 'red' ? 0.2 : 0.05);
      if (!best || score > best.score) {
        best = {
          score,
          aim: Math.atan2(cdx, -cdz),
          power: clamp(0.28 + clen * 0.07 + plen * 0.05, 0.32, 0.78),
          spinX: 0,
          spinY: cut > 0.92 ? 0 : 0.22,
        };
      }
    }
  }
  const pick = best || (() => {
    const target = legal[0] || balls.find((b) => b.live && !b.cue);
    if (!target) return { aim: 0, power: 0.35, spinX: 0, spinY: 0 };
    return {
      aim: Math.atan2(target.x - cue.x, -(target.z - cue.z)),
      power: 0.38,
      spinX: 0,
      spinY: 0,
    };
  })();
  const n = noise(level);
  pick.aim += (Math.random() * 2 - 1) * n;
  pick.power = clamp(pick.power + (Math.random() * 2 - 1) * powerJitter(level), 0.22, 0.86);
  if (level === 'easy') {
    pick.spinX = 0;
    pick.spinY = 0;
  }
  return pick;
}

export function cpuThink(dt, match, balls, cue, play) {
  if (match.mode !== 'cpu' || match.turn !== 'OPP' || !match.started) return;
  if (match.placing || match.needPlace) {
    play.cpuPlace();
    return;
  }
  if (play.busy()) return;
  if (match.cpuPhase === 'idle') {
    match.cpuPhase = 'think';
    match.cpuT = 0.4;
  }
  if (match.cpuPhase === 'think') {
    match.cpuT -= dt;
    if (match.cpuT <= 0) {
      const shot = cpuChooseShot(balls, match, cue);
      play.setCpuShot(shot);
      match.cpuPhase = 'aim';
      match.cpuT = match.difficulty === 'pro' ? 0.45 : 0.7;
    }
    return;
  }
  if (match.cpuPhase === 'aim') {
    play.slewAim(dt);
    match.cpuT -= dt;
    if (match.cpuT <= 0) {
      play.finishAim();
      match.cpuPhase = 'pull';
      match.cpuT = 0.42;
    }
    return;
  }
  if (match.cpuPhase === 'pull') {
    match.cpuT -= dt;
    play.setPower(clamp(1 - Math.max(0, match.cpuT) / 0.42, 0, 1) * (play.cpuPower || 0.4));
    if (match.cpuT <= 0) {
      play.fireCpu();
      match.cpuPhase = 'watch';
    }
  }
}
