import * as THREE from 'three';
import { audio, play, showStart, setHull, setScore, pulseVignette } from './shared.js';
import { createRD1 } from './rd1.js';
import { createVB1 } from './vb1.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x0c2230, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0c2230, 16, 48);
scene.background = new THREE.Color(0x0c2230);

const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 80);
const hemi = new THREE.HemisphereLight(0xb7d4dc, 0x2a1c12, 1.15);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xffd2a0, 1.55);
key.position.set(4, 8, 6);
scene.add(key);
const rim = new THREE.DirectionalLight(0x6ec8c0, 0.45);
rim.position.set(-5, 3, -4);
scene.add(rim);

const rd1 = createRD1(scene, camera);
const vb1 = createVB1(scene, camera);
let mode = 'rd1';
let game = rd1;

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

function setMode(next) {
  mode = next;
  game = next === 'vb1' ? vb1 : rd1;
  rd1.root.visible = next === 'rd1';
  vb1.root.visible = next === 'vb1';
  rd1.reset();
  vb1.reset();
  showStart(game.label());
  document.querySelectorAll('#switcher button').forEach((b) => b.classList.toggle('on', b.dataset.mode === next));
  play.mode = next;
}

const pointer = { down: false, x: 0, y: 0, sx: 0, sy: 0, t0: 0, lx: 0, curve: 0, steerX: null };
let pendingSwipe = null;

function onDown(x, y) {
  audio();
  pointer.down = true;
  pointer.x = pointer.sx = pointer.lx = x;
  pointer.y = pointer.sy = y;
  pointer.t0 = performance.now();
  pointer.curve = 0;
  pointer.steerX = x / window.innerWidth;
  if (!game.state.started) game.begin();
}
function onMove(x, y) {
  if (!pointer.down) return;
  pointer.curve += (x - pointer.lx);
  pointer.lx = x;
  pointer.x = x; pointer.y = y;
  pointer.steerX = x / window.innerWidth;
}
function onUp(x, y) {
  if (!pointer.down) return;
  pointer.down = false;
  const dt = Math.max(0.016, (performance.now() - pointer.t0) / 1000);
  const dx = (x == null ? pointer.x : x) - pointer.sx;
  const dy = (y == null ? pointer.y : y) - pointer.sy;
  if (mode === 'rd1' && Math.hypot(dx, dy) > 18) {
    pendingSwipe = { dx, dy, dt, curve: pointer.curve };
  } else if (mode === 'rd1' && game.state.started) {
    pendingSwipe = { dx: dx || 8, dy: -40, dt: 0.12, curve: pointer.curve };
  }
  pointer.steerX = null;
}

canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); onDown(e.clientX, e.clientY); });
canvas.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY));
canvas.addEventListener('pointerup', (e) => onUp(e.clientX, e.clientY));
canvas.addEventListener('pointercancel', (e) => onUp(e.clientX, e.clientY));

document.getElementById('switcher').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  e.stopPropagation();
  setMode(b.dataset.mode);
});
document.getElementById('again').addEventListener('click', (e) => {
  e.stopPropagation();
  game.reset();
  showStart(game.label());
});
document.getElementById('start').addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  game.begin();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  try {
    const input = {
      swipe: pendingSwipe,
      steerX: pointer.down ? pointer.steerX : null,
    };
    pendingSwipe = null;
    game.frame(dt, input);
    renderer.render(scene, camera);
    play.ready = true;
    play.three = THREE.REVISION;
    play.err = play.err || '';
  } catch (err) {
    play.err = String(err && err.stack || err);
    play.ready = true;
    if (!play._log) { console.error(play.err); play._log = true; }
  }
  requestAnimationFrame(frame);
}

setMode('rd1');
setHull(5, 5);
setScore(0);
pulseVignette(0);
requestAnimationFrame(frame);
