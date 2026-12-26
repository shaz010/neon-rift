/** Official 22-ball snooker rules, scoring, fouls, respots, and D-placement. */
import {
  R, HALF_L, BAULK_Z, D_R, COLOR_ORDER, COLOUR_VALUE, COLOUR_NAME, BALL_HEX,
  TABLE_L, limX, limZ, clamp,
} from './constants.js';
import { occupied } from './physics.js';

export function createMatch(mode = 'practice', difficulty = 'medium') {
  return {
    mode,
    difficulty,
    started: false,
    frameOver: false,
    placing: false,
    needPlace: true,
    placeDrag: false,
    on: 'RED',
    turn: 'PLAYER',
    score: 0,
    oppScore: 0,
    breakScore: 0,
    oppBreak: 0,
    highBreak: 0,
    highBreakOpp: 0,
    framesP: 0,
    framesO: 0,
    shotLive: false,
    shotLegal: false,
    shotFoul: false,
    firstHit: null,
    foulWhy: '',
    shotPotted: [],
    redsAtShot: 15,
    awaitingLastColour: false,
    message: '',
    log: ['Frame ready — place white in the D'],
    cpuPhase: 'idle',
    cpuT: 0,
    winner: '',
  };
}

export function redsLeftCount(balls) {
  return balls.filter((b) => b.kind === 'red' && (b.live || b.dropping || b.pending)).length
    + balls.filter((b) => b.kind === 'red' && b.potted && b.mustRespot).length;
}

export function redsOnTable(balls) {
  return balls.filter((b) => b.kind === 'red' && b.live).length;
}

export function redsRemain(balls) {
  return balls.some((b) => b.kind === 'red' && (b.live || b.dropping));
}

export function coloursPhase(balls) {
  return !redsRemain(balls);
}

export function nextColor(balls) {
  for (const id of COLOR_ORDER) {
    const b = balls.find((x) => x.id === id);
    if (b && (b.live || b.dropping || b.pending || b.mustRespot)) return b;
  }
  return null;
}

export function remainingColoursSum(balls) {
  let s = 0;
  for (const id of COLOR_ORDER) {
    const b = balls.find((x) => x.id === id);
    if (b && (b.live || b.mustRespot || b.pending || b.dropping)) s += COLOUR_VALUE[id];
  }
  return s;
}

export function pointsRemaining(balls) {
  if (redsRemain(balls)) return redsOnTable(balls) * 8 + 27;
  return remainingColoursSum(balls);
}

export function anyColourOn(match, balls) {
  if (match.on === 'COLOR' && redsRemain(balls)) return true;
  if (!redsRemain(balls) && match.awaitingLastColour) return true;
  return false;
}

export function ballOnLabel(match, balls) {
  if (match.on === 'RED' && redsRemain(balls)) return 'RED';
  if (anyColourOn(match, balls)) return 'COLOUR';
  const n = nextColor(balls);
  return n ? (COLOUR_NAME[n.id] || n.id.toUpperCase()) : 'FRAME';
}

export function ballOnValue(match, balls) {
  if (match.on === 'RED' && redsRemain(balls)) return 1;
  if (anyColourOn(match, balls)) return 2;
  const n = nextColor(balls);
  return n ? n.value : 4;
}

export function isLegal(match, balls, b) {
  if (!b || b.cue) return false;
  if (match.on === 'RED' && redsRemain(balls)) return b.kind === 'red';
  if (anyColourOn(match, balls)) return b.kind === 'color';
  const n = nextColor(balls);
  return !!(n && b.id === n.id);
}

export function foulTariff(opts) {
  let v = 4;
  v = Math.max(v, opts.ballOn || 0);
  if (opts.struck) v = Math.max(v, opts.struck);
  if (opts.potted) v = Math.max(v, opts.potted);
  return Math.min(7, v);
}

export function inD(x, z) {
  return z >= BAULK_Z - 1e-6 && Math.hypot(x, z - BAULK_Z) <= D_R + 1e-6;
}

export function clampToD(x, z) {
  let px = x;
  let pz = Math.max(z, BAULK_Z);
  const dx = px;
  const dz = pz - BAULK_Z;
  const dist = Math.hypot(dx, dz);
  if (dist > D_R) {
    const s = D_R / Math.max(dist, 1e-6);
    px = dx * s;
    pz = BAULK_Z + dz * s;
  }
  px = clamp(px, -limX(), limX());
  pz = clamp(pz, BAULK_Z, limZ());
  return { x: px, z: pz };
}

export function legalDSpot(balls, x, z, ignore) {
  const p = clampToD(x, z);
  if (!inD(p.x, p.z)) return null;
  if (occupied(balls, p.x, p.z, ignore)) return null;
  return p;
}

export function findLegalDSpot(balls, ignore) {
  const spots = [
    [0, BAULK_Z + D_R * 0.56],
    [-D_R * 0.42, BAULK_Z + D_R * 0.3],
    [D_R * 0.42, BAULK_Z + D_R * 0.3],
    [0, BAULK_Z + D_R * 0.22],
    [-D_R * 0.2, BAULK_Z + D_R * 0.62],
    [D_R * 0.2, BAULK_Z + D_R * 0.62],
    [-D_R * 0.55, BAULK_Z + D_R * 0.18],
    [D_R * 0.55, BAULK_Z + D_R * 0.18],
  ];
  for (const [x, z] of spots) {
    const p = legalDSpot(balls, x, z, ignore);
    if (p) return p;
  }
  for (let ring = 0.12; ring <= D_R; ring += 0.08) {
    for (let a = 0; a <= Math.PI; a += Math.PI / 10) {
      const x = Math.cos(a) * ring;
      const z = BAULK_Z + Math.sin(a) * ring;
      const p = legalDSpot(balls, x, z, ignore);
      if (p) return p;
    }
  }
  return clampToD(0, BAULK_Z + D_R * 0.4);
}

export function colourSpot(id) {
  if (id === 'yellow') return { x: D_R, z: BAULK_Z };
  if (id === 'green') return { x: -D_R, z: BAULK_Z };
  if (id === 'brown') return { x: 0, z: BAULK_Z };
  if (id === 'blue') return { x: 0, z: 0 };
  if (id === 'pink') return { x: 0, z: -HALF_L / 2 };
  if (id === 'black') return { x: 0, z: -HALF_L + TABLE_L * (324 / 3569) };
  return { x: 0, z: 0 };
}

export function findRespot(balls, id, ignore) {
  const home = colourSpot(id);
  if (!occupied(balls, home.x, home.z, ignore)) return home;
  const order = ['black', 'pink', 'blue', 'brown', 'green', 'yellow'];
  for (const alt of order) {
    const s = colourSpot(alt);
    if (!occupied(balls, s.x, s.z, ignore)) return s;
  }
  for (let z = home.z; z > -limZ(); z -= R * 0.4) {
    if (!occupied(balls, 0, z, ignore)) return { x: 0, z };
  }
  for (let z = home.z; z < limZ(); z += R * 0.4) {
    if (!occupied(balls, 0, z, ignore)) return { x: 0, z };
  }
  return home;
}

export function makeBall(id, x, z, color, extra = {}) {
  return {
    id,
    x,
    z,
    y: R,
    vx: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    color,
    live: true,
    dropping: false,
    potted: false,
    pending: false,
    mustRespot: false,
    foulPot: false,
    dropT: 0,
    dropPocket: null,
    immune: 0,
    travel: 0,
    token: 0,
    cue: !!extra.cue,
    kind: extra.kind || 'color',
    value: extra.value || 0,
  };
}

export function rackBalls() {
  const balls = [];
  const cueZ = BAULK_Z + D_R * 0.64;
  balls.push(makeBall('cue', 0, cueZ, BALL_HEX.cue, { cue: true, kind: 'cue', value: 0 }));
  balls.push(makeBall('yellow', D_R, BAULK_Z, BALL_HEX.yellow, { kind: 'color', value: 2 }));
  balls.push(makeBall('green', -D_R, BAULK_Z, BALL_HEX.green, { kind: 'color', value: 3 }));
  balls.push(makeBall('brown', 0, BAULK_Z, BALL_HEX.brown, { kind: 'color', value: 4 }));
  balls.push(makeBall('blue', 0, 0, BALL_HEX.blue, { kind: 'color', value: 5 }));
  const pinkZ = -HALF_L / 2;
  balls.push(makeBall('pink', 0, pinkZ, BALL_HEX.pink, { kind: 'color', value: 6 }));
  const apexZ = pinkZ - R * 2.04;
  const gap = 2 * R + 0.004;
  const rowH = gap * Math.sqrt(3) / 2;
  let n = 0;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      const x = (i - row / 2) * gap;
      const z = apexZ - row * rowH;
      balls.push(makeBall('red-' + n, x, z, BALL_HEX.red, { kind: 'red', value: 1 }));
      n++;
    }
  }
  const lastRowZ = apexZ - 4 * rowH;
  let blackZ = -HALF_L + TABLE_L * (324 / 3569);
  const clearBlackZ = lastRowZ - R * 2.06;
  if (blackZ > clearBlackZ) blackZ = clearBlackZ;
  blackZ = Math.max(blackZ, -limZ() + 0.012);
  balls.push(makeBall('black', 0, blackZ, BALL_HEX.black, { kind: 'color', value: 7 }));
  return balls;
}

export function logMark(match, text) {
  match.log.unshift(text);
  if (match.log.length > 24) match.log.length = 24;
}

export function beginShot(match, balls) {
  match.shotLive = true;
  match.shotLegal = false;
  match.shotFoul = false;
  match.firstHit = null;
  match.foulWhy = '';
  match.shotPotted = [];
  match.redsAtShot = redsOnTable(balls);
  match.awaitingLastColour = match.awaitingLastColour && match.redsAtShot === 0;
}

export function pocketBall(match, balls, b, pocket) {
  if (!b.live || b.dropping || b.potted) return;
  const legal = isLegal(match, balls, b);
  const redsRemainNow = redsRemain(balls.filter((x) => x !== b));
  b.dropping = true;
  b.live = false;
  b.potted = !b.cue;
  b.dropT = 0;
  b.dropPocket = pocket;
  b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
  if (b.cue) {
    match.shotFoul = true;
    match.foulWhy = 'In-off';
    match.needPlace = true;
    b.potted = false;
    b.token += 1;
    b.pending = true;
    b.respawnIn = 0.72;
    match.message = 'FOUL · IN-OFF — PLACE WHITE IN D';
    logMark(match, match.message);
    return;
  }
  match.shotPotted.push({ id: b.id, kind: b.kind, value: b.value, legal });
  const anyColourPhase = match.redsAtShot > 0 || match.awaitingLastColour;
  const respotColour = b.kind === 'color' && (anyColourPhase || !legal);
  const scoringTurn = match.turn;
  if (legal) {
    const pts = b.value;
    if (scoringTurn === 'PLAYER' || match.mode === 'practice') {
      match.score += pts;
      match.breakScore += pts;
      if (match.breakScore > match.highBreak) match.highBreak = match.breakScore;
    } else {
      match.oppScore += pts;
      match.oppBreak += pts;
      if (match.oppBreak > match.highBreakOpp) match.highBreakOpp = match.oppBreak;
    }
    match.shotLegal = true;
    const label = b.kind === 'red' ? 'Red' : (COLOUR_NAME[b.id] || b.id);
    logMark(match, 'Pot ' + label + ' +' + pts + (respotColour ? ' (respot)' : ''));
    if (b.kind === 'red') {
      match.on = 'COLOR';
      if (!redsRemainNow) match.awaitingLastColour = true;
      b.pending = false;
      match.message = 'POT RED +' + pts;
    } else if (respotColour) {
      const lastColour = match.awaitingLastColour && match.redsAtShot === 0;
      match.on = redsRemainNow ? 'RED' : 'COLOR';
      if (lastColour) match.awaitingLastColour = false;
      b.foulPot = false;
      b.mustRespot = true;
      b.pending = true;
      match.message = 'POT ' + (COLOUR_NAME[b.id] || b.id) + ' +' + pts + ' · RESPOT';
    } else {
      b.foulPot = false;
      b.mustRespot = false;
      b.pending = false;
      match.on = 'COLOR';
      match.message = 'POT ' + (COLOUR_NAME[b.id] || b.id) + ' +' + pts;
    }
  } else {
    match.shotFoul = true;
    const onLabel = ballOnLabel(match, balls);
    const pottedName = b.kind === 'red' ? 'RED' : (COLOUR_NAME[b.id] || b.id);
    match.foulWhy = 'Potted ' + pottedName + ' on ' + onLabel;
    if (b.kind === 'red') {
      b.pending = false;
    } else if (b.kind === 'color') {
      b.foulPot = true;
      b.mustRespot = true;
      b.pending = true;
    }
  }
}

export function settleRespots(balls) {
  for (const b of balls) {
    if (b.pending && b.cue && !b.dropping && (b.respawnIn || 0) <= 0) {
      b.pending = false;
      b.live = false;
      b.potted = false;
    }
    if (b.mustRespot && !b.dropping && b.pending) {
      const spot = findRespot(balls, b.id, b);
      b.x = spot.x;
      b.z = spot.z;
      b.y = R;
      b.live = true;
      b.potted = false;
      b.dropping = false;
      b.pending = false;
      b.mustRespot = false;
      b.foulPot = false;
      b.vx = 0; b.vz = 0;
      b.immune = 0.12;
    }
  }
}

export function settleFoulMarks(match, balls) {
  if (!match.shotFoul) return;
  const first = match.firstHit ? balls.find((b) => b.id === match.firstHit) : null;
  let why = match.foulWhy || '';
  if (!why) {
    if (!first) why = 'Miss';
    else if (match.on === 'RED' && first.kind !== 'red') why = 'Hit ' + (COLOUR_NAME[first.id] || first.id) + ' on Red';
    else if (anyColourOn(match, balls) && first.kind === 'red') why = 'Hit Red on Colour';
    else if (!redsRemain(balls) && !match.awaitingLastColour && first.kind === 'color') {
      const n = nextColor(balls);
      why = n && first.id !== n.id ? ('Hit ' + (COLOUR_NAME[first.id] || first.id) + ' on ' + COLOUR_NAME[n.id]) : 'Foul';
    } else why = 'Foul';
  }
  const illegalPot = (match.shotPotted || []).find((p) => !p.legal);
  const pts = foulTariff({
    ballOn: ballOnValue(match, balls),
    struck: first ? first.value : 0,
    potted: illegalPot ? illegalPot.value : (why === 'In-off' ? ballOnValue(match, balls) : 0),
  });
  if (match.mode !== 'practice') {
    if (match.turn === 'PLAYER') match.oppScore += pts;
    else match.score += pts;
  }
  const toast = 'FOUL +' + pts + ' · ' + String(why).toUpperCase();
  logMark(match, toast);
  match.message = toast;
  if (match.turn === 'PLAYER') match.breakScore = 0;
  else match.oppBreak = 0;
}

export function evaluateTurn(match, balls) {
  if (match.firstHit == null && !match.shotFoul) {
    match.shotFoul = true;
    match.foulWhy = match.foulWhy || 'Miss';
  } else if (match.firstHit) {
    const first = balls.find((b) => b.id === match.firstHit);
    if (first && !isLegal(match, balls, first) && !match.shotFoul) {
      match.shotFoul = true;
    }
  }
  if (match.shotFoul) settleFoulMarks(match, balls);
  const keep = match.shotLegal && !match.shotFoul;
  if (!keep) {
    match.on = redsRemain(balls) ? 'RED' : 'COLOR';
    if (match.mode === 'practice') match.breakScore = 0;
  }
  match.shotLive = false;
  if (match.mode === 'cpu' || match.mode === 'pass') {
    if (!keep) {
      match.turn = match.turn === 'PLAYER' ? 'OPP' : 'PLAYER';
      if (match.turn === 'PLAYER') match.oppBreak = 0;
      else match.breakScore = 0;
      match.message = match.turn === 'PLAYER' ? 'YOUR TURN' : (match.mode === 'cpu' ? 'CPU TURN' : 'P2 TURN');
      if (match.mode === 'cpu' && match.turn === 'OPP') {
        match.cpuPhase = 'think';
        match.cpuT = 0.55;
      } else {
        match.cpuPhase = 'idle';
      }
    } else if (match.mode === 'cpu' && match.turn === 'OPP') {
      match.cpuPhase = 'think';
      match.cpuT = 0.45;
    }
  }
  if (match.needPlace) match.placing = true;
  checkClearance(match, balls);
  return keep;
}

export function checkClearance(match, balls) {
  const liveObj = balls.some((b) => !b.cue && (b.live || b.dropping || b.pending || b.mustRespot));
  if (liveObj || match.shotLive) return;
  match.frameOver = true;
  if (match.score > match.oppScore) {
    match.framesP += 1;
    match.winner = 'PLAYER';
    match.message = 'FRAME · PLAYER ' + match.score + '–' + match.oppScore;
  } else if (match.oppScore > match.score) {
    match.framesO += 1;
    match.winner = 'OPP';
    match.message = 'FRAME · OPPONENT ' + match.oppScore + '–' + match.score;
  } else {
    match.message = 'FRAME TIED ' + match.score + '–' + match.oppScore;
  }
  logMark(match, match.message);
}

export function resetFrame(match) {
  match.score = 0;
  match.oppScore = 0;
  match.breakScore = 0;
  match.oppBreak = 0;
  match.frameOver = false;
  match.placing = false;
  match.needPlace = true;
  match.on = 'RED';
  match.turn = 'PLAYER';
  match.shotLive = false;
  match.shotLegal = false;
  match.shotFoul = false;
  match.firstHit = null;
  match.foulWhy = '';
  match.shotPotted = [];
  match.redsAtShot = 15;
  match.awaitingLastColour = false;
  match.cpuPhase = 'idle';
  match.winner = '';
  match.message = '';
  match.log = ['Frame ready — place white in the D'];
}

export function cueBall(balls) {
  return balls.find((b) => b.cue && b.live);
}

export function cueBallAny(balls) {
  return balls.find((b) => b.cue);
}
