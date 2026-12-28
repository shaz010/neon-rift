/** 100% player-owned 3D camera: no auto-yaw, no shake, no inversion. */
import * as THREE from 'three';
import {
  HALF_W, HALF_L, RAIL_OUTER, ELEV_MIN, POCKETS, FLOOR_Y, RAIL_TOP_Y, clamp,
} from './constants.js';

const SAFE = { minX: 0.012, maxX: 0.988, minY: 0.028, maxY: 0.972 };
const TOP_ELEV_VB31 = 85 * Math.PI / 180;
const DIST_MIN = 2.4;
const DIST_MAX = 38;
const TOP_FILL = 0.94;
const CLOSE_DIST = 0.92;
const CLOSE_HEIGHT = 0.52;
const LOOK_AHEAD = 1.22;
const ZOOM_MIN = 0.48;
const ZOOM_MAX = 7.4;
const ROOM_LIMIT = 42;
const CAM_Y_MIN = Math.max(RAIL_TOP_Y + 0.08, 0.30);
const CAM_Y_MAX = 12;
const CUE_PITCH_MAX = 85 * Math.PI / 180;
const CUE_PITCH_SPAN = CUE_PITCH_MAX - (22 * Math.PI / 180);

function smooth01(t) {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

export function createCameraRig(camera) {
  const state = {
    mode: 'CUE',
    yaw: 0,
    elev: 22 * Math.PI / 180,
    pitch: 0,
    dist: CLOSE_DIST,
    zoom: 1,
    lookX: 0,
    lookZ: 0,
    cueX: 0,
    cueZ: 3.03,
    shot: null,
    settleT: 0,
    frozen: false,
  };

  function clampElev(e) {
    if (state.mode === 'TOP') {
      return clamp(e, 80 * Math.PI / 180, TOP_ELEV_VB31);
    }
    return clamp(e, ELEV_MIN, CUE_PITCH_MAX);
  }

  function orbitPose(fx, fy, fz, yaw, elev, dist, lookX, lookY, lookZ, fov) {
    const e = clampElev(elev);
    const ce = Math.cos(e);
    const se = Math.sin(e);
    return {
      x: fx - Math.sin(yaw) * dist * ce,
      y: fy + dist * se,
      z: fz + Math.cos(yaw) * dist * ce,
      lx: lookX, ly: lookY, lz: lookZ, fov, yaw, elev: e, dist,
    };
  }

  function applyPose(pose) {
    camera.up.set(0, 1, 0);
    camera.position.set(pose.x, pose.y, pose.z);
    camera.lookAt(pose.lx, pose.ly, pose.lz);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function fovForAspect() {
    if (camera.aspect >= 1.85) return 36;
    if (camera.aspect >= 1.05) return 38;
    if (camera.aspect < 0.55) return 40;
    return 40;
  }

  function elevForAspect() {
    if (state.mode === 'TOP') return TOP_ELEV_VB31;
    return 22 * Math.PI / 180;
  }

  function defaultYaw() {
    return 0;
  }

  function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return { x: (v.x + 1) * 0.5, y: (1 - v.y) * 0.5, z: v.z, visible: v.z > -1 && v.z < 1 };
  }

  function inSafe(p) {
    return p.visible
      && p.x >= SAFE.minX && p.x <= SAFE.maxX
      && p.y >= SAFE.minY && p.y <= SAFE.maxY;
  }

  function inSafePad(p) {
    const pad = 0.003;
    return p.visible
      && p.x >= SAFE.minX + pad && p.x <= SAFE.maxX - pad
      && p.y >= SAFE.minY + pad && p.y <= SAFE.maxY - pad;
  }

  function measureFill() {
    const ox = HALF_W + RAIL_OUTER;
    const oz = HALF_L + RAIL_OUTER;
    const corners = [];
    for (const x of [-ox, ox]) {
      for (const z of [-oz, oz]) {
        corners.push(project(x, 0.02, z));
        corners.push(project(x, 0.28, z));
      }
    }
    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (const p of corners) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const fillW = Math.max(0, maxX - minX);
    const fillH = Math.max(0, maxY - minY);
    const pockets = POCKETS.map((p) => {
      const s = project(p.x, 0.04, p.z);
      return {
        id: p.id,
        x: s.x,
        y: s.y,
        onScreen: inSafe(s),
      };
    });
    const cornersVisible = corners.every(inSafe);
    const cornersPadded = corners.every(inSafePad);
    return {
      fillW, fillH, fill: Math.max(fillW, fillH),
      pockets,
      pocketsVisible: pockets.every((p) => p.onScreen),
      corners,
      cornersVisible,
      cornersPadded,
      minX, maxX, minY, maxY,
      safe: SAFE,
    };
  }

  function frameOverflow(m, maxW, maxH) {
    return !m.cornersPadded || !m.pocketsVisible
      || m.fillW > maxW || m.fillH > maxH;
  }

  function fitDistance(yaw, elev, fov, lookX, lookZ, fillTarget) {
    const target = fillTarget == null ? TOP_FILL : fillTarget;
    const maxW = Math.min(0.96, SAFE.maxX - SAFE.minX - 0.01);
    const maxH = Math.min(0.96, SAFE.maxY - SAFE.minY - 0.01);
    let lo = DIST_MIN;
    let hi = DIST_MAX;
    let best = 10;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) * 0.5;
      const pose = orbitPose(lookX, 0.04, lookZ, yaw, elev, mid, lookX, 0.02, lookZ, fov);
      applyPose(pose);
      const m = measureFill();
      best = mid;
      const overflow = frameOverflow(m, maxW, maxH);
      if (m.fill > target || overflow) lo = mid;
      else hi = mid;
    }
    applyPose(orbitPose(lookX, 0.04, lookZ, yaw, elev, best, lookX, 0.02, lookZ, fov));
    if (frameOverflow(measureFill(), maxW, maxH) && best < DIST_MAX) {
      for (let d = best; d <= DIST_MAX; d += 0.18) {
        applyPose(orbitPose(lookX, 0.04, lookZ, yaw, elev, d, lookX, 0.02, lookZ, fov));
        best = d;
        if (!frameOverflow(measureFill(), maxW, maxH)) break;
      }
    } else {
      for (let d = best; d >= DIST_MIN; d -= 0.12) {
        applyPose(orbitPose(lookX, 0.04, lookZ, yaw, elev, d, lookX, 0.02, lookZ, fov));
        const m = measureFill();
        if (frameOverflow(m, maxW, maxH)) break;
        best = d;
        if (m.fill >= target) break;
      }
    }
    return clamp(best, DIST_MIN, DIST_MAX);
  }

  function clampCam(x, y, z) {
    return {
      x: clamp(x, -ROOM_LIMIT, ROOM_LIMIT),
      y: clamp(y, Math.max(CAM_Y_MIN, FLOOR_Y + 0.42), CAM_Y_MAX),
      z: clamp(z, -ROOM_LIMIT, ROOM_LIMIT),
    };
  }

  function closeCuePose(cue, yaw, zoom, fov, pitch) {
    const cx = cue ? cue.x : 0;
    const cz = cue ? cue.z : 3.03;
    const zf = zoom == null ? 1 : zoom;
    const pull = clamp((zf - 1) / (ZOOM_MAX - 1), 0, 1);
    const dist = CLOSE_DIST * zf;
    const height = CLOSE_HEIGHT + pull * 3.55;
    const lookAhead = LOOK_AHEAD + pull * 2.35;
    const fx = Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const raw = clampCam(
      cx - fx * dist,
      height,
      cz - fz * dist,
    );
    const base = {
      x: raw.x,
      y: raw.y,
      z: raw.z,
      lx: cx + fx * lookAhead,
      ly: 0.0,
      lz: cz + fz * lookAhead,
      fov,
      yaw,
      elev: Math.atan2(height, dist),
      dist,
    };
    const p = clamp(pitch == null ? 0 : pitch, 0, 1);
    if (p <= 0.000001) {
      applyPose(base);
      return base;
    }
    const u = smooth01(p);
    const highElev = CUE_PITCH_MAX;
    const highBack = dist + 0.42 + pull * 0.85;
    const highHeight = Math.min(CAM_Y_MAX, height + 6.15 + pull * 1.35);
    const highLook = lookAhead + 0.18 + pull * 0.35;
    const high = clampCam(
      cx - fx * highBack,
      highHeight,
      cz - fz * highBack,
    );
    const lookX = clamp(cx + fx * highLook, -HALF_W + 0.22, HALF_W - 0.22);
    const lookZ = clamp(cz + fz * highLook, -HALF_L + 0.22, HALF_L - 0.22);
    const pose = {
      x: base.x + (high.x - base.x) * u,
      y: base.y + (high.y - base.y) * u,
      z: base.z + (high.z - base.z) * u,
      lx: base.lx + (lookX - base.lx) * u,
      ly: base.ly + (0.03 - base.ly) * u,
      lz: base.lz + (lookZ - base.lz) * u,
      fov,
      yaw,
      elev: base.elev + (highElev - base.elev) * u,
      dist: dist + (highBack - dist) * u,
    };
    pose.elev = clamp(pose.elev, Math.min(base.elev, CUE_PITCH_MAX), CUE_PITCH_MAX);
    applyPose(pose);
    return pose;
  }

  function cuePose(cue) {
    const fov = fovForAspect();
    const pose = closeCuePose(cue, state.yaw, state.zoom || 1, fov, state.pitch || 0);
    state.dist = pose.dist;
    state.lookX = pose.lx;
    state.lookZ = pose.lz;
    state.elev = pose.elev;
    state.cueX = cue ? cue.x : 0;
    state.cueZ = cue ? cue.z : 3.03;
    return pose;
  }

  function topPose() {
    const landscape = camera.aspect >= 1.05;
    const fov = landscape ? 32 : 38;
    const yaw = landscape ? Math.PI / 2 : 0;
    const elev = TOP_ELEV_VB31;
    const dist = fitDistance(yaw, elev, fov, 0, 0, TOP_FILL);
    state.dist = dist;
    state.lookX = 0;
    state.lookZ = 0;
    return orbitPose(0, 0.02, 0, yaw, elev, dist, 0, 0.02, 0, fov);
  }

  function titlePose() {
    const portrait = camera.aspect < 0.85;
    return {
      x: portrait ? 5.4 : 6.2,
      y: portrait ? 5.2 : 4.8,
      z: portrait ? 9.2 : 8.6,
      lx: 0, ly: -0.12, lz: -0.1,
      fov: portrait ? 42 : 38,
    };
  }

  function placePose() {
    const fov = fovForAspect();
    const portrait = camera.aspect < 0.85;
    const elev = portrait ? 50 * Math.PI / 180 : 46 * Math.PI / 180;
    const lookZ = portrait ? 0.85 : 0.55;
    const fit = fitDistance(state.yaw, elev, fov, 0, lookZ, 0.90);
    const dist = clamp(fit * (state.zoom || 1), 0.85, DIST_MAX);
    state.dist = dist;
    state.lookX = 0;
    state.lookZ = lookZ;
    return orbitPose(0, 0.08, lookZ, state.yaw, elev, dist, 0, 0.04, lookZ, fov);
  }

  function beginShot(yaw) {
    const pose = cuePose({ x: state.cueX, z: state.cueZ });
    state.shot = {
      phase: 'hold',
      yaw,
      elev: state.elev,
      dist: state.dist,
      lookX: state.lookX,
      lookZ: state.lookZ,
      lookY: pose.ly,
      cueX: state.cueX,
      cueZ: state.cueZ,
      camX: pose.x,
      camY: pose.y,
      camZ: pose.z,
      fov: pose.fov,
      startYaw: yaw,
    };
    state.frozen = true;
    state.settleT = 0;
  }

  function beginSettle() {
    if (!state.shot) return;
    state.shot.phase = 'settle';
    state.settleT = 0;
    state.frozen = false;
  }

  function releaseShot() {
    state.shot = null;
    state.frozen = false;
    state.settleT = 0;
  }

  function holdPose(shot) {
    return {
      x: shot.camX,
      y: shot.camY,
      z: shot.camZ,
      lx: shot.lookX,
      ly: shot.lookY == null ? 0.03 : shot.lookY,
      lz: shot.lookZ,
      fov: shot.fov || fovForAspect(),
      yaw: shot.yaw,
      elev: shot.elev,
      dist: shot.dist,
    };
  }

  function update(dt, ctx) {
    const { started, placing, cue, aim } = ctx;
    camera.up.set(0, 1, 0);

    if (!started) {
      applyPose(titlePose());
      return;
    }

    if (placing) {
      applyPose(placePose());
      return;
    }

    if (state.shot && state.shot.phase === 'settle') {
      state.settleT += dt;
      const t = clamp(state.settleT / 0.55, 0, 1);
      const u = t * t * (3 - 2 * t);
      state.yaw = aim;
      const target = state.mode === 'TOP' ? topPose() : cuePose(cue);
      const from = holdPose(state.shot);
      const pose = {
        x: from.x + (target.x - from.x) * u,
        y: from.y + (target.y - from.y) * u,
        z: from.z + (target.z - from.z) * u,
        lx: from.lx + (target.lx - from.lx) * u,
        ly: from.ly + (target.ly - from.ly) * u,
        lz: from.lz + (target.lz - from.lz) * u,
        fov: from.fov + (target.fov - from.fov) * u,
      };
      applyPose(pose);
      if (t >= 1) releaseShot();
      return;
    }

    if (state.shot && state.shot.phase === 'hold') {
      applyPose(holdPose(state.shot));
      return;
    }

    if (state.mode === 'TOP') {
      applyPose(topPose());
      return;
    }

    applyPose(cuePose(cue));
  }

  function setMode(mode) {
    state.mode = mode === 'TOP' ? 'TOP' : 'CUE';
    if (state.mode === 'CUE') {
      state.pitch = 0;
      state.elev = elevForAspect();
    }
    if (state.mode === 'TOP') state.elev = TOP_ELEV_VB31;
  }

  function resetPitch() {
    state.pitch = 0;
    if (state.mode === 'CUE') state.elev = elevForAspect();
  }

  function setYaw(yaw) {
    state.yaw = yaw;
  }

  function addYaw(d) {
    state.yaw += d;
  }

  function addElev(d) {
    if (state.mode === 'TOP') return;
    if (!d) return;
    state.pitch = clamp((state.pitch || 0) + d / CUE_PITCH_SPAN, 0, 1);
  }

  function setPitch(p) {
    if (state.mode === 'TOP') return;
    state.pitch = clamp(p, 0, 1);
  }

  function setZoom(z) {
    state.zoom = clamp(z, ZOOM_MIN, ZOOM_MAX);
  }

  function mulZoom(scale) {
    state.zoom = clamp((state.zoom || 1) * scale, ZOOM_MIN, ZOOM_MAX);
  }

  function snapshot() {
    return {
      yaw: state.yaw,
      elev: state.elev,
      pitch: state.pitch || 0,
      dist: state.dist,
      zoom: state.zoom,
      mode: state.mode,
      upY: camera.up.y,
      pos: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      shot: state.shot ? { phase: state.shot.phase, yaw: state.shot.yaw } : null,
      fill: measureFill(),
    };
  }

  return {
    state, update, setMode, setYaw, addYaw, addElev, setPitch, resetPitch, setZoom, mulZoom,
    beginShot, beginSettle, releaseShot, measureFill, snapshot, applyPose, cuePose,
    elevForAspect, defaultYaw,
  };
}
