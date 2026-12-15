import { mount, hexAlpha, clamp } from '../shared/kit.js';
import { AMBER, TEAL, actAt, classify, drawDot, drawFold, hintLine, lineOf, longFold } from '../shared/fold.js';

// Journey. Depth is the goal. Each clap carries the lantern down.
const ACT = ['', 'STILLWATER', 'THE TURN', 'CAVERN', 'NARROWS', 'THE GATE'];
const SAY = [
  '',
  'DESCEND — REACH THE GATE',
  'DESCEND — THE CURRENT TURNS',
  'DESCEND — THE CAVERN RESTS',
  'DESCEND — FOLD THE BEND',
  'DESCEND — OPEN THE GATE',
];

mount({
  id: 'b',
  title: 'CR4-B',
  line: 'DESCEND — REACH THE GATE',
  clock: 'TIME',
  meter: 'lives',
  duration: 250,
  create(api) {
    let dots = [];
    let seq = 1;
    let flame = 4;
    let goal = 0;
    let combo = 0;
    let bestCombo = 0;
    let comboT = 0;
    let spawn = 2.2;
    let guide = 4;
    let shock = 0;
    let shockR = 0;
    let slowT = 0;
    let hurtLock = 0;
    let prev = 1;
    let won = false;
    let scroll = 0;
    const motes = [];
    const gate = { wave: 0, left: 0, wait: 0.2, missed: false };

    function thresh() {
      const act = actAt(api.runT);
      return (act === 3 ? 100 : act >= 4 ? 74 : 86) + (longFold() ? 16 : 0);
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
    function addPair(y, kind, lane) {
      const red = kind === 'red';
      const act = actAt(api.runT);
      const anchor = lane == null ? api.w * 0.5 : lane;
      const spread = Math.min(52, api.w * 0.12);
      const spec = {
        id: seq++, anchor, spread, red,
        heal: kind === 'heal',
        gate: kind === 'gate',
        up: act === 2,
        bend: act >= 4 && kind !== 'gate' ? (Math.random() < 0.5 ? 1 : -1) : 0,
      };
      const y2 = y + (spec.bend ? spec.bend * 36 : 4);
      const x2 = anchor + spread * (spec.bend ? 0.45 : 1);
      dots.push({ t: red ? 2 : 0, x: anchor - spread, y, saved: false, spec });
      dots.push({ t: red ? 3 : 1, x: x2, y: y2, saved: false, spec });
    }
    function mark(spec) {
      for (const d of dots) if (d.spec === spec) d.saved = true;
    }
    function layout() {
      dots = [];
      motes.length = 0;
      seq = 1;
      flame = 4;
      goal = 0;
      combo = 0;
      bestCombo = 0;
      comboT = 0;
      spawn = 2.2;
      guide = 4;
      shock = 0;
      slowT = 0;
      hurtLock = 0;
      prev = 1;
      won = false;
      scroll = 0;
      gate.wave = 0;
      gate.left = 0;
      gate.wait = 0.2;
      gate.missed = false;
      api.lives = 4;
      api.acted = 0;
      api.goal = 0;
      api.act = 1;
      api.stars = 0;
      api.bestCombo = 0;
      api.slowmo = 1;
      api.clearWord = 'THE GATE';
      api.actName = ACT[1];
      api.say(SAY[1]);
      api.hintX = -1;
      for (let i = 0; i < 3; i++) addPair(api.h * (0.3 + i * 0.12), 'amber', api.w * 0.5);
      for (let i = 0; i < 8; i++) {
        motes.push({
          x: api.w * (0.2 + Math.random() * 0.6),
          y: api.h * (0.2 + Math.random() * 0.5),
          vy: 28, charged: false,
        });
      }
    }
    function canHurt() { return api.acted >= 1 && api.runT >= 3; }
    function slip() {
      if (!canHurt() || hurtLock > 0) return;
      hurtLock = 0.9;
      flame = Math.max(0, flame - 1);
      api.lives = flame;
      goal = Math.max(0, goal - 4);
      combo = 0;
      comboT = 0;
      api.sfx.miss();
      api.shake(4);
      api.callout('SLIP');
      if (flame <= 0) api.end('down');
    }
    function onAct(act) {
      api.actName = ACT[act];
      api.say(SAY[act]);
      api.callout(act === 2 ? 'THE CURRENT TURNS' : ACT[act]);
      api.sfx.tone(150 + act * 26, 0.26, 0.028);
      api.sfx.tone(300 + act * 20, 0.18, 0.012);
      api.sfx.pop();
      for (const d of dots) if (!d.saved && d.spec) d.spec.up = act === 2;
      if (act === 5) {
        dots = [];
        gate.wave = 0;
        gate.left = 0;
        gate.wait = 0.2;
        if (goal >= 55) {
          flame = 4;
          api.lives = 4;
          api.callout('THE DEEP KNOWS YOU');
        }
      }
    }
    function stars() {
      if (won || goal >= 100) return 3;
      const act = actAt(api.runT);
      if (act >= 4 || goal >= 48) return 2;
      if (goal > 2 || act >= 2) return 1;
      return 0;
    }
    function pointHint() {
      const act = actAt(api.runT);
      const cand = dots.filter((d) => !d.saved && d.t < 2 && d.t % 2 === 0);
      if (!cand.length) { api.hintX = -1; return; }
      cand.sort((a, b) => (act === 2 ? a.y - b.y : b.y - a.y));
      const a = cand[0];
      const b = dots.find((d) => d !== a && d.spec === a.spec && !d.saved);
      hintLine(api, a, b);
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
        scroll += dt * (act === 2 ? -36 : 22 + goal * 0.15);
        const { ring } = hands();
        const R = ring ? Math.min(120, 24 + (performance.now() - ring.t0) * 0.07) : 0;
        for (const m of motes) {
          m.y += (act === 2 ? -m.vy : m.vy) * dt;
          if (m.y > api.h + 8) { m.y = -8; m.charged = false; }
          if (m.y < -8) { m.y = api.h + 8; m.charged = false; }
          if (ring && Math.hypot(m.x - ring.x, m.y - ring.y) < R) m.charged = true;
        }
        const drift = act === 2 ? -1 : 1;
        const pace = ([0, 34, 48, 22, 58, 46][act]) * (api.runT < 2.6 ? 0.4 : 1) * (shock > 0 ? 0.35 : 1);
        for (const d of dots) {
          if (d.saved) continue;
          d.y += pace * drift * (d.spec.red ? 0.7 : 1) * dt;
          const side = d.t % 2 === 0 ? -1 : 1;
          const tx = d.spec.anchor + side * d.spec.spread * (d.t % 2 === 0 || !d.spec.bend ? 1 : 0.45);
          const tyBump = d.t % 2 === 0 ? 0 : (d.spec.bend ? d.spec.bend * 36 : 3);
          d.x += (tx - d.x) * Math.min(1, dt * 6);
          if (d.spec.bend && d.t % 2 === 1) {
            const want = dots.find((o) => o.spec === d.spec && o.t % 2 === 0);
            if (want) d.y += ((want.y + tyBump) - d.y) * Math.min(1, dt * 6);
          }
        }
        const groups = new Map();
        for (const d of dots) if (!d.saved && d.t % 2 === 0 && !groups.has(d.spec)) groups.set(d.spec, d);
        for (const [spec, d] of groups) {
          const passed = spec.up ? d.y < api.h * 0.12 : d.y > api.h * 0.9;
          if (!passed) continue;
          mark(spec);
          api.burst(d.x, d.y, '#d9897a', 6);
          if (spec.red) continue;
          if (spec.gate) {
            gate.left = Math.max(0, gate.left - 1);
            gate.missed = true;
          }
          slip();
        }
        hurtLock = Math.max(0, hurtLock - dt);
        comboT = Math.max(0, comboT - dt);
        if (comboT <= 0) combo = 0;
        if (slowT > 0) { slowT -= dt; if (slowT <= 0) api.slowmo = 1; }
        if (shock > 0) { shock -= dt; shockR += api.h * dt * 0.7; }
        guide = Math.max(0, guide - dt);
        spawn -= dt;
        if (spawn <= 0 && act < 5 && !won) {
          spawn = act === 3 ? 2.6 : act === 1 ? 2 : Math.max(1, 1.7 - act * 0.1);
          const y = act === 2 ? api.h * 0.92 : api.h * 0.16;
          if (act >= 2 && act !== 3 && Math.random() < 0.22) addPair(y, 'red', api.w * (Math.random() < 0.5 ? 0.22 : 0.78));
          else if (act === 3 && Math.random() < 0.4) addPair(y, 'heal', api.w * 0.5);
          else if (act >= 4) addPair(y, 'amber', api.w * (Math.random() < 0.5 ? 0.34 : 0.66));
          else addPair(y, 'amber', api.w * 0.5);
        }
        if (act === 5 && !won && gate.left <= 0 && gate.wave < 3) {
          gate.wait -= dt;
          if (gate.wait <= 0) {
            gate.wave += 1;
            const lane = api.w * [0.34, 0.5, 0.66][gate.wave - 1];
            for (let i = 0; i < 3; i++) addPair(api.h * (0.22 + i * 0.1), 'gate', lane);
            gate.left = 3;
            gate.missed = false;
            gate.wait = 1.2;
          }
        }
        if (act === 5 && !won && gate.wave >= 3 && gate.left <= 0 && gate.missed) {
          gate.wave = 0;
          gate.wait = 1.3;
          gate.missed = false;
          api.callout('THE GATE HOLDS');
        }
        if (dots.length > 40) dots = dots.filter((d) => !d.saved);
        api.goal = goal;
        api.lives = flame;
        api.bestCombo = bestCombo;
        api.stars = stars();
        api.mark = motes.filter((m) => m.charged).length;
        api.armed = R;
        pointHint();
      },
      onLift(g) {
        const line = lineOf(g);
        if (!line) return;
        api.acted += 1;
        const hit = classify(dots, line, thresh());
        if (hit.danger.length) {
          hit.danger.concat(hit.safe).forEach((p) => { p.a.saved = true; p.b.saved = true; });
          combo = 0;
          slip();
          return;
        }
        if (!hit.safe.length) { api.sfx.skim(); return; }
        const charged = motes.filter((m) => m.charged).length;
        const loaded = charged >= 4;
        const perfect = hit.safe.every((p) => p.dist < 22);
        combo = comboT > 0 ? combo + hit.safe.length : hit.safe.length;
        comboT = 1.7;
        if (combo > bestCombo) bestCombo = combo;
        api.bestCombo = bestCombo;
        let healed = false;
        let gates = 0;
        hit.safe.forEach((p) => {
          p.a.saved = true;
          p.b.saved = true;
          if (p.a.spec.heal && perfect) healed = true;
          if (p.a.spec.gate) gates += 1;
          api.burst(p.a.x, p.a.y, AMBER, loaded ? 14 : 7);
          api.burst(p.b.x, p.b.y, TEAL, 6);
        });
        if (loaded) {
          motes.forEach((m) => { if (m.charged) { api.burst(m.x, m.y, AMBER, 4); m.charged = false; } });
        }
        const mult = (1 + Math.min(8, combo) * 0.2) * (loaded ? 1.85 : 1) * (perfect ? 1.4 : 1);
        const gain = Math.round(hit.safe.length * 80 * mult);
        api.addScore(gain);
        api.sfx.tone(200 + Math.min(combo, 10) * 16, 0.08, 0.024);
        api.sfx.bloom();
        const room = actAt(api.runT) >= 5 ? 100 : 90;
        goal = clamp(goal + (loaded ? 1.8 : 0.62) + hit.safe.length * 0.12, 0, room);
        if (perfect && !loaded) api.callout('CLEAN');
        if (loaded || hit.safe.length >= 3) {
          api.sfx.pop();
          shock = 0.5;
          shockR = 16;
          slowT = 0.36;
          api.slowmo = 0.45;
          api.callout(loaded ? 'DEEP DIVE' : 'STACK');
        } else if (perfect) {
          api.sfx.pop();
        }
        if (healed) {
          flame = Math.min(4, flame + 1);
          api.lives = flame;
          api.callout('RELIT');
        }
        if (gates) {
          gate.left = Math.max(0, gate.left - gates);
          if (gate.wave >= 3 && gate.left <= 0 && !gate.missed && !won) {
            won = true;
            goal = 100;
            api.goal = 100;
            api.stars = 3;
            api.slowmo = 0.36;
            api.sfx.pop();
            api.sfx.tone(220, 0.22, 0.03);
            api.sfx.tone(440, 0.3, 0.018);
            api.end('clear');
          }
        }
        api.goal = goal;
      },
      draw(g) {
        const act = actAt(api.runT);
        const skies = ['#1c2836', '#1c2836', '#243044', '#2c3428', '#342c2a', '#243040'];
        g.fillStyle = skies[act];
        g.fillRect(0, 0, api.w, api.h);
        const band = 70;
        for (let i = 0; i < 18; i++) {
          const y = ((i * band + scroll) % (api.h + band) + api.h + band) % (api.h + band) - band;
          g.fillStyle = i % 2 ? 'rgba(142,201,194,0.05)' : 'rgba(226,181,106,0.04)';
          g.fillRect(api.w * 0.14, y, api.w * 0.72, 26);
        }
        g.fillStyle = 'rgba(10, 16, 24, 0.55)';
        g.fillRect(0, 0, api.w * 0.1, api.h);
        g.fillRect(api.w * 0.9, 0, api.w * 0.1, api.h);
        g.strokeStyle = hexAlpha(AMBER, 0.45);
        g.strokeRect(api.w * 0.14, api.h * 0.2, 10, api.h * 0.62);
        g.fillStyle = hexAlpha(TEAL, 0.9);
        const travel = api.h * 0.62 * (1 - goal / 100);
        g.fillRect(api.w * 0.14, api.h * 0.2, 10, travel);
        g.fillStyle = hexAlpha(AMBER, 0.8);
        g.font = '700 11px sans-serif';
        g.fillText('GATE', api.w * 0.14, api.h * 0.2 + api.h * 0.62 + 16);
        g.fillStyle = hexAlpha(AMBER, 0.35 + flame * 0.12);
        g.beginPath();
        g.arc(api.w * 0.5, api.h * 0.2, 14 + flame * 3, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = hexAlpha(AMBER, 0.92);
        g.font = '700 13px sans-serif';
        g.fillText((api.actName || 'STILLWATER') + '   ' + Math.round(goal) + '%', 16, 158);
        if (api.runT < 3.4) {
          g.globalAlpha = api.runT < 2.4 ? 0.95 : 0.95 * (3.4 - api.runT);
          g.fillStyle = '#e7eef4';
          g.font = '600 22px Georgia, serif';
          g.fillText('REACH THE GATE', 16, api.h * 0.28);
          g.globalAlpha = 1;
        }
        const { fold, ring } = hands();
        if (ring) {
          const R = Math.min(120, 24 + (performance.now() - ring.t0) * 0.07);
          g.strokeStyle = hexAlpha(TEAL, 0.8);
          g.lineWidth = 3;
          g.beginPath();
          g.arc(ring.x, ring.y, R, 0, Math.PI * 2);
          g.stroke();
        }
        for (const m of motes) {
          g.globalAlpha = m.charged ? 0.9 : 0.35;
          g.fillStyle = m.charged ? AMBER : TEAL;
          g.beginPath();
          g.arc(m.x, m.y, m.charged ? 4 : 2.5, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
        if (guide > 0 && api.hintX >= 0) {
          g.strokeStyle = hexAlpha(AMBER, 0.28);
          g.setLineDash([5, 8]);
          g.beginPath();
          g.moveTo(api.hintX, api.hintY);
          g.lineTo(api.hintX2, api.hintY2);
          g.stroke();
          g.setLineDash([]);
        }
        const line = lineOf(fold);
        const pairs = classify(dots, line, thresh());
        drawFold(g, line, pairs);
        const hot = new Set();
        pairs.safe.concat(pairs.danger).forEach((p) => { hot.add(p.a); hot.add(p.b); });
        for (const d of dots) {
          if (d.saved) continue;
          if (d.spec.heal) {
            g.strokeStyle = hexAlpha(AMBER, 0.65);
            g.beginPath();
            g.arc(d.x, d.y, 13, 0, Math.PI * 2);
            g.stroke();
          }
          drawDot(g, d, hot.has(d));
        }
        if (shock > 0) {
          g.strokeStyle = hexAlpha(AMBER, 0.32);
          g.lineWidth = 8;
          g.beginPath();
          g.arc(api.w * 0.5, api.h * 0.5, shockR, 0, Math.PI * 2);
          g.stroke();
        }
      },
    };
  },
});
