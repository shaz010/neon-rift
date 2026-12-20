import * as THREE from 'three';
import { audio, play, showStart, setHull, setScore, pulseVignette } from './shared.js';
import { createVB1 } from './vb1.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x0c2230, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0c2230, 16, 48);
scene.background = new THREE.Color(0x0c2230);
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 80);
scene.add(new THREE.HemisphereLight(0xb7d4dc, 0x2a1c12, 1.15));
const key = new THREE.DirectionalLight(0xffd2a0, 1.55);
key.position.set(4, 8, 6);
scene.add(key);
const rim = new THREE.DirectionalLight(0x6ec8c0, 0.45);
rim.position.set(-5, 3, -4);
scene.add(rim);

const game = createVB1(scene, camera);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

const pointer = { down: false, steerX: null };
function onDown(x) {
  audio();
  pointer.down = true;
  pointer.steerX = x / window.innerWidth;
  if (!game.state.started) game.begin();
}
function onMove(x) {
  if (!pointer.down) return;
  pointer.steerX = x / window.innerWidth;
}
function onUp() { pointer.down = false; pointer.steerX = null; }
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); onDown(e.clientX); });
canvas.addEventListener('pointermove', (e) => onMove(e.clientX));
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);
document.getElementById('again').addEventListener('click', (e) => {
  e.stopPropagation();
  game.reset();
  showStart(game.label());
});
document.getElementById('start').addEventListener('pointerdown', (e) => {
  if (e.target.closest('a,button')) return;
  game.begin();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  try {
    game.frame(dt, { swipe: null, steerX: pointer.down ? pointer.steerX : null });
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
game.reset();
showStart(game.label());
setHull(5, 5);
setScore(0);
pulseVignette(0);
requestAnimationFrame(frame);
