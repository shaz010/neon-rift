import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LIM_X = 22;
const MIN_Y = 4;
const MAX_Y = 32;
const WPP_X = 0.15;
const WPP_Y = 0.12;
const WATER = 13;

function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const lerp = (a, b, t) => a + (b - a) * t;
  return lerp(
    lerp(hash(xi, yi), hash(xi + 1, yi), u),
    lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u),
    v
  );
}
function fbm(x, y) {
  let a = 0, f = 1, s = 0.55;
  for (let i = 0; i < 3; i++) {
    a += vnoise(x * f, y * f) * s;
    f *= 2.05;
    s *= 0.5;
  }
  return a;
}
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function fmt(t) {
  const s = Math.max(0, Math.ceil(t));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function mount(options) {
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
  scene.fog = new THREE.Fog(0xc4b09a, 90, 980);
  const cam = new THREE.PerspectiveCamera(72, 1, 0.35, 2200);
  const hemi = new THREE.HemisphereLight(0xc9d6e2, 0x3a4e48, 1.05);
  const sun = new THREE.DirectionalLight(0xffd2a4, 1.15);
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
        col+=vec3(0.72,0.46,0.24)*sun*0.35;
        float band=pow(1.0-abs(d.y), 2.4);
        float shift=0.5+0.5*sin(uTime*0.12+d.x*2.2+d.z);
        vec3 iris=mix(vec3(0.36,0.62,0.58), vec3(0.78,0.50,0.32), shift);
        col=mix(col, iris, band*0.22);
        gl_FragColor=vec4(col,1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);
  const duskTop = new THREE.Color(0x6e8ea3);
  const dimTop = new THREE.Color(0x3d5164);
  const duskHor = new THREE.Color(0xd7c2a4);
  const dimHor = new THREE.Color(0x6d5c50);

  const waterUniforms = { uTime: { value: 0 } };
const waterMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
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
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600, 40, 40), waterMat);
water.rotation.x = -Math.PI / 2;
water.position.y = WATER;
  scene.add(water);

  const NX = 48, NZ = 36;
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
  const terrain = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.94, metalness: 0.02,
  }));
  terrain.frustumCulled = false;
  scene.add(terrain);
  const tint = new THREE.Color();
  let paintN = 0;

  function routeX(s) {
    return Math.sin(s * 0.0085) * 16 + Math.sin(s * 0.0031 + 1.1) * 9;
  }
function terrainY(x, s) {
  const d = Math.abs(x);
  const n = fbm(x * 0.03 + 0.4, s * 0.012);
  const bed = 0.3 + n * 1.4;
  const wall = smoothstep(40, 78, d);
  return bed + wall * (7 + 9 * n);
}
  function paintTerrain(ps) {
    let p = 0, c = 0;
    for (let iz = 0; iz < NZ; iz++) {
      const u = iz / (NZ - 1);
      const s = (ps - 24) + (u * u * 0.65 + u * 0.35) * 460;
      for (let ix = 0; ix < NX; ix++) {
        const x = -110 + 220 * (ix / (NX - 1));
        const y = terrainY(x, s);
        tPos[p++] = x;
        tPos[p++] = y;
        tPos[p++] = -s;
        const wall = smoothstep(1.2, 14, y);
        const n = fbm(x * 0.04, s * 0.02);
        tint.setRGB(
          (0.36 + wall * 0.08) * (0.9 + n * 0.14),
          (0.42 - wall * 0.04) * (0.92 + n * 0.1),
          (0.36 - wall * 0.05) * (0.9 + n * 0.08)
        );
        tCol[c++] = tint.r;
        tCol[c++] = tint.g;
        tCol[c++] = tint.b;
      }
    }
    tGeo.attributes.position.needsUpdate = true;
    tGeo.attributes.color.needsUpdate = true;
    if ((paintN++ % 8) === 0) tGeo.computeVertexNormals();
  }

  const peakGeo = new THREE.ConeGeometry(6.2, 14, 5);
  const peakMat = new THREE.MeshStandardMaterial({ color: 0x6d655c, roughness: 0.96, flatShading: true });
  const peaks = [];
  for (let i = 0; i < 8; i++) {
    const peak = new THREE.Mesh(peakGeo, peakMat);
    peak.frustumCulled = false;
    scene.add(peak);
    peaks.push(peak);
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
  const debGeo = new THREE.DodecahedronGeometry(1, 0);
  debGeo.userData.shared = true;
  const debMat = new THREE.MeshStandardMaterial({ color: 0x4a453e, roughness: 1, flatShading: true });
  debMat.userData.shared = true;
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x8a8478, metalness: 0.48, roughness: 0.42 });
  bodyMat.userData.shared = true;
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x5e5a53, metalness: 0.62, roughness: 0.38 });
  armorMat.userData.shared = true;

  const sprites = [];
  const debris = [];
  let shake = 0;
  let hurt = 0;
  let booms = 0;

  function puff(pos, opt) {
    if (sprites.length > 300) return;
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: opt.color,
      transparent: true,
      depthWrite: false,
      opacity: opt.opacity ?? 0.55,
      blending: THREE.NormalBlending,
    });
    const s = new THREE.Sprite(mat);
    s.position.copy(pos);
    s.scale.setScalar(opt.size);
    scene.add(s);
    sprites.push({
      s, mat,
      v: opt.v || new THREE.Vector3(),
      life: opt.life,
      age: 0,
      grow: opt.grow || 0,
      size: opt.size,
    });
  }
  const BLAST = [0xb56e38, 0xc48448, 0xe2b56a, 0xc47a6a, 0x8ec9c2, 0x6e9a90, 0x7eb8ae, 0xd9897a, 0x8a5a40, 0x6a8f86];
  const ringGeo = new THREE.TorusGeometry(1, 0.07, 6, 28);
  ringGeo.userData.shared = true;
  const rings = [];
  const stages = [];
  function later(delay, fn) { stages.push({ t: delay, fn }); }
  function chuck(pos, n) {
    for (let i = 0; i < n; i++) {
      if (debris.length > 90) return;
      const m = new THREE.Mesh(debGeo, debMat);
      m.scale.setScalar(0.22 + Math.random() * 0.7);
      m.position.copy(pos);
      scene.add(m);
      debris.push({
        m,
        v: new THREE.Vector3((Math.random() - 0.5) * 14, 2 + Math.random() * 9, (Math.random() - 0.5) * 14),
        spin: new THREE.Vector3(Math.random() * 3, Math.random() * 3, Math.random() * 2),
        life: 1.35 + Math.random() * 0.55,
        age: 0,
      });
    }
  }
  function burst(pos, scale, n) {
    for (let i = 0; i < n; i++) {
      puff(pos.clone(), {
        color: BLAST[i % BLAST.length],
        size: (1.4 + Math.random() * 2.2) * scale,
        life: 0.42 + Math.random() * 0.4,
        grow: 6.5 * scale,
        opacity: 0.42 + (i < 4 ? 0.12 : 0),
        v: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.15) * 8, (Math.random() - 0.5) * 12).multiplyScalar(scale),
      });
    }
  }
  function shockRing(pos, scale, color) {
    if (rings.length > 18) return;
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(ringGeo, mat);
    m.position.copy(pos);
    m.rotation.x = Math.PI / 2;
    m.scale.setScalar(0.4 * scale);
    scene.add(m);
    rings.push({ m, mat, age: 0, life: 0.62, grow: 9 * scale });
  }
  function waterPlume(x, s, scale) {
    const base = new THREE.Vector3(x, WATER, -s);
    for (let i = 0; i < 10; i++) {
      puff(base.clone(), {
        color: i % 2 ? 0x8ec9c2 : 0xe2b56a,
        size: (1.2 + Math.random()) * scale,
        life: 0.55 + Math.random() * 0.35,
        grow: 3 * scale,
        opacity: 0.4,
        v: new THREE.Vector3((Math.random() - 0.5) * 3, 6 + Math.random() * 8, (Math.random() - 0.5) * 3),
      });
    }
  }
  function bubbles(pos, scale) {
    for (let i = 0; i < 8; i++) {
      puff(pos.clone(), {
        color: i % 2 ? 0x7eb8ae : 0x8ec9c2,
        size: 0.45 + Math.random() * 0.7,
        life: 0.7 + Math.random() * 0.4,
        grow: 1.2,
        opacity: 0.36,
        v: new THREE.Vector3((Math.random() - 0.5) * 2, 3 + Math.random() * 4, (Math.random() - 0.5) * 2).multiplyScalar(scale),
      });
    }
  }
  function explode(x, y, s, scale) {
    scale = Math.min(scale || 1, 1.85);
    booms += 1;
    const pos = new THREE.Vector3(x, y, -s);
    const under = y < WATER - 1.5;
    burst(pos, scale, 20);
    chuck(pos, 8);
    shockRing(pos, scale, under ? 0x7eb8ae : 0xe2b56a);
    if (Math.abs(y - WATER) < 8) waterPlume(x, s, scale);
    if (under) bubbles(pos, scale);
    later(0.14, () => {
      burst(pos, scale * 0.8, 12);
      chuck(pos, 4);
      sfx.tone(96, 0.18, 0.022);
    });
    later(0.3, () => {
      burst(pos, scale * 0.62, 9);
      shockRing(pos, scale * 0.75, 0xc47a6a);
      if (under) bubbles(pos, scale * 0.8);
    });
    shake = Math.min(0.16, Math.max(shake, 0.06 * scale));
    sfx.boom(scale);
  }
  function splash(x, s) {
    waterPlume(x, s, 0.85);
    shockRing(new THREE.Vector3(x, WATER, -s), 0.7, 0x8ec9c2);
    bubbles(new THREE.Vector3(x, WATER - 1.2, -s), 0.8);
    sfx.tone(220, 0.1, 0.016);
    shake = Math.min(0.16, Math.max(shake, 0.04));
  }
  function spark(x, y, s) {
    const pos = new THREE.Vector3(x, y, -s);
    puff(pos, { color: 0xc48448, size: 1.1, life: 0.28, opacity: 0.4, grow: 3, v: new THREE.Vector3(0, 0.4, 0) });
    puff(pos, { color: 0x7eb8ae, size: 0.7, life: 0.32, opacity: 0.28, grow: 4, v: new THREE.Vector3(0, 0.2, 0) });
    shake = Math.min(0.12, Math.max(shake, 0.04));
  }
  function updateEffects(dt) {
    for (let i = stages.length - 1; i >= 0; i--) {
      stages[i].t -= dt;
      if (stages[i].t <= 0) {
        const fn = stages[i].fn;
        stages.splice(i, 1);
        fn();
      }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      if (r.age >= r.life) {
        scene.remove(r.m);
        r.mat.dispose();
        rings.splice(i, 1);
        continue;
      }
      const k = r.age / r.life;
      r.m.scale.setScalar(0.5 + r.grow * k);
      r.mat.opacity = 0.5 * (1 - k);
    }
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
      p.mat.opacity = Math.min(0.58, 0.58 * k);
    }
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.age += dt;
      if (d.age >= d.life) {
        scene.remove(d.m);
        debris.splice(i, 1);
        continue;
      }
      if (d.m.position.y < WATER) d.v.y += 6 * dt;
      else d.v.y -= 11 * dt;
      d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.x += d.spin.x * dt;
      d.m.rotation.y += d.spin.y * dt;
    }
  }

  const plume = [];
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: i % 2 ? 0xc47a3a : 0x7eb8ae,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    const s = new THREE.Sprite(mat);
    s.frustumCulled = false;
    scene.add(s);
    plume.push(s);
  }

  let jetTemplate = null;
  const playerRig = new THREE.Group();
  scene.add(playerRig);
  let visualRoll = 0;
  let prevX = 0;
  function makeJet() {
    const g = new THREE.Group();
    if (jetTemplate) g.add(jetTemplate.clone(true));
    else {
      const mat = new THREE.MeshStandardMaterial({ color: 0xc5bfb4, metalness: 0.55, roughness: 0.4 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 6.2, 10), mat);
      body.rotation.x = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.5, 10), mat);
      nose.rotation.x = -Math.PI / 2;
      nose.position.z = -3.8;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.08, 1.2), mat);
      g.add(body, nose, wing);
    }
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex, color: 0xd9894a, transparent: true, depthWrite: false, opacity: 0.72,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.position.set(0, 0.15, 3.5);
    glow.scale.set(2.6, 2.6, 1);
    glow.name = 'burn';
    const teal = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x7eb8ae, transparent: true, depthWrite: false, opacity: 0.42,
    }));
    teal.position.set(0, 0.3, 4.3);
    teal.scale.set(1.8, 1.8, 1);
    g.add(glow, teal);
    return g;
  }
  function mountJet() {
    while (playerRig.children.length) playerRig.remove(playerRig.children[0]);
    playerRig.add(makeJet());
  }
  mountJet();
  const core = (window.__CORE = {
    sample: options.id,
    ready: false,
    jet: 'loading',
    mode: 'run',
    err: '',
    lifts: 0,
    holding: false,
    live: 0,
  });
  new GLTFLoader().load(new URL('./models/f35.glb', import.meta.url).href, (gltf) => {
    const m = gltf.scene;
    const bb = new THREE.Box3().setFromObject(m);
    const sz = bb.getSize(new THREE.Vector3());
    const ct = bb.getCenter(new THREE.Vector3());
    const wrap = new THREE.Group();
    m.position.sub(ct);
    wrap.add(m);
    const ax = sz.x > sz.z ? 'x' : 'z';
    wrap.scale.setScalar(8.2 / Math.max(sz.x, sz.z));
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
    core.jet = 'ok';
  }, undefined, () => { core.jet = 'fail'; });

  const cyl = new THREE.CylinderGeometry(0.38, 0.46, 3.1, 8);
  const cone = new THREE.ConeGeometry(0.38, 1.05, 8);
  const wing = new THREE.BoxGeometry(3.3, 0.08, 0.85);
  cyl.userData.shared = true;
  cone.userData.shared = true;
  wing.userData.shared = true;

  function craft(kind) {
    const g = new THREE.Group();
    if (kind === 'mine') {
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.85, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x3e3a34, metalness: 0.55, roughness: 0.42 })
      );
      const glint = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: 0xe2b56a, transparent: true, depthWrite: false, opacity: 0.85,
      }));
      glint.scale.set(1.6, 1.6, 1);
      g.add(shell, glint);
      scene.add(g);
      return g;
    }
    const mat = kind === 'sub' ? armorMat : bodyMat;
    const body = new THREE.Mesh(cyl, mat);
    body.rotation.x = Math.PI / 2;
    const nose = new THREE.Mesh(cone, mat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -1.9;
    g.add(body, nose);
    if (kind !== 'sub') {
      const wings = new THREE.Mesh(wing, mat);
      if (kind === 'boat') wings.scale.set(1.15, 1, 0.7);
      g.add(wings);
    }
    const exhaust = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xd9894a, transparent: true, depthWrite: false, opacity: 0.75,
    }));
    exhaust.position.z = 1.7;
    exhaust.scale.set(1.8, 1.8, 1);
    g.add(exhaust);
    if (kind === 'armored') {
      const weak = new THREE.MeshStandardMaterial({
        color: 0xe2b56a, emissive: 0xc48448, emissiveIntensity: 0.95, roughness: 0.32, metalness: 0.18,
      });
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.36, 0.16), weak);
      tail.position.z = 1.72;
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 1.15), weak);
      left.position.set(-1.55, 0.12, 0.15);
      const right = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 1.15), weak);
      right.position.set(1.55, 0.12, 0.15);
      const sideGlow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: 0xe2b56a, transparent: true, depthWrite: false, opacity: 0.8,
      }));
      sideGlow.position.set(1.7, 0.2, 0.2);
      sideGlow.scale.set(2.4, 2.4, 1);
      const sideGlowL = sideGlow.clone();
      sideGlowL.position.x = -1.7;
      sideGlowL.material = sideGlow.material.clone();
      g.add(tail, left, right, sideGlow, sideGlowL);
      g.userData.weak = weak;
    }
    scene.add(g);
    return g;
  }
  function dart() {
    const g = new THREE.Group();
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.15, 7), bodyMat);
    nose.rotation.x = Math.PI / 2;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xe2b56a, transparent: true, depthWrite: false, opacity: 0.8,
    }));
    glow.scale.set(2.3, 2.3, 1);
    g.add(nose, glow);
    scene.add(g);
    return g;
  }
  function place(obj, x, y, s, yaw) {
    obj.position.set(x, y, -s);
    obj.rotation.set(0, yaw || 0, 0);
  }
  function remove(obj) {
    if (!obj) return;
    scene.remove(obj);
  }
  function screen(x, y, s) {
    const v = new THREE.Vector3(x, y, -s);
    v.project(cam);
    if (v.z < -1 || v.z > 1) return null;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const sx = (v.x * 0.5 + 0.5) * w;
    const sy = (-v.y * 0.5 + 0.5) * h;
    if (sx < -40 || sy < -40 || sx > w + 40 || sy > h + 40) return null;
    return { x: sx, y: sy };
  }

  let AC = null;
  let noiseBuf = null;
  let eng = null;
  function ensureAudio() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      if (!AC) AC = new Ctor();
      if (AC.state === 'suspended') AC.resume();
    } catch (e) { AC = null; }
  }
  function noise() {
    if (noiseBuf) return noiseBuf;
    const n = Math.floor(AC.sampleRate * 1.1);
    const buf = AC.createBuffer(1, n, AC.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b = b * 0.96 + w * 0.04;
      d[i] = b * 3;
    }
    noiseBuf = buf;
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
  const sfx = {
    tone(freq, dur, gain) {
      if (!AC) return;
      const t = AC.currentTime;
      const o = AC.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      const g = envGain(gain, dur, 0.01);
      o.connect(g).connect(AC.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    },
    lock() { sfx.tone(520, 0.05, 0.018); },
    fire() { sfx.tone(240, 0.12, 0.03); },
    glance() { sfx.tone(180, 0.07, 0.02); },
    ram() {
      if (!AC) return;
      const t = AC.currentTime;
      const o = AC.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(160, t);
      o.frequency.exponentialRampToValueAtTime(70, t + 0.18);
      const g = envGain(0.035, 0.2, 0.012);
      o.connect(g).connect(AC.destination);
      o.start(t);
      o.stop(t + 0.22);
    },
    boom(scale) {
      if (!AC) return;
      const t = AC.currentTime;
      const o = AC.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(76, t);
      o.frequency.exponentialRampToValueAtTime(36, t + 0.26);
      const g = envGain(0.04 * Math.min(scale, 1.4), 0.3, 0.018);
      o.connect(g).connect(AC.destination);
      o.start(t);
      o.stop(t + 0.32);
      const src = AC.createBufferSource();
      src.buffer = noise();
      const f = AC.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(200, t);
      const g2 = envGain(0.028 * Math.min(scale, 1.4), 0.26, 0.012);
      src.connect(f).connect(g2).connect(AC.destination);
      src.start(t);
      src.stop(t + 0.28);
    },
  };
  function startEngine() {
    ensureAudio();
    if (!AC || eng) return;
    const src = AC.createBufferSource();
    src.buffer = noise();
    src.loop = true;
    const f = AC.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 150;
    const o = AC.createOscillator();
    o.type = 'sine';
    o.frequency.value = 64;
    const g = AC.createGain();
    g.gain.value = 0.0001;
    src.connect(f).connect(g);
    o.connect(g);
    g.connect(AC.destination);
    src.start();
    o.start();
    eng = { o, f, g };
  }
  function updateEngine(amount) {
    if (!AC || !eng) return;
    const t = AC.currentTime;
    const a = clamp(amount, 0.15, 1);
    eng.g.gain.setTargetAtTime(0.012 + a * 0.02, t, 0.08);
    eng.o.frequency.setTargetAtTime(52 + a * 28, t, 0.08);
    eng.f.frequency.setTargetAtTime(120 + a * 70, t, 0.1);
  }

  const player = { x: 0, y: 16, s: 0 };
  let mode = 'run';
  let runT = 0;
  let score = 0;
  let hull = 3;
  let shield = 5;
  let iframe = 0;
  let shownScore = -1;
  let callUntil = 0;
  const duration = options.duration || 46;
  let game = null;

  const state = {
    id: options.id,
    player,
    runT: 0,
    score: 0,
    hull: 3,
    shield: 5,
    mode: 'run',
    timeScale: 1,
    water: WATER,
    splash,
    mood: 0.92,
    charge: 0,
    addScore(n) {
      score = Math.max(0, score + n);
      state.score = score;
    },
    damage() {
      if (mode !== 'run') return false;
      if (shield > 0 || iframe > 0) return false;
      hull -= 1;
      state.hull = hull;
      iframe = 1.05;
      hurt = 0.42;
      sfx.tone(120, 0.12, 0.03);
      shake = Math.min(0.12, Math.max(shake, 0.07));
      if (hull <= 0) finishRun('hull');
      return true;
    },
    explode, spark, shake(n) { shake = Math.min(0.12, Math.max(shake, n)); },
    sfx, craft, dart, place, remove, screen,
    setCharge(v) {
      state.charge = v;
      const meter = $('meter');
      if (meter) meter.style.setProperty('--p', String(clamp(v, 0, 1)));
    },
    setTempo(text) {
      const el = $('tempo');
      if (!el) return;
      el.textContent = text || '';
      el.classList.toggle('on', !!text);
    },
    setLocks(list) {
      const root = $('locks');
      if (!root) return;
      while (root.children.length < list.length) {
        const d = document.createElement('div');
        d.className = 'reticle';
        d.innerHTML = '<i></i><b></b>';
        root.appendChild(d);
      }
      for (let i = 0; i < root.children.length; i++) {
        const d = root.children[i];
        const L = list[i];
        if (!L) { d.style.display = 'none'; continue; }
        d.style.display = 'block';
        d.style.transform = 'translate(' + L.x + 'px,' + L.y + 'px) translate(-50%,-50%)';
        d.querySelector('b').textContent = String(L.n);
      }
    },
    callout(text) {
      const el = $('call');
      if (!el) return;
      el.textContent = text;
      el.classList.add('on');
      callUntil = performance.now() + 680;
    },
    finger,
    paint,
  };

  function paintHull() {
    const el = $('hull');
    if (!el) return;
    el.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const pip = document.createElement('i');
      if (i >= hull) pip.className = 'off';
      el.appendChild(pip);
    }
  }
  function paintScore() {
    if (score === shownScore) return;
    shownScore = score;
    const el = $('score');
    el.textContent = String(score);
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    $('end-score').textContent = String(score);
  }
  function finishRun(why) {
    if (mode !== 'run') return;
    mode = 'end';
    state.mode = 'end';
    document.body.dataset.mode = 'end';
    $('end-score').textContent = String(score);
    $('end-note').textContent = why === 'hull' ? 'HULL GONE' : 'RUN COMPLETE';
    gesturesClearQuiet();
  }
  function resetRun() {
    mode = 'run';
    state.mode = 'run';
    runT = 0;
    state.runT = 0;
    score = 0;
    state.score = 0;
    hull = 3;
    state.hull = 3;
    shield = 5;
    state.shield = 5;
    iframe = 0;
    hurt = 0;
    player.x = 0;
    player.y = 16;
    player.s = 0;
    state.timeScale = 1;
    state.mood = 0.92;
    state.charge = 0;
    shownScore = -1;
    document.body.dataset.mode = 'run';
    $('end-note').textContent = '';
    const line = $('line');
    line.classList.add('show');
    line.classList.remove('dim');
    paintHull();
    paintScore();
    state.setCharge(0);
    state.setLocks([]);
    state.setTempo('');
    if (game && game.reset) game.reset();
  }

  const paintCanvas = $('paint');
  const paintCtx = paintCanvas.getContext('2d');
  let paintOn = false;
  function sizePaint() {
    paintCanvas.width = window.innerWidth;
    paintCanvas.height = window.innerHeight;
  }
  function paint(x, y, down) {
    paintOn = down;
    if (!down || x == null) return;
    paintCtx.fillStyle = 'rgba(226,181,106,0.16)';
    paintCtx.beginPath();
    paintCtx.arc(x, y, 16, 0, Math.PI * 2);
    paintCtx.fill();
  }
  function fadePaint() {
    paintCtx.globalCompositeOperation = 'destination-out';
    paintCtx.fillStyle = 'rgba(0,0,0,0.12)';
    paintCtx.fillRect(0, 0, paintCanvas.width, paintCanvas.height);
    paintCtx.globalCompositeOperation = 'source-over';
  }

  const gestures = new Map();
  const touchLive = new Set();
  let lastTouchEvent = 0;
  let lifts = 0;

  function finger() {
    let best = null;
    for (const g of gestures.values()) {
      if (g.button) continue;
      if (!best || g.t0 < best.t0) best = g;
    }
    return best;
  }
  function hitButton(x, y, slop) {
    if (x == null) return null;
    const stack = document.elementsFromPoint(x, y);
    for (const n of stack) {
      const b = n.closest && n.closest('[data-press]');
      if (b) return b;
    }
    const pad = slop == null ? 28 : slop;
    const nodes = document.querySelectorAll('[data-press]');
    for (const b of nodes) {
      if (b.offsetParent === null && getComputedStyle(b).display === 'none') continue;
      const r = b.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) return b;
    }
    return null;
  }
  function beginGesture(id, x, y, pointerType) {
    if (gestures.has(id)) finishGesture(id, x, y, 'replaced');
    const button = hitButton(x, y, 32);
    const g = {
      id, x, y, startX: x, startY: y, moved: 0, t0: performance.now(),
      button, pointerType, dragX: 0, dragY: 0, charge: 0, flowUntil: 0,
      samples: [{ t: performance.now(), x, y }],
      done: false,
    };
    gestures.set(id, g);
    ensureAudio();
    startEngine();
    return g;
  }
  function moveGesture(id, x, y) {
    let g = gestures.get(id);
    if (!g) g = beginGesture(id, x, y, id.startsWith('t') ? 'touch' : 'mouse');
    const dx = x - g.x;
    const dy = y - g.y;
    g.moved += Math.hypot(dx, dy);
    g.dragX += dx;
    g.dragY += dy;
    g.x = x;
    g.y = y;
    if (Math.hypot(dx, dy) > 1.2) g.flowUntil = performance.now() + 520;
    g.samples.push({ t: performance.now(), x, y });
    if (g.samples.length > 30) g.samples.shift();
    if (!g.button && mode === 'run') {
      player.x = clamp(player.x + dx * WPP_X, -LIM_X, LIM_X);
      player.y = clamp(player.y - dy * WPP_Y, MIN_Y, MAX_Y);
      if (game && game.onDrag) game.onDrag(g, dx, dy);
    }
    paint(g.x, g.y, true);
    return g;
  }
  function resolveButton(g) {
    if (g.button) return g.button;
    if (g.moved < 26) return hitButton(g.x, g.y, 36);
    return null;
  }
  function pressButton(btn) {
    const act = btn && btn.dataset ? btn.dataset.press : '';
    if (act === 'restart') resetRun();
    else if (act === 'back') location.href = new URL('../', location.href).href;
  }
  function quietDrop(id) {
    const g = gestures.get(id);
    if (!g || g.done) return;
    g.done = true;
    gestures.delete(id);
    core.holding = gestures.size > 0;
    core.live = gestures.size;
  }
  function finishGesture(id, x, y, reason) {
    const g = gestures.get(id);
    if (!g || g.done) return;
    g.done = true;
    gestures.delete(id);
    if (x != null) { g.x = x; g.y = y; }
    g.reason = reason;
    lifts += 1;
    core.lifts = lifts;
    try {
      const btn = resolveButton(g);
      if (btn) pressButton(btn);
      else if (game && game.onLift && mode === 'run') game.onLift(g);
    } catch (err) {
      const text = String(err && err.stack || err);
      if (core.err !== text) console.error(text);
      core.err = text;
    }
    if (gestures.size === 0) paint(null, null, false);
    core.holding = gestures.size > 0;
    core.live = gestures.size;
  }
  function reconcileTouches(list) {
    const live = new Set();
    for (let i = 0; i < list.length; i++) live.add(list[i].identifier);
    for (const id of [...gestures.keys()]) {
      if (!id.startsWith('t')) continue;
      if (!live.has(Number(id.slice(1)))) finishGesture(id, null, null, 'reconcile');
    }
  }
  function absorbFreshPointers() {
    const now = performance.now();
    for (const [id, g] of [...gestures.entries()]) {
      if (g.pointerType === 'touch' && id.startsWith('p') && now - g.t0 < 120) {
        g.done = true;
        gestures.delete(id);
      }
    }
  }
  function finishAll(reason) {
    for (const id of [...gestures.keys()]) finishGesture(id, null, null, reason);
  }
  function gesturesClearQuiet() {
    for (const g of gestures.values()) g.done = true;
    gestures.clear();
    touchLive.clear();
    core.holding = false;
    core.live = 0;
    paint(null, null, false);
  }
  function noteTouch(e) {
    lastTouchEvent = performance.now();
    touchLive.clear();
    for (let i = 0; i < e.touches.length; i++) touchLive.add(e.touches[i].identifier);
  }
  function onTouchStart(e) {
    if (e.cancelable) e.preventDefault();
    noteTouch(e);
    absorbFreshPointers();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      beginGesture('t' + t.identifier, t.clientX, t.clientY, 'touch');
    }
    reconcileTouches(e.touches);
    core.holding = gestures.size > 0;
    core.live = gestures.size;
  }
  function onTouchMove(e) {
    if (e.cancelable) e.preventDefault();
    noteTouch(e);
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      moveGesture('t' + t.identifier, t.clientX, t.clientY);
    }
    reconcileTouches(e.touches);
  }
  function onTouchEnd(e) {
    noteTouch(e);
    const before = lifts;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      finishGesture('t' + t.identifier, t.clientX, t.clientY, e.type);
    }
    reconcileTouches(e.touches);
    if (e.touches.length === 0) {
      for (const id of [...gestures.keys()]) {
        if (id.startsWith('t')) finishGesture(id, null, null, 'empty');
      }
      const own = lifts === before;
      for (const id of [...gestures.keys()]) {
        if (!id.startsWith('p')) continue;
        if (own) finishGesture(id, null, null, e.type);
        else quietDrop(id);
      }
    }
  }
  function pointerDup(e) {
    if (e.pointerType !== 'touch') return false;
    if (touchLive.size > 0) return true;
    if (performance.now() - lastTouchEvent < 70) return true;
    return false;
  }
  function onPointerDown(e) {
    if (pointerDup(e)) {
      quietDrop('p' + e.pointerId);
      return;
    }
    beginGesture('p' + e.pointerId, e.clientX, e.clientY, e.pointerType || 'mouse');
    core.holding = gestures.size > 0;
    core.live = gestures.size;
  }
  function onPointerMove(e) {
    const id = 'p' + e.pointerId;
    if (!gestures.has(id)) return;
    if (e.pointerType !== 'touch' && e.buttons === 0) {
      finishGesture(id, e.clientX, e.clientY, 'buttons');
      return;
    }
    moveGesture(id, e.clientX, e.clientY);
  }
  function onPointerUp(e) {
    const id = 'p' + e.pointerId;
    if (!gestures.has(id)) return;
    if (pointerDup(e)) {
      quietDrop(id);
      return;
    }
    finishGesture(id, e.clientX, e.clientY, e.type);
  }
  window.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
  window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
  window.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
  window.addEventListener('touchcancel', onTouchEnd, { capture: true, passive: false });
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove, true);
  window.addEventListener('pointerup', onPointerUp, true);
  window.addEventListener('pointercancel', onPointerUp, true);
  window.addEventListener('blur', () => finishAll('blur'));
  window.addEventListener('pagehide', () => finishAll('pagehide'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) finishAll('hidden');
  });
  window.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
  }, true);
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  $('line').textContent = options.line;
  document.body.dataset.sample = options.id;
  document.body.dataset.mode = 'run';
  document.title = options.title;
  paintHull();

  game = options.setup(state);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    cam.aspect = w / Math.max(1, h);
    cam.updateProjectionMatrix();
    sizePaint();
  }
  resize();
  window.addEventListener('resize', resize);

  let mood = 0.92;
  let last = performance.now();
  let lastPaintS = -999;
  let prevAbove = true;
  const deepFog = new THREE.Color(0x1a333c);
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    try {
      if (mode === 'run') {
        runT += dt;
        state.runT = runT;
        if (shield > 0) {
          shield = Math.max(0, shield - dt);
          state.shield = shield;
        }
        if (iframe > 0) iframe = Math.max(0, iframe - dt);
        if (game && game.update) game.update(dt);
        if (mode === 'run' && runT >= duration) finishRun('time');
      }
      const f = finger();
      if (f && !f.button) paint(f.x, f.y, true);
      fadePaint();
      const vx = (player.x - prevX) / Math.max(dt, 0.001);
      prevX = player.x;
      visualRoll += (clamp(-vx * 0.02, -0.5, 0.5) - visualRoll) * (1 - Math.exp(-dt * 7));
      playerRig.position.set(player.x, player.y, -player.s);
      playerRig.rotation.set(0.04, 0, visualRoll);
      const burn = playerRig.getObjectByName('burn');
      if (burn) {
        const c = state.charge || 0;
        burn.scale.setScalar(2.4 + c * 2.8);
        burn.material.opacity = 0.55 + c * 0.35;
      }
      for (let i = 0; i < plume.length; i++) {
        const t = i / plume.length;
        const sp = plume[i];
        sp.position.set(player.x, player.y + 0.1, -player.s + 3.2 + t * 7);
        sp.material.opacity = (1 - t) * (0.18 + (state.charge || 0) * 0.25);
        sp.scale.setScalar(1.2 + t * 2.2);
      }
      if (Math.abs(player.s - lastPaintS) > 10) {
        paintTerrain(player.s);
        lastPaintS = player.s;
      }
      for (let i = 0; i < peaks.length; i++) {
        const s = player.s + 40 + i * 78;
        const side = i % 2 ? 1 : -1;
        const x = routeX(s) + side * (32 + (i % 3) * 6);
        peaks[i].position.set(x, Math.min(terrainY(x, s) + 4, 6), -s);
      }
      water.position.z = -player.s;
      const sec = now * 0.001;
      waterUniforms.uTime.value = sec;
      skyMat.uniforms.uTime.value = sec;
      const want = state.mood == null ? 0.92 : state.mood;
      mood += (want - mood) * (1 - Math.exp(-dt * 2.2));
      skyMat.uniforms.uTop.value.copy(dimTop).lerp(duskTop, mood);
      skyMat.uniforms.uHor.value.copy(dimHor).lerp(duskHor, mood);
      scene.fog.color.copy(skyMat.uniforms.uHor.value);
      scene.background = scene.fog.color;
      scene.fog.near = 80 + mood * 20;
      scene.fog.far = 620 + mood * 380;
      const above = player.y >= WATER;
      if (above !== prevAbove && runT > 0.3) splash(player.x, player.s);
      prevAbove = above;
      if (!above) scene.fog.color.lerp(deepFog, 0.42);
      scene.background = scene.fog.color;
      renderer.toneMappingExposure = (0.78 + mood * 0.2) * (above ? 1 : 0.84);
      hemi.intensity = 0.72 + mood * 0.4;
      sun.intensity = (0.75 + mood * 0.45) * (above ? 1 : 0.7);
      const desired = new THREE.Vector3(player.x * 0.28, player.y + 3.4, -player.s + 18);
      if (!cam.userData.ready) {
        cam.position.copy(desired);
        cam.userData.ready = true;
      } else {
        cam.position.lerp(desired, 1 - Math.exp(-dt * 6));
      }
      if (shake > 0) {
        cam.position.x += (Math.random() - 0.5) * shake * 0.7;
        cam.position.y += (Math.random() - 0.5) * shake * 0.4;
        shake = Math.max(0, shake - dt * 0.9);
      }
      cam.lookAt(player.x * 0.34, player.y + 0.2, -player.s - 28);
      sky.position.copy(cam.position);
      updateEffects(dt);
      updateEngine(state.timeScale == null ? 0.8 : 0.25 + state.timeScale * 0.75);
      if (callUntil && performance.now() > callUntil) {
        $('call').classList.remove('on');
        callUntil = 0;
      }
      $('hurt').style.opacity = String(Math.min(0.55, hurt));
      hurt = Math.max(0, hurt - dt * 1.3);
      $('clock').textContent = fmt(Math.max(0, duration - runT));
      paintScore();
      paintHull();
      if (runT > 5.2) $('line').classList.add('dim');
      const pubEnemies = game && game.snapshot ? game.snapshot() : [];
      Object.assign(core, {
        ready: true,
        mode,
        score,
        runT,
        hull,
        shield,
        timeScale: state.timeScale,
        holding: gestures.size > 0,
        live: gestures.size,
        lifts,
        charge: state.charge,
        booms,
        x: player.x,
        y: player.y,
        s: player.s,
        enemies: pubEnemies,
        kills: game && game.kills || 0,
        locks: game && game.locks || 0,
        salvoFired: game && game.salvoFired || 0,
        caught: game && game.caught || 0,
        thrown: game && game.thrown || 0,
        lures: game && game.lures || 0,
        glanced: game && game.glanced || 0,
        chain: game && game.chain || 0,
        dashing: game && game.dashing || false,
        ended: mode !== 'run',
        err: core.err,
      });
      renderer.render(scene, cam);
    } catch (err) {
      const text = String(err && err.stack || err);
      if (core.err !== text) console.error(text);
      core.err = text;
      core.ready = true;
    }
    requestAnimationFrame(frame);
  }
  paintTerrain(0);
  requestAnimationFrame(frame);

  if (location.hostname.endsWith('github.io') && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { scope: '../' }).catch(() => {});
  }
}
