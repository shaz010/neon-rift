/** 100% player-owned 3D camera: no auto-yaw, no shake, no inversion. */
import * as THREE from 'three';
import {
  HALF_W, HALF_L, RAIL_OUTER, ELEV_MIN, ELEV_MAX, FILL_TARGET, POCKETS, clamp,
} from './constants.js';

const SAFE = { minX: 0.02, maxX: 0.98, minY: 0.08, maxY: 0.90 };
const TOP_ELEV_VB29 = 85 * Math.PI / 180;
const DIST_MIN = 3.6;
const DIST_MAX = 38;
const CUE_DIST_MIN = 2.35;
const CUE_DIST_MAX = 36;
const CUE_FILL_TARGET = 0.82;
const CUE_FILL_MIN = 0.72;
const CUE_FILL_MAX = 0.88;

export function createCameraRig(camera) {
  const state = {
    mode: 'CUE',
    yaw: 0,
    elev: 26 * Math.PI / 180,
    dist: 5.4,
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
      return clamp(e, 80 * Math.PI / 180, TOP_ELEV_VB29);
    }
    return clamp(e, ELEV_MIN, ELEV_MAX);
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
    if (camera.aspect >= 1.85) return 40;
    if (camera.aspect >= 1.05) return 40;
    if (camera.aspect < 0.55) return 42;
    return 42;
  }

  function elevForAspect() {
    if (state.mode === 'TOP') return TOP_ELEV_VB29;
    if (camera.aspect >= 1.2) return 26 * Math.PI / 180;
    if (camera.aspect >= 1.05) return 28 * Math.PI / 180;
    return 56 * Math.PI / 180;
  }

  function defaultYaw() {
    return camera.aspect >= 1.05 ? Math.PI / 2 : 0;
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
    const pad = 0.004;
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

  function frameOverflow(m) {
    const maxFillH = SAFE.maxY - SAFE.minY - 0.03;
    const maxFillW = SAFE.maxX - SAFE.minX - 0.03;
    return !m.cornersPadded || !m.pocketsVisible
      || m.fillW > maxFillW || m.fillH > maxFillH;
  }

  function clothReadable() {
    for (const x of [-HALF_W, HALF_W]) {
      for (const z of [-HALF_L, HALF_L]) {
        const p = project(x, 0.03, z);
        if (!p.visible || p.x < 0.03 || p.x > 0.97 || p.y < 0.05 || p.y > 0.95) return false;
      }
    }
    return true;
  }

  function pocketsOnScreen() {
    let n = 0;
    for (const pocket of POCKETS) {
      const s = project(pocket.x, 0.04, pocket.z);
      if (s.visible && s.x >= 0.0 && s.x <= 1.0 && s.y >= 0.02 && s.y <= 0.98) n += 1;
    }
    return n;
  }

  function tableCentered(m) {
    const cx = (m.minX + m.maxX) * 0.5;
    const cy = (m.minY + m.maxY) * 0.5;
    return cx >= 0.40 && cx <= 0.60 && cy >= 0.38 && cy <= 0.66;
  }

  function cueFrameOk(m) {
    return clothReadable()
      && pocketsOnScreen() >= 5
      && tableCentered(m)
      && m.fillW <= 0.88
      && m.fillH <= 0.88
      && m.minX >= 0.02 && m.maxX <= 0.98
      && m.minY >= 0.06 && m.maxY <= 0.95;
  }

  function fitDistance(yaw, elev, fov, lookX, lookZ) {
    let lo = DIST_MIN;
    let hi = DIST_MAX;
    let best = 10;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) * 0.5;
      const pose = orbitPose(lookX, 0.04, lookZ, yaw, elev, mid, lookX, 0.02, lookZ, fov);
      applyPose(pose);
      const m = measureFill();
      best = mid;
      const overflow = frameOverflow(m);
      if (m.fill > FILL_TARGET || overflow) lo = mid;
      else hi = mid;
    }
    applyPose(orbitPose(lookX, 0.04, lookZ, yaw, elev, best, lookX, 0.02, lookZ, fov));
    if (frameOverflow(measureFill()) && best < DIST_MAX) {
      for (let d = best; d <= DIST_MAX; d += 0.25) {
        applyPose(orbitPose(lookX, 0.04, lookZ, yaw, elev, d, lookX, 0.02, lookZ, fov));
        best = d;
        if (!frameOverflow(measureFill())) break;
      }
    } else {
      for (let d = best; d >= DIST_MIN; d -= 0.18) {
        applyPose(orbitPose(lookX, 0.04, lookZ, yaw, elev, d, lookX, 0.02, lookZ, fov));
        const m = measureFill();
        if (frameOverflow(m)) break;
        best = d;
        if (m.fill >= FILL_TARGET) break;
      }
    }
    return clamp(best, DIST_MIN, DIST_MAX);
  }

  function cueLook(cue, yaw) {
    const cx = cue ? cue.x : 0;
    const cz = cue ? cue.z : 3.03;
    const ahead = camera.aspect >= 1.05 ? 2.35 : 2.05;
    const ax = cx + Math.sin(yaw) * ahead;
    const az = cz - Math.cos(yaw) * ahead;
    return {
      x: ax * 0.12,
      z: az * 0.12,
    };
  }

  function cueCamPose(cue, yaw, elev, dist, fov) {
    const e = clampElev(elev);
    const cx = cue ? cue.x : 0;
    const cz = cue ? cue.z : 3.03;
    const look = cueLook(cue, yaw);
    const back = dist * Math.cos(e);
    return {
      x: cx - Math.sin(yaw) * back,
      y: 0.08 + dist * Math.sin(e),
      z: cz + Math.cos(yaw) * back,
      lx: look.x, ly: 0.02, lz: look.z,
      fov, yaw, elev: e, dist,
    };
  }

  function fitCueDistance(cue, yaw, elev, fov) {
    let lo = CUE_DIST_MIN;
    let hi = CUE_DIST_MAX;
    let best = 6.2;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) * 0.5;
      applyPose(cueCamPose(cue, yaw, elev, mid, fov));
      const m = measureFill();
      best = mid;
      if (!cueFrameOk(m) || m.fill > CUE_FILL_TARGET) lo = mid;
      else hi = mid;
    }
    applyPose(cueCamPose(cue, yaw, elev, best, fov));
    if (!cueFrameOk(measureFill()) && best < CUE_DIST_MAX) {
      for (let d = best; d <= CUE_DIST_MAX; d += 0.12) {
        applyPose(cueCamPose(cue, yaw, elev, d, fov));
        best = d;
        if (cueFrameOk(measureFill())) break;
      }
    } else {
      for (let d = best; d >= CUE_DIST_MIN; d -= 0.08) {
        applyPose(cueCamPose(cue, yaw, elev, d, fov));
        const m = measureFill();
        if (!cueFrameOk(m)) break;
        best = d;
        if (m.fill >= CUE_FILL_TARGET) break;
      }
    }
    return clamp(best, CUE_DIST_MIN, CUE_DIST_MAX);
  }

  function cuePose(cue) {
    const fov = fovForAspect();
    const elev = state.mode === 'CUE' ? (state.elev || elevForAspect()) : elevForAspect();
    const fit = fitCueDistance(cue, state.yaw, elev, fov);
    const dist = clamp(fit * (state.zoom || 1), 0.85, CUE_DIST_MAX);
    const pose = cueCamPose(cue, state.yaw, elev, dist, fov);
    state.dist = dist;
    state.lookX = pose.lx;
    state.lookZ = pose.lz;
    state.cueX = cue ? cue.x : 0;
    state.cueZ = cue ? cue.z : 3.03;
    return pose;
  }

  function topPose() {
    const landscape = camera.aspect >= 1.05;
    const fov = landscape ? 34 : 40;
    const yaw = landscape ? Math.PI / 2 : 0;
    const elev = TOP_ELEV_VB29;
    const dist = fitDistance(yaw, elev, fov, 0, 0);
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
    const fit = fitDistance(state.yaw, elev, fov, 0, lookZ);
    const dist = clamp(fit * (state.zoom || 1), 0.85, DIST_MAX);
    state.dist = dist;
    state.lookX = 0;
    state.lookZ = lookZ;
    return orbitPose(0, 0.08, lookZ, state.yaw, elev, dist, 0, 0.04, lookZ, fov);
  }

  function beginShot(yaw) {
    state.shot = {
      phase: 'hold',
      yaw,
      elev: state.elev,
      dist: state.dist,
      lookX: state.lookX,
      lookZ: state.lookZ,
      cueX: state.cueX,
      cueZ: state.cueZ,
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
    const fov = fovForAspect();
    const elev = clamp(shot.elev + 4 * Math.PI / 180, ELEV_MIN, 62 * Math.PI / 180);
    const pose = cueCamPose({ x: shot.cueX, z: shot.cueZ }, shot.yaw, elev, shot.dist, fov);
    pose.lx = shot.lookX;
    pose.lz = shot.lookZ;
    return pose;
  }

  function update(dt, ctx) {
    const { started, placing, cue, watching, aim } = ctx;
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
      state.elev = elevForAspect();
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
    if (state.mode === 'CUE') state.elev = elevForAspect();
    if (state.mode === 'TOP') state.elev = TOP_ELEV_VB29;
  }

  function setYaw(yaw) {
    state.yaw = yaw;
  }

  function addYaw(d) {
    state.yaw += d;
  }

  function addElev(d) {
    if (state.mode === 'TOP') return;
    state.elev = clampElev(state.elev + d);
  }

  function setZoom(z) {
    state.zoom = clamp(z, 0.28, 2.4);
  }

  function mulZoom(scale) {
    state.zoom = clamp((state.zoom || 1) * scale, 0.28, 2.4);
  }

  function snapshot() {
    return {
      yaw: state.yaw,
      elev: state.elev,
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
    state, update, setMode, setYaw, addYaw, addElev, setZoom, mulZoom,
    beginShot, beginSettle, releaseShot, measureFill, snapshot, applyPose, cuePose,
    elevForAspect, defaultYaw,
  };
}
