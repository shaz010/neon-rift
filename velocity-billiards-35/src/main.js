/** VB35 bootstrap, render loop, PWA registration, and debug surface. */
import * as THREE from 'three';
import {
  R, BAULK_Z, D_R, STRIKE_MS, FOLLOW_MS, CUE_PITCH_MIN, CUE_PITCH_MAX,
  STOP_SPEED, E_BALL, clamp, angleDelta, limX, limZ,
  POCKETS, CORNER_GAP, MIDDLE_GAP, HALF_W,
} from './constants.js';
import {
  createMatch, rackBalls, resetFrame, beginShot, pocketBall, settleRespots,
  evaluateTurn, cueBall, cueBallAny, findLegalDSpot, clampToD, inD,
} from './rules.js';
import {
  stepPhysics, updateDrops, moving, pendingAny, applyStrike, railCast, speedOf, occupied,
} from './physics.js';
import { createAudio } from './audio.js';
import { createWorld } from './table-room.js';
import { createCameraRig } from './camera.js';
import { createControls, aimGain } from './controls.js';
import { createHud } from './hud.js';
import { cpuThink } from './ai.js';

const canvas = document.getElementById('c');
const debug = (window.__VB35 = {
  ready: false,
  err: '',
  errors: [],
});

window.addEventListener('error', (e) => {
  debug.errors.push(String(e.message || e.error || 'error'));
});
window.addEventListener('unhandledrejection', (e) => {
  debug.errors.push(String(e.reason || 'rejection'));
});

const audio = createAudio();
const world = createWorld(canvas);
const cam = createCameraRig(world.camera);
const match = createMatch('practice', 'medium');
let balls = rackBalls();

const play = {
  aim: 0,
  power: 0,
  charging: false,
  spinX: 0,
  spinY: 0,
  fine: false,
  camMode: 'CUE',
  striking: false,
  strikeT: 0,
  follow: 0,
  cloth: 'emerald',
  cueStyle: 'ash',
  cpuAim: 0,
  cpuPower: 0.4,
  cpuSpinX: 0,
  cpuSpinY: 0,
  settleArmed: false,
  spinOpen: false,
};
let lastPred = null;

function busy() {
  return moving(balls) || pendingAny(balls) || match.shotLive || play.striking;
}

function canAim() {
  if (!match.started || match.frameOver) return false;
  if (busy() && !match.placing) return false;
  if (match.mode === 'cpu' && match.turn === 'OPP') return false;
  return true;
}

function canShoot() {
  return canAim() && !match.placing && !!cueBall(balls);
}

function screenToCloth(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -(((clientY - rect.top) / rect.height) * 2 - 1),
  );
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, world.camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  ray.ray.intersectPlane(plane, hit);
  return hit;
}

function enterPlace() {
  match.placing = true;
  match.needPlace = true;
  world.setPlaceGlow(true);
  const cue = cueBallAny(balls);
  if (cue) {
    const spot = findLegalDSpot(balls, cue);
    cue.x = spot.x;
    cue.z = spot.z;
    cue.live = true;
    cue.potted = false;
    cue.dropping = false;
    cue.pending = false;
    cue.y = R;
  }
}

function confirmPlace() {
  const cue = cueBallAny(balls);
  if (!cue) return;
  const clamped = clampToD(cue.x, cue.z);
  const legal = inD(clamped.x, clamped.z) && !occupied(balls, clamped.x, clamped.z, cue);
  const spot = legal ? clamped : (findLegalDSpot(balls, cue) || clamped);
  cue.x = spot.x;
  cue.z = spot.z;
  cue.live = true;
  cue.y = R;
  match.placing = false;
  match.needPlace = false;
  world.setPlaceGlow(false);
}

function moveCueInD(x, z) {
  const cue = cueBallAny(balls);
  if (!cue) return;
  const p = clampToD(x, z);
  if (!inD(p.x, p.z)) return;
  cue.x = p.x;
  cue.z = p.z;
  cue.live = true;
}

function reflectOffCushion(dirx, dirz, hitX, hitZ) {
  const lx = limX();
  const lz = limZ();
  const hitVert = Math.abs(Math.abs(hitX) - lx) <= 0.006;
  const hitHorz = Math.abs(Math.abs(hitZ) - lz) <= 0.006;
  let rdx = dirx;
  let rdz = dirz;
  if (hitVert) rdx = -rdx;
  if (hitHorz) rdz = -rdz;
  const len = Math.hypot(rdx, rdz) || 1;
  return { dx: rdx / len, dz: rdz / len, hit: hitVert || hitHorz };
}

const VISUAL_HIT_R = R * 2;
const VISUAL_HIT_EPS = 0.0018;
const VISUAL_TOUCH_EPS = 0.008;
const VISUAL_RAIL_MAX = 16;

function visualFirstBallHit(list, x, z, dirx, dirz, ignore) {
  const len = Math.hypot(dirx, dirz) || 1;
  const ux = dirx / len;
  const uz = dirz / len;
  let best = null;
  let bestT = 1e9;
  for (const b of list) {
    if (!b.live || b.dropping) continue;
    if (ignore && (b === ignore || b.id === ignore.id)) continue;
    const px = b.x - x;
    const pz = b.z - z;
    const dist = Math.hypot(px, pz);
    const t = px * ux + pz * uz;
    const ahead = t > 0 || (t > -VISUAL_TOUCH_EPS && dist <= VISUAL_HIT_R + VISUAL_TOUCH_EPS);
    if (!ahead) continue;
    const cx = x + ux * t;
    const cz = z + uz * t;
    const d = Math.hypot(b.x - cx, b.z - cz);
    if (d > VISUAL_HIT_R + VISUAL_HIT_EPS) continue;
    const back = Math.sqrt(Math.max(0, (VISUAL_HIT_R * VISUAL_HIT_R) - Math.min(d, VISUAL_HIT_R) * Math.min(d, VISUAL_HIT_R)));
    let hitT = t - back;
    if (hitT <= 0) {
      if (dist <= VISUAL_HIT_R + VISUAL_TOUCH_EPS && t > -VISUAL_TOUCH_EPS) hitT = 0;
      else continue;
    }
    if (hitT < bestT) {
      bestT = hitT;
      best = b;
    }
  }
  return best ? { ball: best, t: bestT, x: x + ux * bestT, z: z + uz * bestT } : null;
}

function inPocketMouth(x, z) {
  for (const p of POCKETS) {
    const dist = Math.hypot(p.x - x, p.z - z);
    if (dist < p.jaw + R * 0.55) return true;
    if (p.corner) {
      const open = CORNER_GAP - R * 0.35;
      if (Math.abs(x - p.x) < open && Math.abs(z - p.z) < open) return true;
    } else if (Math.sign(x || p.x) === Math.sign(p.x)
      && Math.abs(x) > HALF_W - 0.30
      && Math.abs(z - p.z) < MIDDLE_GAP - R * 0.2) {
      return true;
    }
  }
  return false;
}

function onCushionRail(x, z) {
  const lx = limX();
  const lz = limZ();
  return Math.abs(Math.abs(x) - lx) <= 0.008 || Math.abs(Math.abs(z) - lz) <= 0.008;
}

function castVisualPath(x, z, dirx, dirz, ignore, maxDist) {
  const len = Math.hypot(dirx, dirz) || 1;
  const ux = dirx / len;
  const uz = dirz / len;
  const rail = railCast(x, z, ux, uz, maxDist);
  const ballHit = visualFirstBallHit(balls, x, z, ux, uz, ignore);
  if (ballHit && ballHit.t + 1e-6 < rail.t) {
    return { x: ballHit.x, z: ballHit.z, t: ballHit.t, ballHit, rail: false };
  }
  const reachedRail = rail.t + 1e-4 >= maxDist ? onCushionRail(rail.x, rail.z) : true;
  return { x: rail.x, z: rail.z, t: rail.t, ballHit: null, rail: reachedRail && onCushionRail(rail.x, rail.z) };
}

function plantOutgoing(next, fallbackDx, fallbackDz) {
  let nx = next.ball.x - next.x;
  let nz = next.ball.z - next.z;
  const nlen = Math.hypot(nx, nz);
  if (nlen < 1e-6) {
    nx = fallbackDx;
    nz = fallbackDz;
  }
  const plen = Math.hypot(nx, nz) || 1;
  return { dx: nx / plen, dz: nz / plen };
}

function fillPlantProjection(pred, fromBall, odx, odz) {
  const next = visualFirstBallHit(balls, fromBall.x, fromBall.z, odx, odz, fromBall);
  if (!next) return null;
  pred.objPath = { x1: fromBall.x, z1: fromBall.z, x2: next.x, z2: next.z };
  const outDir = plantOutgoing(next, odx, odz);
  const pOut = castVisualPath(next.ball.x, next.ball.z, outDir.dx, outDir.dz, next.ball, VISUAL_RAIL_MAX);
  pred.plant = {
    x1: next.ball.x,
    z1: next.ball.z,
    x2: pOut.x,
    z2: pOut.z,
    ballId: next.ball.id,
  };
  return next;
}

function fillObjectBounce(pred, fromBall, odx, odz) {
  if (!pred.objPath) return;
  const railX = pred.objPath.x2;
  const railZ = pred.objPath.z2;
  if (!onCushionRail(railX, railZ) || inPocketMouth(railX, railZ)) return;
  const refl = reflectOffCushion(odx, odz, railX, railZ);
  if (!refl.hit) return;
  const ox = railX + refl.dx * 0.014;
  const oz = railZ + refl.dz * 0.014;
  const out2 = castVisualPath(ox, oz, refl.dx, refl.dz, fromBall, VISUAL_RAIL_MAX);
  pred.objBouncePath = { x1: railX, z1: railZ, x2: out2.x, z2: out2.z };
}

function fillCueLeave(pred, fromX, fromZ, odx, odz, ignoreBall) {
  const tx = -odz;
  const tz = odx;
  const cueMax = Math.min(VISUAL_RAIL_MAX, 4.2);
  const cueLeave = castVisualPath(fromX, fromZ, tx, tz, ignoreBall, cueMax);
  pred.cuePath = { x1: fromX, z1: fromZ, x2: cueLeave.x, z2: cueLeave.z };
  if (cueLeave.ballHit) return;
  if (!cueLeave.rail || inPocketMouth(cueLeave.x, cueLeave.z)) return;
  const refl = reflectOffCushion(tx, tz, cueLeave.x, cueLeave.z);
  if (!refl.hit) return;
  const ox = cueLeave.x + refl.dx * 0.014;
  const oz = cueLeave.z + refl.dz * 0.014;
  const bounceEnd = castVisualPath(ox, oz, refl.dx, refl.dz, cueBall(balls), 2.6);
  pred.cueBouncePath = { x1: cueLeave.x, z1: cueLeave.z, x2: bounceEnd.x, z2: bounceEnd.z };
}

function fillAfterObjectHit(pred, hit) {
  const nx = hit.ball.x - hit.x;
  const nz = hit.ball.z - hit.z;
  const nlen = Math.hypot(nx, nz) || 1;
  const odx = nx / nlen;
  const odz = nz / nlen;
  const next = fillPlantProjection(pred, hit.ball, odx, odz);
  if (!next) {
    const rail = railCast(hit.ball.x, hit.ball.z, odx, odz, VISUAL_RAIL_MAX);
    pred.objPath = { x1: hit.ball.x, z1: hit.ball.z, x2: rail.x, z2: rail.z };
    fillObjectBounce(pred, hit.ball, odx, odz);
  }
  fillCueLeave(pred, hit.x, hit.z, odx, odz, hit.ball);
}

function fillObjectProjection(pred, hit) {
  pred.hitX = hit.x;
  pred.hitZ = hit.z;
  pred.ghost = true;
  pred.ghostX = hit.x;
  pred.ghostZ = hit.z;
  fillAfterObjectHit(pred, hit);
}

function predictAim() {
  const cue = cueBall(balls);
  if (!cue || !match.started || match.placing || busy()) {
    lastPred = null;
    world.hideAim();
    return;
  }
  const dirx = Math.sin(play.aim);
  const dirz = -Math.cos(play.aim);
  const hit = visualFirstBallHit(balls, cue.x, cue.z, dirx, dirz, cue);
  const pred = { cueX: cue.x, cueZ: cue.z, ghost: false, cushion: false };
  if (hit) {
    fillObjectProjection(pred, hit);
  } else {
    const rail = railCast(cue.x, cue.z, dirx, dirz, VISUAL_RAIL_MAX);
    pred.hitX = rail.x;
    pred.hitZ = rail.z;
    pred.cushion = true;
    const refl = reflectOffCushion(dirx, dirz, rail.x, rail.z);
    if (refl.hit) {
      const ox = rail.x + refl.dx * 0.014;
      const oz = rail.z + refl.dz * 0.014;
      const bounceHit = visualFirstBallHit(balls, ox, oz, refl.dx, refl.dz, cue);
      if (bounceHit) {
        pred.bouncePath = { x1: rail.x, z1: rail.z, x2: bounceHit.x, z2: bounceHit.z };
        pred.ghost = true;
        pred.ghostX = bounceHit.x;
        pred.ghostZ = bounceHit.z;
        fillAfterObjectHit(pred, bounceHit);
      } else {
        const rail2 = railCast(ox, oz, refl.dx, refl.dz, VISUAL_RAIL_MAX);
        pred.bouncePath = { x1: rail.x, z1: rail.z, x2: rail2.x, z2: rail2.z };
      }
    }
  }
  lastPred = pred;
  world.showAim(pred);
}

function resolveTouching(list) {
  const min = R * 2;
  const pad = 1e-4;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a.live || a.dropping) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!b.live || b.dropping) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz) || 1e-6;
      if (dist > min + pad) continue;
      const nx = dx / dist;
      const nz = dz / dist;
      const push = (min + pad - dist) * 0.5;
      a.x -= nx * push;
      a.z -= nz * push;
      b.x += nx * push;
      b.z += nz * push;
      const closing = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (closing >= 0) continue;
      const impulse = -(1 + E_BALL) * 0.5 * closing;
      a.vx -= impulse * nx;
      a.vz -= impulse * nz;
      b.vx += impulse * nx;
      b.vz += impulse * nz;
      if ((a.cue || b.cue) && !match.firstHit) match.firstHit = a.cue ? b.id : a.id;
      audio.clack(Math.abs(closing));
    }
  }
}

function fireShot(angle, power, spinX, spinY) {
  const cue = cueBall(balls);
  if (!cue || power < 0.06) {
    play.striking = false;
    play.strikeT = 0;
    return;
  }
  beginShot(match, balls);
  applyStrike(cue, angle, power, spinX, spinY);
  audio.cueHit(power);
  play.striking = false;
  play.follow = FOLLOW_MS / 1000;
  play.power = 0;
  play.charging = false;
  play.settleArmed = false;
  cam.beginShot(cam.state.yaw);
}

function beginStrike(angle, power, spinX, spinY) {
  if (!canShoot()) return;
  if (!(power >= 0.06)) return;
  play.striking = true;
  play.strikeT = 0;
  play.strikeAngle = angle;
  play.strikePower = power;
  play.strikeSpinX = spinX;
  play.strikeSpinY = spinY;
}

function startGame() {
  audio.unlock();
  match.started = true;
  resetFrame(match);
  balls = rackBalls();
  play.aim = 0;
  play.power = 0;
  play.spinX = 0;
  play.spinY = 0;
  play.striking = false;
  cam.setMode('CUE');
  cam.resetPitch();
  cam.state.elev = cam.elevForAspect();
  cam.setYaw(cam.defaultYaw());
  cam.setZoom(1);
  cam.releaseShot();
  enterPlace();
}

function newFrame() {
  resetFrame(match);
  balls = rackBalls();
  enterPlace();
}

const hud = createHud({
  play: startGame,
  setMode: (mode) => { match.mode = mode || 'practice'; },
  setDifficulty: (d) => { match.difficulty = d || 'medium'; },
  setCloth: (id) => { play.cloth = id; world.applyCloth(id); },
  setCue: (id) => { play.cueStyle = id; world.applyCueStyle(id); },
  setCam: (mode) => { play.camMode = mode; cam.setMode(mode); },
  toggleFine: () => { play.fine = !play.fine; },
  moveInD: () => { if (!busy()) enterPlace(); },
  confirmPlace,
  zoom: (s) => cam.mulZoom(s),
  toggleMusic: () => audio.setMusic(!audio.isMusicOn()),
  musicOn: () => audio.isMusicOn(),
  toggleSpinGrid: () => {
    play.spinOpen = !play.spinOpen;
    hud.setSpinOpen(play.spinOpen);
  },
  closeSpinGrid: () => {
    play.spinOpen = false;
    hud.setSpinOpen(false);
  },
  setSpin: (x, y) => {
    let m = Math.hypot(x, y);
    if (m < 0.10) {
      x = 0;
      y = 0;
    } else if (m > 0.72) {
      x *= 0.72 / m;
      y *= 0.72 / m;
    }
    play.spinX = x;
    play.spinY = y;
    hud.paintSpin(play.spinX, play.spinY);
  },
});


createControls(canvas, {
  unlockAudio: () => audio.unlock(),
  canShoot,
  currentYaw: () => play.aim,
  canFineAim: () => canAim() && !match.placing && play.camMode !== 'TOP',
  aimDown: (x, y) => {
    if (match.placing) {
      const hit = screenToCloth(x, y);
      if (hit) moveCueInD(hit.x, hit.z);
    }
  },
  aimMove: (dx, dy, dt, x, y, speed) => {
    if (match.placing) {
      const hit = screenToCloth(x, y);
      if (hit) moveCueInD(hit.x, hit.z);
      return;
    }
    if (!canAim() && play.camMode !== 'TOP') return;
    if (play.camMode === 'TOP') {
      cam.addYaw(dx * 0.006);
      return;
    }
    const step = dx * aimGain(play.fine, dt, speed);
    play.aim += step;
    cam.addYaw(step);
    if (dy) cam.addElev(-dy * 0.0040);
  },
  fineAim: (dYaw) => {
    if (!canAim() || match.placing || play.camMode === 'TOP') return;
    play.aim += dYaw;
    cam.setYaw(play.aim);
  },
  aimUp: (lockedYaw) => {
    if (typeof lockedYaw === 'number' && Number.isFinite(lockedYaw) && canAim() && !match.placing) {
      play.aim = lockedYaw;
      cam.setYaw(play.aim);
    }
  },
  pinch: (scale) => cam.mulZoom(scale),
  setPower: (p, charging) => { play.power = p; play.charging = !!charging; },
  cueRelease: () => {
    const p = play.power;
    play.charging = false;
    if (p >= 0.06 && canShoot()) beginStrike(play.aim, p, play.spinX, play.spinY);
    play.power = 0;
  },
  placeDrag: () => {},
});

function cpuPlace() {
  enterPlace();
  confirmPlace();
}

const hooks = {
  onClack: (closing) => audio.clack(closing),
  onRail: (impact) => audio.rail(impact),
  onPocket: (b, pocket) => {
    pocketBall(match, balls, b, pocket);
    setTimeout(() => audio.pocket(), 90);
  },
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    if (match.started) {
      if (play.striking) {
        play.strikeT += dt;
        if (play.strikeT >= STRIKE_MS / 1000) {
          fireShot(play.strikeAngle, play.strikePower, play.strikeSpinX, play.strikeSpinY);
        }
      } else {
        resolveTouching(balls);
        stepPhysics(balls, dt, world.knuckles, hooks, match);
        resolveTouching(balls);
      }
      updateDrops(balls, dt);
      settleRespots(balls);
      if (play.follow > 0) play.follow = Math.max(0, play.follow - dt);
      if (match.shotLive && !moving(balls) && !pendingAny(balls) && !play.striking) {
        if (!play.settleArmed) {
          play.settleArmed = true;
          cam.beginSettle();
        } else if (!cam.state.shot) {
          evaluateTurn(match, balls);
          play.settleArmed = false;
          play.spinX = 0;
          play.spinY = 0;
          hud.paintSpin(0, 0);
          if (match.frameOver) {
            setTimeout(() => { if (match.frameOver) newFrame(); }, 1600);
          }
        }
      }
      cpuThink(dt, match, balls, cueBall(balls), {
        busy,
        cpuPlace,
        setCpuShot: (shot) => {
          play.cpuAim = shot.aim;
          play.cpuPower = shot.power;
          play.cpuSpinX = shot.spinX;
          play.cpuSpinY = shot.spinY;
        },
        slewAim: (dtt) => {
          play.aim += angleDelta(play.cpuAim, play.aim) * Math.min(1, dtt * 4.2);
          cam.setYaw(play.aim);
        },
        finishAim: () => { play.aim = play.cpuAim; cam.setYaw(play.aim); },
        setPower: (p) => { play.power = p; play.charging = true; },
        fireCpu: () => {
          play.charging = false;
          beginStrike(play.aim, play.cpuPower, play.cpuSpinX, play.cpuSpinY);
        },
        cpuPower: play.cpuPower,
      });
    }
    predictAim();
    world.syncBalls(balls);
    const cue = cueBall(balls);
    const showCue = match.started && cue && !busy() && !match.placing;
    const back = 0.08 + play.power * 0.42;
    const pitch = CUE_PITCH_MIN + play.power * (CUE_PITCH_MAX - CUE_PITCH_MIN) * 0.35;
    world.placeCue(cue, play.aim, play.striking ? Math.max(0, 0.08 - play.strikeT) : back, pitch, showCue || play.striking);
    cam.update(dt, {
      started: match.started,
      placing: match.placing,
      cue,
      watching: match.shotLive || play.striking || moving(balls) || pendingAny(balls),
      aim: play.aim,
    });
    hud.refresh(match, balls, {
      busy,
      camMode: play.camMode,
      fine: play.fine,
      power: play.power,
      charging: play.charging,
      spinX: play.spinX,
      spinY: play.spinY,
    });
    world.renderer.render(world.scene, world.camera);
    debug.ready = true;
    debug.err = '';
  } catch (err) {
    debug.err = String((err && err.stack) || err);
    debug.ready = true;
    if (!debug._log) {
      console.error(debug.err);
      debug._log = true;
    }
  }
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  world.resize();
});

debug.start = (mode, difficulty) => {
  if (mode) match.mode = mode;
  if (difficulty) match.difficulty = difficulty;
  startGame();
  confirmPlace();
  return debug.snapshot();
};
debug.snapshot = () => ({
  ready: debug.ready,
  err: debug.err,
  errors: debug.errors.slice(),
  aim: play.aim,
  cam: cam.snapshot(),
  fill: cam.measureFill(),
  match: {
    started: match.started,
    mode: match.mode,
    placing: match.placing,
    shotLive: match.shotLive,
    score: match.score,
    turn: match.turn,
    message: match.message || '',
  },
  balls: balls.map((b) => ({ id: b.id, x: b.x, z: b.z, live: b.live, vx: b.vx, vz: b.vz })),
  moving: moving(balls),
  striking: play.striking,
  busy: busy(),
  pointerHint: true,
  spinX: play.spinX,
  spinY: play.spinY,
  spinOpen: play.spinOpen,
  power: play.power,
  aimPred: lastPred,
});
debug.setYaw = (yaw) => {
  cam.setYaw(yaw);
  return cam.snapshot();
};
debug.setAimOnly = (yaw) => {
  play.aim = yaw;
  return play.aim;
};
debug.setAim = (yaw) => {
  play.aim = yaw;
  cam.setYaw(yaw);
  return play.aim;
};
debug.aimGain = (fine, dt, speed) => aimGain(fine, dt, speed);
debug.nudgeAim = (dx) => {
  play.aim += dx;
  cam.setYaw(play.aim);
  return play.aim;
};
debug.setZoom = (z) => {
  cam.setZoom(z);
  return cam.snapshot();
};
debug.setPitch = (p) => {
  cam.setPitch(p);
  return cam.snapshot();
};
debug.setCam = (mode) => {
  play.camMode = mode === 'TOP' ? 'TOP' : 'CUE';
  cam.setMode(play.camMode);
  return cam.snapshot();
};
debug.shoot = (power) => {
  confirmPlace();
  beginStrike(play.aim, power == null ? 0.42 : power, play.spinX, play.spinY);
  return true;
};
debug.setSpin = (x, y) => {
  play.spinX = x || 0;
  play.spinY = y || 0;
  return { spinX: play.spinX, spinY: play.spinY };
};
debug.spin = () => ({ spinX: play.spinX, spinY: play.spinY, open: play.spinOpen });
debug.aimPred = () => lastPred;
debug.settle = () => {
  for (const b of balls) {
    b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
  }
  match.shotLive = false;
  play.striking = false;
  play.spinX = 0;
  play.spinY = 0;
  cam.releaseShot();
  return debug.snapshot();
};
debug.measureFill = () => cam.measureFill();
debug.cameraUpY = () => world.camera.up.y;
debug.audioReady = () => audio.isReady();
debug.project = (x, y, z) => {
  const v = new THREE.Vector3(x, y, z).project(world.camera);
  const rect = canvas.getBoundingClientRect();
  return {
    x: rect.left + (v.x + 1) * 0.5 * rect.width,
    y: rect.top + (1 - v.y) * 0.5 * rect.height,
    ndcX: (v.x + 1) * 0.5,
    ndcY: (1 - v.y) * 0.5,
    visible: v.z > -1 && v.z < 1,
  };
};
debug.placeCue = (x, z) => {
  moveCueInD(x, z);
  return debug.snapshot();
};
debug.setCuePos = (x, z) => {
  const cue = cueBallAny(balls);
  if (!cue) return debug.snapshot();
  cue.x = x;
  cue.z = z;
  cue.live = true;
  cue.y = R;
  return debug.snapshot();
};
debug.confirmPlace = () => {
  confirmPlace();
  return debug.snapshot();
};
debug.setMessage = (text) => {
  match.message = text || '';
  return match.message;
};
debug.setBall = (id, x, z) => {
  const b = balls.find((ball) => ball.id === id);
  if (!b) return debug.snapshot();
  b.x = x;
  b.z = z;
  b.live = true;
  b.potted = false;
  b.dropping = false;
  b.pending = false;
  b.y = R;
  b.vx = 0;
  b.vz = 0;
  return debug.snapshot();
};
debug.hideBall = (id) => {
  const b = balls.find((ball) => ball.id === id);
  if (!b) return debug.snapshot();
  b.live = false;
  return debug.snapshot();
};
debug.banner = () => {
  const el = document.getElementById('banner');
  const r = el.getBoundingClientRect();
  return {
    text: el.textContent,
    show: el.classList.contains('show'),
    foul: el.classList.contains('foul'),
    pointerEvents: getComputedStyle(el).pointerEvents,
    opacity: getComputedStyle(el).opacity,
    box: { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right },
  };
};
debug.plantVisible = () => {
  const plant = lastPred && lastPred.plant;
  if (!plant) return { visible: false, plant: null, len: 0 };
  const len = Math.hypot(plant.x2 - plant.x1, plant.z2 - plant.z1);
  return { visible: len >= 0.02, plant, len };
};

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then(() => navigator.serviceWorker.ready).then(() => {
    const el = document.getElementById('offline');
    if (el) el.classList.add('show');
    window.__OFFLINE_READY = true;
  }).catch(() => {});
}

audio.load().catch(() => {});
world.resize();
requestAnimationFrame(frame);
