import { mount, hexAlpha } from '../shared/kit.js';
import { AMBER, TEAL, actAt, classify, drawDot, drawFold, hintLine, lineOf, longFold } from '../shared/fold.js';

// Rhythm pressure. Fill the phrase. The ring turns, and the window breathes.
const ACT = ['', 'PULSE', 'THE TURN', 'WIDE', 'CHORD', 'CADENCE'];
const SAY = [
  '',
  'PHRASE — FILL THE RING',
  'PHRASE — THE RING TURNS',
  'PHRASE — A WIDE BAR',
  'PHRASE — IGNORE THE ASH',
  'PHRASE — LAND THE CADENCE',
];

mount({
  id: 'c',
  title: 'CR4-C',
  line: 'PHRASE — FILL THE RING',
  clock: 'TIME',
  meter: 'lives',
  duration: 250,
  create(api) {
    let dots = [];
    let lives = 4;
    let phrase = 0;
    let phrases = 0;
    let goal = 0;
    let combo = 0;
    let bestCombo = 0;
    let comboT = 0;
    let guide = 6;
    let shock = 0;
    let shockR = 0;
    let slowT = 0;
    let hurtLock = 0;
    let prev = 1;
    let won = false;
    let spin = 0;
    let beat = -1;
    let resolved = true;
    let finale = false;
    let cadence = 0;
    let holdT = 0;
    const spec = { red: false };
    const redSpec = { red: true };

    function period() {
      return [0, 1.5, 1.15, 1.7, 1.05, 1.2][actAt(api.runT)];
    }
    function windowBase() {
      const act = actAt(api.runT);
      if (act === 1) return 0.7;
      if (act === 3) return 0.74;
      if (act === 5) return 0.56;
      if (act === 2) return 0.52;
      return 0.48;
    }
    function phase() { return (api.runT % period()) / period(); }
    function windowOpen(extra) {
      if (api.runT < 3) return true;
      const p = phase();
      const base = windowBase() + (longFold() ? 0.06 : 0) + (extra || 0);
      return p < base || p > 0.93;
    }
    function hands() {
      const all = api.fingers();
      if (all.length >= 2) {
        const fold = all.slice().sort((a, b) => b.moved - a.moved)[0];
        return { fold, ring: all.find((g) => g !== fold) || null };
      }
      if (!all[0]) return { fold: null, ring: null };
      return all[0].moved > 16 ? { fold: all[0], ring: null } : { fold: null, ring: all[0] };
    }
    function place(spinNow) {
      const cx = api.w * 0.5;
      const cy = api.h * (api.w > api.h ? 0.56 : 0.46);
      const rad = Math.min(api.w, api.h) * (api.w > api.h ? 0.2 : 0.24);
      const at = (ang, t, s) => ({
        t, saved: false, spec: s,
        x: cx + Math.cos(ang) * rad,
        y: cy + Math.sin(ang) * rad,
      });
      const ang = spinNow;
      dots = [at(ang, 0, spec), at(ang + Math.PI, 1, spec)];
      if (actAt(api.runT) >= 4) {
        dots.push(at(ang + Math.PI / 2, 2, redSpec));
        dots.push(at(ang + Math.PI * 1.5, 3, redSpec));
      }
      return { cx, cy, rad };
    }
    function layout() {
      lives = 4;
      phrase = 0;
      phrases = 0;
      goal = 0;
      combo = 0;
      bestCombo = 0;
      comboT = 0;
      guide = 6;
      shock = 0;
      slowT = 0;
      hurtLock = 0;
      prev = 1;
      won = false;
      spin = 0;
      beat = -1;
      resolved = true;
      finale = false;
      cadence = 0;
      holdT = 0;
      api.lives = 4;
      api.acted = 0;
      api.goal = 0;
      api.act = 1;
      api.stars = 0;
      api.bestCombo = 0;
      api.slowmo = 1;
      api.clearWord = 'CADENCE';
      api.actName = ACT[1];
      api.say(SAY[1]);
      api.hintX = -1;
      place(0);
    }
    function canHurt() { return api.acted >= 1 && api.runT >= 3; }
    function hurt() {
      if (!canHurt() || hurtLock > 0) return;
      hurtLock = 0.7;
      lives = Math.max(0, lives - 1);
      api.lives = lives;
      combo = 0;
      comboT = 0;
      if (finale) phrase = Math.max(0, phrase - 1);
      api.sfx.miss();
      api.shake(4);
      api.callout('OFF');
      if (lives <= 0) api.end('down');
    }
    function onAct(act) {
      api.actName = ACT[act];
      api.say(SAY[act]);
      api.callout(act === 2 ? 'THE RING TURNS' : ACT[act]);
      api.sfx.tone(210 + act * 20, 0.2, 0.024);
      api.sfx.pop();
      if (act === 5) {
        finale = true;
        phrase = 0;
        cadence = 0;
        api.callout('THE CADENCE');
      }
    }
    function stars() {
      if (won || goal >= 100) return 3;
      const act = actAt(api.runT);
      if (act >= 4 || phrases >= 2 || goal >= 48) return 2;
      if (phrases >= 1 || goal > 2 || act >= 2) return 1;
      return 0;
    }
    function reset() { layout(); }
    reset();

    return {
      reset,
      get streak() { return combo > 1 ? combo : 0; },
      update(dt) {
        const act = actAt(api.runT);
        api.act = act;
        if (act !== prev) { prev = act; onAct(act); }
        const { ring } = hands();
        if (ring) holdT += dt;
        else holdT = Math.max(0, holdT - dt);
        const rate = [0, 0, 0.42, 0.12, 0.55, 0.62][act];
        const brake = ring ? 0.16 : 1;
        spin += rate * brake * dt;
        const geom = place(spin);
        const b = Math.floor(api.runT / period());
        if (b !== beat) {
          if (beat >= 0 && !resolved) hurt();
          beat = b;
          resolved = false;
        }
        if (resolved) dots.forEach((d) => { d.saved = true; });
        const p = phase();
        const comfortable = !resolved && (api.runT < 3 || (p > 0.02 && p < windowBase() * 0.62));
        if (comfortable) hintLine(api, dots[0], dots[1]);
        else api.hintX = -1;
        hurtLock = Math.max(0, hurtLock - dt);
        comboT = Math.max(0, comboT - dt);
        if (comboT <= 0) combo = 0;
        if (holdT > 1.3) comboT = Math.max(0, comboT - dt);
        if (slowT > 0) { slowT -= dt; if (slowT <= 0) api.slowmo = 1; }
        if (shock > 0) { shock -= dt; shockR += Math.min(api.w, api.h) * dt * 0.6; }
        guide = Math.max(0, guide - dt);
        api.goal = goal;
        api.lives = lives;
        api.bestCombo = bestCombo;
        api.stars = stars();
        api.mark = windowOpen(ring ? 0.12 : 0) ? 1 : 0;
        api.armed = geom.rad;
        api.radius = geom.cx;
      },
      onLift(g) {
        const { ring } = hands();
        const open = windowOpen(ring ? 0.12 : 0);
        const line = lineOf(g);
        if (!line) return;
        if (resolved) { api.sfx.skim(); return; }
        const hit = classify(dots, line, (longFold() ? 96 : 78));
        if (!hit.safe.length && !hit.danger.length) { api.sfx.skim(); return; }
        api.acted += 1;
        resolved = true;
        if (hit.danger.length) {
          hit.danger.forEach((p) => { api.burst(p.a.x, p.a.y, '#d9897a', 8); });
          hurt();
          return;
        }
        const perfect = open && (api.runT < 3 || phase() < 0.18);
        if (!open) {
          combo = 0;
          comboT = 0;
          api.addScore(40);
          api.sfx.skim();
          api.callout('EARLY');
          return;
        }
        phrase += 1;
        if (perfect && actAt(api.runT) === 3 && phrase < 8) phrase += 1;
        phrase = Math.min(8, phrase);
        combo = comboT > 0 ? combo + 1 : 1;
        comboT = 1.8;
        if (combo > bestCombo) bestCombo = combo;
        api.bestCombo = bestCombo;
        const gain = Math.round(110 * (1 + combo * 0.16) * (perfect ? 1.55 : 1));
        api.addScore(gain);
        api.sfx.tone(230 + phrase * 22, 0.07, 0.022);
        api.sfx.tone(460 + phrase * 10, 0.1, 0.01);
        api.sfx.bloom();
        hit.safe.forEach((p) => {
          api.burst(p.a.x, p.a.y, AMBER, perfect ? 12 : 7);
          api.burst(p.b.x, p.b.y, TEAL, 6);
        });
        const room = finale ? 100 : 90;
        if (phrase >= 8) {
          phrases += 1;
          phrase = 0;
          goal = Math.min(room, goal + 4);
          api.sfx.pop();
          shock = 0.7;
          shockR = 24;
          slowT = 0.5;
          api.slowmo = 0.4;
          api.shake(5);
          api.callout('PHRASE +' + gain);
          if (finale) cadence += 1;
          if (finale && cadence >= 1 && !won) {
            won = true;
            goal = 100;
            api.goal = 100;
            api.stars = 3;
            api.sfx.tone(260, 0.2, 0.03);
            api.sfx.tone(520, 0.32, 0.016);
            api.end('clear');
          }
        } else {
          goal = Math.min(room, goal + (perfect ? 0.45 : 0.28));
          if (perfect) api.callout('ON TIME');
        }
        api.goal = goal;
      },
      draw(g) {
        g.fillStyle = '#1c2836';
        g.fillRect(0, 0, api.w, api.h);
        const { fold, ring } = hands();
        const open = windowOpen(!!ring && false);
        const cx = api.w * 0.5;
        const cy = api.h * (api.w > api.h ? 0.56 : 0.46);
        const rad = Math.min(api.w, api.h) * (api.w > api.h ? 0.2 : 0.24);
        if (open) {
          g.strokeStyle = hexAlpha(AMBER, 0.28);
          g.lineWidth = 12;
          g.beginPath();
          g.arc(cx, cy, rad + 16, 0, Math.PI * 2);
          g.stroke();
        }
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI / 2 + (i / 8) * Math.PI * 2;
          const x = cx + Math.cos(a) * (rad + 28);
          const y = cy + Math.sin(a) * (rad + 28);
          const on = i < phrase;
          g.fillStyle = on ? AMBER : hexAlpha(TEAL, 0.35);
          g.beginPath();
          g.arc(x, y, on ? 8 : 4.5, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = hexAlpha('#e7eef4', 0.9);
        g.font = '700 18px sans-serif';
        g.textAlign = 'center';
        g.fillText(phrase + ' / 8', cx, cy + 6);
        g.font = '700 12px sans-serif';
        g.fillStyle = hexAlpha(AMBER, 0.85);
        g.fillText(api.actName || 'PULSE', cx, cy + 26);
        g.textAlign = 'left';
        g.fillStyle = hexAlpha(TEAL, 0.9);
        g.fillRect(16, 168, (api.w - 32) * (goal / 100), 7);
        g.fillStyle = hexAlpha(AMBER, 0.9);
        g.font = '700 13px sans-serif';
        g.fillText(Math.round(goal) + '%', 16, 158);
        if (api.runT < 3.4) {
          g.globalAlpha = api.runT < 2.4 ? 0.95 : 0.95 * (3.4 - api.runT);
          g.fillStyle = '#e7eef4';
          g.font = '600 22px Georgia, serif';
          g.fillText('FILL THE RING', 16, 200);
          g.globalAlpha = 1;
        }
        if (ring) {
          const R = Math.min(110, 22 + (performance.now() - ring.t0) * 0.06);
          g.strokeStyle = hexAlpha(TEAL, 0.75);
          g.lineWidth = 3;
          g.beginPath();
          g.arc(ring.x, ring.y, R, 0, Math.PI * 2);
          g.stroke();
        }
        if ((guide > 0 || actAt(api.runT) === 3) && api.hintX >= 0) {
          g.strokeStyle = hexAlpha(AMBER, 0.25);
          g.setLineDash([5, 8]);
          g.beginPath();
          g.moveTo(api.hintX, api.hintY);
          g.lineTo(api.hintX2, api.hintY2);
          g.stroke();
          g.setLineDash([]);
        }
        const line = lineOf(fold);
        const pairs = classify(dots, line, longFold() ? 96 : 78);
        drawFold(g, line, pairs);
        const hot = new Set();
        pairs.safe.concat(pairs.danger).forEach((p) => { hot.add(p.a); hot.add(p.b); });
        for (const d of dots) drawDot(g, d, hot.has(d));
        if (shock > 0) {
          g.strokeStyle = hexAlpha(AMBER, 0.35);
          g.lineWidth = 8;
          g.beginPath();
          g.arc(cx, cy, shockR, 0, Math.PI * 2);
          g.stroke();
        }
      },
    };
  },
});
