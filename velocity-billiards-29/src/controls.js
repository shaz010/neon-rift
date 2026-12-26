/** Direct 1-finger aim, fine-aim, pinch-to-zoom, power slider, D-placement. */
import { clamp } from './constants.js';

export function createControls(canvas, api) {
  const pointers = new Map();
  let pinchDist = 0;
  let pinchActive = false;
  let aimId = null;
  let lastX = 0;
  let lastY = 0;
  let lastT = 0;
  let cueDown = false;
  const cueEl = document.getElementById('cue');
  const trackEl = document.getElementById('cuetrack');

  function capture(el, id) {
    try { el.setPointerCapture(id); } catch (_) {}
  }
  function release(el, id) {
    try {
      if (el.hasPointerCapture && el.hasPointerCapture(id)) el.releasePointerCapture(id);
    } catch (_) {}
  }

  function resetAll() {
    pointers.clear();
    pinchDist = 0;
    pinchActive = false;
    aimId = null;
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
    const dt = Math.min(0.05, (now - lastT) / 1000);
    api.aimMove(e.clientX - lastX, e.clientY - lastY, dt, e.clientX, e.clientY);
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
    api.aimUp();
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
    if (!api.canShoot()) return;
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

  return {
    resetAll,
    pointerCount: () => pointers.size,
    pinchActive: () => pinchActive,
  };
}

export function aimGain(fine, dt) {
  const base = fine ? 0.0024 : 0.0074;
  const slow = dt > 0 ? Math.min(1.15, 0.55 + dt * 8) : 1;
  return base * slow;
}
