/** Furnished snooker club room, championship table, balls, cue, and aim ribbons. */
import * as THREE from 'three';
import {
  TABLE_W, TABLE_L, R, HALF_W, HALF_L, BAULK_Z, D_R, FLOOR_Y, RAIL_OUTER,
  CUSHION_BODY_H, CUSHION_BODY_Y, CUSHION_NOSE_Y, CUSHION_NOSE_R, CUSHION_INNER_INSET,
  CORNER_GAP, MIDDLE_GAP, POCKETS, CLOTHS, CUES, CUE_LEN, CUE_TIP_R,
  CUE_SHAFT_TIP_R, CUE_SHAFT_BUTT_R, CUE_SPLICE_R, CUE_BUTT_R, RS, RIBBON_Y, AIM_Y,
} from './constants.js';

function canvasTex(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  paint(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function woodTexture(base, grain) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 48; i++) {
      g.strokeStyle = grain;
      g.globalAlpha = 0.08 + (i % 5) * 0.03;
      g.beginPath();
      const y = (i / 48) * h;
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * 0.08 + i) * 2.4);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

function clothTextures(pal) {
  const color = canvasTex(512, 1024, (g, w, h) => {
    g.fillStyle = pal.cloth;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = pal.nap;
      g.globalAlpha = 0.035 + (i % 7) * 0.006;
      g.fillRect((i * 47) % w, (i * 91) % h, 1.4, 1.4);
    }
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(236, 220, 176, 0.55)';
    g.lineWidth = 2;
    const toXY = (x, z) => [((x + HALF_W) / TABLE_W) * w, ((z + HALF_L) / TABLE_L) * h];
    const [bx0, bz] = toXY(-HALF_W, BAULK_Z);
    const [bx1] = toXY(HALF_W, BAULK_Z);
    g.beginPath();
    g.moveTo(bx0, bz);
    g.lineTo(bx1, bz);
    g.stroke();
    const [dx, dz] = toXY(0, BAULK_Z);
    const dPx = (D_R / TABLE_W) * w;
    g.beginPath();
    g.arc(dx, dz, dPx, 0, Math.PI, false);
    g.stroke();
  });
  const bump = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2400; i++) {
      const v = 110 + (i * 13) % 40;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect((i * 19) % w, (i * 37) % h, 2, 2);
    }
  });
  bump.colorSpace = THREE.NoColorSpace;
  return { color, bump };
}

function ballTexture(hex, cue) {
  return canvasTex(128, 128, (g, w, h) => {
    if (cue) {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      return;
    }
    const c = '#' + hex.toString(16).padStart(6, '0');
    const grd = g.createRadialGradient(w * 0.35, h * 0.32, 8, w * 0.5, h * 0.5, w * 0.55);
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(0.18, c);
    grd.addColorStop(1, c);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

function makeRibbon(color, width) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  mesh.userData.width = width;
  return mesh;
}

function setRibbon(mesh, x1, z1, x2, z2, y) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.02) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  mesh.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
  mesh.scale.set(mesh.userData.width, len, 1);
  mesh.rotation.set(-Math.PI / 2, 0, Math.atan2(dx, dz));
}

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a1a12);
  scene.fog = new THREE.Fog(0x2a1a12, 62, 140);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.08, 180);
  camera.up.set(0, 1, 0);

  const woodMap = woodTexture('#6e2c16', 'rgba(61, 21, 8, 0.82)');
  const wood = new THREE.MeshPhysicalMaterial({
    map: woodMap, color: 0x6e2c16, roughness: 0.38, metalness: 0.05,
    clearcoat: 0.55, clearcoatRoughness: 0.22, envMapIntensity: 0.28,
  });
  const woodDark = new THREE.MeshPhysicalMaterial({
    map: woodMap, color: 0x3d1508, roughness: 0.42, metalness: 0.04, envMapIntensity: 0.18,
  });
  const railMat = new THREE.MeshPhysicalMaterial({
    map: woodMap, color: 0x6e2c16, roughness: 0.46, metalness: 0.03,
    clearcoat: 0.28, clearcoatRoughness: 0.34, envMapIntensity: 0.22,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8b56a, metalness: 1.0, roughness: 0.22, envMapIntensity: 1.2,
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x1a100c, roughness: 0.86, metalness: 0.03 });
  const clothMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.96, metalness: 0.0, sheen: 0.18, sheenRoughness: 0.92,
    sheenColor: new THREE.Color(0x0a4e26), envMapIntensity: 0.06, specularIntensity: 0.05,
  });
  const cushionMat = new THREE.MeshPhysicalMaterial({
    color: 0x128044, roughness: 0.96, metalness: 0.0, sheen: 0.16, sheenRoughness: 0.92,
    sheenColor: new THREE.Color(0x0a4e26), envMapIntensity: 0.06, specularIntensity: 0.05,
  });

  // Room shell sits outside the camera's maximum orbit so walls, floor,
  // ceiling, and the overhead canopy never cross the table sightline.
  const ROOM_HALF = 46;
  const ROOM_H = 44;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_HALF * 2 + 4, ROOM_HALF * 2 + 4),
    new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.84, metalness: 0.04 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  scene.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x4a3224, roughness: 0.78, metalness: 0.04, side: THREE.FrontSide,
  });
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.72, metalness: 0.05 });
  function addWall(w, h, x, y, z, ry) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), wallMat);
    wall.position.set(x, y, z);
    wall.rotation.y = ry;
    wall.receiveShadow = true;
    scene.add(wall);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.42, 0.04), panelMat);
    panel.position.set(x, y - h * 0.12, z);
    panel.rotation.y = ry;
    scene.add(panel);
  }
  const wallY = FLOOR_Y + ROOM_H * 0.5;
  addWall(ROOM_HALF * 2, ROOM_H, 0, wallY, -ROOM_HALF, 0);
  addWall(ROOM_HALF * 2, ROOM_H, 0, wallY, ROOM_HALF, 0);
  addWall(ROOM_HALF * 2 + 0.4, ROOM_H, -ROOM_HALF, wallY, 0, Math.PI / 2);
  addWall(ROOM_HALF * 2 + 0.4, ROOM_H, ROOM_HALF, wallY, 0, Math.PI / 2);

  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_HALF * 2 + 2, ROOM_HALF * 2 + 2),
    new THREE.MeshStandardMaterial({ color: 0x241810, roughness: 0.9, metalness: 0.02 }),
  );
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = FLOOR_Y + ROOM_H;
  scene.add(ceil);

  // Overhead canopy light bar, held well above every play camera.
  const canopy = new THREE.Group();
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(0.10, 0.06, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x1a3a28, roughness: 0.55, metalness: 0.12 }),
  );
  canopy.add(bar);
  const shade = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.04, 2.72),
    new THREE.MeshStandardMaterial({ color: 0x0e4a2c, roughness: 0.62, metalness: 0.08, emissive: 0x1a4a28, emissiveIntensity: 0.35 }),
  );
  shade.position.y = -0.06;
  canopy.add(shade);
  for (const z of [-1.15, 0, 1.15]) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff6e4, emissive: 0xfff1d0, emissiveIntensity: 3.6, roughness: 0.22 }),
    );
    bulb.position.set(0, -0.11, z);
    canopy.add(bulb);
  }
  canopy.position.set(0, 38.2, 0);
  scene.add(canopy);

  const hemi = new THREE.HemisphereLight(0xffe6c8, 0x3a2418, 0.78);
  scene.add(hemi);
  const key = new THREE.SpotLight(0xffe8c8, 11.5, 48, 0.95, 0.72, 1.0);
  key.position.set(0, 9.4, 0);
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  scene.add(key);
  scene.add(key.target);
  const fill = new THREE.DirectionalLight(0xffd2a0, 0.72);
  fill.position.set(4.5, 8.2, 3.2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffc888, 0.42);
  rim.position.set(-5, 6.4, -4);
  scene.add(rim);
  const tableWash = new THREE.DirectionalLight(0xfff1dc, 0.55);
  tableWash.position.set(0, 10.5, 0.4);
  scene.add(tableWash);

  // Table
  const slate = new THREE.Mesh(
    new THREE.BoxGeometry(TABLE_W + 0.1, 0.12, TABLE_L + 0.1),
    new THREE.MeshStandardMaterial({ color: 0x241810, roughness: 0.8, metalness: 0.05 }),
  );
  slate.position.y = -0.06;
  scene.add(slate);

  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(TABLE_W, TABLE_L), clothMat);
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.y = 0.004;
  cloth.receiveShadow = true;
  scene.add(cloth);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W + 0.62, 0.28, TABLE_L + 0.62), wood);
  apron.position.y = -0.22;
  apron.castShadow = true;
  apron.receiveShadow = true;
  scene.add(apron);

  const knuckles = [];
  function addSight(x, y, z, yaw) {
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), brassMat);
    diamond.scale.set(1.15, 0.28, 0.72);
    diamond.position.set(x, y, z);
    diamond.rotation.y = yaw;
    scene.add(diamond);
  }
  function addWoodSeg(x, z, sx, sz) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.22 * RS, sz), railMat);
    rail.position.set(x, 0.15 * RS, z);
    rail.castShadow = true;
    rail.receiveShadow = true;
    scene.add(rail);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.98, 0.03 * RS, sz * 0.98), railMat);
    cap.position.set(x, 0.28 * RS, z);
    scene.add(cap);
    const alongX = sx >= sz;
    const len = alongX ? sx : sz;
    const count = Math.max(2, Math.round(len / 0.72));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count - 0.5;
      if (alongX) addSight(x + t * sx * 0.86, 0.302 * RS, z, 0);
      else addSight(x, 0.302 * RS, z + t * sz * 0.86, Math.PI / 2);
    }
  }
  function addCushion(x, z, sx, sz) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(sx, CUSHION_BODY_H, sz), cushionMat);
    body.position.set(x, CUSHION_BODY_Y, z);
    body.castShadow = true;
    scene.add(body);
    const nose = new THREE.Mesh(
      new THREE.CylinderGeometry(CUSHION_NOSE_R, CUSHION_NOSE_R, Math.max(sx, sz), 10),
      cushionMat,
    );
    nose.rotation.z = sx >= sz ? Math.PI / 2 : 0;
    nose.rotation.x = sx >= sz ? 0 : Math.PI / 2;
    const inwardX = x === 0 ? 0 : -Math.sign(x) * (CUSHION_INNER_INSET - (HALF_W - Math.abs(x)));
    const inwardZ = z === 0 ? 0 : -Math.sign(z) * (CUSHION_INNER_INSET - (HALF_L - Math.abs(z)));
    nose.position.set(x + (sx < sz ? inwardX * 0.15 : 0), CUSHION_NOSE_Y, z + (sz < sx ? inwardZ * 0.15 : 0));
    scene.add(nose);
  }

  const longSpan = HALF_L - CORNER_GAP - MIDDLE_GAP;
  const longMid = (CORNER_GAP + HALF_L - MIDDLE_GAP) * 0.5;
  const endSpan = TABLE_W - CORNER_GAP * 2;
  addWoodSeg(0, HALF_L + 0.16, endSpan + 0.18, 0.32);
  addWoodSeg(0, -HALF_L - 0.16, endSpan + 0.18, 0.32);
  addWoodSeg(HALF_W + 0.16, longMid, 0.32, longSpan);
  addWoodSeg(HALF_W + 0.16, -longMid, 0.32, longSpan);
  addWoodSeg(-HALF_W - 0.16, longMid, 0.32, longSpan);
  addWoodSeg(-HALF_W - 0.16, -longMid, 0.32, longSpan);
  addCushion(0, HALF_L - 0.02, endSpan, 0.12);
  addCushion(0, -HALF_L + 0.02, endSpan, 0.12);
  addCushion(HALF_W - 0.02, longMid, 0.12, longSpan);
  addCushion(HALF_W - 0.02, -longMid, 0.12, longSpan);
  addCushion(-HALF_W + 0.02, longMid, 0.12, longSpan);
  addCushion(-HALF_W + 0.02, -longMid, 0.12, longSpan);

  for (const p of POCKETS) {
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(p.wellR, p.wellR * 0.72, 0.28, 20, 1, true),
      leatherMat,
    );
    well.position.set(p.x, -0.08, p.z);
    scene.add(well);
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(p.wellR * 0.92, 20),
      new THREE.MeshBasicMaterial({ color: 0x050302 }),
    );
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(p.x, 0.006, p.z);
    scene.add(hole);
    const brass = new THREE.Mesh(new THREE.TorusGeometry(p.wellR + 0.012, 0.012, 8, 20), brassMat);
    brass.rotation.x = Math.PI / 2;
    brass.position.set(p.x, 0.02, p.z);
    scene.add(brass);
    const sx = Math.sign(p.x) || 1;
    const sz = Math.sign(p.z) || 1;
    if (p.corner) {
      knuckles.push({ x: p.x - sx * CORNER_GAP, z: p.z, r: 0.056 * RS });
      knuckles.push({ x: p.x, z: p.z - sz * CORNER_GAP, r: 0.056 * RS });
    } else {
      knuckles.push({ x: p.x, z: p.z - MIDDLE_GAP, r: 0.056 * RS });
      knuckles.push({ x: p.x, z: p.z + MIDDLE_GAP, r: 0.056 * RS });
    }
  }
  for (const k of knuckles) {
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(k.r, 12, 10), leatherMat);
    jaw.position.set(k.x, 0.05, k.z);
    scene.add(jaw);
  }

  // Corner brackets
  for (const x of [-HALF_W - 0.18, HALF_W + 0.18]) {
    for (const z of [-HALF_L - 0.18, HALF_L + 0.18]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), brassMat);
      br.position.set(x, 0.26 * RS, z);
      scene.add(br);
    }
  }

  // Six grounded legs
  const APRON_BOTTOM = -0.36;
  const LEG_DROP = APRON_BOTTOM - FLOOR_Y;
  const brassFoot = new THREE.MeshPhysicalMaterial({
    color: 0xd4b06a, metalness: 0.94, roughness: 0.24, envMapIntensity: 1.1,
  });
  function addLeg(x, z) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, LEG_DROP, 16), woodDark);
    leg.position.set(x, FLOOR_Y + LEG_DROP / 2, z);
    leg.castShadow = true;
    scene.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.05, 16), brassFoot);
    foot.position.set(x, FLOOR_Y + 0.025, z);
    scene.add(foot);
  }
  const lx = HALF_W + 0.18;
  const lz = HALF_L + 0.12;
  addLeg(-lx, -lz);
  addLeg(lx, -lz);
  addLeg(-lx, lz);
  addLeg(lx, lz);
  addLeg(-lx, 0);
  addLeg(lx, 0);

  const dGlow = new THREE.Mesh(
    new THREE.RingGeometry(D_R - 0.02, D_R + 0.02, 40, 1, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0xf0dca0, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  dGlow.rotation.x = -Math.PI / 2;
  dGlow.position.set(0, 0.01, BAULK_Z);
  scene.add(dGlow);

  // Balls
  const geoBall = new THREE.SphereGeometry(R, 36, 24);
  const ballMeshes = new Map();
  const shadowGeo = new THREE.CircleGeometry(R * 1.22, 20);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });

  function ensureBallMesh(b) {
    if (ballMeshes.has(b.id)) return ballMeshes.get(b.id);
    const mat = new THREE.MeshPhysicalMaterial({
      map: ballTexture(b.color, b.cue),
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.86,
      clearcoatRoughness: 0.12,
      envMapIntensity: 0.55,
    });
    const mesh = new THREE.Mesh(geoBall, mat);
    mesh.castShadow = true;
    scene.add(mesh);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow);
    const pack = { mesh, shadow };
    ballMeshes.set(b.id, pack);
    return pack;
  }

  function syncBalls(balls) {
    for (const b of balls) {
      const pack = ensureBallMesh(b);
      const show = b.live || b.dropping;
      pack.mesh.visible = show;
      pack.shadow.visible = b.live;
      pack.mesh.position.set(b.x, b.y == null ? R : b.y, b.z);
      pack.shadow.position.set(b.x, 0.007, b.z);
      if (b.live) {
        pack.mesh.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), b.wx * 0.016);
        pack.mesh.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), b.wy * 0.016);
        pack.mesh.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), b.wz * 0.016);
      }
    }
  }

  // Cue
  const cueGroup = new THREE.Group();
  const cueTip = new THREE.Mesh(
    new THREE.CylinderGeometry(CUE_TIP_R, CUE_TIP_R * 0.9, 0.02, 14),
    new THREE.MeshStandardMaterial({ color: 0x3a78c4, roughness: 0.48 }),
  );
  const cueFerrule = new THREE.Mesh(
    new THREE.CylinderGeometry(CUE_TIP_R * 1.05, CUE_TIP_R, 0.04, 14),
    new THREE.MeshPhysicalMaterial({ color: 0xd4b072, roughness: 0.28 }),
  );
  const cueShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(CUE_SHAFT_BUTT_R, CUE_SHAFT_TIP_R, 1.18, 18),
    new THREE.MeshPhysicalMaterial({ color: 0xe8d2a8, roughness: 0.2, clearcoat: 0.88 }),
  );
  const cueSplice = new THREE.Mesh(
    new THREE.CylinderGeometry(CUE_SPLICE_R, CUE_SHAFT_BUTT_R, 0.08, 18),
    new THREE.MeshPhysicalMaterial({ color: 0x14100e, roughness: 0.22 }),
  );
  const cueButt = new THREE.Mesh(
    new THREE.CylinderGeometry(CUE_BUTT_R, CUE_SPLICE_R, 0.72, 18),
    new THREE.MeshPhysicalMaterial({ color: 0x16110e, roughness: 0.18, clearcoat: 0.9 }),
  );
  cueTip.rotation.x = Math.PI / 2;
  cueFerrule.rotation.x = Math.PI / 2;
  cueShaft.rotation.x = Math.PI / 2;
  cueSplice.rotation.x = Math.PI / 2;
  cueButt.rotation.x = Math.PI / 2;
  cueTip.position.z = 0.01;
  cueFerrule.position.z = 0.04;
  cueShaft.position.z = 0.65;
  cueSplice.position.z = 1.28;
  cueButt.position.z = 1.68;
  cueGroup.scale.set(1.15, 1.15, 1);
  cueGroup.add(cueTip, cueFerrule, cueShaft, cueSplice, cueButt);
  scene.add(cueGroup);

  function applyCueStyle(id) {
    const s = CUES[id] || CUES.ash;
    cueShaft.material.color.setHex(s.shaft);
    cueShaft.material.roughness = s.rough;
    cueShaft.material.metalness = s.metal;
    cueShaft.material.iridescence = s.iridescence;
    cueShaft.material.iridescenceIOR = s.iridescenceIOR;
    cueShaft.material.clearcoat = s.clearcoat;
    cueSplice.material.color.setHex(s.splice);
    cueButt.material.color.setHex(s.butt);
    cueFerrule.material.color.setHex(s.ferrule);
    cueTip.material.color.setHex(s.tip);
  }

  function placeCue(cue, angle, back, pitch, visible) {
    cueGroup.visible = !!visible && !!cue;
    if (!cueGroup.visible) return;
    const dirx = Math.sin(angle);
    const dirz = -Math.cos(angle);
    cueGroup.position.set(cue.x - dirx * (R + 0.02 + back), R + 0.01, cue.z - dirz * (R + 0.02 + back));
    cueGroup.rotation.set(-pitch, Math.atan2(-dirx, -dirz), 0);
  }

  const aimRibbon = makeRibbon(0xfffef8, 0.028);
  const objRibbon = makeRibbon(0xffdf4d, 0.026);
  const bankRibbon = makeRibbon(0xfff8ea, 0.02);
  const plantRibbon = makeRibbon(0x5ef5ff, 0.022);
  const bounceRibbon = makeRibbon(0x7af6ff, 0.034);
  const objBounceRibbon = makeRibbon(0xf0b24a, 0.022);
  objBounceRibbon.material.opacity = 0.86;
  const cueBounceRibbon = makeRibbon(0xe6edf4, 0.018);
  cueBounceRibbon.material.opacity = 0.82;
  scene.add(aimRibbon, objRibbon, bankRibbon, plantRibbon, bounceRibbon, objBounceRibbon, cueBounceRibbon);
  const ghost = new THREE.Mesh(
    new THREE.RingGeometry(R * 0.92, R * 1.08, 28),
    new THREE.MeshBasicMaterial({ color: 0xfffdf8, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }),
  );
  ghost.rotation.x = -Math.PI / 2;
  ghost.visible = false;
  scene.add(ghost);

  function hideAim() {
    aimRibbon.visible = false;
    objRibbon.visible = false;
    bankRibbon.visible = false;
    plantRibbon.visible = false;
    bounceRibbon.visible = false;
    objBounceRibbon.visible = false;
    cueBounceRibbon.visible = false;
    ghost.visible = false;
  }

  function showAim(pred) {
    hideAim();
    if (!pred) return;
    setRibbon(aimRibbon, pred.cueX, pred.cueZ, pred.hitX, pred.hitZ, RIBBON_Y);
    if (pred.bouncePath) {
      setRibbon(bounceRibbon, pred.bouncePath.x1, pred.bouncePath.z1, pred.bouncePath.x2, pred.bouncePath.z2, RIBBON_Y);
    }
    if (pred.ghost) {
      ghost.visible = true;
      ghost.position.set(pred.ghostX == null ? pred.hitX : pred.ghostX, 0.012, pred.ghostZ == null ? pred.hitZ : pred.ghostZ);
    }
    if (pred.objPath) setRibbon(objRibbon, pred.objPath.x1, pred.objPath.z1, pred.objPath.x2, pred.objPath.z2, RIBBON_Y);
    if (pred.objBouncePath) setRibbon(objBounceRibbon, pred.objBouncePath.x1, pred.objBouncePath.z1, pred.objBouncePath.x2, pred.objBouncePath.z2, RIBBON_Y);
    if (pred.cuePath) setRibbon(bankRibbon, pred.cuePath.x1, pred.cuePath.z1, pred.cuePath.x2, pred.cuePath.z2, RIBBON_Y);
    if (pred.cueBouncePath) setRibbon(cueBounceRibbon, pred.cueBouncePath.x1, pred.cueBouncePath.z1, pred.cueBouncePath.x2, pred.cueBouncePath.z2, RIBBON_Y);
    if (pred.plant) setRibbon(plantRibbon, pred.plant.x1, pred.plant.z1, pred.plant.x2, pred.plant.z2, RIBBON_Y);
  }

  let clothId = 'emerald';
  function applyCloth(id) {
    clothId = CLOTHS[id] ? id : 'emerald';
    const pal = CLOTHS[clothId];
    const maps = clothTextures(pal);
    if (clothMat.map) clothMat.map.dispose();
    if (clothMat.bumpMap) clothMat.bumpMap.dispose();
    clothMat.map = maps.color;
    clothMat.bumpMap = maps.bump;
    clothMat.bumpScale = 0.016;
    clothMat.roughness = 0.96;
    clothMat.envMapIntensity = 0.06;
    clothMat.sheenColor.set(pal.dark);
    clothMat.needsUpdate = true;
    cushionMat.color.setHex(pal.cushion);
    cushionMat.roughness = 0.96;
    cushionMat.envMapIntensity = 0.06;
    wood.color.setHex(pal.wood);
    woodDark.color.setHex(pal.woodDark);
    railMat.color.setHex(pal.wood);
  }
  applyCloth('emerald');
  applyCueStyle('ash');

  function setPlaceGlow(on) {
    dGlow.material.opacity = on ? 0.7 : 0;
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  resize();

  return {
    renderer, scene, camera, knuckles, cloth,
    syncBalls, placeCue, hideAim, showAim, applyCloth, applyCueStyle, setPlaceGlow, resize,
    getClothId: () => clothId,
    tableOuter: { x: HALF_W + RAIL_OUTER, z: HALF_L + RAIL_OUTER },
  };
}
