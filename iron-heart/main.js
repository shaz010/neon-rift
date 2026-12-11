/**
 * IRON HEART — magnetic probe dive.
 * Original procedural scene. three.js r170 (MIT). No audio, no network.
 *
 * World units are the probe's local motion (TUNE.unitM meters each).
 * Geological depth is compressed along the shaft; the panel shows real
 * depth, a PREM-style pressure, and a geotherm near 5,400 °C at the center.
 * Tuning numbers live in TUNE so a later Unreal port can lift them as-is.
 */
import * as THREE from 'three';
import { EffectComposer } from './vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from './vendor/jsm/postprocessing/ShaderPass.js';

const TUNE = {
  unitM: 1.55,
  thrust: 10.5,
  diveBias: 4.2,
  drag: 0.092,
  pullTangent: 22,
  pullSpring: 16,
  pullDamp: 3.2,
  orbit: 2.15,
  repel: 46,
  fling: 108,
  influence: 7.6,
  maxSpeed: 33,
  maxAcc: 88,
  heatK: 0.7,
  heatDepth: 1.0,
  coolCap: 11,
  heatCap: 18,
  hitMin: 7,
  hitScale: 0.85,
  iframe: 0.6,
  craftR: 0.58,
};

const LAYERS = [
  { id: 'crust', name: 'CRUST', len: 320, km0: 0, km1: 35, tunnelR: 12.4, streamR: 4.6, twist: 0.03, wave: 0.02, fog: 0x1a1c24, fogDensity: 0.03, stream: [0.5, 0.58, 0.7], gain: 0.85, width: 0.2 },
  { id: 'mantle', name: 'MANTLE', len: 980, km0: 35, km1: 2900, tunnelR: 15.4, streamR: 6.3, twist: 0.055, wave: 0.031, fog: 0x2c140e, fogDensity: 0.026, stream: [1.05, 0.36, 0.1], gain: 1.25, width: 0.58 },
  { id: 'outer', name: 'OUTER CORE', len: 740, km0: 2900, km1: 5150, tunnelR: 20.2, streamR: 8.6, twist: 0.082, wave: 0.044, fog: 0x241810, fogDensity: 0.018, stream: [1.15, 0.78, 0.4], gain: 1.35, width: 0.78 },
  { id: 'inner', name: 'INNER CORE', len: 520, km0: 5150, km1: 6371, tunnelR: 16.6, streamR: 5.8, twist: 0.042, wave: 0.02, fog: 0x1c1618, fogDensity: 0.02, stream: [0.95, 0.7, 0.58], gain: 1.15, width: 0.36 },
];
const TOTAL = LAYERS.reduce((s, L) => s + L.len, 0);
const INNER0 = LAYERS[0].len + LAYERS[1].len + LAYERS[2].len;
const ROCK_EVERY = 26;

// Piecewise fit to a continental geotherm and PREM-style pressures.
const TEMP_KNOTS = [[0, 15], [20, 380], [35, 640], [100, 1200], [410, 1480], [670, 1720], [1500, 2450], [2900, 3850], [4000, 4650], [5150, 5180], [6371, 5400]];
const PRES_KNOTS = [[0, 0.000101], [35, 1.0], [150, 4.8], [670, 23.8], [1500, 61], [2900, 136], [4000, 246], [5150, 329], [6371, 364]];

const PITCH_MIN = -1.28;
const PITCH_MAX = -0.52;

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function wrap(a) {
  const p = Math.PI;
  while (a > p) a -= p * 2;
  while (a < -p) a += p * 2;
  return a;
}
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function knots(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (x <= table[i][0]) {
      const a = table[i - 1];
      const b = table[i];
      const t = (x - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return table[table.length - 1][1];
}
function requiredUnits(depthKm) {
  const t = clamp(depthKm / 6371, 0, 1);
  return 8 + 15 * Math.pow(t, 0.9);
}
function depthKmFromTravel(travel) {
  let t = Math.max(0, travel);
  for (const L of LAYERS) {
    if (t <= L.len) return L.km0 + (L.km1 - L.km0) * (t / L.len);
    t -= L.len;
  }
  return 6371;
}
function layerIndexAt(travel) {
  let t = Math.max(0, travel);
  for (let i = 0; i < LAYERS.length; i++) {
    if (t <= LAYERS[i].len || i === LAYERS.length - 1) return i;
    t -= LAYERS[i].len;
  }
  return 3;
}
function shadeAt(travel) {
  let t = Math.max(0, travel);
  for (let i = 0; i < LAYERS.length; i++) {
    const L = LAYERS[i];
    if (t <= L.len || i === LAYERS.length - 1) {
      const u = Math.min(1, t / Math.max(1, L.len));
      const blend = 0.07;
      if (i < LAYERS.length - 1 && u > 1 - blend) return i + (u - (1 - blend)) / blend;
      return i;
    }
    t -= L.len;
  }
  return 3;
}
const layerNow = {
  shade: 0, index: 0, tunnelR: 12, streamR: 5, twist: 0.03, wave: 0.02,
  fogDensity: 0.05, gain: 1, width: 0.5, stream: [1, 1, 1],
};
const streamLayer = {
  shade: 0, index: 0, tunnelR: 12, streamR: 5, twist: 0.03, wave: 0.02,
  fogDensity: 0.05, gain: 1, width: 0.5, stream: [1, 1, 1],
};
const fogColor = new THREE.Color();
const fogA = new THREE.Color();
const fogB = new THREE.Color();
function paramsAtFast(travel, out, writeFog) {
  const shade = shadeAt(travel);
  const i = Math.min(3, Math.floor(shade + 1e-6));
  const k = clamp(shade - i, 0, 1);
  const A = LAYERS[i];
  const B = LAYERS[Math.min(3, i + 1)];
  const mix = k > 0 && i < 3 ? k : 0;
  out.shade = shade;
  out.index = layerIndexAt(travel);
  out.tunnelR = lerp(A.tunnelR, B.tunnelR, mix);
  out.streamR = lerp(A.streamR, B.streamR, mix);
  out.twist = lerp(A.twist, B.twist, mix);
  out.wave = lerp(A.wave, B.wave, mix);
  out.fogDensity = lerp(A.fogDensity, B.fogDensity, mix);
  out.gain = lerp(A.gain, B.gain, mix);
  out.width = lerp(A.width, B.width, mix);
  out.stream[0] = lerp(A.stream[0], B.stream[0], mix);
  out.stream[1] = lerp(A.stream[1], B.stream[1], mix);
  out.stream[2] = lerp(A.stream[2], B.stream[2], mix);
  if (writeFog) {
    fogA.setHex(A.fog);
    fogB.setHex(B.fog);
    fogColor.copy(fogA).lerp(fogB, mix);
  }
  return out;
}

const spA = { x: 0, y: 0, z: 0 };
const spB = { x: 0, y: 0, z: 0 };
function streamPoint(i, s, out) {
  paramsAtFast(s, streamLayer, false);
  const ang = i * (Math.PI / 2) + s * streamLayer.twist + i * 0.65;
  const wob = Math.sin(s * streamLayer.wave + i * 1.7);
  const r = streamLayer.streamR * (0.76 + 0.24 * wob);
  out.x = Math.cos(ang) * r;
  out.y = -s;
  out.z = Math.sin(ang) * r;
  return out;
}

function rockWrite(id, out) {
  const travel = 22 + id * ROCK_EVERY;
  paramsAtFast(travel, streamLayer, false);
  const R = streamLayer.tunnelR;
  let ang = hash(id * 1.7) * Math.PI * 2;
  const collidable = id > 1 && (id % 3) !== 0 && travel < TOTAL - 48;
  let radius;
  let radial;
  if (collidable) {
    radius = 0.72 + hash(id * 4.2) * 0.85;
    radial = R * (0.16 + hash(id * 2.3) * 0.5);
    for (let attempt = 0; attempt < 5; attempt++) {
      let clear = true;
      const x = Math.cos(ang) * radial;
      const z = Math.sin(ang) * radial;
      for (let s = 0; s < 4; s++) {
        streamPoint(s, travel, spA);
        if (Math.hypot(x - spA.x, z - spA.z) < radius + 2.7) clear = false;
      }
      if (clear) break;
      ang += 0.85;
    }
  } else {
    radius = 1.25 + hash(id * 4.2) * 1.9;
    radial = Math.max(1, R - radius * 0.28);
  }
  out.id = id;
  out.travel = travel;
  out.x = Math.cos(ang) * radial;
  out.z = Math.sin(ang) * radial;
  out.radius = radius;
  out.collidable = collidable;
  out.rot = hash(id * 5.5) * Math.PI;
  out.sx = radius * (0.75 + hash(id * 6.1) * 0.55);
  out.sy = radius * (0.7 + hash(id * 6.7) * 0.9);
  out.sz = radius * (0.75 + hash(id * 7.3) * 0.55);
  return out;
}
const rockTmp = {};

function crystalWrite(id, out) {
  const travel = INNER0 + 24 + id * 34;
  const R = LAYERS[3].tunnelR;
  const ang = hash(id * 2.4) * Math.PI * 2;
  const radial = R * (0.12 + hash(id * 5.2) * 0.62);
  out.travel = travel;
  out.x = Math.cos(ang) * radial;
  out.z = Math.sin(ang) * radial;
  out.sy = 3.2 + hash(id * 3.4) * 6.4;
  out.sxz = 1.1 + hash(id * 8.2) * 2.2;
  out.rot = hash(id * 9.1) * Math.PI;
  out.collidable = id % 5 === 0 && travel < TOTAL - 70;
  out.radius = out.sxz * 0.85;
  return out;
}
const cryTmp = {};

function fmtDepth(km) {
  if (km < 10) return km.toFixed(2) + ' km';
  if (km < 100) return km.toFixed(1) + ' km';
  return Math.round(km).toLocaleString('en-US') + ' km';
}
function fmtTemp(c) {
  return Math.round(c).toLocaleString('en-US') + ' °C';
}
function fmtPressure(gpa) {
  if (gpa < 0.05) return (gpa * 1000).toFixed(1) + ' MPa';
  if (gpa < 10) return gpa.toFixed(2) + ' GPa';
  if (gpa < 100) return gpa.toFixed(1) + ' GPa';
  return Math.round(gpa).toLocaleString('en-US') + ' GPa';
}
function fmtSpeed(ms) {
  return Math.round(ms).toLocaleString('en-US') + ' m/s';
}

// ---------------------------------------------------------------------------
// Renderer. Same shape as DEEP STRIKE: linear HDR scene, soft bloom, ACES out.
// ---------------------------------------------------------------------------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  alpha: false,
  powerPreference: 'high-performance',
  failIfMajorPerformanceCaveat: false,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.setClearColor(0x14161c, 1);
const dprCap = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(dprCap);

const diveScene = new THREE.Scene();
diveScene.fog = new THREE.FogExp2(0x14161c, 0.05);
const surfaceScene = new THREE.Scene();
surfaceScene.fog = new THREE.FogExp2(0x10151c, 0.018);
const cam = new THREE.PerspectiveCamera(70, 1, 0.12, 900);
const renderPass = new RenderPass(diveScene, cam);
const composer = new EffectComposer(renderer);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.24, 0.5, 0.94);
composer.addPass(bloom);
const heatPass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null }, amount: { value: 0 }, time: { value: 0 }, blur: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float amount; uniform float time; uniform float blur; varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      float w1 = sin(uv.y * 26.0 + time * 0.55) * sin(uv.x * 15.0 - time * 0.32);
      float w2 = sin(uv.y * 8.0 - time * 0.28 + uv.x * 5.0);
      uv.x += (w1 * 0.65 + w2 * 0.35) * amount;
      uv.y += w2 * amount * 0.35;
      vec4 col = texture2D(tDiffuse, uv);
      if (blur > 0.0004) {
        vec2 dir = vec2(0.12, 1.0) * blur;
        col += texture2D(tDiffuse, uv + dir);
        col += texture2D(tDiffuse, uv - dir);
        col += texture2D(tDiffuse, uv + dir * 1.8);
        col += texture2D(tDiffuse, uv - dir * 1.8);
        col *= 0.2;
      }
      gl_FragColor = col;
    }`,
});
heatPass.enabled = false;
composer.addPass(heatPass);
composer.addPass(new OutputPass());

function viewSize() {
  const vv = window.visualViewport;
  return {
    w: Math.max(2, vv ? vv.width : window.innerWidth),
    h: Math.max(2, vv ? vv.height : window.innerHeight),
  };
}
function resize() {
  const { w, h } = viewSize();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(dpr);
  composer.setSize(w, h);
  bloom.resolution.set(Math.max(64, w / 3), Math.max(64, h / 3));
  cam.aspect = w / Math.max(1, h);
  cam.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

function makeEnv(topHex, botHex) {
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(12, 20, 12);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { topC: { value: new THREE.Color(topHex) }, botC: { value: new THREE.Color(botHex) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 topC; uniform vec3 botC; void main(){ float h = normalize(vP).y*0.5+0.5; gl_FragColor = vec4(mix(botC, topC, smoothstep(0.0,1.0,h)), 1.0); }',
  });
  scene.add(new THREE.Mesh(geo, mat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const target = pmrem.fromScene(scene, 0.06);
  pmrem.dispose();
  geo.dispose();
  mat.dispose();
  return target.texture;
}
let diveEnv = null;
let surfaceEnv = null;
try {
  diveEnv = makeEnv(0x4a4036, 0x140e0c);
  surfaceEnv = makeEnv(0x1c3348, 0x07090c);
} catch (err) {
  diveEnv = null;
  surfaceEnv = null;
}
if (diveEnv) {
  diveScene.environment = diveEnv;
  diveScene.environmentIntensity = 0.55;
}
if (surfaceEnv) {
  surfaceScene.environment = surfaceEnv;
  surfaceScene.environmentIntensity = 0.7;
}

function rockTextures() {
  const w = 128;
  const h = 128;
  const height = new Float32Array(w * h);
  const rnd = new Float32Array(w * h);
  for (let i = 0; i < rnd.length; i++) rnd[i] = hash(i * 1.13 + 4.2);
  function noise(x, y) {
    const x0 = Math.floor(x); const y0 = Math.floor(y);
    const tx = x - x0; const ty = y - y0;
    const sx = tx * tx * (3 - 2 * tx); const sy = ty * ty * (3 - 2 * ty);
    function g(ix, iy) { return rnd[(((iy % h) + h) % h) * w + (((ix % w) + w) % w)]; }
    const a = g(x0, y0); const b = g(x0 + 1, y0);
    const c = g(x0, y0 + 1); const d = g(x0 + 1, y0 + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  function fbm(x, y) {
    let v = 0; let a = 0.5; let f = 1;
    for (let o = 0; o < 5; o++) { v += a * noise(x * f, y * f); a *= 0.5; f *= 2; }
    return v;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x * 0.04, y * 0.04);
      const bands = 0.5 + 0.5 * Math.sin(y * 0.18 + n * 4);
      height[y * w + x] = clamp(n * 0.75 + bands * 0.25, 0, 1);
    }
  }
  const albedoC = document.createElement('canvas');
  albedoC.width = w; albedoC.height = h;
  const ag = albedoC.getContext('2d');
  const img = ag.createImageData(w, h);
  const normalC = document.createElement('canvas');
  normalC.width = w; normalC.height = h;
  const ng = normalC.getContext('2d');
  const nimg = ng.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = height[i];
      const c = Math.round(clamp(150 + v * 55, 0, 255));
      img.data[i * 4] = c;
      img.data[i * 4 + 1] = Math.round(c * 0.96);
      img.data[i * 4 + 2] = Math.round(c * 0.9);
      img.data[i * 4 + 3] = 255;
      const hl = height[y * w + ((x + w - 1) % w)];
      const hr = height[y * w + ((x + 1) % w)];
      const hd = height[((y + h - 1) % h) * w + x];
      const hu = height[((y + 1) % h) * w + x];
      let nx = (hl - hr) * 2.4;
      let ny = (hd - hu) * 2.4;
      let nz = 1;
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl; ny /= nl; nz /= nl;
      nimg.data[i * 4] = Math.round((nx * 0.5 + 0.5) * 255);
      nimg.data[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nimg.data[i * 4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nimg.data[i * 4 + 3] = 255;
    }
  }
  ag.putImageData(img, 0, 0);
  ng.putImageData(nimg, 0, 0);
  const albedo = new THREE.CanvasTexture(albedoC);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = 4;
  const normal = new THREE.CanvasTexture(normalC);
  normal.colorSpace = THREE.NoColorSpace;
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  return { albedo, normal };
}
const tex = rockTextures();

// ---------------------------------------------------------------------------
// Tunnel
// ---------------------------------------------------------------------------
const tunnelMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  toneMapped: false,
  uniforms: {
    uTime: { value: 0 },
    uShade: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uCraft: { value: new THREE.Vector3() },
    uGlow: { value: new THREE.Color(0.25, 0.3, 0.35) },
    uFog: { value: new THREE.Color(0x14161c) },
    uFogDensity: { value: 0.05 },
    uRush: { value: 0 },
  },
  vertexShader: `
    varying vec3 vW;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
  fragmentShader: `
    precision highp float;
    varying vec3 vW;
    uniform float uTime;
    uniform float uShade;
    uniform vec3 uCam;
    uniform vec3 uCraft;
    uniform vec3 uGlow;
    uniform vec3 uFog;
    uniform float uFogDensity;
    uniform float uRush;
    float hash13(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.zyx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float noise(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
        mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y),
        f.z);
    }
    float fbm(vec3 p) {
      float v = 0.0; float a = 0.5;
      for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.02 + vec3(1.7, 9.2, 2.3); a *= 0.5; }
      return v;
    }
    void main() {
      vec3 p = vW;
      float n = fbm(p * 0.16);
      float n2 = fbm(p * 0.37 + vec3(0.0, -uTime * 0.08, 2.0));
      float n3 = fbm(p * 0.08 + vec3(4.0, 1.2, 0.0));
      vec3 inward = normalize(vec3(-p.x, 0.0, -p.z));
      float strata = sin(p.y * 0.42 + n * 5.5 + n3 * 3.0);
      vec3 nrm = normalize(inward + vec3(n - 0.5, strata * 0.22, n2 - 0.5) * 1.35);
      vec3 viewDir = normalize(uCam - p);
      vec3 L = normalize(vec3(0.18, 0.92, 0.12));
      float ndl = clamp(dot(nrm, L) * 0.55 + 0.5, 0.0, 1.0);
      float shade = uShade;
      float wC = 1.0 - smoothstep(0.0, 1.0, shade);
      float wM = smoothstep(0.0, 1.0, shade) * (1.0 - smoothstep(1.0, 2.0, shade));
      float wO = smoothstep(1.0, 2.0, shade) * (1.0 - smoothstep(2.0, 3.0, shade));
      float wI = smoothstep(2.0, 3.0, shade);

      float bands = smoothstep(-0.2, 0.75, strata);
      vec3 crust = mix(vec3(0.07, 0.064, 0.058), vec3(0.16, 0.135, 0.11), bands);
      crust = mix(crust, vec3(0.28, 0.21, 0.15), smoothstep(0.52, 0.86, n) * 0.42);
      float crack = smoothstep(0.05, 0.0, abs(fract(p.y * 0.09 + n * 0.7) - 0.5) - 0.46);
      crust *= 1.0 - crack * 0.45;
      crust *= 0.55 + ndl * 0.85;

      float vein = smoothstep(0.38, 0.72, fbm(p * vec3(0.2, 0.5, 0.2) + vec3(0.0, uTime * 0.045, 0.0)));
      vec3 hot = vec3(1.35, 0.38, 0.08);
      vec3 mantle = mix(vec3(0.11, 0.045, 0.028), hot, vein * 0.85);
      mantle *= 0.5 + ndl * 0.75;
      mantle += hot * vein * 0.7;

      float flow = fbm(vec3(p.x * 0.1, p.y * 0.04 - uTime * 0.16, p.z * 0.1));
      vec3 metalHi = vec3(1.25, 0.95, 0.62);
      vec3 metalLo = vec3(0.09, 0.04, 0.02);
      float fres = pow(1.0 - abs(dot(viewDir, nrm)), 1.7);
      float spec = pow(max(dot(reflect(-L, nrm), viewDir), 0.0), 22.0);
      vec3 outer = mix(metalLo, metalHi, fres * 0.7 + flow * 0.45);
      outer += metalHi * spec * 0.85;
      outer += vec3(0.55, 0.2, 0.06) * (0.25 + flow * 0.35);

      float facet = abs(sin(p.x * 0.38 + n) * sin(p.z * 0.38));
      facet = mix(facet, abs(sin(p.y * 0.16 + p.x * 0.22)), 0.55);
      vec3 inner = mix(vec3(0.16, 0.12, 0.11), vec3(0.72, 0.58, 0.5), smoothstep(0.08, 0.78, facet));
      inner += vec3(0.85, 0.28, 0.12) * smoothstep(0.5, 1.0, facet);
      float specI = pow(max(dot(reflect(-L, nrm), viewDir), 0.0), 16.0);
      inner += vec3(1.0, 0.88, 0.76) * specI * 0.55;
      inner *= 0.62 + ndl * 0.7;

      vec3 col = crust * wC + mantle * wM + outer * wO + inner * wI;
      float distC = length(uCraft - p);
      col += uGlow * exp(-distC * 0.075) * 2.2;
      float slip = fract(p.y * 0.08 - uTime * (0.25 + uRush * 1.6));
      float rushBand = smoothstep(0.0, 0.015, slip) * smoothstep(0.07, 0.02, slip);
      col += vec3(0.07, 0.06, 0.05) * rushBand * uRush;
      float streak = smoothstep(0.86, 0.98, abs(sin(p.x * 2.4 + p.z * 1.7)));
      col += vec3(0.05, 0.045, 0.04) * streak * uRush;
      float dist = length(uCam - p);
      float f = clamp(1.0 - exp(-dist * uFogDensity), 0.0, 0.94);
      col = mix(col, uFog, f);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 420, 72, 48, true), tunnelMat);
tunnel.frustumCulled = false;
diveScene.add(tunnel);

const hemi = new THREE.HemisphereLight(0xc8bfb2, 0x3a2418, 0.85);
const sun = new THREE.DirectionalLight(0xf4ead8, 2.1);
sun.position.set(6, 22, 8);
diveScene.add(hemi, sun);
const craftLight = new THREE.PointLight(0xc5d2de, 4.5, 16, 2);
diveScene.add(craftLight);
const heartLight = new THREE.PointLight(0xffd0b4, 10, 36, 2);
diveScene.add(heartLight);

// ---------------------------------------------------------------------------
// Craft
// ---------------------------------------------------------------------------
function buildCraft() {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xb7aea4, metalness: 0.84, roughness: 0.34, emissive: 0x2a2622, emissiveIntensity: 0.22 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x3a342f, metalness: 0.12, roughness: 0.74 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x2c2a28, metalness: 0.4, roughness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a2428, metalness: 0.2, roughness: 0.12, emissive: 0x1c333c, emissiveIntensity: 0.45 });
  const coilMat = new THREE.MeshStandardMaterial({ color: 0x222428, metalness: 0.5, roughness: 0.34, emissive: 0x8ea4b8, emissiveIntensity: 0.42 });
  for (const m of [hullMat, noseMat, bandMat, glassMat, coilMat]) m.toneMapped = false;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.52, 14), noseMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = 0.62;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.78, 16), hullMat);
  body.rotation.x = Math.PI / 2;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.232, 0.232, 0.08, 16), bandMat);
  band.rotation.x = Math.PI / 2;
  band.position.z = 0.08;
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), glassMat);
  glass.position.set(0, 0.16, 0.42);
  const coilA = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 8, 22), coilMat);
  coilA.position.z = 0.16;
  const coilB = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.028, 8, 22), coilMat);
  coilB.position.z = -0.22;
  g.add(nose, body, band, glass, coilA, coilB);
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.028, 0.24), hullMat);
    const a = (i * Math.PI * 2) / 3;
    fin.rotation.z = a;
    fin.position.set(Math.cos(a) * 0.36, Math.sin(a) * 0.36, -0.3);
    g.add(fin);
  }
  g.scale.setScalar(1.45);
  diveScene.add(g);
  return { group: g, coilMat };
}
const craft = buildCraft();

const ringMat = new THREE.MeshBasicMaterial({
  color: 0xc5d2de, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
});
const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 28), ringMat);
ring.visible = false;
diveScene.add(ring);
let ringLife = 0;

const STREAMS = 4;
const SEG = 70;
function makeRibbon() {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(SEG * 2 * 3);
  const uv = new Float32Array(SEG * 2 * 2);
  const idx = [];
  for (let i = 0; i < SEG; i++) {
    uv[i * 4] = 0;
    uv[i * 4 + 1] = i / (SEG - 1);
    uv[i * 4 + 2] = 1;
    uv[i * 4 + 3] = i / (SEG - 1);
    if (i < SEG - 1) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uColor: { value: new THREE.Color(0.7, 0.75, 0.8) },
      uGain: { value: 1.4 },
      uTime: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform vec3 uColor; uniform float uGain; uniform float uTime;
      void main() {
        float d = abs(vUv.x - 0.5) * 2.0;
        float core = smoothstep(1.0, 0.08, d);
        float edge = smoothstep(1.0, 0.35, d);
        float flow = 0.7 + 0.3 * sin(vUv.y * 26.0 - uTime * 2.2 + d * 3.0);
        float fil = smoothstep(0.62, 0.95, 0.5 + 0.5 * sin(vUv.y * 48.0 - uTime * 3.1));
        vec3 col = uColor * uGain * (0.16 + core * 0.95) * flow + uColor * fil * core * 0.28;
        float ends = smoothstep(0.0, 0.07, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
        gl_FragColor = vec4(col, edge * ends * 0.9);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  diveScene.add(mesh);
  return mesh;
}
const ribbons = [];
for (let i = 0; i < STREAMS; i++) ribbons.push(makeRibbon());

const ROCK_N = 16;
const rockGeo = new THREE.IcosahedronGeometry(1, 2);
const rockMat = new THREE.MeshStandardMaterial({
  map: tex.albedo, normalMap: tex.normal, normalScale: new THREE.Vector2(0.85, 0.85),
  color: 0x6b635a, roughness: 0.92, metalness: 0.05,
});
rockMat.toneMapped = false;
const rocks = new THREE.InstancedMesh(rockGeo, rockMat, ROCK_N);
rocks.frustumCulled = false;
rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
diveScene.add(rocks);
const rockColor = new THREE.Color();
for (let i = 0; i < ROCK_N; i++) {
  rockColor.setRGB(0.78 + hash(i + 20) * 0.4, 0.75 + hash(i + 21) * 0.35, 0.7 + hash(i + 22) * 0.3);
  rocks.setColorAt(i, rockColor);
}
if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;

const CRY_N = 14;
const cryGeo = new THREE.OctahedronGeometry(1, 0).toNonIndexed();
cryGeo.computeVertexNormals();
const cryMat = new THREE.MeshStandardMaterial({
  color: 0xc8b8ae, metalness: 0.72, roughness: 0.18, emissive: 0x5a2820, emissiveIntensity: 0.28,
});
cryMat.toneMapped = false;
const crystals = new THREE.InstancedMesh(cryGeo, cryMat, CRY_N);
crystals.frustumCulled = false;
crystals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
diveScene.add(crystals);
const heartMat = new THREE.MeshStandardMaterial({
  color: 0xf0e4d8, metalness: 0.62, roughness: 0.22, emissive: 0xe7c2a4, emissiveIntensity: 0.85,
});
heartMat.toneMapped = false;
const heart = new THREE.Mesh(new THREE.OctahedronGeometry(1, 1), heartMat);
heart.scale.setScalar(3.4);
diveScene.add(heart);

const PCOUNT = 150;
const dustGeo = new THREE.BufferGeometry();
const dustArr = new Float32Array(PCOUNT * 3);
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustArr, 3));
function moteTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.18)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const dustMat = new THREE.PointsMaterial({ map: moteTexture(), color: 0xb5aa9e, size: 0.42, transparent: true, opacity: 0.45, depthWrite: false, sizeAttenuation: true, alphaTest: 0.02 });
dustMat.toneMapped = false;
const dust = new THREE.Points(dustGeo, dustMat);
dust.frustumCulled = false;
diveScene.add(dust);
function reseedDust(origin) {
  for (let i = 0; i < PCOUNT; i++) {
    dustArr[i * 3] = origin.x + (hash(i * 3.1) - 0.5) * 26;
    dustArr[i * 3 + 1] = origin.y + (hash(i * 5.3) - 0.5) * 46;
    dustArr[i * 3 + 2] = origin.z + (hash(i * 7.7) - 0.5) * 26;
  }
  dustGeo.attributes.position.needsUpdate = true;
}
const SPARK_N = 32;
const sparkPos = new Float32Array(SPARK_N * 3);
const sparkVel = new Float32Array(SPARK_N * 3);
const sparkLife = new Float32Array(SPARK_N);
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
const sparkMat = new THREE.PointsMaterial({ map: moteTexture(), color: 0xe2b48a, size: 0.55, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true, alphaTest: 0.02 });
sparkMat.toneMapped = false;
const sparks = new THREE.Points(sparkGeo, sparkMat);
sparks.frustumCulled = false;
sparks.visible = false;
diveScene.add(sparks);
function spawnSparks(x, y, z) {
  let left = 14;
  for (let i = 0; i < SPARK_N && left > 0; i++) {
    if (sparkLife[i] > 0) continue;
    const a = hash(i * 1.7 + x) * Math.PI * 2;
    const up = hash(i * 2.3 + z) * 2 - 0.4;
    sparkPos[i * 3] = x;
    sparkPos[i * 3 + 1] = y;
    sparkPos[i * 3 + 2] = z;
    sparkVel[i * 3] = Math.cos(a) * 2.4;
    sparkVel[i * 3 + 1] = up * 1.6;
    sparkVel[i * 3 + 2] = Math.sin(a) * 2.4;
    sparkLife[i] = 0.55;
    left--;
  }
  sparks.visible = true;
}
function updateSparks(dt) {
  let alive = 0;
  for (let i = 0; i < SPARK_N; i++) {
    if (sparkLife[i] <= 0) {
      sparkPos[i * 3 + 1] = -4000;
      continue;
    }
    sparkLife[i] -= dt;
    sparkPos[i * 3] += sparkVel[i * 3] * dt;
    sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
    sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
    if (sparkLife[i] > 0) alive++;
  }
  sparks.visible = alive > 0;
  sparkGeo.attributes.position.needsUpdate = true;
}
const STREAK_N = 18;
const streakArr = new Float32Array(STREAK_N * 2 * 3);
const streakGeo = new THREE.BufferGeometry();
streakGeo.setAttribute('position', new THREE.BufferAttribute(streakArr, 3));
const streakMat = new THREE.LineBasicMaterial({ color: 0xd9d0c4, transparent: true, opacity: 0.28, toneMapped: false });
const streaks = new THREE.LineSegments(streakGeo, streakMat);
streaks.frustumCulled = false;
streaks.visible = false;
diveScene.add(streaks);
function updateStreaks(origin) {
  const sp = vel.length();
  streaks.visible = sp > 11 && !guideHold && (mode === 'dive' || mode === 'fail');
  if (!streaks.visible) return;
  const len = Math.min(3.6, (sp - 8) * 0.11);
  const dx = vel.x / sp;
  const dy = vel.y / sp;
  const dz = vel.z / sp;
  for (let i = 0; i < STREAK_N; i++) {
    const ph = (visTime * (0.55 + sp * 0.04) + hash(i * 4.4)) % 1;
    const along = (ph - 0.35) * 7;
    const ox = (hash(i * 2.2) - 0.5) * 2.8;
    const oz = (hash(i * 6.6) - 0.5) * 2.8;
    const oy = (hash(i * 8.8) - 0.5) * 1.4;
    const o = i * 6;
    streakArr[o] = origin.x + ox + dx * along;
    streakArr[o + 1] = origin.y + oy + dy * along;
    streakArr[o + 2] = origin.z + oz + dz * along;
    streakArr[o + 3] = streakArr[o] - dx * len;
    streakArr[o + 4] = streakArr[o + 1] - dy * len;
    streakArr[o + 5] = streakArr[o + 2] - dz * len;
  }
  streakGeo.attributes.position.needsUpdate = true;
  streakMat.opacity = clamp((sp - 11) / 18, 0.08, 0.34);
}
const guideRing = new THREE.Mesh(
  new THREE.TorusGeometry(1, 0.025, 8, 28),
  new THREE.MeshBasicMaterial({ color: 0xe6dccb, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }),
);
guideRing.visible = false;
guideRing.frustumCulled = false;
diveScene.add(guideRing);

// ---------------------------------------------------------------------------
// Surface — partial field, calm aurora
// ---------------------------------------------------------------------------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  toneMapped: false,
  uniforms: { uTop: { value: new THREE.Color(0x070b12) }, uHor: { value: new THREE.Color(0x243044) }, uGlow: { value: new THREE.Color(0x2a241c) } },
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    varying vec3 vP; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uGlow;
    void main() {
      vec3 n = normalize(vP);
      float h = clamp(n.y, 0.0, 1.0);
      vec3 col = mix(uHor, uTop, smoothstep(0.0, 0.72, h));
      col += uGlow * exp(-h * 7.0) * 0.45;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 28, 16), skyMat);
surfaceScene.add(sky);
const starGeo = new THREE.BufferGeometry();
const starArr = new Float32Array(420 * 3);
for (let i = 0; i < 420; i++) {
  const th = hash(i * 1.7) * Math.PI * 2;
  const ph = 0.15 + hash(i * 2.9) * 1.15;
  const r = 300;
  starArr[i * 3] = Math.cos(th) * Math.sin(ph) * r;
  starArr[i * 3 + 1] = Math.cos(ph) * r * 0.55 + 40;
  starArr[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * r - 40;
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starArr, 3));
const starMat = new THREE.PointsMaterial({ color: 0xd5dbe4, size: 1.15, sizeAttenuation: false, transparent: true, opacity: 0.75, depthWrite: false });
starMat.toneMapped = false;
surfaceScene.add(new THREE.Points(starGeo, starMat));

function makeAurora(color, alpha, ySign) {
  const geo = new THREE.PlaneGeometry(1, 1, 28, 8);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uAlpha: { value: alpha },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv; uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.x += sin(uv.y * 6.283 + uv.x * 4.0 + uTime * 0.15) * 0.03;
        p.y += sin(uv.x * 9.0 + uTime * 0.12) * 0.02 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv; uniform vec3 uColor; uniform float uAlpha; uniform float uTime;
      void main() {
        float y = vUv.y;
        float curtain = sin(vUv.x * 7.0 + uTime * 0.13) * 0.06;
        float body = smoothstep(0.0, 0.22, y) * smoothstep(1.0, 0.42, y + curtain);
        float fold = 0.62 + 0.38 * sin(vUv.x * 13.0 - uTime * 0.17);
        float a = body * fold * uAlpha;
        vec3 col = uColor * (0.45 + 0.7 * y);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.ySign = ySign;
  return mesh;
}
const auroras = [];
const auroraSpec = [
  { x: -18, z: -36, w: 34, h: 22, y: 14, c: 0x6ea898, a: 0.42 },
  { x: 6, z: -48, w: 42, h: 26, y: 16, c: 0x7e78a8, a: 0.32 },
  { x: 22, z: -30, w: 28, h: 18, y: 12, c: 0x8fbfa6, a: 0.28 },
];
for (const s of auroraSpec) {
  const m = makeAurora(s.c, s.a, 1);
  m.position.set(s.x, s.y, s.z);
  m.scale.set(s.w, s.h, 1);
  m.renderOrder = 3;
  surfaceScene.add(m);
  auroras.push(m);
  const r = makeAurora(s.c, s.a * 0.35, -1);
  r.position.set(s.x, -s.y * 0.15, s.z);
  r.scale.set(s.w, s.h * 0.55, 1);
  r.renderOrder = 1;
  surfaceScene.add(r);
  auroras.push(r);
}
const seaMat = new THREE.MeshStandardMaterial({
  color: 0x10161c, metalness: 0.22, roughness: 0.42, transparent: true, opacity: 0.78,
});
seaMat.toneMapped = false;
const sea = new THREE.Mesh(new THREE.CircleGeometry(420, 48), seaMat);
sea.rotation.x = -Math.PI / 2;
sea.position.y = 0;
sea.renderOrder = 2;
surfaceScene.add(sea);
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(2.2, 18, 14),
  new THREE.MeshBasicMaterial({ color: 0xe4eaf2, toneMapped: false }),
);
moon.position.set(-28, 36, -90);
surfaceScene.add(moon);
const moonLight = new THREE.DirectionalLight(0xd5e2f2, 1.15);
moonLight.position.copy(moon.position);
surfaceScene.add(moonLight);
surfaceScene.add(new THREE.HemisphereLight(0x203040, 0x07080a, 0.45));

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const pos = new THREE.Vector3(0, 0, 0);
const vel = new THREE.Vector3(0, -7, 0);
let heading = 0;
let pitch = -1.12;
let polarity = 1;
let heat = 8;
let hull = 100;
let mode = 'menu';
let simTime = 0;
let visTime = 0;
let iframe = 0;
let lastFlipT = -10;
let frozen = false;
let bot = false;
let botStyle = 'rhythm';
let botCd = 0;
let botPush = 0;
let lockI = 0;
let snapCam = false;
let failReason = '';
let report = null;
let surfaceT = 0;
let winTimer = 0;
let fps = 60;
let fpsN = 0;
let fpsAcc = 0;
let headingRate = 0;
let prevHeading = 0;
const streamHit = { i: 0, dist: 99, x: 0, y: 0, z: 0, tx: 0, ty: -1, tz: 0 };
const lookS = new THREE.Vector3();
const dummy = new THREE.Object3D();
const pullCol = new THREE.Color(0x8ea4b8);
const pushCol = new THREE.Color(0xd0a070);
const glowCol = new THREE.Color();
const projV = new THREE.Vector3();
const GUIDE_KEY = 'iron-heart-1-guide';
const GOAL_LINE = "Reach Earth's center before your probe overheats.";
const GUIDE_ORDER = ['rock', 'stream', 'pull', 'push', 'heat'];
const GUIDE_TEXT = {
  rock: 'Dark rocks: dodge them — drag to steer',
  stream: 'Glowing streams: molten iron currents',
  pull: 'Press PULL, bottom left, to swing onto the current',
  push: 'Press PUSH, bottom right, to fling deeper',
  heat: 'Keep speed up to stay cool',
};
const LAYER_CAPTION = {
  mantle: 'ENTERING MANTLE — glowing hot rock',
  outer: 'ENTERING OUTER CORE — liquid iron, 4,000 °C',
  inner: 'ENTERING INNER CORE — solid iron, about 5,400 °C',
};
let guide = null;
let guideHold = false;
let guideFocus = null;
let goalT = 0;
let calloutT = 0;
let hitFlash = 0;
let hullFlash = 0;
let nearCd = 0;
let shake = 0;
let flingT = 0;
let layerSeen = 0;
let combo = 0;
let comboT = 0;
let rateT = 0;
const steer = { on: false, id: null, x0: 0, y0: 0, cx: 0, cy: 0, px: 0, pz: 0, bank: 0, t: 0 };

function resetDive() {
  pos.set(0, 0, 0);
  vel.set(0, -7.2, 0.4);
  heading = 0.05;
  pitch = -1.12;
  polarity = 1;
  heat = 10;
  hull = 100;
  iframe = 0.4;
  frozen = false;
  bot = false;
  botStyle = 'rhythm';
  failReason = '';
  report = null;
  lockI = 0;
  snapCam = true;
  layerSeen = 0;
  guideHold = false;
  combo = 0;
  comboT = 0;
  steer.on = false;
  steer.bank = 0;
  reseedDust(pos);
}
function captureReport() {
  const travel = Math.max(0, -pos.y);
  const depth = depthKmFromTravel(Math.min(travel, TOTAL));
  const idx = layerIndexAt(Math.min(travel, TOTAL - 0.01));
  report = {
    depth, layer: LAYERS[idx].name, layerId: LAYERS[idx].id,
    pressure: knots(PRES_KNOTS, depth), temp: knots(TEMP_KNOTS, depth),
  };
}
function triggerFail(reason) {
  if (mode !== 'dive') return;
  mode = 'fail';
  failReason = reason;
  captureReport();
  document.body.dataset.mode = 'fail';
  showEnd('fail');
}
function triggerWin() {
  if (mode !== 'dive') return;
  mode = 'win';
  captureReport();
  document.body.dataset.mode = 'win';
  $('fade').classList.add('on');
  winTimer = 0.7;
}
function enterSurface() {
  if (mode === 'surface') return;
  mode = 'surface';
  document.body.dataset.mode = 'surface';
  renderPass.scene = surfaceScene;
  surfaceT = 0;
  cam.fov = 62;
  cam.position.set(0, 1.65, 16);
  cam.up.set(0, 1, 0);
  cam.lookAt(0, 9.5, -36);
  cam.updateProjectionMatrix();
  lookS.set(0, 9.5, -36);
  $('fade').classList.remove('on');
  showEnd('win');
}
function showMenu() {
  mode = 'menu';
  document.body.dataset.mode = 'menu';
  $('end').classList.remove('show', 'win');
  $('fade').classList.remove('on');
  renderPass.scene = diveScene;
  bot = false;
  frozen = false;
  polarity = 1;
  heat = 8;
  hull = 100;
  cam.fov = 70;
  cam.near = 0.12;
  cam.far = 900;
  guideHold = false;
  hideGuide();
  $('goalrun').classList.remove('on');
  $('banner').className = '';
}
function showEnd(kind) {
  const end = $('end');
  end.classList.add('show');
  end.classList.toggle('win', kind === 'win');
  const r = report || { depth: 0, layer: 'CRUST', pressure: 0.0001, temp: 15 };
  if (kind === 'win') {
    $('end-kicker').textContent = 'INNER CORE';
    $('end-title').textContent = 'FILAMENT HOLDS';
    $('end-copy').textContent = 'The probe reached the solid heart and anchored a thread through the dynamo. On the surface, part of the field is holding.';
  } else if (failReason === 'IMPACT') {
    $('end-kicker').textContent = 'HULL BREACH';
    $('end-title').textContent = 'ROCK';
    $('end-copy').textContent = 'A collision opened the hull. The probe did not finish the dive.';
  } else {
    $('end-kicker').textContent = 'THERMAL';
    $('end-title').textContent = 'HULL COOKED';
    $('end-copy').textContent = 'The probe was slower than the iron around it. Heat took the hull.';
  }
  $('stats').textContent = fmtDepth(r.depth) + '  ·  ' + r.layer + '\n' + fmtPressure(r.pressure) + '  ·  ' + fmtTemp(r.temp);
}

function guideStored() {
  try { return localStorage.getItem(GUIDE_KEY) === '1'; } catch (e) { return false; }
}
function guideSave() {
  try { localStorage.setItem(GUIDE_KEY, '1'); } catch (e) { /* private mode */ }
}
function guideId() { return guide ? GUIDE_ORDER[guide.i] : null; }
function hideGuide() {
  $('guide').className = '';
  $('marker').classList.remove('on');
  guideRing.visible = false;
}
function endGuide() {
  guideSave();
  guide = null;
  guideHold = false;
  hideGuide();
}
function armGuide() {
  if (guideStored()) { guide = null; hideGuide(); return; }
  guide = { i: 0, phase: 'seek', hold: 0, beat: 0, log: [] };
  polarity = -1;
  guideHold = false;
  hideGuide();
}
function showGuideStep() {
  if (!guide) return;
  const id = guideId();
  if (guide.log[guide.log.length - 1] !== id) guide.log.push(id);
  guide.phase = 'hold';
  guide.hold = (id === 'pull' || id === 'push') ? 0 : 2.6;
  guideHold = true;
  $('guide-text').textContent = GUIDE_TEXT[id];
  $('guide').className = 'on';
  if (id === 'pull' || id === 'push') lastFlipT = -10;
  if (id === 'heat') { ringLife = 0; ring.visible = false; }
}
function advanceGuide() {
  if (!guide) return;
  guide.i += 1;
  if (guide.i >= GUIDE_ORDER.length) { endGuide(); return; }
  const id = guideId();
  guide.phase = 'beat';
    guide.beat = id === 'heat' ? 0.95 : (id === 'pull' || id === 'push' ? 0.75 : 0);
  guideHold = false;
  if (id === 'rock' || id === 'stream') guide.phase = 'seek';
  $('guide').className = 'live';
  $('marker').classList.remove('on');
  guideRing.visible = false;
}
function rockAhead() {
  const travel = -pos.y;
  const first = Math.max(0, Math.floor((travel - 4) / ROCK_EVERY) - 1);
  const last = Math.floor((travel + 28) / ROCK_EVERY) + 2;
  let best = null;
  for (let id = first; id <= last; id++) {
    rockWrite(id, rockTmp);
    if (!rockTmp.collidable) continue;
    const ahead = rockTmp.travel - travel;
    if (ahead < -2 || ahead > 26) continue;
    const d = Math.hypot(rockTmp.x - pos.x, rockTmp.z - pos.z);
    if (d > 10) continue;
    if (!best || ahead < best.ahead) best = { ahead, x: rockTmp.x, y: -rockTmp.travel, z: rockTmp.z, r: rockTmp.radius };
  }
  return best;
}
function projectToScreen(x, y, z) {
  projV.set(x, y, z).project(cam);
  const rect = canvas.getBoundingClientRect();
  return {
    x: (projV.x * 0.5 + 0.5) * rect.width,
    y: (-projV.y * 0.5 + 0.5) * rect.height,
    ok: projV.z < 1,
  };
}
function placeGuideMarker() {
  const marker = $('marker');
  if (!guide || guide.phase !== 'hold' || mode !== 'dive') {
    marker.classList.remove('on');
    guideRing.visible = false;
    guideFocus = null;
    return;
  }
  const id = guideId();
  if (id === 'heat') {
    guideFocus = null;
    const bar = $('h-heat').parentElement.getBoundingClientRect();
    marker.style.left = (bar.left + bar.width * 0.5) + 'px';
    marker.style.top = (bar.top + bar.height * 0.5) + 'px';
    marker.classList.add('on');
    guideRing.visible = false;
    return;
  }
  let wx = 0; let wy = 0; let wz = 0; let scale = 1.4;
  if (id === 'rock') {
    const rock = rockAhead();
    if (!rock) { marker.classList.remove('on'); guideRing.visible = false; return; }
    wx = rock.x; wy = rock.y; wz = rock.z; scale = Math.max(1.2, rock.r * 1.8);
  } else {
    updateNearest();
    streamPoint(streamHit.i, Math.max(0, -pos.y) + 7, spB);
    wx = spB.x; wy = spB.y; wz = spB.z; scale = 0.55;
  }
  guideFocus = { x: wx, y: wy, z: wz };
  guideRing.visible = true;
  guideRing.position.set(wx, wy, wz);
  guideRing.scale.setScalar(scale);
  guideRing.lookAt(cam.position);
  const p = projectToScreen(wx, wy, wz);
  if (!p.ok) { marker.classList.remove('on'); return; }
  marker.style.left = p.x + 'px';
  marker.style.top = p.y + 'px';
  marker.classList.add('on');
}
function updateGuide(wall) {
  if (!guide || mode !== 'dive') return;
  const id = guideId();
  if (guide.phase === 'seek') {
    guideHold = false;
    if (id === 'rock' && rockAhead()) showGuideStep();
    else if (id === 'stream') {
      updateNearest();
      if (streamHit.dist < 8.2) showGuideStep();
    }
  } else if (guide.phase === 'beat') {
    guideHold = false;
    guide.beat -= wall;
    if (guide.beat <= 0) showGuideStep();
  } else if (guide.phase === 'hold') {
    guideHold = true;
    if (id !== 'pull' && id !== 'push') {
      guide.hold -= wall;
      if (guide.hold <= 0) advanceGuide();
    }
  }
  if (guide && mode === 'dive' && guide.phase !== 'hold') $('guide').className = 'live';
  placeGuideMarker();
}
function setBanner(kind, text, time) {
  const el = $('banner');
  el.textContent = text;
  el.className = 'on ' + kind;
  calloutT = time;
}
function updateBanner(wall) {
  if (calloutT > 0) {
    calloutT -= wall;
    if (calloutT <= 0) $('banner').className = '';
  }
  const goal = $('goalrun');
  if (goalT > 0 && (mode === 'dive' || mode === 'pause')) {
    goalT -= wall;
    goal.textContent = GOAL_LINE;
    goal.classList.add('on');
    if (goalT <= 0) goal.classList.remove('on');
  } else if (mode !== 'dive' && mode !== 'pause') {
    goal.classList.remove('on');
  }
}
function noteLayer(travel, crossed) {
  const idx = layerIndexAt(Math.min(Math.max(travel, 0), TOTAL - 0.01));
  if (!crossed) { layerSeen = idx; return; }
  if (idx !== layerSeen) {
    const id = LAYERS[idx].id;
    layerSeen = idx;
    const line = LAYER_CAPTION[id];
    if (line && !guide) setBanner('layer', line, 2.5);
  }
}
function onHullHit(dealt, x, y, z) {
  const pct = Math.max(1, Math.round(dealt));
  hitFlash = 1;
  hullFlash = 1;
  shake = Math.max(shake, 0.4);
  spawnSparks(x, y, z);
  combo = 0;
  comboT = 0;
  setBanner('hit', 'HULL HIT -' + pct + '%', 1.3);
}
function bumpCombo() {
  combo = Math.min(8, combo + 1);
  comboT = 4.2;
  const el = $('combo');
  if (combo >= 2) {
    el.textContent = 'COMBO ' + combo;
    el.classList.add('on');
  }
}
function showRate(word) {
  const el = $('rate');
  el.textContent = word;
  el.className = 'on ' + word.toLowerCase();
  rateT = 1.15;
}
function flingBurst(wasPull) {
  updateNearest();
  const dist = streamHit.dist;
  ringLife = 0.55;
  ring.visible = true;
  if (!wasPull || dist > TUNE.influence) return;
  let grade = 'LATE';
  let base = 3.4;
  if (dist < 1.55) { grade = 'PERFECT'; base = 16; }
  else if (dist < 3.05) { grade = 'GOOD'; base = 8.6; }
  const mult = 1 + Math.min(combo, 6) * 0.18;
  const add = base * mult;
  const sp = Math.max(0.4, vel.length());
  vel.x += streamHit.tx * add * 0.7 + (vel.x / sp) * add * 0.4;
  vel.y += streamHit.ty * add * 0.9 + (vel.y / sp) * add * 0.35;
  vel.z += streamHit.tz * add * 0.7 + (vel.z / sp) * add * 0.4;
  const cap = TUNE.maxSpeed + (grade === 'PERFECT' ? 6 : grade === 'GOOD' ? 3 : 0);
  const m = vel.length();
  if (m > cap) vel.multiplyScalar(cap / m);
  if (grade === 'PERFECT') heat = Math.max(0, heat - 14 * mult);
  else if (grade === 'GOOD') heat = Math.max(0, heat - 6);
  flingT = 0.8;
  shake = Math.max(shake, grade === 'PERFECT' ? 0.18 : 0.08);
  showRate(grade);
  if (grade === 'PERFECT') bumpCombo();
}
function centeredEntry() {
  updateNearest();
  if (streamHit.dist > 1.45) return;
  heat = Math.max(0, heat - 8);
  bumpCombo();
  showRate('CENTERED');
}
function setPolarity(next) {
  if (mode !== 'dive') return false;
  if (guide && guide.phase === 'hold') {
    const id = guideId();
    if (!(id === 'pull' && next > 0) && !(id === 'push' && next < 0)) return false;
  }
  if (simTime - lastFlipT < 0.12) return false;
  if (next === polarity) return false;
  const wasPull = polarity > 0;
  lastFlipT = simTime;
  polarity = next;
  ringLife = 0.5;
  ring.visible = true;
  if (polarity < 0) flingBurst(wasPull);
  else centeredEntry();
  if (guide && guide.phase === 'hold') {
    const id = guideId();
    if (id === 'pull' && polarity > 0) advanceGuide();
    else if (id === 'push' && polarity < 0) advanceGuide();
  }
  return true;
}
function flip() {
  return setPolarity(polarity > 0 ? -1 : 1);
}
function fingerWorld(dx, dy) {
  const dist = Math.max(2.5, cam.position.distanceTo(pos));
  const worldH = 2 * Math.tan((cam.fov * Math.PI / 180) / 2) * dist;
  const s = worldH / Math.max(1, canvas.clientHeight || 1);
  const e = cam.matrixWorld.elements;
  let rx = e[0];
  let rz = e[2];
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl; rz /= rl;
  let fx = -e[8];
  let fz = -e[10];
  let fl = Math.hypot(fx, fz);
  if (fl < 0.25) { fx = Math.sin(heading); fz = Math.cos(heading); fl = 1; }
  fx /= fl; fz /= fl;
  return { x: (rx * dx + fx * dy) * s, z: (rz * dx + fz * dy) * s };
}
function holdFinger() {
  if (!steer.on || mode !== 'dive') return;
  const w = fingerWorld(steer.cx - steer.x0, steer.cy - steer.y0);
  let x = steer.px + w.x;
  let z = steer.pz + w.z;
  paramsAtFast(Math.max(0, -pos.y), layerNow, false);
  const R = Math.max(2.5, layerNow.tunnelR - 1.25);
  const rad = Math.hypot(x, z);
  if (rad > R) { x *= R / rad; z *= R / rad; }
  const now = performance.now();
  const dt = Math.max(0.008, (now - steer.t) / 1000);
  let vx = (x - pos.x) / dt;
  let vz = (z - pos.z) / dt;
  const sp = Math.hypot(vx, vz);
  const cap = 18;
  if (sp > cap) { vx *= cap / sp; vz *= cap / sp; }
  vel.x = vx;
  vel.z = vz;
  steer.bank = clamp(-(x - steer.px) * 0.28 - vx * 0.02, -0.62, 0.62);
  pos.x = x;
  pos.z = z;
  steer.t = now;
}

function updateNearest() {
  const travel = -pos.y;
  let bestScore = 1e9;
  let best = null;
  for (let i = 0; i < STREAMS; i++) {
    let local = 1e9;
    let lx = 0; let ly = 0; let lz = 0; let ls = travel;
    for (let k = -4; k <= 10; k++) {
      const s = travel + k * 1.65;
      streamPoint(i, s, spA);
      const horiz = Math.hypot(spA.x - pos.x, spA.z - pos.z);
      const score = horiz + Math.abs(k) * 0.1;
      if (score < local) { local = score; lx = spA.x; ly = spA.y; lz = spA.z; ls = s; }
    }
    const horiz = Math.hypot(lx - pos.x, lz - pos.z);
    const score = horiz + (i === lockI ? -0.9 : 0);
    if (score < bestScore) bestScore = score, best = { i, x: lx, y: ly, z: lz, s: ls, dist: horiz };
  }
  lockI = best.i;
  streamPoint(best.i, best.s + 0.85, spB);
  let tx = spB.x - best.x; let ty = spB.y - best.y; let tz = spB.z - best.z;
  const tl = Math.hypot(tx, ty, tz) || 1;
  streamHit.i = best.i;
  streamHit.dist = best.dist;
  streamHit.x = best.x; streamHit.y = best.y; streamHit.z = best.z;
  streamHit.tx = tx / tl; streamHit.ty = ty / tl; streamHit.tz = tz / tl;
}

function addMagnetism(acc) {
  updateNearest();
  const dist = Math.max(0.35, streamHit.dist);
  if (dist > TUNE.influence) return;
  const nx = (streamHit.x - pos.x) / dist;
  const nz = (streamHit.z - pos.z) / dist;
  if (polarity > 0) {
    const spring = clamp((dist - TUNE.orbit) * TUNE.pullSpring, -38, 38);
    acc.x += nx * spring;
    acc.z += nz * spring;
    const vrad = vel.x * nx + vel.z * nz;
    acc.x -= vrad * nx * TUNE.pullDamp;
    acc.z -= vrad * nz * TUNE.pullDamp;
    acc.x += streamHit.tx * TUNE.pullTangent;
    acc.y += streamHit.ty * TUNE.pullTangent;
    acc.z += streamHit.tz * TUNE.pullTangent;
  } else {
    const prox = clamp(1 - dist / TUNE.influence, 0, 1);
    const rep = TUNE.repel * prox * prox;
    acc.x -= nx * rep;
    acc.z -= nz * rep;
    const sp = vel.length();
    if (sp > 0.35) {
      const kick = TUNE.fling * prox;
      acc.x += vel.x / sp * kick;
      acc.y += vel.y / sp * kick;
      acc.z += vel.z / sp * kick;
    }
    acc.x += streamHit.tx * 10 * prox;
    acc.y += streamHit.ty * 12 * prox;
    acc.z += streamHit.tz * 10 * prox;
  }
}

function hitSphere(cx, cy, cz, radius) {
  let dx = pos.x - cx;
  let dy = pos.y - cy;
  let dz = pos.z - cz;
  let d = Math.hypot(dx, dy, dz);
  const limit = radius + TUNE.craftR;
  if (d >= limit) return;
  if (d < 1e-3) { dx = 0.25; dy = 0; dz = 0; d = 0.25; }
  const nx = dx / d; const ny = dy / d; const nz = dz / d;
  const pen = limit - d;
  pos.x += nx * pen; pos.y += ny * pen; pos.z += nz * pen;
  const vn = vel.x * nx + vel.y * ny + vel.z * nz;
  if (vn < 0) {
    vel.x -= vn * nx * 1.45;
    vel.y -= vn * ny * 1.15;
    vel.z -= vn * nz * 1.45;
  }
  const impact = Math.max(0, -vn);
  const buried = pen > 0.3 && vel.length() > 7;
  if (iframe <= 0 && (impact > 2.2 || buried)) {
    const smash = Math.max(impact, buried ? vel.length() * 0.4 : 0);
    const before = hull;
    hull -= Math.min(28, TUNE.hitMin + smash * TUNE.hitScale);
    heat = Math.min(100, heat + 4);
    iframe = TUNE.iframe;
    const dealt = before - hull;
    if (dealt > 0) onHullHit(dealt, pos.x, pos.y, pos.z);
    if (hull <= 0) triggerFail('IMPACT');
  }
}

function collide() {
  const travel = -pos.y;
  const first = Math.max(0, Math.floor((travel - 16) / ROCK_EVERY) - 1);
  const last = Math.floor((travel + 18) / ROCK_EVERY) + 1;
  for (let id = first; id <= last; id++) {
    rockWrite(id, rockTmp);
    if (!rockTmp.collidable) continue;
    const rdx = pos.x - rockTmp.x;
    const rdy = pos.y - (-rockTmp.travel);
    const rdz = pos.z - rockTmp.z;
    const rd = Math.hypot(rdx, rdy, rdz);
    const limit = rockTmp.radius + TUNE.craftR;
    if (nearCd <= 0 && iframe <= 0 && rd > limit && rd < limit + 1.2 && vel.length() > 7) {
      nearCd = 1.15;
      shake = Math.max(shake, 0.1);
      const close = rd < limit + 0.62;
      if (close) bumpCombo();
      if (!guide) setBanner('near', close && combo >= 2 ? 'NEAR MISS  ×' + combo : 'NEAR MISS', 0.75);
    }
    hitSphere(rockTmp.x, -rockTmp.travel, rockTmp.z, rockTmp.radius);
    if (mode !== 'dive') return;
  }
  if (travel > INNER0 - 8) {
    for (let id = 0; id < CRY_N; id++) {
      crystalWrite(id, cryTmp);
      if (!cryTmp.collidable) continue;
      if (Math.abs(cryTmp.travel - travel) > 16) continue;
      hitSphere(cryTmp.x, -cryTmp.travel, cryTmp.z, cryTmp.radius);
      if (mode !== 'dive') return;
    }
  }
}

function applyHeat(dt) {
  const travel = Math.max(0, -pos.y);
  const depth = depthKmFromTravel(travel);
  const req = requiredUnits(depth);
  const spd = vel.length();
  const t = clamp(depth / 6371, 0, 1);
  let rate = (req - spd) * (TUNE.heatK + t * TUNE.heatDepth);
  rate = clamp(rate, -TUNE.coolCap, TUNE.heatCap);
  heat = clamp(heat + rate * dt, 0, 100);
  if (heat >= 100 && mode === 'dive') triggerFail('OVERHEAT');
}

const acc = new THREE.Vector3();
function physicsStep(dt) {
  if (mode !== 'dive') return;
  iframe = Math.max(0, iframe - dt);
  if (frozen) {
    vel.set(0, 0, 0);
    applyHeat(dt);
    return;
  }
  acc.set(0, 0, 0);
  const cp = Math.cos(pitch);
  const spn = Math.sin(pitch);
  acc.x += Math.sin(heading) * cp * TUNE.thrust;
  acc.y += spn * TUNE.thrust - TUNE.diveBias;
  acc.z += Math.cos(heading) * cp * TUNE.thrust;
  addMagnetism(acc);
  const am = acc.length();
  if (am > TUNE.maxAcc) acc.multiplyScalar(TUNE.maxAcc / am);
  vel.addScaledVector(acc, dt);
  const sp = vel.length();
  if (sp > 1e-4) {
    const dragA = TUNE.drag * sp * sp;
    const scale = Math.max(0, 1 - (dragA / sp) * dt);
    vel.multiplyScalar(scale);
  }
  const sp2 = vel.length();
  if (sp2 > TUNE.maxSpeed) vel.multiplyScalar(TUNE.maxSpeed / sp2);
  pos.addScaledVector(vel, dt);
  paramsAtFast(Math.max(0, -pos.y), layerNow, false);
  const R = Math.max(2.5, layerNow.tunnelR - 1.25);
  const rad = Math.hypot(pos.x, pos.z);
  if (rad > R) {
    const vx = pos.x / rad; const vz = pos.z / rad;
    const outward = vel.x * vx + vel.z * vz;
    if (outward > 0) { vel.x -= vx * outward; vel.z -= vz * outward; }
    pos.x *= R / rad; pos.z *= R / rad;
  }
  collide();
  if (mode !== 'dive') return;
  applyHeat(dt);
  if (mode !== 'dive') return;
  nearCd = Math.max(0, nearCd - dt);
  noteLayer(Math.max(0, -pos.y), true);
  if (-pos.y >= TOTAL - 0.35) triggerWin();
  if (!Number.isFinite(pos.x) || !Number.isFinite(vel.y)) triggerFail('NUMERICAL');
}
function physics(dt) {
  let left = dt;
  while (left > 1e-6) {
    const h = Math.min(1 / 90, left);
    physicsStep(h);
    left -= h;
    if (mode !== 'dive') break;
  }
}

function avoidYaw() {
  const travel = -pos.y;
  let yaw = 0;
  const first = Math.max(0, Math.floor((travel - 4) / ROCK_EVERY) - 1);
  const last = Math.floor((travel + 16) / ROCK_EVERY) + 1;
  for (let id = first; id <= last; id++) {
    rockWrite(id, rockTmp);
    if (!rockTmp.collidable) continue;
    const dy = rockTmp.travel - travel;
    if (dy < -3 || dy > 15) continue;
    const d = Math.hypot(rockTmp.x - pos.x, rockTmp.z - pos.z);
    if (d > rockTmp.radius + 3.4) continue;
    const ang = Math.atan2(rockTmp.x - pos.x, rockTmp.z - pos.z);
    const err = wrap(ang - heading);
    const sign = Math.abs(err) < 0.08 ? 1 : -Math.sign(err);
    yaw += sign * (2.2 + (rockTmp.radius + 2.2 - d));
  }
  if (travel > INNER0 - 10) {
    for (let id = 0; id < CRY_N; id++) {
      crystalWrite(id, cryTmp);
      if (!cryTmp.collidable) continue;
      const dy = cryTmp.travel - travel;
      if (dy < -4 || dy > 16) continue;
      const d = Math.hypot(cryTmp.x - pos.x, cryTmp.z - pos.z);
      if (d > cryTmp.radius + 3.2) continue;
      const ang = Math.atan2(cryTmp.x - pos.x, cryTmp.z - pos.z);
      const err = wrap(ang - heading);
      const sign = Math.abs(err) < 0.08 ? 1 : -Math.sign(err);
      yaw += sign * 2.4;
    }
  }
  return yaw;
}
function autopilot(dt) {
  updateNearest();
  const travel = Math.max(0, -pos.y);
  const req = requiredUnits(depthKmFromTravel(travel));
  const spd = vel.length();
  const dist = streamHit.dist;
  const avoid = avoidYaw();
  if (polarity > 0) {
    const want = Math.atan2(streamHit.x - pos.x, streamHit.z - pos.z);
    const err = wrap(want - heading);
    heading += clamp(err * 4.2, -2.5, 2.5) * dt + avoid * dt;
    pitch = lerp(pitch, -1.16, 1 - Math.exp(-3 * dt));
  } else {
    const want = Math.atan2(streamHit.tx, streamHit.tz);
    const err = wrap(want - heading);
    heading += clamp(err * 3.2, -2.2, 2.2) * dt + avoid * dt;
    pitch = lerp(pitch, -1.22, 1 - Math.exp(-3 * dt));
  }
  botCd -= dt;
  botPush -= dt;
  if (botStyle === 'pull' || botCd > 0) return;
  const slow = spd < req + 0.4;
  if (polarity > 0 && dist < 2.5 && (slow || heat > 18)) {
    flip();
    botCd = 0.28;
    botPush = 0.34;
  } else if (polarity < 0 && (botPush <= 0 || dist > 4.8 || spd > req + 3.5)) {
    flip();
    botCd = 0.32;
  }
}

const keys = new Set();
function applyKeys(dt) {
  if (bot) return;
  let yaw = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) yaw -= 1.35;
  if (keys.has('ArrowRight') || keys.has('KeyD')) yaw += 1.35;
  heading += yaw * dt;
  if (keys.has('ArrowUp') || keys.has('KeyW')) pitch = clamp(pitch - 0.55 * dt, PITCH_MIN, PITCH_MAX);
  if (keys.has('ArrowDown') || keys.has('KeyS')) pitch = clamp(pitch + 0.55 * dt, PITCH_MIN, PITCH_MAX);
}
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space') {
    e.preventDefault();
    if (mode === 'dive') flip();
  } else if (e.code === 'Escape') {
    if (mode === 'dive') { mode = 'pause'; document.body.dataset.mode = 'pause'; }
    else if (mode === 'pause') { mode = 'dive'; document.body.dataset.mode = 'dive'; }
  } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

function polePress(which) {
  const btn = $(which === 'pull' ? 'btn-pull' : 'btn-push');
  btn.classList.add('pressed');
  window.setTimeout(() => btn.classList.remove('pressed'), 160);
  setPolarity(which === 'pull' ? 1 : -1);
}
function onDown(e) {
  if (mode !== 'dive' || bot || steer.on) return;
  if (e.target && e.target.closest && e.target.closest('button')) return;
  const h = window.innerHeight || canvas.clientHeight;
  if (e.clientY < h * 0.4) return;
  steer.on = true;
  steer.id = e.pointerId;
  steer.x0 = steer.cx = e.clientX;
  steer.y0 = steer.cy = e.clientY;
  steer.px = pos.x;
  steer.pz = pos.z;
  steer.t = performance.now();
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
}
function onMove(e) {
  if (!steer.on || e.pointerId !== steer.id || mode !== 'dive' || bot) return;
  steer.cx = e.clientX;
  steer.cy = e.clientY;
  holdFinger();
}
function onUp(e) {
  if (steer.id !== e.pointerId) return;
  steer.on = false;
  steer.id = null;
}
canvas.addEventListener('pointerdown', onDown);
canvas.addEventListener('pointermove', onMove);
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);
$('btn-pull').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
$('btn-push').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
$('btn-pull').addEventListener('click', (e) => { e.preventDefault(); polePress('pull'); });
$('btn-push').addEventListener('click', (e) => { e.preventDefault(); polePress('push'); });
$('dive').addEventListener('click', () => beginDive());
$('again').addEventListener('click', () => showMenu());
$('guide-skip').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (guide) endGuide(); });
$('pause').addEventListener('click', () => {
  if (mode === 'dive') { mode = 'pause'; document.body.dataset.mode = 'pause'; }
  else if (mode === 'pause') { mode = 'dive'; document.body.dataset.mode = 'dive'; }
});

let diveQueued = false;
function beginDive() {
  if (diveQueued || mode === 'dive' || mode === 'win') return;
  diveQueued = true;
  $('fade').classList.add('on');
  window.setTimeout(() => {
    resetDive();
    mode = 'dive';
    document.body.dataset.mode = 'dive';
    $('end').classList.remove('show', 'win');
    renderPass.scene = diveScene;
    snapCam = true;
    diveQueued = false;
    goalT = 3.6;
    armGuide();
    $('fade').classList.remove('on');
  }, 340);
}
function startImmediate() {
  resetDive();
  mode = 'dive';
  document.body.dataset.mode = 'dive';
  $('end').classList.remove('show', 'win');
  $('fade').classList.remove('on');
  renderPass.scene = diveScene;
  snapCam = true;
  diveQueued = false;
  goalT = 3.4;
  guide = null;
  guideHold = false;
  hideGuide();
}

// ---------------------------------------------------------------------------
// Visual sync
// ---------------------------------------------------------------------------
function updateRibbon(mesh, index, travel) {
  const arr = mesh.geometry.attributes.position.array;
  const s0 = travel - 8;
  const s1 = travel + 82;
  const ds = (s1 - s0) / (SEG - 1);
  paramsAtFast(travel, streamLayer, false);
  const half = streamLayer.width * 0.5;
  const sr = streamLayer.stream[0];
  const sg = streamLayer.stream[1];
  const sb = streamLayer.stream[2];
  const gain = streamLayer.gain;
  for (let i = 0; i < SEG; i++) {
    const s = s0 + ds * i;
    streamPoint(index, s, spA);
    const x = spA.x; const y = spA.y; const z = spA.z;
    streamPoint(index, s + 0.8, spB);
    let tx = spB.x - x; let ty = spB.y - y; let tz = spB.z - z;
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    let cx = cam.position.x - x; let cy = cam.position.y - y; let cz = cam.position.z - z;
    const cl = Math.hypot(cx, cy, cz) || 1;
    cx /= cl; cy /= cl; cz /= cl;
    let sx = ty * cz - tz * cy;
    let sy = tz * cx - tx * cz;
    let sz = tx * cy - ty * cx;
    let sl = Math.hypot(sx, sy, sz);
    if (sl < 1e-4) { sx = half; sy = 0; sz = 0; sl = half; }
    else { sx = sx / sl * half; sy = sy / sl * half; sz = sz / sl * half; }
    const o = i * 6;
    arr[o] = x - sx; arr[o + 1] = y - sy; arr[o + 2] = z - sz;
    arr[o + 3] = x + sx; arr[o + 4] = y + sy; arr[o + 5] = z + sz;
  }
  mesh.geometry.attributes.position.needsUpdate = true;
  const c = mesh.material.uniforms.uColor.value;
  c.setRGB(sr, sg, sb);
  mesh.material.uniforms.uGain.value = gain;
  mesh.material.uniforms.uTime.value = visTime;
}

function syncRocks(travel) {
  const first = Math.max(0, Math.floor((travel - 36) / ROCK_EVERY) - 1);
  for (let i = 0; i < ROCK_N; i++) {
    rockWrite(first + i, rockTmp);
    dummy.position.set(rockTmp.x, -rockTmp.travel, rockTmp.z);
    dummy.rotation.set(rockTmp.rot, rockTmp.rot * 0.7, rockTmp.rot * 0.3);
    dummy.scale.set(rockTmp.sx, rockTmp.sy, rockTmp.sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true;
  const id = LAYERS[layerIndexAt(travel)].id;
  if (id === 'crust') { rockMat.color.setHex(0x6d655c); rockMat.roughness = 0.94; rockMat.metalness = 0.04; rockMat.emissive.setHex(0x000000); rockMat.emissiveIntensity = 0; rockMat.normalScale.set(0.55, 0.55); }
  else if (id === 'mantle') { rockMat.color.setHex(0x5a3024); rockMat.roughness = 0.72; rockMat.metalness = 0.08; rockMat.emissive.setHex(0xa34720); rockMat.emissiveIntensity = 0.22; rockMat.normalScale.set(0.4, 0.4); }
  else if (id === 'outer') { rockMat.color.setHex(0x9a7048); rockMat.roughness = 0.22; rockMat.metalness = 0.88; rockMat.emissive.setHex(0x3a2014); rockMat.emissiveIntensity = 0.12; rockMat.normalScale.set(0.12, 0.12); }
  else { rockMat.color.setHex(0xd2c4b8); rockMat.roughness = 0.16; rockMat.metalness = 0.74; rockMat.emissive.setHex(0x6a3030); rockMat.emissiveIntensity = 0.16; rockMat.normalScale.set(0.18, 0.18); }
}

function syncCrystals(travel) {
  const show = travel > INNER0 - 40;
  crystals.visible = show;
  heart.visible = show;
  if (!show) return;
  for (let i = 0; i < CRY_N; i++) {
    crystalWrite(i, cryTmp);
    dummy.position.set(cryTmp.x, -cryTmp.travel, cryTmp.z);
    dummy.rotation.set(cryTmp.rot * 0.2, cryTmp.rot, 0.1);
    dummy.scale.set(cryTmp.sxz, cryTmp.sy, cryTmp.sxz);
    dummy.updateMatrix();
    crystals.setMatrixAt(i, dummy.matrix);
  }
  crystals.instanceMatrix.needsUpdate = true;
  heart.position.set(0, -(TOTAL - 6), 0);
  heart.rotation.y = visTime * 0.08;
  heartLight.position.copy(heart.position);
}

function syncDust(origin, dt) {
  const arr = dustArr;
  for (let i = 0; i < PCOUNT; i++) {
    let x = arr[i * 3];
    let y = arr[i * 3 + 1] - dt * (1.4 + vel.length() * 0.22);
    let z = arr[i * 3 + 2];
    if (y < origin.y - 24) y += 48;
    if (y > origin.y + 24) y -= 48;
    if (x < origin.x - 14) x += 28;
    if (x > origin.x + 14) x -= 28;
    if (z < origin.z - 14) z += 28;
    if (z > origin.z + 14) z -= 28;
    arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
  }
  dustGeo.attributes.position.needsUpdate = true;
}

function syncWorld(travel, craftPos, dt) {
  paramsAtFast(travel, layerNow, true);
  tunnel.position.set(0, -travel, 0);
  tunnel.scale.set(layerNow.tunnelR, 1, layerNow.tunnelR);
  tunnelMat.uniforms.uTime.value = visTime;
  tunnelMat.uniforms.uShade.value = layerNow.shade;
  tunnelMat.uniforms.uCam.value.copy(cam.position);
  tunnelMat.uniforms.uCraft.value.copy(craftPos);
  const mix = polarity > 0 ? 0 : 1;
  glowCol.copy(pullCol).lerp(pushCol, mix);
  tunnelMat.uniforms.uGlow.value.copy(glowCol).multiplyScalar(0.09);
  tunnelMat.uniforms.uFog.value.copy(fogColor);
  tunnelMat.uniforms.uFogDensity.value = layerNow.fogDensity;
  diveScene.fog.color.copy(fogColor);
  diveScene.fog.density = layerNow.fogDensity;
  renderer.setClearColor(fogColor, 1);
  const shade = layerNow.shade;
  const haze = shade < 0.8 ? 0 : shade < 1.8 ? lerp(0.0004, 0.00115, clamp(shade - 0.8, 0, 1)) : shade < 2.6 ? lerp(0.00115, 0.0017, clamp(shade - 1.8, 0, 1)) : 0.00035;
  const rush = clamp((vel.length() - 10) / 22, 0, 1);
  tunnelMat.uniforms.uRush.value = rush;
  const blur = guideHold ? 0 : ((mode === 'dive' || mode === 'fail') ? clamp((vel.length() - 13) / 24, 0, 1) * 0.0065 : 0);
  heatPass.uniforms.amount.value = haze;
  heatPass.uniforms.time.value = visTime;
  heatPass.uniforms.blur.value = blur;
  heatPass.enabled = (haze > 0.0002 || blur > 0.0008) && (mode === 'dive' || mode === 'pause' || mode === 'fail' || mode === 'menu' || mode === 'win');
  bloom.strength = lerp(0.16, 0.3, clamp(shade / 2.4, 0, 1));
  if (diveScene.environmentIntensity !== undefined) {
    diveScene.environmentIntensity = lerp(0.42, 0.95, clamp((shade - 0.6) / 1.6, 0, 1));
  }
  craft.coilMat.emissive.copy(glowCol);
  craftLight.color.copy(glowCol);
  craftLight.position.copy(craftPos);
  for (let i = 0; i < STREAMS; i++) updateRibbon(ribbons[i], i, travel);
  syncRocks(travel);
  syncCrystals(travel);
  syncDust(craftPos, dt);
  const dustHex = shade < 0.7 ? 0xb5aa9e : shade < 1.6 ? 0xe0a078 : shade < 2.5 ? 0xf0d2b4 : 0xd5ccc4;
  dustMat.color.setHex(dustHex);
  if (ringLife > 0) {
    ringLife -= dt;
    ring.visible = ringLife > 0;
    ring.position.copy(craftPos);
    ring.lookAt(cam.position);
    const k = 1 - clamp(ringLife / 0.55, 0, 1);
    const sc = 1 + k * 3.2;
    ring.scale.setScalar(sc);
    ringMat.opacity = (1 - k) * 0.22;
    ringMat.color.copy(glowCol);
  } else ring.visible = false;
}

function placeCraft(at, velLike) {
  craft.group.position.copy(at);
  const dir = spA;
  dir.x = velLike.x; dir.y = velLike.y; dir.z = velLike.z;
  const m = Math.hypot(dir.x, dir.y, dir.z);
  if (m < 0.2) {
    dir.x = Math.sin(heading) * Math.cos(pitch);
    dir.y = Math.sin(pitch);
    dir.z = Math.cos(heading) * Math.cos(pitch);
  } else {
    dir.x /= m; dir.y /= m; dir.z /= m;
  }
  craft.group.lookAt(at.x + dir.x, at.y + dir.y, at.z + dir.z);
  craft.group.rotateZ(clamp(steer.bank - headingRate * 0.08, -0.55, 0.55));
}

function updateCamera(at, dt, instant) {
  const k = instant ? 1 : 1 - Math.exp((steer.on ? -1.1 : -3.4) * dt);
  const xzFollow = steer.on ? 0.12 : 1;
  const bx = at.x * xzFollow - Math.sin(heading) * 6.5;
  const by = at.y + 1.25;
  const bz = at.z * xzFollow - Math.cos(heading) * 6.5;
  cam.position.x += (bx - cam.position.x) * k;
  cam.position.y += (by - cam.position.y) * k;
  cam.position.z += (bz - cam.position.z) * k;
  let lx = at.x * xzFollow;
  let ly = at.y - 3.1;
  let lz = at.z * xzFollow;
  if (guideFocus && guideHold) {
    lx = lerp(at.x, guideFocus.x, 0.7);
    ly = lerp(at.y - 0.6, guideFocus.y, 0.78);
    lz = lerp(at.z, guideFocus.z, 0.7);
  }
  lookS.x += (lx - lookS.x) * k;
  lookS.y += (ly - lookS.y) * k;
  lookS.z += (lz - lookS.z) * k;
  cam.up.set(0, 1, 0);
  cam.lookAt(lookS);
  cam.rotateZ(clamp(-headingRate * 0.12, -0.07, 0.07));
  if (shake > 0.004) {
    cam.position.x += Math.sin(visTime * 31) * shake * 0.07;
    cam.position.y += Math.sin(visTime * 22) * shake * 0.035;
    cam.position.z += Math.cos(visTime * 27) * shake * 0.07;
    shake *= Math.exp(-7 * Math.max(dt, 0.001));
  }
  const spCam = vel.length();
  const targetFov = 68 + Math.min(14, Math.max(0, spCam - 8) * 0.45);
  cam.fov += (targetFov - cam.fov) * (instant ? 1 : 0.06);
  cam.updateProjectionMatrix();
}

function hud() {
  const travel = Math.max(0, -pos.y);
  const depth = depthKmFromTravel(Math.min(travel, TOTAL));
  const idx = layerIndexAt(Math.min(travel, TOTAL - 0.01));
  const layer = LAYERS[idx];
  const temp = knots(TEMP_KNOTS, depth);
  const pres = knots(PRES_KNOTS, depth);
  const spd = vel.length() * TUNE.unitM;
  const need = requiredUnits(depth) * TUNE.unitM;
  $('h-depth').textContent = fmtDepth(depth);
  $('h-layer').textContent = layer.name;
  $('h-press').textContent = fmtPressure(pres);
  $('h-temp').textContent = fmtTemp(temp);
  $('h-speed').textContent = fmtSpeed(spd);
  $('h-need').textContent = fmtSpeed(need);
  $('h-speed').classList.toggle('hot', spd + 0.5 < need);
  const h = Math.round(heat);
  const u = Math.round(hull);
  $('h-heat').style.width = h + '%';
  $('h-hull').style.width = clamp(u, 0, 100) + '%';
  $('h-heat-n').textContent = h + '%';
  $('h-hull-n').textContent = u + '%';
  const t = h / 100;
  const cool = [143, 156, 150];
  const mid = [196, 163, 106];
  const hot = [184, 92, 66];
  const a = t < 0.55 ? cool : mid;
  const b = t < 0.55 ? mid : hot;
  const u2 = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45;
  const r = Math.round(lerp(a[0], b[0], u2));
  const g = Math.round(lerp(a[1], b[1], u2));
  const bl = Math.round(lerp(a[2], b[2], u2));
  $('h-heat').style.background = 'rgb(' + r + ',' + g + ',' + bl + ')';
  $('h-hull').style.background = u < 35 ? '#b85c42' : '#9aa89a';
  const prog = clamp(travel / TOTAL, 0, 1);
  $('rail-mark').style.left = (prog * 100) + '%';
  const attached = polarity > 0 && streamHit.dist < TUNE.orbit + 0.85;
  $('btn-pull').classList.toggle('on', polarity > 0);
  $('btn-push').classList.toggle('on', polarity < 0);
  $('btn-pull').classList.toggle('attached', attached);
  $('pull-state').textContent = attached ? 'ATTACHED' : 'SWING IN';
  const heatGlow = clamp((heat - 38) / 62, 0, 1);
  $('heatvig').style.opacity = String(heatGlow * 0.62);
  $('warn').classList.toggle('on', heat >= 70);
  $('h-heat').classList.toggle('warn', heat >= 70);
  if (hullFlash > 0) {
    const k = hullFlash;
    const rr = Math.round(lerp(154, 196, k));
    const gg = Math.round(lerp(168, 116, k));
    const bb = Math.round(lerp(154, 82, k));
    $('h-hull').style.background = 'rgb(' + rr + ',' + gg + ',' + bb + ')';
  }
}

function snapshot() {
  const travel = Math.max(0, -pos.y);
  const depth = depthKmFromTravel(Math.min(travel, TOTAL));
  const idx = layerIndexAt(Math.min(Math.max(travel, 0.01), TOTAL - 0.01));
  const field = mode === 'surface' ? (0.07 + 0.27 * (1 - Math.exp(-surfaceT * 0.45))) : 0;
  return {
    mode, depthKm: depth, layer: LAYERS[idx].name, layerId: LAYERS[idx].id,
    polarity: polarity > 0 ? 'PULL' : 'PUSH',
    heat, hull, speed: vel.length() * TUNE.unitM,
    need: requiredUnits(depth) * TUNE.unitM,
    fps, travel, reason: failReason, field,
    x: pos.x, y: pos.y, z: pos.z, shade: shadeAt(travel),
  };
}

function tick(dt, wall) {
  const wdt = wall == null ? dt : wall;
  visTime += wdt;
  fpsN++; fpsAcc += dt;
  if (fpsAcc >= 0.45) { fps = fpsN / fpsAcc; fpsN = 0; fpsAcc = 0; }
  const dh = wrap(heading - prevHeading);
  headingRate = lerp(headingRate, dh / Math.max(dt, 1e-4), 0.15);
  prevHeading = heading;

  if (mode === 'win') {
    winTimer -= wdt;
    if (winTimer <= 0) enterSurface();
    syncWorld(Math.max(0, -pos.y), pos, dt);
    placeCraft(pos, vel);
    updateCamera(pos, dt, false);
    renderer.toneMappingExposure = 1.05;
    return;
  }
  if (mode === 'surface') {
    surfaceT += wdt;
    const drift = Math.sin(visTime * 0.08) * 1.4;
    cam.position.set(drift, 1.65, 16);
    cam.up.set(0, 1, 0);
    cam.lookAt(drift * 0.2, 9.2, -36);
    for (const m of auroras) m.material.uniforms.uTime.value = visTime;
    const field = 0.07 + 0.27 * (1 - Math.exp(-surfaceT * 0.45));
    $('field-n').textContent = Math.round(field * 100) + '%';
    $('field-bar').style.width = (field * 100) + '%';
    heatPass.enabled = false;
    bloom.strength = 0.32;
    renderer.toneMappingExposure = 0.98;
    renderer.setClearColor(0x070b12, 1);
    return;
  }
  if (mode === 'menu') {
    const travel = 28 + Math.sin(visTime * 0.12) * 10;
    const ang = visTime * 0.08;
    const at = { x: 0.35, y: -travel, z: 0.2 };
    craft.group.position.set(at.x, at.y, at.z);
    craft.group.lookAt(at.x, at.y - 8, at.z);
    cam.up.set(0, 1, 0);
    cam.position.set(Math.sin(ang) * 5.2 + at.x, at.y + 3.4, Math.cos(ang) * 5.6);
    cam.lookAt(at.x - 0.4, at.y - 6.5, at.z - 0.2);
    cam.fov = 74;
    cam.updateProjectionMatrix();
    lookS.set(at.x - 0.4, at.y - 6.5, at.z - 0.2);
    polarity = 1;
    syncWorld(travel, craft.group.position, dt);
    renderer.toneMappingExposure = 1.12;
    return;
  }
  if (mode === 'dive') {
    updateGuide(wdt);
    const scale = guide && !guideHold ? 0.4 : 1;
    const gdt = guideHold ? 0 : dt * scale;
    if (gdt > 0) simTime += gdt;
    if (!frozen && gdt > 0) {
      if (bot) autopilot(gdt);
      applyKeys(gdt);
      physics(gdt);
      holdFinger();
    } else if (steer.on) {
      holdFinger();
    } else if (frozen && !guideHold) {
      vel.set(0, 0, 0);
      applyHeat(dt);
    }
    if (hullFlash > 0) hullFlash = Math.max(0, hullFlash - wdt * 2.1);
    updateSparks(wdt);
    updateBanner(wdt);
    if (comboT > 0) {
      comboT -= wdt;
      if (comboT <= 0) combo = 0;
    }
    if (!steer.on) steer.bank *= Math.exp(-8 * wdt);
    if (rateT > 0) {
      rateT -= wdt;
      if (rateT <= 0) $('rate').className = '';
    }
    const comboEl = $('combo');
    if (combo >= 2 && comboT > 0) {
      comboEl.textContent = 'COMBO ' + combo;
      comboEl.classList.add('on');
    } else comboEl.classList.remove('on');
  } else if (mode === 'pause' || mode === 'fail') {
    updateBanner(wdt);
    if (hullFlash > 0) hullFlash = Math.max(0, hullFlash - wdt * 2.1);
    updateSparks(wdt);
  }
  const travel = Math.max(0, -pos.y);
  if (mode === 'fail' || mode === 'pause' || mode === 'dive') {
    placeCraft(pos, vel);
    updateCamera(pos, wdt, snapCam);
    snapCam = false;
    syncWorld(travel, pos, dt);
    updateStreaks(pos);
    hud();
    if (guide) placeGuideMarker();
    renderer.toneMappingExposure = lerp(1.12, 0.98, clamp(shadeAt(travel) / 3, 0, 1));
  }
}

let ready = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (!frame.prev) frame.prev = now;
  let dt = (now - frame.prev) / 1000;
  frame.prev = now;
  if (!Number.isFinite(dt) || dt <= 0) dt = 1 / 60;
  const wall = Math.min(dt, 0.5);
  dt = Math.min(dt, 0.05);
  tick(dt, wall);
  composer.render();
  if (!ready) {
    ready = true;
    document.documentElement.dataset.ready = '1';
    document.documentElement.classList.add('ready');
  }
}
requestAnimationFrame(frame);

window.__IRON__ = {
  version: 'ih8',
  setPolarity,
  guideState() {
    return {
      active: !!guide,
      step: guideId(),
      phase: guide ? guide.phase : '',
      log: guide ? guide.log.slice() : [],
      stored: guideStored(),
    };
  },
  start: startImmediate,
  begin: beginDive,
  flip,
  getState: snapshot,
  seek(travel) {
    if (mode === 'menu' || mode === 'surface' || mode === 'win') startImmediate();
    const t = clamp(travel, 0, TOTAL - 1);
    pos.set(0, -t, 0);
    streamPoint(0, t, spA);
    pos.x = spA.x * 0.38;
    pos.z = spA.z * 0.38;
    vel.set((spA.x - pos.x) * 0.2, -12.5, (spA.z - pos.z) * 0.2);
    heading = Math.atan2(vel.x, vel.z);
    pitch = -1.14;
    snapCam = true;
    noteLayer(t, false);
    reseedDust(pos);
    mode = 'dive';
    document.body.dataset.mode = 'dive';
  },
  place(x, y, z) { pos.set(x, y, z); },
  setVelocity(x, y, z) { vel.set(x, y, z); },
  freeze(on) { frozen = !!on; if (frozen) vel.set(0, 0, 0); },
  setBot(on) {
    if (on === 'pull') { bot = true; botStyle = 'pull'; }
    else { bot = !!on; botStyle = 'rhythm'; }
  },
  simulate(seconds, useBot) {
    if (mode !== 'dive') startImmediate();
    if (useBot) bot = true;
    const samples = [];
    const step = 1 / 60;
    const n = Math.max(1, Math.round(seconds / step));
    let accT = 0;
    for (let i = 0; i < n; i++) {
      if (mode !== 'dive') break;
      simTime += step;
      if (bot && !frozen) autopilot(step);
      if (frozen) { vel.set(0, 0, 0); applyHeat(step); }
      else physics(step);
      accT += step;
      if (accT >= 5) { samples.push(snapshot()); accT = 0; }
    }
    return Object.assign(snapshot(), { samples });
  },
  rocksNear(travel, span) {
    const list = [];
    const first = Math.max(0, Math.floor((travel - span) / ROCK_EVERY) - 1);
    const last = Math.floor((travel + span) / ROCK_EVERY) + 2;
    for (let id = first; id <= last; id++) {
      const o = {};
      rockWrite(id, o);
      list.push(o);
    }
    return list;
  },
  total: TOTAL,
  inner0: INNER0,
};
reseedDust(new THREE.Vector3(0, -30, 0));

document.addEventListener('touchmove', (e) => {
  if (e.target.closest && e.target.closest('#menu, #end, #guide')) return;
  e.preventDefault();
}, { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());
window.addEventListener('contextmenu', (e) => e.preventDefault());
