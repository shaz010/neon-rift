export const play = (window.__PLAY = {
  ready: false, err: '', mode: 'rd1', started: false, acted: false,
  hp: 5, over: false, won: false, score: 0, act: 0, three: '',
});

let AC = null;
export function audio() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  try {
    if (!AC) AC = new Ctor();
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
}
export function tone(freq, dur, gain, type) {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
export function noise(freq, dur, gain) {
  if (!AC) return;
  const n = Math.floor(AC.sampleRate * dur);
  const buf = AC.createBuffer(1, n, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = AC.createBufferSource();
  src.buffer = buf;
  const f = AC.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = AC.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(AC.destination);
  src.start();
}

export function setBanner(text, ms) {
  const el = document.getElementById('banner');
  el.textContent = text || '';
  el.classList.toggle('show', !!text);
  if (text && ms) setTimeout(() => { if (el.textContent === text) el.classList.remove('show'); }, ms);
}

export function setHull(hp, max) {
  const root = document.getElementById('hull');
  root.classList.toggle('low', hp <= 2);
  root.innerHTML = '';
  for (let i = 0; i < max; i++) {
    const cell = document.createElement('i');
    if (i >= hp) cell.className = 'off';
    root.appendChild(cell);
  }
}

export function setScore(n) {
  document.getElementById('score').textContent = String(Math.round(n));
}

export function pulseVignette(amount) {
  const v = document.getElementById('vignette');
  v.style.opacity = String(Math.max(0, Math.min(1, amount)));
}

export function showEnd(kind, score, id) {
  document.body.classList.remove('over', 'won', 'playing');
  document.body.classList.add(kind);
  document.getElementById('endid').textContent = id;
  document.getElementById('endscore').textContent = String(Math.round(score));
}

export function showStart(id) {
  document.body.classList.remove('over', 'won', 'playing');
  document.getElementById('startid').textContent = id;
  document.getElementById('badge').textContent = id;
  document.title = id;
}
