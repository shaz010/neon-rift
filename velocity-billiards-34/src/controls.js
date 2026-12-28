/** Direct 1-finger aim, fine-aim, pinch-to-zoom, power slider, D-placement. */
import { clamp, angleDelta } from './constants.js';

const LIFT_LOOKBACK_MS = 55;
const LIFT_HISTORY_MS = 600;
const LIFT_MAX_RAD = 1.8 * Math.PI / 180;
const SLOW_PX_PER_MS = 0.25;
const FAST_PX_PER_MS = 0.55;
const SLOW_GEAR = 1 / 4.5;
const FINE_WHEEL_DEG = 3.0;
const PITCH_DEADZONE_PX = 12;

export function createControls(canvas, api) {
  const pointers = new Map();
  let pinchDist = 0;
  let pinchActive = false;
  let aimId = null;
  let lastX = 0;
  let lastY = 0;
  let lastT = 0;
  let strokeDx = 0;
  let strokeDy = 0;
  let pitchArmed = false;
  let cueDown = false;
  let fineDown = false;
  let fineLastY = 0;
  let fineScroll = 0;
  const aimHist = [];
  const fineHist = [];
  const cueEl = document.getElementById('cue');
  const trackEl = document.getElementById('cuetrack');
  const fineEl = document.getElementById('finewheel');
  const fineTrack = document.getElementById('finetrack');
  const fineTicks = document.getElementById('fineticks');

  function capture(el, id) {
    try { el.setPointerCapture(id); } catch (_) {}
  }
  function release(el, id) {
    try {
      if (el.hasPointerCapture && el.hasPointerCapture(id)) el.releasePointerCapture(id);
    } catch (_) {}
  }

  function pushHist(hist, yaw) {
    const now = performance.now();
    hist.push({ t: now, yaw });
    while (hist.length && now - hist[0].t > LIFT_HISTORY_MS) hist.shift();
  }

  function lockFromHist(hist, current) {
    if (!hist.length) return current;
    const targetT = performance.now() - LIFT_LOOKBACK_MS;
    let sample = hist[0];
    for (const s of hist) {
      if (s.t <= targetT) sample = s;
      else break;
    }
    const delta = Math.abs(angleDelta(current, sample.yaw));
    if (delta < LIFT_MAX_RAD) return sample.yaw;
    return current;
  }

  function paintFineTicks() {
    if (!fineTicks) return;
    const h = fineTrack ? fineTrack.clientHeight : 80;
    fineTicks.style.backgroundPosition = `0 ${fineScroll}px`;
    fineTicks.style.height = (h + 24) + 'px';
  }

  function resetAll() {
    pointers.clear();
    pinchDist = 0;
    pinchActive = false;
    aimId = null;
    aimHist.length = 0;
    fineHist.length = 0;
    fineDown = false;
    strokeDx = 0;
    strokeDy = 0;
    pitchArmed = false;
    if (cueDown) cueRelease();
    api.placeDrag(false);
  }

  function resumeAim() {
    if (pointers.size !== 1) return false;
    const [id, pt] = [...pointers.entries()][0];
    pinchDist = 0;
    pinchActive = false;
    aimId = id;
    lastX = pt.x;
    lastY = pt.y;
    lastT = performance.now();
    strokeDx = 0;
    strokeDy = 0;
    pitchArmed = false;
    api.aimDown(pt.x, pt.y);
    return true;
  }

  function onDown(e) {
    if (e.target !== canvas) return;
    api.unlockAudio();
    capture(canvas, e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size >= 2) {
      const pts = [...pointers.values()];
      pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchActive = true;
      aimId = null;
      return;
    }
    aimId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    lastT = performance.now();
    strokeDx = 0;
    strokeDy = 0;
    pitchArmed = false;
    aimHist.length = 0;
    pushHist(aimHist, api.currentYaw());
    api.aimDown(e.clientX, e.clientY);
  }

  function onMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size >= 2) {
      const pts = [...pointers.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchDist > 0) {
        const scale = pinchDist / Math.max(12, d);
        api.pinch(scale);
      }
      pinchDist = d;
      pinchActive = true;
      return;
    }
    if (pinchActive) {
      resumeAim();
      return;
    }
    if (aimId != null && e.pointerId !== aimId) return;
    const now = performance.now();
    const dtMs = Math.max(1, now - lastT);
    const dt = Math.min(0.05, dtMs / 1000);
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    strokeDx += dx;
    strokeDy += dy;
    if (!pitchArmed) {
      const vert = Math.abs(strokeDy);
      const horiz = Math.abs(strokeDx);
      const sampleHoriz = Math.abs(dx) > Math.abs(dy) * 1.65;
      const strokeHoriz = horiz > vert * 1.35;
      if (!(sampleHoriz && strokeHoriz) && vert >= PITCH_DEADZONE_PX && vert >= horiz * 0.42) {
        pitchArmed = true;
      }
    }
    const pitchDy = pitchArmed ? dy : 0;
    const speed = Math.hypot(dx, dy) / dtMs;
    api.aimMove(dx, pitchDy, dt, e.clientX, e.clientY, speed);
    pushHist(aimHist, api.currentYaw());
    lastX = e.clientX;
    lastY = e.clientY;
    lastT = now;
  }

  function onUp(e) {
    if (!pointers.has(e.pointerId) && aimId !== e.pointerId) return;
    pointers.delete(e.pointerId);
    release(canvas, e.pointerId);
    if (pointers.size >= 2) {
      pinchActive = true;
      aimId = null;
      return;
    }
    if (pointers.size === 1) {
      resumeAim();
      return;
    }
    pinchDist = 0;
    pinchActive = false;
    aimId = null;
    strokeDx = 0;
    strokeDy = 0;
    pitchArmed = false;
    const locked = lockFromHist(aimHist, api.currentYaw());
    aimHist.length = 0;
    api.aimUp(locked);
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('lostpointercapture', onUp);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('blur', resetAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetAll();
  });

  function powerFromY(clientY) {
    const rect = trackEl.getBoundingClientRect();
    const buttH = document.getElementById('cuebutt').offsetHeight || 24;
    const travel = Math.max(1, rect.height - buttH - 4);
    const y = clientY - rect.top - buttH * 0.5;
    return clamp(y / travel, 0, 1);
  }

  function cueRelease() {
    if (!cueDown) return;
    cueDown = false;
    api.cueRelease();
  }

  cueEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    api.unlockAudio();
    if (!api.canShoot() || cueEl.classList.contains('off')) return;
    cueDown = true;
    capture(cueEl, e.pointerId);
    api.setPower(powerFromY(e.clientY), true);
  });
  cueEl.addEventListener('pointermove', (e) => {
    if (!cueDown) return;
    e.preventDefault();
    api.setPower(powerFromY(e.clientY), true);
  });
  cueEl.addEventListener('pointerup', (e) => { e.stopPropagation(); cueRelease(); });
  cueEl.addEventListener('pointercancel', cueRelease);
  cueEl.addEventListener('lostpointercapture', cueRelease);

  function fineEnabled() {
    return fineEl && !fineEl.classList.contains('off') && api.canFineAim();
  }

  function fineDelta(dy) {
    const h = Math.max(1, fineEl.getBoundingClientRect().height);
    return -(dy / h) * (FINE_WHEEL_DEG * Math.PI / 180);
  }

  if (fineEl) {
    fineEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      api.unlockAudio();
      if (!fineEnabled()) return;
      fineDown = true;
      fineLastY = e.clientY;
      fineHist.length = 0;
      capture(fineEl, e.pointerId);
      pushHist(fineHist, api.currentYaw());
    });
    fineEl.addEventListener('pointermove', (e) => {
      if (!fineDown) return;
      e.preventDefault();
      e.stopPropagation();
      const dy = e.clientY - fineLastY;
      fineLastY = e.clientY;
      fineScroll += dy;
      paintFineTicks();
      api.fineAim(fineDelta(dy));
      pushHist(fineHist, api.currentYaw());
    });
    const fineUp = (e) => {
      if (!fineDown) return;
      e.stopPropagation();
      fineDown = false;
      const locked = lockFromHist(fineHist, api.currentYaw());
      fineHist.length = 0;
      api.aimUp(locked);
    };
    fineEl.addEventListener('pointerup', fineUp);
    fineEl.addEventListener('pointercancel', fineUp);
    fineEl.addEventListener('lostpointercapture', fineUp);
  }

  return {
    resetAll,
    pointerCount: () => pointers.size,
    pinchActive: () => pinchActive,
  };
}

export function aimGain(fine, dt, speed) {
  const base = fine ? 0.0024 : 0.0074;
  let gear = 1;
  if (speed != null && Number.isFinite(speed)) {
    if (speed <= SLOW_PX_PER_MS) gear = SLOW_GEAR;
    else if (speed < FAST_PX_PER_MS) {
      const u = (speed - SLOW_PX_PER_MS) / (FAST_PX_PER_MS - SLOW_PX_PER_MS);
      const s = u * u * (3 - 2 * u);
      gear = SLOW_GEAR + (1 - SLOW_GEAR) * s;
    }
  }
  return base * gear;
}

export function liftLockYaw(current, hist, nowMs) {
  if (!hist || !hist.length) return current;
  const targetT = (nowMs == null ? performance.now() : nowMs) - LIFT_LOOKBACK_MS;
  let sample = hist[0];
  for (const s of hist) {
    if (s.t <= targetT) sample = s;
    else break;
  }
  const delta = Math.abs(angleDelta(current, sample.yaw));
  if (delta < LIFT_MAX_RAD) return sample.yaw;
  return current;
}
