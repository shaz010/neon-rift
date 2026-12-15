const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function hexAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

export function mount(options) {
  const canvas = $('c');
  const g2 = canvas.getContext('2d');
  const play = (window.__PLAY = {
    id: options.id, ready: false, mode: 'run', err: '', lifts: 0, holding: false, live: 0,
  });

  let mode = 'run';
  let runT = 0;
  let score = 0;
  let best = 0;
  let shown = -1;
  let callUntil = 0;
  let shake = 0;
  let w = 440, h = 956;
  const duration = options.duration || 72;
  const key = 'crease-4-' + options.id;
  try { best = Number(localStorage.getItem(key) || 0) || 0; } catch (e) { best = 0; }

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
  function noise() {
    if (noiseBuf || !AC) return noiseBuf;
    const n = Math.floor(AC.sampleRate);
    const buf = AC.createBuffer(1, n, AC.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b = b * 0.97 + w * 0.03;
      d[i] = b * 2;
    }
    noiseBuf = buf;
    return buf;
  }
  function env(peak, dur) {
    const t = AC.currentTime;
    const gain = AC.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return gain;
  }
  const sfx = {
    tone(freq, dur, gain) {
      if (!AC) return;
      const t = AC.currentTime;
      const o = AC.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      const g = env(gain, dur);
      o.connect(g).connect(AC.destination);
      o.start(t); o.stop(t + dur + 0.02);
    },
    bloom() { sfx.tone(320, 0.12, 0.03); sfx.tone(480, 0.14, 0.018); },
    skim() { sfx.tone(540, 0.06, 0.016); },
    miss() { sfx.tone(140, 0.08, 0.02); },
    pop() {
      if (!AC) return;
      const t = AC.currentTime;
      const src = AC.createBufferSource();
      src.buffer = noise();
      const f = AC.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(420, t);
      const g = env(0.03, 0.12);
      src.connect(f).connect(g).connect(AC.destination);
      src.start(t); src.stop(t + 0.14);
    },
  };

  const particles = [];
  function burst(x, y, color, n) {
    const count = n || 14;
    for (let i = 0; i < count; i++) {
      if (particles.length > 200) return;
      const a = Math.random() * Math.PI * 2;
      const sp = 20 + Math.random() * 70;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.35 + Math.random() * 0.35, age: 0,
        color: color || '#e2b56a', r: 2 + Math.random() * 3.5,
      });
    }
  }
  function addShake(amount) { shake = Math.min(7, Math.max(shake, amount)); }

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
  function finger() { return fingers()[0] || null; }
  function hitButton(x, y, slop) {
    if (x == null || y == null) return null;
    const stack = document.elementsFromPoint(x, y);
    for (const n of stack) {
      const b = n.closest && n.closest('[data-press]');
      if (b) return b;
    }
    const pad = slop == null ? 28 : slop;
    for (const b of document.querySelectorAll('[data-press]')) {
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
      button, pointerType, done: false,
      samples: [{ t: performance.now(), x, y }],
    };
    gestures.set(id, g);
    ensureAudio();
    return g;
  }
  function moveGesture(id, x, y) {
    let g = gestures.get(id);
    if (!g) g = beginGesture(id, x, y, id.startsWith('t') ? 'touch' : 'mouse');
    g.moved += Math.hypot(x - g.x, y - g.y);
    g.x = x; g.y = y;
    g.samples.push({ t: performance.now(), x, y });
    if (g.samples.length > 24) g.samples.shift();
    if (!g.button && game && game.onMove && mode === 'run') game.onMove(g);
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
    else if (act === 'mod') {
      try {
        if (localStorage.getItem('crease-4-unlock') !== '1') return;
        const on = localStorage.getItem('crease-4-mod') === '1';
        localStorage.setItem('crease-4-mod', on ? '0' : '1');
      } catch (e) { /* ignore */ }
      paintMod();
    }
  }
  function quietDrop(id) {
    const g = gestures.get(id);
    if (!g || g.done) return;
    g.done = true;
    gestures.delete(id);
    play.holding = gestures.size > 0;
    play.live = gestures.size;
  }
  function finishGesture(id, x, y, reason) {
    const g = gestures.get(id);
    if (!g || g.done) return;
    g.done = true;
    gestures.delete(id);
    if (x != null) { g.x = x; g.y = y; }
    g.reason = reason;
    lifts += 1;
    play.lifts = lifts;
    try {
      const btn = resolveButton(g);
      if (btn) pressButton(btn);
      else if (game && game.onLift && mode === 'run') game.onLift(g);
    } catch (err) {
      const text = String(err && err.stack || err);
      if (play.err !== text) console.error(text);
      play.err = text;
    }
    play.holding = gestures.size > 0;
    play.live = gestures.size;
  }
  function reconcileTouches(list) {
    const live = new Set();
    for (let i = 0; i < list.length; i++) live.add(list[i].identifier);
    for (const id of [...gestures.keys()]) {
      if (id.startsWith('t') && !live.has(Number(id.slice(1)))) finishGesture(id, null, null, 'reconcile');
    }
  }
  function noteTouch(e) {
    lastTouchEvent = performance.now();
    touchLive.clear();
    for (let i = 0; i < e.touches.length; i++) touchLive.add(e.touches[i].identifier);
  }
  function onTouchStart(e) {
    noteTouch(e);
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
    reconcileTouches(e.touches);
    play.holding = gestures.size > 0;
    play.live = gestures.size;
  }
  function onTouchMove(e) {
    noteTouch(e);
    let across = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const g = moveGesture('t' + t.identifier, t.clientX, t.clientY);
      if (g && Math.abs(g.x - g.startX) > Math.abs(g.y - g.startY) + 8 && g.moved > 12) across = true;
    }
    if (across && e.cancelable) e.preventDefault();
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
  window.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
  window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
  window.addEventListener('touchcancel', onTouchEnd, { capture: true, passive: false });
  window.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
  window.addEventListener('pointerdown', (e) => {
    if (pointerDup(e)) { quietDrop('p' + e.pointerId); return; }
    beginGesture('p' + e.pointerId, e.clientX, e.clientY, e.pointerType || 'mouse');
    play.holding = gestures.size > 0;
    play.live = gestures.size;
  }, true);
  window.addEventListener('pointermove', (e) => {
    const id = 'p' + e.pointerId;
    if (!gestures.has(id)) return;
    if (e.pointerType !== 'touch' && e.buttons === 0) { finishGesture(id, e.clientX, e.clientY, 'buttons'); return; }
    moveGesture(id, e.clientX, e.clientY);
  }, true);
  function onPointerUp(e) {
    const id = 'p' + e.pointerId;
    if (!gestures.has(id)) return;
    if (pointerDup(e)) { quietDrop(id); return; }
    finishGesture(id, e.clientX, e.clientY, e.type);
  }
  window.addEventListener('pointerup', onPointerUp, true);
  window.addEventListener('pointercancel', onPointerUp, true);
  window.addEventListener('blur', () => { for (const id of [...gestures.keys()]) finishGesture(id, null, null, 'blur'); });
  window.addEventListener('pagehide', () => { for (const id of [...gestures.keys()]) finishGesture(id, null, null, 'pagehide'); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) for (const id of [...gestures.keys()]) finishGesture(id, null, null, 'hidden');
  });
  window.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); }, true);
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  $('line').textContent = options.line;
  if (options.clock) {
    const lab = $('side') && $('side').querySelector('span');
    if (lab) lab.textContent = options.clock;
  }
  document.title = options.title;
  document.body.dataset.mode = 'run';
  if (options.meter === 'lives') $('meter').style.display = 'none';
  else $('pips').style.display = 'none';

  function paintScore() {
    if (score === shown) return;
    shown = score;
    $('score').textContent = String(score);
  }
  function paintBest() {
    $('best').textContent = best ? 'BEST ' + best : '';
    $('end-best').textContent = best ? 'BEST ' + best : '';
  }
  function callout(text) {
    const el = $('call');
    el.textContent = text;
    el.classList.add('on');
    callUntil = performance.now() + 1600;
  }
  function endRun(why) {
    if (mode !== 'run') return;
    if (api.acted < 1) return;
    if (why !== 'clear' && runT < 3) return;
    mode = 'end';
    document.body.dataset.mode = 'end';
    const previous = best;
    if (score > best) {
      best = score;
      try { localStorage.setItem(key, String(best)); } catch (e) { /* ignore */ }
    }
    $('end-score').textContent = String(score);
    const actN = api.act || 1;
    const combo = api.bestCombo || 0;
    const goal = Math.round(api.goal || 0);
    const stars = api.stars || (goal >= 100 ? 3 : actN >= 4 ? 2 : (score > 0 ? 1 : 0));
    try { if (actN >= 2) localStorage.setItem('crease-4-unlock', '1'); } catch (e) { /* ignore */ }
    try {
      const prevStars = Number(localStorage.getItem(key + '-stars') || 0) || 0;
      if (stars > prevStars) localStorage.setItem(key + '-stars', String(stars));
    } catch (e) { /* ignore */ }
    $('end-note').textContent = (api.actName || ('ACT ' + actN)) + '  ·  COMBO ' + combo;
    const goalEl = $('end-goal');
    if (goalEl) {
      const word = why === 'clear' ? (api.clearWord || 'CLEAR') : 'ONE MORE RUN';
      goalEl.textContent = word + '  ·  ' + goal + '%';
    }
    const starsEl = $('stars');
    if (starsEl) {
      starsEl.innerHTML = '<i></i><i></i><i></i>';
      for (let i = 0; i < 3; i++) starsEl.children[i].className = i < stars ? 'on' : '';
    }
    paintMod();
    paintBest();
    for (const g of gestures.values()) g.done = true;
    gestures.clear();
    play.holding = false;
    play.live = 0;
  }
  function paintMod() {
    const modBtn = $('mod');
    if (!modBtn) return;
    let unlocked = false;
    let on = false;
    try {
      unlocked = localStorage.getItem('crease-4-unlock') === '1';
      on = localStorage.getItem('crease-4-mod') === '1';
    } catch (e) { /* ignore */ }
    modBtn.style.display = unlocked ? 'block' : 'none';
    modBtn.classList.toggle('on', on);
  }
  function resetRun() {
    mode = 'run';
    runT = 0;
    score = 0;
    shown = -1;
    shake = 0;
    particles.length = 0;
    document.body.dataset.mode = 'run';
    $('line').classList.add('show');
    $('line').classList.remove('dim');
    $('end-note').textContent = '';
    api.slowmo = 1;
    if (game && game.reset) game.reset();
    paintScore();
    paintBest();
    paintMod();
  }

  const api = {
    get w() { return w; },
    get h() { return h; },
    get runT() { return runT; },
    get score() { return score; },
    get grace() { return runT < 5.2; },
    finger, fingers,
    burst, shake: addShake, sfx, callout,
    addScore(n) { score = Math.max(0, Math.round(score + n)); },
    end: endRun,
    note: '',
    radius: 0,
    mark: 0,
    acted: 0,
    strain: 0,
    lives: 4,
    armed: 0,
    act: 1,
    goal: 0,
    bestCombo: 0,
    stars: 0,
    slowmo: 1,
    hintX: 0,
    hintY: 0,
    hintX2: 0,
    hintY2: 0,
    clearWord: '',
    actName: '',
    say(text) {
      const el = $('line');
      el.textContent = text;
      el.classList.add('show');
      el.classList.remove('dim');
    },
  };
  if (String(location.hash || '').indexOf('test') >= 0) {
    play.nudge = (s) => { runT += Number(s) || 0; };
  }

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    g2.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);
  game = options.create(api);
  paintBest();
  paintScore();
  paintMod();

  function drawWorld() {
    g2.clearRect(0, 0, w, h);
    const sky = g2.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#243246');
    sky.addColorStop(0.55, '#1a2836');
    sky.addColorStop(1, '#141c28');
    g2.fillStyle = sky;
    g2.fillRect(0, 0, w, h);
    g2.save();
    if (shake > 0) g2.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.6);
    if (game && game.draw) game.draw(g2);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      const k = 1 - p.age / p.life;
      g2.globalAlpha = Math.min(0.62, 0.62 * k);
      g2.fillStyle = p.color;
      g2.beginPath();
      g2.arc(p.x, p.y, p.r * (1 + p.age * 2), 0, Math.PI * 2);
      g2.fill();
    }
    g2.globalAlpha = 1;
    g2.restore();
    if (api.slowmo > 0 && api.slowmo < 1) {
      g2.fillStyle = 'rgba(36, 50, 70, 0.16)';
      g2.fillRect(0, 0, w, h);
    }
  }

  let last = performance.now();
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
      shake = Math.max(0, shake - dt * 28);
      drawWorld();
      $('clock').textContent = String(Math.max(0, Math.ceil(duration - runT)));
      paintScore();
      if (options.meter === 'lives') {
        const box = $('pips');
        const n = api.lives;
        if (box.childElementCount !== 4) {
          box.innerHTML = '<b></b><b></b><b></b><b></b>';
        }
        for (let i = 0; i < 4; i++) box.children[i].className = i < n ? '' : 'off';
      } else {
        $('meter').firstElementChild.style.width = clamp(api.strain, 0, 100) + '%';
      }
      $('streak').textContent = game && game.streak > 1 ? 'STREAK ' + game.streak : '';
      if (callUntil && performance.now() > callUntil) {
        $('call').classList.remove('on');
        callUntil = 0;
      }
      const f = finger();
      Object.assign(play, {
        ready: true, mode, runT, score, best, lifts, holding: gestures.size > 0, live: gestures.size,
        acted: api.acted, ended: mode !== 'run', strain: api.strain, lives: api.lives,
        radius: api.radius, mark: api.mark, armed: api.armed, err: play.err,
        wave: api.act || 1, combo: api.bestCombo || 0, goal: api.goal || 0,
        w, h, hintX: api.hintX, hintY: api.hintY, hintX2: api.hintX2, hintY2: api.hintY2,
        actName: api.actName || '',
        x: f ? f.x : 0, y: f ? f.y : 0,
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

export { hexAlpha, clamp };
