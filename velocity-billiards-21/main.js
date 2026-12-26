import * as THREE from 'three';

const canvas = document.getElementById('c');
const play = (window.__PLAY = { ready: false, err: '', three: '' });

const TABLE_W = 5.05;
const TABLE_L = 10.10;
const R = 0.118;
const R0 = 0.152;
const RS = R / R0;
const HALF_W = TABLE_W / 2;
const HALF_L = TABLE_L / 2;
const BAULK_Z = HALF_L - TABLE_L / 5;
const D_R = TABLE_W * (292 / 1778);
const RAIL_INSET = 0.048 * RS;
const CUSHION_CENTER = 0.055 * RS;
const CUSHION_THICK = 0.11 * RS;
const CUSHION_NOSE_R = 0.03 * RS;
const CUSHION_NOSE_SHIFT = 0.42;
const CUSHION_INNER_INSET = CUSHION_CENTER + CUSHION_THICK * CUSHION_NOSE_SHIFT + CUSHION_NOSE_R;
const CUSHION_BODY_H = 0.092 * RS;
const CUSHION_BODY_Y = 0.118 * RS;
const CUSHION_NOSE_Y = R;
const BALL_MASS = 1.18;
const COLOR_ORDER = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'];
const COLOUR_VALUE = { yellow: 2, green: 3, brown: 4, blue: 5, pink: 6, black: 7 };
const COLOUR_NAME = { yellow: 'YELLOW', green: 'GREEN', brown: 'BROWN', blue: 'BLUE', pink: 'PINK', black: 'BLACK' };

const G = 9.81;
// Denser championship balls: rolling deceleration 0.54 m/s² so smaller
// heavier balls carry crisp weight; sliding bite stays 2.40 m/s².
const A_ROLL = 0.54;
const A_SLIDE = 2.40;
const MU_SLIDE = A_SLIDE / G;
const MU_ROLL = A_ROLL / G;
const SLIP_EPS = 0.028;
const STOP_SPEED = 0.018;
const E_BALL = 0.965;
const E_RAIL = 0.83;
const V_MIN = 0.8;
const V_MAX = 16.5;
const POWER_EXP = 1.85;
const STRIKE_MS = 118;
const FOLLOW_MS = 92;
const CUE_PITCH = 0;
const SPIN_RIM = 0.72;
const ELEV_MIN = 0.12;
const ELEV_MAX = 1.38;
const CAM_HORIZ_MIN = 0.45;
const CUE_DIST = 7.15;
const CUE_ELEV = 53.8 * Math.PI / 180;
const CUE_LOOK_AHEAD = 1.54;
const CUE_DIST_LANDSCAPE = 7.05;
const CUE_ELEV_LANDSCAPE = 54.4 * Math.PI / 180;
const CUE_LOOK_AHEAD_LANDSCAPE = 1.68;
const CUE_LOOK_Y = 0.02;
const CUE_FOV_PORTRAIT = 58;
const CUE_FOV_LANDSCAPE = 52;
const CUE_LEN = 2.04;
const CUE_PITCH_MIN = 0.045;
const CUE_PITCH_RAIL_MAX = 0.24;
const CUE_PITCH_MAX = 0.34;
const RAIL_TOP_Y = 0.295 * RS;
const RAIL_OUTER = 0.42;
const CUE_SHAFT_CLEAR = 0.025 * RS;
const SPIN_DIST = 0.92;
const SPIN_ELEV = 0;
const SPIN_SNAP = 0.045;
const CUE_TIP_R = 0.018 * RS;
const CUE_FERRULE_R = 0.018 * RS;
const CUE_SHAFT_TIP_R = 0.018 * RS;
const CUE_SHAFT_BUTT_R = 0.046 * RS;
const CUE_SPLICE_R = 0.050 * RS;
const CUE_BUTT_R = 0.062 * RS;
const TOP_ELEV = 80 * Math.PI / 180;
const SHOT_ELEV = 72 * Math.PI / 180;
const FOLLOW_MOVE = 0.05;
const SHOT_CAM_SEC = 0.22;
const AIM_Y = R;
const RIBBON_Y = 0.0068;
const CAM_Y_MIN = 2.2;
const FLOOR_Y = -1.24;
const CAM_DT_MAX = 0.05;
const POCKET_CAM_NEAR = 0.55;

const CLOTHS = {
  emerald: {
    name: 'Emerald', cloth: '#117a3b', dark: '#0a4e26', nap: '#7fe078', cushion: 0x128044,
    sheen: 0.48, iridescence: 0.12, iridescenceIOR: 1.22, wood: 0x6e2c16, woodDark: 0x3d1508,
  },
  sapphire: {
    name: 'Sapphire', cloth: '#1a4f78', dark: '#0e314c', nap: '#9ee0ea', cushion: 0x164868,
    sheen: 0.70, iridescence: 0.52, iridescenceIOR: 1.34, wood: 0x6a4a38, woodDark: 0x2c1c18,
  },
  amethyst: {
    name: 'Amethyst', cloth: '#4a2868', dark: '#2c1642', nap: '#e0c4f0', cushion: 0x3e2258,
    sheen: 0.74, iridescence: 0.58, iridescenceIOR: 1.36, wood: 0x5a3a48, woodDark: 0x2a1824,
  },
  thanksgiving: {
    name: 'Thanksgiving', cloth: '#8a4a22', dark: '#5a2c12', nap: '#f0c878', cushion: 0x7a3e1c,
    sheen: 0.68, iridescence: 0.50, iridescenceIOR: 1.32, wood: 0xa05a32, woodDark: 0x6a3018,
  },
  christmas: {
    name: 'Christmas', cloth: '#0a3f2a', dark: '#06281c', nap: '#e8d48a', cushion: 0x8a1e32,
    sheen: 0.72, iridescence: 0.54, iridescenceIOR: 1.34, wood: 0x6a3424, woodDark: 0x3a1814,
  },
  burgundy: {
    name: 'Burgundy', cloth: '#6a2438', dark: '#431624', nap: '#f0d8b8', cushion: 0x5a1e30,
    sheen: 0.66, iridescence: 0.46, iridescenceIOR: 1.30, wood: 0x7a4030, woodDark: 0x3a1c18,
  },
  obsidian: {
    name: 'Obsidian', cloth: '#242830', dark: '#12151a', nap: '#d0d8ea', cushion: 0x1c2028,
    sheen: 0.64, iridescence: 0.56, iridescenceIOR: 1.38, wood: 0x3a3230, woodDark: 0x1c1816,
  },
};
const CUES = {
  ash: {
    butt: 0x1a120e, splice: 0x1a1410, shaft: 0xe8d2a8, ferrule: 0xd4b072, tip: 0x3a78c4, ring: 0xc4a46a,
    metal: 0.10, rough: 0.18, iridescence: 0.08, iridescenceIOR: 1.3, clearcoat: 0.90,
  },
  pearl: {
    butt: 0xf2e6f4, splice: 0xe8d090, shaft: 0xf4ead8, ferrule: 0xf0d48a, tip: 0x6aa8d8, ring: 0xe8c878,
    metal: 0.22, rough: 0.12, iridescence: 0.86, iridescenceIOR: 1.42, clearcoat: 0.96,
  },
  harvest: {
    butt: 0x8a4a22, splice: 0xd4843a, shaft: 0xd8a060, ferrule: 0xc87838, tip: 0x3a78c4, ring: 0xb86a28,
    metal: 0.28, rough: 0.16, iridescence: 0.62, iridescenceIOR: 1.34, clearcoat: 0.88,
  },
  yuletide: {
    butt: 0x8a1830, splice: 0x1a6a40, shaft: 0xe8d8b0, ferrule: 0xf0d070, tip: 0x2a8a58, ring: 0xf0c85a,
    metal: 0.34, rough: 0.14, iridescence: 0.70, iridescenceIOR: 1.36, clearcoat: 0.94,
  },
  prism: {
    butt: 0x1a4a78, splice: 0x3ec8d0, shaft: 0xb8d8e8, ferrule: 0xd0d8e0, tip: 0x3a78c4, ring: 0xc8d4dc,
    metal: 0.40, rough: 0.12, iridescence: 0.80, iridescenceIOR: 1.40, clearcoat: 0.95,
  },
  obsidianrose: {
    butt: 0x121418, splice: 0xc48478, shaft: 0x2a2428, ferrule: 0xd4a090, tip: 0x8a5060, ring: 0xd4a090,
    metal: 0.48, rough: 0.22, iridescence: 0.64, iridescenceIOR: 1.38, clearcoat: 0.72,
  },
};

let AC = null;
let lastRail = 0;
let clackFlip = 0;
const pairClackAt = new Map();
const AUDIO_URLS = {
  ball_clack: './audio/ball_clack.mp3',
  ball_clack_2: './audio/ball_clack_2.mp3',
  cue_hit: './audio/cue_hit.mp3',
  cushion_thud: './audio/cushion_thud.mp3',
  pocket_drop_1: './audio/pocket_drop_1.mp3',
  pocket_drop_2: './audio/pocket_drop_2.mp3',
  pocket_drop_3: './audio/pocket_drop_3.mp3',
};
const audioBuffers = {};
const audioRaw = {};
let audioLoadPromise = null;
let audioRawPromise = null;
let audioReady = false;
let audioError = '';
let audioUnlocked = false;
let silentUnlockDone = false;
let audioSessionSet = false;
const htmlAudioPool = {};
const htmlAudioIdx = {};

let masterGain = null;
let masterComp = null;
let masterHighpass = null;
let masterHighshelf = null;
let activeVoices = 0;
const MAX_VOICES = 10;
const SAMPLE_COOLDOWN = {
  ball_clack: 0.016,
  ball_clack_2: 0.016,
  cushion_thud: 0.028,
  pocket_drop_1: 0.040,
  pocket_drop_2: 0.040,
  pocket_drop_3: 0.040,
  cue_hit: 0.020,
};
const lastSampleAt = {};
const CLACK_GATE_SEC = 0.028;
let lastAnyClackAt = 0;
const pocketDropLog = [];
let pocketDropCycle = 0;
let lastPocketDropName = '';
let lastPocketDropAt = 0;
let lastPocketDropDelayMs = 0;

function wireMaster(ctx) {
  if (!ctx) return null;
  if (masterGain && masterComp && masterHighpass && masterHighshelf && masterGain.context === ctx) return masterGain;
  masterGain = ctx.createGain();
  masterGain.gain.value = 0.94;
  masterHighpass = ctx.createBiquadFilter();
  masterHighpass.type = 'highpass';
  masterHighpass.frequency.value = 72;
  masterHighpass.Q.value = 0.707;
  masterHighshelf = ctx.createBiquadFilter();
  masterHighshelf.type = 'highshelf';
  masterHighshelf.frequency.value = 7800;
  masterHighshelf.gain.value = -1.6;
  masterComp = ctx.createDynamicsCompressor();
  masterComp.threshold.value = -4;
  masterComp.knee.value = 12;
  masterComp.ratio.value = 4;
  masterComp.attack.value = 0.004;
  masterComp.release.value = 0.10;
  masterGain.connect(masterHighpass);
  masterHighpass.connect(masterHighshelf);
  masterHighshelf.connect(masterComp);
  masterComp.connect(ctx.destination);
  return masterGain;
}
function resetAudioGraph() {
  masterGain = null;
  masterComp = null;
  masterHighpass = null;
  masterHighshelf = null;
  activeVoices = 0;
  audioReady = false;
  audioLoadPromise = null;
  silentUnlockDone = false;
  for (const key of Object.keys(audioBuffers)) delete audioBuffers[key];
}
function setPlaybackSession() {
  try {
    if (typeof navigator !== 'undefined' && 'audioSession' in navigator) {
      navigator.audioSession.type = 'playback';
      audioSessionSet = navigator.audioSession.type === 'playback';
    }
  } catch (err) {}
}
function preloadAudioRaw() {
  if (audioRawPromise) return audioRawPromise;
  audioRawPromise = Promise.all(Object.entries(AUDIO_URLS).map(async ([key, url]) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url + ' ' + res.status);
    audioRaw[key] = await res.arrayBuffer();
    return key;
  })).catch((err) => {
    audioError = String(err && err.message || err);
    audioRawPromise = null;
    throw err;
  });
  return audioRawPromise;
}
function primeHtmlAudio() {
  for (const [key, url] of Object.entries(AUDIO_URLS)) {
    if (htmlAudioPool[key]) continue;
    const pool = [];
    for (let i = 0; i < 3; i++) {
      const el = new Audio(url);
      el.preload = 'auto';
      el.playsInline = true;
      try { el.load(); } catch (err) {}
      pool.push(el);
    }
    htmlAudioPool[key] = pool;
    htmlAudioIdx[key] = 0;
  }
}
function playHtmlSample(name, gain, rate) {
  try {
    primeHtmlAudio();
    const pool = htmlAudioPool[name];
    if (!pool || !pool.length) return false;
    const i = htmlAudioIdx[name] || 0;
    htmlAudioIdx[name] = (i + 1) % pool.length;
    const el = pool[i];
    el.pause();
    el.currentTime = 0;
    el.volume = Math.max(0, Math.min(1, gain == null ? 1 : gain));
    el.playbackRate = rate == null ? 1 : rate;
    const played = el.play();
    if (played && typeof played.catch === 'function') played.catch(() => {});
    return true;
  } catch (err) {
    return false;
  }
}
function playSilentUnlock(ctx) {
  if (!ctx || silentUnlockDone) return;
  try {
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
    silentUnlockDone = true;
  } catch (err) {}
}
function ensureContext() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (AC && AC.state === 'closed') {
    AC = null;
    resetAudioGraph();
  }
  if (!AC) AC = new Ctor();
  wireMaster(AC);
  return AC;
}
function ensureAudio() {
  try {
    const ctx = ensureContext();
    if (!ctx) return null;
    if (ctx.state !== 'running') {
      const resumed = ctx.resume();
      if (resumed && typeof resumed.catch === 'function') resumed.catch(() => {});
    }
    loadRecordedAudio().catch(() => {});
    return ctx;
  } catch (e) {
    AC = null;
    resetAudioGraph();
    return null;
  }
}
function audio() {
  return ensureAudio();
}
function unlockAudio() {
  setPlaybackSession();
  const ctx = ensureAudio();
  if (ctx) {
    if (ctx.state !== 'running') {
      const resumed = ctx.resume();
      if (resumed && typeof resumed.then === 'function') {
        resumed.then(() => {
          playSilentUnlock(ctx);
          if (ctx.state === 'running') audioUnlocked = true;
          loadRecordedAudio().catch(() => {});
        }).catch(() => {});
      }
    }
    playSilentUnlock(ctx);
    if (ctx.state === 'running') audioUnlocked = true;
  }
  primeHtmlAudio();
  loadRecordedAudio().catch(() => {});
}
['pointerdown', 'touchstart', 'touchend', 'click'].forEach((ev) => {
  window.addEventListener(ev, unlockAudio, { capture: true, passive: true });
});
setPlaybackSession();
preloadAudioRaw().catch(() => {});
primeHtmlAudio();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && AC) ensureAudio();
});
window.addEventListener('pageshow', () => { if (AC) ensureAudio(); });

async function loadRecordedAudio() {
  if (audioReady) return audioBuffers;
  if (audioLoadPromise) return audioLoadPromise;
  const ctx = AC || ensureContext();
  if (!ctx) return audioBuffers;
  audioLoadPromise = (async () => {
    await preloadAudioRaw();
    const live = ensureContext();
    if (!live) throw new Error('no AudioContext');
    const entries = await Promise.all(Object.keys(AUDIO_URLS).map(async (key) => {
      const raw = audioRaw[key];
      if (!raw) throw new Error('missing raw ' + key);
      const buf = await live.decodeAudioData(raw.slice(0));
      return [key, buf];
    }));
    for (const [key, buf] of entries) audioBuffers[key] = buf;
    audioReady = true;
    audioError = '';
    return audioBuffers;
  })().catch((err) => {
    audioError = String(err && err.message || err);
    audioLoadPromise = null;
    throw err;
  });
  return audioLoadPromise;
}

function playProcedural(name, gain, rate) {
  const ctx = AC;
  const dest = wireMaster(ctx);
  if (!ctx || !dest) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const pocketish = String(name).indexOf('pocket_drop') === 0;
  const dur = pocketish ? 0.16 : name === 'cushion_thud' ? 0.09 : name === 'cue_hit' ? 0.07 : 0.045;
  const freq = name === 'cue_hit' ? 180 : name === 'cushion_thud' ? 140 : pocketish ? 110 : 420;
  osc.type = name === 'ball_clack' || name === 'ball_clack_2' ? 'triangle' : 'sine';
  osc.frequency.value = freq * (rate == null ? 1 : rate);
  g.gain.setValueAtTime(Math.max(0.0001, gain * 0.55), now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g).connect(dest);
  activeVoices += 1;
  osc.onended = () => {
    activeVoices = Math.max(0, activeVoices - 1);
    try { osc.disconnect(); g.disconnect(); } catch (err) {}
  };
  osc.start(now);
  osc.stop(now + dur);
}
function playSample(name, gain, rate) {
  try {
    const ctx = ensureAudio();
    const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const isClack = name === 'ball_clack' || name === 'ball_clack_2';
    if (isClack && nowMs - lastAnyClackAt < CLACK_GATE_SEC) return;
    const cool = SAMPLE_COOLDOWN[name] == null ? 0.016 : SAMPLE_COOLDOWN[name];
    if (nowMs - (lastSampleAt[name] || 0) < cool) return;
    lastSampleAt[name] = nowMs;
    if (isClack) lastAnyClackAt = nowMs;
    if (!ctx || ctx.state !== 'running' || !audioBuffers[name]) {
      if (ctx && ctx.state !== 'running') {
        const resumed = ctx.resume();
        if (resumed && typeof resumed.catch === 'function') resumed.catch(() => {});
      }
      if (audioBuffers[name] || audioRaw[name] || htmlAudioPool[name]) {
        if (playHtmlSample(name, gain, rate)) return;
      }
      if (!audioRaw[name] && !audioBuffers[name] && ctx) playProcedural(name, gain, rate);
      return;
    }
    if (activeVoices >= MAX_VOICES) return;
    const dest = wireMaster(ctx);
    const src = ctx.createBufferSource();
    src.buffer = audioBuffers[name];
    src.playbackRate.value = rate == null ? 1 : rate;
    const g = ctx.createGain();
    g.gain.value = Math.max(0.0001, gain);
    src.connect(g).connect(dest);
    activeVoices += 1;
    src.onended = () => {
      activeVoices = Math.max(0, activeVoices - 1);
      try { src.disconnect(); g.disconnect(); } catch (err) {}
    };
    src.start();
  } catch (err) {}
}

const hapticLog = [];
let lastHapticClack = 0;
let lastGaugeBand = 0;
function triggerHaptic(kind, intensity) {
  const n = Math.max(0, Math.min(1, intensity == null ? 0.5 : intensity));
  hapticLog.push({ kind, intensity: n, t: performance.now() });
  if (hapticLog.length > 40) hapticLog.shift();
  try {
    const handler = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.haptic;
    if (handler && typeof handler.postMessage === 'function') handler.postMessage({ kind, intensity: n });
  } catch (err) {}
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = kind === 'gaugeTick' ? 8
        : kind === 'ballClack' ? Math.round(6 + n * 10)
        : kind === 'cushionThud' ? Math.round(10 + n * 14)
        : kind === 'pocketDrop' ? Math.round(16 + n * 12)
        : Math.round(12 + n * 22);
      navigator.vibrate(ms);
    }
  } catch (err) {}
}
function gaugeBand(power) {
  const pct = power * 100;
  if (pct >= 99.5) return 100;
  if (pct >= 75) return 75;
  if (pct >= 50) return 50;
  if (pct >= 25) return 25;
  return 0;
}
function maybeGaugeTick(power) {
  if (!state.charging) {
    lastGaugeBand = 0;
    return;
  }
  const band = gaugeBand(power);
  if (band !== lastGaugeBand && band > 0) triggerHaptic('gaugeTick', band / 100);
  lastGaugeBand = band;
}

function clack(closing, a, b) {
  const nowMs = performance.now();
  const pair = a && b ? [a.id, b.id].sort().join('|') : 'any';
  const last = pairClackAt.get(pair) || 0;
  if (nowMs - last < 28) return;
  pairClackAt.set(pair, nowMs);
  const s = Math.min(1, Math.max(0, Math.abs(closing) / 7.6));
  if (nowMs - lastHapticClack >= 16) {
    lastHapticClack = nowMs;
    triggerHaptic('ballClack', s);
  }
  const name = (clackFlip++ % 2 === 0) ? 'ball_clack' : 'ball_clack_2';
  const rate = 0.97 + Math.random() * 0.07;
  playSample(name, 0.22 + 0.56 * s, rate);
}
function cueThock(power) {
  const powerRatio = THREE.MathUtils.clamp(power == null ? 0.5 : power, 0, 1);
  const gain = 0.22 + 0.78 * powerRatio;
  const rate = 0.94 + 0.14 * powerRatio;
  triggerHaptic('cueStrike', powerRatio);
  playSample('cue_hit', gain, rate);
}
function railThump(impactSpeed) {
  const nowMs = performance.now();
  if (nowMs - lastRail < 45) return;
  lastRail = nowMs;
  const speed = Math.abs(impactSpeed || 0);
  const gain = Math.pow(THREE.MathUtils.clamp(speed / 12, 0.08, 1), 1.35);
  const rate = 0.92 + Math.random() * 0.14;
  triggerHaptic('cushionThud', gain);
  playSample('cushion_thud', gain, rate);
}
function pottedCount() {
  return balls.filter((b) => b && b.potted && !b.cue).length;
}
function pocketThud() {
  triggerHaptic('pocketDrop', 0.92);
  const names = ['pocket_drop_1', 'pocket_drop_2', 'pocket_drop_3'];
  const name = names[pocketDropCycle % 3];
  pocketDropCycle += 1;
  lastPocketDropName = name;
  lastPocketDropAt = performance.now();
  pocketDropLog.push({ name, t: lastPocketDropAt, delayMs: lastPocketDropDelayMs, alreadyPotted: pottedCount() });
  if (pocketDropLog.length > 24) pocketDropLog.shift();
  playSample(name, 0.92, 0.98 + Math.random() * 0.04);
  if (pottedCount() > 1) {
    playSample('ball_clack_2', 0.18, 0.92 + Math.random() * 0.06);
  }
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x0a0c10, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = true;
// Three r187 folded PCFSoftShadowMap into PCFShadowMap; keep the soft PCF path with zero console warnings.
renderer.shadowMap.type = THREE.PCFShadowMap;
const MAX_ANISO = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 1);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0c10);
scene.fog = new THREE.Fog(0x0a0c10, 26, 48);
const camera = new THREE.PerspectiveCamera(42, 1, 0.08, 90);
const pocketCam = new THREE.PerspectiveCamera(42, 1, 0.04, 28);
pocketCam.up.set(0, 1, 0);
const pocketRT = new THREE.WebGLRenderTarget(320, 320, {
  samples: 4,
  depthBuffer: true,
});
pocketRT.texture.colorSpace = THREE.SRGBColorSpace;
const pipScene = new THREE.Scene();
const pipCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const pipMat = new THREE.ShaderMaterial({
  uniforms: {
    tMap: { value: pocketRT.texture },
    uOpacity: { value: 0 },
  },
  transparent: true,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: [
    'uniform sampler2D tMap;',
    'uniform float uOpacity;',
    'varying vec2 vUv;',
    'void main(){',
    '  vec2 p = vUv * 2.0 - 1.0;',
    '  float r = length(p);',
    '  if (r > 0.985) discard;',
    '  vec4 c = texture2D(tMap, vUv);',
    '  float edge = smoothstep(0.985, 0.90, r);',
    '  gl_FragColor = vec4(c.rgb, uOpacity * edge);',
    '}',
  ].join('\n'),
});
pipScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pipMat));
const aimPulseMats = [];
let aimPulseTime = 0;

function makeStudioEnv() {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x07080c);
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(32, 18, 32),
    new THREE.MeshStandardMaterial({ color: 0x12141a, roughness: 0.94, metalness: 0.02, side: THREE.BackSide })
  );
  room.position.y = 7;
  env.add(room);
  const woodFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(32, 32),
    new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.84, metalness: 0.04 })
  );
  woodFloor.rotation.x = -Math.PI / 2;
  env.add(woodFloor);
  const timberWall = new THREE.Mesh(
    new THREE.BoxGeometry(18, 6.4, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x4a3224, roughness: 0.78, metalness: 0.04, emissive: 0x2a1a10, emissiveIntensity: 0.18 })
  );
  timberWall.position.set(0, 3.2, -12.4);
  env.add(timberWall);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e4, emissive: 0xfff1d0, emissiveIntensity: 8.2, roughness: 0.22, metalness: 0,
  });
  const canopyA = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 1.7), canopyMat);
  canopyA.position.set(0, 7.8, -2.15);
  env.add(canopyA);
  const canopyB = canopyA.clone();
  canopyB.position.set(0, 7.8, 2.15);
  env.add(canopyB);
  const bounce = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xffd8a0, emissive: 0xffc888, emissiveIntensity: 1.8 })
  );
  bounce.position.set(-7.2, 3.6, 5.4);
  env.add(bounce);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.03, 0.1, 48).texture;
  pmrem.dispose();
  return tex;
}
scene.environment = makeStudioEnv();

scene.add(new THREE.HemisphereLight(0xfff4e4, 0x145c30, 0.38));
const key = new THREE.SpotLight(0xffe0b8, 14.2, 36, 0.66, 0.46, 1.08);
key.position.set(0.12, 9.6, 0.28);
key.target.position.set(0, 0, 0);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 3.2;
key.shadow.camera.far = 16.5;
key.shadow.camera.fov = 52;
key.shadow.camera.updateProjectionMatrix();
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.015;
scene.add(key);
scene.add(key.target);
const fill = new THREE.DirectionalLight(0xffd2a0, 0.62);
fill.position.set(-4.6, 4.8, 5.2);
scene.add(fill);
const railWarm = new THREE.DirectionalLight(0xffc090, 0.42);
railWarm.position.set(3.8, 2.2, 2.4);
scene.add(railWarm);
const rim = new THREE.DirectionalLight(0xffc888, 0.50);
rim.position.set(4.4, 3.6, -5.6);
scene.add(rim);
const woodFill = new THREE.DirectionalLight(0xffb878, 0.36);
woodFill.position.set(-3.6, 1.9, 2.2);
scene.add(woodFill);
const legFill = new THREE.PointLight(0xffd2a4, 6.2, 22, 1.15);
legFill.position.set(0, -0.82, 0.2);
scene.add(legFill);
const legFillL = new THREE.PointLight(0xffc090, 4.4, 12, 1.2);
legFillL.position.set(-2.6, -0.92, 4.8);
scene.add(legFillL);
const legFillR = new THREE.PointLight(0xffc090, 4.4, 12, 1.2);
legFillR.position.set(2.6, -0.92, 4.8);
scene.add(legFillR);
const legFillFarL = new THREE.PointLight(0xffc090, 3.6, 12, 1.2);
legFillFarL.position.set(-2.6, -0.92, -4.8);
scene.add(legFillFarL);
const legFillFarR = new THREE.PointLight(0xffc090, 3.6, 12, 1.2);
legFillFarR.position.set(2.6, -0.92, -4.8);
scene.add(legFillFarR);
const softboxA = new THREE.SpotLight(0xfff6ea, 6.4, 22, 0.72, 0.55, 1.2);
softboxA.position.set(-1.6, 8.4, -1.8);
softboxA.target.position.set(0, 0, 0);
scene.add(softboxA);
scene.add(softboxA.target);
const softboxB = new THREE.SpotLight(0xfff1dc, 5.8, 22, 0.72, 0.55, 1.2);
softboxB.position.set(1.7, 8.3, 1.9);
softboxB.target.position.set(0, 0, 0);
scene.add(softboxB);
scene.add(softboxB.target);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(18, 48),
  new THREE.MeshStandardMaterial({ color: 0x4a1c28, roughness: 0.86, metalness: 0.04 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = FLOOR_Y;
floor.receiveShadow = true;
scene.add(floor);
const hardwood = new THREE.Mesh(
  new THREE.RingGeometry(7.6, 18, 48),
  new THREE.MeshStandardMaterial({ color: 0x3a2216, roughness: 0.62, metalness: 0.06 })
);
hardwood.rotation.x = -Math.PI / 2;
hardwood.position.y = -1.238;
hardwood.receiveShadow = true;
scene.add(hardwood);
const floorAO = new THREE.Mesh(
  new THREE.CircleGeometry(7.4, 40),
  new THREE.MeshBasicMaterial({ color: 0x1a0c10, transparent: true, opacity: 0.22, depthWrite: false })
);
floorAO.rotation.x = -Math.PI / 2;
floorAO.position.y = -1.235;
scene.add(floorAO);

const clothMaps = { color: null, bump: null, rough: null };
function paintCloth(styleId) {
  const pal = CLOTHS[styleId] || CLOTHS.emerald;
  const w = 1024;
  const h = 2048;
  const colorC = document.createElement('canvas');
  colorC.width = w; colorC.height = h;
  const g = colorC.getContext('2d');
  g.fillStyle = pal.cloth;
  g.fillRect(0, 0, w, h);
  if (styleId === 'emerald' || !styleId) {
    const pool = g.createRadialGradient(w * 0.5, h * 0.46, 40, w * 0.5, h * 0.5, h * 0.62);
    pool.addColorStop(0, 'rgba(46, 150, 78, 0.16)');
    pool.addColorStop(0.34, 'rgba(18, 110, 52, 0.08)');
    pool.addColorStop(0.70, 'rgba(13, 106, 50, 0.04)');
    pool.addColorStop(1, 'rgba(6, 42, 22, 0.28)');
    g.fillStyle = pool;
    g.fillRect(0, 0, w, h);
    const napGlow = g.createLinearGradient(0, 0, w, h);
    napGlow.addColorStop(0, 'rgba(127, 224, 120, 0.08)');
    napGlow.addColorStop(0.5, 'rgba(232, 255, 214, 0.04)');
    napGlow.addColorStop(1, 'rgba(10, 64, 32, 0.10)');
    g.fillStyle = napGlow;
    g.fillRect(0, 0, w, h);
  }
  for (let y = 0; y < h; y += 1) {
    g.strokeStyle = y % 2 === 0 ? 'rgba(210,255,214,0.034)' : 'rgba(0,40,18,0.046)';
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y + 0.18);
    g.stroke();
  }
  for (let x = 0; x < w; x += 2) {
    g.strokeStyle = x % 4 === 0 ? 'rgba(180,255,190,0.022)' : 'rgba(0,36,16,0.034)';
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 0.16, h);
    g.stroke();
  }
  for (let i = 0; i < 18000; i++) {
    const v = Math.random();
    g.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.045)';
    g.fillRect(Math.random() * w, Math.random() * h, 1.1, 1.8);
  }
  const nap = g.createLinearGradient(0, 0, 0, h);
  nap.addColorStop(0, 'rgba(255,255,255,0.05)');
  nap.addColorStop(0.5, 'rgba(0,0,0,0)');
  nap.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = nap;
  g.fillRect(0, 0, w, h);

  const toXY = (x, z) => [((x + HALF_W) / TABLE_W) * w, ((z + HALF_L) / TABLE_L) * h];
  g.strokeStyle = 'rgba(248, 244, 230, 0.98)';
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  const [bx0, bz] = toXY(-HALF_W + 0.04, BAULK_Z);
  const [bx1] = toXY(HALF_W - 0.04, BAULK_Z);
  g.beginPath();
  g.moveTo(bx0, bz);
  g.lineTo(bx1, bz);
  g.stroke();
  const [dx, dz] = toXY(0, BAULK_Z);
  const dPx = (D_R / TABLE_W) * w;
  g.beginPath();
  g.arc(dx, dz, dPx, 0, Math.PI, false);
  g.stroke();
  const spots = [
    [0, BAULK_Z], [D_R, BAULK_Z], [-D_R, BAULK_Z], [0, 0],
    [0, -HALF_L / 2], [0, -HALF_L + TABLE_L * (324 / 3569)],
  ];
  g.fillStyle = 'rgba(236, 226, 196, 0.9)';
  spots.forEach(([x, z]) => {
    const [sx, sy] = toXY(x, z);
    g.beginPath();
    g.arc(sx, sy, 4.2, 0, Math.PI * 2);
    g.fill();
  });
  if (typeof pockets !== 'undefined') {
    g.globalCompositeOperation = 'destination-out';
    pockets.forEach((p) => {
      const [sx, sy] = toXY(p.x, p.z);
      const rx = ((p.wellR + 0.014) / TABLE_W) * w;
      const ry = ((p.wellR + 0.014) / TABLE_L) * h;
      g.beginPath();
      g.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    });
    g.globalCompositeOperation = 'source-over';
  }

  const bumpC = document.createElement('canvas');
  bumpC.width = 1024; bumpC.height = 1024;
  const bg = bumpC.getContext('2d');
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < 1024; y++) {
    const shade = 112 + ((y * 17) % 22);
    bg.fillStyle = `rgb(${shade},${shade},${shade})`;
    bg.fillRect(0, y, 1024, 1);
  }
  for (let x = 0; x < 1024; x += 1) {
    const weave = 96 + ((x * 11) % 28);
    bg.fillStyle = `rgba(${weave},${weave},${weave},0.38)`;
    bg.fillRect(x, 0, 1, 1024);
  }
  for (let i = 0; i < 14000; i++) {
    const v = 90 + Math.random() * 70;
    bg.fillStyle = `rgba(${v},${v},${v},0.28)`;
    bg.fillRect(Math.random() * 1024, Math.random() * 1024, 1.2, 2.1);
  }

  const roughC = document.createElement('canvas');
  roughC.width = 1024; roughC.height = 1024;
  const rg = roughC.getContext('2d');
  rg.fillStyle = '#c8c8c8';
  rg.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 9000; i++) {
    const v = 170 + Math.random() * 50;
    rg.fillStyle = `rgb(${v},${v},${v})`;
    rg.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
  }

  const color = new THREE.CanvasTexture(colorC);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = MAX_ANISO;
  color.wrapS = color.wrapT = THREE.ClampToEdgeWrapping;
  const bump = new THREE.CanvasTexture(bumpC);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 6);
  bump.anisotropy = MAX_ANISO;
  const rough = new THREE.CanvasTexture(roughC);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  rough.repeat.set(3, 6);
  rough.anisotropy = MAX_ANISO;
  return { color, bump, rough };
}
function woodTexture(base, grain) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < 1024; y++) {
    const wobble = Math.sin(y * 0.055) * 18 + Math.sin(y * 0.019) * 28 + Math.sin(y * 0.007) * 36;
    g.strokeStyle = grain;
    g.globalAlpha = 0.18 + ((y * 7) % 9) * 0.02;
    g.lineWidth = 1.15;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(280, y + wobble * 0.08, 640, y - wobble * 0.06, 1024, y + wobble * 0.04);
    g.stroke();
  }
  for (let i = 0; i < 18; i++) {
    const cx = (i * 173) % 1024;
    const cy = (i * 311) % 1024;
    const grd = g.createRadialGradient(cx, cy, 4, cx, cy, 70 + (i % 5) * 12);
    grd.addColorStop(0, 'rgba(168, 78, 36, 0.28)');
    grd.addColorStop(0.45, 'rgba(90, 32, 14, 0.16)');
    grd.addColorStop(1, 'rgba(40, 12, 6, 0)');
    g.globalAlpha = 1;
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(cx, cy, 78, 46, (i * 0.4), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.4, 2.6);
  tex.anisotropy = MAX_ANISO;
  return tex;
}
function ashGrainTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#e8d2a8';
  g.fillRect(0, 0, 256, 1024);
  for (let x = 0; x < 256; x++) {
    const wobble = Math.sin(x * 0.21) * 8 + Math.sin(x * 0.07) * 14;
    g.strokeStyle = 'rgba(120, 82, 42, 0.28)';
    g.globalAlpha = 0.18 + ((x * 5) % 7) * 0.03;
    g.beginPath();
    g.moveTo(x, 0);
    g.bezierCurveTo(x + wobble * 0.04, 340, x - wobble * 0.03, 680, x + wobble * 0.02, 1024);
    g.stroke();
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = MAX_ANISO;
  return tex;
}
function cueBallTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f4efe4';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = 'rgba(180, 168, 140, 0.28)';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(128, 64, 118, 18, 0, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#c23b3b';
  g.beginPath();
  g.arc(168, 52, 5.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(90, 160, 210, 0.55)';
  g.beginPath();
  g.arc(92, 70, 2.2, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const woodMap = woodTexture('#6e2c16', 'rgba(61, 21, 8, 0.82)');
const wood = new THREE.MeshPhysicalMaterial({
  map: woodMap, color: 0x6e2c16, roughness: 0.32, metalness: 0.05,
  clearcoat: 0.78, clearcoatRoughness: 0.16, envMapIntensity: 0.48,
});
const woodDark = new THREE.MeshPhysicalMaterial({
  map: woodMap, color: 0x3d1508, roughness: 0.38, metalness: 0.04,
  clearcoat: 0.48, clearcoatRoughness: 0.24,
});
const legWood = new THREE.MeshPhysicalMaterial({
  map: woodMap, color: 0x8a4528, roughness: 0.34, metalness: 0.04,
  clearcoat: 0.62, clearcoatRoughness: 0.18, envMapIntensity: 0.72,
});
const railMat = new THREE.MeshPhysicalMaterial({
  map: woodMap, color: 0x6e2c16, roughness: 0.46, metalness: 0.03,
  clearcoat: 0.28, clearcoatRoughness: 0.34, envMapIntensity: 0.28,
});
const railCapMat = railMat;
const brassMat = new THREE.MeshPhysicalMaterial({
  color: 0xd8b56a, metalness: 1.0, roughness: 0.22, envMapIntensity: 1.48,
  clearcoat: 0.42, clearcoatRoughness: 0.16,
});
const brassLitMat = new THREE.MeshPhysicalMaterial({
  color: 0xffe2a8, metalness: 0.92, roughness: 0.22, emissive: 0xffc56a, emissiveIntensity: 0.35,
});
const leatherMat = new THREE.MeshStandardMaterial({ color: 0x1a100c, roughness: 0.82, metalness: 0.03 });
const cream = new THREE.MeshBasicMaterial({ color: 0xead9b4 });

const clothMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff, roughness: 0.82, metalness: 0.0, sheen: 0.48, sheenRoughness: 0.58,
  sheenColor: new THREE.Color(0x7fe078), envMapIntensity: 0.32,
  iridescence: 0.16, iridescenceIOR: 1.22, iridescenceThicknessMinimum: 140, iridescenceThicknessMaximum: 420,
  transparent: true, alphaTest: 0.42,
});
const cushionMat = new THREE.MeshPhysicalMaterial({
  color: 0x128044, roughness: 0.62, metalness: 0.04, sheen: 0.58, sheenColor: new THREE.Color(0x7fe078),
  iridescence: 0.16, iridescenceIOR: 1.22, iridescenceThicknessMinimum: 120, iridescenceThicknessMaximum: 380,
});

function applyClothMaps(styleId) {
  const maps = paintCloth(styleId);
  if (clothMaps.color) clothMaps.color.dispose();
  if (clothMaps.bump) clothMaps.bump.dispose();
  if (clothMaps.rough) clothMaps.rough.dispose();
  clothMaps.color = maps.color;
  clothMaps.bump = maps.bump;
  clothMaps.rough = maps.rough;
  clothMat.map = maps.color;
  clothMat.bumpMap = maps.bump;
  clothMat.bumpScale = 0.018;
  clothMat.roughnessMap = maps.rough;
  clothMat.needsUpdate = true;
  const pal = CLOTHS[styleId] || CLOTHS.emerald;
  cushionMat.color.set(pal.cushion);
  cushionMat.sheenColor.set(pal.nap);
  cushionMat.iridescence = Math.min(0.72, (pal.iridescence || 0.38) + 0.08);
  cushionMat.iridescenceIOR = pal.iridescenceIOR || 1.28;
  clothMat.sheen = pal.sheen == null ? 0.62 : pal.sheen;
  clothMat.sheenColor.set(pal.nap);
  clothMat.iridescence = pal.iridescence == null ? 0.38 : pal.iridescence;
  clothMat.iridescenceIOR = pal.iridescenceIOR || 1.28;
  clothMat.envMapIntensity = 0.38 + clothMat.iridescence * 0.22;
  clothMat.transparent = true;
  clothMat.alphaTest = 0.42;
  clothMat.needsUpdate = true;
  cushionMat.needsUpdate = true;
  wood.color.setHex(pal.wood == null ? 0x8a5a3c : pal.wood);
  woodDark.color.setHex(pal.woodDark == null ? 0x3a2218 : pal.woodDark);
  railMat.color.setHex(pal.wood == null ? 0x6e2c16 : pal.wood);
  railMat.needsUpdate = true;
  wood.iridescence = styleId === 'thanksgiving' || styleId === 'christmas' ? 0.22 : 0.08;
  woodDark.iridescence = wood.iridescence;
}

const CORNER_GAP = 0.46 * RS;
const MIDDLE_GAP = 0.34 * RS;
const wellMat = new THREE.MeshBasicMaterial({ color: 0x020101, side: THREE.DoubleSide });
const stitchMat = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.7, metalness: 0.04 });
const pocketBrass = brassMat.clone();
pocketBrass.color.setHex(0xd8b25a);
pocketBrass.roughness = 0.18;
pocketBrass.metalness = 0.90;
pocketBrass.envMapIntensity = 1.62;
pocketBrass.clearcoat = 0.38;
pocketBrass.clearcoatRoughness = 0.12;

const APRON_W = TABLE_W + 0.80;
const APRON_L = TABLE_L + 0.80;
const APRON_H = 0.58;
const APRON_Y = -0.36;
const APRON_BOTTOM = APRON_Y - APRON_H * 0.5;
const apron = new THREE.Mesh(new THREE.BoxGeometry(APRON_W, APRON_H, APRON_L), wood);
apron.position.y = APRON_Y;
apron.castShadow = true;
apron.receiveShadow = true;
scene.add(apron);
const skirt = new THREE.Mesh(new THREE.BoxGeometry(APRON_W - 0.04, 0.12, APRON_L - 0.04), woodDark);
skirt.position.y = APRON_BOTTOM - 0.04;
skirt.castShadow = true;
skirt.receiveShadow = true;
scene.add(skirt);
function addApronPanel(x, z, sx, sz) {
  const panel = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.34, sz), legWood);
  panel.position.set(x, APRON_BOTTOM - 0.20, z);
  panel.castShadow = true;
  panel.receiveShadow = true;
  scene.add(panel);
}
addApronPanel(0, -(APRON_L * 0.5 - 0.05), APRON_W - 0.10, 0.08);
addApronPanel(0, APRON_L * 0.5 - 0.05, APRON_W - 0.10, 0.08);
addApronPanel(-(APRON_W * 0.5 - 0.05), 0, 0.08, APRON_L - 0.10);
addApronPanel(APRON_W * 0.5 - 0.05, 0, 0.08, APRON_L - 0.10);
const underframe = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W + 0.28, 0.10, TABLE_L + 0.28), woodDark);
underframe.position.y = -0.14;
underframe.castShadow = true;
underframe.receiveShadow = true;
scene.add(underframe);
const tableLegs = [];
const brassFootMat = new THREE.MeshPhysicalMaterial({
  color: 0xd4b06a, metalness: 0.94, roughness: 0.24, envMapIntensity: 1.4,
  clearcoat: 0.3, clearcoatRoughness: 0.18,
});
const footShadowMat = new THREE.MeshBasicMaterial({
  color: 0x12080a, transparent: true, opacity: 0.46, depthWrite: false,
});
const LEG_DROP = APRON_BOTTOM - FLOOR_Y;
function makeTurnedLeg() {
  const drop = LEG_DROP;
  const profile = [
    new THREE.Vector2(0.00, 0.00),
    new THREE.Vector2(0.162, 0.00),
    new THREE.Vector2(0.178, -0.028),
    new THREE.Vector2(0.136, -drop * 0.12),
    new THREE.Vector2(0.108, -drop * 0.22),
    new THREE.Vector2(0.148, -drop * 0.34),
    new THREE.Vector2(0.104, -drop * 0.46),
    new THREE.Vector2(0.094, -drop * 0.62),
    new THREE.Vector2(0.124, -drop * 0.74),
    new THREE.Vector2(0.106, -drop * 0.84),
    new THREE.Vector2(0.150, -drop * 0.93),
    new THREE.Vector2(0.168, -drop + 0.046),
    new THREE.Vector2(0.00, -drop + 0.046),
  ];
  const leg = new THREE.Mesh(new THREE.LatheGeometry(profile, 28), legWood);
  leg.castShadow = true;
  leg.receiveShadow = true;
  const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.100, 0.100, drop * 0.30, 10, 1, true), woodDark);
  flute.position.y = -drop * 0.54;
  flute.castShadow = true;
  const cupH = 0.046;
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.188, cupH, 24), brassFootMat);
  cup.position.y = -drop + cupH * 0.5;
  cup.castShadow = true;
  cup.receiveShadow = true;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), footShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -drop + 0.003;
  const group = new THREE.Group();
  group.add(leg, flute, cup, shadow);
  group.userData.tableLeg = true;
  return group;
}
function addCornerBlock(x, z) {
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.16, 0.40), legWood);
  block.position.set(x, APRON_BOTTOM - 0.02, z);
  block.castShadow = true;
  block.receiveShadow = true;
  scene.add(block);
}
function addTableLeg(x, z) {
  addCornerBlock(x, z);
  const leg = makeTurnedLeg();
  leg.position.set(x, APRON_BOTTOM, z);
  scene.add(leg);
  tableLegs.push(leg);
}
const LEG_X = HALF_W + 0.16;
const LEG_Z = HALF_L + 0.16;
addTableLeg(-LEG_X, -LEG_Z);
addTableLeg(LEG_X, -LEG_Z);
addTableLeg(-LEG_X, LEG_Z);
addTableLeg(LEG_X, LEG_Z);
addTableLeg(-LEG_X, 0);
addTableLeg(LEG_X, 0);
function addStretcher(x, z, sx, sz) {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.055, sz), legWood);
  bar.position.set(x, FLOOR_Y + 0.16, z);
  bar.castShadow = true;
  bar.receiveShadow = true;
  scene.add(bar);
}
addStretcher(-LEG_X, 0, 0.07, LEG_Z * 2);
addStretcher(LEG_X, 0, 0.07, LEG_Z * 2);
addStretcher(0, -LEG_Z, LEG_X * 2, 0.07);
addStretcher(0, LEG_Z, LEG_X * 2, 0.07);
const slate = new THREE.Mesh(
  new THREE.BoxGeometry(TABLE_W + 0.1, 0.12, TABLE_L + 0.1),
  new THREE.MeshStandardMaterial({ color: 0x241810, roughness: 0.8, metalness: 0.05 })
);
slate.position.y = -0.06;
scene.add(slate);

const pockets = [
  { x: -HALF_W, z: -HALF_L, jaw: 0.54 * RS, drop: 0.255 * RS, corner: true, wellR: 0.228 * RS },
  { x: HALF_W, z: -HALF_L, jaw: 0.54 * RS, drop: 0.255 * RS, corner: true, wellR: 0.228 * RS },
  { x: -HALF_W, z: HALF_L, jaw: 0.54 * RS, drop: 0.255 * RS, corner: true, wellR: 0.228 * RS },
  { x: HALF_W, z: HALF_L, jaw: 0.54 * RS, drop: 0.255 * RS, corner: true, wellR: 0.228 * RS },
  { x: -HALF_W, z: 0, jaw: 0.40 * RS, drop: 0.198 * RS, corner: false, wellR: 0.188 * RS },
  { x: HALF_W, z: 0, jaw: 0.40 * RS, drop: 0.198 * RS, corner: false, wellR: 0.188 * RS },
];

const cloth = new THREE.Mesh(new THREE.PlaneGeometry(TABLE_W, TABLE_L), clothMat);
cloth.rotation.x = -Math.PI / 2;
cloth.position.y = 0.004;
cloth.receiveShadow = true;
scene.add(cloth);

function addBrassSight(x, y, z, yaw) {
  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.028, 0),
    pocketBrass
  );
  diamond.scale.set(1.15, 0.28, 0.72);
  diamond.position.set(x, y, z);
  diamond.rotation.y = yaw;
  diamond.castShadow = true;
  scene.add(diamond);
}
function addWoodSeg(x, z, sx, sz) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.22 * RS, sz), railMat);
  rail.position.set(x, 0.15 * RS, z);
  rail.castShadow = true;
  rail.receiveShadow = true;
  scene.add(rail);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.98, 0.03 * RS, sz * 0.98), railCapMat);
  cap.position.set(x, 0.28 * RS, z);
  cap.castShadow = true;
  scene.add(cap);
  const alongX = sx >= sz;
  const len = alongX ? sx : sz;
  const count = Math.max(2, Math.round(len / 0.72));
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count - 0.5;
    if (alongX) addBrassSight(x + t * sx * 0.86, 0.302 * RS, z, 0);
    else addBrassSight(x, 0.302 * RS, z + t * sz * 0.86, Math.PI / 2);
  }
  const bevel = new THREE.Mesh(
    new THREE.BoxGeometry(alongX ? sx * 0.96 : sx * 0.42, 0.018 * RS, alongX ? sz * 0.42 : sz * 0.96),
    woodDark
  );
  if (alongX) bevel.position.set(x, 0.255 * RS, z + (z > 0 ? -sz * 0.28 : sz * 0.28));
  else bevel.position.set(x + (x > 0 ? -sx * 0.28 : sx * 0.28), 0.255 * RS, z);
  scene.add(bevel);
  return rail;
}
function addCushionSeg(x, z, sx, sz) {
  const cush = new THREE.Mesh(new THREE.BoxGeometry(sx, CUSHION_BODY_H, sz), cushionMat);
  cush.position.set(x, CUSHION_BODY_Y, z);
  cush.castShadow = true;
  cush.receiveShadow = true;
  scene.add(cush);
  const alongX = sx >= sz;
  const noseLen = Math.max(0.08, (alongX ? sx : sz) - 0.02);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(CUSHION_NOSE_R, CUSHION_NOSE_R, noseLen, 12), cushionMat);
  if (alongX) nose.rotation.z = Math.PI / 2;
  else nose.rotation.x = Math.PI / 2;
  if (alongX) {
    nose.position.set(x, CUSHION_NOSE_Y, z + (z > 0 ? -sz * CUSHION_NOSE_SHIFT : sz * CUSHION_NOSE_SHIFT));
  } else {
    nose.position.set(x + (x > 0 ? -sx * CUSHION_NOSE_SHIFT : sx * CUSHION_NOSE_SHIFT), CUSHION_NOSE_Y, z);
  }
  scene.add(nose);
  return cush;
}

const longSpan = HALF_L - CORNER_GAP - MIDDLE_GAP;
const longMid = (CORNER_GAP + HALF_L - MIDDLE_GAP) * 0.5;
const endSpan = TABLE_W - CORNER_GAP * 2;
addWoodSeg(0, -HALF_L - 0.22, endSpan + 0.08, 0.36);
addWoodSeg(0, HALF_L + 0.22, endSpan + 0.08, 0.36);
addWoodSeg(-HALF_W - 0.22, -longMid, 0.36, longSpan);
addWoodSeg(-HALF_W - 0.22, longMid, 0.36, longSpan);
addWoodSeg(HALF_W + 0.22, -longMid, 0.36, longSpan);
addWoodSeg(HALF_W + 0.22, longMid, 0.36, longSpan);

addCushionSeg(0, -HALF_L + CUSHION_CENTER, endSpan - 0.04, CUSHION_THICK);
addCushionSeg(0, HALF_L - CUSHION_CENTER, endSpan - 0.04, CUSHION_THICK);
addCushionSeg(-HALF_W + CUSHION_CENTER, -longMid, CUSHION_THICK, longSpan - 0.02);
addCushionSeg(-HALF_W + CUSHION_CENTER, longMid, CUSHION_THICK, longSpan - 0.02);
addCushionSeg(HALF_W - CUSHION_CENTER, -longMid, CUSHION_THICK, longSpan - 0.02);
addCushionSeg(HALF_W - CUSHION_CENTER, longMid, CUSHION_THICK, longSpan - 0.02);

const baulk = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W - 0.12, 0.003, 0.016), cream);
baulk.position.set(0, 0.01, BAULK_Z);
scene.add(baulk);
const dMark = new THREE.Mesh(new THREE.TorusGeometry(D_R, 0.009, 6, 48, Math.PI), cream);
dMark.rotation.x = Math.PI / 2;
dMark.position.set(0, 0.01, BAULK_Z);
scene.add(dMark);
const dGlow = new THREE.Mesh(
  new THREE.TorusGeometry(D_R, 0.018, 8, 56, Math.PI),
  new THREE.MeshBasicMaterial({ color: 0xf0d48a, transparent: true, opacity: 0.0, depthWrite: false })
);
dGlow.rotation.x = Math.PI / 2;
dGlow.position.set(0, 0.016, BAULK_Z);
dGlow.visible = false;
scene.add(dGlow);
const dFill = new THREE.Mesh(
  new THREE.CircleGeometry(D_R, 48, 0, Math.PI),
  new THREE.MeshBasicMaterial({ color: 0xf0d48a, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide })
);
dFill.rotation.x = -Math.PI / 2;
dFill.position.set(0, 0.012, BAULK_Z);
dFill.visible = false;
scene.add(dFill);

const knuckles = [];
function addJaw(x, z, yaw) {
  const jaw = new THREE.Mesh(
    new THREE.TorusGeometry(0.072 * RS, 0.028 * RS, 10, 16, Math.PI * 0.78),
    cushionMat
  );
  jaw.rotation.x = Math.PI / 2;
  jaw.rotation.z = yaw;
  jaw.position.set(x, 0.112 * RS, z);
  jaw.castShadow = true;
  scene.add(jaw);
  const k = new THREE.Mesh(new THREE.SphereGeometry(0.05 * RS, 14, 12), cushionMat);
  k.position.set(x, 0.10 * RS, z);
  k.castShadow = true;
  scene.add(k);
  knuckles.push({ x, z, r: 0.056 * RS });
}

pockets.forEach((p) => {
  const plate = new THREE.Mesh(
    new THREE.RingGeometry(p.wellR + 0.004, p.wellR + (p.corner ? 0.086 : 0.072), 40),
    pocketBrass
  );
  plate.rotation.x = -Math.PI / 2;
  plate.position.set(p.x, 0.028, p.z);
  plate.castShadow = true;
  plate.receiveShadow = true;
  scene.add(plate);
  const plateLip = new THREE.Mesh(
    new THREE.CylinderGeometry(p.wellR + (p.corner ? 0.086 : 0.072), p.wellR + (p.corner ? 0.078 : 0.066), 0.018, 40, 1, true),
    pocketBrass
  );
  plateLip.position.set(p.x, 0.02, p.z);
  scene.add(plateLip);
  const hood = new THREE.Mesh(
    new THREE.TorusGeometry(p.wellR + (p.corner ? 0.092 : 0.078), 0.028, 12, 28, Math.PI * 1.15),
    leatherMat
  );
  hood.rotation.x = Math.PI / 2;
  hood.rotation.z = Math.atan2(p.z, p.x || 0.0001) + Math.PI;
  hood.position.set(p.x + Math.sign(p.x || 1) * 0.02, 0.034, p.z + Math.sign(p.z || 0) * 0.02);
  hood.castShadow = true;
  scene.add(hood);

  const well = new THREE.Mesh(
    new THREE.CylinderGeometry(p.wellR * 0.98, p.wellR * 0.72, 0.58, 28),
    wellMat
  );
  well.position.set(p.x, -0.24, p.z);
  scene.add(well);
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(p.wellR + 0.004, 28), wellMat);
  mouth.rotation.x = -Math.PI / 2;
  mouth.position.set(p.x, 0.012, p.z);
  scene.add(mouth);
  const cavity = new THREE.Mesh(
    new THREE.CylinderGeometry(p.wellR + 0.02, p.wellR + 0.01, 0.22, 24, 1, true),
    wellMat
  );
  cavity.position.set(p.x, -0.04, p.z);
  scene.add(cavity);

  const liner = new THREE.Mesh(
    new THREE.CylinderGeometry(p.wellR + 0.018, p.wellR + 0.01, 0.16, 28, 1, true),
    leatherMat
  );
  liner.position.set(p.x, -0.04, p.z);
  scene.add(liner);
  const leatherRing = new THREE.Mesh(
    new THREE.RingGeometry(p.wellR + 0.002, p.wellR + 0.02, 32),
    leatherMat
  );
  leatherRing.rotation.x = -Math.PI / 2;
  leatherRing.position.set(p.x, 0.02, p.z);
  scene.add(leatherRing);
  const stitch = new THREE.Mesh(
    new THREE.RingGeometry(p.wellR + 0.018, p.wellR + 0.026, 32),
    stitchMat
  );
  stitch.rotation.x = -Math.PI / 2;
  stitch.position.set(p.x, 0.022, p.z);
  scene.add(stitch);

  if (p.corner) {
    const sx = Math.sign(p.x);
    const sz = Math.sign(p.z);
    addJaw(p.x - sx * CORNER_GAP, p.z - sz * 0.02, sx > 0 ? Math.PI * 0.15 : Math.PI * 0.85);
    addJaw(p.x - sx * 0.02, p.z - sz * CORNER_GAP, sz > 0 ? -Math.PI * 0.35 : Math.PI * 0.35);
  } else {
    const sx = Math.sign(p.x);
    addJaw(p.x - sx * 0.02, p.z - MIDDLE_GAP, sx > 0 ? Math.PI * 0.55 : Math.PI * 0.45);
    addJaw(p.x - sx * 0.02, p.z + MIDDLE_GAP, sx > 0 ? -Math.PI * 0.55 : -Math.PI * 0.45);
  }
});

const posRing = new THREE.Mesh(
  new THREE.RingGeometry(0.28, 0.36, 40),
  new THREE.MeshBasicMaterial({ color: 0xe0b56a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false })
);
posRing.rotation.x = -Math.PI / 2;
posRing.position.y = 0.014;
posRing.visible = false;
scene.add(posRing);

const bankZones = [];
[
  { x: -HALF_W + 0.02, z: -HALF_L * 0.42, sx: 0.08, sz: HALF_L * 0.55 },
  { x: -HALF_W + 0.02, z: HALF_L * 0.42, sx: 0.08, sz: HALF_L * 0.55 },
  { x: HALF_W - 0.02, z: -HALF_L * 0.42, sx: 0.08, sz: HALF_L * 0.55 },
  { x: HALF_W - 0.02, z: HALF_L * 0.42, sx: 0.08, sz: HALF_L * 0.55 },
  { x: 0, z: -HALF_L + 0.02, sx: TABLE_W * 0.62, sz: 0.08 },
  { x: 0, z: HALF_L - 0.02, sx: TABLE_W * 0.46, sz: 0.08 },
].forEach((spec) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(spec.sx, 0.028, spec.sz), brassLitMat);
  mesh.position.set(spec.x, 0.04, spec.z);
  mesh.visible = false;
  scene.add(mesh);
  bankZones.push(mesh);
});

function attachAimPulse(mat, enabled) {
  mat.userData.pulse = !!enabled;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uPulse = { value: enabled ? 1 : 0 };
    shader.vertexShader = 'varying vec3 vAimLocal;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvAimLocal = position;'
    );
    shader.fragmentShader = 'uniform float uTime;\nuniform float uPulse;\nvarying vec3 vAimLocal;\n' + shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      [
        'float along = clamp(vAimLocal.z + 0.5, 0.0, 1.0);',
        'float wave = 0.5 + 0.5 * sin(along * 8.4 - uTime * 1.85);',
        'float shimmer = mix(1.0, 0.80 + 0.20 * wave, uPulse);',
        'gl_FragColor.rgb *= shimmer;',
        '#include <dithering_fragment>',
      ].join('\n')
    );
    mat.userData.shader = shader;
  };
  mat.customProgramCacheKey = () => (enabled ? 'vb20-aim-pulse' : 'vb20-aim-core');
  aimPulseMats.push(mat);
}
function makeAimLine(color, opacity, width, backWidth, pulse) {
  const coreW = width;
  const shellW = backWidth == null ? width * 1.82 : backWidth;
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, depthTest: false, toneMapped: false,
  });
  attachAimPulse(mat, !!pulse);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(coreW, 0.00155, 1),
    mat
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 16;
  mesh.visible = false;
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(shellW, 0.00125, 1.012),
    new THREE.MeshBasicMaterial({
      color: 0x0b0d10, transparent: false, opacity: 1, depthWrite: false, depthTest: false, toneMapped: false,
    })
  );
  backing.position.y = -0.00115;
  backing.renderOrder = 15;
  backing.frustumCulled = false;
  backing.userData.aimBacking = true;
  mesh.add(backing);
  mesh.userData.aimCore = true;
  mesh.userData.coreWidth = coreW;
  mesh.userData.backWidth = shellW;
  scene.add(mesh);
  return mesh;
}
function setAimLine(line, x1, z1, x2, z2, y) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  line.scale.set(1, 1, Math.max(len, 0.001));
  line.position.set((x1 + x2) / 2, RIBBON_Y, (z1 + z2) / 2);
  line.rotation.set(0, Math.atan2(dx, dz), 0);
  line.visible = len > 0.012;
  const backing = line.children.find((c) => c.userData && c.userData.aimBacking);
  if (backing) backing.material.opacity = Math.min(0.96, (line.material.opacity || 0.72) + 0.18);
  void y;
  return len;
}
const AIM_LINE_W = 0.0184;
const AIM_BACK_W = 0.0310;
const PREVIEW_LINE_W = 0.0220;
const PREVIEW_BACK_W = 0.0360;
const BANK_LINE_W = 0.0168;
const BANK_BACK_W = 0.0284;
const PLANT_LINE_W = 0.0204;
const PLANT_BACK_W = 0.0340;
const PLANT2_LINE_W = 0.0192;
const PLANT2_BACK_W = 0.0324;
const aimRibbon = makeAimLine(0xfffef8, 1, AIM_LINE_W, AIM_BACK_W, false);
const previewRibbon = makeAimLine(0xffdf4d, 1, PREVIEW_LINE_W, PREVIEW_BACK_W, true);
const previewBank = makeAimLine(0xfff8ea, 1, BANK_LINE_W, BANK_BACK_W, false);
const plantRibbon = makeAimLine(0x5ef5ff, 1, PLANT_LINE_W, PLANT_BACK_W, true);
const plantRibbon2 = makeAimLine(0x5ef5ff, 1, PLANT2_LINE_W, PLANT2_BACK_W, true);
function makeGhostRing(color, opacity) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(R * 0.92, R * 1.055, 96),
    new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.frustumCulled = false;
  mesh.renderOrder = 17;
  mesh.visible = false;
  const backing = new THREE.Mesh(
    new THREE.RingGeometry(R * 0.88, R * 1.095, 96),
    new THREE.MeshBasicMaterial({
      color: 0x0b0d10, transparent: false, opacity: 1, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false,
    })
  );
  backing.position.z = -0.001;
  backing.renderOrder = 16;
  backing.userData.aimBacking = true;
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(R * 0.085, 16),
    new THREE.MeshBasicMaterial({
      color: 0xfffdf8, transparent: true, opacity: 1, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false,
    })
  );
  dot.position.z = 0.0012;
  dot.renderOrder = 16;
  dot.userData.contactDot = true;
  mesh.add(backing, dot);
  scene.add(mesh);
  return mesh;
}
const ghost = makeGhostRing(0xfffdf8, 0.98);
const ghost2 = makeGhostRing(0xffe36e, 0.94);
const ghost3 = makeGhostRing(0x6ef7ff, 0.92);
const goldTicks = [];
const tickMat = new THREE.MeshBasicMaterial({
  color: 0xffe36e, transparent: true, opacity: 1, depthWrite: false, depthTest: false, toneMapped: false,
});
const tickBackMat = new THREE.MeshBasicMaterial({
  color: 0x0b0d10, transparent: false, opacity: 1, depthWrite: false, depthTest: false, toneMapped: false,
});
for (let i = 0; i < 18; i++) {
  const tick = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.0012, 0.0042), tickMat);
  tick.frustumCulled = false;
  tick.renderOrder = 15;
  tick.visible = false;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.0010, 0.0064), tickBackMat);
  back.position.y = -0.0008;
  back.renderOrder = 14;
  tick.add(back);
  scene.add(tick);
  goldTicks.push(tick);
}
const tangentTick = new THREE.Mesh(
  new THREE.BoxGeometry(0.012, 0.0013, 0.11),
  new THREE.MeshBasicMaterial({ color: 0xfffdf8, transparent: true, opacity: 1, depthWrite: false, depthTest: false, toneMapped: false })
);
tangentTick.frustumCulled = false;
tangentTick.renderOrder = 16;
tangentTick.visible = false;
const tangentTickBack = new THREE.Mesh(
  new THREE.BoxGeometry(0.020, 0.0011, 0.124),
  new THREE.MeshBasicMaterial({ color: 0x0b0d10, transparent: false, opacity: 1, depthWrite: false, depthTest: false, toneMapped: false })
);
tangentTickBack.position.y = -0.0008;
tangentTick.add(tangentTickBack);
scene.add(tangentTick);
function hideGoldTicks() {
  for (const tick of goldTicks) tick.visible = false;
}
function placeGoldTicks(x1, z1, x2, z2, y) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  hideGoldTicks();
  if (len < 0.08) return;
  const ux = dx / len;
  const uz = dz / len;
  const yaw = Math.atan2(ux, uz);
  const count = Math.min(goldTicks.length, Math.max(2, Math.floor(len / 0.28)));
  for (let i = 0; i < count; i++) {
    const t = (i + 1) / (count + 1);
    const tick = goldTicks[i];
    tick.position.set(x1 + dx * t, RIBBON_Y + 0.0016, z1 + dz * t);
    tick.rotation.set(0, yaw, 0);
    tick.visible = true;
  }
}
function placeTangentTick(x, z, tx, tz, y) {
  const yaw = Math.atan2(tx, tz);
  tangentTick.position.set(x, RIBBON_Y + 0.0018, z);
  tangentTick.rotation.set(0, yaw, 0);
  tangentTick.visible = true;
}

function makeSpinGrid() {
  const group = new THREE.Group();
  const lineMat = (color, opacity) => new THREE.LineBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, depthTest: false,
  });
  function ring(radius, color, opacity) {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, lineMat(color, opacity));
    line.frustumCulled = false;
    line.renderOrder = 6;
    return line;
  }
  function axis(x1, y1, x2, y2) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x1, y1, 0), new THREE.Vector3(x2, y2, 0),
    ]);
    const line = new THREE.Line(geo, lineMat(0xf4efe4, 0.72));
    line.frustumCulled = false;
    line.renderOrder = 6;
    return line;
  }
  group.add(ring(R * 0.25, 0xf4efe4, 0.86));
  group.add(ring(R * 0.50, 0xf4efe4, 0.80));
  group.add(ring(R * 0.75, 0xf4efe4, 0.74));
  group.add(ring(R * 0.92, 0xf0d48a, 0.92));
  group.add(axis(-R * 0.96, 0, R * 0.96, 0));
  group.add(axis(0, -R * 0.96, 0, R * 0.96));
  const tick = (x1, y1, x2, y2) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x1, y1, 0), new THREE.Vector3(x2, y2, 0),
    ]);
    const line = new THREE.Line(geo, lineMat(0xfff4d0, 0.95));
    line.frustumCulled = false;
    line.renderOrder = 7;
    return line;
  };
  const t = R * 0.08;
  group.add(tick(R * 0.92, -t, R * 0.92, t));
  group.add(tick(-R * 0.92, -t, -R * 0.92, t));
  group.add(tick(-t, R * 0.92, t, R * 0.92));
  group.add(tick(-t, -R * 0.92, t, -R * 0.92));
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(R * 0.055, 18),
    new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.96, depthWrite: false, depthTest: false })
  );
  dot.renderOrder = 8;
  dot.frustumCulled = false;
  group.add(dot);
  group.visible = false;
  group.userData.dot = dot;
  scene.add(group);
  return group;
}
const spinGrid = makeSpinGrid();
const spinDot = spinGrid.userData.dot;

const cueGroup = new THREE.Group();
// Local -Z points at the cue ball; local +Z runs back toward the player/camera.
const cueTip = new THREE.Mesh(new THREE.CylinderGeometry(CUE_TIP_R, CUE_TIP_R * 0.89, 0.02 * RS, 18), new THREE.MeshStandardMaterial({ color: 0x3a78c4, roughness: 0.48, metalness: 0.02 }));
const cueFerrule = new THREE.Mesh(
  new THREE.CylinderGeometry(CUE_FERRULE_R, CUE_FERRULE_R, 0.034 * RS, 18),
  new THREE.MeshPhysicalMaterial({ color: 0xd4b072, metalness: 0.9, roughness: 0.2, envMapIntensity: 1.2, clearcoat: 0.4, clearcoatRoughness: 0.16 })
);
const ashMap = ashGrainTexture();
const cueShaft = new THREE.Mesh(new THREE.CylinderGeometry(CUE_SHAFT_BUTT_R, CUE_SHAFT_TIP_R, 1.18, 24), new THREE.MeshPhysicalMaterial({ map: ashMap, color: 0xf0d8ae, roughness: 0.20, metalness: 0.03, clearcoat: 0.88, clearcoatRoughness: 0.1, iridescence: 0.06, iridescenceIOR: 1.3 }));
const cueSplice = new THREE.Mesh(new THREE.CylinderGeometry(CUE_SPLICE_R, CUE_SHAFT_BUTT_R, 0.08, 24), new THREE.MeshPhysicalMaterial({ color: 0x14100e, roughness: 0.22, metalness: 0.16, clearcoat: 0.74, clearcoatRoughness: 0.12, iridescence: 0.08, iridescenceIOR: 1.32 }));
const cueButt = new THREE.Mesh(new THREE.CylinderGeometry(CUE_BUTT_R, CUE_SPLICE_R, 0.72, 24), new THREE.MeshPhysicalMaterial({ color: 0x16110e, roughness: 0.18, metalness: 0.1, clearcoat: 0.9, clearcoatRoughness: 0.08, iridescence: 0.12, iridescenceIOR: 1.3 }));
const mapleChevronA = new THREE.Mesh(new THREE.TorusGeometry(0.049 * RS, 0.0042 * RS, 8, 20), new THREE.MeshPhysicalMaterial({ color: 0xe8d2a0, roughness: 0.28, metalness: 0.04, clearcoat: 0.5 }));
const mapleChevronB = new THREE.Mesh(new THREE.TorusGeometry(0.051 * RS, 0.0036 * RS, 8, 20), new THREE.MeshPhysicalMaterial({ color: 0xf0ddb4, roughness: 0.26, metalness: 0.04, clearcoat: 0.5 }));
const cueRingA = new THREE.Mesh(new THREE.TorusGeometry(0.054 * RS, 0.007 * RS, 8, 22), new THREE.MeshPhysicalMaterial({ color: 0xc4a46a, metalness: 0.86, roughness: 0.22, clearcoat: 0.6, iridescence: 0.35, iridescenceIOR: 1.34 }));
const cueRingB = new THREE.Mesh(new THREE.TorusGeometry(0.058 * RS, 0.007 * RS, 8, 22), new THREE.MeshPhysicalMaterial({ color: 0xc4a46a, metalness: 0.86, roughness: 0.22, clearcoat: 0.6, iridescence: 0.35, iridescenceIOR: 1.34 }));
const cueOutline = new THREE.Mesh(
  new THREE.CylinderGeometry(0.048 * RS, 0.024 * RS, 1.68, 16),
  new THREE.MeshBasicMaterial({ color: 0x1a140e, transparent: true, opacity: 0.14, depthWrite: false })
);
const cueTipReticle = new THREE.Group();
{
  const mat = new THREE.LineBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false });
  const ringPts = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * CUE_TIP_R * 1.15, Math.sin(a) * CUE_TIP_R * 1.15, 0));
  }
  const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts), mat);
  const h = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-CUE_TIP_R * 1.55, 0, 0), new THREE.Vector3(CUE_TIP_R * 1.55, 0, 0),
  ]), mat);
  const v = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, -CUE_TIP_R * 1.55, 0), new THREE.Vector3(0, CUE_TIP_R * 1.55, 0),
  ]), mat);
  const pip = new THREE.Mesh(
    new THREE.CircleGeometry(CUE_TIP_R * 0.28, 14),
    new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.96, depthWrite: false, depthTest: false })
  );
  ring.renderOrder = 14; h.renderOrder = 14; v.renderOrder = 14; pip.renderOrder = 15;
  ring.frustumCulled = false; h.frustumCulled = false; v.frustumCulled = false; pip.frustumCulled = false;
  cueTipReticle.add(ring, h, v, pip);
  cueTipReticle.position.z = -0.012 * RS;
  cueTipReticle.visible = false;
}
cueButt.rotation.x = Math.PI / 2;
cueSplice.rotation.x = Math.PI / 2;
cueShaft.rotation.x = Math.PI / 2;
cueFerrule.rotation.x = Math.PI / 2;
cueTip.rotation.x = Math.PI / 2;
cueOutline.rotation.x = Math.PI / 2;
cueTip.position.z = -0.01;
cueFerrule.position.z = 0.017;
cueShaft.position.z = 0.624;
cueSplice.position.z = 1.254;
cueButt.position.z = 1.654;
cueOutline.position.z = 1.10;
cueRingA.position.z = 1.42;
cueRingB.position.z = 1.78;
mapleChevronA.position.z = 1.232;
mapleChevronB.position.z = 1.276;
cueGroup.rotation.order = 'YXZ';
cueGroup.add(cueOutline, cueButt, cueSplice, cueShaft, cueFerrule, cueTip, cueRingA, cueRingB, mapleChevronA, mapleChevronB, cueTipReticle);
cueGroup.visible = false;
scene.add(cueGroup);

function applyCueStyle(id) {
  const s = CUES[id] || CUES.ash;
  cueButt.material.color.setHex(s.butt);
  cueSplice.material.color.setHex(s.splice);
  cueShaft.material.color.setHex(s.shaft);
  cueFerrule.material.color.setHex(s.ferrule);
  cueTip.material.color.setHex(s.tip);
  cueShaft.material.color.setHex(s.shaft);
  cueRingA.material.color.setHex(s.ring);
  cueRingB.material.color.setHex(s.ring);
  const ir = s.iridescence == null ? 0.12 : s.iridescence;
  const ior = s.iridescenceIOR || 1.3;
  cueButt.material.metalness = s.metal == null ? 0.1 : s.metal;
  cueButt.material.roughness = s.rough == null ? 0.18 : s.rough;
  cueButt.material.clearcoat = s.clearcoat == null ? 0.9 : s.clearcoat;
  cueButt.material.iridescence = ir;
  cueButt.material.iridescenceIOR = ior;
  cueSplice.material.iridescence = Math.min(0.92, ir + 0.08);
  cueSplice.material.iridescenceIOR = ior;
  cueShaft.material.iridescence = Math.max(0.08, ir * 0.35);
  cueShaft.material.iridescenceIOR = ior;
  cueRingA.material.iridescence = Math.min(0.9, ir + 0.12);
  cueRingB.material.iridescence = cueRingA.material.iridescence;
  cueButt.material.needsUpdate = true;
  cueSplice.material.needsUpdate = true;
  cueShaft.material.needsUpdate = true;
}

const geoBall = new THREE.SphereGeometry(R, 48, 32);
function makeContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grd.addColorStop(0, 'rgba(2, 4, 6, 0.78)');
  grd.addColorStop(0.42, 'rgba(2, 4, 6, 0.46)');
  grd.addColorStop(0.78, 'rgba(2, 4, 6, 0.14)');
  grd.addColorStop(1, 'rgba(2, 4, 6, 0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const geoShadow = new THREE.CircleGeometry(R * 1.28, 32);
const shadowMat = new THREE.MeshBasicMaterial({
  map: makeContactShadowTexture(), color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false,
});
const chalkDot = new THREE.Mesh(
  new THREE.SphereGeometry(0.022 * RS, 12, 10),
  new THREE.MeshBasicMaterial({ color: 0x7ec8ff })
);
chalkDot.visible = false;
scene.add(chalkDot);
const ballMats = new Map();
const cueMap = cueBallTexture();
function ballMaterial(color, cue) {
  const key = cue ? 'cue' : String(color);
  if (!ballMats.has(key)) {
    ballMats.set(key, new THREE.MeshPhysicalMaterial({
      color: cue ? 0xffffff : color,
      map: cue ? cueMap : null,
      metalness: 0.04,
      roughness: 0.044,
      clearcoat: 1.0,
      clearcoatRoughness: 0.018,
      envMapIntensity: 1.58,
      reflectivity: 0.90,
    }));
  }
  return ballMats.get(key);
}

const balls = [];
const state = {
  mode: 'A',
  started: false,
  score: 0,
  breakScore: 0,
  rivalScore: 0,
  cpuScore: 0,
  mult: 1,
  rack: 1,
  on: 'RED',
  spin: 'STUN',
  spinX: 0,
  spinY: 0,
  aim: 0,
  power: 0,
  charging: false,
  turn: 'PLAYER',
  shotLive: false,
  shotLegal: false,
  shotFoul: false,
  firstHit: null,
  bankHits: 0,
  message: '',
  modesOpen: false,
  styleOpen: false,
  camMode: 'CUE',
  freeCam: false,
  spinZoom: false,
  camYaw: 0,
  camElev: CUE_ELEV,
  camDist: CUE_DIST,
  cloth: 'emerald',
  cueStyle: 'ash',
  shotPower: 0.55,
  trackCamY: 0,
  striking: false,
  strikeT: 0,
  cueFade: 0,
  followThrough: 0,
  strikeOrigin: null,
  awaitingLastColour: false,
  aimPath: null,
  menuOpen: false,
  framesPlayer: 0,
  framesCpu: 0,
  cpuT: 0,
  cpuPhase: 'idle',
  cpuAim: 0,
  cpuPower: 0.55,
  cpuSpinX: 0,
  cpuSpinY: 0,
  cpuFraming: false,
  tracking: false,
  trackT: 0,
  trackYaw: 0,
  trackElev: CUE_ELEV,
  trackDist: CUE_DIST,
  shotDirX: 0,
  shotDirZ: -1,
  shotAim: 0,
  trackCueX: 0,
  trackCueZ: 0,
  jawRattle: false,
  shotActive: [],
  followDistLatch: 0,
  shotBox: null,
  placing: false,
  placeDrag: false,
  marksOpen: false,
  highBreak: 0,
  highBreakCpu: 0,
  marksLog: [],
  redsAtShot: 15,
  shotPotted: [],
  foulWhy: '',
  frameOver: false,
  needPlace: false,
  dHand: false,
  pocketHoldT: 0,
  pocketHoldX: 0,
  pocketHoldZ: 0,
  inspectCam: null,
  pocketCamOn: true,
  pocketCamAlpha: 0,
  pocketCamWant: false,
  pocketCamHold: false,
  pocketCamCool: 0,
  pocketCamPocket: null,
  pocketCamAx: 0,
  pocketCamAz: -1,
  followKind: 'cue',
  followBallId: null,
  followPocketX: 0,
  followPocketZ: 0,
};

const camRig = {
  x: 6.2, y: 7.4, z: 8.6,
  lx: 0, ly: 0.1, lz: -0.3,
};
const camPosSmooth = { x: 6.2, y: 7.4, z: 8.6 };
const camLookSmooth = { x: 0, y: 0.1, z: -0.3 };
const camLeadSmooth = { vx: 0, vz: 0, lx: 0, lz: 0 };
const camVelSmooth = { x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0 };
const pocketCamScreen = { x: 0, y: 0, ready: false };
let camFrameDt = 0.016;
let aimPointerDown = false;

function modeFlags() {
  return {
    bank: state.mode === 'D',
    flow: state.mode === 'B',
    duel: state.mode === 'C' || state.mode === 'D',
    classic: state.mode === 'A',
  };
}
function limX() { return HALF_W - CUSHION_INNER_INSET - R; }
function limZ() { return HALF_L - CUSHION_INNER_INSET - R; }
function cushionInnerNoseX() { return HALF_W - CUSHION_INNER_INSET; }
function cushionInnerNoseZ() { return HALF_L - CUSHION_INNER_INSET; }
function redsLeftCount() {
  return balls.filter((b) => b.kind === 'red' && !b.potted && (b.live || b.dropping)).length;
}
function redsLeft() { return redsLeftCount() > 0; }
function coloursPhase() { return !redsLeft(); }
function nextColor() {
  for (const id of COLOR_ORDER) {
    const b = balls.find((x) => x.id === id && (x.live || x.dropping) && !x.potted);
    if (b) return b;
  }
  return null;
}
function remainingColoursSum() {
  let sum = 0;
  for (const id of COLOR_ORDER) {
    const b = balls.find((x) => x.id === id);
    if (!b) continue;
    if (redsLeft()) sum += COLOUR_VALUE[id];
    else if ((b.live || b.dropping) && !b.potted) sum += COLOUR_VALUE[id];
  }
  return sum;
}
function pointsRemaining() {
  return redsLeftCount() * 8 + remainingColoursSum();
}
function anyColourOn() {
  return state.on === 'COLOR' && (redsLeft() || state.awaitingLastColour);
}
function ballOnLabel() {
  if (state.on === 'RED' && redsLeft()) return 'RED (1)';
  if (anyColourOn() || (state.on === 'COLOR' && redsLeft())) return 'ANY COLOUR (2–7)';
  const n = nextColor();
  if (!n) return 'FRAME OVER';
  return COLOUR_NAME[n.id] + ' (' + n.value + ')';
}
function ballOnPill() {
  if (state.on === 'RED' && redsLeft()) return { text: 'RED 1', color: '#c4161c', any: false };
  if (anyColourOn()) return { text: 'ANY COL', color: '#f0d48a', any: true };
  const n = nextColor();
  if (!n) return { text: 'FRAME', color: '#f0d48a', any: false };
  const colors = { yellow: '#d4b01c', green: '#0c6a30', brown: '#6a3214', blue: '#0a3a78', pink: '#d45a84', black: '#111111' };
  return { text: COLOUR_NAME[n.id] + ' ' + n.value, color: colors[n.id] || '#f0d48a', any: false };
}
function ballOnValue() {
  if (state.on === 'RED' && (state.redsAtShot > 0 || redsLeft())) return 1;
  if (state.redsAtShot > 0 || state.awaitingLastColour) return 7;
  const n = nextColor();
  return n ? n.value : 7;
}
function colourTitle(id) {
  const name = COLOUR_NAME[id];
  return name ? name[0] + name.slice(1).toLowerCase() : id;
}
function broadcastToast(text, foul) {
  const el = document.getElementById('banner');
  if (!el) return;
  el.classList.toggle('foul', !!foul);
  setBanner(text);
  const hold = foul ? 1800 : 1400;
  setTimeout(() => { if (state.message === text) { setBanner(''); el.classList.remove('foul'); } }, hold);
}
function logMark(text) {
  if (!text) return;
  state.marksLog.unshift(text);
  if (state.marksLog.length > 12) state.marksLog.length = 12;
}
function foulTariff(opts) {
  let v = 4;
  v = Math.max(v, opts.ballOn || 0);
  if (opts.struck) v = Math.max(v, opts.struck);
  if (opts.potted) v = Math.max(v, opts.potted);
  return Math.min(7, v);
}
function inD(x, z) {
  return z >= BAULK_Z - 1e-6 && Math.hypot(x, z - BAULK_Z) <= D_R + 1e-6;
}
function clampToD(x, z) {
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
  px = THREE.MathUtils.clamp(px, -limX(), limX());
  pz = THREE.MathUtils.clamp(pz, BAULK_Z, limZ());
  return { x: px, z: pz };
}
function legalDSpot(x, z, ignore) {
  const p = clampToD(x, z);
  if (!inD(p.x, p.z)) return null;
  if (occupied(p.x, p.z, ignore)) return null;
  return p;
}
function findLegalDSpot(ignore) {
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
    const p = legalDSpot(x, z, ignore);
    if (p) return p;
  }
  for (let ring = 0.12; ring <= D_R; ring += 0.08) {
    for (let a = 0; a <= Math.PI; a += Math.PI / 10) {
      const x = Math.cos(a) * ring;
      const z = BAULK_Z + Math.sin(a) * ring;
      const p = legalDSpot(x, z, ignore);
      if (p) return p;
    }
  }
  return clampToD(0, BAULK_Z + D_R * 0.4);
}
function setPlaceVisuals(on) {
  dGlow.visible = !!on;
  dFill.visible = !!on;
  dGlow.material.opacity = on ? 0.72 : 0;
  dFill.material.opacity = on ? 0.16 : 0;
  const pill = document.getElementById('placepill');
  if (pill) {
    pill.classList.toggle('show', !!on);
    pill.classList.toggle('confirm', !!on);
    pill.textContent = on ? 'PLACE' : '';
  }
  const moveBtn = document.getElementById('moveinbtn');
  if (moveBtn) moveBtn.classList.remove('show');
  document.body.classList.toggle('placing', !!on);
}
function enterPlaceD(reason) {
  const cue = cueBallAny();
  if (!cue) return;
  cue.pending = false;
  cue.dropping = false;
  cue.potted = false;
  showBall(cue);
  cue.vx = 0; cue.vz = 0; cue.wx = 0; cue.wy = 0; cue.wz = 0;
  const spot = legalDSpot(cue.x, cue.z, cue) || findLegalDSpot(cue);
  cue.x = spot.x;
  cue.z = spot.z;
  state.placing = true;
  state.placeDrag = false;
  state.needPlace = false;
  state.dHand = true;
  state.charging = false;
  state.power = 0;
  state.spinZoom = false;
  state.shotLive = false;
  setPlaceVisuals(true);
  if (reason) logMark(reason);
  hud();
}
function confirmPlaceFn() {
  if (!state.placing) return false;
  const cue = cueBallAny();
  if (!cue) return false;
  const spot = legalDSpot(cue.x, cue.z, cue);
  if (!spot) {
    const fallback = findLegalDSpot(cue);
    cue.x = fallback.x;
    cue.z = fallback.z;
  } else {
    cue.x = spot.x;
    cue.z = spot.z;
  }
  state.placing = false;
  state.placeDrag = false;
  state.dHand = true;
  state.inspectCam = null;
  setPlaceVisuals(false);
  enterCueCam();
  hud();
  sync();
  return true;
}
function reenterPlaceD() {
  if (!state.dHand || state.shotLive || state.striking || moving()) return false;
  if (modeFlags().duel && state.turn === 'CPU') return false;
  enterPlaceD('');
  return true;
}
function cpuPlaceInD() {
  const cue = cueBallAny();
  if (!cue) return;
  if (!cue.live) {
    showBall(cue);
    cue.potted = false;
    cue.dropping = false;
    cue.pending = false;
  }
  const spot = findLegalDSpot(cue);
  cue.x = spot.x;
  cue.z = spot.z;
  state.placing = false;
  state.placeDrag = false;
  state.needPlace = false;
  state.dHand = false;
  setPlaceVisuals(false);
}
function screenToCloth(clientX, clientY) {
  const w = Math.max(1, window.innerWidth || 390);
  const h = Math.max(1, window.innerHeight || 844);
  const ndc = new THREE.Vector2((clientX / w) * 2 - 1, -(clientY / h) * 2 + 1);
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(plane, hit)) return null;
  return hit;
}
function moveCueInD(clientX, clientY) {
  const cue = cueBallAny();
  const hit = screenToCloth(clientX, clientY);
  if (!cue || !hit) return;
  const clamped = clampToD(hit.x, hit.z);
  if (!occupied(clamped.x, clamped.z, cue)) {
    cue.x = clamped.x;
    cue.z = clamped.z;
    return;
  }
  const nudged = legalDSpot(clamped.x, clamped.z, cue) || findLegalDSpot(cue);
  if (nudged) {
    cue.x = nudged.x;
    cue.z = nudged.z;
  }
}
function isLegal(b) {
  if (!b || b.cue) return false;
  if (b.kind === 'red') return state.on === 'RED' && redsLeft();
  if (b.kind !== 'color' || state.on !== 'COLOR') return false;
  if (redsLeft() || state.awaitingLastColour) return true;
  const n = nextColor();
  return !!(n && n.id === b.id);
}
function occupied(x, z, ignore) {
  return balls.some((b) => b !== ignore && b.live && Math.hypot(b.x - x, b.z - z) < R * 2.05);
}
function hideBall(b) {
  b.live = false;
  b.dropping = false;
  b.potted = true;
  b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
  b.mesh.visible = false;
  b.shadow.visible = false;
}
function showBall(b) {
  if (b.kind === 'red' && b.potted) return;
  b.live = true;
  b.potted = false;
  b.mesh.visible = true;
  b.shadow.visible = true;
}
function clearBalls() {
  for (const b of balls) {
    b.token += 1;
    b.pending = false;
    scene.remove(b.mesh);
    scene.remove(b.shadow);
  }
  balls.length = 0;
}
function placeBall(id, x, z, color, extra) {
  const mesh = new THREE.Mesh(geoBall, ballMaterial(color, !!(extra && extra.cue)));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  const shadow = new THREE.Mesh(geoShadow, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const b = {
    id, mesh, shadow, halo: null, x, z, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0, live: true,
    cue: false, kind: 'color', value: 1,
    homeX: x, homeZ: z, banked: false, immune: 0, pending: false, token: 0,
    dropping: false, dropT: 0, dropPocket: null, travel: 0, startX: x, startZ: z,
    potted: false, foulPot: false, mustRespot: false,
  };
  Object.assign(b, extra || {});
  b.homeX = x;
  b.homeZ = z;
  balls.push(b);
  return b;
}

function rackBalls() {
  clearBalls();
  const cueZ = BAULK_Z + D_R * 0.64;
  placeBall('cue', 0, cueZ, 0xf7f1e4, { cue: true, kind: 'cue', value: 0 });
  placeBall('yellow', D_R, BAULK_Z, 0xf0c418, { kind: 'color', value: 2 });
  placeBall('green', -D_R, BAULK_Z, 0x0a7a34, { kind: 'color', value: 3 });
  placeBall('brown', 0, BAULK_Z, 0x7a3814, { kind: 'color', value: 4 });
  placeBall('blue', 0, 0, 0x0a3f8c, { kind: 'color', value: 5 });
  const pinkZ = -HALF_L / 2;
  placeBall('pink', 0, pinkZ, 0xe45a8c, { kind: 'color', value: 6 });
  const apexZ = pinkZ - R * 2.04;
  const gap = 2 * R + 0.004;
  const rowH = gap * Math.sqrt(3) / 2;
  let n = 0;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      const x = (i - row / 2) * gap;
      const z = apexZ - row * rowH;
      placeBall('red-' + n, x, z, 0xc4121c, { kind: 'red', value: 1 });
      n++;
    }
  }
  const lastRowZ = apexZ - 4 * rowH;
  let blackZ = -HALF_L + TABLE_L * (324 / 3569);
  const clearBlackZ = lastRowZ - R * 2.06;
  if (blackZ > clearBlackZ) blackZ = clearBlackZ;
  blackZ = Math.max(blackZ, -limZ() + 0.012);
  placeBall('black', 0, blackZ, 0x08080a, { kind: 'color', value: 7 });
  state.on = 'RED';
  state.bankHits = 0;
  state.shotLive = false;
  state.shotLegal = false;
  state.shotFoul = false;
  state.firstHit = null;
  state.turn = 'PLAYER';
  state.cpuPhase = 'idle';
  state.cpuFraming = false;
  state.placing = false;
  state.placeDrag = false;
  state.needPlace = true;
  state.dHand = true;
  state.frameOver = false;
  state.redsAtShot = 15;
  state.shotPotted = [];
  state.foulWhy = '';
  state.awaitingLastColour = false;
  state.strikeOrigin = null;
  setPlaceVisuals(false);
}

function setBanner(text) {
  const el = document.getElementById('banner');
  el.textContent = text || '';
  el.classList.toggle('show', !!text);
  state.message = text || '';
}
function forceRatio(pull) {
  return Math.pow(THREE.MathUtils.clamp(pull, 0, 1), POWER_EXP);
}
function paceBand(pull) {
  const p = THREE.MathUtils.clamp(pull, 0, 1);
  if (p < 0.20) return 'TOUCH';
  if (p < 0.40) return 'SOFT';
  if (p < 0.65) return 'MED';
  if (p < 0.85) return 'FIRM';
  return 'MAX';
}
function paceColor(pull) {
  const p = THREE.MathUtils.clamp(pull, 0, 1);
  const stops = [
    [0.00, [64, 236, 255]],
    [0.20, [48, 230, 196]],
    [0.40, [56, 214, 112]],
    [0.52, [255, 206, 64]],
    [0.65, [255, 168, 48]],
    [0.75, [255, 92, 148]],
    [0.85, [214, 64, 196]],
    [1.00, [148, 36, 168]],
  ];
  let i = 0;
  while (i < stops.length - 2 && p > stops[i + 1][0]) i++;
  const a = stops[i];
  const b = stops[i + 1];
  const t = (p - a[0]) / Math.max(1e-6, b[0] - a[0]);
  const rgb = a[1].map((v, k) => Math.round(v + (b[1][k] - v) * t));
  return rgb;
}
function ensureCueTicks() {
  const ticks = document.getElementById('cueticks');
  if (!ticks || ticks.childElementCount) return;
  const marks = [0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100];
  for (const pct of marks) {
    const mark = document.createElement('i');
    mark.style.bottom = pct + '%';
    if (pct === 0 || pct === 25 || pct === 50 || pct === 75 || pct === 100) mark.className = 'major';
    ticks.appendChild(mark);
  }
}
function gaugeTravel() {
  const track = document.getElementById('cuetrack');
  const butt = document.getElementById('cuebutt');
  const handleH = Math.max(22, butt.offsetHeight || 24);
  return Math.max(1, track.clientHeight - handleH - 4);
}
function layoutButt() {
  ensureCueTicks();
  const track = document.getElementById('cuetrack');
  const butt = document.getElementById('cuebutt');
  const travel = gaugeTravel();
  butt.style.transform = 'translateY(' + (state.power * travel) + 'px)';
  const pct = Math.round(state.power * 100);
  const band = paceBand(state.power);
  const rgb = paceColor(state.power);
  const rgbHi = paceColor(Math.min(1, state.power + 0.12));
  const css = 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
  const fill = document.getElementById('cuefill');
  fill.style.height = pct + '%';
  fill.style.background = 'linear-gradient(180deg, rgba(' + rgbHi[0] + ',' + rgbHi[1] + ',' + rgbHi[2] + ',0.42), rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.92) 58%, rgba(255, 236, 180, 0.55))';
  fill.style.boxShadow = '0 0 16px rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.78)';
  track.style.borderColor = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.95)';
  track.style.boxShadow = 'inset 0 0 0 1px rgba(255, 244, 220, 0.28), 0 0 18px rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.34 + state.power * 0.46) + ')';
  butt.style.boxShadow = '0 0 0 1px rgba(255, 244, 210, 0.9), 0 0 14px rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.95), 0 4px 8px rgba(0, 0, 0, 0.35)';
  const label = document.getElementById('cuepct');
  label.textContent = band + ' ' + pct + '%';
  label.style.color = css;
  maybeGaugeTick(state.power);
}
function spinLabel() {
  const x = state.spinX;
  const y = state.spinY;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax < 0.12 && ay < 0.12) return 'STUN';
  const parts = [];
  if (y > 0.12) parts.push('TOP');
  if (y < -0.12) parts.push('BACK');
  if (x < -0.12) parts.push('LEFT');
  if (x > 0.12) parts.push('RIGHT');
  return parts.join(' ') || 'STUN';
}
function clampSpin(x, y) {
  if (Math.hypot(x, y) < SPIN_SNAP) {
    x = 0;
    y = 0;
  }
  const mag = Math.hypot(x, y);
  if (mag > SPIN_RIM) {
    x *= SPIN_RIM / mag;
    y *= SPIN_RIM / mag;
  }
  state.spinX = x;
  state.spinY = y;
  state.spin = spinLabel();
}
function spinReadout() {
  const label = spinLabel();
  const xy = 'X ' + state.spinX.toFixed(2) + ' Y ' + state.spinY.toFixed(2);
  return label + ' · ' + xy;
}
function refreshMarksCard() {
  const frame = document.getElementById('mkframe');
  if (!frame) return;
  const left = modeFlags().duel ? ('CPU ' + Math.round(state.cpuScore)) : 'PRACTICE';
  frame.textContent = Math.round(state.score) + ' – ' + (modeFlags().duel ? Math.round(state.cpuScore) : '—');
  document.getElementById('mkbreak').textContent = Math.round(state.breakScore) + ' / ' + Math.round(state.highBreak);
  document.getElementById('mkreds').textContent = String(redsLeftCount());
  document.getElementById('mkpts').textContent = String(pointsRemaining());
  document.getElementById('mkball').textContent = ballOnLabel();
  document.getElementById('mkturn').textContent = state.placing ? 'PLACE IN D' : (state.turn === 'CPU' ? 'CPU' : 'PLAYER');
  document.getElementById('marksphase').textContent = redsLeft()
    ? 'PHASE: REDS & COLOURS — potted reds stay off; colours respot'
    : (state.awaitingLastColour
      ? 'PHASE: LAST RED DOWN — next colour still respots once, then Y→G→Br→Bl→P→Bk'
      : 'PHASE: FINAL COLOURS — Y→G→Br→Bl→P→Bk stay off permanently');
  const log = document.getElementById('markslog');
  log.innerHTML = '';
  const rows = state.marksLog.length ? state.marksLog : ['No marks yet'];
  rows.forEach((line) => {
    const li = document.createElement('li');
    li.textContent = line;
    log.appendChild(li);
  });
  void left;
}
function hud() {
  document.getElementById('badge').textContent = 'VB21';
  const pocketBtn = document.getElementById('pocketcambtn');
  if (pocketBtn) {
    pocketBtn.textContent = state.pocketCamOn ? 'POCKET CAM: ON' : 'POCKET CAM: OFF';
    pocketBtn.classList.toggle('on', !!state.pocketCamOn);
  }
  document.getElementById('score').textContent = String(Math.round(state.score));
  document.getElementById('breakscore').textContent = String(Math.round(state.breakScore));
  const breakEl = document.getElementById('sbbreak');
  if (breakEl) breakEl.classList.toggle('show', Math.round(state.breakScore) > 0);
  const frames = document.getElementById('sbframescore');
  if (frames) frames.textContent = Math.round(state.framesPlayer) + '–' + Math.round(state.framesCpu);
  const rival = document.getElementById('sbrival');
  const opp = document.getElementById('sbopp');
  if (rival && opp) {
    if (modeFlags().duel) {
      rival.childNodes[0].textContent = 'CPU ';
      opp.textContent = String(Math.round(state.cpuScore));
    } else {
      rival.childNodes[0].textContent = 'HI ';
      opp.textContent = String(Math.round(state.highBreak));
    }
  }
  const playerSide = document.getElementById('sbplayer');
  if (playerSide) playerSide.classList.toggle('on', state.turn !== 'CPU');
  if (rival) rival.classList.toggle('on', modeFlags().duel && state.turn === 'CPU');
  const redsN = document.getElementById('sbredsn');
  const ptsN = document.getElementById('sbptsn');
  if (redsN) redsN.textContent = String(redsLeftCount());
  if (ptsN) ptsN.textContent = String(pointsRemaining());
  const ballPill = ballOnPill();
  const pillEl = document.getElementById('ballpill');
  const pillTxt = document.getElementById('ballpilltxt');
  const pillDot = document.getElementById('balldot');
  if (pillEl && pillTxt && pillDot) {
    pillTxt.textContent = ballPill.text;
    pillEl.classList.toggle('any', !!ballPill.any);
    pillDot.style.background = ballPill.any ? '' : ballPill.color;
  }
  document.getElementById('freecam').classList.toggle('on', state.freeCam);
  document.getElementById('cuebtn').classList.toggle('on', state.camMode === 'CUE' && !state.spinZoom);
  document.getElementById('topbtn').classList.toggle('on', state.camMode === 'TOP');
  document.getElementById('marksbtn').classList.toggle('on', state.marksOpen);
  const menubtn = document.getElementById('menubtn');
  if (menubtn) menubtn.classList.toggle('on', !!state.menuOpen);
  document.getElementById('spinzoom').classList.toggle('on', state.spinZoom);
  const pill = document.getElementById('placepill');
  const playing = document.body.classList.contains('playing');
  if (pill) pill.classList.toggle('show', !!state.placing && playing);
  const moveBtn = document.getElementById('moveinbtn');
  const canMoveD = !!(state.dHand && !state.placing && !state.shotLive && !state.striking && !moving()
    && playing && !(modeFlags().duel && state.turn === 'CPU') && !state.frameOver);
  if (moveBtn) moveBtn.classList.toggle('show', canMoveD);
  refreshMarksCard();
  document.getElementById('spinread').textContent = spinReadout();
  const dot = document.querySelector('#tipdot i');
  if (dot) {
    dot.style.left = (50 + state.spinX * 38) + '%';
    dot.style.top = (50 - state.spinY * 38) + '%';
  }
  layoutButt();
}
function syncSpinButtons() {
  hud();
}

function living() { return balls.filter((b) => b.live && !b.dropping); }
function speedOf(b) { return Math.hypot(b.vx, b.vz); }
function moving() { return living().some((b) => speedOf(b) > STOP_SPEED); }
function cueBall() { return balls.find((b) => b.cue && b.live); }
function cueBallAny() { return balls.find((b) => b.cue); }
function ballById(id) { return balls.find((b) => b.id === id); }
function pendingAny() { return balls.some((b) => b.pending || b.dropping); }
function ensureCueReady() {
  const cue = cueBallAny();
  if (!cue) return null;
  if (cue.live && !cue.dropping) return cue;
  if (cue.dropping || cue.pending) return cue.live ? cue : null;
  cue.pending = false;
  cue.dropping = false;
  revive(cue, respotCue);
  return cue;
}

function applyModeLook() {
  const f = modeFlags();
  bankZones.forEach((z) => { z.visible = f.bank; });
}

function resetMode(mode, startPlay) {
  state.mode = mode;
  state.score = 0;
  state.breakScore = 0;
  state.cpuScore = 0;
  state.rivalScore = 0;
  state.mult = 1;
  state.rack = 1;
  state.aim = 0;
  state.power = 0;
  state.charging = false;
  state.striking = false;
  state.spinZoom = false;
  state.freeCam = false;
  state.camMode = 'CUE';
  state.camYaw = 0;
  state.camElev = cueCamElev();
  state.camDist = cueCamDist();
  state.tracking = false;
  state.inspectCam = null;
  posRing.visible = false;
  applyModeLook();
  rackBalls();
  state.highBreak = 0;
  state.highBreakCpu = 0;
  state.marksLog = [];
  state.marksOpen = false;
  const markspop = document.getElementById('markspop');
  if (markspop) markspop.classList.remove('show');
  if (startPlay) {
    state.started = true;
    document.body.classList.add('playing');
    enterPlaceD('Frame start — place white in the D');
  }
  setBanner('');
  hud();
  sync();
}

function begin() {
  if (state.started) return;
  state.started = true;
  document.body.classList.add('playing');
  const names = { A: 'CLASSIC SNOOKER', C: 'VS CPU DUEL' };
  setBanner(names[state.mode] || '');
  setTimeout(() => setBanner(''), 1200);
  enterPlaceD('Frame start — place white in the D');
}

function shotSpeed(power) {
  return V_MIN + (V_MAX - V_MIN) * forceRatio(power);
}

function applyStrikeSpin(cue, spinX, spinY) {
  const sp = speedOf(cue);
  if (sp < 1e-6) return;
  const dirx = cue.vx / sp;
  const dirz = cue.vz / sp;
  const rightx = dirz;
  const rightz = -dirx;
  const ox = THREE.MathUtils.clamp(spinX || 0, -SPIN_RIM, SPIN_RIM);
  const oy = THREE.MathUtils.clamp(spinY || 0, -SPIN_RIM, SPIN_RIM);
  // Contact offset on the cue-facing hemisphere, then ω = (r × F) / I with I = 2/5 m R².
  const rx = -dirx * Math.sqrt(Math.max(0.04, 1 - ox * ox - oy * oy)) * R + rightx * ox * R;
  const ry = oy * R;
  const rz = -dirz * Math.sqrt(Math.max(0.04, 1 - ox * ox - oy * oy)) * R + rightz * ox * R;
  const fx = dirx * sp;
  const fy = 0;
  const fz = dirz * sp;
  const invI = 2.5 / (R * R);
  cue.wx = (ry * fz - rz * fy) * invI;
  cue.wy = (rz * fx - rx * fz) * invI;
  cue.wz = (rx * fy - ry * fx) * invI;
  cue.vx += rightx * ox * sp * 0.022;
  cue.vz += rightz * ox * sp * 0.022;
}

function beginShotCamera(angle, cue, power) {
  state.spinZoom = false;
  state.tracking = true;
  state.trackT = 0;
  state.shotAim = angle;
  state.trackYaw = angle;
  state.trackElev = SHOT_ELEV;
  state.shotPower = THREE.MathUtils.clamp(power == null ? 0.55 : power, 0, 1);
  state.trackDist = Math.max(minFollowDist(), 6.8 + state.shotPower * 2.4);
  state.shotDirX = Math.sin(angle);
  state.shotDirZ = -Math.cos(angle);
  state.shotActive = [];
  state.followDistLatch = 0;
  state.trackCamY = 0;
  state.shotBox = null;
  state.followKind = 'cue';
  state.followBallId = null;
  camLeadSmooth.vx = 0;
  camLeadSmooth.vz = 0;
  camLeadSmooth.lx = cue ? cue.x : 0;
  camLeadSmooth.lz = cue ? cue.z : 0;
  camVelSmooth.x = 0; camVelSmooth.y = 0; camVelSmooth.z = 0;
  camVelSmooth.lx = 0; camVelSmooth.ly = 0; camVelSmooth.lz = 0;
  if (cue) {
    state.trackCueX = cue.x;
    state.trackCueZ = cue.z;
    state.shotActive.push(cue.id);
    const lead = 1.6 + state.shotPower * 3.6;
    const ax = cue.x + state.shotDirX * lead;
    const az = cue.z + state.shotDirZ * lead;
    state.shotBox = {
      minX: Math.min(cue.x, ax) - 0.92,
      maxX: Math.max(cue.x, ax) + 0.92,
      minZ: Math.min(cue.z, az) - 0.92,
      maxZ: Math.max(cue.z, az) + 0.92,
    };
  }
  state.freeCam = false;
  state.camMode = 'CUE';
  state.camYaw = angle;
  camera.fov = followFov();
}

function fireShot(angle, power, spinX, spinY) {
  const cue = cueBall();
  if (!cue || moving() || state.striking || state.placing || state.marksOpen) return false;
  if (!state.started) begin();
  if (state.placing) return false;
  const spd = shotSpeed(power);
  cue.vx = Math.sin(angle) * spd;
  cue.vz = -Math.cos(angle) * spd;
  applyStrikeSpin(cue, spinX == null ? state.spinX : spinX, spinY == null ? state.spinY : spinY);
  cue.banked = false;
  state.strikeOrigin = { x: cue.x, z: cue.z, angle };
  state.power = 0;
  state.charging = false;
  state.shotLive = true;
  state.shotLegal = false;
  state.shotFoul = false;
  state.firstHit = null;
  state.bankHits = 0;
  state.redsAtShot = redsLeftCount();
  state.shotPotted = [];
  state.foulWhy = '';
  state.needPlace = false;
  state.dHand = false;
  state.pocketHoldT = 0;
  for (const b of balls) {
    b.banked = false;
    b.travel = 0;
    b.startX = b.x;
    b.startZ = b.z;
  }
  cueThock(power);
  state.cueFade = 0.34;
  state.followThrough = FOLLOW_MS;
  state.jawRattle = false;
  if (state.pocketCamWant && state.pocketCamPocket) {
    state.pocketCamHold = true;
  }
  beginShotCamera(angle, cue, power);
  hidePosZone();
  sync();
  return true;
}

function shoot(angle, power) {
  if (state.turn !== 'PLAYER' && modeFlags().duel) return false;
  return fireShot(angle, power, state.spinX, state.spinY);
}

function beginStrike(angle, power, spinX, spinY) {
  if (moving() || state.striking || state.placing || state.marksOpen) return false;
  state.striking = true;
  state.strikeT = 0;
  state._strike = { angle, power, spinX: spinX == null ? state.spinX : spinX, spinY: spinY == null ? state.spinY : spinY };
  if (state.pocketCamOn && state.pocketCamWant && state.pocketCamPocket) state.pocketCamHold = true;
  beginShotCamera(angle, cueBall(), power);
  return true;
}

function respotCue(b) {
  const spots = [
    [0, BAULK_Z + D_R * 0.56],
    [-D_R * 0.42, BAULK_Z + D_R * 0.3],
    [D_R * 0.42, BAULK_Z + D_R * 0.3],
    [0, BAULK_Z + D_R * 0.22],
    [-D_R * 0.2, BAULK_Z + D_R * 0.62],
  ];
  for (const [x, z] of spots) {
    if (!occupied(x, z, b)) { b.x = x; b.z = z; return; }
  }
  b.x = spots[0][0];
  b.z = spots[0][1];
}
function respotHome(b) {
  if (b.kind === 'red') return;
  const tries = [[b.homeX, b.homeZ], [b.homeX + R * 2.3, b.homeZ], [b.homeX - R * 2.3, b.homeZ], [b.homeX, b.homeZ + R * 2.3]];
  for (const [x, z] of tries) {
    if (!occupied(x, z, b)) { b.x = x; b.z = z; return; }
  }
  b.x = b.homeX;
  b.z = b.homeZ;
}
function revive(b, place) {
  if (!balls.includes(b)) return;
  if (b.kind === 'red') return;
  showBall(b);
  b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
  b.immune = 0.35;
  b.pending = false;
  b.dropping = false;
  b.potted = false;
  place(b);
}
function afterRemoval() {
  if (!redsLeft() && state.on === 'RED') {
    state.on = 'COLOR';
    state.awaitingLastColour = true;
  } else if (!redsLeft() && state.on === 'COLOR' && state.redsAtShot > 0) {
    state.awaitingLastColour = true;
  }
  for (const b of balls) {
    if (b.kind === 'red' && (b.potted || b.dropping || !b.live)) {
      b.pending = false;
      if (!b.dropping) {
        b.live = false;
        b.mesh.visible = false;
        b.shadow.visible = false;
      }
    }
  }
}
function bankMult() {
  if (!modeFlags().bank) return 1;
  if (state.bankHits >= 2) return 3;
  if (state.bankHits >= 1) return 2;
  return 1;
}

function hidePosZone() {
  posRing.visible = false;
  posRing.material.opacity = 0;
}
function showPosZone() {
  hidePosZone();
}
function callout(text) {
  setBanner(text);
  setTimeout(() => { if (state.message === text) setBanner(''); }, 900);
}
function scheduleColorRespot(b) {
  if (!b || b.kind === 'red' || b.cue) return;
  b.pending = true;
  b.mustRespot = true;
  const token = ++b.token;
  setTimeout(() => {
    if (!balls.includes(b) || b.token !== token) return;
    b.pending = false;
    if (b.kind === 'red') return;
    if (b.kind === 'color' && (b.foulPot || b.mustRespot)) {
      revive(b, respotHome);
      b.mustRespot = false;
    }
  }, 560);
}
function pocketBall(b) {
  if (!b.live || b.dropping || b.potted) return;
  const legal = isLegal(b);
  const redsRemain = redsLeft();
  const n = nearestPocket(b);
  b.dropping = true;
  b.live = false;
  b.potted = !b.cue;
  b.dropT = 0;
  b.dropPocket = n.p;
  state.pocketHoldT = 0.45;
  state.pocketHoldX = n.p.x;
  state.pocketHoldZ = n.p.z;
  b.vx = 0;
  b.vz = 0;
  b.wx = 0;
  b.wy = 0;
  b.wz = 0;
  const pocketScheduledAt = performance.now();
  lastPocketDropDelayMs = 155;
  setTimeout(() => {
    lastPocketDropDelayMs = performance.now() - pocketScheduledAt;
    pocketThud();
  }, 155);
  const cpuShot = modeFlags().duel && state.turn === 'CPU';
  if (b.cue) {
    state.shotFoul = true;
    state.foulWhy = 'In-off';
    state.needPlace = true;
    b.potted = false;
    b.token += 1;
    b.pending = true;
    b.respawnIn = 0.72;
    broadcastToast('FOUL · IN-OFF — PLACE WHITE IN D', true);
    return;
  }
  state.shotPotted.push({ id: b.id, kind: b.kind, value: b.value, legal });
  const anyColourPhase = state.redsAtShot > 0 || state.awaitingLastColour;
  const respotColour = b.kind === 'color' && (anyColourPhase || !legal);
  if (legal) {
    const mult = cpuShot ? 1 : bankMult();
    const pts = b.value * mult;
    if (cpuShot) {
      state.cpuScore += pts;
      state.cpuBreak = (state.cpuBreak || 0) + pts;
      if (state.cpuBreak > state.highBreakCpu) state.highBreakCpu = state.cpuBreak;
    } else {
      state.score += pts;
      state.breakScore += pts;
      state.mult = mult;
      if (state.breakScore > state.highBreak) state.highBreak = state.breakScore;
    }
    state.shotLegal = true;
    const label = b.kind === 'red' ? 'Red' : colourTitle(b.id);
    logMark('Pot ' + label + ' +' + pts + (respotColour ? ' (respot)' : ''));
    if (b.kind === 'red') {
      state.on = 'COLOR';
      if (!redsLeft()) state.awaitingLastColour = true;
      b.token += 1;
      b.pending = false;
      broadcastToast('POT RED +' + pts, false);
    } else if (respotColour) {
      const lastColour = state.awaitingLastColour && state.redsAtShot === 0;
      state.on = redsLeft() ? 'RED' : 'COLOR';
      if (lastColour) state.awaitingLastColour = false;
      b.foulPot = false;
      scheduleColorRespot(b);
      const why = lastColour ? 'LAST COLOUR RESPOT' : 'RESPOTTED (REDS REMAIN)';
      broadcastToast('POT ' + (COLOUR_NAME[b.id] || b.id) + ' +' + pts + ' · ' + why, false);
    } else {
      b.foulPot = false;
      b.mustRespot = false;
      b.pending = false;
      state.on = 'COLOR';
      broadcastToast('POT ' + (COLOUR_NAME[b.id] || b.id) + ' +' + pts, false);
    }
  } else {
    state.shotFoul = true;
    const onLabel = ballOnLabel();
    const pottedName = b.kind === 'red' ? 'RED' : (COLOUR_NAME[b.id] || b.id);
    state.foulWhy = 'Potted ' + pottedName + ' on ' + onLabel;
    if (b.kind === 'red') {
      b.token += 1;
      b.pending = false;
    } else if (b.kind === 'color') {
      b.foulPot = true;
      scheduleColorRespot(b);
    }
  }
  afterRemoval();
}

function updateDrops(dt) {
  for (const b of balls) {
    if (b.dropping) {
      b.live = false;
      b.dropT += dt;
      const p = b.dropPocket || nearestPocket(b).p;
      b.x += (p.x - b.x) * Math.min(1, dt * 9);
      b.z += (p.z - b.z) * Math.min(1, dt * 9);
      if (b.dropT >= 0.48) {
        hideBall(b);
        b.mesh.visible = false;
        b.shadow.visible = false;
      }
    }
    if (b.cue && b.pending && !b.live && !b.dropping) {
      b.respawnIn = (b.respawnIn == null ? 0.2 : b.respawnIn) - dt;
      if (b.respawnIn <= 0) {
        b.pending = false;
        b.respawnIn = 0;
        revive(b, respotCue);
        state.needPlace = true;
      }
    }
  }
}

function slipOf(b) {
  return { x: b.vx + b.wz * R, z: b.vz - b.wx * R };
}
function setNaturalRoll(b) {
  b.wx = b.vz / R;
  b.wz = -b.vx / R;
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
    b.vx += -slip.z / Math.max(slipSp, 0.001) * swerve * 8;
    b.vz += slip.x / Math.max(slipSp, 0.001) * swerve * 8;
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

function nearestPocket(b) {
  let best = null;
  let bestD = 1e9;
  for (const p of pockets) {
    const d = Math.hypot(p.x - b.x, p.z - b.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { p: best, d: bestD };
}
function inMouth(b) {
  const n = nearestPocket(b);
  return n.d < n.p.jaw ? n.p : null;
}

function tryPocket(b) {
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
  pocketBall(b);
  return true;
}

function hitKnuckles(b) {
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
        railThump(Math.abs(vn));
      }
    }
  }
}

function pocketMouth(b) {
  for (const p of pockets) {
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
function hitRails(b) {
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
  if (!hit) return;
  railThump(impact);
  if (modeFlags().bank && state.turn === 'PLAYER' && state.shotLive) {
    b.banked = true;
    state.bankHits = Math.min(4, state.bankHits + 1);
  }
}

function collideBalls(a, b) {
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
  if (modeFlags().bank && (a.banked || b.banked || state.bankHits > 0)) {
    a.banked = true;
    b.banked = true;
  }
  if ((a.cue || b.cue) && !state.firstHit) {
    const other = a.cue ? b : a;
    state.firstHit = other.id;
    state.followKind = 'ball';
    state.followBallId = other.id;
    camLeadSmooth.vx = other.vx;
    camLeadSmooth.vz = other.vz;
    if (!isLegal(other)) state.shotFoul = true;
  }
  clack(Math.abs(closing), a, b);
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

function advanceBalls(h) {
  for (const b of balls) {
    if (!b.live || b.dropping) continue;
    b.x += b.vx * h;
    b.z += b.vz * h;
    b.travel = (b.travel || 0) + Math.hypot(b.vx, b.vz) * h;
    integrateCloth(b, h);
    if (b.immune > 0) b.immune -= h;
  }
}

function resolveContacts() {
  const live = living();
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) collideBalls(live[i], live[j]);
  }
  for (const b of live) {
    if (!b.live || b.dropping) continue;
    hitKnuckles(b);
    if (!tryPocket(b) && b.live && !b.dropping) hitRails(b);
  }
}

function stepPhysics(dt) {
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
      const live = living();
      for (let i = 0; i < live.length; i++) {
        for (let j = i + 1; j < live.length; j++) {
          const t = toiBalls(live[i], live[j], remain);
          if (t != null && t < toi) toi = t;
        }
      }
      if (toi < remain - 1e-7 && toi > 1e-7) {
        advanceBalls(toi);
        resolveContacts();
        remain -= toi;
      } else {
        advanceBalls(remain);
        resolveContacts();
        remain = 0;
      }
    }
  }
}

function settleFoulMarks() {
  if (!state.shotFoul) return;
  const first = state.firstHit ? ballById(state.firstHit) : null;
  let why = state.foulWhy || '';
  if (!why) {
    if (!first) why = 'Miss';
    else if (state.on === 'RED' && first.kind !== 'red') why = 'Hit ' + (COLOUR_NAME[first.id] || first.id) + ' on Red';
    else if (anyColourOn() && first.kind === 'red') why = 'Hit Red on Colour';
    else if (!redsLeft() && !state.awaitingLastColour && first.kind === 'color') {
      const n = nextColor();
      why = n && first.id !== n.id ? ('Hit ' + (COLOUR_NAME[first.id] || first.id) + ' on ' + COLOUR_NAME[n.id]) : 'Foul';
    } else why = 'Foul';
  }
  const illegalPot = (state.shotPotted || []).find((p) => !p.legal);
  const pts = foulTariff({
    ballOn: ballOnValue(),
    struck: first ? first.value : 0,
    potted: illegalPot ? illegalPot.value : (why === 'In-off' ? ballOnValue() : 0),
  });
  const offender = state.turn;
  if (modeFlags().duel) {
    if (offender === 'PLAYER') state.cpuScore += pts;
    else state.score += pts;
  }
  const respotNote = illegalPot && illegalPot.kind === 'color' ? ' (RESPOTTED)' : '';
  const toast = 'FOUL +' + pts + ' · ' + String(why).toUpperCase() + respotNote;
  logMark(toast);
  broadcastToast(toast, true);
  if (offender === 'PLAYER') state.breakScore = 0;
  else state.cpuBreak = 0;
}
function evaluateTurn() {
  if (!state.shotLive || moving() || pendingAny() || state.striking) return;
  if (state.pocketHoldT > 0) return;
  ensureCueReady();
  if (!cueBall() && !state.needPlace) return;
  if (state.firstHit == null && !state.shotFoul) {
    state.shotFoul = true;
    state.foulWhy = state.foulWhy || 'Miss';
  }
  if (state.shotFoul) settleFoulMarks();
  const keep = state.shotLegal && !state.shotFoul;
  if (!keep) {
    hidePosZone();
    state.on = redsLeft() ? 'RED' : 'COLOR';
  }
  state.jawRattle = false;
  state.tracking = false;
  state.shotLive = false;
  state.pocketCamHold = false;
  state.pocketCamWant = false;
  state.pocketCamCool = 0.62;
  state.trackT = 1;
  state.followKind = 'cue';
  state.followBallId = null;
  if (state.camMode !== 'TOP') {
    state.freeCam = false;
    state.spinZoom = false;
    state.camMode = 'CUE';
    state.camYaw = state.aim;
    state.camElev = cueCamElev();
    state.camDist = cueCamDist();
  }
  state.bankHits = 0;
  for (const b of balls) b.banked = false;
  if (modeFlags().duel) {
    if (!keep) {
      state.turn = state.turn === 'PLAYER' ? 'CPU' : 'PLAYER';
      setBanner(state.turn === 'PLAYER' ? 'YOUR TURN' : 'CPU TURN');
      setTimeout(() => {
        if (state.message === 'YOUR TURN' || state.message === 'CPU TURN') setBanner('');
      }, 900);
      if (state.turn === 'CPU') {
        state.cpuPhase = 'think';
        state.cpuT = 0.55;
        state.cpuFraming = true;
      } else {
        state.cpuPhase = 'idle';
        state.cpuFraming = false;
      }
    } else if (state.turn === 'CPU') {
      state.cpuPhase = 'think';
      state.cpuT = 0.45;
      state.cpuFraming = true;
    }
  } else if (!keep) {
    state.cpuBreak = 0;
  }
  if (state.needPlace || !cueBall()) {
    if (modeFlags().duel && state.turn === 'CPU') cpuPlaceInD();
    else enterPlaceD(state.needPlace ? 'In-off — place white in the D' : '');
  }
}

function hideAim() {
  aimRibbon.visible = false;
  previewRibbon.visible = false;
  previewBank.visible = false;
  plantRibbon.visible = false;
  plantRibbon2.visible = false;
  ghost.visible = false;
  ghost2.visible = false;
  ghost3.visible = false;
  tangentTick.visible = false;
  hideGoldTicks();
  state.aimPath = null;
  if (!state.shotLive && !state.striking && !state.pocketCamHold) {
    state.pocketCamWant = false;
  }
}
function railCast(x, z, dx, dz, maxDist) {
  const lx = limX();
  const lz = limZ();
  let best = maxDist;
  let side = '';
  if (dx > 0.001) { const t = (lx - x) / dx; if (t > 0 && t < best) { best = t; side = 'x'; } }
  if (dx < -0.001) { const t = (-lx - x) / dx; if (t > 0 && t < best) { best = t; side = 'x'; } }
  if (dz > 0.001) { const t = (lz - z) / dz; if (t > 0 && t < best) { best = t; side = 'z'; } }
  if (dz < -0.001) { const t = (-lz - z) / dz; if (t > 0 && t < best) { best = t; side = 'z'; } }
  return { t: best, side };
}
function pathCast(x, z, dx, dz, maxDist) {
  const rail = railCast(x, z, dx, dz, maxDist);
  let best = rail.t;
  let pocket = null;
  for (const p of pockets) {
    const ox = p.x - x;
    const oz = p.z - z;
    const proj = ox * dx + oz * dz;
    if (proj <= 0.02 || proj > maxDist + p.wellR) continue;
    const closest = Math.hypot(ox - dx * proj, oz - dz * proj);
    const wellR = p.wellR;
    if (closest >= wellR) continue;
    // Exact straight-ray entry into the pocket well — no mouth/center snap.
    const back = Math.sqrt(Math.max(0, wellR * wellR - closest * closest));
    const tEnter = proj - back;
    // Pocket wells sit beyond the cushion ball-centre limit, so a well hit
    // must win even when tEnter is past the rail stop.
    if (tEnter > 0.02 && tEnter < maxDist && (!pocket || tEnter < best)) {
      best = tEnter;
      pocket = p;
    }
  }
  if (pocket) return { t: best, side: '', pocket };
  return { t: rail.t, side: rail.side, pocket: null };
}
function firstBallHit(x, z, dirx, dirz, ignore, includeCue) {
  let best = 14;
  let hitBall = null;
  const cast = pathCast(x, z, dirx, dirz, best);
  best = cast.t;
  const ignoreIds = ignore instanceof Set ? ignore : null;
  for (const b of balls) {
    if (!b.live || b.dropping) continue;
    if (!includeCue && b.cue) continue;
    if (ignoreIds) {
      if (ignoreIds.has(b.id)) continue;
    } else if (b === ignore) continue;
    const ox = b.x - x;
    const oz = b.z - z;
    const proj = ox * dirx + oz * dirz;
    if (proj <= 0) continue;
    const closest = Math.hypot(ox - dirx * proj, oz - dirz * proj);
    if (closest < R * 2) {
      const back = Math.sqrt(Math.max(0, (R * 2) * (R * 2) - closest * closest));
      const t = proj - back;
      if (t > 0.02 && t < best) { best = t; hitBall = b; }
    }
  }
  return { t: best, hitBall, cast };
}
function placeGhost(ring, x, z, opacity) {
  ring.position.set(x, RIBBON_Y + 0.0014, z);
  ring.visible = true;
  ring.material.opacity = opacity;
  const backing = ring.children.find((c) => c.userData && c.userData.aimBacking);
  if (backing) backing.material.opacity = Math.min(0.96, opacity + 0.04);
}
function chainDir(fromX, fromZ, ball) {
  const ox = ball.x - fromX;
  const oz = ball.z - fromZ;
  const ol = Math.hypot(ox, oz) || 1;
  return { dx: ox / ol, dz: oz / ol };
}

function predictAim() {
  const cue = cueBall() || cueBallAny();
  const aiming = cue && cue.live && !cue.dropping && !moving() && !state.striking && !state.shotLive
    && state.followThrough <= 0 && state.cueFade <= 0 && !state.spinZoom && !state.placing && !state.marksOpen;
  if (!aiming) { hideAim(); return; }
  plantRibbon.visible = false;
  plantRibbon2.visible = false;
  ghost2.visible = false;
  ghost3.visible = false;
  tangentTick.visible = false;
  hideGoldTicks();
  const dirx = Math.sin(state.aim);
  const dirz = -Math.cos(state.aim);
  const hit = firstBallHit(cue.x, cue.z, dirx, dirz, cue);
  const hx = cue.x + dirx * hit.t;
  const hz = cue.z + dirz * hit.t;
  setAimLine(aimRibbon, cue.x, cue.z, hx, hz, AIM_Y);
  aimRibbon.material.opacity = 1;
  aimRibbon.visible = true;
  placeGhost(ghost, hx, hz, 0.98);
  if (hit.hitBall) {
    const first = chainDir(hx, hz, hit.hitBall);
    const pdx = first.dx;
    const pdz = first.dz;
    const ignore = new Set([cue.id, hit.hitBall.id]);
    const hit2 = firstBallHit(hit.hitBall.x, hit.hitBall.z, pdx, pdz, ignore, true);
    const ex = hit.hitBall.x + pdx * hit2.t;
    const ez = hit.hitBall.z + pdz * hit2.t;
    const destX = ex;
    const destZ = ez;
    const destPocket = !hit2.hitBall && hit2.cast && hit2.cast.pocket ? hit2.cast.pocket : null;
    setAimLine(previewRibbon, hit.hitBall.x, hit.hitBall.z, destX, destZ, AIM_Y);
    previewRibbon.material.color.setHex(0xffdf4d);
    previewRibbon.material.opacity = 1;
    previewRibbon.visible = true;
    placeGoldTicks(hit.hitBall.x, hit.hitBall.z, destX, destZ, AIM_Y);
    state.aimPath = {
      cueX: cue.x, cueZ: cue.z,
      objX: hit.hitBall.x, objZ: hit.hitBall.z,
      destX, destZ,
      pocketX: destPocket ? destPocket.x : destX,
      pocketZ: destPocket ? destPocket.z : destZ,
      pocket: !!destPocket,
      lineEndX: destX, lineEndZ: destZ,
    };
    if (hit2.hitBall) {
      placeGhost(ghost2, ex, ez, 0.64);
      const second = chainDir(ex, ez, hit2.hitBall);
      ignore.add(hit2.hitBall.id);
      const hit3 = firstBallHit(hit2.hitBall.x, hit2.hitBall.z, second.dx, second.dz, ignore, true);
      const e2x = hit2.hitBall.x + second.dx * hit3.t;
      const e2z = hit2.hitBall.z + second.dz * hit3.t;
      const plantPocket = !hit3.hitBall && hit3.cast && hit3.cast.pocket ? hit3.cast.pocket : null;
      setAimLine(plantRibbon, hit2.hitBall.x, hit2.hitBall.z, e2x, e2z, AIM_Y);
      plantRibbon.material.color.setHex(0x5ef5ff);
      plantRibbon.material.opacity = 1;
      plantRibbon.visible = true;
      if (hit3.hitBall) {
        placeGhost(ghost3, e2x, e2z, 0.50);
        const third = chainDir(e2x, e2z, hit3.hitBall);
        ignore.add(hit3.hitBall.id);
        const hit4 = firstBallHit(hit3.hitBall.x, hit3.hitBall.z, third.dx, third.dz, ignore, true);
        const e3x = hit3.hitBall.x + third.dx * hit4.t;
        const e3z = hit3.hitBall.z + third.dz * hit4.t;
        const plantPocket2 = !hit4.hitBall && hit4.cast && hit4.cast.pocket ? hit4.cast.pocket : null;
        setAimLine(plantRibbon2, hit3.hitBall.x, hit3.hitBall.z, e3x, e3z, AIM_Y);
        plantRibbon2.material.color.setHex(0x5ef5ff);
        plantRibbon2.material.opacity = 1;
        plantRibbon2.visible = true;
      }
    }
    const ndot = dirx * pdx + dirz * pdz;
    let tx = dirx - pdx * ndot;
    let tz = dirz - pdz * ndot;
    tx += dirx * state.spinY * 0.62;
    tz += dirz * state.spinY * 0.62;
    tx += -pdz * state.spinX * 0.22;
    tz += pdx * state.spinX * 0.22;
    let tl = Math.hypot(tx, tz);
    if (tl < 0.05) {
      if (state.spinY < -0.08) { tx = -dirx; tz = -dirz; }
      else if (state.spinY > 0.08) { tx = dirx; tz = dirz; }
      else { tx = -pdz; tz = pdx; }
      tl = Math.hypot(tx, tz) || 1;
    }
    tx /= tl; tz /= tl;
    const cueTravel = pathCast(hx, hz, tx, tz, 14);
    const cueLen = Math.max(0.42, Math.min(cueTravel.t, state.spinY < -0.08 ? 1.6 : 14));
    setAimLine(previewBank, hx, hz, hx + tx * cueLen, hz + tz * cueLen, AIM_Y);
    previewBank.material.color.setHex(0xfffdf8);
    previewBank.material.opacity = 1;
    previewBank.visible = true;
    placeTangentTick(hx, hz, tx, tz, AIM_Y);
  } else {
    let rx = dirx;
    let rz = dirz;
    if (hit.cast.side === 'x') rx *= -1;
    if (hit.cast.side === 'z') rz *= -1;
    rx += -dirz * state.spinX * 0.18;
    rz += dirx * state.spinX * 0.18;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    const bounce = pathCast(hx, hz, rx, rz, 14);
    setAimLine(previewRibbon, hx, hz, hx + rx * bounce.t, hz + rz * bounce.t, AIM_Y);
    previewRibbon.material.color.setHex(0xffdf4d);
    previewRibbon.material.opacity = 1;
    previewRibbon.visible = true;
    placeGoldTicks(hx, hz, hx + rx * bounce.t, hz + rz * bounce.t, AIM_Y);
    previewBank.visible = false;
    tangentTick.visible = false;
    state.aimPath = {
      cueX: cue.x, cueZ: cue.z,
      objX: hx, objZ: hz,
      destX: hx + rx * bounce.t, destZ: hz + rz * bounce.t,
      pocketX: hx + rx * bounce.t, pocketZ: hz + rz * bounce.t,
      pocket: false,
      lineEndX: hx, lineEndZ: hz,
    };
  }
  updatePocketCamIntent();
}

function ribbonEnds(line) {
  if (!line || !line.visible) return null;
  const hx = Math.sin(line.rotation.y) * line.scale.z * 0.5;
  const hz = Math.cos(line.rotation.y) * line.scale.z * 0.5;
  return {
    x1: line.position.x - hx, z1: line.position.z - hz,
    x2: line.position.x + hx, z2: line.position.z + hz,
  };
}
function distPointToSeg(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len2 = dx * dx + dz * dz;
  let t = len2 > 1e-8 ? ((px - x1) * dx + (pz - z1) * dz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t));
}
function nearestPocketToSeg(seg) {
  if (!seg) return null;
  let best = null;
  let bestD = POCKET_CAM_NEAR;
  for (const p of pockets) {
    const d = distPointToSeg(p.x, p.z, seg.x1, seg.z1, seg.x2, seg.z2);
    if (d < bestD) {
      bestD = d;
      best = { pocket: p, dist: d, ax: seg.x2 - seg.x1, az: seg.z2 - seg.z1 };
    }
  }
  return best;
}
function updatePocketCamIntent() {
  if (state.pocketCamHold || state.shotLive || state.striking) return;
  if (!state.pocketCamOn || state.pocketCamCool > 0) {
    state.pocketCamWant = false;
    return;
  }
  const segs = [ribbonEnds(plantRibbon2), ribbonEnds(plantRibbon), ribbonEnds(previewRibbon)];
  let hit = null;
  for (const seg of segs) {
    hit = nearestPocketToSeg(seg);
    if (hit) break;
  }
  if (hit) {
    state.pocketCamWant = true;
    state.pocketCamPocket = hit.pocket;
    const al = Math.hypot(hit.ax, hit.az) || 1;
    state.pocketCamAx = hit.ax / al;
    state.pocketCamAz = hit.az / al;
  } else {
    state.pocketCamWant = false;
  }
}

function pathClear(x1, z1, x2, z2, ignoreA, ignoreB) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  for (const b of balls) {
    if (!b.live || b === ignoreA || b === ignoreB) continue;
    const ox = b.x - x1;
    const oz = b.z - z1;
    const proj = ox * ux + oz * uz;
    if (proj <= 0.05 || proj >= len - 0.05) continue;
    const closest = Math.hypot(ox - ux * proj, oz - uz * proj);
    if (closest < R * 2.02) return false;
  }
  return true;
}

function cpuChooseShot() {
  const cue = cueBall();
  if (!cue) return { aim: 0, power: 0.4, spinX: 0, spinY: 0 };
  const legal = balls.filter((b) => b.live && isLegal(b));
  let best = null;
  for (const target of legal) {
    for (const p of pockets) {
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
      if (cut < 0.28) continue;
      if (!pathClear(cue.x, cue.z, gx, gz, cue, target)) continue;
      if (!pathClear(target.x, target.z, p.x, p.z, cue, target)) continue;
      const score = cut * 3.2 - clen * 0.12 - plen * 0.08 + (target.kind === 'red' ? 0.2 : 0.05);
      if (!best || score > best.score) {
        best = {
          score,
          aim: Math.atan2(cdx, -cdz),
          power: THREE.MathUtils.clamp(0.28 + clen * 0.07 + plen * 0.05, 0.32, 0.78),
          spinX: 0,
          spinY: cut > 0.92 ? 0 : 0.28,
        };
      }
    }
  }
  if (best) return best;
  const target = legal[0] || balls.find((b) => b.live && !b.cue);
  if (!target) return { aim: 0, power: 0.35, spinX: 0, spinY: 0 };
  return {
    aim: Math.atan2(target.x - cue.x, -(target.z - cue.z)),
    power: 0.38,
    spinX: 0,
    spinY: 0,
  };
}

function cpuThink(dt) {
  if (!modeFlags().duel || !state.started || state.turn !== 'CPU') {
    if (state.turn !== 'CPU') state.cpuFraming = false;
    return;
  }
  if (state.placing || state.needPlace) {
    cpuPlaceInD();
    return;
  }
  if (moving() || pendingAny() || state.shotLive || state.striking) return;
  state.cpuFraming = true;
  if (state.cpuPhase === 'idle') {
    state.cpuPhase = 'think';
    state.cpuT = 0.4;
  }
  if (state.cpuPhase === 'think') {
    state.cpuT -= dt;
    if (state.cpuT <= 0) {
      const shot = cpuChooseShot();
      state.cpuAim = shot.aim;
      state.cpuPower = shot.power;
      state.cpuSpinX = shot.spinX || 0;
      state.cpuSpinY = shot.spinY || 0;
      state.cpuPhase = 'aim';
      state.cpuT = 0.7;
    }
    return;
  }
  if (state.cpuPhase === 'aim') {
    let d = state.cpuAim - state.aim;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    state.aim += d * Math.min(1, dt * 4.2);
    state.cpuT -= dt;
    if (state.cpuT <= 0) {
      state.aim = state.cpuAim;
      state.cpuPhase = 'pull';
      state.cpuT = 0.42;
    }
    return;
  }
  if (state.cpuPhase === 'pull') {
    state.cpuT -= dt;
    state.charging = true;
    state.power = THREE.MathUtils.clamp(1 - Math.max(0, state.cpuT) / 0.42, 0, 1) * state.cpuPower;
    if (state.cpuT <= 0) {
      state.charging = false;
      beginStrike(state.aim, state.cpuPower, state.cpuSpinX, state.cpuSpinY);
      state.cpuPhase = 'watch';
    }
  }
}

function startNextFrame() {
  const carriedBreak = state.breakScore;
  const carriedScore = state.score;
  const carriedCpu = state.cpuScore;
  const spinX = state.spinX;
  const spinY = state.spinY;
  const aim = state.aim;
  const cam = state.camMode;
  const clothId = state.cloth;
  const cueId = state.cueStyle;
  state.rack += 1;
  rackBalls();
  state.breakScore = carriedBreak;
  state.score = carriedScore;
  state.cpuScore = carriedCpu;
  state.spinX = spinX;
  state.spinY = spinY;
  state.spin = spinLabel();
  state.aim = aim;
  state.camMode = cam;
  state.cloth = clothId;
  state.cueStyle = cueId;
  state.on = 'RED';
  setBanner('CLEARANCE');
  setTimeout(() => { if (state.message === 'CLEARANCE') setBanner(''); }, 900);
  enterPlaceD('New frame — place white in the D');
}
function checkClearance() {
  if (!state.started || moving() || pendingAny() || state.shotLive || state.placing || state.frameOver) return;
  const black = ballById('black');
  const coloursRemain = balls.some((b) => b.kind === 'color' && ((b.live || b.dropping) && !b.potted));
  if (redsLeft() || coloursRemain) return;
  if (modeFlags().duel && black && Math.round(state.score) === Math.round(state.cpuScore)) {
    black.foulPot = false;
    black.potted = false;
    revive(black, respotHome);
    state.on = 'COLOR';
    logMark('Tie — black respotted');
    setBanner('RESPOT BLACK');
    setTimeout(() => { if (state.message === 'RESPOT BLACK') setBanner(''); }, 900);
    return;
  }
  logMark('Frame complete');
  if (modeFlags().duel) {
    if (Math.round(state.score) > Math.round(state.cpuScore)) state.framesPlayer += 1;
    else if (Math.round(state.cpuScore) > Math.round(state.score)) state.framesCpu += 1;
  } else {
    state.framesPlayer += 1;
  }
  state.frameOver = true;
  setBanner('FRAME COMPLETE');
  setTimeout(() => {
    if (!state.frameOver || !state.started) return;
    startNextFrame();
  }, 2400);
}

function strikeAnchorCue(cue) {
  const origin = state.strikeOrigin;
  if (!origin) return cue;
  return { x: origin.x, z: origin.z, live: true, cue: true };
}
function updateCueMesh(dt) {
  const cue = cueBall();
  const aiming = cue && !moving() && state.started && !state.modesOpen && !state.styleOpen && !state.placing && !state.marksOpen;
  const pulling = state.charging || state.cpuPhase === 'pull';
  if (state.striking) {
    state.strikeT += dt * 1000;
    const u = Math.min(1, state.strikeT / STRIKE_MS);
    const ease = u * u * (3 - 2 * u);
    const pull = forceRatio(state._strike ? state._strike.power : 0.5) * 0.56;
    const back = R + 0.028 + pull * (1 - ease);
    placeCueMesh(cue, state._strike ? state._strike.angle : state.aim, back, 1);
    if (state.strikeT >= STRIKE_MS) {
      const s = state._strike;
      state.striking = false;
      if (s) fireShot(s.angle, s.power, s.spinX, s.spinY);
      state._strike = null;
    }
    return;
  }
  if (state.followThrough > 0) {
    state.followThrough -= dt * 1000;
    const u = 1 - Math.max(0, state.followThrough) / FOLLOW_MS;
    const origin = state.strikeOrigin;
    const anchor = strikeAnchorCue(cue);
    const back = R + 0.028 - u * 0.10;
    if (anchor) placeCueMesh(anchor, origin ? origin.angle : state.aim, back, 1, cue);
    if (state.followThrough <= 0) state.cueFade = 0.28;
    return;
  }
  if (state.cueFade > 0) {
    state.cueFade -= dt;
    const origin = state.strikeOrigin;
    const anchor = strikeAnchorCue(cue);
    if (anchor) placeCueMesh(anchor, origin ? origin.angle : state.aim, R + 0.028 - 0.10, Math.max(0, state.cueFade / 0.28), cue);
    if (state.cueFade <= 0) {
      cueGroup.visible = false;
      spinGrid.visible = false;
      cueTipReticle.visible = false;
      state.strikeOrigin = null;
    }
    return;
  }
  if (!aiming || (modeFlags().duel && state.turn === 'CPU' && state.cpuPhase === 'think')) {
    if (!(modeFlags().duel && state.turn === 'CPU' && (state.cpuPhase === 'aim' || state.cpuPhase === 'pull'))) {
      if (!aiming) cueGroup.visible = false;
    }
  }
  if (cue && !moving() && (state.started || true) && !state.placing) {
    const showCpu = modeFlags().duel && state.turn === 'CPU' && (state.cpuPhase === 'aim' || state.cpuPhase === 'pull' || state.cpuPhase === 'think');
    const showPlayer = !modeFlags().duel || state.turn === 'PLAYER';
    if ((showPlayer || showCpu) && !moving()) {
      const pull = pulling ? forceRatio(state.power) * 0.56 : 0;
      placeCueMesh(cue, state.aim, R + 0.028 + pull, 1);
      return;
    }
  }
  cueGroup.visible = false;
  spinGrid.visible = false;
}
function updateSpinGrid(cue, angle) {
  const show = !!(state.spinZoom && cue && cue.live && !moving() && !state.striking && !state.shotLive);
  spinGrid.visible = show;
  if (!show) return;
  const dirx = Math.sin(angle);
  const dirz = -Math.cos(angle);
  const face = Math.sqrt(Math.max(0.08, 1 - state.spinX * state.spinX - state.spinY * state.spinY));
  spinGrid.position.set(
    cue.x - dirx * (R * face),
    R,
    cue.z - dirz * (R * face)
  );
  spinGrid.up.set(0, 1, 0);
  spinGrid.lookAt(cue.x - dirx * 2, R, cue.z - dirz * 2);
  spinDot.position.set(state.spinX * R, state.spinY * R, 0.001);
}

function shaftRadiusAt(distFromTip) {
  if (distFromTip < 0.04) return CUE_TIP_R;
  if (distFromTip < 1.22) return CUE_SHAFT_TIP_R + (CUE_SHAFT_BUTT_R - CUE_SHAFT_TIP_R) * ((distFromTip - 0.04) / 1.18);
  if (distFromTip < 1.32) return CUE_SPLICE_R;
  return CUE_BUTT_R;
}
function overMahoganyRail(x, z, radius) {
  const r = radius || 0.04;
  const innerX = HALF_W + 0.034;
  const innerZ = HALF_L + 0.034;
  const outerX = HALF_W + RAIL_OUTER;
  const outerZ = HALF_L + RAIL_OUTER;
  const overSide = Math.abs(x) + r * 0.15 >= innerX && Math.abs(x) - r <= outerX && Math.abs(z) <= HALF_L + RAIL_OUTER;
  const overEnd = Math.abs(z) + r * 0.15 >= innerZ && Math.abs(z) - r <= outerZ && Math.abs(x) <= HALF_W + RAIL_OUTER;
  return overSide || overEnd;
}
function ballClearY(dist, rad) {
  if (dist > R + rad + 0.012) return 0;
  if (dist <= R) return 2 * R + rad + 0.026;
  const edge = THREE.MathUtils.clamp((dist - R) / Math.max(1e-6, rad + 0.012), 0, 1);
  const chord = Math.sqrt(Math.max(0, R * R - Math.min(R, dist) * Math.min(R, dist)));
  const top = (2 * R) * (1 - edge) + (R + chord) * edge;
  return top + rad + 0.026;
}
function cueBridgePitch(cue, angle, back, ignoreCue) {
  const dirx = Math.sin(angle);
  const dirz = -Math.cos(angle);
  const tipY = R + state.spinY * R;
  const tipBack = Math.max(0.02, back - 0.01);
  const tipX = cue.x - dirx * tipBack;
  const tipZ = cue.z - dirz * tipBack;
  let railNeed = CUE_PITCH_MIN;
  let ballNeed = CUE_PITCH_MIN;
  for (let d = 0.02; d <= CUE_LEN; d += 0.01) {
    const x = tipX - dirx * d;
    const z = tipZ - dirz * d;
    const rad = shaftRadiusAt(d);
    if (overMahoganyRail(x, z, rad)) {
      const clearY = RAIL_TOP_Y + rad + CUE_SHAFT_CLEAR;
      const rise = clearY - tipY;
      if (rise > 0) {
        const ang = Math.atan2(rise, Math.max(0.03, d));
        if (ang > railNeed) railNeed = ang;
      }
    }
    for (const b of balls) {
      if (b === cue || b === ignoreCue || b.cue || !b.live || b.dropping || b.potted) continue;
      if (Math.abs(b.x) > HALF_W + 0.8 || Math.abs(b.z) > HALF_L + 0.8) continue;
      const dist = Math.hypot(x - b.x, z - b.z);
      const clearY = ballClearY(dist, rad);
      if (clearY <= 0) continue;
      const rise = clearY - tipY;
      if (rise <= 0) continue;
      const ang = Math.atan2(rise, Math.max(0.03, d));
      if (ang > ballNeed) ballNeed = ang;
    }
  }
  const rail = Math.min(railNeed, CUE_PITCH_RAIL_MAX);
  const ballsNeed = Math.min(ballNeed, CUE_PITCH_MAX);
  return THREE.MathUtils.clamp(Math.max(CUE_PITCH_MIN, rail, ballsNeed), CUE_PITCH_MIN, CUE_PITCH_MAX);
}
function firstCueObstruction(cue, angle, back, pitch, ignoreCue) {
  const dirx = Math.sin(angle);
  const dirz = -Math.cos(angle);
  const tipY = R + state.spinY * R;
  const tipBack = Math.max(0.02, back - 0.01);
  let first = CUE_LEN;
  for (let d = 0.04; d <= CUE_LEN; d += 0.012) {
    const x = cue.x - dirx * (tipBack + d);
    const z = cue.z - dirz * (tipBack + d);
    const y = tipY + Math.tan(pitch) * d;
    const rad = shaftRadiusAt(d);
    if (overMahoganyRail(x, z, rad) && y - rad < RAIL_TOP_Y + CUE_SHAFT_CLEAR) {
      first = Math.min(first, d);
      break;
    }
    for (const b of balls) {
      if (b === cue || b === ignoreCue || !b.live || b.dropping || b.potted) continue;
      if (Math.abs(b.x) > HALF_W + 0.8 || Math.abs(b.z) > HALF_L + 0.8) continue;
      const dist = Math.hypot(x - b.x, z - b.z);
      if (dist <= R + rad + 0.01 && y - rad < 2 * R) {
        first = Math.min(first, d);
        b._ghostCue = true;
      }
    }
  }
  return first;
}
function placeCueMesh(cue, angle, back, opacity, ignoreCue) {
  if (!cue) { cueGroup.visible = false; chalkDot.visible = false; spinGrid.visible = false; cueTipReticle.visible = false; return; }
  cueGroup.visible = opacity > 0.02;
  const dirx = Math.sin(angle);
  const dirz = -Math.cos(angle);
  const rightx = Math.cos(angle);
  const rightz = Math.sin(angle);
  const ox = state.spinX * R;
  const oy = state.spinY * R;
  const yaw = Math.atan2(-dirx, -dirz);
  const pitch = cueBridgePitch(cue, angle, back, ignoreCue);
  // Shaft stays parallel to the shot axis in plan; pitch elevates the butt to clear rail wood.
  cueGroup.position.set(
    cue.x - dirx * back + rightx * ox,
    R + oy,
    cue.z - dirz * back + rightz * ox
  );
  cueGroup.rotation.order = 'YXZ';
  cueGroup.rotation.set(0, yaw, 0);
  cueGroup.updateMatrixWorld(true);
  const tipFlat = cueTipWorld();
  cueGroup.rotation.set(-pitch, yaw, 0);
  cueGroup.updateMatrixWorld(true);
  const tipTilt = cueTipWorld();
  cueGroup.position.x += tipFlat.x - tipTilt.x;
  cueGroup.position.y += tipFlat.y - tipTilt.y;
  cueGroup.position.z += tipFlat.z - tipTilt.z;
  cueGroup.updateMatrixWorld(true);
  for (const b of balls) {
    b._ghostCue = false;
    if (b.mesh && b.mesh.material) {
      b.mesh.material.transparent = false;
      b.mesh.material.opacity = 1;
    }
  }
  const clip = firstCueObstruction(cue, angle, back, pitch, ignoreCue);
  cueButt.visible = clip > 1.18;
  cueSplice.visible = clip > 0.98;
  cueRingA.visible = clip > 1.28;
  cueRingB.visible = clip > 1.62;
  cueShaft.visible = clip > 0.18;
  for (const b of balls) {
    if (!b._ghostCue || !b.mesh || !b.mesh.material) continue;
    b.mesh.material.transparent = true;
    b.mesh.material.opacity = 0.28;
  }
  cueGroup.traverse((obj) => {
    if (!obj.material) return;
    if (obj === cueOutline) {
      obj.material.transparent = true;
      obj.material.opacity = 0.14 * opacity;
      obj.material.depthWrite = false;
      return;
    }
    obj.material.transparent = opacity < 0.99;
    obj.material.opacity = opacity;
  });
  const showDot = opacity > 0.4 && !moving() && (state.spinZoom || Math.hypot(state.spinX, state.spinY) > 0.04);
  chalkDot.visible = showDot && !state.spinZoom;
  cueTipReticle.visible = !!(state.spinZoom && opacity > 0.4);
  const face = Math.sqrt(Math.max(0.08, 1 - state.spinX * state.spinX - state.spinY * state.spinY));
  const contactX = cue.x - dirx * R * face + rightx * ox;
  const contactY = R + oy;
  const contactZ = cue.z - dirz * R * face + rightz * ox;
  if (showDot) {
    chalkDot.position.set(contactX, contactY, contactZ);
  }
  if (state.spinZoom) {
    const tip = cueTipWorld();
    cueGroup.position.x += contactX - tip.x;
    cueGroup.position.y += contactY - tip.y;
    cueGroup.position.z += contactZ - tip.z;
    cueGroup.updateMatrixWorld(true);
  }
  updateSpinGrid(cue, angle);
}

const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();
function syncMeshes(dt) {
  for (const b of balls) {
    const showing = b.dropping || (b.live && !b.potted);
    b.mesh.visible = showing;
    b.shadow.visible = b.live && !b.dropping && !b.potted;
    if (!showing) continue;
    const dropY = b.dropping ? R - Math.min(0.42, b.dropT * 0.92) : R;
    b.mesh.position.set(b.x, dropY, b.z);
    b.shadow.position.set(b.x, 0.012, b.z);
    const wx = b.wx;
    const wy = b.wy;
    const wz = b.wz;
    const mag = Math.hypot(wx, wy, wz);
    if (mag > 1e-5) {
      _axis.set(wx / mag, wy / mag, wz / mag);
      _q.setFromAxisAngle(_axis, mag * dt);
      b.mesh.quaternion.premultiply(_q);
    }
  }
}

function clampElev(e) {
  return THREE.MathUtils.clamp(e, ELEV_MIN, ELEV_MAX);
}
function orbitPose(fx, fy, fz, yaw, elev, dist, lookX, lookY, lookZ, fov, keepTopElev) {
  const e = keepTopElev ? elev : clampElev(elev);
  const ce = Math.cos(e);
  const se = Math.sin(e);
  return {
    x: fx - Math.sin(yaw) * dist * ce,
    y: fy + dist * se,
    z: fz + Math.cos(yaw) * dist * ce,
    lx: lookX, ly: lookY, lz: lookZ, fov,
  };
}
function onTable(b) {
  return Math.abs(b.x) <= HALF_W + 0.7 && Math.abs(b.z) <= HALF_L + 0.7;
}
function markShotActive() {
  if (!Array.isArray(state.shotActive)) state.shotActive = [];
  const set = new Set(state.shotActive);
  for (const b of balls) {
    if (b.cue || b.dropping || speedOf(b) > STOP_SPEED || (b.travel || 0) > 0.006) set.add(b.id);
  }
  state.shotActive = [...set];
  return set;
}
function headingToPocket(b) {
  if (!b || !(b.live || b.dropping)) return null;
  if (b.dropping && b.dropPocket) return b.dropPocket;
  const spd = speedOf(b);
  if (spd < STOP_SPEED) return null;
  const dirx = b.vx / spd;
  const dirz = b.vz / spd;
  let best = null;
  let bestScore = 0.18;
  for (const p of pockets) {
    const ox = p.x - b.x;
    const oz = p.z - b.z;
    const dist = Math.hypot(ox, oz) || 1;
    const align = (ox / dist) * dirx + (oz / dist) * dirz;
    if (align > bestScore && dist < 3.4) {
      bestScore = align;
      best = p;
    }
  }
  return best;
}
function committedFollowBall() {
  if (state.followKind === 'pocket') {
    const held = balls.find((b) => b.dropPocket && Math.hypot(b.dropPocket.x - state.followPocketX, b.dropPocket.z - state.followPocketZ) < 0.04);
    if (held) return held;
  }
  if (state.followKind === 'ball' && state.followBallId) {
    const locked = ballById(state.followBallId);
    if (locked) return locked;
  }
  return cueBallAny();
}
function pickFollowBall() {
  return committedFollowBall();
}
function maybeCommitPocketFocus() {
  if (state.followKind === 'pocket') return;
  const dropping = balls.find((b) => b.dropping && b.dropPocket);
  if (dropping) {
    state.followKind = 'pocket';
    state.followPocketX = dropping.dropPocket.x;
    state.followPocketZ = dropping.dropPocket.z;
    return;
  }
  if (state.pocketHoldT > 0) {
    state.followKind = 'pocket';
    state.followPocketX = state.pocketHoldX;
    state.followPocketZ = state.pocketHoldZ;
  }
}
function smoothLead(target, dt) {
  const rate = 7.2;
  const a = 1 - Math.exp(-rate * dt);
  const vx = target ? target.vx || 0 : 0;
  const vz = target ? target.vz || 0 : 0;
  camLeadSmooth.vx += (vx - camLeadSmooth.vx) * a;
  camLeadSmooth.vz += (vz - camLeadSmooth.vz) * a;
  const spd = Math.hypot(camLeadSmooth.vx, camLeadSmooth.vz);
  let lx = target && (target.live || target.dropping) ? target.x : camLeadSmooth.lx;
  let lz = target && (target.live || target.dropping) ? target.z : camLeadSmooth.lz;
  if (spd > STOP_SPEED) {
    const lead = Math.min(2.15, 0.22 + spd * 0.12 + (state.shotPower || 0) * 0.38);
    lx += (camLeadSmooth.vx / spd) * lead;
    lz += (camLeadSmooth.vz / spd) * lead;
  } else if (state.followKind === 'cue' && (state.shotLive || state.striking)) {
    const lead = 0.72 + (state.shotPower || 0) * 1.15;
    lx += state.shotDirX * lead;
    lz += state.shotDirZ * lead;
  }
  camLeadSmooth.lx += (lx - camLeadSmooth.lx) * a;
  camLeadSmooth.lz += (lz - camLeadSmooth.lz) * a;
  return { x: camLeadSmooth.lx, z: camLeadSmooth.lz, speed: spd };
}
function trackingFocus() {
  const cue = cueBallAny();
  const cueX = cue && (cue.live || cue.dropping) ? cue.x : state.trackCueX;
  const cueZ = cue && (cue.live || cue.dropping) ? cue.z : state.trackCueZ;
  markShotActive();
  maybeCommitPocketFocus();
  if (state.followKind === 'pocket') {
    const a = 1 - Math.exp(-6.4 * camFrameDt);
    camLeadSmooth.lx += (state.followPocketX - camLeadSmooth.lx) * a;
    camLeadSmooth.lz += (state.followPocketZ - camLeadSmooth.lz) * a;
    return {
      x: camLeadSmooth.lx,
      z: camLeadSmooth.lz,
      w: 1.55,
      h: 1.55,
      span: 1.85,
      cueX, cueZ,
      ball: committedFollowBall(),
      speed: 0,
      pocket: true,
    };
  }
  const target = committedFollowBall() || cue;
  const lead = smoothLead(target, camFrameDt);
  const tx = target && (target.live || target.dropping) ? target.x : cueX;
  const tz = target && (target.live || target.dropping) ? target.z : cueZ;
  const pad = 0.92;
  const minX = Math.min(tx, lead.x) - pad;
  const maxX = Math.max(tx, lead.x) + pad;
  const minZ = Math.min(tz, lead.z) - pad;
  const maxZ = Math.max(tz, lead.z) + pad;
  const w = Math.max(1.15, maxX - minX);
  const h = Math.max(1.15, maxZ - minZ);
  return {
    x: lead.x,
    z: lead.z,
    w, h,
    span: Math.max(w, h, Math.hypot(w, h) * 0.70),
    cueX, cueZ, ball: target, speed: lead.speed, pocket: false,
  };
}
function followFov() {
  return camera.aspect < 0.85 ? 40 : 36;
}
function minFollowDist() {
  const fov = followFov() * Math.PI / 180;
  const halfH = Math.tan(fov * 0.5) * Math.max(0.35, camera.aspect);
  return (TABLE_W * 0.96) / (2 * halfH);
}
function pocketSafeDist() {
  const portrait = camera.aspect < 0.85;
  const fov = followFov() * Math.PI / 180;
  const halfV = Math.tan(fov * 0.5);
  const halfH = halfV * Math.max(0.35, camera.aspect);
  const needX = HALF_W + 0.34;
  const needZ = HALF_L + 0.38;
  const usableV = portrait ? 0.84 : 0.86;
  const usableH = portrait ? 0.90 : 0.88;
  const height = Math.max(needZ / (halfV * usableV), needX / (halfH * usableH));
  return height / Math.sin(SHOT_ELEV);
}
function isLandscapeView() {
  return camera.aspect >= 1.0;
}
function cueCamDist() {
  if (camera.aspect >= 1.85) return 7.42;
  if (isLandscapeView()) return CUE_DIST_LANDSCAPE;
  if (camera.aspect < 0.55) return 11.35;
  return 8.12;
}
function cueCamElev() {
  if (camera.aspect >= 1.85) return 56.2 * Math.PI / 180;
  if (isLandscapeView()) return CUE_ELEV_LANDSCAPE;
  if (camera.aspect < 0.55) return 58.4 * Math.PI / 180;
  return 55.4 * Math.PI / 180;
}
function cueCamFov() {
  if (camera.aspect >= 1.85) return 54;
  if (isLandscapeView()) return CUE_FOV_LANDSCAPE;
  if (camera.aspect < 0.55) return 68;
  if (camera.aspect < 0.85) return 60;
  return 50;
}
function cueLookAhead() {
  if (camera.aspect >= 1.85) return 1.38;
  if (isLandscapeView()) return CUE_LOOK_AHEAD_LANDSCAPE;
  if (camera.aspect < 0.55) return 2.08;
  return CUE_LOOK_AHEAD;
}
function topYaw() {
  return isLandscapeView() ? Math.PI / 2 : 0;
}
function topFov() {
  if (camera.aspect >= 1.85) return 32;
  if (isLandscapeView()) return 34;
  return camera.aspect < 0.85 ? 38 : 36;
}
function topFitDist() {
  const landscape = isLandscapeView();
  const portrait = camera.aspect < 0.85;
  const fov = topFov() * Math.PI / 180;
  const halfV = Math.tan(fov * 0.5);
  const halfH = halfV * Math.max(0.35, camera.aspect);
  const needX = landscape ? HALF_L + 0.28 : HALF_W + 0.20;
  const needZ = landscape ? HALF_W + 0.24 : HALF_L + 0.24;
  const usableV = landscape ? 0.88 : (portrait ? 0.92 : 0.94);
  const usableH = landscape ? 0.93 : (portrait ? 0.93 : 0.94);
  const height = Math.max(needZ / (halfV * usableV), needX / (halfH * usableH)) * 1.00;
  return height / Math.sin(TOP_ELEV);
}
function topPose() {
  const dist = topFitDist();
  return orbitPose(0, 0.02, 0, topYaw(), TOP_ELEV, dist, 0, 0.02, 0, topFov(), true);
}
function trackPose() {
  const focus = trackingFocus();
  const elev = focus.pocket ? 68 * Math.PI / 180 : SHOT_ELEV;
  const fov = followFov();
  const halfV = Math.tan((fov * Math.PI / 180) * 0.5);
  const halfH = halfV * Math.max(0.35, camera.aspect);
  const fit = Math.max(focus.h / (2 * halfV * 0.70), focus.w / (2 * halfH * 0.80));
  let dist = Math.max(minFollowDist() * 0.78, pocketSafeDist() * 0.72, focus.span * 1.42, fit);
  dist = Math.min(dist, topFitDist() * 0.92);
  if (!state.followDistLatch) state.followDistLatch = dist;
  else {
    const a = 1 - Math.exp(-3.6 * camFrameDt);
    state.followDistLatch += (dist - state.followDistLatch) * a;
  }
  dist = state.followDistLatch;
  const fx = focus.x;
  const fz = focus.z;
  const ce = Math.cos(elev);
  const se = Math.sin(elev);
  const yaw = state.shotAim;
  const y = Math.max(CAM_Y_MIN, 0.10 + dist * se);
  return {
    x: fx - Math.sin(yaw) * dist * ce,
    y,
    z: fz + Math.cos(yaw) * dist * ce,
    lx: fx,
    ly: 0.04,
    lz: fz,
    fov,
    focusX: fx,
  };
}

function desiredCamera() {
  const cue = cueBall();
  const portrait = camera.aspect < 0.85;
  if (state.started && !state.placing && !moving() && !state.striking && !state.shotLive) predictAim();
  if (!state.started) {
    return { x: portrait ? 5.8 : 6.6, y: portrait ? 5.4 : 5.1, z: portrait ? 9.6 : 9.0, lx: 0, ly: -0.18, lz: -0.15, fov: portrait ? 42 : 38 };
  }
  if (state.inspectCam) return state.inspectCam;
  if (state.placing) {
    if (state.camMode === 'TOP') return topPose();
    return orbitPose(0, 0.08, BAULK_Z + D_R * 0.28, 0, 52 * Math.PI / 180, portrait ? 4.6 : 4.2, 0, 0.04, BAULK_Z + D_R * 0.18, portrait ? 46 : 40);
  }
  const watching = moving() || state.striking || state.shotLive || state.followThrough > 0 || state.pocketHoldT > 0;
  const cpuCam = modeFlags().duel && state.turn === 'CPU' && (state.cpuFraming || state.cpuPhase !== 'idle');
  if (watching && state.tracking) {
    return trackPose();
  }
  if (state.camMode === 'TOP' && !cpuCam && !watching) {
    return topPose();
  }
  const liveCue = cue || ensureCueReady();
  const focusX = liveCue ? liveCue.x : state.trackCueX;
  const focusZ = liveCue ? liveCue.z : state.trackCueZ;
  let yaw = state.freeCam || state.camDist > 12.6 ? state.camYaw : state.aim;
  if (cpuCam) yaw = state.aim;
  let elev = state.camElev;
  let dist = state.camDist;
  if (state.spinZoom && !state.charging) {
    yaw = state.aim;
    dist = SPIN_DIST;
    return {
      x: focusX - Math.sin(yaw) * dist,
      y: R,
      z: focusZ + Math.cos(yaw) * dist,
      lx: focusX,
      ly: R,
      lz: focusZ,
      fov: 34,
    };
  } else if (state.spinZoom && state.charging) {
    const t = THREE.MathUtils.clamp(state.power / 0.55, 0, 1);
    elev = SPIN_ELEV + (cueCamElev() - SPIN_ELEV) * t;
    dist = SPIN_DIST + (cueCamDist() - SPIN_DIST) * t;
    yaw = state.aim;
  } else if (cpuCam) {
    elev = cueCamElev();
    dist = cueCamDist();
  } else if (!state.freeCam && state.camMode === 'CUE' && !state.spinZoom) {
    elev = cueCamElev();
  }
  const lookAhead = cueLookAhead();
  const lookY = CUE_LOOK_Y;
  return orbitPose(
    focusX, R * 0.28, focusZ, yaw, elev, dist,
    focusX + Math.sin(yaw) * lookAhead, lookY, focusZ - Math.cos(yaw) * lookAhead,
    cueCamFov()
  );
}

function screen01(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(camera);
  return { ndcX: (v.x + 1) * 0.5, ndcY: (1 - v.y) * 0.5, clipZ: v.z, clipX: v.x, clipY: v.y };
}

function cameraBasis() {
  camera.updateMatrixWorld(true);
  const e = camera.matrixWorld.elements;
  return { upY: e[5], rightY: e[1], upX: e[4], upZ: e[6] };
}
function cameraWorldUpY() {
  return cameraBasis().upY;
}
function isTopCameraMode() {
  return state.camMode === 'TOP' && !state.tracking && !state.spinZoom;
}
function enforceHorizontalOffset(pos, look) {
  let dx = pos.x - look.x;
  let dz = pos.z - look.z;
  let horiz = Math.hypot(dx, dz);
  if (horiz >= CAM_HORIZ_MIN) return horiz;
  if (horiz < 1e-5) {
    dx = 0;
    dz = 1;
    horiz = 1;
  }
  const scale = CAM_HORIZ_MIN / horiz;
  pos.x = look.x + dx * scale;
  pos.z = look.z + dz * scale;
  return CAM_HORIZ_MIN;
}
function enforceUprightPitch(pos, look) {
  const horiz = Math.max(CAM_HORIZ_MIN, Math.hypot(pos.x - look.x, pos.z - look.z));
  const pitch = Math.atan2(pos.y - look.y, horiz);
  const clamped = THREE.MathUtils.clamp(pitch, ELEV_MIN, ELEV_MAX);
  pos.y = look.y + Math.tan(clamped) * horiz;
  return clamped;
}
function resyncSmoothedCamera() {
  const want = desiredCamera();
  camPosSmooth.x = want.x;
  camPosSmooth.y = want.y;
  camPosSmooth.z = want.z;
  camLookSmooth.x = want.lx;
  camLookSmooth.y = want.ly;
  camLookSmooth.z = want.lz;
  camRig.x = want.x;
  camRig.y = want.y;
  camRig.z = want.z;
  camRig.lx = want.lx;
  camRig.ly = want.ly;
  camRig.lz = want.lz;
  camVelSmooth.x = 0;
  camVelSmooth.y = 0;
  camVelSmooth.z = 0;
  camVelSmooth.lx = 0;
  camVelSmooth.ly = 0;
  camVelSmooth.lz = 0;
  camera.up.set(0, 1, 0);
}
function applyMainCameraLook() {
  const topMode = isTopCameraMode();
  camera.up.set(0, 1, 0);
  if (!topMode) {
    if (!(state.spinZoom && !state.charging)) state.camElev = clampElev(state.camElev);
    enforceHorizontalOffset(camRig, { x: camRig.lx, z: camRig.lz });
    if (!(state.spinZoom && !state.charging)) enforceUprightPitch(camRig, { x: camRig.lx, y: camRig.ly, z: camRig.lz });
    camPosSmooth.x = camRig.x;
    camPosSmooth.y = camRig.y;
    camPosSmooth.z = camRig.z;
  } else {
    enforceHorizontalOffset(camRig, { x: camRig.lx, z: camRig.lz });
    camPosSmooth.x = camRig.x;
    camPosSmooth.z = camRig.z;
  }
  camera.up.set(0, 1, 0);
  camera.position.set(camRig.x, camRig.y, camRig.z);
  camera.lookAt(camRig.lx, camRig.ly, camRig.lz);
  camera.up.set(0, 1, 0);
  camera.updateMatrixWorld(true);
}
function cueTipWorld() {
  const tip = new THREE.Vector3(0, 0, -0.01);
  cueGroup.localToWorld(tip);
  return tip;
}

function updateCamera(rawDt) {
  const dt = Math.min(CAM_DT_MAX, Math.max(0, rawDt == null ? camFrameDt : rawDt));
  camFrameDt = dt > 0 ? dt : camFrameDt;
  if (state.tracking) state.trackT += dt;
  const want = desiredCamera();
  const watching = moving() || state.striking || state.shotLive || state.tracking || state.pocketHoldT > 0;
  const aimingDrag = !!(aimPointerDown && !watching && !state.spinZoom && !state.freeCam && state.camMode !== 'TOP');
  const idleAim = !!(state.started && !watching && !state.spinZoom && !state.placing && !state.freeCam && state.camMode === 'CUE' && state.trackT <= 0.02);
  const hardSnap = rawDt >= 0.99 || aimingDrag || idleAim;
  let rate;
  if (state.tracking) rate = 5.4;
  else if (!watching && !state.spinZoom) rate = 9.2;
  else rate = 6.6;
  const k = hardSnap ? 1 : (1 - Math.exp(-rate * dt));
  const maxSpeed = state.tracking ? 4.8 : 18;
  const maxLook = state.tracking ? 4.2 : 16;
  function stepAxis(cur, target, velKey, maxV) {
    let next = cur + (target - cur) * k;
    let delta = next - cur;
    const cap = maxV * Math.max(dt, 1 / 120);
    if (!hardSnap && Math.abs(delta) > cap) delta = Math.sign(delta) * cap;
    const blended = camVelSmooth[velKey] + (delta - camVelSmooth[velKey]) * (hardSnap ? 1 : 0.42);
    camVelSmooth[velKey] = blended;
    return cur + blended;
  }
  camPosSmooth.x = stepAxis(camPosSmooth.x, want.x, 'x', maxSpeed);
  camPosSmooth.y = stepAxis(camPosSmooth.y, want.y, 'y', maxSpeed);
  camPosSmooth.z = stepAxis(camPosSmooth.z, want.z, 'z', maxSpeed);
  camLookSmooth.x = stepAxis(camLookSmooth.x, want.lx, 'lx', maxLook);
  camLookSmooth.y = stepAxis(camLookSmooth.y, want.ly, 'ly', maxLook);
  camLookSmooth.z = stepAxis(camLookSmooth.z, want.lz, 'lz', maxLook);
  camRig.x = camPosSmooth.x;
  camRig.y = camPosSmooth.y;
  camRig.z = camPosSmooth.z;
  camRig.lx = camLookSmooth.x;
  camRig.ly = camLookSmooth.y;
  camRig.lz = camLookSmooth.z;
  camera.fov += (want.fov - camera.fov) * k;
  camera.fov = THREE.MathUtils.clamp(camera.fov, 28, 68);
  if (state.started && !state.spinZoom && state.camMode !== 'TOP' && !state.tracking && camRig.y < CAM_Y_MIN) {
    camRig.y = CAM_Y_MIN;
    camPosSmooth.y = CAM_Y_MIN;
  }
  applyMainCameraLook();
  camera.updateProjectionMatrix();
  updatePocketCamRig(dt);
}

function pocketCamCssSize() {
  const w = Math.max(1, window.innerWidth || 390);
  const h = Math.max(1, window.innerHeight || 844);
  return (w >= 1000 || Math.min(w, h) >= 700) ? 166 : 124;
}
function pocketWorldPos(pocket) {
  return new THREE.Vector3(pocket.x, 0.04, pocket.z);
}
function projectPocketScreen(pocket, w, h) {
  camera.updateMatrixWorld(true);
  const v = pocketWorldPos(pocket).project(camera);
  return {
    x: (v.x * 0.5 + 0.5) * w,
    y: (-v.y * 0.5 + 0.5) * h,
    ndcZ: v.z,
  };
}
function pocketCamLayout(advance) {
  const w = Math.max(1, window.innerWidth || 390);
  const h = Math.max(1, window.innerHeight || 844);
  const size = pocketCamCssSize();
  const pocket = state.pocketCamPocket;
  const margin = 10;
  const board = document.getElementById('scoreboard');
  const boardBottom = board ? board.getBoundingClientRect().bottom : 24;
  const minTop = Math.max(margin, boardBottom + 6);
  let projX = w * 0.5;
  let projY = h * 0.42;
  if (pocket) {
    const proj = projectPocketScreen(pocket, w, h);
    projX = proj.x;
    projY = proj.y;
  }
  let targetX = projX - size * 0.5;
  let targetY = projY - size * 0.5;
  targetX = THREE.MathUtils.clamp(targetX, margin, Math.max(margin, w - size - margin));
  targetY = THREE.MathUtils.clamp(targetY, minTop, Math.max(minTop, h - size - margin));
  if (advance) {
    if (!pocketCamScreen.ready) {
      pocketCamScreen.x = targetX;
      pocketCamScreen.y = targetY;
      pocketCamScreen.ready = true;
    } else {
      const a = 1 - Math.exp(-11 * Math.max(0.008, camFrameDt));
      pocketCamScreen.x += (targetX - pocketCamScreen.x) * a;
      pocketCamScreen.y += (targetY - pocketCamScreen.y) * a;
    }
  }
  return {
    x: pocketCamScreen.ready ? pocketCamScreen.x : targetX,
    y: pocketCamScreen.ready ? pocketCamScreen.y : targetY,
    size, w, h,
    projX, projY,
    targetX, targetY,
    minTop,
  };
}
function updatePocketCamRig(dt) {
  const want = !!(state.pocketCamOn && (state.pocketCamWant || state.pocketCamHold) && state.pocketCamPocket && state.started);
  const target = want ? 1 : 0;
  const a = 1 - Math.exp(-8.5 * dt);
  state.pocketCamAlpha += (target - state.pocketCamAlpha) * a;
  if (state.pocketCamAlpha < 0.01 && !want) {
    state.pocketCamAlpha = 0;
    pocketCamScreen.ready = false;
  }
  const overlay = document.getElementById('pocketcam');
  if (overlay) {
    const lay = pocketCamLayout(true);
    overlay.style.width = lay.size + 'px';
    overlay.style.height = lay.size + 'px';
    overlay.style.left = lay.x + 'px';
    overlay.style.top = lay.y + 'px';
    overlay.style.opacity = String(state.pocketCamAlpha);
    overlay.classList.toggle('show', state.pocketCamAlpha > 0.04);
  }
  if (!state.pocketCamPocket) return;
  const p = state.pocketCamPocket;
  const dx = state.pocketCamAx;
  const dz = state.pocketCamAz;
  const back = 0.88;
  pocketCam.position.set(p.x - dx * back, 0.40, p.z - dz * back);
  pocketCam.up.set(0, 1, 0);
  pocketCam.lookAt(p.x - dx * 0.22, 0.00, p.z - dz * 0.22);
  pocketCam.aspect = 1;
  pocketCam.fov = 46;
  pocketCam.updateProjectionMatrix();
  pocketCam.updateMatrixWorld(true);
}
function renderPocketCamPip() {
  if (state.pocketCamAlpha < 0.02 || !state.pocketCamPocket) return;
  const lay = pocketCamLayout(false);
  const prevTarget = renderer.getRenderTarget();
  const prevAutoClear = renderer.autoClear;
  renderer.setRenderTarget(pocketRT);
  renderer.autoClear = true;
  pocketCam.updateMatrixWorld(true);
  renderer.render(scene, pocketCam);
  renderer.setRenderTarget(prevTarget);
  pipMat.uniforms.uOpacity.value = state.pocketCamAlpha;
  renderer.autoClear = false;
  const glY = lay.h - lay.y - lay.size;
  renderer.setViewport(lay.x, glY, lay.size, lay.size);
  renderer.setScissor(lay.x, glY, lay.size, lay.size);
  renderer.setScissorTest(true);
  renderer.render(pipScene, pipCam);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, lay.w, lay.h);
  renderer.autoClear = prevAutoClear;
}
function tickAimPulse(dt) {
  aimPulseTime += dt;
  for (const mat of aimPulseMats) {
    if (mat.userData && mat.userData.shader) mat.userData.shader.uniforms.uTime.value = aimPulseTime;
  }
}

function sync() {
  const cue = cueBall();
  Object.assign(play, {
    ready: true,
    mode: state.mode,
    started: state.started,
    score: Math.round(state.score),
    break: Math.round(state.breakScore),
    onTarget: state.on,
    spin: state.spin,
    spinX: state.spinX,
    spinY: state.spinY,
    cpuScore: state.cpuScore,
    rivalScore: state.cpuScore,
    mult: state.mult,
    rack: state.rack,
    moving: moving(),
    aim: state.aim,
    power: state.power,
    charging: state.charging,
    balls: living().length,
    ballCount: balls.filter((b) => b.live || b.dropping).length,
    redCount: balls.filter((b) => b.live && !b.dropping && !b.potted && b.kind === 'red').length,
    topFitDist: topFitDist(),
    followCap: topFitDist() * 0.95,
    force: forceRatio(state.power),
    pace: paceBand(state.power),
    followDistLatch: state.followDistLatch,
    shotActive: Array.isArray(state.shotActive) ? state.shotActive.length : 0,
    live: living().map((b) => ({ id: b.id, x: b.x, z: b.z, vx: b.vx, vz: b.vz })),
    cueX: cue ? cue.x : 0,
    cueZ: cue ? cue.z : 0,
    cueVx: cue ? cue.vx : 0,
    cueVz: cue ? cue.vz : 0,
    cueWx: cue ? cue.wx : 0,
    cueWy: cue ? cue.wy : 0,
    cueWz: cue ? cue.wz : 0,
    cueSpeed: cue ? speedOf(cue) : 0,
    placing: state.placing,
    marksOpen: state.marksOpen,
    redsLeft: redsLeftCount(),
    pointsRemaining: pointsRemaining(),
    ballOn: ballOnLabel(),
    highBreak: state.highBreak,
    marksLog: state.marksLog.slice(),
    coloursPhase: coloursPhase(),
    limX: limX(),
    limZ: limZ(),
    cushionInnerInset: CUSHION_INNER_INSET,
    cushionInnerNoseX: cushionInnerNoseX(),
    turn: state.turn,
    camMode: state.camMode,
    freeCam: state.freeCam,
    spinZoom: state.spinZoom,
    tracking: state.tracking,
    camYaw: state.camYaw,
    camElev: state.camElev,
    camDist: state.camDist,
    cloth: state.cloth,
    cueStyle: state.cueStyle,
    modesOpen: state.modesOpen,
    styleOpen: state.styleOpen,
    cpuFraming: state.cpuFraming,
    cpuPhase: state.cpuPhase,
    firstHit: state.firstHit,
    shotLive: state.shotLive,
    shotLegal: state.shotLegal,
    shotFoul: state.shotFoul,
    striking: state.striking,
    bankHits: state.bankHits,
    pocketsOpen: 6,
    chalkVisible: chalkDot.visible,
    chalkX: chalkDot.position.x,
    chalkY: chalkDot.position.y,
    chalkZ: chalkDot.position.z,
    aimOpacity: aimRibbon.visible ? aimRibbon.material.opacity : 0,
    ghostOpacity: ghost.visible ? ghost.material.opacity : 0,
    previewOpacity: previewRibbon.visible ? previewRibbon.material.opacity : 0,
    tangentOpacity: previewBank.visible ? previewBank.material.opacity : 0,
    aimVisible: aimRibbon.visible,
    previewVisible: previewRibbon.visible,
    tangentVisible: previewBank.visible,
    ghostVisible: ghost.visible,
    spinGridVisible: spinGrid.visible,
    audioReady,
    audioError,
    audioDecoded: Object.keys(audioBuffers),
    camX: camera.position.x,
    camY: camera.position.y,
    camZ: camera.position.z,
    camFov: camera.fov,
    camPitch: state.camElev,
    camUpY: cameraBasis().upY,
    camRightY: cameraBasis().rightY,
    cueVisible: cueGroup.visible,
    cueTipX: cueTipWorld().x,
    cueTipY: cueTipWorld().y,
    cueTipZ: cueTipWorld().z,
    muRoll: MU_ROLL,
    aRoll: A_ROLL,
    aSlide: A_SLIDE,
    eRail: E_RAIL,
    ballR: R,
    ballMass: BALL_MASS,
    awaitingLastColour: state.awaitingLastColour,
    strikeOrigin: state.strikeOrigin ? { ...state.strikeOrigin } : null,
    cueMeshX: cueGroup.position.x,
    cueMeshY: cueGroup.position.y,
    cueMeshZ: cueGroup.position.z,
    followThrough: state.followThrough,
    cueFade: state.cueFade,
    cuePitch: cueGroup.rotation.x,
    cuePitchDeg: -cueGroup.rotation.x * 180 / Math.PI,
    three: play.three || '',
    err: play.err || '',
  });
}

function resize() {
  const w = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 390);
  const h = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 844);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
  renderer.setSize(w, h, false);
  canvas.style.width = '100vw';
  canvas.style.height = '100dvh';
  camera.aspect = w / h;
  camera.up.set(0, 1, 0);
  if (state.camMode === 'CUE' && !state.freeCam && !state.spinZoom) {
    const nearDefault = Math.abs(state.camDist - CUE_DIST) < 0.03
      || Math.abs(state.camDist - CUE_DIST_LANDSCAPE) < 0.03
      || Math.abs(state.camDist - 6.55) < 0.03
      || Math.abs(state.camDist - 6.72) < 0.03
      || Math.abs(state.camDist - 7.85) < 0.03
      || Math.abs(state.camDist - 8.55) < 0.03
      || Math.abs(state.camDist - 9.25) < 0.03
      || Math.abs(state.camDist - 9.72) < 0.03
      || Math.abs(state.camDist - 10.18) < 0.03
      || Math.abs(state.camDist - 11.35) < 0.03
      || Math.abs(state.camDist - 7.72) < 0.03
      || Math.abs(state.camDist - 7.15) < 0.03
      || Math.abs(state.camDist - 5.08) < 0.03;
    if (nearDefault) {
      state.camDist = cueCamDist();
      state.camElev = cueCamElev();
    }
  } else if (state.camMode === 'TOP') {
    state.camYaw = topYaw();
    state.camDist = topFitDist();
  }
  updateCamera(1);
}
resize();
window.addEventListener('resize', resize);

function aimFromDrag(dx, dt) {
  const speed = Math.abs(dx) / Math.max(dt, 0.008);
  const t = Math.min(1, speed / 780);
  const s = t * t * (3 - 2 * t);
  const gain = 0.00105 + s * 0.0058;
  return dx * gain;
}

const pointer = { down: false, x: 0, y: 0, t: 0, spin: false };
const touches = new Map();
let pinchDist = 0;
function canAim() {
  return !moving() && !state.striking && !state.placing && !state.marksOpen && !(modeFlags().duel && state.turn === 'CPU') && !state.modesOpen && !state.styleOpen;
}
function freeOrbitActive() {
  return state.freeCam || state.camDist > 12.6 || state.camMode === 'TOP';
}
function onAimDown(x, y) {
  audio();
  if (state.placing && !(modeFlags().duel && state.turn === 'CPU')) {
    pointer.down = true;
    aimPointerDown = true;
    pointer.x = x;
    pointer.y = y;
    pointer.t = performance.now();
    pointer.spin = false;
    state.placeDrag = true;
    moveCueInD(x, y);
    hud();
    sync();
    return;
  }
  if (!canAim() && !freeOrbitActive()) return;
  pointer.down = true;
  aimPointerDown = true;
  pointer.x = x;
  pointer.y = y;
  pointer.t = performance.now();
  pointer.spin = !!(state.spinZoom && canAim());
}
function onAimMove(x, y) {
  if (!pointer.down) return;
  if (state.placing && state.placeDrag) {
    moveCueInD(x, y);
    pointer.x = x;
    pointer.y = y;
    return;
  }
  if (!canAim() && !freeOrbitActive()) return;
  const now = performance.now();
  const dt = Math.min(0.05, (now - pointer.t) / 1000);
  const dx = x - pointer.x;
  const dy = y - pointer.y;
  if (pointer.spin && canAim()) {
    clampSpin(state.spinX + dx * 0.0065, state.spinY - dy * 0.0065);
  } else if (freeOrbitActive()) {
    state.camYaw += dx * 0.0072;
    state.camElev = clampElev(state.camElev - dy * 0.0048);
    if (state.camMode === 'TOP' && Math.abs(dy) + Math.abs(dx) > 2) {
      state.camMode = 'CUE';
      camera.up.set(0, 1, 0);
    }
  } else if (canAim()) {
    state.aim += aimFromDrag(dx, dt);
    state.camYaw = state.aim;
    state.camElev = cueCamElev();
  }
  pointer.x = x;
  pointer.y = y;
  pointer.t = now;
}
function onAimUp() { pointer.down = false; aimPointerDown = false; pointer.spin = false; state.placeDrag = false; }
canvas.addEventListener('pointerdown', (e) => {
  if (e.target !== canvas) return;
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) {
    const pts = [...touches.values()];
    pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    pointer.down = false;
    return;
  }
  onAimDown(e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', (e) => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) {
    const pts = [...touches.values()];
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (pinchDist > 0) {
      const scale = pinchDist / Math.max(12, d);
      state.camDist = THREE.MathUtils.clamp(state.camDist * scale, 0.72, 16.5);
      if (state.camDist > 12.6) state.freeCam = true;
    }
    pinchDist = d;
    return;
  }
  onAimMove(e.clientX, e.clientY);
});
function endPointer(e) {
  touches.delete(e.pointerId);
  if (touches.size < 2) pinchDist = 0;
  onAimUp();
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

const cueEl = document.getElementById('cue');
const trackEl = document.getElementById('cuetrack');
function powerFromY(clientY) {
  const rect = trackEl.getBoundingClientRect();
  const buttH = document.getElementById('cuebutt').offsetHeight || 24;
  const travel = Math.max(1, rect.height - buttH - 4);
  const y = clientY - rect.top - buttH * 0.5;
  return THREE.MathUtils.clamp(y / travel, 0, 1);
}
let cueDown = false;
cueEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  if (!canAim() || state.placing) return;
  cueDown = true;
  cueEl.setPointerCapture(e.pointerId);
  state.charging = true;
  state.power = powerFromY(e.clientY);
  hud();
});
cueEl.addEventListener('pointermove', (e) => {
  if (!cueDown) return;
  e.preventDefault();
  state.power = powerFromY(e.clientY);
  hud();
});
function cueRelease() {
  if (!cueDown) return;
  cueDown = false;
  const p = state.power;
  const fired = p >= 0.06 && canAim();
  state.charging = false;
  if (fired) beginStrike(state.aim, p, state.spinX, state.spinY);
  else if (state.spinZoom) {
    state.camDist = SPIN_DIST;
    state.camElev = SPIN_ELEV;
  }
  state.power = 0;
  hud();
}
cueEl.addEventListener('pointerup', (e) => { e.stopPropagation(); cueRelease(); });
cueEl.addEventListener('pointercancel', cueRelease);

function enterCueCam() {
  const leavingTop = state.camMode === 'TOP';
  ensureCueReady();
  state.inspectCam = null;
  state.camMode = 'CUE';
  state.spinZoom = false;
  state.freeCam = false;
  state.tracking = false;
  state.camYaw = state.aim;
  state.camElev = cueCamElev();
  state.camDist = cueCamDist();
  camera.up.set(0, 1, 0);
  camVelSmooth.x = 0;
  camVelSmooth.y = 0;
  camVelSmooth.z = 0;
  camVelSmooth.lx = 0;
  camVelSmooth.ly = 0;
  camVelSmooth.lz = 0;
  if (leavingTop) {
    camera.up.set(0, 1, 0);
    camPosSmooth.x = camera.position.x;
    camPosSmooth.y = camera.position.y;
    camPosSmooth.z = camera.position.z;
  }
}
function enterTopCam() {
  state.inspectCam = null;
  state.camMode = 'TOP';
  state.spinZoom = false;
  state.freeCam = false;
  state.tracking = false;
  state.camYaw = topYaw();
  state.camElev = TOP_ELEV;
  state.camDist = topFitDist();
  camera.up.set(0, 1, 0);
}
function enterSpinZoom() {
  if (!canAim()) return;
  state.spinZoom = !state.spinZoom;
  state.freeCam = false;
  state.camMode = 'CUE';
  state.camYaw = state.aim;
  if (state.spinZoom) {
    state.camElev = SPIN_ELEV;
    state.camDist = SPIN_DIST;
  } else {
    state.camElev = cueCamElev();
    state.camDist = cueCamDist();
  }
}
document.getElementById('spinzoom').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  enterSpinZoom();
  hud();
  sync();
});
document.getElementById('tipdot').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  if (!state.spinZoom) enterSpinZoom();
  hud();
  sync();
});
document.getElementById('cuebtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  setMenuOpen(false);
  enterCueCam();
  hud();
  sync();
});
document.getElementById('topbtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  setMenuOpen(false);
  enterTopCam();
  hud();
  sync();
});
document.getElementById('pocketcambtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  state.pocketCamOn = !state.pocketCamOn;
  if (!state.pocketCamOn) {
    state.pocketCamWant = false;
    state.pocketCamHold = false;
  }
  hud();
  sync();
});
document.getElementById('freecam').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  setMenuOpen(false);
  state.freeCam = !state.freeCam;
  if (state.freeCam) {
    state.spinZoom = false;
    state.camYaw = state.camMode === 'TOP' ? 0 : state.aim;
    if (state.camDist < 5.2) state.camDist = 6.8;
    state.camElev = clampElev(Math.max(state.camElev, 38 * Math.PI / 180));
  } else {
    enterCueCam();
  }
  hud();
  sync();
});
document.getElementById('zoomin').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  state.camDist = THREE.MathUtils.clamp(state.camDist * 0.82, 0.72, 16.5);
  hud();
});
document.getElementById('zoomout').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  state.camDist = THREE.MathUtils.clamp(state.camDist * 1.22, 0.72, 16.5);
  if (state.camDist > 12.6) state.freeCam = true;
  hud();
});

document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio();
    resetMode(btn.dataset.mode, false);
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b === btn));
  });
});
document.getElementById('playbtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  begin();
});

const modepop = document.getElementById('modepop');
const modecard = document.getElementById('modecard');
function setModesOpen(open) {
  state.modesOpen = open;
  modepop.classList.toggle('show', open);
  if (open) {
    setStyleOpen(false);
    state.menuOpen = false;
    if (menupop) menupop.classList.remove('show');
    modecard.querySelectorAll('[data-jump]').forEach((b) => b.classList.toggle('on', b.dataset.jump === state.mode));
  }
  sync();
}
document.getElementById('modes').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  setMenuOpen(false);
  setModesOpen(!state.modesOpen);
});
modepop.addEventListener('pointerdown', (e) => {
  if (e.target === modepop) {
    e.preventDefault();
    setModesOpen(false);
  }
});
modecard.querySelectorAll('[data-jump]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio();
    const mode = btn.dataset.jump;
    resetMode(mode, true);
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    setModesOpen(false);
    setBanner(mode === 'C' ? 'VS CPU DUEL' : 'CLASSIC SNOOKER');
    setTimeout(() => { if (state.message === 'VS CPU DUEL' || state.message === 'CLASSIC SNOOKER') setBanner(''); }, 700);
  });
});

const stylepop = document.getElementById('stylepop');
const stylecard = document.getElementById('stylecard');
function persistStyle() {
  try {
    localStorage.setItem('vb20-cloth', state.cloth);
    localStorage.setItem('vb20-cue', state.cueStyle);
  } catch (err) {}
}
function loadStylePrefs() {
  try {
    const cloth = localStorage.getItem('vb20-cloth') || localStorage.getItem('vb19-cloth') || localStorage.getItem('vb18-cloth') || localStorage.getItem('vb17-cloth') || localStorage.getItem('vb16-cloth') || localStorage.getItem('vb15-cloth') || localStorage.getItem('vb14-cloth') || localStorage.getItem('vb13-cloth') || localStorage.getItem('vb12-cloth');
    const cue = localStorage.getItem('vb20-cue') || localStorage.getItem('vb19-cue') || localStorage.getItem('vb18-cue') || localStorage.getItem('vb17-cue') || localStorage.getItem('vb16-cue') || localStorage.getItem('vb15-cue') || localStorage.getItem('vb14-cue') || localStorage.getItem('vb13-cue') || localStorage.getItem('vb12-cue');
    if (cloth && CLOTHS[cloth]) state.cloth = cloth;
    if (cue && CUES[cue]) state.cueStyle = cue;
  } catch (err) {}
}
function setStyleOpen(open) {
  state.styleOpen = open;
  stylepop.classList.toggle('show', open);
  if (open) {
    state.modesOpen = false;
    modepop.classList.remove('show');
    state.menuOpen = false;
    if (typeof menupop !== 'undefined' && menupop) menupop.classList.remove('show');
    stylecard.querySelectorAll('[data-cloth]').forEach((b) => b.classList.toggle('on', b.dataset.cloth === state.cloth));
    stylecard.querySelectorAll('[data-cue]').forEach((b) => b.classList.toggle('on', b.dataset.cue === state.cueStyle));
  }
  sync();
}
function openStyle(e) {
  e.preventDefault();
  e.stopPropagation();
  audio();
  setMenuOpen(false);
  setStyleOpen(!state.styleOpen);
}
document.getElementById('stylebtn').addEventListener('pointerdown', openStyle);
document.getElementById('startstyle').addEventListener('pointerdown', openStyle);
stylepop.addEventListener('pointerdown', (e) => {
  if (e.target === stylepop) {
    e.preventDefault();
    setStyleOpen(false);
  }
});
stylecard.querySelectorAll('[data-cloth]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio();
    state.cloth = btn.dataset.cloth;
    applyClothMaps(state.cloth);
    persistStyle();
    stylecard.querySelectorAll('[data-cloth]').forEach((b) => b.classList.toggle('on', b === btn));
    sync();
  });
});
stylecard.querySelectorAll('[data-cue]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio();
    state.cueStyle = btn.dataset.cue;
    applyCueStyle(state.cueStyle);
    persistStyle();
    stylecard.querySelectorAll('[data-cue]').forEach((b) => b.classList.toggle('on', b === btn));
    sync();
  });
});

const markspop = document.getElementById('markspop');
function setMarksOpen(open) {
  state.marksOpen = !!open;
  if (markspop) markspop.classList.toggle('show', state.marksOpen);
  if (state.marksOpen) {
    setModesOpen(false);
    setStyleOpen(false);
    refreshMarksCard();
  }
  hud();
  sync();
}
const menupop = document.getElementById('menupop');
function setMenuOpen(open) {
  state.menuOpen = !!open;
  if (menupop) menupop.classList.toggle('show', state.menuOpen);
  if (state.menuOpen) {
    setModesOpen(false);
    setStyleOpen(false);
    setMarksOpen(false);
  }
  hud();
  sync();
}
document.getElementById('menubtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  setMenuOpen(!state.menuOpen);
});
if (menupop) {
  menupop.addEventListener('pointerdown', (e) => {
    if (e.target === menupop) {
      e.preventDefault();
      setMenuOpen(false);
    }
  });
}
document.getElementById('marksbtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  setMenuOpen(false);
  setMarksOpen(!state.marksOpen);
});
document.getElementById('menumarks').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  setMenuOpen(false);
  setMarksOpen(true);
});
document.getElementById('marksclose').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  setMarksOpen(false);
});
markspop.addEventListener('pointerdown', (e) => {
  if (e.target === markspop) {
    e.preventDefault();
    setMarksOpen(false);
  }
});
document.getElementById('placepill').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  confirmPlaceFn();
});
document.getElementById('moveinbtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio();
  reenterPlaceD();
});

function placeNamed(id, x, z) {
  const b = ballById(id);
  if (!b) return null;
  showBall(b);
  b.x = x;
  b.z = z;
  b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
  b.pending = false;
  b.immune = 0;
  return b;
}
function parkExcept(keepIds) {
  const keep = new Set(keepIds);
  let i = 0;
  for (const b of balls) {
    if (keep.has(b.id)) continue;
    showBall(b);
    b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
    b.pending = false;
    b.x = 8.4 + (i % 4) * 0.4;
    b.z = 8.4 + Math.floor(i / 4) * 0.4;
    i++;
  }
}

window.__VB21 = window.__VB20 = window.__VB19 = window.__VB18 = window.__VB17 = window.__VB16 = window.__VB15 = window.__VB14 = window.__VB13 = window.__VB12 = window.__VB11 = window.__VB10 = window.__VB9 = window.__VB8 = {
  setMode(mode) {
    setModesOpen(false);
    setStyleOpen(false);
    resetMode(mode, true);
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    return { ...play };
  },
  setSpin(spin) {
    if (spin === 'FOLLOW' || spin === 'TOP') clampSpin(0, 0.42);
    else if (spin === 'SCREW' || spin === 'BACK') clampSpin(0, -0.46);
    else if (spin === 'LEFT') clampSpin(-0.4, 0);
    else if (spin === 'RIGHT') clampSpin(0.4, 0);
    else clampSpin(0, 0);
    hud();
    sync();
    return { ...play };
  },
  setSpinOffset(x, y) {
    clampSpin(x, y);
    updateCueMesh(0);
    hud();
    sync();
    return { ...play };
  },
  setAim(aim) {
    state.aim = aim;
    if (!state.freeCam) state.camYaw = aim;
    updateCueMesh(0);
    updateCamera(1);
    sync();
    return { ...play };
  },
  setCam(mode) {
    if (mode === 'TOP') enterTopCam();
    else if (mode === 'SPIN') { state.spinZoom = false; enterSpinZoom(); }
    else enterCueCam();
    hud();
    updateCamera(1);
    sync();
    return { ...play };
  },
  setFreeCam(on) {
    state.freeCam = !!on;
    hud();
    sync();
    return { ...play };
  },
  orbit(dx, dy) {
    state.freeCam = true;
    state.camYaw += dx;
    state.camElev = clampElev(state.camElev + dy);
    updateCamera(1);
    sync();
    return { ...play };
  },
  setPitch(pitch) {
    state.camElev = clampElev(pitch > 1.6 ? pitch * Math.PI / 180 : pitch);
    updateCamera(1);
    sync();
    return { ...play };
  },
  cameraCheck() {
    updateCueMesh(0);
    updateCamera(1);
    cueGroup.updateMatrixWorld(true);
    sync();
    const basis = cameraBasis();
    const tip = cueTipWorld();
    const cue = cueBall();
    return {
      upY: basis.upY,
      rightY: basis.rightY,
      cueVisible: cueGroup.visible,
      tipX: tip.x,
      tipY: tip.y,
      tipZ: tip.z,
      cueX: cue ? cue.x : 0,
      cueZ: cue ? cue.z : 0,
      aim: state.aim,
      elev: state.camElev,
      dist: state.camDist,
      yaw: state.camYaw,
      spinZoom: state.spinZoom,
      tracking: state.tracking,
    };
  },
  setCloth(id) {
    if (CLOTHS[id]) state.cloth = id;
    applyClothMaps(state.cloth);
    persistStyle();
    stylecard.querySelectorAll('[data-cloth]').forEach((b) => b.classList.toggle('on', b.dataset.cloth === state.cloth));
    sync();
    return { ...play };
  },
  setCueStyle(id) {
    if (CUES[id]) state.cueStyle = id;
    applyCueStyle(state.cueStyle);
    persistStyle();
    stylecard.querySelectorAll('[data-cue]').forEach((b) => b.classList.toggle('on', b.dataset.cue === state.cueStyle));
    sync();
    return { ...play };
  },
  cueClearance() {
    updateCueMesh(0);
    cueGroup.updateMatrixWorld(true);
    const cue = cueBall();
    const samples = [];
    let minShaftY = Infinity;
    let minOverRail = Infinity;
    let hits = 0;
    const tip = cueTipWorld();
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(cueGroup.quaternion).normalize();
    for (let d = 0.03; d <= CUE_LEN; d += 0.015) {
      const local = tip.clone().addScaledVector(axis, d);
      const rad = shaftRadiusAt(d);
      const shaftBottom = local.y - rad;
      minShaftY = Math.min(minShaftY, shaftBottom);
      if (overMahoganyRail(local.x, local.z, rad)) {
        hits += 1;
        minOverRail = Math.min(minOverRail, shaftBottom);
        samples.push({ d, x: local.x, y: local.y, z: local.z, bottom: shaftBottom, rad });
      }
    }
    return {
      railTopY: RAIL_TOP_Y,
      pitch: cueGroup.rotation.x,
      pitchDeg: -cueGroup.rotation.x * 180 / Math.PI,
      minShaftY,
      minOverRail: hits ? minOverRail : null,
      hits,
      clear: hits === 0 || minOverRail > RAIL_TOP_Y,
      cueX: cue ? cue.x : 0,
      cueZ: cue ? cue.z : 0,
      aim: state.aim,
      samples: samples.slice(0, 8),
    };
  },
  gaugeMetrics() {
    const track = document.getElementById('cuetrack');
    const butt = document.getElementById('cuebutt');
    const cue = document.getElementById('cue');
    const tr = track.getBoundingClientRect();
    const br = butt.getBoundingClientRect();
    const cr = cue.getBoundingClientRect();
    const travel = gaugeTravel();
    return {
      trackWidth: tr.width,
      trackHeight: tr.height,
      hitWidth: cr.width,
      handleHeight: br.height,
      travel,
      travelRatio: travel / Math.max(1, tr.height),
      power: state.power,
      color: paceColor(state.power),
      label: document.getElementById('cuepct').textContent,
      fill: document.getElementById('cuefill').style.background,
    };
  },
  cameraFocus() {
    const pose = trackPose();
    return { focusX: pose.lx, focusZ: pose.lz, dist: state.followDistLatch, camX: camera.position.x, camY: camera.position.y };
  },
  shoot(power) {
    const ok = shoot(state.aim, power == null ? 0.7 : power);
    sync();
    return ok;
  },
  strike(power) {
    const ok = beginStrike(state.aim, power == null ? 0.7 : power, state.spinX, state.spinY);
    sync();
    return ok;
  },
  place(id, x, z) { placeNamed(id, x, z); sync(); },
  openLane() {
    parkExcept(['cue']);
    confirmPlaceFn();
    placeNamed('cue', 0, 3.4);
    state.aim = 0;
    clampSpin(0, 0);
    state.shotLive = false;
    state.turn = 'PLAYER';
    enterCueCam();
    hud();
    sync();
    return { ...play };
  },
  previewShot(kind) {
    parkExcept(['cue', 'red-0']);
    confirmPlaceFn();
    if (kind === 'back') {
      placeNamed('cue', 0, -0.4);
      placeNamed('red-0', 0, -2.3);
      state.aim = Math.PI;
    } else {
      placeNamed('cue', 0, 1.15);
      placeNamed('red-0', 0, -1.35);
      state.aim = 0;
    }
    clampSpin(0, 0);
    state.shotLive = false;
    state.turn = 'PLAYER';
    if (kind === 'top') enterTopCam();
    else enterCueCam();
    updateCueMesh(0);
    updateCamera(1);
    hud();
    sync();
    return { ...play };
  },
  lineUpRed() {
    const p = pockets[0];
    const inv = 0.70710678118;
    parkExcept(['cue', 'red-0']);
    confirmPlaceFn();
    placeNamed('red-0', p.x + inv * 0.62, p.z + inv * 0.62);
    placeNamed('cue', p.x + inv * 1.38, p.z + inv * 1.38);
    const cue = ballById('cue');
    state.aim = Math.atan2(p.x - cue.x, -(p.z - cue.z));
    state.on = 'RED';
    state.breakScore = 0;
    state.score = 0;
    state.shotLive = false;
    state.shotFoul = false;
    state.shotLegal = false;
    state.firstHit = null;
    clampSpin(0, 0);
    state.turn = 'PLAYER';
    state.cpuPhase = 'idle';
    enterCueCam();
    updateCueMesh(0);
    updateCamera(1);
    predictAim();
    hud();
    sync();
    return { ...play };
  },
  missShot() {
    parkExcept(['cue', 'red-0']);
    confirmPlaceFn();
    placeNamed('cue', 0, 3.2);
    placeNamed('red-0', 1.6, -3.4);
    state.aim = 0.9;
    state.on = 'RED';
    state.shotLive = false;
    state.turn = 'PLAYER';
    state.cpuPhase = 'idle';
    enterCueCam();
    sync();
    return { ...play };
  },
  inOffShot() {
    parkExcept(['cue', 'red-0']);
    confirmPlaceFn();
    const p = pockets[0];
    placeNamed('red-0', 1.4, -1.2);
    placeNamed('cue', p.x + 0.72, p.z + 0.72);
    const cue = ballById('cue');
    state.aim = Math.atan2(p.x - cue.x, -(p.z - cue.z));
    state.on = 'RED';
    state.shotLive = false;
    state.turn = 'PLAYER';
    enterCueCam();
    sync();
    return { ...play };
  },
  pocketFitLive() {
    camera.updateMatrixWorld(true);
    return pockets.map((p) => {
      const v = new THREE.Vector3(p.x, 0.04, p.z);
      v.project(camera);
      return {
        x: p.x, z: p.z,
        ndcX: v.x, ndcY: v.y, ndcZ: v.z,
        visible: Math.abs(v.x) <= 0.92 && Math.abs(v.y) <= 0.90 && v.z < 1,
      };
    });
  },
  pocketFit() {
    updateCamera(1);
    camera.updateMatrixWorld(true);
    return pockets.map((p) => {
      const v = new THREE.Vector3(p.x, 0.04, p.z);
      v.project(camera);
      return {
        x: p.x, z: p.z,
        ndcX: v.x, ndcY: v.y, ndcZ: v.z,
        visible: Math.abs(v.x) <= 0.92 && Math.abs(v.y) <= 0.90 && v.z < 1,
      };
    });
  },
  cameraTrack() {
    updateCamera(0.016);
    sync();
    const cue = cueBallAny();
    return {
      camX: camera.position.x,
      camY: camera.position.y,
      camZ: camera.position.z,
      yaw: state.shotLive || state.tracking ? state.shotAim : state.camYaw,
      aim: state.aim,
      tracking: state.tracking,
      shotLive: state.shotLive,
      cueLive: !!(cue && cue.live),
      cueX: cue ? cue.x : null,
      cueZ: cue ? cue.z : null,
      balls: living().length,
      upY: cameraBasis().upY,
    };
  },
  squareHit() {
    parkExcept(['cue', 'red-0']);
    confirmPlaceFn();
    placeNamed('cue', 0, 1.28);
    placeNamed('red-0', 0, 0.52);
    state.aim = 0;
    state.on = 'RED';
    state.breakScore = 0;
    state.shotLive = false;
    state.firstHit = null;
    state.turn = 'PLAYER';
    enterCueCam();
    sync();
    return { ...play };
  },
  getState() { sync(); return { ...play }; },
  ballInfo(id) {
    const b = ballById(id);
    if (!b) return null;
    return {
      id: b.id, kind: b.kind, live: b.live, dropping: !!b.dropping, potted: !!b.potted,
      visible: !!b.mesh.visible, shadow: !!b.shadow.visible, pending: !!b.pending,
      x: b.x, z: b.z,
    };
  },
  tableFill() {
    updateCamera(1);
    camera.updateMatrixWorld(true);
    const corners = [
      [-HALF_W, -HALF_L], [HALF_W, -HALF_L], [-HALF_W, HALF_L], [HALF_W, HALF_L],
    ].map(([x, z]) => {
      const v = new THREE.Vector3(x, 0.02, z);
      v.project(camera);
      return { x: (v.x * 0.5 + 0.5), y: (-v.y * 0.5 + 0.5) };
    });
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return {
      width: maxX - minX,
      height: maxY - minY,
      minX, maxX, minY, maxY,
      camY: camera.position.y,
      followDistLatch: state.followDistLatch,
      topFitDist: topFitDist(),
      followCap: topFitDist() * 0.95,
    };
  },
  async decodeAudio() {
    unlockAudio();
    await loadRecordedAudio();
    const decoded = {};
    for (const [key, buf] of Object.entries(audioBuffers)) {
      decoded[key] = { duration: buf.duration, length: buf.length, sampleRate: buf.sampleRate, channels: buf.numberOfChannels };
    }
    return { ready: audioReady, error: audioError, decoded, ctx: AC ? AC.state : 'none' };
  },
  audioStatus() {
    return {
      state: AC ? AC.state : 'none',
      ready: audioReady,
      error: audioError,
      voices: activeVoices,
      maxVoices: MAX_VOICES,
      hasMaster: !!(masterGain && masterComp),
      unlocked: audioUnlocked,
      silentUnlock: silentUnlockDone,
      audioSession: (typeof navigator !== 'undefined' && navigator.audioSession) ? navigator.audioSession.type : null,
      audioSessionSet,
      rawCount: Object.keys(audioRaw).length,
      decodedCount: Object.keys(audioBuffers).length,
      htmlPools: Object.keys(htmlAudioPool).length,
      compressor: masterComp ? {
        threshold: masterComp.threshold.value,
        knee: masterComp.knee.value,
        ratio: masterComp.ratio.value,
        attack: masterComp.attack.value,
        release: masterComp.release.value,
      } : null,
      eq: masterHighpass && masterHighshelf ? {
        highpassHz: masterHighpass.frequency.value,
        highshelfHz: masterHighshelf.frequency.value,
        highshelfDb: masterHighshelf.gain.value,
      } : null,
      clackGateSec: CLACK_GATE_SEC,
      lastAnyClackAt,
      lastPocketDropName,
      lastPocketDropDelayMs,
      pocketDropCycle,
    };
  },
  pauseRender(on) {
    holdFrame = !!on;
    last = performance.now();
    return holdFrame;
  },
  audioGateProbe() {
    const t0 = performance.now();
    lastAnyClackAt = 0;
    lastSampleAt.ball_clack = 0;
    lastSampleAt.ball_clack_2 = 0;
    playSample('ball_clack', 0.7, 1);
    const afterFirst = lastAnyClackAt;
    playSample('ball_clack_2', 0.7, 1);
    const blocked = lastAnyClackAt === afterFirst;
    return {
      gateMs: CLACK_GATE_SEC * 1000,
      firstAt: afterFirst,
      blockedImmediateSecond: blocked,
      elapsedMs: performance.now() - t0,
    };
  },
  pocketDropStatus() {
    return {
      cycle: pocketDropCycle,
      lastName: lastPocketDropName,
      lastAt: lastPocketDropAt,
      delayMs: lastPocketDropDelayMs,
      log: pocketDropLog.slice(),
    };
  },
  async clackGateTimed() {
    const waitMs = (ms) => {
      const until = performance.now() + ms;
      while (performance.now() < until) {}
    };
    lastAnyClackAt = 0;
    lastSampleAt.ball_clack = 0;
    lastSampleAt.ball_clack_2 = 0;
    playSample('ball_clack', 0.7, 1);
    const first = lastAnyClackAt;
    waitMs(10);
    playSample('ball_clack_2', 0.7, 1);
    const blockedAt10 = lastAnyClackAt === first;
    waitMs(30);
    playSample('ball_clack_2', 0.72, 1);
    const allowedAt40 = lastAnyClackAt !== first;
    return { gateMs: CLACK_GATE_SEC * 1000, blockedAt10, allowedAt40, first, last: lastAnyClackAt };
  },
  forcePocketSound() {
    const t0 = performance.now();
    lastPocketDropDelayMs = 155;
    setTimeout(() => {
      lastPocketDropDelayMs = performance.now() - t0;
      pocketThud();
    }, 155);
    return { scheduledAt: t0, delayMs: 155 };
  },
  defaultCuePocketBounds() {
    this.setCam('CUE');
    updateCamera(1);
    return this.tableScreenBounds();
  },
  async recoverAudio() {
    const ctx = ensureAudio();
    if (ctx && ctx.state !== 'running') {
      try { await ctx.resume(); } catch (err) {}
    }
    return this.audioStatus();
  },
  burstAudio(count) {
    const n = Math.max(1, count || 24);
    const errors = [];
    for (let i = 0; i < n; i++) {
      try {
        playSample(i % 2 ? 'ball_clack' : 'ball_clack_2', 0.7, 1);
        if (i % 3 === 0) playSample('cushion_thud', 0.6, 1);
        if (i % 5 === 0) playSample('pocket_drop_' + ((i % 3) + 1), 0.8, 1);
      } catch (err) {
        errors.push(String(err && err.message || err));
      }
    }
    return { errors, status: this.audioStatus() };
  },
  hapticLog() {
    return hapticLog.slice();
  },
  triggerHaptic(kind, intensity) {
    triggerHaptic(kind, intensity);
    return hapticLog.slice(-1)[0];
  },
  aimStatus() {
    predictAim();
    const cue = cueBall();
    return {
      aiming: !!(cue && !moving() && !state.striking && !state.shotLive),
      aimVisible: aimRibbon.visible,
      previewVisible: previewRibbon.visible,
      tangentVisible: previewBank.visible,
      ghostVisible: ghost.visible,
      aimOpacity: aimRibbon.material.opacity,
      previewOpacity: previewRibbon.material.opacity,
      tangentOpacity: previewBank.material.opacity,
      ghostOpacity: ghost.material.opacity,
      ghost2Visible: ghost2.visible,
      ghost3Visible: ghost3.visible,
      plantVisible: plantRibbon.visible,
      plant2Visible: plantRibbon2.visible,
      plantOpacity: plantRibbon.visible ? plantRibbon.material.opacity : 0,
      plant2Opacity: plantRibbon2.visible ? plantRibbon2.material.opacity : 0,
      charging: state.charging,
    };
  },
  setPower(power) {
    state.power = THREE.MathUtils.clamp(power, 0, 1);
    state.charging = state.power > 0;
    hud();
    sync();
    return {
      power: state.power,
      force: forceRatio(state.power),
      pace: paceBand(state.power),
      label: document.getElementById('cuepct').textContent,
      fill: document.getElementById('cuefill').style.background,
    };
  },
  plantPreview() {
    parkExcept(['cue', 'red-0', 'red-1', 'red-2']);
    confirmPlaceFn();
    placeNamed('cue', 0, 2.35);
    placeNamed('red-0', 0, 0.55);
    placeNamed('red-1', 0, -0.18);
    placeNamed('red-2', 0, -0.92);
    state.aim = 0;
    clampSpin(0, 0);
    state.shotLive = false;
    state.turn = 'PLAYER';
    enterCueCam();
    updateCueMesh(0);
    updateCamera(1);
    predictAim();
    hud();
    sync();
    return this.aimStatus();
  },
  rackInfo() {
    return balls.map((b) => ({
      id: b.id, kind: b.kind, value: b.value, x: b.x, z: b.z, live: b.live,
      color: b.mesh.material.color.getHex(),
    }));
  },
  cueAlign() {
    updateCueMesh(0);
    cueGroup.updateMatrixWorld(true);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cueGroup.quaternion);
    const shot = new THREE.Vector3(Math.sin(state.aim), 0, -Math.cos(state.aim));
    const cue = cueBall();
    const tip = cueTipWorld();
    return {
      shaftX: dir.x, shaftY: dir.y, shaftZ: dir.z,
      shotX: shot.x, shotY: shot.y, shotZ: shot.z,
      parallel: dir.dot(shot),
      pitch: cueGroup.rotation.x,
      spinX: state.spinX,
      spinY: state.spinY,
      tipX: tip.x, tipY: tip.y, tipZ: tip.z,
      cueX: cue ? cue.x : 0,
      cueY: R,
      cueZ: cue ? cue.z : 0,
      spinGridVisible: spinGrid.visible,
      spinZoom: state.spinZoom,
    };
  },
  frameBalls() {
    camera.updateMatrixWorld(true);
    const items = [];
    for (const b of balls) {
      if (!(b.live || b.dropping) || !onTable(b)) continue;
      const active = b.cue || b.dropping || speedOf(b) > FOLLOW_MOVE || (b.travel || 0) > 0.04 || (state.firstHit && b.id === state.firstHit);
      if (!active) continue;
      const v = new THREE.Vector3(b.x, R, b.z);
      v.project(camera);
      items.push({
        id: b.id, x: b.x, z: b.z, speed: speedOf(b),
        ndcX: v.x, ndcY: v.y,
        visible: Math.abs(v.x) <= 0.84 && Math.abs(v.y) <= 0.80 && v.z < 1,
      });
    }
    return items;
  },
  cameraFrame() {
    sync();
    const elev = Math.atan2(camera.position.y - camRig.ly, Math.hypot(camera.position.x - camRig.lx, camera.position.z - camRig.lz));
    const focus = state.tracking ? trackPose() : { lx: 0, lz: 0 };
    return {
      tracking: state.tracking,
      striking: state.striking,
      shotLive: state.shotLive,
      moving: moving(),
      camX: camera.position.x,
      camY: camera.position.y,
      camZ: camera.position.z,
      elev,
      elevDeg: elev * 180 / Math.PI,
      upY: cameraBasis().upY,
      rightY: cameraBasis().rightY,
      fov: camera.fov,
      focusX: focus.lx,
      focusZ: focus.lz,
      cueSpeed: cueBallAny() ? speedOf(cueBallAny()) : 0,
    };
  },
    cameraShot() {
    updateCamera(0.016);
    sync();
    const elev = Math.atan2(camera.position.y - camRig.ly, Math.hypot(camera.position.x - camRig.lx, camera.position.z - camRig.lz));
    return {
      tracking: state.tracking,
      striking: state.striking,
      shotLive: state.shotLive,
      camX: camera.position.x,
      camY: camera.position.y,
      camZ: camera.position.z,
      elev,
      elevDeg: elev * 180 / Math.PI,
      upY: cameraBasis().upY,
      rightY: cameraBasis().rightY,
      fov: camera.fov,
    };
  },
  confirmPlace() {
    const ok = confirmPlaceFn();
    updateCueMesh(0);
    updateCamera(1);
    predictAim();
    hud();
    sync();
    return { ok, placing: state.placing, cueX: cueBallAny() ? cueBallAny().x : 0, cueZ: cueBallAny() ? cueBallAny().z : 0 };
  },
  dragCueInD(x, z) {
    if (!state.placing) enterPlaceD('');
    const cue = cueBallAny();
    const spot = clampToD(x, z);
    if (cue && !occupied(spot.x, spot.z, cue)) {
      cue.x = spot.x;
      cue.z = spot.z;
    }
    sync();
    return { x: cue ? cue.x : 0, z: cue ? cue.z : 0, inD: cue ? inD(cue.x, cue.z) : false, placing: state.placing };
  },
  placeStatus() {
    const cue = cueBallAny();
    return {
      placing: state.placing,
      cueX: cue ? cue.x : 0,
      cueZ: cue ? cue.z : 0,
      inD: cue ? inD(cue.x, cue.z) : false,
      baulkZ: BAULK_Z,
      dR: D_R,
      pill: document.getElementById('placepill') ? document.getElementById('placepill').textContent : '',
      pillShown: document.getElementById('placepill') ? document.getElementById('placepill').classList.contains('show') : false,
      dHand: !!state.dHand,
      moveShown: document.getElementById('moveinbtn') ? document.getElementById('moveinbtn').classList.contains('show') : false,
    };
  },
  reenterPlaceD() {
    const ok = reenterPlaceD();
    hud();
    sync();
    return { ok, placing: state.placing, dHand: !!state.dHand };
  },
  tableLegStatus() {
    const outerX = HALF_W + RAIL_OUTER;
    const outerZ = HALF_L + RAIL_OUTER;
    return tableLegs.map((leg) => {
      const footY = leg.position.y - LEG_DROP;
      return {
        x: leg.position.x,
        z: leg.position.z,
        topY: leg.position.y,
        footY,
        onFloor: Math.abs(footY - FLOOR_Y) < 0.004,
        insideRail: Math.abs(leg.position.x) + 0.19 <= outerX + 0.001 && Math.abs(leg.position.z) + 0.19 <= outerZ + 0.02,
        underApron: Math.abs(leg.position.x) <= APRON_W * 0.5 && Math.abs(leg.position.z) <= APRON_L * 0.5,
      };
    });
  },
  openMarks() {
    setMarksOpen(true);
    return this.marksStatus();
  },
  closeMarks() {
    setMarksOpen(false);
    return this.marksStatus();
  },
  marksStatus() {
    refreshMarksCard();
    return {
      open: state.marksOpen,
      frame: document.getElementById('mkframe').textContent,
      brk: document.getElementById('mkbreak').textContent,
      reds: document.getElementById('mkreds').textContent,
      pts: document.getElementById('mkpts').textContent,
      ball: document.getElementById('mkball').textContent,
      phase: document.getElementById('marksphase').textContent,
      log: [...document.querySelectorAll('#markslog li')].map((li) => li.textContent),
      score: state.score,
      cpuScore: state.cpuScore,
      breakScore: state.breakScore,
      highBreak: state.highBreak,
      redsLeft: redsLeftCount(),
      pointsRemaining: pointsRemaining(),
      ballOn: ballOnLabel(),
    };
  },
  cushionContact() {
    return {
      R,
      limX: limX(),
      limZ: limZ(),
      inset: CUSHION_INNER_INSET,
      noseX: cushionInnerNoseX(),
      noseZ: cushionInnerNoseZ(),
      halfW: HALF_W,
      halfL: HALF_L,
    };
  },
  closeCushionCam() {
    state.inspectCam = {
      x: limX() - 0.55,
      y: 0.62,
      z: 2.15,
      lx: limX() + 0.02,
      ly: R * 0.85,
      lz: 1.55,
      fov: 32,
    };
    updateCamera(1);
    sync();
  },
  legsCam() {
    state.inspectCam = {
      x: 5.4,
      y: 0.35,
      z: 6.8,
      lx: 1.6,
      ly: -0.72,
      lz: 3.4,
      fov: 42,
    };
    updateCamera(1);
    sync();
    return this.tableLegStatus();
  },
  parkColoursForClearance() {
    for (const b of balls) {
      if (b.kind === 'red') {
        b.live = false;
        b.potted = true;
        b.dropping = false;
        b.pending = false;
        b.mesh.visible = false;
        b.shadow.visible = false;
      }
    }
    state.on = 'COLOR';
    state.redsAtShot = 0;
    state.awaitingLastColour = false;
    confirmPlaceFn();
    sync();
    return this.marksStatus();
  },
  forcePot(id) {
    const b = ballById(id);
    if (!b) return null;
    if (!b.live) showBall(b);
    b.foulPot = false;
    state.shotLive = true;
    state.shotFoul = false;
    state.foulWhy = '';
    state.shotPotted = [];
    state.redsAtShot = redsLeftCount();
    pocketBall(b);
    b.dropping = false;
    hideBall(b);
    afterRemoval();
    if (state.shotFoul) settleFoulMarks();
    state.shotLive = false;
    hud();
    sync();
    return this.ballInfo(id);
  },
  leaveLastRed() {
    for (const b of balls) {
      if (b.kind === 'red' && b.id !== 'red-14') {
        b.live = false;
        b.potted = true;
        b.dropping = false;
        b.pending = false;
        b.mesh.visible = false;
        b.shadow.visible = false;
      }
    }
    state.on = 'RED';
    state.redsAtShot = 1;
    state.awaitingLastColour = false;
    confirmPlaceFn();
    hud();
    sync();
    return this.marksStatus();
  },
  obstructBridge() {
    parkExcept(['cue', 'brown']);
    confirmPlaceFn();
    placeNamed('cue', 0, 1.4);
    placeNamed('brown', 0, 1.4 + 2.2 * R);
    state.aim = 0;
    state.on = 'RED';
    state.shotLive = false;
    state.turn = 'PLAYER';
    enterCueCam();
    updateCueMesh(0);
    updateCamera(1);
    predictAim();
    hud();
    sync();
    return this.bridgeClearance();
  },
  bridgeClearance() {
    updateCueMesh(0);
    cueGroup.updateMatrixWorld(true);
    const cue = cueBall();
    const tip = cueTipWorld();
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(cueGroup.quaternion).normalize();
    let minShaftY = Infinity;
    let minOverBall = Infinity;
    let hits = 0;
    const samples = [];
    for (let d = 0.03; d <= CUE_LEN; d += 0.012) {
      const local = tip.clone().addScaledVector(axis, d);
      const rad = shaftRadiusAt(d);
      const shaftBottom = local.y - rad;
      minShaftY = Math.min(minShaftY, shaftBottom);
      for (const b of balls) {
        if (!cue || b === cue || !b.live || b.dropping || b.potted) continue;
        const dist = Math.hypot(local.x - b.x, local.z - b.z);
        if (dist <= R + rad + 0.01) {
          hits += 1;
          minOverBall = Math.min(minOverBall, shaftBottom);
          samples.push({ d, id: b.id, dist, bottom: shaftBottom, y: local.y, rad });
        }
      }
    }
    return {
      pitch: cueGroup.rotation.x,
      pitchDeg: -cueGroup.rotation.x * 180 / Math.PI,
      minShaftY,
      minOverBall: hits ? minOverBall : null,
      hits,
      ballTop: 2 * R,
      clear: hits === 0 || minOverBall > 2 * R,
      shaftBottomY: hits ? minOverBall : minShaftY,
      aimVisible: aimRibbon.visible,
      cueX: cue ? cue.x : 0,
      cueZ: cue ? cue.z : 0,
      tipY: cueTipWorld().y,
      samples: samples.slice(0, 8),
    };
  },
  scoreboardStatus() {
    hud();
    const board = document.getElementById('scoreboard');
    const rect = board ? board.getBoundingClientRect() : null;
    const top = document.getElementById('toprow');
    const topRect = top ? top.getBoundingClientRect() : null;
    const cs = board ? getComputedStyle(board) : null;
    const passive = ['badge', 'sbplayer', 'sbrival', 'sbframes', 'sbreds', 'sbpts', 'ballpill', 'ballpilltxt'];
    const pointerNone = passive.every((id) => {
      const el = document.getElementById(id);
      return !el || getComputedStyle(el).pointerEvents === 'none';
    });
    return {
      visible: !!(board && cs && cs.display !== 'none'),
      text: board ? board.innerText.replace(/\s+/g, ' ').trim() : '',
      player: document.getElementById('score') ? document.getElementById('score').textContent : '',
      frames: document.getElementById('sbframescore') ? document.getElementById('sbframescore').textContent : '',
      opp: document.getElementById('sbopp') ? document.getElementById('sbopp').textContent : '',
      brk: document.getElementById('breakscore') ? document.getElementById('breakscore').textContent : '',
      reds: document.getElementById('sbredsn') ? document.getElementById('sbredsn').textContent : '',
      pts: document.getElementById('sbptsn') ? document.getElementById('sbptsn').textContent : '',
      ball: document.getElementById('ballpilltxt') ? document.getElementById('ballpilltxt').textContent : '',
      rect: rect ? { x: rect.x, y: rect.y, w: rect.width, h: rect.height, bottom: rect.bottom } : null,
      topRow: topRect ? { y: topRect.y, bottom: topRect.bottom } : null,
      overlapButtons: !!(rect && topRect && rect.bottom > topRect.y + 1),
      background: cs ? cs.backgroundColor : '',
      backgroundImage: cs ? cs.backgroundImage : '',
      pointerEvents: cs ? cs.pointerEvents : '',
      border: cs ? cs.borderTopWidth : '',
      pointerNone,
      hudBottom: Math.max(rect ? rect.bottom : 0, topRect ? topRect.bottom : 0),
    };
  },
  visualStatus() {
    const clothTex = clothMaps.color;
    return {
      pixelRatio: renderer.getPixelRatio(),
      devicePixelRatio: window.devicePixelRatio || 1,
      shadowMapSize: key.shadow.mapSize.x,
      shadowMapH: key.shadow.mapSize.y,
      shadowType: renderer.shadowMap.type,
      pcfSoft: renderer.shadowMap.type === THREE.PCFSoftShadowMap || renderer.shadowMap.type === THREE.PCFShadowMap,
      shadowTypeName: renderer.shadowMap.type === THREE.PCFShadowMap ? 'PCFShadowMap' : String(renderer.shadowMap.type),
      toneMapping: renderer.toneMapping,
      aces: renderer.toneMapping === THREE.ACESFilmicToneMapping,
      exposure: renderer.toneMappingExposure,
      outputColorSpace: renderer.outputColorSpace,
      srgb: renderer.outputColorSpace === THREE.SRGBColorSpace,
      environment: !!scene.environment,
      clothAnisotropy: clothTex ? clothTex.anisotropy : 0,
      woodAnisotropy: woodMap ? woodMap.anisotropy : 0,
      clothSize: clothTex && clothTex.image ? [clothTex.image.width, clothTex.image.height] : null,
      woodSize: woodMap && woodMap.image ? [woodMap.image.width, woodMap.image.height] : null,
      maxAniso: MAX_ANISO,
      pocketMetalness: pocketBrass.metalness,
      pocketRoughness: pocketBrass.roughness,
      tableLegs: tableLegs.length,
      clothEmerald: CLOTHS.emerald.cloth,
      clothNap: CLOTHS.emerald.nap,
    };
  },
  projectPoint(x, y, z) {
    updateCamera(1);
    camera.updateMatrixWorld(true);
    return screen01(x, y, z);
  },
  aimPathStatus() {
    predictAim();
    updateCueMesh(0);
    updateCamera(1);
    camera.updateMatrixWorld(true);
    const cue = cueBall();
    const path = state.aimPath;
    const cueN = cue ? screen01(cue.x, R, cue.z) : null;
    const objN = path ? screen01(path.objX, R, path.objZ) : null;
    const pktN = path ? screen01(path.pocketX, 0.04, path.pocketZ) : null;
    const inView = (n) => !!(n && n.ndcX >= 0 && n.ndcX <= 1 && n.ndcY >= 0 && n.ndcY <= 1 && n.clipZ < 1);
    const lineEnd = path ? Math.hypot(path.lineEndX - path.pocketX, path.lineEndZ - path.pocketZ) : null;
    const previewEnd = previewRibbon.visible ? {
      x: previewRibbon.position.x + Math.sin(previewRibbon.rotation.y) * previewRibbon.scale.z * 0.5,
      z: previewRibbon.position.z + Math.cos(previewRibbon.rotation.y) * previewRibbon.scale.z * 0.5,
    } : null;
    const previewToPocket = previewEnd && path ? Math.hypot(previewEnd.x - path.pocketX, previewEnd.z - path.pocketZ) : null;
    return {
      aiming: !!path,
      pocket: !!(path && path.pocket),
      halo: false,
      previewVisible: previewRibbon.visible,
      cue: cueN,
      object: objN,
      pocketNdc: pktN,
      cueIn: inView(cueN),
      objectIn: inView(objN),
      pocketIn: inView(pktN),
      allIn: inView(cueN) && inView(objN) && inView(pktN),
      lineToPocket: !!(path && path.pocket && previewToPocket != null && previewToPocket < 0.16),
      lineEnd,
      previewToPocket,
      path,
      camElev: state.camElev,
      camDist: state.camDist,
    };
  },
  cueCamSteady() {
    updateCueMesh(0);
    updateCamera(1);
    camera.updateMatrixWorld(true);
    const cue = cueBall();
    const dx = cue ? camera.position.x - cue.x : 0;
    const dz = cue ? camera.position.z - cue.z : 0;
    const dy = cue ? camera.position.y - R * 0.28 : camera.position.y;
    const horiz = Math.hypot(dx, dz);
    return {
      camMode: state.camMode,
      aim: state.aim,
      camElev: state.camElev,
      camDist: state.camDist,
      camFov: camera.fov,
      camX: camera.position.x,
      camY: camera.position.y,
      camZ: camera.position.z,
      lookX: camRig.lx,
      lookY: camRig.ly,
      lookZ: camRig.lz,
      orbitDist: Math.hypot(horiz, dy),
      orbitElev: Math.atan2(dy, Math.max(1e-6, horiz)),
      cueX: cue ? cue.x : 0,
      cueZ: cue ? cue.z : 0,
    };
  },
  aimLineMetrics() {
    predictAim();
    const widthOf = (line) => (line && line.userData && line.userData.coreWidth) || (line && line.geometry && line.geometry.parameters ? line.geometry.parameters.width : null);
    const plantEnd = plantRibbon.visible ? {
      x: plantRibbon.position.x + Math.sin(plantRibbon.rotation.y) * plantRibbon.scale.z * 0.5,
      z: plantRibbon.position.z + Math.cos(plantRibbon.rotation.y) * plantRibbon.scale.z * 0.5,
      len: plantRibbon.scale.z,
    } : null;
    const plant2End = plantRibbon2.visible ? {
      x: plantRibbon2.position.x + Math.sin(plantRibbon2.rotation.y) * plantRibbon2.scale.z * 0.5,
      z: plantRibbon2.position.z + Math.cos(plantRibbon2.rotation.y) * plantRibbon2.scale.z * 0.5,
      len: plantRibbon2.scale.z,
    } : null;
    return {
      aimWidth: widthOf(aimRibbon),
      previewWidth: widthOf(previewRibbon),
      bankWidth: widthOf(previewBank),
      plantWidth: widthOf(plantRibbon),
      plant2Width: widthOf(plantRibbon2),
      aimVisible: aimRibbon.visible,
      previewVisible: previewRibbon.visible,
      bankVisible: previewBank.visible,
      plantVisible: plantRibbon.visible,
      plant2Visible: plantRibbon2.visible,
      ghostVisible: ghost.visible,
      ghost2Visible: ghost2.visible,
      ghost3Visible: ghost3.visible,
      ghostInner: ghost.geometry && ghost.geometry.parameters ? ghost.geometry.parameters.innerRadius : null,
      ghostOuter: ghost.geometry && ghost.geometry.parameters ? ghost.geometry.parameters.outerRadius : null,
      plantEnd,
      plant2End,
      path: state.aimPath,
    };
  },
  pocketHaloCount() {
    let count = 0;
    scene.traverse((obj) => {
      if (!obj || !obj.isMesh) return;
      const name = String(obj.name || '');
      if (/pocket.?halo|lock.?ring|target.?halo/i.test(name)) count += 1;
      if (obj.userData && obj.userData.pocketHalo) count += 1;
    });
    return { count, haloVisible: false };
  },
  tableScreenBounds() {
    updateCamera(1);
    camera.updateMatrixWorld(true);
    const pts = [];
    const push = (x, y, z) => pts.push(screen01(x, y, z));
    const corners = [
      [-HALF_W, -HALF_L], [HALF_W, -HALF_L], [-HALF_W, HALF_L], [HALF_W, HALF_L],
      [-HALF_W, 0], [HALF_W, 0], [0, -HALF_L], [0, HALF_L],
    ];
    for (const [x, z] of corners) {
      push(x, 0.02, z);
      push(x, 0.30, z);
    }
    for (const p of pockets) {
      const outer = p.wellR + (p.corner ? 0.078 : 0.066);
      push(p.x, 0.03, p.z);
      push(p.x + Math.sign(p.x || 1) * outer, 0.03, p.z);
      push(p.x, 0.03, p.z + Math.sign(p.z || 1) * outer);
    }
    const vis = pts.filter((p) => p.clipZ < 1);
    const xs = vis.map((p) => p.ndcX);
    const ys = vis.map((p) => p.ndcY);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const farRail = screen01(0, 0.28, -HALF_L);
    const nearRail = screen01(0, 0.28, HALF_L);
    const pocketNdc = pockets.map((p) => {
      const n = screen01(p.x, 0.03, p.z);
      return { x: p.x, z: p.z, ndcX: n.ndcX, ndcY: n.ndcY, inView: n.ndcX >= 0 && n.ndcX <= 1 && n.ndcY >= 0 && n.ndcY <= 1 && n.clipZ < 1 };
    });
    return {
      minX, maxX, minY, maxY,
      widthFrac: maxX - minX,
      heightFrac: maxY - minY,
      emptyAboveFarRail: Math.max(0, farRail.ndcY),
      farRailNdcY: farRail.ndcY,
      nearRailNdcY: nearRail.ndcY,
      pocketsVisible: pocketNdc.filter((p) => p.inView).length,
      pocketNdc,
      camMode: state.camMode,
      fov: camera.fov,
    };
  },
  lineUpLandscapeCushionCut() {
    parkExcept(['cue', 'red-0']);
    confirmPlaceFn();
    placeNamed('cue', -2.18, 4.55);
    placeNamed('red-0', -0.35, 3.15);
    const p = pockets[3];
    const cue = ballById('cue');
    const obj = ballById('red-0');
    const dx = obj.x - p.x;
    const dz = obj.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const gx = obj.x + (dx / len) * 2 * R;
    const gz = obj.z + (dz / len) * 2 * R;
    state.aim = Math.atan2(gx - cue.x, -(gz - cue.z));
    state.on = 'RED';
    state.shotLive = false;
    state.turn = 'PLAYER';
    clampSpin(0, 0);
    enterCueCam();
    updateCueMesh(0);
    predictAim();
    updateCamera(1);
    hud();
    sync();
    const path = this.aimPathStatus();
    const pocketBR = screen01(pockets[3].x, 0.03, pockets[3].z);
    const pocketBL = screen01(pockets[2].x, 0.03, pockets[2].z);
    return {
      ...path,
      pocketBR: { ndcX: pocketBR.ndcX, ndcY: pocketBR.ndcY, inView: pocketBR.ndcX >= 0.03 && pocketBR.ndcX <= 0.97 && pocketBR.ndcY >= 0.03 && pocketBR.ndcY <= 0.97 && pocketBR.clipZ < 1 },
      pocketBL: { ndcX: pocketBL.ndcX, ndcY: pocketBL.ndcY, inView: pocketBL.ndcX >= 0.03 && pocketBL.ndcX <= 0.97 && pocketBL.ndcY >= 0.03 && pocketBL.ndcY <= 0.97 && pocketBL.clipZ < 1 },
      bounds: this.tableScreenBounds(),
    };
  },
  pocketLockSweep() {
    parkExcept(['cue', 'red-0']);
    confirmPlaceFn();
    const p = pockets[3];
    placeNamed('red-0', 1.62, 4.18);
    placeNamed('cue', 0.72, 4.58);
    const cue = ballById('cue');
    const obj = ballById('red-0');
    const dx = obj.x - p.x;
    const dz = obj.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const gx = obj.x + (dx / len) * 2 * R;
    const gz = obj.z + (dz / len) * 2 * R;
    const base = Math.atan2(gx - cue.x, -(gz - cue.z));
    const samples = [];
    const step = 0.15 * Math.PI / 180;
    for (let i = -8; i <= 8; i++) {
      state.aim = base + i * step;
      state.camYaw = state.aim;
      predictAim();
      const path = state.aimPath;
      const end = previewRibbon.visible ? {
        x: previewRibbon.position.x + Math.sin(previewRibbon.rotation.y) * previewRibbon.scale.z * 0.5,
        z: previewRibbon.position.z + Math.cos(previewRibbon.rotation.y) * previewRibbon.scale.z * 0.5,
      } : null;
      let along = null;
      let lateral = null;
      if (end && path) {
        const dx = end.x - path.objX;
        const dz = end.z - path.objZ;
        const len = Math.hypot(dx, dz) || 1;
        const dirx = Math.sin(state.aim);
        // object-ball direction is the collision normal, not cue aim
        const ndx = path.destX - path.objX;
        const ndz = path.destZ - path.objZ;
        const nlen = Math.hypot(ndx, ndz) || 1;
        along = (dx * ndx + dz * ndz) / nlen;
        lateral = Math.abs(dx * ndz - dz * ndx) / nlen;
        void dirx;
      }
      samples.push({
        i,
        aim: state.aim,
        pocket: !!(path && path.pocket),
        destX: path ? path.destX : null,
        destZ: path ? path.destZ : null,
        endX: end ? end.x : null,
        endZ: end ? end.z : null,
        lateral,
        along,
        snappedToCenter: !!(path && path.pocket && Math.hypot(path.destX - p.x, path.destZ - p.z) < 0.04),
      });
    }
    let maxJump = 0;
    let maxLateral = 0;
    let snapCount = 0;
    for (let i = 1; i < samples.length; i++) {
      if (samples[i].endX == null || samples[i - 1].endX == null) continue;
      maxJump = Math.max(maxJump, Math.hypot(samples[i].endX - samples[i - 1].endX, samples[i].endZ - samples[i - 1].endZ));
      maxLateral = Math.max(maxLateral, samples[i].lateral || 0);
      if (samples[i].snappedToCenter) snapCount += 1;
    }
    return {
      samples,
      maxJump,
      maxLateral,
      snapCount,
      pocketMouthPointPresent: typeof pocketMouthPoint === 'function',
      continuous: maxLateral < 0.002 && snapCount === 0,
    };
  },
  lineUpCornerCut() {
    parkExcept(['cue', 'red-0']);
    confirmPlaceFn();
    const p = pockets[0];
    placeNamed('red-0', p.x + 0.92, p.z + 1.18);
    placeNamed('cue', p.x + 1.62, p.z + 2.18);
    const cue = ballById('cue');
    const obj = ballById('red-0');
    const dx = obj.x - p.x;
    const dz = obj.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const gx = obj.x + (dx / len) * 2 * R;
    const gz = obj.z + (dz / len) * 2 * R;
    state.aim = Math.atan2(gx - cue.x, -(gz - cue.z));
    state.on = 'RED';
    state.shotLive = false;
    state.turn = 'PLAYER';
    clampSpin(0, 0);
    enterCueCam();
    updateCueMesh(0);
    predictAim();
    updateCamera(1);
    hud();
    sync();
    return this.aimPathStatus();
  },
  lineUpMiddleCut() {
    parkExcept(['cue', 'red-0']);
    confirmPlaceFn();
    const p = pockets[4];
    placeNamed('red-0', p.x + 1.05, p.z + 0.42);
    placeNamed('cue', p.x + 1.72, p.z + 1.55);
    const cue = ballById('cue');
    const obj = ballById('red-0');
    const dx = obj.x - p.x;
    const dz = obj.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const gx = obj.x + (dx / len) * 2 * R;
    const gz = obj.z + (dz / len) * 2 * R;
    state.aim = Math.atan2(gx - cue.x, -(gz - cue.z));
    state.on = 'RED';
    state.shotLive = false;
    state.turn = 'PLAYER';
    clampSpin(0, 0);
    enterCueCam();
    updateCueMesh(0);
    predictAim();
    updateCamera(1);
    hud();
    sync();
    return this.aimPathStatus();
  },
  lineUpLongCut() {
    parkExcept(['cue', 'red-0']);
    confirmPlaceFn();
    const p = pockets[1];
    placeNamed('red-0', 0.15, -3.55);
    placeNamed('cue', -1.35, 3.15);
    const cue = ballById('cue');
    const obj = ballById('red-0');
    const dx = obj.x - p.x;
    const dz = obj.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const gx = obj.x + (dx / len) * 2 * R;
    const gz = obj.z + (dz / len) * 2 * R;
    state.aim = Math.atan2(gx - cue.x, -(gz - cue.z));
    state.on = 'RED';
    state.shotLive = false;
    state.turn = 'PLAYER';
    clampSpin(0, 0);
    enterCueCam();
    updateCueMesh(0);
    predictAim();
    updateCamera(1);
    hud();
    sync();
    return this.aimPathStatus();
  },
  rackOverlap() {
    const items = balls.filter((b) => b.live);
    let minGap = Infinity;
    let overlaps = 0;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const d = Math.hypot(items[i].x - items[j].x, items[i].z - items[j].z);
        minGap = Math.min(minGap, d);
        if (d < R * 2 - 1e-4) overlaps += 1;
      }
    }
    return { R, count: items.length, minGap, overlaps, diameter: R * 2, tableFrac: (R * 2) / TABLE_W };
  },
  cueFollowStatus() {
    if (!(state.followThrough > 0 || state.cueFade > 0)) updateCueMesh(0);
    const origin = state.strikeOrigin;
    const dx = origin ? cueGroup.position.x - origin.x : 0;
    const dz = origin ? cueGroup.position.z - origin.z : 0;
    const cue = cueBallAny();
    return {
      origin,
      meshX: cueGroup.position.x,
      meshZ: cueGroup.position.z,
      dist: origin ? Math.hypot(dx, dz) : null,
      cueX: cue ? cue.x : null,
      cueZ: cue ? cue.z : null,
      cueDist: cue && origin ? Math.hypot(cue.x - origin.x, cue.z - origin.z) : null,
      followThrough: state.followThrough,
      cueFade: state.cueFade,
      visible: cueGroup.visible,
    };
  },
  spinGridMatch() {
    updateCueMesh(0);
    updateCamera(1);
    cueGroup.updateMatrixWorld(true);
    spinGrid.updateMatrixWorld(true);
    const tip = cueTipWorld();
    const grid = new THREE.Vector3();
    spinDot.getWorldPosition(grid);
    const cue = cueBall();
    const cam = camera.position;
    const look = new THREE.Vector3(camRig.lx, camRig.ly, camRig.lz);
    return {
      spinZoom: state.spinZoom,
      spinX: state.spinX,
      spinY: state.spinY,
      tipX: tip.x, tipY: tip.y, tipZ: tip.z,
      gridX: grid.x, gridY: grid.y, gridZ: grid.z,
      error: Math.hypot(tip.x - grid.x, tip.y - grid.y, tip.z - grid.z),
      cueX: cue ? cue.x : 0,
      cueY: R,
      cueZ: cue ? cue.z : 0,
      camX: cam.x, camY: cam.y, camZ: cam.z,
      lookX: look.x, lookY: look.y, lookZ: look.z,
      coaxialY: Math.abs(cam.y - R),
      lookError: cue ? Math.hypot(look.x - cue.x, look.y - R, look.z - cue.z) : null,
      gridVisible: spinGrid.visible,
      reticleVisible: cueTipReticle.visible,
    };
  },
  settleShot() {
    for (const b of balls) {
      b.vx = 0; b.vz = 0; b.wx = 0; b.wy = 0; b.wz = 0;
    }
    state.shotLive = false;
    state.striking = false;
    state.followThrough = 0;
    state.cueFade = 0;
    state.tracking = false;
    state.pocketCamHold = false;
    state.pocketCamWant = false;
    state.pocketCamCool = 0.62;
    pendingAny();
    sync();
    return { ...play };
  },
  cameraSample() {
    return {
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      lx: camRig.lx,
      ly: camRig.ly,
      lz: camRig.lz,
      fov: camera.fov,
      roll: cameraBasis().rightY,
      upY: cameraWorldUpY(),
      rightY: cameraBasis().rightY,
      tracking: state.tracking,
      shotLive: state.shotLive,
      followKind: state.followKind,
      followBallId: state.followBallId,
      aim: state.aim,
    };
  },
  pocketCamStatus() {
    const lay = pocketCamLayout(false);
    const overlay = document.getElementById('pocketcam');
    const rect = overlay ? overlay.getBoundingClientRect() : null;
    return {
      on: !!state.pocketCamOn,
      want: !!state.pocketCamWant,
      hold: !!state.pocketCamHold,
      alpha: state.pocketCamAlpha,
      visible: !!(overlay && overlay.classList.contains('show') && state.pocketCamAlpha > 0.04),
      pocket: state.pocketCamPocket ? { x: state.pocketCamPocket.x, z: state.pocketCamPocket.z } : null,
      cam: { x: pocketCam.position.x, y: pocketCam.position.y, z: pocketCam.position.z, ax: state.pocketCamAx, az: state.pocketCamAz },
      layout: lay,
      proj: lay ? { x: lay.projX, y: lay.projY } : null,
      center: rect ? { x: rect.x + rect.width * 0.5, y: rect.y + rect.height * 0.5 } : null,
      rect: rect ? { x: rect.x, y: rect.y, w: rect.width, h: rect.height } : null,
      shotLive: state.shotLive,
      striking: state.striking,
    };
  },
  setPocketCam(on) {
    state.pocketCamOn = !!on;
    if (!state.pocketCamOn) {
      state.pocketCamWant = false;
      state.pocketCamHold = false;
    }
    hud();
    sync();
    return this.pocketCamStatus();
  },
};

loadStylePrefs();
applyClothMaps(state.cloth);
applyCueStyle(state.cueStyle);

let last = performance.now();
let holdFrame = false;
function frame(now) {
  if (holdFrame) {
    requestAnimationFrame(frame);
    return;
  }
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    const dt = Math.min(CAM_DT_MAX, rawDt);
    camFrameDt = dt;
    if (state.started) {
      if (state.striking) updateCueMesh(dt);
      if (!state.striking) stepPhysics(dt);
      updateDrops(dt);
      if (state.pocketHoldT > 0) state.pocketHoldT = Math.max(0, state.pocketHoldT - dt);
      if (state.pocketCamCool > 0) state.pocketCamCool = Math.max(0, state.pocketCamCool - dt);
      evaluateTurn();
      cpuThink(dt);
      checkClearance();
    }
    predictAim();
    syncMeshes(dt);
    if (!state.striking) updateCueMesh(dt);
    hud();
    tickAimPulse(dt);
    updateCamera(rawDt);
    renderer.setScissorTest(false);
    renderer.render(scene, camera);
    renderPocketCamPip();
    play.ready = true;
    play.three = THREE.REVISION;
    sync();
  } catch (err) {
    play.err = String((err && err.stack) || err);
    play.ready = true;
    if (!play._log) { console.error(play.err); play._log = true; }
  }
  requestAnimationFrame(frame);
}
resetMode('A', false);
enterCueCam();
updateCamera(1);
requestAnimationFrame(frame);
