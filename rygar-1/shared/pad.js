export function bind() {
  const map = new Map();
  const taps = [];
  const touchLive = new Set();
  let lastTouch = -1e9;
  let AC = null;
  let noiseBuf = null;

  function ensure() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      if (!AC) AC = new Ctor();
      if (AC.state === 'suspended') AC.resume();
    } catch (e) { AC = null; }
  }
  function down(id, x, y, type) {
    map.set(id, { id, x, y, sx: x, sy: y, moved: 0, t0: performance.now(), type, jumped: false });
    ensure();
  }
  function move(id, x, y) {
    const g = map.get(id);
    if (!g) return;
    g.moved += Math.hypot(x - g.x, y - g.y);
    g.x = x;
    g.y = y;
  }
  function up(id, x, y) {
    const g = map.get(id);
    if (!g) return;
    map.delete(id);
    if (x != null) { g.x = x; g.y = y; }
    g.age = (performance.now() - g.t0) / 1000;
    if (g.moved < 22 && g.age < 0.35) taps.push(g);
  }
  function note(e) {
    lastTouch = performance.now();
    touchLive.clear();
    for (let i = 0; i < e.touches.length; i++) touchLive.add(e.touches[i].identifier);
  }
  function dup(e) {
    if (e.pointerType !== 'touch') return false;
    return touchLive.size > 0 || performance.now() - lastTouch < 70;
  }
  window.addEventListener('touchstart', (e) => {
    note(e);
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      down('t' + t.identifier, t.clientX, t.clientY, 'touch');
    }
  }, { capture: true, passive: true });
  window.addEventListener('touchmove', (e) => {
    note(e);
    let across = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const id = 't' + t.identifier;
      const g = map.get(id);
      move(id, t.clientX, t.clientY);
      if (g && Math.abs(t.clientX - g.sx) > Math.abs(t.clientY - g.sy) + 10 && g.moved > 14) across = true;
    }
    if (across && e.cancelable) e.preventDefault();
  }, { capture: true, passive: false });
  function endTouch(e) {
    note(e);
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      up('t' + t.identifier, t.clientX, t.clientY);
    }
  }
  window.addEventListener('touchend', endTouch, { capture: true, passive: true });
  window.addEventListener('touchcancel', endTouch, { capture: true, passive: true });
  window.addEventListener('pointerdown', (e) => {
    if (dup(e)) return;
    down('p' + e.pointerId, e.clientX, e.clientY, e.pointerType || 'mouse');
  }, true);
  window.addEventListener('pointermove', (e) => {
    const id = 'p' + e.pointerId;
    if (!map.has(id)) return;
    if (e.pointerType !== 'touch' && e.buttons === 0) { up(id, e.clientX, e.clientY); return; }
    move(id, e.clientX, e.clientY);
  }, true);
  window.addEventListener('pointerup', (e) => {
    const id = 'p' + e.pointerId;
    if (!map.has(id)) return;
    if (dup(e)) { map.delete(id); return; }
    up(id, e.clientX, e.clientY);
  }, true);
  window.addEventListener('pointercancel', (e) => up('p' + e.pointerId, e.clientX, e.clientY), true);
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  function tone(freq, dur, gain, type) {
    if (!AC) return;
    const t = AC.currentTime;
    const o = AC.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.04), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(AC.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  function noise(freq, dur, gain) {
    if (!AC) return;
    if (!noiseBuf) {
      const n = Math.floor(AC.sampleRate * 0.3);
      const buf = AC.createBuffer(1, n, AC.sampleRate);
      const d = buf.getChannelData(0);
      let b = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        b = b * 0.94 + w * 0.06;
        d[i] = b * 2;
      }
      noiseBuf = buf;
    }
    const t = AC.currentTime;
    const src = AC.createBufferSource();
    src.buffer = noiseBuf;
    const f = AC.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(freq || 300, t);
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.05, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(AC.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  return {
    fingers() {
      const list = [];
      const now = performance.now();
      for (const g of map.values()) {
        list.push(g);
        g.age = (now - g.t0) / 1000;
      }
      return list;
    },
    drainTaps() {
      const t = taps.slice();
      taps.length = 0;
      return t;
    },
    tone,
    noise,
    hitButton(x, y) {
      if (x == null) return null;
      const stack = document.elementsFromPoint(x, y);
      for (const n of stack) {
        const b = n.closest && n.closest('[data-press]');
        if (b) return b;
      }
      for (const b of document.querySelectorAll('[data-press]')) {
        const r = b.getBoundingClientRect();
        if (r.width < 2) continue;
        if (x >= r.left - 24 && x <= r.right + 24 && y >= r.top - 24 && y <= r.bottom + 24) return b;
      }
      return null;
    },
  };
}
