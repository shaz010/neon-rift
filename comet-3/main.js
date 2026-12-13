import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';

const GOAL = 'Dodge missiles to catch them. Release your tail to destroy.';
const SPEED = 74;
const WPP_X = 0.15;
const WPP_Y = 0.1;
const HIT_R = 1.45;
const LATCH_R = 6.8;
const RAZOR_GAP = 2.5;
const GUIDE_LEAD = 250;
const GUIDE_VS = -40;
const HULL_MAX = 3;
const RUN_SECONDS = 190;
const LIM_X = 20;
const MIN_Y = 10;
const MAX_Y = 30;

const GUIDE_COPY = {
  steer: ['STEER', 'Drag to steer. The jet follows your finger.'],
  latch: ['LATCH', 'Dodge the missile so it misses closely. A close miss latches on.'],
  tail: ['TAIL', 'The tail grew and the multiplier rose. A longer tail turns heavier.'],
  release: ['RELEASE', 'Press RELEASE. The tail flies ahead and destroys the targets.'],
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
function multOf(n) { return 1 + n * 0.5; }
function halfWidth(s) { return 8.7 + Math.sin(s * 0.01) * 0.45; }

const player = { x: 0, y: 16, s: 0 };
let targetX = 0;
let targetY = 16;
let mode = 'menu';
let finished = false;
let runT = 0;
let score = 0;
let hull = HULL_MAX;
let hitCd = 0;
let bestTail = 0;
let latchCount = 0;
let chainTotal = 0;
let lastChain = 0;
let endWhy = '';
let mood = 1;
let moodClock = 0;
let shake = 0;
let hurt = 0;
let guideStep = null;
let guideWait = 0;
let guideTargetsSpawned = false;
let dragPx = 0;
let steer = null;
let spawnCool = 99;
let clusterCool = 99;
let spawnN = 1;
let nextId = 1;
let menuS = 0;
let releaseArm = 0;
const actors = [];
const tail = [];
const trail = [];
const sprites = [];
const debris = [];
let chain = null;

let lastWord = '';
let lastGain = 0;
let rateUntil = 0;
let callUntil = 0;
let chainUntil = 0;
let goalUntil = 0;
let shownScore = -1;
let shownMult = '';

window.__COMET = {
  jet: 'loading',
  ready: false,
  wpp: WPP_X,
  goal: GOAL,
  mode: 'menu',
  ver: 3,
  err: '',
};

const canvas = $('c');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
  failIfMajorPerformanceCaveat: false,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setClearColor(0x141c28, 1);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc4b09a);
scene.fog = new THREE.Fog(0xc4b09a, 110, 1100);
const cam = new THREE.PerspectiveCamera(90, 1, 0.35, 2200);
const hemi = new THREE.HemisphereLight(0xc9d6e2, 0x3a4e48, 1.12);
const sun = new THREE.DirectionalLight(0xffd2a4, 1.22);
sun.position.set(-36, 90, 28);
const fill = new THREE.DirectionalLight(0x8eb4c4, 0.34);
fill.position.set(22, 20, -48);
const iris = new THREE.DirectionalLight(0x7eb8ae, 0.28);
iris.position.set(40, 16, 12);
scene.add(hemi, sun, fill, iris);

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTop: { value: new THREE.Color(0x6e8ea3) },
    uHor: { value: new THREE.Color(0xd7c2a4) },
    uTime: { value: 0 },
  },
  vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `
    varying vec3 vP; uniform vec3 uTop; uniform vec3 uHor; uniform float uTime;
    void main(){
      vec3 d=normalize(vP);
      float h=clamp(d.y*0.5+0.5,0.0,1.0);
      vec3 col=mix(uHor,uTop,smoothstep(0.02,0.62,h));
      vec3 sunDir=normalize(vec3(-0.2,0.38,-0.55));
      float sun=pow(max(dot(d,sunDir),0.0), 26.0);
      col+=vec3(0.72,0.46,0.24)*sun*0.38;
      float band=pow(1.0-abs(d.y), 2.4);
      float shift=0.5+0.5*sin(uTime*0.12+d.x*2.2+d.z);
      vec3 iris=mix(vec3(0.36,0.62,0.58), vec3(0.78,0.50,0.32), shift);
      col=mix(col, iris, band*0.22);
      gl_FragColor=vec4(col,1.0);
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16), skyMat);
const noirTop = new THREE.Color(0x243044);
const surgeTop = new THREE.Color(0x6e8ea3);
const noirHor = new THREE.Color(0x3a342e);
const surgeHor = new THREE.Color(0xd7c2a4);
const moodFog = new THREE.Color(0xc4b09a);
sky.frustumCulled = false;
scene.add(sky);

const waterUniforms = { uTime: { value: 0 } };
const waterMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: waterUniforms,
  vertexShader: `
    uniform float uTime; varying vec3 vW;
    void main(){
      vec4 w=modelMatrix*vec4(position,1.0);
      float a=w.x*0.05+uTime*0.6, b=w.z*0.04-uTime*0.45;
      w.y+=sin(a)*0.22+sin(b)*0.16;
      vW=w.xyz;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: `
    uniform float uTime; varying vec3 vW;
    void main(){
      float dist=length(cameraPosition-vW);
      vec3 deep=vec3(0.04,0.14,0.20);
      vec3 body=vec3(0.12,0.38,0.42);
      vec3 warm=vec3(0.55,0.38,0.24);
      vec3 col=mix(body,deep,smoothstep(24.0,640.0,dist));
      float sheen=pow(smoothstep(80.0,520.0,dist), 1.4);
      float shift=0.5+0.5*sin(uTime*0.18+vW.x*0.02);
      vec3 iris=mix(vec3(0.28,0.55,0.52), warm, shift);
      col=mix(col, iris, sheen*0.28);
      gl_FragColor=vec4(col,0.93);
    }`,
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600, 48, 48), waterMat);
water.rotation.x = -Math.PI / 2;
water.position.y = 0.2;
scene.add(water);

const NX = 84, NZ = 68;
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

function terrainY(x, s) {
  const w = halfWidth(s);
  const dist = Math.abs(x);
  const t = smoothstep(w * 0.78, w + 3.2, dist);
  const n = fbm(x * 0.03 + 0.4, s * 0.012);
  const ridge = fbm(x * 0.09 + 2.2, s * 0.045);
  return t * (8 + 18 * n) + t * ridge * 7;
}
function paintTerrain(ps) {
  let p = 0, c = 0;
  for (let iz = 0; iz < NZ; iz++) {
    const u = iz / (NZ - 1);
    const s = (ps - 30) + (u * u * 0.7 + u * 0.3) * 520;
    for (let ix = 0; ix < NX; ix++) {
      const x = -120 + 240 * (ix / (NX - 1));
      const y = terrainY(x, s);
      tPos[p++] = x;
      tPos[p++] = y;
      tPos[p++] = -s;
      const wall = smoothstep(0.8, 12, y);
      const n = fbm(x * 0.04, s * 0.02);
      const shore = fbm(x * 0.015, s * 0.01);
      const fr = 0.28 + (0.48 - 0.28) * wall + shore * 0.06;
      const fg = 0.40 + (0.36 - 0.40) * wall + (1 - wall) * 0.06;
      const fb = 0.40 + (0.30 - 0.40) * wall;
      tint.setRGB(fr * (0.9 + n * 0.14), fg * (0.92 + n * 0.1), fb * (0.9 + n * 0.08));
      tCol[c++] = tint.r;
      tCol[c++] = tint.g;
      tCol[c++] = tint.b;
    }
  }
  tGeo.attributes.position.needsUpdate = true;
  tGeo.attributes.color.needsUpdate = true;
  tGeo.computeVertexNormals();
}

const glowCanvas = document.createElement('canvas');
glowCanvas.width = glowCanvas.height = 64;
{
  const g = glowCanvas.getContext('2d');
  const rad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  rad.addColorStop(0, 'rgba(214,150,78,0.8)');
  rad.addColorStop(0.45, 'rgba(168,96,52,0.32)');
  rad.addColorStop(1, 'rgba(70,46,34,0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 64, 64);
}
const glowTex = new THREE.CanvasTexture(glowCanvas);
const missileMat = new THREE.MeshStandardMaterial({ color: 0x8a8478, metalness: 0.45, roughness: 0.42 });
missileMat.userData.shared = true;
const targetMat = new THREE.MeshStandardMaterial({ color: 0x6d675e, metalness: 0.35, roughness: 0.55 });
targetMat.userData.shared = true;
const debGeo = new THREE.DodecahedronGeometry(1, 0);
const debMat = new THREE.MeshStandardMaterial({ color: 0x4a453e, roughness: 1, flatShading: true });
debMat.userData.shared = true;

function puff(pos, opt) {
  if (sprites.length > 110) return;
  const mat = new THREE.SpriteMaterial({
    map: glowTex,
    color: opt.color,
    transparent: true,
    depthWrite: false,
    opacity: opt.opacity ?? 0.6,
    blending: THREE.NormalBlending,
  });
  const s = new THREE.Sprite(mat);
  s.position.copy(pos);
  const size = opt.size;
  s.scale.setScalar(size);
  scene.add(s);
  sprites.push({
    s, mat,
    v: opt.v || new THREE.Vector3(),
    life: opt.life,
    age: 0,
    grow: opt.grow || 0,
    size,
  });
}
function chuck(pos, n) {
  for (let i = 0; i < n; i++) {
    if (debris.length > 24) return;
    const m = new THREE.Mesh(debGeo, debMat);
    m.scale.setScalar(0.22 + Math.random() * 0.55);
    m.position.copy(pos);
    scene.add(m);
    debris.push({
      m,
      v: new THREE.Vector3((Math.random() - 0.5) * 10, 3 + Math.random() * 7, (Math.random() - 0.5) * 10),
      spin: new THREE.Vector3(Math.random() * 2, Math.random() * 2, Math.random()),
      life: 1.2 + Math.random() * 0.4,
      age: 0,
    });
  }
}
function explode(pos, scale) {
  const colors = [0xb56e38, 0x8a5a40, 0x6a5148, 0xc48448, 0x6e9a90, 0xc47a6a];
  const count = 11;
  for (let i = 0; i < count; i++) {
    puff(pos.clone(), {
      color: colors[i % colors.length],
      size: (1.3 + Math.random() * 1.6) * scale,
      life: 0.38 + Math.random() * 0.35,
      grow: 4.2 * scale,
      opacity: 0.5 + (i < 3 ? 0.12 : 0),
      v: new THREE.Vector3((Math.random() - 0.5) * 8, 1.2 + Math.random() * 5, (Math.random() - 0.5) * 8).multiplyScalar(scale),
    });
  }
  chuck(pos, 4);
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
    p.mat.opacity = Math.min(0.62, 0.62 * k);
  }
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.age += dt;
    if (d.age >= d.life) {
      scene.remove(d.m);
      debris.splice(i, 1);
      continue;
    }
    d.v.y -= 12 * dt;
    d.m.position.addScaledVector(d.v, dt);
    d.m.rotation.x += d.spin.x * dt;
    d.m.rotation.y += d.spin.y * dt;
  }
}

let jetTemplate = null;
function buildProxy() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xc5bfb4, metalness: 0.55, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 6.2, 10), mat);
  body.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 10), mat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -3.8;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.1, 1.3), mat);
  g.add(body, nose, wing);
  return g;
}
function makeJet() {
  const g = new THREE.Group();
  g.add(jetTemplate ? jetTemplate.clone(true) : buildProxy());
  const glowMat = new THREE.SpriteMaterial({
    map: glowTex, color: 0xd9894a, transparent: true, depthWrite: false, opacity: 0.75,
  });
  glowMat.userData.unique = true;
  const glow = new THREE.Sprite(glowMat);
  glow.position.set(0, 0.15, 3.6);
  glow.scale.set(3.1, 3.1, 1);
  const tealMat = new THREE.SpriteMaterial({
    map: glowTex, color: 0x7eb8ae, transparent: true, depthWrite: false, opacity: 0.45,
  });
  tealMat.userData.unique = true;
  const teal = new THREE.Sprite(tealMat);
  teal.position.set(0, 0.35, 4.4);
  teal.scale.set(2.2, 2.2, 1);
  g.add(glow, teal);
  return g;
}
const playerRig = new THREE.Group();
playerRig.add(makeJet());
scene.add(playerRig);
let visualRoll = 0;
let prevX = 0;

function mountJet() {
  while (playerRig.children.length) {
    const child = playerRig.children[0];
    playerRig.remove(child);
  }
  playerRig.add(makeJet());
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
  wrap.scale.setScalar(8.2 / L);
  wrap.rotation.y = ax === 'x' ? Math.PI / 2 : 0;
  m.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    o.receiveShadow = true;
    const mt = o.material;
    if (mt && mt.isMeshStandardMaterial) {
      mt.envMapIntensity = 0.5;
      mt.roughness = Math.max(mt.roughness ?? 0.45, 0.38);
      mt.metalness = Math.min(mt.metalness ?? 0.4, 0.7);
    }
  });
  jetTemplate = wrap;
  mountJet();
  window.__COMET.jet = 'ok';
}, undefined, () => { window.__COMET.jet = 'fail'; });

function missileGlow() {
  const mat = new THREE.SpriteMaterial({
    map: glowTex, color: 0xc47a3a, transparent: true, depthWrite: false, opacity: 0.8,
  });
  mat.userData.unique = true;
  const glow = new THREE.Sprite(mat);
  glow.position.z = -1.7;
  glow.scale.set(7.2, 7.2, 1);
  return glow;
}
function buildMissile() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.8, 8), missileMat);
  body.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.72, 8), missileMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 1.7;
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.04, 0.32), missileMat);
  fin.position.z = -1.05;
  const tealMat = new THREE.SpriteMaterial({
    map: glowTex, color: 0x8ec9c2, transparent: true, depthWrite: false, opacity: 0.4,
  });
  tealMat.userData.unique = true;
  const teal = new THREE.Sprite(tealMat);
  teal.position.z = -2.5;
  teal.scale.set(3.4, 3.4, 1);
  g.add(body, nose, fin, missileGlow(), teal);
  return g;
}
function targetGlow(color, y, size) {
  const mat = new THREE.SpriteMaterial({
    map: glowTex, color, transparent: true, depthWrite: false, opacity: 0.62,
  });
  mat.userData.unique = true;
  const glow = new THREE.Sprite(mat);
  glow.position.y = y;
  glow.scale.set(size, size, 1);
  return glow;
}
function buildTarget(kind) {
  const g = new THREE.Group();
  let glowY = 1.4;
  let glowSize = 2.4;
  let glowColor = 0xd9894a;
  if (kind === 'barge') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.85, 2.6), targetMat);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 1.4), targetMat);
    cabin.position.set(-1.4, 0.75, 0);
    g.add(hull, cabin);
    glowY = 1.6;
    glowColor = 0x8ec9c2;
    glowSize = 2.8;
  } else if (kind === 'mast') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.4, 7), targetMat);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 1.5), targetMat);
    head.position.y = 2.6;
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.14, 12), targetMat);
    dish.position.y = 3.05;
    g.add(pole, head, dish);
    glowY = 3.4;
    glowColor = 0xd9897a;
    glowSize = 2.6;
  } else if (kind === 'wedge') {
    const body = new THREE.Mesh(new THREE.ConeGeometry(1.15, 4.2, 4), targetMat);
    body.rotation.x = Math.PI / 2;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.1, 1.2), targetMat);
    g.add(body, wing);
    glowY = 1.1;
    glowColor = 0xe2b56a;
    glowSize = 2.5;
  } else if (kind === 'buoy') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 8), targetMat);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6), targetMat);
    mast.position.y = 1.7;
    g.add(body, mast);
    glowY = 2.6;
    glowColor = 0x7eb8ae;
    glowSize = 2.7;
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.55, 4.6), targetMat);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.12, 1.15), targetMat);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 1.2), targetMat);
    fin.position.set(0, 0.7, 1.4);
    g.add(body, wing, fin);
    glowY = 1.3;
  }
  const box = new THREE.Box3().setFromObject(g);
  const sz = box.getSize(new THREE.Vector3());
  const hitR = Math.max(1.05, 0.5 * Math.hypot(sz.x, sz.y));
  const glow = targetGlow(glowColor, glowY, glowSize);
  g.add(glow);
  g.userData.hitR = hitR;
  g.userData.glow = glow;
  return g;
}
function dropRig(a) {
  if (!a.rig) return;
  a.rig.traverse((o) => {
    if (o.material && o.material.userData && o.material.userData.unique) o.material.dispose();
  });
  scene.remove(a.rig);
  a.rig = null;
}

function createMissile(opt) {
  const m = {
    id: ++nextId,
    kind: 'missile',
    state: 'fly',
    alive: true,
    guide: !!opt.guide,
    hold: !!opt.hold,
    homing: opt.homing !== false && !opt.guide,
    scenic: false,
    x: opt.x, y: opt.y, s: opt.s,
    vs: opt.vs, vx: opt.vx || 0, vy: opt.vy || 0,
    lockX: opt.lockX != null ? opt.lockX : null,
    dodgeSide: opt.dodgeSide || 1,
    phase: opt.hold ? 'hold' : (opt.guide ? 'commit' : 'home'),
    maxLat: opt.maxLat || 14,
    commit: opt.commit || 30,
    hitR: HIT_R,
    latchR: LATCH_R,
    resolved: false,
    tight: 0,
    catchT: 1,
    catchFrom: null,
    rig: buildMissile(),
  };
  scene.add(m.rig);
  actors.push(m);
  return m;
}
function createTarget(opt) {
  const t = {
    id: ++nextId,
    kind: 'target',
    state: 'live',
    alive: true,
    guide: !!opt.guide,
    track: !!opt.track,
    lead: opt.lead || 80,
    kindName: opt.kind || 'drone',
    x: opt.x, y: opt.y, s: opt.s,
    grazed: false,
    pulse: 0,
    rig: buildTarget(opt.kind || 'drone'),
  };
  t.hitR = t.rig.userData.hitR;
  t.glow = t.rig.userData.glow;
  scene.add(t.rig);
  actors.push(t);
  return t;
}
function spawnGuideMissile(hold) {
  const m = createMissile({
    x: player.x,
    y: player.y,
    s: player.s + GUIDE_LEAD,
    vs: GUIDE_VS,
    guide: true,
    hold: !!hold,
    homing: false,
  });
  if (!hold) armMissile(m);
  return m;
}
function armMissile(m) {
  m.hold = false;
  m.lockX = m.x;
  m.phase = 'commit';
  m.dodgeSide = 1;
  if (m.lockX + RAZOR_GAP > 12) m.dodgeSide = -1;
  if (m.lockX + m.dodgeSide * RAZOR_GAP > 12) m.dodgeSide = -1;
  if (m.lockX + m.dodgeSide * RAZOR_GAP < -12) m.dodgeSide = 1;
}
function spawnChaser() {
  const n = ++spawnN;
  const spread = (hash(n, 2) - 0.5) * 12;
  const agil = 10 + Math.min(runT / 40, 8) + mood * 7;
  const surge = mood > 0.55;
  createMissile({
    x: clamp(player.x + spread, -10, 10),
    y: clamp(12 + hash(n, 3) * 14, MIN_Y + 1, MAX_Y - 1),
    s: player.s + 160 + hash(n, 4) * (surge ? 50 : 90),
    vs: -34 - hash(n, 5) * (surge ? 32 : 22),
    homing: true,
    guide: false,
    maxLat: agil,
    commit: (surge ? 18 : 26) + hash(n, 6) * 10,
  });
}
const TARGET_KINDS = ['drone', 'barge', 'mast', 'wedge', 'buoy'];
function spawnCluster() {
  const n = ++spawnN;
  const cx = clamp((hash(n, 7) - 0.5) * 12, -8, 8);
  const base = player.s + 140;
  const count = mood > 0.5 ? 4 : 2;
  for (let i = 0; i < count; i++) {
    createTarget({
      kind: TARGET_KINDS[(n + i * 2) % TARGET_KINDS.length],
      x: cx + (i - (count - 1) / 2) * 6.4,
      y: 13 + (i % 3) * 3.4,
      s: base + i * 28,
      guide: false,
      track: false,
    });
  }
}
function spawnGuideTargets() {
  if (guideTargetsSpawned) return;
  guideTargetsSpawned = true;
  for (const lead of [52, 90, 128]) {
    createTarget({
      x: player.x, y: player.y, s: player.s + lead,
      guide: true, track: true, lead,
    });
  }
}
function liveGuide() {
  return actors.some((a) => a.guide && a.kind === 'missile' && a.state === 'fly');
}
function ensureGuideMissile() {
  if (guideWait > 0) return;
  if (guideStep !== 'latch' && guideStep !== 'tail') return;
  if (liveGuide()) return;
  spawnGuideMissile(false);
}
function trackGuideTargets() {
  if (guideStep !== 'release' || chain) return;
  for (const t of actors) {
    if (t.kind === 'target' && t.track && t.alive) {
      t.x = player.x;
      t.y = player.y;
      t.s = player.s + t.lead;
    }
  }
}

function trailAt(back) {
  const s = player.s - back;
  if (trail.length < 2) return { x: player.x, y: player.y, s };
  for (let i = trail.length - 1; i >= 0; i--) {
    if (trail[i].s <= s) {
      const a = trail[i];
      const b = trail[Math.min(i + 1, trail.length - 1)];
      const span = b.s - a.s || 1;
      const t = clamp((s - a.s) / span, 0, 1);
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s };
    }
  }
  return { x: trail[0].x, y: trail[0].y, s };
}
function layoutTail(dt) {
  let back = 6.5;
  for (let i = 0; i < tail.length; i++) {
    const m = tail[i];
    back += 7.4 - m.tight * 4.2;
    const slot = trailAt(back);
    if (m.catchT < 1) {
      m.catchT = Math.min(1, m.catchT + dt / 0.32);
      const k = m.catchT * m.catchT * (3 - 2 * m.catchT);
      m.x = m.catchFrom.x + (slot.x - m.catchFrom.x) * k;
      m.y = m.catchFrom.y + (slot.y - m.catchFrom.y) * k;
      m.s = m.catchFrom.s + (slot.s - m.catchFrom.s) * k;
    } else {
      m.x = slot.x;
      m.y = slot.y;
      m.s = slot.s;
    }
  }
  updateRibbon();
  const plume = 5 + tail.length * 3;
  for (let i = 0; i < plumeSprites.length; i++) {
    const sp = plumeSprites[i];
    if (i >= plume) { sp.material.opacity = 0; continue; }
    const p = trailAt(2.2 + i * (back / plume));
    sp.position.set(p.x, p.y, -p.s);
    const fade = 1 - i / plume;
    sp.material.opacity = 0.18 + fade * 0.38;
    sp.scale.setScalar(1.6 + fade * 2.4 + tail.length * 0.15);
  }
}

const plumeSprites = [];
for (let i = 0; i < 28; i++) {
  const mat = new THREE.SpriteMaterial({
    map: glowTex, color: i % 2 ? 0xc47a3a : 0xd8a15a, transparent: true, depthWrite: false, opacity: 0,
  });
  const s = new THREE.Sprite(mat);
  s.frustumCulled = false;
  scene.add(s);
  plumeSprites.push(s);
}

const RIB = 42;
const ribGeo = new THREE.BufferGeometry();
const ribPos = new Float32Array(RIB * 2 * 3);
const ribCol = new Float32Array(RIB * 2 * 3);
const ribIdx = [];
for (let i = 0; i < RIB - 1; i++) {
  const a = i * 2;
  ribIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
}
ribGeo.setAttribute('position', new THREE.BufferAttribute(ribPos, 3));
ribGeo.setAttribute('color', new THREE.BufferAttribute(ribCol, 3));
ribGeo.setIndex(ribIdx);
const ribbon = new THREE.Mesh(ribGeo, new THREE.MeshBasicMaterial({
  vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false,
  side: THREE.DoubleSide, fog: true,
}));
ribbon.frustumCulled = false;
ribbon.renderOrder = 2;
scene.add(ribbon);
function updateRibbon() {
  const arr = ribGeo.attributes.position.array;
  const ca = ribGeo.attributes.color.array;
  const camBack = 28 + Math.min(tail.length, 8) * 2.6;
  const reach = Math.max(6, Math.min(8 + tail.length * 5.2, camBack - 8));
  for (let i = 0; i < RIB; i++) {
    const t = i / (RIB - 1);
    const p = trailAt(1.6 + t * reach);
    const width = 0.4 + t * (1.3 + Math.min(tail.length, 8) * 0.28);
    arr[i * 6] = p.x - width;
    arr[i * 6 + 1] = p.y;
    arr[i * 6 + 2] = -p.s;
    arr[i * 6 + 3] = p.x + width;
    arr[i * 6 + 4] = p.y;
    arr[i * 6 + 5] = -p.s;
    const r = 0.86 * (1 - t) + 0.32 * t;
    const g = 0.56 * (1 - t) + 0.68 * t;
    const b = 0.28 * (1 - t) + 0.60 * t;
    ca[i * 6] = ca[i * 6 + 3] = r;
    ca[i * 6 + 1] = ca[i * 6 + 4] = g;
    ca[i * 6 + 2] = ca[i * 6 + 5] = b;
  }
  ribGeo.attributes.position.needsUpdate = true;
  ribGeo.attributes.color.needsUpdate = true;
  ribbon.visible = mode === 'run';
}

const haze = [];
for (let i = 0; i < 5; i++) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 54),
    new THREE.MeshBasicMaterial({
      color: i % 2 ? 0xc4a27a : 0x8eb4c0,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    })
  );
  m.frustumCulled = false;
  m.visible = false;
  scene.add(m);
  haze.push(m);
}

function rateOf(miss, hitR, latchR) {
  const closeness = clamp(1 - (miss - hitR) / (latchR - hitR), 0, 1);
  const word = closeness >= 0.72 ? 'RAZOR' : closeness >= 0.42 ? 'CLOSE' : 'NEAR';
  const tightWord = closeness >= 0.72 ? 'TIGHT LATCH' : closeness >= 0.42 ? 'FIRM LATCH' : 'LOOSE LATCH';
  return { closeness, word, tightWord };
}
function showRate(word, gain, note) {
  lastWord = word;
  lastGain = gain;
  $('rate-word').textContent = word;
  $('rate-pts').textContent = '+' + gain;
  $('rate-note').textContent = note;
  $('rate').className = 'on ' + (word === 'RAZOR' ? 'razor' : word === 'CLOSE' ? 'close' : 'near');
  rateUntil = performance.now() + 1600;
  pop($('score'));
  pop($('mult'));
}
function showCall(text) {
  $('call').textContent = text;
  $('call').classList.add('on');
  callUntil = performance.now() + 1100;
}
function showChain(hits, points, mult) {
  if (hits <= 0) {
    $('chain-n').textContent = 'RELEASED';
    $('chain-pts').textContent = '×' + mult.toFixed(1);
  } else {
    $('chain-n').textContent = hits + (hits === 1 ? ' HIT' : ' HITS');
    $('chain-pts').textContent = '+' + points;
  }
  $('chain').classList.add('on');
  chainUntil = performance.now() + 2400;
}
function pop(el) {
  if (!el) return;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}
function setGuide() {
  const card = $('guide');
  if (!guideStep || mode !== 'run') {
    card.classList.remove('on');
    return;
  }
  const show = runT > 0.32 || guideStep !== 'steer';
  const copy = GUIDE_COPY[guideStep];
  $('guide-k').textContent = copy[0];
  $('guide-p').textContent = copy[1];
  card.classList.toggle('on', show);
}
function guideDoneStored() {
  try { return localStorage.getItem('comet3-guide') === 'done'; } catch (e) { return false; }
}
function completeGuide() {
  guideStep = null;
  try { localStorage.setItem('comet3-guide', 'done'); } catch (e) {}
  setGuide();
  spawnCool = 0.55;
  clusterCool = 2.2;
}
function dropGuideFlyers() {
  for (const a of actors) {
    if (a.guide && a.kind === 'missile' && a.state === 'fly') {
      a.state = 'dead';
      a.alive = false;
    }
  }
}

function hullHit(label) {
  if (hitCd > 0 || finished || mode !== 'run') return false;
  hitCd = 0.7;
  hull -= 1;
  shake = 0.1;
  hurt = 0.24;
  if (label) showCall(label);
  sfxHit();
  if (hull <= 0) {
    explode(new THREE.Vector3(player.x, player.y, -player.s), 1.25);
    finishRun('down');
  }
  return true;
}
function resolveHit(m) {
  if (m.resolved) return;
  m.resolved = true;
  m.state = 'dead';
  m.alive = false;
  explode(new THREE.Vector3(m.x, m.y, -m.s), 0.8);
  if (m.guide) {
    showCall('HIT — SLIP ASIDE');
    sfxHit();
    guideWait = 0.4;
  } else {
    showCall('MISSILE HIT');
    hullHit();
  }
}
function latchMissile(m, miss) {
  const rated = rateOf(miss, m.hitR, m.latchR);
  m.state = 'tail';
  m.tight = rated.closeness;
  m.catchT = 0;
  m.catchFrom = { x: m.x, y: m.y, s: m.s };
  tail.push(m);
  if (tail.length > bestTail) bestTail = tail.length;
  const mult = multOf(tail.length);
  const gain = Math.round((70 + rated.closeness * 250) * mult);
  score += gain;
  latchCount += 1;
  showRate(
    rated.word,
    gain,
    rated.tightWord + '  ·  TAIL ' + tail.length + '  ·  ×' + mult.toFixed(1)
  );
  sfxLatch(rated.closeness);
  puff(new THREE.Vector3(m.x, m.y, -m.s), {
    color: rated.closeness > 0.7 ? 0xe2b56a : 0x8ec9c2,
    size: 2.2 + rated.closeness * 1.6,
    life: 0.34,
    opacity: 0.5,
    grow: 3.2,
    v: new THREE.Vector3(0, 0.6, 0),
  });
  if (guideStep === 'latch') {
    guideStep = 'tail';
    guideWait = 0.45;
    setGuide();
  } else if (guideStep === 'tail') {
    guideStep = 'release';
    guideWait = 0;
    setGuide();
    spawnGuideTargets();
  }
}
function resolvePass(m) {
  if (m.resolved) return;
  const miss = Math.hypot(player.x - m.x, player.y - m.y);
  if (miss <= m.hitR) {
    resolveHit(m);
    return;
  }
  m.resolved = true;
  if (miss <= m.latchR) {
    latchMissile(m, miss);
    return;
  }
  m.state = 'dead';
  m.alive = false;
  if (m.guide && (guideStep === 'latch' || guideStep === 'tail')) {
    showCall('TOO WIDE — STAY CLOSER');
    guideWait = 0.45;
  }
}

function substep(h) {
  const prevPlayerS = player.s;
  player.s += SPEED * h;
  for (const m of actors) {
    if (m.kind !== 'missile' || m.state !== 'fly') continue;
    if (m.hold) {
      m.s = player.s + GUIDE_LEAD;
      m.x = player.x;
      m.y = player.y;
      m.phase = 'hold';
      continue;
    }
    const prevS = m.s;
    if (m.guide) {
      m.x = m.lockX;
      m.y += (player.y - m.y) * Math.min(1, h * 6);
      m.phase = 'commit';
    } else if (m.homing) {
      const ds = m.s - player.s;
      if (ds < m.commit) {
        m.homing = false;
        m.phase = 'commit';
        m.lockX = m.x;
        m.vx = 0;
        m.vy = 0;
      } else {
        const wantX = clamp((player.x - m.x) * 1.7, -m.maxLat, m.maxLat);
        const wantY = clamp((player.y - m.y) * 1.7, -m.maxLat, m.maxLat);
        m.vx += clamp(wantX - m.vx, -46 * h, 46 * h);
        m.vy += clamp(wantY - m.vy, -46 * h, 46 * h);
        m.phase = 'home';
      }
    } else {
      m.phase = 'commit';
    }
    if (!m.guide) {
      m.x += m.vx * h;
      m.y += m.vy * h;
    }
    m.s += m.vs * h;
    if (m.resolved) continue;
    const before = prevS - prevPlayerS;
    const after = m.s - player.s;
    if (before > 0 && after <= 0) resolvePass(m);
    else if (before > 0) {
      const d = Math.hypot(player.x - m.x, player.y - m.y, player.s - m.s);
      if (d < m.hitR * 0.92) resolveHit(m);
    }
  }
}
function followSteer(dt) {
  if (tail.length === 0) {
    player.x = targetX;
    player.y = targetY;
  } else {
    const tau = 0.05 + tail.length * 0.06;
    const k = 1 - Math.exp(-Math.max(dt, 0.001) / tau);
    player.x += (targetX - player.x) * k;
    player.y += (targetY - player.y) * k;
  }
  player.x = clamp(player.x, -LIM_X, LIM_X);
  player.y = clamp(player.y, MIN_Y, MAX_Y);
  targetX = clamp(targetX, -LIM_X, LIM_X);
  targetY = clamp(targetY, MIN_Y, MAX_Y);
}
function recordTrail() {
  const last = trail[trail.length - 1];
  if (!last || player.s - last.s > 0.65) {
    trail.push({ x: player.x, y: player.y, s: player.s });
    if (trail.length > 420) trail.shift();
  }
}
function updateMood(dt) {
  const k = 1 - Math.exp(-Math.max(dt, 0.001) * 1.15);
  if (mode !== 'run') {
    mood += (1 - mood) * k;
    return;
  }
  if (guideStep) {
    mood += (0.42 - mood) * k;
    return;
  }
  moodClock += dt;
  const want = Math.floor(moodClock / 26) % 2 === 1 ? 1 : 0;
  mood += (want - mood) * k;
}
function reactTargets() {
  for (const t of actors) {
    if (t.kind !== 'target' || !t.alive || !t.glow) continue;
    if (t.pulse > 0) t.pulse = Math.max(0, t.pulse - 0.02);
    if (!t.grazed && !t.guide) {
      const d = Math.hypot(player.x - t.x, player.y - t.y, player.s - t.s);
      if (d < t.hitR + 2.5 && d > t.hitR * 0.4 && Math.abs(player.s - t.s) < 8) {
        t.grazed = true;
        t.pulse = 0.6;
        score += 40;
        showCall('GRAZE');
      }
    }
    if (chain && !chain.done && t.s > chain.s0 + 6 && t.s < chain.front + 40) {
      t.pulse = Math.max(t.pulse, 0.42);
    }
    const base = t.glow.userData.base || t.glow.scale.x;
    t.glow.userData.base = base;
    t.glow.material.opacity = Math.min(0.7, 0.38 + t.pulse * 0.45);
    t.glow.scale.setScalar(base * (1 + t.pulse * 0.28));
  }
}
function updateSpawns(dt) {
  if (guideStep) return;
  spawnCool -= dt;
  clusterCool -= dt;
  const flyers = actors.filter((a) => a.kind === 'missile' && a.state === 'fly').length;
  const surge = mood > 0.55;
  const cap = surge ? 5 : 2;
  if (spawnCool <= 0 && flyers < cap) {
    spawnCool = surge ? 1.05 : 2.65;
    spawnChaser();
    if (surge && flyers + 1 < cap && hash(spawnN, 9) > 0.42) spawnChaser();
  }
  if (clusterCool <= 0) {
    clusterCool = surge ? 4.6 : 11;
    spawnCluster();
  }
}
function doRelease() {
  if (mode !== 'run' || finished || chain) return;
  if (!tail.length) {
    showCall('NO TAIL');
    sfxDry();
    return;
  }
  const n = tail.length;
  const used = multOf(n);
  if (n > bestTail) bestTail = n;
  const parts = tail.splice(0, tail.length);
  for (const t of actors) {
    if (t.kind === 'target' && t.guide && t.alive && t.track) {
      t.track = false;
      t.x = player.x;
      t.y = player.y;
      t.s = player.s + t.lead;
    }
  }
  for (const m of parts) m.state = 'chain';
  chain = {
    x: player.x,
    y: player.y,
    s0: player.s,
    front: player.s + 6,
    radius: 7.5 + n * 2.5,
    range: 230 + n * 30,
    mult: used,
    hits: 0,
    points: 0,
    hitIds: new Set(),
    parts,
    age: 0,
    nextPuff: 0,
    done: false,
  };
  lastChain = 0;
  showChain(0, 0, used);
  sfxRelease();
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    puff(new THREE.Vector3(player.x + Math.cos(ang) * 1.4, player.y, -player.s - 2), {
      color: i % 2 ? 0xe2b56a : 0x8ec9c2,
      size: 1.7,
      life: 0.4,
      opacity: 0.38,
      grow: 3.6,
      v: new THREE.Vector3(Math.cos(ang) * 5, 0.7, Math.sin(ang) * 2),
    });
  }
}
function updateChain(dt) {
  if (!chain || chain.done) return;
  chain.age += dt;
  chain.front += 290 * dt;
  chain.parts.forEach((m, i) => {
    m.s = Math.max(chain.s0, Math.min(chain.s0 + chain.range, chain.front - i * 6.5));
    m.x = chain.x;
    m.y = chain.y;
  });
  if (chain.age >= chain.nextPuff) {
    chain.nextPuff = chain.age + 0.06;
    const frontS = Math.min(chain.front, chain.s0 + chain.range);
    puff(new THREE.Vector3(chain.x, chain.y, -frontS), {
      color: 0xb56a32, size: 3.1, life: 0.36, opacity: 0.42, grow: 3.4,
      v: new THREE.Vector3(0, 0.5, 0),
    });
    puff(new THREE.Vector3(chain.x, chain.y + 0.4, -frontS), {
      color: 0x7eb8ae, size: 2.2, life: 0.3, opacity: 0.32, grow: 2.6,
      v: new THREE.Vector3(0, 0.3, 0),
    });
  }
  for (const a of actors) {
    if (!a.alive || chain.hitIds.has(a.id)) continue;
    const ok = a.kind === 'target' || (a.kind === 'missile' && a.state === 'fly' && !a.guide);
    if (!ok) continue;
    if (a.s < chain.s0 + 10 || a.s > chain.s0 + chain.range || a.s > chain.front) continue;
    const d = Math.hypot(a.x - chain.x, a.y - chain.y);
    const reach = chain.radius + (a.kind === 'target' ? (a.hitR || 2.2) : 1.5);
    if (d > reach) continue;
    chain.hitIds.add(a.id);
    a.alive = false;
    a.state = 'dead';
    const boom = a.kind === 'target' ? Math.min(1.5, 0.7 + (a.hitR || 1) * 0.14) : 0.8;
    explode(new THREE.Vector3(a.x, a.y, -a.s), boom);
    if (mood > 0.4) {
      puff(new THREE.Vector3(a.x, a.y, -a.s), {
        color: 0x7eb8ae, size: 2.3, life: 0.36, opacity: 0.34, grow: 3,
        v: new THREE.Vector3(0, 1.2, 0),
      });
    }
    chain.hits += 1;
    chainTotal += 1;
    const gain = Math.round((a.kind === 'target' ? 150 : 180) * chain.mult);
    chain.points += gain;
    score += gain;
    lastChain = chain.hits;
    showChain(chain.hits, chain.points, chain.mult);
    sfxBoom(mood > 0.5 ? 0.72 : 0.5);
  }
  if (chain.front > chain.s0 + chain.range + 8) {
    chain.done = true;
    for (const m of chain.parts) {
      m.state = 'dead';
      m.alive = false;
    }
    if (chain.hits === 0) showCall('NO HIT');
    if (guideStep === 'release' && chain.hits >= 1) completeGuide();
  }
}

function placeActors() {
  for (const a of actors) {
    if (!a.rig || a.state === 'dead') continue;
    a.rig.position.set(a.x, a.y, -a.s);
    if (a.kind === 'missile') {
      const forward = a.state === 'fly' && !a.hold;
      a.rig.rotation.y = forward ? 0 : Math.PI;
      a.rig.rotation.z = clamp(-(a.vx || 0) * 0.03, -0.45, 0.45);
    }
  }
}
function placePlayer(dt) {
  const vx = (player.x - prevX) / Math.max(dt, 0.001);
  prevX = player.x;
  visualRoll += (clamp(-vx * 0.018, -0.55, 0.55) - visualRoll) * (1 - Math.exp(-dt * 7));
  playerRig.position.set(player.x, player.y, -player.s);
  playerRig.rotation.set(0.04, 0, visualRoll);
}
function updateCamera(dt) {
  const back = 28 + Math.min(tail.length, 8) * 2.6;
  const desired = new THREE.Vector3(player.x * 0.26, player.y + 6.4 + tail.length * 0.16, -player.s + back);
  if (!cam.userData.ready) {
    cam.position.copy(desired);
    cam.userData.ready = true;
  } else {
    const k = 1 - Math.exp(-dt * 6);
    cam.position.lerp(desired, mode === 'run' ? k : 1);
  }
  if (shake > 0) {
    cam.position.x += (Math.random() - 0.5) * shake * 0.8;
    cam.position.y += (Math.random() - 0.5) * shake * 0.45;
    shake = Math.max(0, shake - dt);
  }
  cam.lookAt(player.x * 0.4, player.y + 0.35, -player.s - 36);
  sky.position.copy(cam.position);
}
function updateWorld(dt) {
  const ps = mode === 'run' ? player.s : menuS;
  water.position.z = -ps;
  const now = performance.now() * 0.001;
  waterUniforms.uTime.value = now;
  if (skyMat.uniforms.uTime) skyMat.uniforms.uTime.value = now;
  skyMat.uniforms.uTop.value.copy(noirTop).lerp(surgeTop, mood);
  skyMat.uniforms.uHor.value.copy(noirHor).lerp(surgeHor, mood);
  moodFog.copy(skyMat.uniforms.uHor.value);
  scene.fog.color.copy(moodFog);
  scene.background = moodFog;
  scene.fog.near = 78 + mood * 36;
  scene.fog.far = 640 + mood * 480;
  renderer.toneMappingExposure = 0.76 + mood * 0.22;
  hemi.intensity = 0.68 + mood * 0.5;
  sun.intensity = 0.7 + mood * 0.55;
  for (let i = 0; i < haze.length; i++) {
    const h = haze[i];
    const side = i % 2 ? 1 : -1;
    h.position.set(side * (36 + i * 10), 42 + (i % 3) * 10, -ps - 140 - i * 90);
    h.lookAt(cam.position);
  }
  $('hurt').style.opacity = String(hurt);
  hurt = Math.max(0, hurt - dt * 1.1);
}
function updateLock() {
  const el = $('lock');
  let m = null;
  for (const a of actors) {
    if (a.kind === 'missile' && a.state === 'fly') {
      if (a.guide) { m = a; break; }
      if (!m || a.s < m.s) m = a;
    }
  }
  if (!m || mode !== 'run') {
    el.classList.remove('on');
    return;
  }
  const v = new THREE.Vector3(m.x, m.y, -m.s);
  v.project(cam);
  if (v.z > 1) {
    el.classList.remove('on');
    return;
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  const px = (v.x * 0.5 + 0.5) * w;
  const py = (-v.y * 0.5 + 0.5) * h;
  el.style.transform = 'translate(' + (px - 32) + 'px,' + (py - 32) + 'px)';
  el.classList.add('on');
}
function updateHUD() {
  const now = performance.now();
  const mult = multOf(tail.length);
  const multText = '×' + mult.toFixed(1);
  $('score').textContent = String(score);
  if (score !== shownScore) {
    if (shownScore >= 0) pop($('score'));
    shownScore = score;
  }
  $('tailcount').textContent = 'TAIL ' + tail.length;
  $('mult').textContent = multText;
  if (multText !== shownMult) {
    if (shownMult) pop($('mult'));
    shownMult = multText;
  }
  $('mass').textContent = tail.length >= 1 ? 'HEAVY' : '';
  $('clock').textContent = fmtTime(runT);
  const phaseEl = $('phase');
  if (phaseEl) {
    if (mode !== 'run' || guideStep) phaseEl.textContent = '';
    else {
      phaseEl.textContent = mood > 0.55 ? 'SURGE' : 'NOIR';
      phaseEl.style.color = mood > 0.55 ? '#e2b56a' : '#8ea0ad';
    }
  }
  const pips = $('hull').children;
  for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('off', i >= hull);
  $('release').classList.toggle('ready', tail.length > 0);
  $('release-n').textContent = tail.length > 0 ? tail.length + ' LATCHED' : 'NO TAIL';
  if (now > rateUntil) $('rate').classList.remove('on');
  if (now > callUntil) $('call').classList.remove('on');
  if (now > chainUntil) $('chain').classList.remove('on');
  if (now > goalUntil) $('goalrun').classList.remove('on');
  setGuide();
}
function loadBest() {
  try {
    const raw = localStorage.getItem('comet3-best');
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.score !== 'number') return null;
    return data;
  } catch (e) { return null; }
}
function saveBest(rec) {
  try { localStorage.setItem('comet3-best', JSON.stringify(rec)); } catch (e) {}
}
function paintMenuBest() {
  const best = loadBest();
  const el = $('menu-best');
  if (!best) { el.textContent = ''; return; }
  el.textContent = 'BEST  ' + best.score + '   ·   TAIL ' + (best.tail || 0);
}
function finishRun(why) {
  if (finished) return;
  finished = true;
  endWhy = why;
  mode = 'end';
  document.body.dataset.mode = 'end';
  const prev = loadBest();
  const better = !prev || score > prev.score;
  if (better) saveBest({ score, tail: bestTail, t: Math.round(runT) });
  $('end-kicker').textContent = why === 'time' ? 'RUN COMPLETE' : 'JET DOWN';
  $('end-note').textContent = better ? 'NEW BEST' : 'BEST STANDS';
  $('end-score').textContent = String(score);
  $('end-tail').textContent = String(bestTail);
  $('end-sub').textContent = fmtTime(runT) + '   ·   ' + latchCount + ' LATCHES   ·   CHAIN ' + chainTotal;
  stopEngine();
  paintMenuBest();
}
function clearField() {
  for (const a of actors) dropRig(a);
  actors.length = 0;
  tail.length = 0;
  trail.length = 0;
  chain = null;
  for (const p of sprites) { scene.remove(p.s); p.mat.dispose(); }
  sprites.length = 0;
  for (const d of debris) scene.remove(d.m);
  debris.length = 0;
  for (const sp of plumeSprites) sp.material.opacity = 0;
}
function startRun() {
  mode = 'run';
  finished = false;
  endWhy = '';
  player.x = 0;
  player.y = 16;
  player.s = 0;
  targetX = 0;
  targetY = 16;
  prevX = 0;
  score = 0;
  hull = HULL_MAX;
  hitCd = 0;
  bestTail = 0;
  latchCount = 0;
  chainTotal = 0;
  lastChain = 0;
  runT = 0;
  shake = 0;
  hurt = 0;
  dragPx = 0;
  guideTargetsSpawned = false;
  guideWait = 0;
  spawnN = 3;
  shownScore = -1;
  shownMult = '';
  clearField();
  guideStep = guideDoneStored() ? null : 'steer';
  if (guideStep) spawnGuideMissile(true);
  else { spawnCool = 0.4; clusterCool = 2.4; }
  document.body.dataset.mode = 'run';
  $('goalrun').classList.add('on');
  goalUntil = performance.now() + 3800;
  $('rate').className = '';
  $('call').classList.remove('on');
  $('chain').classList.remove('on');
  setGuide();
  ensureAudio();
  startEngine();
}

let AC = null;
let noise = null;
let eng = null;
function ensureAudio() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  try {
    if (!AC) AC = new Ctor();
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
}
function noiseBuf() {
  if (noise) return noise;
  const n = Math.floor(AC.sampleRate * 1.1);
  const buf = AC.createBuffer(1, n, AC.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    b = b * 0.96 + w * 0.04;
    d[i] = b * 3;
  }
  noise = buf;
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
function sfxLatch(closeness) {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = 'sine';
  const f0 = 280 + closeness * 220;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f0 * 1.28, t + 0.12);
  const g = envGain(0.03 + closeness * 0.025, 0.16, 0.012);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.18);
}
function sfxRelease() {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(180, t);
  o.frequency.exponentialRampToValueAtTime(60, t + 0.28);
  const g = envGain(0.04, 0.3, 0.02);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.32);
}
function sfxBoom(scale) {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(78, t);
  o.frequency.exponentialRampToValueAtTime(36, t + 0.28);
  const g = envGain(0.045 * scale, 0.32, 0.02);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.34);
  const src = AC.createBufferSource();
  src.buffer = noiseBuf();
  const f = AC.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(220, t);
  const g2 = envGain(0.03 * scale, 0.28, 0.015);
  src.connect(f).connect(g2).connect(AC.destination);
  src.start(t);
  src.stop(t + 0.3);
}
function sfxHit() { sfxBoom(0.7); }
function sfxDry() {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(140, t);
  const g = envGain(0.02, 0.08, 0.008);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + 0.09);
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
    f.frequency.value = 160;
    const o = AC.createOscillator();
    o.type = 'sine';
    o.frequency.value = 62;
    const g = AC.createGain();
    g.gain.value = 0.0001;
    src.connect(f).connect(g);
    o.connect(g);
    g.connect(AC.destination);
    src.start();
    o.start();
    eng = { src, o, f, g };
  }
  eng.g.gain.setTargetAtTime(0.028, AC.currentTime, 0.08);
}
function stopEngine() {
  if (!AC || !eng) return;
  eng.g.gain.setTargetAtTime(0.0001, AC.currentTime, 0.12);
}
function updateEngine() {
  if (!AC || !eng || mode !== 'run') return;
  const t = AC.currentTime;
  const mass = 1 + tail.length * 0.18;
  eng.o.frequency.setTargetAtTime(70 / Math.sqrt(mass), t, 0.08);
  eng.f.frequency.setTargetAtTime(150 + Math.min(tail.length, 6) * 18, t, 0.1);
}

function updateMenu(dt) {
  const t = performance.now() * 0.001;
  menuS += dt * 16;
  paintTerrain(menuS);
  updateMood(dt);
  updateWorld(dt);
  playerRig.position.set(Math.sin(t * 0.35) * 0.6, 16, -menuS);
  playerRig.rotation.set(0.05, Math.sin(t * 0.25) * 0.06, Math.sin(t * 0.4) * 0.05);
  cam.position.set(0.5, 19, -menuS + 18);
  cam.lookAt(0, 14.2, -menuS - 22);
  cam.userData.ready = false;
  sky.position.copy(cam.position);
  for (const sp of plumeSprites) {
    sp.material.opacity = 0;
  }
  ribbon.visible = false;
  plumeSprites[0].position.set(0, 16, -menuS + 4);
  plumeSprites[0].material.opacity = 0.45;
  plumeSprites[0].scale.setScalar(2.2);
}
function sweepActors() {
  for (let i = actors.length - 1; i >= 0; i--) {
    const a = actors[i];
    const behind = a.s < player.s - 70;
    const drop = a.state === 'dead' || !a.alive || (a.kind === 'missile' && a.state === 'fly' && behind) || (a.kind === 'target' && behind);
    if (!drop) continue;
    if (a.kind === 'missile' && a.state === 'fly' && !a.resolved && behind) {
      a.resolved = true;
      if (a.guide && (guideStep === 'latch' || guideStep === 'tail')) {
        showCall('TOO WIDE — STAY CLOSER');
        guideWait = 0.45;
      }
    }
    dropRig(a);
    actors.splice(i, 1);
  }
}
function updateRun(dt) {
  if (finished) return;
  runT += dt;
  if (hitCd > 0) hitCd -= dt;
  if (guideWait > 0) guideWait -= dt;
  followSteer(dt);
  recordTrail();
  const steps = Math.max(1, Math.ceil(dt / 0.016));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    if (finished) break;
    substep(h);
  }
  if (!finished && guideStep === 'steer' && dragPx > 34) {
    guideStep = 'latch';
    setGuide();
    for (const a of actors) if (a.guide && a.hold) armMissile(a);
  }
  if (!finished) ensureGuideMissile();
  if (!finished) trackGuideTargets();
  if (!finished) updateSpawns(dt);
  if (!finished) updateMood(dt);
  if (!finished) reactTargets();
  if (!finished && runT >= RUN_SECONDS) finishRun('time');
  layoutTail(dt);
  updateChain(dt);
  sweepActors();
  placeActors();
  placePlayer(dt);
  paintTerrain(player.s);
  updateWorld(dt);
  updateCamera(dt);
  updateEffects(dt);
  updateLock();
  updateHUD();
  updateEngine();
}
function updateEnd(dt) {
  updateEffects(dt);
  updateChain(dt);
  layoutTail(dt);
  placeActors();
  updateWorld(dt);
  sky.position.copy(cam.position);
}

function publish() {
  let threat = null;
  let guideTargets = 0;
  for (const a of actors) {
    if (a.kind === 'target' && a.guide && a.alive) guideTargets += 1;
    if (a.kind === 'missile' && a.state === 'fly') {
      if (a.guide) threat = a;
      else if (!threat || a.s < threat.s) threat = a;
    }
  }
  const hw = halfWidth(mode === 'run' ? player.s : 0);
  let threatInfo = null;
  if (threat) {
    const side = threat.dodgeSide || 1;
    const base = threat.lockX != null ? threat.lockX : threat.x;
    threatInfo = {
      guide: !!threat.guide,
      phase: threat.phase || 'home',
      x: threat.x,
      y: threat.y,
      s: threat.s,
      hitX: base,
      hitY: threat.y,
      razorX: base + side * RAZOR_GAP,
    };
  }
  Object.assign(window.__COMET, {
    ready: true,
    ver: 3,
    fov: cam.fov,
    mode,
    x: player.x,
    y: player.y,
    tx: targetX,
    ty: targetY,
    s: player.s,
    wpp: WPP_X,
    wppY: WPP_Y,
    tail: tail.length,
    bestTail,
    mult: multOf(tail.length),
    score,
    guide: guideStep,
    word: $('rate').classList.contains('on') ? lastWord : '',
    lastWord,
    lastGain,
    lastChain,
    chainHits: lastChain,
    guideTargets,
    threat: threatInfo,
    flyers: actors.filter((a) => a.kind === 'missile' && a.state === 'fly').map((a) => ({
      x: a.x, y: a.y, s: a.s, phase: a.phase || 'home',
      hitX: a.lockX != null ? a.lockX : a.x,
    })),
    hull,
    runT,
    endWhy,
    mood,
    halfW: hw,
    wallX: hw + 2.5,
    moves: window.__COMET.moves || 0,
  });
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
    renderer.render(scene, cam);
    window.__COMET.err = '';
  } catch (err) {
    window.__COMET.err = String(err && err.stack || err);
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

function nudge(dx, dy) {
  targetX = clamp(targetX + dx * WPP_X, -LIM_X, LIM_X);
  targetY = clamp(targetY - dy * WPP_Y, MIN_Y, MAX_Y);
  if (tail.length === 0) {
    player.x = targetX;
    player.y = targetY;
  }
  window.__COMET.x = player.x;
  window.__COMET.y = player.y;
  window.__COMET.tx = targetX;
  window.__COMET.ty = targetY;
  window.__COMET.moves = (window.__COMET.moves || 0) + 1;
  if (guideStep === 'steer') dragPx += Math.hypot(dx, dy);
}
window.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (e.target && e.target.closest && e.target.closest('button, a')) return;
  if (mode !== 'run') return;
  steer = { id: e.pointerId, x: e.clientX, y: e.clientY };
}, true);
window.addEventListener('pointermove', (e) => {
  if (!steer || e.pointerId !== steer.id || mode !== 'run') return;
  const dx = e.clientX - steer.x;
  const dy = e.clientY - steer.y;
  steer.x = e.clientX;
  steer.y = e.clientY;
  nudge(dx, dy);
}, true);
function endSteer(e) {
  if (steer && e.pointerId === steer.id) steer = null;
}
window.addEventListener('pointerup', endSteer, true);
window.addEventListener('pointercancel', endSteer, true);

function onRelease(e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  ensureAudio();
  const now = performance.now();
  if (now - releaseArm < 280) return;
  releaseArm = now;
  if (mode === 'run') doRelease();
}
$('release').addEventListener('pointerdown', onRelease);
$('release').addEventListener('click', onRelease);
$('fly').addEventListener('click', () => { ensureAudio(); startRun(); });
function flyAgain(e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  ensureAudio();
  startRun();
}
$('again').addEventListener('pointerdown', flyAgain);
$('again').addEventListener('click', flyAgain);
$('tomenu').addEventListener('click', () => {
  mode = 'menu';
  document.body.dataset.mode = 'menu';
  stopEngine();
  clearField();
  paintMenuBest();
});
$('guide-skip').addEventListener('click', (e) => {
  e.stopPropagation();
  dropGuideFlyers();
  completeGuide();
});
document.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());

paintMenuBest();
paintTerrain(0);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}
requestAnimationFrame(frame);
