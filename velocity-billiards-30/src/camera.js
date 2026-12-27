/** 100% player-owned 3D camera: no auto-yaw, no shake, no inversion. */
import * as THREE from 'three';
import {
  HALF_W, HALF_L, RAIL_OUTER, ELEV_MIN, ELEV_MAX, POCKETS, clamp,
} from './constants.js';

const SAFE = { minX: 0.012, maxX: 0.988, minY: 0.028, maxY: 0.972 };
const TOP_ELEV_VB30 = 85 * Math.PI / 180;
const DIST_MIN = 2.4;
const DIST_MAX = 38;
const CUE_DIST_MIN = 1.35;
const CUE_DIST_MAX = 36;
const CUE_FILL_W = 0.94;
const CUE_FILL_H = 0.88;
const TOP_FILL = 0.94;
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

export function createCameraRig(camera) {
  const state = {
    mode: 'CUE',
    yaw: 0,
    elev: 32 * Math.PI / 180,
    dist: 4.6,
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
      return clamp(e, 80 * Math.PI / 180, TOP_ELEV_VB30);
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
    if (camera.aspect >= 1.85) return 36;
    if (camera.aspect >= 1.05) return 38;
    if (camera.aspect < 0.55) return 50;
    return 48;
  }

  function elevForAspect() {
    if (state.mode === 'TOP') return TOP_ELEV_VB30;
    if (camera.aspect >= 1.2) return 30 * Math.PI / 180;
    if (camera.aspect >= 1.05) return 30 * Math.PI / 180;
    return 78 * Math.PI / 180;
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

  function clothReadable() {
    for (const x of [-HALF_W, HALF_W]) {
      for (const z of [-HALF_L, HALF_L]) {
        const p = project(x, 0.03, z);
        if (!p.visible || p.x < 0.02 || p.x > 0.98 || p.y < 0.03 || p.y > 0.97) return false;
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
    return cx >= 0.38 && cx <= 0.62 && cy >= 0.36 && cy <= 0.64;
  }

  function cueFrameOk(m) {
    return clothReadable()
      && pocketsOnScreen() >= 6
      && m.pocketsVisible
      && tableCentered(m)
      && m.fillW <= 0.965
      && m.fillH <= 0.90
      && m.minX >= 0.01 && m.maxX <= 0.99
      && m.minY >= 0.02 && m.maxY <= 0.98;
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

  function cueLook(cue, yaw) {
    if (camera.aspect < 1.05) return { x: 0, z: 0 };
    const cx = cue ? cue.x : 0;
    const cz = cue ? cue.z : 3.03;
    const ahead = 2.45;
    return {
      x: cx * 0.16 + Math.sin(yaw) * ahead * 0.18,
      z: cz * 0.16 - Math.cos(yaw) * ahead * 0.18,
    };
  }

  function cueCamPose(cue, yaw, elev, dist, fov, look) {
    const e = clampElev(elev);
    const lk = look || cueLook(cue, yaw);
    const back = dist * Math.cos(e);
    if (camera.aspect < 1.05) {
      return {
        x: lk.x - Math.sin(yaw) * back,
        y: 0.08 + dist * Math.sin(e),
        z: lk.z + Math.cos(yaw) * back,
        lx: lk.x, ly: 0.02, lz: lk.z,
        fov, yaw, elev: e, dist,
      };
    }
    const cx = cue ? cue.x : 0;
    const cz = cue ? cue.z : 3.03;
    return {
      x: cx - Math.sin(yaw) * back,
      y: 0.10 + dist * Math.sin(e),
      z: cz + Math.cos(yaw) * back,
      lx: lk.x, ly: 0.02, lz: lk.z,
      fov, yaw, elev: e, dist,
    };
  }

  function centerCueLook(cue, yaw, elev, dist, fov, look) {
    const next = { x: look.x, z: look.z };
    for (let i = 0; i < 10; i++) {
      applyPose(cueCamPose(cue, yaw, elev, dist, fov, next));
      const m = measureFill();
      const cx = (m.minX + m.maxX) * 0.5;
      const cy = (m.minY + m.maxY) * 0.5;
      const dx = 0.50 - cx;
      const dy = 0.50 - cy;
      if (Math.abs(dx) < 0.006 && Math.abs(dy) < 0.006) break;
      camera.updateMatrixWorld();
      _right.setFromMatrixColumn(camera.matrixWorld, 0);
      _up.setFromMatrixColumn(camera.matrixWorld, 1);
      const scale = Math.max(1.2, dist) * 0.42;
      next.x += (-dx * _right.x + dy * _up.x) * scale;
      next.z += (-dx * _right.z + dy * _up.z) * scale;
      if (camera.aspect < 1.05) {
        next.x = clamp(next.x, -1.2, 1.2);
        next.z = clamp(next.z, -1.6, 1.6);
      } else {
        next.x = clamp(next.x, -HALF_W - 0.6, HALF_W + 0.6);
        next.z = clamp(next.z, -HALF_L - 0.6, HALF_L + 0.6);
      }
    }
    return next;
  }

  function fitCueDistance(cue, yaw, elev, fov, look) {
    const maxW = 0.95;
    const maxH = 0.88;
    let lo = CUE_DIST_MIN;
    let hi = CUE_DIST_MAX;
    let best = 5.4;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) * 0.5;
      applyPose(cueCamPose(cue, yaw, elev, mid, fov, look));
      const m = measureFill();
      best = mid;
      if (!cueFrameOk(m) || m.fillW > 0.95 || m.fillH > 0.88) lo = mid;
      else hi = mid;
    }
    applyPose(cueCamPose(cue, yaw, elev, best, fov, look));
    if (!cueFrameOk(measureFill()) && best < CUE_DIST_MAX) {
      for (let d = best; d <= CUE_DIST_MAX; d += 0.10) {
        applyPose(cueCamPose(cue, yaw, elev, d, fov, look));
        best = d;
        if (cueFrameOk(measureFill())) break;
      }
    } else {
      for (let d = best; d >= CUE_DIST_MIN; d -= 0.06) {
        applyPose(cueCamPose(cue, yaw, elev, d, fov, look));
        const m = measureFill();
        if (!cueFrameOk(m) || m.fillW > maxW || m.fillH > maxH) break;
        best = d;
        if (m.fillW >= CUE_FILL_W && m.fillH >= 0.70) break;
        if (m.fillH >= CUE_FILL_H && m.fillW >= 0.85) break;
        if (m.fillW >= 0.95 || m.fillH >= 0.88) break;
      }
    }
    return clamp(best, CUE_DIST_MIN, CUE_DIST_MAX);
  }

  function cuePose(cue) {
    const fov = fovForAspect();
    const elev = state.mode === 'CUE' ? (state.elev || elevForAspect()) : elevForAspect();
    let look = cueLook(cue, state.yaw);
    let fit = 5.2;
    for (let pass = 0; pass < 3; pass++) {
      fit = fitCueDistance(cue, state.yaw, elev, fov, look);
      look = centerCueLook(cue, state.yaw, elev, fit, fov, look);
    }
    fit = fitCueDistance(cue, state.yaw, elev, fov, look);
    const dist = clamp(fit * (state.zoom || 1), 0.85, CUE_DIST_MAX);
    const pose = cueCamPose(cue, state.yaw, elev, dist, fov, look);
    state.dist = dist;
    state.lookX = pose.lx;
    state.lookZ = pose.lz;
    state.cueX = cue ? cue.x : 0;
    state.cueZ = cue ? cue.z : 3.03;
    return pose;
  }

  function topPose() {
    const landscape = camera.aspect >= 1.05;
    const fov = landscape ? 32 : 38;
    const yaw = landscape ? Math.PI / 2 : 0;
    const elev = TOP_ELEV_VB30;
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
    const pose = cueCamPose(
      { x: shot.cueX, z: shot.cueZ },
      shot.yaw,
      elev,
      shot.dist,
      fov,
      { x: shot.lookX, z: shot.lookZ },
    );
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
    if (state.mode === 'TOP') state.elev = TOP_ELEV_VB30;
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
