const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function boot(options) {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const duration = options.duration || 168;
  const store = 'crease-5-' + options.id;
  const play = (window.__PLAY = {
    id: options.id, ready: false, mode: 'run', err: '', lifts: 0,
    holding: false, live: 0, count: 0, ended: false,
  });

  let mode = 'run';
  let runT = 0;
  let score = 0;
  let best = 0;
  let w = 390;
  let h = 844;
  let shake = 0;
  let last = performance.now();
  try { best = Number(localStorage.getItem(store) || 0) || 0; } catch (e) { best = 0; }

  let AC = null;
  let noiseBuf = null;
  function ensureAudio() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      if (!AC) AC = new Ctor();
      if (AC.state === 'suspended') AC.resume();
    } catch (e) { AC = null; }
  }
  function noiseBuffer() {
    if (noiseBuf || !AC) return noiseBuf;
    const n = Math.floor(AC.sampleRate * 0.4);
    const buf = AC.createBuffer(1, n, AC.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < n; i++) {
      const white = Math.random() * 2 - 1;
      b = b * 0.96 + white * 0.04;
      d[i] = b * 2;
    }
    noiseBuf = buf;
    return buf;
  }
  function tone(freq, dur, gain, type) {
    if (!AC) return;
    const t = AC.currentTime;
    const o = AC.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.03), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(AC.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  function crackle(dur, freq, gain) {
    if (!AC) return;
    const t = AC.currentTime;
    const src = AC.createBufferSource();
    src.buffer = noiseBuffer();
    const f = AC.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(freq || 420, t);
    f.Q.value = 0.7;
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.04, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.16));
    src.connect(f).connect(g).connect(AC.destination);
    src.start(t);
    src.stop(t + (dur || 0.18));
  }

  const particles = [];
  function burst(x, y, color, n, speed) {
    const count = n || 12;
    for (let i = 0; i < count; i++) {
      if (particles.length > 220) return;
      const a = Math.random() * Math.PI * 2;
      const sp = (speed || 80) * (0.35 + Math.random());
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.28 + Math.random() * 0.35, age: 0,
        color: color || '#e2b07a', r: 2 + Math.random() * 4,
      });
    }
  }

  const gestures = new Map();
  const touchLive = new Set();
  let lastTouchEvent = -1e9;
  let lifts = 0;
  let game = null;

  function fingers() {
    const list = [];
    for (const g of gestures.values()) if (!g.button) list.push(g);
    list.sort((a, b) => a.t0 - b.t0);
    return list;
  }
  function hitButton(x, y) {
    if (x == null || y == null) return null;
    const stack = document.elementsFromPoint(x, y);
    for (const n of stack) {
      const b = n.closest && n.closest('[data-press]');
      if (b) return b;
    }
    for (const b of document.querySelectorAll('[data-press]')) {
      const r = b.getBoundingClientRect();
      if (r.width < 2) continue;
      if (x >= r.left - 28 && x <= r.right + 28 && y >= r.top - 28 && y <= r.bottom + 28) return b;
    }
    return null;
  }
  function beginGesture(id, x, y, pointerType) {
    if (gestures.has(id)) finishGesture(id, x, y, 'replaced');
    const g = {
      id, x, y, startX: x, startY: y, moved: 0, t0: performance.now(),
      button: hitButton(x, y), pointerType, done: false,
    };
    gestures.set(id, g);
    ensureAudio();
    return g;
  }
  function moveGesture(id, x, y) {
    let g = gestures.get(id);
    if (!g) g = beginGesture(id, x, y, id.startsWith('t') ? 'touch' : 'mouse');
    g.moved += Math.hypot(x - g.x, y - g.y);
    g.x = x;
    g.y = y;
    return g;
  }
  function pressButton(btn) {
    const act = btn && btn.dataset ? btn.dataset.press : '';
    if (act === 'restart') resetRun();
    else if (act === 'back') location.href = new URL('../', location.href).href;
    else if (act === 'mod' && game && game.toggleMod) game.toggleMod();
  }
  function finishGesture(id, x, y, reason) {
    const g = gestures.get(id);
    if (!g || g.done) return;
    g.done = true;
    gestures.delete(id);
    if (x != null) { g.x = x; g.y = y; }
    lifts += 1;
    play.lifts = lifts;
    try {
      const btn = g.button || (g.moved < 26 ? hitButton(g.x, g.y) : null);
      if (btn) pressButton(btn);
      else if (mode === 'run' && game && game.onLift) game.onLift(g);
    } catch (err) {
      const text = String(err && err.stack || err);
      if (play.err !== text) console.error(text);
      play.err = text;
    }
  }
  function onTouchStart(e) {
    lastTouchEvent = performance.now();
    touchLive.clear();
    for (let i = 0; i < e.touches.length; i++) touchLive.add(e.touches[i].identifier);
    const now = performance.now();
    for (const [id, g] of [...gestures.entries()]) {
      if (g.pointerType === 'touch' && id.startsWith('p') && now - g.t0 < 120) {
        g.done = true; gestures.delete(id);
      }
    }
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      beginGesture('t' + t.identifier, t.clientX, t.clientY, 'touch');
    }
  }
  function onTouchMove(e) {
    lastTouchEvent = performance.now();
    let across = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const g = moveGesture('t' + t.identifier, t.clientX, t.clientY);
      if (g && Math.abs(g.x - g.startX) > Math.abs(g.y - g.startY) + 8 && g.moved > 12) across = true;
    }
    if (across && e.cancelable) e.preventDefault();
  }
  function onTouchEnd(e) {
    lastTouchEvent = performance.now();
    const before = lifts;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      finishGesture('t' + t.identifier, t.clientX, t.clientY, e.type);
    }
    if (e.touches.length === 0) {
      for (const id of [...gestures.keys()]) {
        if (String(id).startsWith('t')) finishGesture(id, null, null, 'empty');
      }
      if (lifts === before) {
        for (const id of [...gestures.keys()]) {
          if (String(id).startsWith('p')) finishGesture(id, null, null, e.type);
        }
      }
    }
  }
  function pointerDup(e) {
    if (e.pointerType !== 'touch') return false;
    if (touchLive.size > 0) return true;
    return performance.now() - lastTouchEvent < 70;
  }
  window.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
  window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
  window.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
  window.addEventListener('touchcancel', onTouchEnd, { capture: true, passive: false });
  window.addEventListener('pointerdown', (e) => {
    if (pointerDup(e)) return;
    beginGesture('p' + e.pointerId, e.clientX, e.clientY, e.pointerType || 'mouse');
  }, true);
  window.addEventListener('pointermove', (e) => {
    const id = 'p' + e.pointerId;
    if (!gestures.has(id)) return;
    if (e.pointerType !== 'touch' && e.buttons === 0) { finishGesture(id, e.clientX, e.clientY, 'buttons'); return; }
    moveGesture(id, e.clientX, e.clientY);
  }, true);
  window.addEventListener('pointerup', (e) => {
    const id = 'p' + e.pointerId;
    if (!gestures.has(id)) return;
    if (pointerDup(e)) { gestures.delete(id); return; }
    finishGesture(id, e.clientX, e.clientY, e.type);
  }, true);
  window.addEventListener('pointercancel', (e) => {
    const id = 'p' + e.pointerId;
    if (gestures.has(id)) finishGesture(id, e.clientX, e.clientY, 'cancel');
  }, true);
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  function modOn() {
    try { return localStorage.getItem(store + '-mod') === '1'; } catch (e) { return false; }
  }

  const api = {
    get w() { return w; },
    get h() { return h; },
    get runT() { return runT; },
    get score() { return score; },
    get best() { return best; },
    get mode() { return mode; },
    get duration() { return duration; },
    finger: () => fingers()[0] || null,
    fingers,
    burst,
    shake(n) { shake = Math.min(10, Math.max(shake, n || 4)); },
    tone, crackle,
    addScore(n) { score = Math.max(0, Math.round(score + n)); },
    end: endRun,
    particles,
    acted: 0,
    lives: 4,
    goal: 0,
    act: 1,
    slowmo: 1,
    hintX: -1,
    hintY: 0,
    hintX2: 0,
    hintY2: 0,
    count: 0,
    stars: 0,
    actName: '',
    chain: 0,
    bestCombo: 0,
    modOn,
    clamp,
  };

  if (String(location.hash || '').indexOf('test') >= 0) {
    play.nudge = (s) => { runT += Number(s) || 0; };
  }

  function endRun(why) {
    if (mode !== 'run') return;
    if (api.acted < 1) return;
    if (why !== 'clear' && runT < 3) return;
    mode = 'end';
    document.body.dataset.mode = 'end';
    if (score > best) {
      best = score;
      try { localStorage.setItem(store, String(best)); } catch (e) { /* ignore */ }
    }
    try {
      const prev = Number(localStorage.getItem(store + '-stars') || 0) || 0;
      if ((api.stars || 0) > prev) localStorage.setItem(store + '-stars', String(api.stars));
      if (api.act >= 2) localStorage.setItem(store + '-unlock', '1');
    } catch (e) { /* ignore */ }
    if (game && game.onEnd) game.onEnd(why);
    gestures.clear();
  }

  function resetRun() {
    mode = 'run';
    runT = 0;
    score = 0;
    shake = 0;
    particles.length = 0;
    api.slowmo = 1;
    api.acted = 0;
    api.goal = 0;
    api.lives = 4;
    api.act = 1;
    api.stars = 0;
    api.chain = 0;
    api.hintX = -1;
    document.body.dataset.mode = 'run';
    if (game && game.reset) game.reset();
  }

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);
  game = options.create(api);
  if (game.reset) game.reset();

  function frame(now) {
    const raw = Math.min(0.05, (now - last) / 1000);
    const dt = raw * (api.slowmo > 0 && api.slowmo < 1 ? api.slowmo : 1);
    last = now;
    try {
      if (mode === 'run') {
        runT += dt;
        if (game && game.update) game.update(dt);
        if (mode === 'run' && api.acted >= 1 && runT >= duration) endRun('time');
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) { particles.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.98;
        p.vy *= 0.98;
      }
      shake = Math.max(0, shake - dt * 26);
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      if (game && game.draw) game.draw(ctx);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const k = 1 - p.age / p.life;
        ctx.globalAlpha = Math.min(0.55, 0.55 * k);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (1 + p.age * 2.2), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (api.slowmo > 0 && api.slowmo < 1 && game && game.veil) game.veil(ctx);
      ctx.restore();
      const f = fingers()[0];
      Object.assign(play, {
        ready: true, mode, runT, score, best, lifts, ended: mode !== 'run',
        acted: api.acted, lives: api.lives, goal: api.goal, wave: api.act,
        actName: api.actName || '', count: api.count || 0, chain: api.chain || 0,
        hintX: api.hintX, hintY: api.hintY, hintX2: api.hintX2, hintY2: api.hintY2,
        w, h, err: play.err, x: f ? f.x : 0, y: f ? f.y : 0,
      });
    } catch (err) {
      const text = String(err && err.stack || err);
      if (play.err !== text) console.error(text);
      play.err = text;
      play.ready = true;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if (location.hostname.endsWith('github.io') && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { scope: '../' }).catch(() => {});
  }
}

export { clamp };
