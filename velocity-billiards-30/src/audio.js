/** Locked dry studio audio: recorded impacts, no reverb, tight playbackRate. */
import { AUDIO_URLS, clamp } from './constants.js';

const RATE_MIN = 0.98;
const RATE_MAX = 1.02;

export function createAudio() {
  let ctx = null;
  let master = null;
  let unlocked = false;
  let ready = false;
  let musicOn = false;
  let musicNodes = null;
  const buffers = {};
  let loadPromise = null;
  let pocketCycle = 0;
  let lastRail = 0;
  let clackFlip = 0;
  const lastAt = {};

  function ensureContext() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.92;
    master.connect(ctx.destination);
    return ctx;
  }

  async function load() {
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
      const c = ensureContext();
      if (!c) return;
      await Promise.all(Object.entries(AUDIO_URLS).map(async ([name, url]) => {
        const res = await fetch(url);
        const raw = await res.arrayBuffer();
        buffers[name] = await c.decodeAudioData(raw.slice(0));
      }));
      ready = true;
    })();
    return loadPromise;
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    if (!unlocked) {
      const buf = c.createBuffer(1, 1, 22050);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(master);
      src.start(0);
      unlocked = true;
    }
    load().catch(() => {});
  }

  function play(name, gain, rate) {
    const c = ensureContext();
    if (!c || !buffers[name] || !master) return;
    const now = performance.now();
    if (lastAt[name] && now - lastAt[name] < 28) return;
    lastAt[name] = now;
    const src = c.createBufferSource();
    src.buffer = buffers[name];
    src.playbackRate.value = clamp(rate == null ? 1 : rate, RATE_MIN, RATE_MAX);
    const g = c.createGain();
    g.gain.value = gain == null ? 1 : gain;
    src.connect(g);
    g.connect(master);
    src.start(0);
  }

  function clack(closing) {
    clackFlip ^= 1;
    const name = clackFlip ? 'ball_clack' : 'ball_clack_2';
    const g = clamp(0.28 + Math.min(0.62, closing * 0.08), 0.22, 0.92);
    play(name, g, 1);
  }

  function cueHit(power) {
    play('cue_hit', clamp(0.42 + power * 0.5, 0.4, 0.95), 1);
  }

  function rail(impact) {
    const now = performance.now();
    if (now - lastRail < 40) return;
    lastRail = now;
    play('cushion_thud', clamp(0.22 + Math.min(0.55, impact * 0.07), 0.18, 0.78), 1);
  }

  function pocket() {
    const names = ['pocket_drop_1', 'pocket_drop_2', 'pocket_drop_3'];
    const name = names[pocketCycle % 3];
    pocketCycle += 1;
    play(name, 0.46, 1);
  }

  function stopMusic() {
    if (!musicNodes) return;
    try { musicNodes.oscA.stop(); } catch (_) {}
    try { musicNodes.oscB.stop(); } catch (_) {}
    try { musicNodes.lfo.stop(); } catch (_) {}
    musicNodes = null;
  }

  function startMusic() {
    const c = ensureContext();
    if (!c || musicNodes) return;
    const oscA = c.createOscillator();
    const oscB = c.createOscillator();
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    const g = c.createGain();
    oscA.type = 'sine';
    oscB.type = 'triangle';
    oscA.frequency.value = 196;
    oscB.frequency.value = 246.9;
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 6;
    g.gain.value = 0.028;
    lfo.connect(lfoGain);
    lfoGain.connect(oscA.frequency);
    oscA.connect(g);
    oscB.connect(g);
    g.connect(master);
    oscA.start();
    oscB.start();
    lfo.start();
    musicNodes = { oscA, oscB, lfo, g };
  }

  function setMusic(on) {
    musicOn = !!on;
    if (musicOn) startMusic();
    else stopMusic();
  }

  return {
    unlock,
    load,
    clack,
    cueHit,
    rail,
    pocket,
    setMusic,
    isMusicOn: () => musicOn,
    isReady: () => ready,
  };
}
