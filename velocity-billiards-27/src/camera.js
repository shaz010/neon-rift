/** 100% player-owned 3D camera: no auto-yaw, no shake, no inversion. */
import * as THREE from 'three';
import {
  HALF_W, HALF_L, RAIL_OUTER, ELEV_MIN, ELEV_MAX, TOP_ELEV, FILL_TARGET, POCKETS, R, clamp,
} from './constants.js';

export function createCameraRig(camera) {
  const state = {
    mode: 'CUE',
    yaw: 0,
    elev: 52 * Math.PI / 180,
    dist: 8.2,
    zoom: 1,
    lookX: 0,
    lookZ: 0,
    shot: null,
    settleT: 0,
    frozen: false,
  };

  function clampElev(e) {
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
    if (camera.aspect >= 1.05) return 42;
    if (camera.aspect < 0.55) return 48;
    return 46;
  }

  function elevForAspect() {
    if (camera.aspect >= 1.2) return 74 * Math.PI / 180;
    if (camera.aspect >= 1.05) return 70 * Math.PI / 180;
    return 74 * Math.PI / 180;
  }

  function defaultYaw() {
    return camera.aspect >= 1.05 ? Math.PI / 2 : 0;
  }

  function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return { x: (v.x + 1) * 0.5, y: (1 - v.y) * 0.5, z: v.z, visible: v.z > -1 && v.z < 1 };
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
        onScreen: s.visible && s.x >= 0.01 && s.x <= 0.99 && s.y >= 0.01 && s.y <= 0.99,
      };
    });
    return {
      fillW, fillH, fill: Math.max(fillW, fillH),
      pockets,
      pocketsVisible: pockets.every((p) => p.onScreen),
    };
  }

  function fitDistance(yaw, elev, fov, lookX, lookZ) {
    let lo = 3.2;
    let hi = 18;
    let best = 8;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) * 0.5;
      const pose = orbitPose(lookX, 0.04, lookZ, yaw, elev, mid, lookX, 0.02, lookZ, fov);
      applyPose(pose);
      const m = measureFill();
      best = mid;
      const overflow = m.fillW > 0.86 || m.fillH > 0.86 || !m.pocketsVisible;
      if (m.fill > FILL_TARGET || overflow) lo = mid;
      else hi = mid;
    }
    return clamp(best, 4.2, 22);
  }

  function defaultLook() {
    return { x: 0, z: 0 };
  }

  function cuePose(cue) {
    const fov = fovForAspect();
    const elev = state.mode === 'CUE' ? (state.elev || elevForAspect()) : elevForAspect();
    const look = defaultLook();
    const fit = fitDistance(state.yaw, elev, fov, look.x, look.z);
    const dist = clamp(fit * (state.zoom || 1), 0.85, 22);
    let lx = look.x;
    let lz = look.z;
    if (cue && state.zoom < 0.92) {
      const t = clamp((0.92 - state.zoom) / 0.5, 0, 1);
      lx = look.x + (cue.x - look.x) * t;
      lz = look.z + (cue.z - look.z) * t;
    }
    state.dist = dist;
    state.lookX = lx;
    state.lookZ = lz;
    return orbitPose(lx, 0.05, lz, state.yaw, elev, dist, lx, 0.02, lz, fov);
  }

  function topPose() {
    const landscape = camera.aspect >= 1.05;
    const fov = landscape ? 34 : 38;
    const yaw = landscape ? Math.PI / 2 : 0;
    const elev = TOP_ELEV;
    let dist = landscape ? 11.4 : 13.6;
    for (let i = 0; i < 10; i++) {
      const pose = orbitPose(0, 0.02, 0, yaw, elev, dist, 0, 0.02, 0, fov);
      applyPose(pose);
      const m = measureFill();
      if (m.fill > 0.86) dist *= 1.04;
      else if (m.fill < 0.78) dist *= 0.96;
      else break;
    }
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

  function beginShot(yaw) {
    state.shot = {
      phase: 'hold',
      yaw,
      elev: state.elev,
      dist: state.dist,
      lookX: state.lookX,
      lookZ: state.lookZ,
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

  function update(dt, ctx) {
    const { started, placing, cue, watching, aim } = ctx;
    camera.up.set(0, 1, 0);

    if (!started) {
      applyPose(titlePose());
      return;
    }

    if (placing) {
      const pose = orbitPose(0, 0.08, 3.4, state.yaw, 50 * Math.PI / 180, camera.aspect < 0.85 ? 5.4 : 4.8, 0, 0.04, 3.2, fovForAspect());
      applyPose(pose);
      return;
    }

    if (state.shot && (watching || state.shot.phase === 'hold')) {
      const shot = state.shot;
      const fov = fovForAspect();
      const elev = clamp(shot.elev + 4 * Math.PI / 180, ELEV_MIN, 62 * Math.PI / 180);
      const dist = Math.max(shot.dist, fitDistance(shot.yaw, elev, fov, 0, 0) * 0.98);
      const pose = orbitPose(0, 0.05, 0, shot.yaw, elev, dist, 0, 0.02, 0, fov);
      applyPose(pose);
      return;
    }

    if (state.shot && state.shot.phase === 'settle') {
      state.settleT += dt;
      const t = clamp(state.settleT / 0.55, 0, 1);
      const u = t * t * (3 - 2 * t);
      state.yaw = aim;
      state.elev = elevForAspect();
      const target = state.mode === 'TOP' ? topPose() : cuePose(cue);
      const from = orbitPose(0, 0.05, 0, state.shot.yaw, state.shot.elev, state.shot.dist, 0, 0.02, 0, fovForAspect());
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

    if (state.mode === 'TOP') {
      applyPose(topPose());
      return;
    }

    applyPose(cuePose(cue));
  }

  function setMode(mode) {
    state.mode = mode === 'TOP' ? 'TOP' : 'CUE';
    if (state.mode === 'CUE') state.elev = elevForAspect();
  }

  function setYaw(yaw) {
    state.yaw = yaw;
  }

  function addYaw(d) {
    state.yaw += d;
  }

  function addElev(d) {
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
