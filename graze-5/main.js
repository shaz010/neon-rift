import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';

const GOAL = 'Graze danger to go faster. Beat your ghost.';
const MIN = 55;
const MAX = 110;
const COURSE = 13200;
const DISP = 8;
const WPP_X = 0.12;
const WPP_Y = 0.09;
const SEG = 200;
const GRAZE_OUTER = 10;
const HULL_MAX = 4;

const GUIDE_COPY = {
  steer: ['STEER', 'Drag to steer. The jet follows your finger.'],
  graze: ['NEAR MISS', 'Pass close to the rock. Closer is faster. Do not hit it.'],
  fire: ['FIRE', 'Press FIRE. Destroying a threat is safe, and it slows you.'],
  ghost: ['GHOST', 'Your best path returns as a soft ghost. Beat that line.'],
};

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const lerp = (a, b, t) => a + (b - a) * t;
  return lerp(
    lerp(hash(xi, yi), hash(xi + 1, yi), u),
    lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u),
    v
  );
}
function fbm(x, y) {
  let a = 0, f = 1, s = 0.5;
  for (let i = 0; i < 4; i++) {
    a += vnoise(x * f, y * f) * s;
    f *= 2.03;
    s *= 0.5;
  }
  return a;
}
function fmtTime(t) {
  const s = Math.max(0, Math.floor(t));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

const player = { x: 0, y: 22, s: 0 };
let speed = MIN;
let look = 0;
let norm = 0;
let hull = HULL_MAX;
let mode = 'menu';
let finished = false;
let runT = 0;
let avgAcc = 0;
let topSpeed = MIN;
let hitCd = 0;
let streak = 0;
let bestStreak = 0;
let grazeCount = 0;
let lastGrazeAt = -10;
let shotKills = 0;
let hits = 0;
let shake = 0;
let hurt = 0;
let guideStep = null;
let dragPx = 0;
let scriptTeeth = 0;
let toothSide = 1;
let spawnCursor = 1e9;
let nextId = 1;
let firing = false;
let fireHold = 0;
let firePtr = null;
let steer = null;
let steerTouch = null;
let finger = null;
let tracking = false;
let aimSx = 0;
let aimSy = 0;
const TRACK_GAIN = 1.2;
let aimX = 0;
let aimY = 22;
const STEER_TAU = 0.05;
const _rayN = new THREE.Vector3();
const _rayF = new THREE.Vector3();
const _scr = new THREE.Vector3();
let samples = [];
let lastSampleS = -100;
let ghost = null;
let ghostDrawCount = 0;
let raced = null;
const frozen = new Map();
const grazed = new Set();
const objects = [];
const bolts = [];
const sprites = [];
const debris = [];
let pending = null;
let hitQueued = false;

window.__GRAZE = { jet: 'loading', ready: false, wpp: WPP_X, goal: GOAL };

const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc5d0d8, 90, 880);
const cam = new THREE.PerspectiveCamera(48, 1, 0.35, 2400);
const camLag = new THREE.Vector3(0, 28, 30);
const hemi = new THREE.HemisphereLight(0xc9d7e4, 0x3e4a40, 1.15);
const sun = new THREE.DirectionalLight(0xffd7a8, 1.3);
sun.position.set(-40, 90, 36);
const fill = new THREE.DirectionalLight(0x8eb4c8, 0.32);
fill.position.set(24, 28, -50);
scene.add(hemi, sun, fill);

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTop: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() },
    uLook: { value: 0 },
  },
  vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `
    varying vec3 vP; uniform vec3 uTop; uniform vec3 uHor; uniform float uLook;
    void main(){
      vec3 d=normalize(vP);
      float h=clamp(d.y*0.5+0.5,0.0,1.0);
      vec3 col=mix(uHor,uTop,smoothstep(0.0,0.62,h));
      vec3 sunDir=normalize(vec3(-0.25,0.42,-0.55));
      float sun=pow(max(dot(d,sunDir),0.0),28.0);
      col+=vec3(0.95,0.62,0.32)*sun*(0.55-uLook*0.4);
      float city=exp(-abs(d.y)*10.0)*uLook;
      col+=vec3(0.55,0.32,0.14)*city*0.35;
      gl_FragColor=vec4(col,1.0);
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1600, 24, 16), skyMat);
sky.frustumCulled = false;
sky.renderOrder = -2;
scene.add(sky);

const waterUniforms = {
  uTime: { value: 0 },
  uOp: { value: 0.96 },
  uSun: { value: new THREE.Vector3(-0.3, 0.6, -0.4) },
};
const waterMat = new THREE.ShaderMaterial({
  transparent: true,
  uniforms: waterUniforms,
  vertexShader: `
    uniform float uTime; varying vec3 vN; varying vec3 vW;
    void main(){
      vec4 w=modelMatrix*vec4(position,1.0);
      float a=w.x*0.05+uTime*0.75, b=w.z*0.04-uTime*0.55;
      w.y+=sin(a)*0.32+sin(b)*0.22;
      vN=normalize(vec3(-cos(a)*0.02,1.0,-cos(b)*0.016));
      vW=w.xyz;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: `
    uniform vec3 uSun; uniform float uOp; varying vec3 vN; varying vec3 vW;
    void main(){
      vec3 n=normalize(vN);
      vec3 v=normalize(cameraPosition-vW);
      vec3 s=normalize(uSun);
      float fres=pow(1.0-max(dot(n,v),0.0),3.0);
      float dist=length(cameraPosition-vW);
      vec3 deep=vec3(0.04,0.18,0.24);
      vec3 body=vec3(0.12,0.38,0.42);
      vec3 col=mix(body,deep,smoothstep(30.0,520.0,dist));
      float spec=pow(max(dot(reflect(-s,n),v),0.0),36.0);
      col+=vec3(0.86,0.58,0.32)*spec*0.16;
      col=mix(col,vec3(0.45,0.62,0.60),fres*0.2);
      gl_FragColor=vec4(col,uOp);
    }`,
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(920, 920, 48, 48), waterMat);
water.rotation.x = -Math.PI / 2;
water.position.y = 0.35;
water.renderOrder = -1;
scene.add(water);

const NX = 96, NZ = 88;
const tPos = new Float32Array(NX * NZ * 3);
const tCol = new Float32Array(NX * NZ * 3);
const tIdx = [];
for (let iz = 0; iz < NZ - 1; iz++) {
  for (let ix = 0; ix < NX - 1; ix++) {
    const a = iz * NX + ix;
    tIdx.push(a, a + NX, a + 1, a + 1, a + NX, a + NX + 1);
  }
}
const tGeo = new THREE.BufferGeometry();
tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
tGeo.setIndex(tIdx);
const tMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 });
const terrain = new THREE.Mesh(tGeo, tMat);
terrain.frustumCulled = false;
scene.add(terrain);
const tint = new THREE.Color();

function targetHalfW(s, drama) {
  const k = smoothstep(0.08, 0.78, drama);
  const base = 80 + (14 - 80) * k;
  const pinch = 1 - 0.08 * k * (0.5 + 0.5 * Math.sin(s * 0.02));
  return Math.max(13.5, base * pinch);
}
function sampleSeg(s) {
  if (mode !== 'run') return { w: targetHalfW(s, 0), d: 0 };
  const id = Math.floor(s / SEG);
  if (s <= player.s + 8 || frozen.has(id)) {
    let f = frozen.get(id);
    if (!f) {
      f = { w: targetHalfW(Math.max(s, 0), look), d: look };
      frozen.set(id, f);
    }
    return f;
  }
  return { w: targetHalfW(s, look), d: look };
}
function visualWidth(s) {
  const ps = mode === 'run' ? player.s : 0;
  const ahead = s - ps;
  const near = sampleSeg(Math.min(s, ps + 4)).w;
  if (ahead < 36) return near;
  const far = sampleSeg(s).w;
  return near + (far - near) * smoothstep(36, 200, ahead);
}
function visualDrama(s) {
  const ps = mode === 'run' ? player.s : 0;
  const ahead = s - ps;
  const near = sampleSeg(Math.min(s, ps + 4)).d;
  if (ahead < 36) return near;
  const far = sampleSeg(s).d;
  return near + (far - near) * smoothstep(36, 200, ahead);
}
function terrainY(x, s) {
  const w = visualWidth(s);
  const d = visualDrama(s);
  const dist = Math.abs(x);
  const t = smoothstep(w * 0.9, w + 4 + d * 9, dist);
  const n = fbm(x * 0.018 + 1.7, s * 0.012);
  const detail = t * (0.6 + d * 7.5) * (fbm(x * 0.09, s * 0.07) - 0.35);
  const amp = 2.2 + d * 68;
  return Math.max(0, t * amp * (0.62 + 0.38 * n) + detail);
}
function commitAhead() {
  if (mode !== 'run') return;
  const idNow = Math.floor(player.s / SEG);
  if (!frozen.has(idNow)) frozen.set(idNow, { w: targetHalfW(player.s, look), d: look });
  if (look > 0.68) {
    for (let k = 1; k <= 4; k++) {
      const id = idNow + k;
      if (!frozen.has(id)) {
        const s = id * SEG + 8;
        frozen.set(id, { w: targetHalfW(s, look), d: look });
      }
    }
  }
}
function paintTerrain(ps) {
  let p = 0, c = 0;
  for (let iz = 0; iz < NZ; iz++) {
    const u = iz / (NZ - 1);
    const bias = u * u * 0.72 + u * 0.28;
    const s = (ps - 28) + bias * 520;
    const drama = Math.max(visualDrama(s), look);
    for (let ix = 0; ix < NX; ix++) {
      const x = -150 + 300 * (ix / (NX - 1));
      const y = terrainY(x, s);
      tPos[p++] = x;
      tPos[p++] = y;
      tPos[p++] = -s;
      const wall = smoothstep(1.2, 18, y);
      const k = clamp(drama, 0, 1);
      const n = fbm(x * 0.02, s * 0.015);
      const fr = 0.5 + (0.34 - 0.5) * wall;
      const fg = 0.48 + (0.38 - 0.48) * wall;
      const fb = 0.36 + (0.34 - 0.36) * wall;
      const nr = 0.08 + (0.13 - 0.08) * wall;
      const ng = 0.09 + (0.14 - 0.09) * wall;
      const nb = 0.11 + (0.16 - 0.11) * wall;
      tint.setRGB(
        (fr + (nr - fr) * k) * (0.92 + n * 0.1),
        (fg + (ng - fg) * k) * (0.92 + n * 0.08),
        (fb + (nb - fb) * k) * (0.94 + n * 0.06)
      );
      tCol[c++] = tint.r;
      tCol[c++] = tint.g;
      tCol[c++] = tint.b;
    }
  }
  tGeo.attributes.position.needsUpdate = true;
  tGeo.attributes.color.needsUpdate = true;
  tGeo.computeVertexNormals();
  tGeo.attributes.normal.needsUpdate = true;
}

const glowCanvas = document.createElement('canvas');
glowCanvas.width = glowCanvas.height = 64;
{
  const g = glowCanvas.getContext('2d');
  const rad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  rad.addColorStop(0, 'rgba(226,150,78,0.85)');
  rad.addColorStop(0.45, 'rgba(180,96,48,0.35)');
  rad.addColorStop(1, 'rgba(80,50,36,0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 64, 64);
}
const glowTex = new THREE.CanvasTexture(glowCanvas);
const debGeo = new THREE.DodecahedronGeometry(1, 0);
const debMat = new THREE.MeshStandardMaterial({ color: 0x4a453e, roughness: 1, flatShading: true });
const rockGeo = new THREE.IcosahedronGeometry(1, 1);
const rockMat = new THREE.MeshStandardMaterial({ color: 0x6d675e, roughness: 1, flatShading: true });
const boltGeo = new THREE.BoxGeometry(0.18, 0.18, 2.4);
const boltMat = new THREE.MeshBasicMaterial({ color: 0xd9894a });
const missileMat = new THREE.MeshStandardMaterial({ color: 0x8d877c, metalness: 0.55, roughness: 0.4 });

function puff(pos, opt) {
  if (sprites.length > 72) return;
  const mat = new THREE.SpriteMaterial({
    map: glowTex,
    color: opt.color,
    transparent: true,
    depthWrite: false,
    opacity: opt.opacity ?? 0.75,
    blending: THREE.NormalBlending,
  });
  const s = new THREE.Sprite(mat);
  s.position.copy(pos);
  s.scale.setScalar(opt.size);
  scene.add(s);
  sprites.push({ s, mat, v: opt.v, life: opt.life, age: 0, grow: opt.grow || 0, size: opt.size });
}
function chuck(pos, n) {
  for (let i = 0; i < n; i++) {
    if (debris.length > 30) return;
    const m = new THREE.Mesh(debGeo, debMat);
    m.scale.setScalar(0.28 + Math.random() * 0.75);
    m.position.copy(pos);
    scene.add(m);
    debris.push({
      m,
      v: new THREE.Vector3((Math.random() - 0.5) * 16, 5 + Math.random() * 12, (Math.random() - 0.5) * 16),
      spin: new THREE.Vector3(Math.random() * 3, Math.random() * 3, Math.random()),
      life: 1.5 + Math.random() * 0.6,
      age: 0,
    });
  }
}
function explode(pos, scale) {
  for (let i = 0; i < 10; i++) {
    const amber = i < 4;
    puff(pos.clone(), {
      color: amber ? 0xc47a3a : 0x5c5148,
      size: (1.6 + Math.random() * 2.2) * scale,
      life: 0.4 + Math.random() * 0.45,
      grow: 6.5 * scale,
      opacity: amber ? 0.72 : 0.5,
      v: new THREE.Vector3((Math.random() - 0.5) * 12, 2 + Math.random() * 8, (Math.random() - 0.5) * 12).multiplyScalar(scale),
    });
  }
  chuck(pos, 6);
}
function updateEffects(dt) {
  for (let i = sprites.length - 1; i >= 0; i--) {
    const p = sprites[i];
    p.age += dt;
    if (p.age >= p.life) {
      scene.remove(p.s);
      p.mat.dispose();
      sprites.splice(i, 1);
      continue;
    }
    p.s.position.addScaledVector(p.v, dt);
    const k = 1 - p.age / p.life;
    p.s.scale.setScalar(p.size + p.grow * (p.age / p.life));
    p.mat.opacity = 0.75 * k;
  }
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.age += dt;
    if (d.age >= d.life) {
      scene.remove(d.m);
      debris.splice(i, 1);
      continue;
    }
    d.v.y -= 16 * dt;
    d.m.position.addScaledVector(d.v, dt);
    d.m.rotation.x += d.spin.x * dt;
    d.m.rotation.y += d.spin.y * dt;
  }
}

let jetTemplate = null;
function buildProxy(dark) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: dark ? 0x6a645c : 0xc8c2b6,
    metalness: 0.6,
    roughness: 0.38,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 7.1, 12), mat);
  body.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.05, 12), mat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -4.45;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.12, 1.7), mat);
  wing.position.set(0, -0.05, 0.15);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.1, 1.05), mat);
  tail.position.set(0, 0.05, 3.05);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.25, 1.05), mat);
  fin.position.set(0, 0.7, 3.15);
  g.add(body, nose, wing, tail, fin);
  return g;
}
function cloneTemplate(dark) {
  const model = jetTemplate.clone(true);
  if (dark) {
    model.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const list = [].concat(o.material).map((m) => {
        const c = m.clone();
        if (c.color) c.color.multiplyScalar(0.62);
        if (c.emissive) c.emissive.multiplyScalar(0.4);
        c.userData.owned = true;
        return c;
      });
      o.material = Array.isArray(o.material) ? list : list[0];
    });
  }
  return model;
}
function makeVisual(dark) {
  const g = new THREE.Group();
  g.add(jetTemplate ? cloneTemplate(dark) : buildProxy(dark));
  const glowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xd9894a,
    transparent: true,
    depthWrite: false,
    opacity: 0.8,
  });
  glowMat.userData.owned = true;
  const glow = new THREE.Sprite(glowMat);
  glow.position.set(0, 0.1, 5.4);
  glow.scale.set(1.8, 1.8, 1);
  g.add(glow);
  return g;
}
const playerRig = new THREE.Group();
playerRig.add(makeVisual(false));
scene.add(playerRig);
let visualRoll = 0;
let visualPitch = 0;
let prevX = 0;
let prevY = 22;

function mountTemplate() {
  while (playerRig.children.length) playerRig.remove(playerRig.children[0]);
  playerRig.add(makeVisual(false));
  for (const o of objects) {
    if (o.kind === 'jet') {
      while (o.rig.children.length) o.rig.remove(o.rig.children[0]);
      o.rig.add(makeVisual(true));
    }
  }
}
new GLTFLoader().load('models/f35.glb', (gl) => {
  const m = gl.scene;
  const bb = new THREE.Box3().setFromObject(m);
  const sz = bb.getSize(new THREE.Vector3());
  const ct = bb.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  m.position.sub(ct);
  wrap.add(m);
  const ax = sz.x > sz.z ? 'x' : 'z';
  const L = Math.max(sz.x, sz.z);
  wrap.scale.setScalar(12.5 / L);
  wrap.rotation.y = ax === 'x' ? Math.PI / 2 : 0;
  m.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    o.receiveShadow = true;
    const mt = o.material;
    if (mt && mt.isMeshStandardMaterial) {
      mt.envMapIntensity = 0.55;
      mt.roughness = Math.max(mt.roughness ?? 0.45, 0.36);
      mt.metalness = Math.min(mt.metalness ?? 0.4, 0.72);
    }
  });
  jetTemplate = wrap;
  mountTemplate();
  window.__GRAZE.jet = 'ok';
}, undefined, () => { window.__GRAZE.jet = 'fail'; });

function buildMissile() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.3, 8), missileMat);
  body.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 8), missileMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 2.0;
  g.add(body, nose);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xc47a3a, transparent: true, depthWrite: false, opacity: 0.8,
  }));
  glow.position.z = -1.8;
  glow.scale.set(1.3, 1.3, 1);
  g.add(glow);
  return g;
}

function spawnTooth(s, side, guide) {
  const face = side * 9;
  const o = {
    id: ++nextId, kind: 'tooth', side, face, s, len: 18,
    y0: 0, y1: 44, alive: true, grazed: false, guide: !!guide,
    x: face + side * 4.2, y: 10, vs: 0, vx: 0, r: 0, graze: GRAZE_OUTER,
  };
  o.rig = new THREE.Group();
  const rock = new THREE.Mesh(rockGeo, rockMat);
  rock.scale.set(4.2, 10, 5.5);
  o.rig.add(rock);
  scene.add(o.rig);
  objects.push(o);
  return o;
}
function spawnJet(s, x, y, opt) {
  const o = {
    id: ++nextId, kind: 'jet', s, x, y,
    vs: opt.vs ?? -30, vx: opt.vx ?? 0,
    r: opt.r ?? 3.15, graze: opt.graze ?? 9.4,
    alive: true, grazed: false, guide: !!opt.guide, scenic: !!opt.scenic,
  };
  o.rig = new THREE.Group();
  o.rig.add(makeVisual(true));
  scene.add(o.rig);
  objects.push(o);
  return o;
}
function spawnMissile(s) {
  const side = hash(Math.floor(s), 8) > 0.5 ? 1 : -1;
  const o = {
    id: ++nextId, kind: 'missile',
    s: s + 30,
    x: side * (11 + hash(s, 9) * 7),
    y: 14 + hash(s, 10) * 12,
    vs: -52, vx: 0, r: 1.8, graze: 7.6,
    alive: true, grazed: false, guide: false, scenic: false,
  };
  o.rig = buildMissile();
  scene.add(o.rig);
  objects.push(o);
  return o;
}
function spawnBuoy(s) {
  const side = hash(Math.floor(s), 11) > 0.5 ? 1 : -1;
  const o = {
    id: ++nextId, kind: 'buoy',
    s, x: side * (12 + hash(s, 12) * 6), y: 7,
    vs: 0, vx: 0, r: 2.5, graze: 8.6,
    alive: true, grazed: false, guide: false, scenic: false,
  };
  o.rig = new THREE.Group();
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.8, 14, 8),
    new THREE.MeshStandardMaterial({ color: 0xb08960, roughness: 0.8 })
  );
  mast.position.y = 0;
  o.rig.add(mast);
  scene.add(o.rig);
  objects.push(o);
  return o;
}
function releaseOwned(root) {
  if (!root) return;
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const list = [].concat(o.material);
    for (const m of list) {
      if (m && m.userData && m.userData.owned) m.dispose();
    }
  });
}
function clearObjects() {
  for (const o of objects) {
    releaseOwned(o.rig);
    scene.remove(o.rig);
  }
  objects.length = 0;
}
function clearEffects() {
  for (const b of bolts) scene.remove(b.mesh);
  bolts.length = 0;
  for (const p of sprites) { scene.remove(p.s); p.mat.dispose(); }
  sprites.length = 0;
  for (const d of debris) scene.remove(d.m);
  debris.length = 0;
}

const cityN = 380;
const cityGeo = new THREE.BufferGeometry();
const cityPos = new Float32Array(cityN * 3);
const cityCol = new Float32Array(cityN * 3);
for (let i = 0; i < cityN; i++) {
  const amber = i % 5 !== 0;
  cityCol[i * 3] = amber ? 0.85 : 0.45;
  cityCol[i * 3 + 1] = amber ? 0.58 : 0.72;
  cityCol[i * 3 + 2] = amber ? 0.28 : 0.62;
}
cityGeo.setAttribute('position', new THREE.BufferAttribute(cityPos, 3));
cityGeo.setAttribute('color', new THREE.BufferAttribute(cityCol, 3));
const cityMat = new THREE.PointsMaterial({
  size: 28, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true,
});
const city = new THREE.Points(cityGeo, cityMat);
city.frustumCulled = false;
scene.add(city);
const windows = [];
for (let i = 0; i < 36; i++) {
  const mat = new THREE.SpriteMaterial({
    map: glowTex,
    color: i % 5 === 0 ? 0x8ec9c2 : 0xe2b56a,
    transparent: true,
    depthWrite: false,
    opacity: 0,
  });
  const s = new THREE.Sprite(mat);
    s.scale.set(1.7, 1.15, 1);
  s.frustumCulled = false;
  scene.add(s);
  windows.push(s);
}
function layoutWindows() {
  const show = look > 0.48;
  for (let i = 0; i < windows.length; i++) {
    const s = windows[i];
    s.material.opacity = show ? 0.82 : 0;
    if (!show) continue;
    const distS = 24 + (i * 19) % 380;
    const side = i % 2 ? 1 : -1;
    const ss = player.s + distS;
    s.position.set(side * (visualWidth(ss) + 0.8), 8 + (i % 6) * 8, -ss);
  }
}
let cityTick = 0;
function layoutCity() {
  for (let i = 0; i < cityN; i++) {
    const s = player.s + 24 + hash(i, 21) * 760;
    const side = (i % 2) ? 1 : -1;
    const w = visualWidth(s);
    cityPos[i * 3] = side * (w + 1.5 + hash(i, 22) * 14);
    cityPos[i * 3 + 1] = 5 + hash(i, 23) * (10 + look * 58);
    cityPos[i * 3 + 2] = -s;
  }
  cityGeo.attributes.position.needsUpdate = true;
}

const rainN = 320;
const rainGeo = new THREE.BufferGeometry();
const rainPos = new Float32Array(rainN * 3);
for (let i = 0; i < rainN; i++) {
  rainPos[i * 3] = (Math.random() - 0.5) * 80;
  rainPos[i * 3 + 1] = Math.random() * 50;
  rainPos[i * 3 + 2] = -Math.random() * 90;
}
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.PointsMaterial({
  color: 0x8aa0b4, size: 2.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false,
});
const rain = new THREE.Points(rainGeo, rainMat);
rain.frustumCulled = false;
scene.add(rain);

const clouds = [];
for (let i = 0; i < 5; i++) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 70),
    new THREE.MeshBasicMaterial({ color: 0x1a2433, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
  );
  m.position.y = 64 + i * 8;
  scene.add(m);
  clouds.push(m);
}

const islandGeo = new THREE.IcosahedronGeometry(1, 0);
const islandMat = new THREE.MeshStandardMaterial({ color: 0x6e7a68, roughness: 1, flatShading: true });
const islands = [];
const islandSpots = [[102, 70, 14], [-118, 160, 18], [130, 300, 16], [-100, 430, 12], [110, 560, 15]];
for (const [x, s, sc] of islandSpots) {
  const m = new THREE.Mesh(islandGeo, islandMat);
  m.scale.set(sc, sc * 0.45, sc);
  m.userData = { x, s, base: s, sc };
  scene.add(m);
  islands.push(m);
}

function worldOf(o) {
  return new THREE.Vector3(o.x, o.y, -o.s);
}
function killObject(o, fromShot, lost) {
  if (!o.alive || o.scenic) return;
  o.alive = false;
  explode(worldOf(o), o.kind === 'missile' ? 0.75 : 1.05);
  if (fromShot) {
    shotKills++;
    const word = (o.kind === 'jet' || o.kind === 'missile') ? 'SPLASH' : 'BREACH';
    showCall(word + '  -' + (lost || 0));
    sfxBoom(0.65);
    if (guideStep === 'fire') {
      guideStep = 'ghost';
      setGuide();
    }
  }
}
function shoot() {
  if (mode !== 'run' || finished) return;
  const mesh = new THREE.Mesh(boltGeo, boltMat);
  bolts.push({ x: player.x, y: player.y, s: player.s + 8, life: 1.2, mesh, penalized: true });
  scene.add(mesh);
  const before = speed;
  speed = clamp(speed - 4.5, MIN, MAX);
  const lost = Math.round((before - speed) * DISP);
  mesh.userData = { lost };
  sfxShot();
  fireBtn.classList.add('hot');
}
function offerGraze(clearance, outer, id) {
  if (grazed.has(id)) return;
  const t = 1 - clearance / outer;
  if (t <= 0) return;
  if (!pending || t > pending.t) pending = { t: clamp(t, 0, 1), id };
}
function resolveFrame(dt) {
  if (hitQueued) {
    pending = null;
    if (hitCd <= 0) {
      hitCd = 0.5;
      hull -= 1;
      hits += 1;
      const before = speed;
      speed = clamp(speed - 18, MIN, MAX);
      const lost = Math.round((before - speed) * DISP);
      showCall('HULL HIT  -' + lost);
      shake = 0.22;
      hurt = 0.32;
      sfxHit();
      if (hull <= 0) finishRun('down');
    }
  } else if (pending) {
    const t = pending.t;
    grazed.add(pending.id);
    const now = runT;
    if (now - lastGrazeAt < 3.6) streak += 1;
    else streak = 1;
    lastGrazeAt = now;
    if (streak > bestStreak) bestStreak = streak;
    const mul = 1 + Math.min(Math.max(streak - 1, 0), 5) * 0.12;
    const inc = (6 + t * 28) * mul;
    const before = speed;
    speed = clamp(speed + inc, MIN, MAX);
    const gained = Math.round((speed - before) * DISP);
    const word = t > 0.72 ? 'RAZOR' : t > 0.4 ? 'CLOSE' : 'NEAR MISS';
    showRate(word, gained, streak);
    grazeCount += 1;
    sfxGraze(t);
    if (guideStep === 'graze') {
      guideStep = 'fire';
      setGuide();
      ensureGuideDrone();
    }
  }
  pending = null;
  hitQueued = false;
  if (dt) { /* kept so the signature matches the frame */ }
}

function substep(h) {
  player.s += speed * h;
  for (const o of objects) {
    if (!o.alive) continue;
    if (o.kind === 'missile') {
      o.x += (player.x - o.x) * 0.65 * h;
      o.y += (player.y - o.y) * 0.35 * h;
    }
    o.s += o.vs * h;
    o.x += o.vx * h;
  }
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i];
    b.s += (speed + 300) * h;
    b.life -= h;
    let spent = b.life <= 0;
    let connected = false;
    if (!spent) {
      for (const o of objects) {
        if (!o.alive || o.scenic) continue;
        let hit = false;
        if (o.kind === 'tooth') {
          const clearance = o.side > 0 ? o.face - b.x : b.x - o.face;
          hit = clearance < 0.2 && Math.abs(b.s - o.s) < o.len && b.y > o.y0 && b.y < o.y1;
        } else {
          hit = Math.hypot(b.x - o.x, b.y - o.y, b.s - o.s) < o.r + 1.3;
        }
        if (hit) {
          killObject(o, true, b.mesh.userData.lost);
          spent = true;
          connected = true;
          break;
        }
      }
    }
    if (!spent && b.y < 3.15) {
      explode(new THREE.Vector3(b.x, 1.2, -b.s), 0.7);
      showCall('BREACH  -' + (b.mesh.userData.lost || 0));
      sfxBoom(0.45);
      spent = true;
      connected = true;
    }
    if (!spent) {
      const hw = sampleSeg(b.s).w;
      if (Math.abs(b.x) > hw - 0.4) {
        explode(new THREE.Vector3(b.x, b.y, -b.s), 0.85);
        showCall('BREACH  -' + (b.mesh.userData.lost || 0));
        grazed.add('wall:' + Math.floor(b.s / 40) + ':' + (b.x > 0 ? 1 : -1));
        sfxBoom(0.55);
        spent = true;
        connected = true;
      }
    }
    if (spent) {
      if (!connected && b.life <= 0) showCall('GUNS  -' + (b.mesh.userData.lost || 0));
      scene.remove(b.mesh);
      bolts.splice(i, 1);
    }
  }
  for (const o of objects) {
    if (!o.alive || o.scenic) continue;
    if (o.kind === 'tooth') {
      if (Math.abs(player.s - o.s) > o.len) continue;
      if (player.y < o.y0 - 1 || player.y > o.y1 + 2) continue;
      const clearance = o.side > 0 ? o.face - player.x : player.x - o.face;
      if (clearance < 1.25) {
        killObject(o, false);
        hitQueued = true;
      } else if (clearance < GRAZE_OUTER) {
        offerGraze(clearance, GRAZE_OUTER, 'obj:' + o.id);
      }
    } else {
      const d = Math.hypot(player.x - o.x, player.y - o.y, player.s - o.s);
      if (d < o.r) {
        killObject(o, false);
        hitQueued = true;
      } else if (d < o.graze) {
        offerGraze(d - o.r, o.graze - o.r, 'obj:' + o.id);
      }
    }
  }
  const hw = sampleSeg(player.s).w;
  const wallClear = hw - Math.abs(player.x);
  if (wallClear < 1.15) hitQueued = true;
  else if (wallClear < 6.5) offerGraze(wallClear, 6.5, 'wall:' + Math.floor(player.s / 40) + ':' + (player.x >= 0 ? 1 : -1));
  if (player.y < 3.15) hitQueued = true;
  else if (player.y < 8.3) offerGraze(player.y - 3.15, 5.15, 'ground:' + Math.floor(player.s / 36));
}

function ensureGuideTooth() {
  if (guideStep !== 'graze') return;
  const live = objects.some((o) => o.guide && o.kind === 'tooth' && o.alive && o.s + o.len > player.s - 8);
  if (!live) spawnTooth(player.s + 200, 1, true);
}
function ensureGuideDrone() {
  if (guideStep !== 'fire') return;
  const live = objects.some((o) => o.guide && o.kind === 'jet' && o.alive && o.s > player.s - 6);
  if (!live) {
    const vs = Math.max(26, speed * 0.62);
    spawnJet(player.s + 220, player.x, player.y, { vs, guide: true, r: 3.5, graze: 8.2 });
  }
}
function updateSpawns() {
  if (guideStep) return;
  const horizon = player.s + 460;
  while (spawnCursor < horizon) {
    if (scriptTeeth > 0) {
      toothSide *= -1;
      spawnTooth(spawnCursor, toothSide, false);
      scriptTeeth -= 1;
      spawnCursor += 125;
      continue;
    }
    const h = hash(Math.floor(spawnCursor), 5);
    if (h < 0.4) spawnTooth(spawnCursor, h < 0.2 ? 1 : -1, false);
    else if (h < 0.62) {
      spawnJet(spawnCursor, (hash(spawnCursor, 2) - 0.5) * 18, 16 + hash(spawnCursor, 3) * 12, { vs: -34 - hash(spawnCursor, 4) * 24 });
    } else if (h < 0.82) spawnMissile(spawnCursor);
    else spawnBuoy(spawnCursor);
    spawnCursor += 108 + hash(spawnCursor, 6) * 60;
  }
}
function onGuideCleared() {
  spawnCursor = player.s + 140;
  scriptTeeth = 4;
  toothSide = -1;
}

let rateUntil = 0;
let callUntil = 0;
let goalUntil = 0;
let lastWord = '';
let lastBoost = 0;
const rateEl = $('rate');
const callEl = $('call');
const goalEl = $('goalrun');
const fireBtn = $('fire');
function showRate(word, gained, streakN) {
  lastWord = word;
  lastBoost = gained;
  $('rate-word').textContent = word;
  $('rate-boost').textContent = (gained >= 0 ? '+' : '') + gained;
  $('rate-streak').textContent = streakN >= 2 ? 'STREAK ' + streakN : '';
  rateEl.className = 'on ' + (word === 'RAZOR' ? 'razor' : word === 'CLOSE' ? 'close' : 'near');
  rateUntil = performance.now() + 1400;
  const speedEl = $('speed');
  speedEl.classList.remove('pop');
  void speedEl.offsetWidth;
  speedEl.classList.add('pop');
}
function showCall(text) {
  callEl.textContent = text;
  callEl.classList.add('on');
  callUntil = performance.now() + 800;
}
function setGuide() {
  const card = $('guide');
  if (!guideStep || mode !== 'run') {
    card.classList.remove('on');
    return;
  }
  const show = runT > 1.05 || guideStep !== 'steer';
  const copy = GUIDE_COPY[guideStep];
  $('guide-k').textContent = copy[0];
  $('guide-p').textContent = copy[1];
  card.dataset.step = guideStep;
  card.classList.toggle('on', show);
}
function guideDoneStored() {
  try { return localStorage.getItem('graze5-guide') === 'done'; } catch (e) { return false; }
}
function completeGuide() {
  guideStep = null;
  try { localStorage.setItem('graze5-guide', 'done'); } catch (e) {}
  setGuide();
  onGuideCleared();
}
function cleanSamples(list) {
  const out = [];
  if (!Array.isArray(list)) return out;
  for (let i = 0; i < list.length && out.length < 800; i++) {
    const p = list[i];
    if (!p) continue;
    const s = +p.s, x = +p.x, y = +p.y;
    if (!Number.isFinite(s) || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    const prev = out[out.length - 1];
    if (prev && s < prev.s) continue;
    if (prev && s - prev.s < 8) continue;
    out.push({ s, x: Math.max(-120, Math.min(120, x)), y: Math.max(0, Math.min(80, y)) });
  }
  return out;
}
function loadBest() {
  try {
    const raw = localStorage.getItem('graze5-best');
    if (!raw) return null;
    const data = JSON.parse(raw);
    const samples = cleanSamples(data && data.samples);
    if (samples.length < 2) return null;
    return { top: +data.top || 0, avg: +data.avg || 0, dist: +data.dist || 0, samples };
  } catch (e) { return null; }
}
function saveBest(mine) {
  const packed = {
    top: mine.top,
    avg: mine.avg,
    dist: mine.dist,
    samples: cleanSamples(mine.samples).map((p) => ({ s: Math.round(p.s), x: +p.x.toFixed(2), y: +p.y.toFixed(2) })),
  };
  try { localStorage.setItem('graze5-best', JSON.stringify(packed)); } catch (e) {}
}
function paintMenuBest() {
  const best = loadBest();
  const el = $('menu-best');
  if (!best) { el.textContent = ''; return; }
  el.textContent = 'BEST  ' + Math.round(best.avg * DISP) + ' AVG  ·  ' + Math.round(best.top * DISP) + ' TOP  ·  ' + (best.dist / 1000).toFixed(1) + ' KM';
}
function finishRun(why) {
  if (finished) return;
  finished = true;
  mode = 'end';
  document.body.dataset.mode = 'end';
  if (player.s - lastSampleS > 1) samples.push({ s: player.s, x: player.x, y: player.y });
  const avg = avgAcc / Math.max(runT, 0.001);
  const mine = { top: topSpeed, avg, dist: player.s, samples };
  let note = 'PATH SAVED';
  if (raced && mine.avg > raced.avg + 0.35) note = 'NEW BEST PATH';
  else if (raced) note = 'GHOST STANDS';
  const better = !raced || mine.avg > raced.avg + 0.35 || (Math.abs(mine.avg - raced.avg) <= 0.35 && mine.dist > raced.dist + 40);
  if (better) saveBest(mine);
  $('end-kicker').textContent = why === 'course' ? 'RUN COMPLETE' : 'JET DOWN';
  $('end-note').textContent = note;
  $('end-top').textContent = String(Math.round(topSpeed * DISP));
  $('end-avg').textContent = String(Math.round(avg * DISP));
  $('end-dist').textContent = (player.s / 1000).toFixed(1) + ' KM';
  $('end-sub').textContent = fmtTime(runT) + '   ·   ' + grazeCount + ' GRAZES   ·   STREAK ' + bestStreak;
  stopEngine();
  paintMenuBest();
}
let startLock = 0;
function startRun() {
  const now = performance.now();
  if (now - startLock < 350) return;
  startLock = now;
  mode = 'run';
  finished = false;
  player.x = 0;
  player.y = 22;
  player.s = 0;
  aimX = 0;
  aimY = 22;
  finger = null;
  tracking = false;
  steer = null;
  steerTouch = null;
  prevX = 0;
  prevY = 22;
  speed = MIN;
  look = 0;
  norm = 0;
  hull = HULL_MAX;
  streak = 0;
  bestStreak = 0;
  grazeCount = 0;
  lastGrazeAt = -10;
  shotKills = 0;
  hits = 0;
  runT = 0;
  avgAcc = 0;
  topSpeed = MIN;
  hitCd = 0;
  dragPx = 0;
  shake = 0;
  hurt = 0;
  firing = false;
  fireHold = 0;
  scriptTeeth = 0;
  samples = [{ s: 0, x: 0, y: 22 }];
  lastSampleS = 0;
  frozen.clear();
  grazed.clear();
  clearObjects();
  clearEffects();
  pending = null;
  hitQueued = false;
  ghostDrawCount = 0;
  raced = loadBest();
  ghost = raced;
  const repeat = guideDoneStored();
  guideStep = repeat ? null : 'steer';
  spawnCursor = repeat ? 150 : 1e9;
  document.body.dataset.mode = 'run';
  setGuide();
  goalEl.classList.add('on');
  goalUntil = performance.now() + 3400;
  rateEl.className = '';
  callEl.classList.remove('on');
  updateHull();
  $('streak').textContent = '';
  $('ghostchip').classList.toggle('on', !!(ghost && ghost.samples && ghost.samples.length > 2));
  ensureAudio();
  startEngine();
  spawnJet(78, -28, 18, { vs: -78, scenic: true });
  camLag.set(0, 34, 54);
  cam.position.set(0, 34, 54);
  cam.lookAt(0, 14, -70);
  cam.updateProjectionMatrix();
}
function updateHull() {
  const pips = $('hull').children;
  for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('off', i >= hull);
}

const ghostCoreGeo = new THREE.BufferGeometry();
const ghostGlowGeo = new THREE.BufferGeometry();
const GMAX = 90;
function ribbonGeo(geo) {
  const pos = new Float32Array(GMAX * 2 * 3);
  const idx = [];
  for (let i = 0; i < GMAX - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.setDrawRange(0, 0);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000);
}
ribbonGeo(ghostCoreGeo);
ribbonGeo(ghostGlowGeo);
const ghostCore = new THREE.Mesh(ghostCoreGeo, new THREE.MeshBasicMaterial({
  color: 0xe7c27a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide,
}));
const ghostGlow = new THREE.Mesh(ghostGlowGeo, new THREE.MeshBasicMaterial({
  color: 0xc9844a, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide,
}));
ghostCore.frustumCulled = false;
ghostGlow.frustumCulled = false;
ghostCore.renderOrder = 2;
ghostGlow.renderOrder = 1;
scene.add(ghostGlow, ghostCore);
const ghostBeads = [];
for (let i = 0; i < 16; i++) {
  const mat = new THREE.SpriteMaterial({
    map: glowTex, color: 0xe7c27a, transparent: true, depthWrite: false, opacity: 0,
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(4.2, 4.2, 1);
  s.frustumCulled = false;
  s.renderOrder = 3;
  scene.add(s);
  ghostBeads.push(s);
}
function writeRibbon(mesh, pts, width) {
  const geo = mesh.geometry;
  const attr = geo.attributes.position;
  const arr = attr.array;
  const n = Math.min(pts.length, GMAX);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const y = 6.2;
    const z = -p.s;
    arr[i * 6] = p.x - width;
    arr[i * 6 + 1] = y;
    arr[i * 6 + 2] = z;
    arr[i * 6 + 3] = p.x + width;
    arr[i * 6 + 4] = y;
    arr[i * 6 + 5] = z;
  }
  attr.needsUpdate = true;
  geo.setDrawRange(0, Math.max(0, (n - 1) * 6));
}
function updateGhost() {
  ghostDrawCount = 0;
  const show = mode === 'run' && ghost && ghost.samples && ghost.samples.length > 2;
  ghostCore.visible = !!show;
  ghostGlow.visible = !!show;
  $('ghostchip').classList.toggle('on', !!show);
  if (!show) {
    for (const bead of ghostBeads) bead.material.opacity = 0;
    return;
  }
  const pts = [];
  for (const p of ghost.samples) {
    if (p.s < player.s - 40) continue;
    if (p.s > player.s + 640) break;
    pts.push(p);
  }
  if (pts.length < 2) {
    ghostCore.visible = false;
    ghostGlow.visible = false;
    $('ghostchip').classList.remove('on');
    for (const bead of ghostBeads) bead.material.opacity = 0;
    return;
  }
  ghostDrawCount = pts.length;
  writeRibbon(ghostCore, pts, 3.2);
  writeRibbon(ghostGlow, pts, 8);
  for (let i = 0; i < ghostBeads.length; i++) {
    const bead = ghostBeads[i];
    const p = pts[Math.min(pts.length - 1, i + 1)];
    if (!p || p.s < player.s) {
      bead.material.opacity = 0;
      continue;
    }
    bead.position.set(p.x, 18, -p.s);
    bead.material.opacity = 0.85;
  }
}

let AC = null;
let eng = null;
function ensureAudio() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  if (!AC) {
    try { AC = new Ctor(); } catch (e) { return; }
  }
  if (AC.state === 'suspended') AC.resume();
}
function noiseBuf() {
  const n = Math.floor(AC.sampleRate * 1.2);
  const buf = AC.createBuffer(1, n, AC.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    b = b * 0.96 + w * 0.04;
    d[i] = b * 3.2;
  }
  return buf;
}
function envGain(peak, dur, attack) {
  const t = AC.currentTime;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  return g;
}
function sfxShot() {
  if (!AC) return;
  const t = AC.currentTime;
  const src = AC.createBufferSource();
  src.buffer = noiseBuf();
  const f = AC.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(900, t);
  f.frequency.exponentialRampToValueAtTime(180, t + 0.12);
  const g = envGain(0.05, 0.14, 0.01);
  src.connect(f).connect(g).connect(AC.destination);
  src.start(t);
  src.stop(t + 0.16);
}
function sfxBoom(scale) {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(90, t);
  o.frequency.exponentialRampToValueAtTime(38, t + 0.35);
  const g = envGain(0.07 * scale, 0.4, 0.02);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.42);
  const src = AC.createBufferSource();
  src.buffer = noiseBuf();
  const f = AC.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(240, t);
  const g2 = envGain(0.05 * scale, 0.36, 0.02);
  src.connect(f).connect(g2).connect(AC.destination);
  src.start(t);
  src.stop(t + 0.4);
}
function sfxHit() { sfxBoom(0.8); }
function sfxGraze(tcloseness) {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = 'sine';
  const f0 = 240 + tcloseness * 280;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f0 * 1.35, t + 0.12);
  const g = envGain(0.035 + tcloseness * 0.03, 0.16, 0.012);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.18);
}
function startEngine() {
  ensureAudio();
  if (!AC) return;
  if (!eng) {
    const src = AC.createBufferSource();
    src.buffer = noiseBuf();
    src.loop = true;
    const f = AC.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 180;
    const o = AC.createOscillator();
    o.type = 'sine';
    o.frequency.value = 70;
    const g = AC.createGain();
    g.gain.value = 0.0001;
    src.connect(f).connect(g);
    o.connect(g);
    g.connect(AC.destination);
    src.start();
    o.start();
    eng = { src, o, f, g };
  }
  eng.g.gain.setTargetAtTime(0.04, AC.currentTime, 0.06);
}
function stopEngine() {
  if (!AC || !eng) return;
  eng.g.gain.setTargetAtTime(0.0001, AC.currentTime, 0.1);
}
function updateEngine() {
  if (!AC || !eng || mode !== 'run') return;
  const t = AC.currentTime;
  eng.o.frequency.setTargetAtTime(58 + speed * 0.62, t, 0.05);
  eng.f.frequency.setTargetAtTime(150 + norm * 420, t, 0.08);
  eng.g.gain.setTargetAtTime(0.028 + norm * 0.04, t, 0.08);
}

function applyLook(dt) {
  norm = clamp((speed - MIN) / (MAX - MIN), 0, 1);
  const target = smoothstep(0.2, 0.75, norm);
  const k = 1 - Math.exp(-dt / 0.22);
  look += (target - look) * k;
  const top = new THREE.Color();
  const hor = new THREE.Color();
  top.setRGB(0.34 + (0.05 - 0.34) * look, 0.56 + (0.07 - 0.56) * look, 0.7 + (0.14 - 0.7) * look);
  hor.setRGB(0.9 + (0.16 - 0.9) * look, 0.7 + (0.12 - 0.7) * look, 0.52 + (0.16 - 0.52) * look);
  skyMat.uniforms.uTop.value.copy(top);
  skyMat.uniforms.uHor.value.copy(hor);
  skyMat.uniforms.uLook.value = look;
  scene.fog.color.copy(hor);
  scene.background = hor;
  scene.fog.near = 86 - look * 46;
  scene.fog.far = 860 - look * 600;
  hemi.intensity = 1.18 - look * 0.95;
  sun.intensity = 1.32 - look * 1.18;
  hemi.color.setRGB(0.78 - look * 0.45, 0.84 - look * 0.5, 0.9 - look * 0.4);
  sun.color.setRGB(1, 0.84 - look * 0.34, 0.64 - look * 0.3);
  fill.intensity = 0.26 + look * 0.12;
}
function placeRig(o) {
  o.rig.position.set(o.x, o.kind === 'tooth' ? 12 : o.y, -o.s);
  if (o.kind === 'jet') o.rig.rotation.y = o.vs >= 0 ? 0 : Math.PI;
  if (o.kind === 'missile') o.rig.rotation.y = Math.PI;
  if (o.kind === 'buoy') o.rig.position.y = 7;
}
function updateCamera(dt) {
  const wantFov = 46 + norm * 32;
  cam.fov += (wantFov - cam.fov) * (1 - Math.exp(-dt * 5));
  cam.updateProjectionMatrix();
  // Stay on the lane center. Following the jet's x/y pulled it back to the middle of the screen.
  const chaseZ = -player.s + 54;
  const lag = 1 - Math.exp(-dt * 8);
  camLag.z += (chaseZ - camLag.z) * lag;
  cam.position.set(0, 34, camLag.z);
  if (shake > 0) {
    cam.position.x += (Math.random() - 0.5) * shake;
    cam.position.y += (Math.random() - 0.5) * shake * 0.65;
    shake = Math.max(0, shake - dt * 0.85);
  }
  cam.lookAt(0, 14, -player.s - 70);
  sky.position.copy(cam.position);
}
function aimAtScreen(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || window.innerWidth;
  const h = rect.height || window.innerHeight;
  const nx = ((clientX - rect.left) / w) * 2 - 1;
  const ny = -((clientY - rect.top) / h) * 2 + 1;
  _rayN.set(nx, ny, -1).unproject(cam);
  _rayF.set(nx, ny, 1).unproject(cam);
  const dz = _rayF.z - _rayN.z;
  if (Math.abs(dz) < 1e-5) return;
  const t = (-player.s - _rayN.z) / dz;
  const x = _rayN.x + (_rayF.x - _rayN.x) * t;
  const y = _rayN.y + (_rayF.y - _rayN.y) * t;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  aimX = clamp(x, -180, 180);
  aimY = clamp(y, -80, 160);
}
function aimFromFinger() {
  if (!finger || !tracking) return;
  aimAtScreen(aimSx, aimSy);
}
function updateWorldDress(dt, ps) {
  water.position.z = -ps;
  waterUniforms.uTime.value = performance.now() * 0.001;
  const waterFade = 1 - smoothstep(0.42, 0.86, look);
  water.visible = waterFade > 0.04;
  waterUniforms.uOp.value = 0.2 + waterFade * 0.76;
  waterMat.depthWrite = waterFade > 0.55;
  for (const m of islands) {
    if (mode === 'run' && look < 0.45 && m.userData.s < player.s - 50) m.userData.s += 700;
    m.position.set(m.userData.x, 2.2, -m.userData.s);
    m.visible = look < 0.55;
  }
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    c.position.set((i - 2) * 40, 70 + look * 18, -ps - 80 - i * 70);
    c.lookAt(cam.position);
    c.material.opacity = smoothstep(0.25, 0.7, look) * 0.45;
    c.visible = look > 0.2;
  }
  rain.position.copy(cam.position);
  const rp = rainGeo.attributes.position;
  const arr = rp.array;
  for (let i = 0; i < rainN; i++) {
    arr[i * 3 + 1] -= dt * 28;
    arr[i * 3 + 2] += dt * (16 + norm * 90);
    if (arr[i * 3 + 1] < -6 || arr[i * 3 + 2] > 10) {
      arr[i * 3] = (Math.random() - 0.5) * 70;
      arr[i * 3 + 1] = 10 + Math.random() * 36;
      arr[i * 3 + 2] = -20 - Math.random() * 80;
    }
  }
  rp.needsUpdate = true;
  rainMat.opacity = smoothstep(0.38, 0.75, look) * 0.45;
  cityTick -= dt;
  if (cityTick <= 0) {
    cityTick = 0.25;
    layoutCity();
  }
  cityMat.opacity = smoothstep(0.48, 0.72, look) * 0.95;
  layoutWindows();
  const streaks = $('streaks');
  streaks.style.opacity = String(0.03 + norm * 0.78);
  streaks.style.backgroundPositionY = (performance.now() * (0.04 + norm * 0.28)) + 'px';
  $('hurt').style.opacity = String(hurt);
  hurt = Math.max(0, hurt - dt * 1.05);
}
function updateHUD() {
  const now = performance.now();
  $('speed').textContent = String(Math.round(speed * DISP));
  $('dist').textContent = (player.s / 1000).toFixed(1) + ' KM';
  $('clock').textContent = fmtTime(runT);
  $('streak').textContent = streak >= 2 ? 'STREAK ' + streak : '';
  updateHull();
  if (now > rateUntil) rateEl.classList.remove('on');
  if (now > callUntil) callEl.classList.remove('on');
  if (now > goalUntil) goalEl.classList.remove('on');
  $('reticle').classList.toggle('on', guideStep === 'fire');
  setGuide();
  if (!firing) fireBtn.classList.remove('hot');
}
function publish() {
  let soon = null;
  let ahead = null;
  for (const o of objects) {
    if (o.kind !== 'tooth' || !o.alive || o.s + o.len < player.s - 4) continue;
    if (!soon || o.s < soon.s) soon = o;
    if (o.s > player.s + 55 && (!ahead || o.s < ahead.s)) ahead = o;
  }
  const tooth = ahead || soon;
  const hw = sampleSeg(player.s).w;
  const drone = objects.some((o) => o.guide && o.kind === 'jet' && o.alive);
  _scr.set(player.x, player.y, -player.s).project(cam);
  const screenX = (_scr.x * 0.5 + 0.5) * window.innerWidth;
  const screenY = (-_scr.y * 0.5 + 0.5) * window.innerHeight;
  Object.assign(window.__GRAZE, {
    ready: true,
    mode,
    speed,
    show: Math.round(speed * DISP),
    x: player.x,
    y: player.y,
    aim: aimX,
    sx: screenX,
    sy: screenY,
    s: player.s,
    wpp: WPP_X,
    hull,
    look,
    norm,
    halfW: hw,
    wallX: hw + 3.2,
    guide: guideStep,
    word: rateEl.classList.contains('on') ? lastWord : '',
    lastWord,
    boost: lastBoost,
    shotKills,
    hits,
    ghost: ghostDrawCount,
    grazeCount,
    biome: look < 0.33 ? 'sea' : look < 0.66 ? 'canyon' : 'storm',
    drone,
    runT,
    nearest: tooth ? {
      kind: 'tooth',
      s: tooth.s,
      face: tooth.face,
      side: tooth.side,
      razorX: tooth.face - tooth.side * 2.0,
      hitX: tooth.face + tooth.side * 2.4,
    } : null,
  });
}

function updateMenu(dt) {
  const t = performance.now() * 0.001;
  speed = MIN;
  look = 0;
  norm = 0;
  applyLook(Math.max(dt, 0.5));
  look = 0;
  norm = 0;
  paintTerrain(0);
  updateWorldDress(dt, 0);
  playerRig.position.set(Math.sin(t * 0.25) * 1.4, 16 + Math.sin(t * 0.6) * 0.25, -6);
  playerRig.rotation.set(0.04, Math.sin(t * 0.2) * 0.08, Math.sin(t * 0.45) * 0.04);
  cam.position.set(7, 22, 26);
  cam.lookAt(0, 13, -50);
  camLag.copy(cam.position);
  sky.position.copy(cam.position);
  water.position.z = 0;
  ghostCore.visible = false;
  ghostGlow.visible = false;
}
function updateRun(dt) {
  if (finished) return;
  aimFromFinger();
  const follow = 1 - Math.exp(-Math.max(dt, 0) / STEER_TAU);
  player.x += (aimX - player.x) * follow;
  player.y += (aimY - player.y) * follow;
  runT += dt;
  const decay = Math.exp(-dt / 13);
  speed = MIN + (speed - MIN) * decay;
  if (speed > topSpeed) topSpeed = speed;
  avgAcc += speed * dt;
  applyLook(dt);
  commitAhead();
  if (firing) {
    fireHold += dt;
    if (fireHold > 0.14) {
      fireHold = 0;
      shoot();
    }
  }
  const steps = Math.max(3, Math.ceil(dt / 0.016));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) substep(h);
  resolveFrame(dt);
  player.x = clamp(player.x, -96, 96);
  player.y = clamp(player.y, -20, 100);
  if (hitCd > 0) hitCd -= dt;
  if (player.s - lastSampleS >= 12) {
    samples.push({ s: player.s, x: player.x, y: player.y });
    lastSampleS = player.s;
  }
  if (guideStep === 'steer' && dragPx > 42) {
    guideStep = 'graze';
    setGuide();
    ensureGuideTooth();
  }
  ensureGuideTooth();
  ensureGuideDrone();
  updateSpawns();
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    if (!o.alive || o.s < player.s - 110) {
      scene.remove(o.rig);
      objects.splice(i, 1);
      continue;
    }
    placeRig(o);
  }
  for (const b of bolts) b.mesh.position.set(b.x, b.y, -b.s);
  const vx = (player.x - prevX) / Math.max(dt, 0.001);
  const vy = (player.y - prevY) / Math.max(dt, 0.001);
  prevX = player.x;
  prevY = player.y;
  visualRoll += (clamp(-vx * 0.012, -0.7, 0.7) - visualRoll) * (1 - Math.exp(-dt * 8));
  visualPitch += (clamp(-vy * 0.01, -0.35, 0.35) - visualPitch) * (1 - Math.exp(-dt * 8));
  playerRig.position.set(player.x, player.y, -player.s);
  playerRig.rotation.set(visualPitch, 0, visualRoll);
  if (player.s >= COURSE) finishRun('course');
  paintTerrain(player.s);
  updateWorldDress(dt, player.s);
  updateGhost();
  updateCamera(dt);
  updateEffects(dt);
  updateEngine();
  updateHUD();
}
function updateEnd(dt) {
  applyLook(dt);
  updateWorldDress(dt, player.s);
  updateEffects(dt);
  sky.position.copy(cam.position);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const step = document.hidden ? 0 : dt;
  try {
    if (mode === 'menu') updateMenu(step || 0.016);
    else if (mode === 'run') updateRun(step);
    else updateEnd(step);
  } catch (err) {
    window.__GRAZE.err = String(err && err.stack || err);
  }
  try { renderer.render(scene, cam); } catch (err) {
    window.__GRAZE.err = String(err && err.stack || err);
  }
  publish();
  requestAnimationFrame(frame);
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(w, h, false);
  cam.aspect = w / Math.max(1, h);
  cam.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

function controlTarget(target) {
  return !!(target && target.closest && target.closest('button, a'));
}
function jetScreen() {
  _scr.set(player.x, player.y, -player.s).project(cam);
  const rect = canvas.getBoundingClientRect();
  return {
    x: rect.left + (_scr.x * 0.5 + 0.5) * (rect.width || window.innerWidth),
    y: rect.top + (-_scr.y * 0.5 + 0.5) * (rect.height || window.innerHeight),
  };
}
function placeFinger(x, y, dx, dy) {
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || window.innerWidth;
  const h = rect.height || window.innerHeight;
  if (!tracking) {
    const p = jetScreen();
    aimSx = p.x;
    aimSy = p.y;
    tracking = true;
  } else {
    aimSx = clamp(aimSx + dx * TRACK_GAIN, rect.left, rect.left + w);
    aimSy = clamp(aimSy + dy * TRACK_GAIN, rect.top, rect.top + h);
  }
  finger = { x, y };
  window.__GRAZE.moves = (window.__GRAZE.moves || 0) + 1;
  if (guideStep === 'steer') dragPx += Math.hypot(dx, dy);
}
document.addEventListener('touchstart', (e) => {
  if (mode !== 'run' || controlTarget(e.target)) return;
  if (e.cancelable) e.preventDefault();
  const t = e.changedTouches[0];
  if (!t) return;
  // A fresh single finger always steers. A lost touchend must not leave the jet stuck.
  if (!steerTouch || e.touches.length <= 1) {
    steerTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
    placeFinger(t.clientX, t.clientY, 0, 0);
  }
  ensureAudio();
}, { capture: true, passive: false });
document.addEventListener('touchmove', (e) => {
  if (steerTouch && e.cancelable) e.preventDefault();
  if (!steerTouch || mode !== 'run') return;
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (t.identifier !== steerTouch.id) continue;
    placeFinger(t.clientX, t.clientY, t.clientX - steerTouch.x, t.clientY - steerTouch.y);
    steerTouch.x = t.clientX;
    steerTouch.y = t.clientY;
  }
}, { capture: true, passive: false });
function endTouch(e) {
  if (!steerTouch) return;
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === steerTouch.id) {
      steerTouch = null;
      finger = null;
      tracking = false;
    }
  }
}
document.addEventListener('touchend', endTouch, { capture: true, passive: false });
document.addEventListener('touchcancel', endTouch, { capture: true, passive: false });

window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' || steerTouch) return;
  ensureAudio();
  if (controlTarget(e.target)) return;
  if (mode !== 'run') return;
  steer = { id: e.pointerId, x: e.clientX, y: e.clientY };
  placeFinger(e.clientX, e.clientY, 0, 0);
  const cap = e.target && e.target.setPointerCapture;
  if (cap) { try { e.target.setPointerCapture(e.pointerId); } catch (err) {} }
}, true);
window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || steerTouch) return;
  if (!steer || e.pointerId !== steer.id || mode !== 'run') return;
  placeFinger(e.clientX, e.clientY, e.clientX - steer.x, e.clientY - steer.y);
  steer.x = e.clientX;
  steer.y = e.clientY;
}, true);
function endSteer(e) {
  if (e.pointerType === 'touch') return;
  if (steer && e.pointerId === steer.id) {
    steer = null;
    finger = null;
    tracking = false;
  }
}
window.addEventListener('pointerup', endSteer, true);
window.addEventListener('pointercancel', endSteer, true);
fireBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  ensureAudio();
  if (mode !== 'run') return;
  firing = true;
  firePtr = e.pointerId;
  fireHold = 0;
  shoot();
});
function stopFire(e) {
  if (firePtr != null && e && e.pointerId != null && e.pointerId !== firePtr) return;
  firing = false;
  firePtr = null;
  fireBtn.classList.remove('hot');
}
window.addEventListener('pointerup', stopFire, true);
window.addEventListener('pointercancel', stopFire, true);
$('fly').addEventListener('click', () => { ensureAudio(); startRun(); });
function flyAgain(e) {
  if (e) e.stopPropagation();
  ensureAudio();
  startRun();
}
$('again').addEventListener('pointerup', flyAgain);
$('tomenu').addEventListener('click', () => {
  mode = 'menu';
  document.body.dataset.mode = 'menu';
  stopEngine();
  paintMenuBest();
});
$('guide-skip').addEventListener('click', (e) => { e.stopPropagation(); completeGuide(); });
$('guide-next').addEventListener('click', (e) => { e.stopPropagation(); if (guideStep === 'ghost') completeGuide(); });
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });

paintMenuBest();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}
requestAnimationFrame(frame);
