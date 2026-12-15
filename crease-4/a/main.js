import { mount, hexAlpha, clamp } from '../shared/kit.js';
import { AMBER, TEAL, actAt, classify, drawDot, drawFold, hintLine, lineOf, longFold } from '../shared/fold.js';

// Defense. The hearth is the thing you keep. The night is the clock.
const ACT = ['', 'KINDLE', 'CROSSWIND', 'EMBERS', 'TWO FRONTS', 'THE GALE'];
const SAY = [
  '',
  'HEARTH — KEEP IT LIT',
  'HEARTH — LET THE ASH PASS',
  'HEARTH — PERFECT FOLDS MEND',
  'HEARTH — CHOOSE A LANE',
  'HEARTH — CLAP THE GALE',
];

mount({
  id: 'a',
  title: 'CR4-A',
  line: 'HEARTH — KEEP IT LIT',
  clock: 'NIGHT',
  meter: 'lives',
  duration: 250,
  create(api) {
    let dots = [];
    let seq = 1;
    let shield = 4;
    let goal = 0;
    let combo = 0;
    let bestCombo = 0;
    let comboT = 0;
    let spawn = 2.4;
    let guide = 4;
    let shock = 0;
    let shockR = 0;
    let slowT = 0;
    let hurtLock = 0;
    let prev = 1;
    let won = false;
    const boss = { wave: 0, left: 0, wait: 0.2, missed: false };

    function thresh() {
      const act = actAt(api.runT);
      const base = act === 3 ? 96 : act >= 4 ? 70 : 84;
      return base + (longFold() ? 18 : 0);
    }
    function speed() {
      return [0, 32, 46, 24, 64, 52][actAt(api.runT)];
    }
    function addPair(y, kind, lane) {
      const red = kind === 'red';
      const anchor = lane == null ? api.w * 0.5 : lane;
      const spread = Math.min(48, api.w * 0.1);
      const spec = {
        id: seq++, anchor, spread, red,
        heal: kind === 'heal',
        boss: kind === 'boss',
        locked: kind === 'boss' || (kind !== 'red' && actAt(api.runT) >= 4),
        out: red ? (anchor < api.w * 0.5 ? -1 : 1) : 0,
      };
      dots.push({ t: red ? 2 : 0, x: anchor - spread, y, saved: false, spec });
      dots.push({ t: red ? 3 : 1, x: anchor + spread, y: y + 3, saved: false, spec });
    }
    function mark(spec) {
      for (const d of dots) if (d.spec === spec) d.saved = true;
    }
    function layout() {
      dots = [];
      seq = 1;
      shield = 4;
      goal = 0;
      combo = 0;
      bestCombo = 0;
      comboT = 0;
      spawn = 2.6;
      guide = 4;
      shock = 0;
      slowT = 0;
      hurtLock = 0;
      prev = 1;
      won = false;
      boss.wave = 0;
      boss.left = 0;
      boss.wait = 0.2;
      boss.missed = false;
      api.lives = 4;
      api.acted = 0;
      api.goal = 0;
      api.act = 1;
      api.stars = 0;
      api.bestCombo = 0;
      api.slowmo = 1;
      api.clearWord = 'DAWN';
      api.actName = ACT[1];
      api.say(SAY[1]);
      api.hintX = -1;
      for (let i = 0; i < 3; i++) addPair(api.h * (0.24 + i * 0.1), 'amber', api.w * 0.5);
    }
    function canHurt() { return api.acted >= 1 && api.runT >= 3; }
    function crack() {
      if (!canHurt() || hurtLock > 0) return;
      hurtLock = 0.9;
      shield = Math.max(0, shield - 1);
      api.lives = shield;
      combo = 0;
      comboT = 0;
      api.sfx.miss();
      api.shake(4);
      api.callout('STEADY');
      if (shield <= 0) api.end('down');
    }
    function onAct(act) {
      api.actName = ACT[act];
      api.say(SAY[act]);
      api.callout(ACT[act]);
      api.sfx.tone(160 + act * 28, 0.24, 0.028);
      api.sfx.pop();
      if (act === 5) {
        dots = dots.filter((d) => d.spec && d.spec.boss);
        boss.wave = 0;
        boss.left = 0;
        boss.wait = 0.15;
        boss.missed = false;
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
      const cand = dots.filter((d) => !d.saved && d.t === 0);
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
        const open = api.runT < 2.6 ? 0.42 : 1;
        const seen = new Set();
        for (const d of dots) {
          if (d.saved) continue;
          if (!seen.has(d.spec)) {
            seen.add(d.spec);
            if (d.spec.red) d.spec.anchor += d.spec.out * 30 * dt;
            else if (act === 2 && !d.spec.locked && !d.spec.boss) {
              d.spec.anchor = api.w * 0.5 + Math.sin(api.runT * 0.75) * api.w * 0.18;
            }
          }
          d.y += speed() * open * dt * (d.spec.red ? 0.55 : 1) * (shock > 0 ? 0.35 : 1);
          const side = d.t % 2 === 0 ? -1 : 1;
          const tx = d.spec.anchor + side * d.spec.spread;
          d.x += (tx - d.x) * Math.min(1, dt * 7);
        }
        const groups = new Map();
        for (const d of dots) if (!d.saved && !groups.has(d.spec)) groups.set(d.spec, d);
        for (const [spec, d] of groups) {
          if (spec.red) {
            if (spec.anchor < 20 || spec.anchor > api.w - 20) mark(spec);
            continue;
          }
          if (d.y > api.h * 0.84) {
            mark(spec);
            api.burst(d.x, api.h * 0.84, '#d9897a', 8);
            if (spec.boss) {
              boss.left = Math.max(0, boss.left - 1);
              boss.missed = true;
            }
            crack();
          }
        }
        hurtLock = Math.max(0, hurtLock - dt);
        comboT = Math.max(0, comboT - dt);
        if (comboT <= 0) combo = 0;
        if (slowT > 0) { slowT -= dt; if (slowT <= 0) api.slowmo = 1; }
        if (shock > 0) { shock -= dt; shockR += api.h * dt * 0.8; }
        guide = Math.max(0, guide - dt);
        spawn -= dt;
        if (spawn <= 0 && act < 5 && !won) {
          spawn = act === 3 ? 2.5 : act === 1 ? 1.9 : Math.max(0.95, 1.55 - act * 0.08);
          if (act >= 4) {
            const lane = Math.random() < 0.5 ? api.w * 0.3 : api.w * 0.7;
            addPair(api.h * 0.14, 'amber', lane);
          } else if (act >= 2 && Math.random() < 0.3) {
            const lane = Math.random() < 0.5 ? api.w * 0.16 : api.w * 0.84;
            addPair(api.h * 0.2, 'red', lane);
          } else if (act === 3 && Math.random() < 0.45) {
            addPair(api.h * 0.16, 'heal', api.w * 0.5);
          } else {
            addPair(api.h * 0.14, 'amber', api.w * 0.5);
          }
        }
        if (act === 5 && !won && boss.left <= 0 && boss.wave < 3) {
          boss.wait -= dt;
          if (boss.wait <= 0) {
            boss.wave += 1;
            const lane = api.w * [0.32, 0.5, 0.68][boss.wave - 1];
            for (let i = 0; i < 3; i++) addPair(api.h * (0.16 + i * 0.09), 'boss', lane);
            boss.left = 3;
            boss.missed = false;
            boss.wait = 1.15;
          }
        }
        if (act === 5 && !won && boss.wave >= 3 && boss.left <= 0 && boss.missed) {
          boss.wave = 0;
          boss.wait = 1.2;
          boss.missed = false;
          api.callout('THE GALE RETURNS');
        }
        if (dots.length > 48) dots = dots.filter((d) => !d.saved);
        api.goal = goal;
        api.lives = shield;
        api.bestCombo = bestCombo;
        api.stars = stars();
        api.mark = dots.filter((d) => !d.saved).length;
        pointHint();
      },
      onLift(g) {
        const line = lineOf(g);
        if (!line) return;
        api.acted += 1;
        const hit = classify(dots, line, thresh());
        if (hit.danger.length) {
          hit.danger.concat(hit.safe).forEach((p) => { p.a.saved = true; p.b.saved = true; api.burst(p.a.x, p.a.y, '#d9897a', 8); });
          combo = 0;
          comboT = 0;
          crack();
          return;
        }
        if (!hit.safe.length) { api.sfx.skim(); return; }
        const perfect = hit.safe.every((p) => p.dist < 20);
        combo = comboT > 0 ? combo + hit.safe.length : hit.safe.length;
        comboT = 1.8;
        if (combo > bestCombo) bestCombo = combo;
        api.bestCombo = bestCombo;
        let healed = false;
        let bosses = 0;
        hit.safe.forEach((p) => {
          p.a.saved = true;
          p.b.saved = true;
          if (p.a.spec.heal && perfect) healed = true;
          if (p.a.spec.boss) bosses += 1;
          api.burst(p.a.x, p.a.y, AMBER, hit.safe.length >= 3 ? 16 : 8);
          api.burst(p.b.x, p.b.y, TEAL, 7);
        });
        const mult = 1 + Math.min(8, combo) * 0.22;
        const gain = Math.round(hit.safe.length * 90 * mult * (perfect ? 1.65 : 1));
        api.addScore(gain);
        api.sfx.tone(188 + Math.min(combo, 12) * 18, 0.08, 0.026);
        api.sfx.tone(360 + combo * 8, 0.12, 0.012);
        api.sfx.bloom();
        const room = actAt(api.runT) >= 5 ? 100 : 90;
        goal = clamp(goal + hit.safe.length * 0.22 + (perfect ? 0.35 : 0), 0, room);
        if (perfect) api.callout(hit.safe.length >= 3 ? 'STACK' : 'PERFECT');
        if (hit.safe.length >= 3) {
          api.sfx.pop();
          shock = 0.55;
          shockR = 18;
          slowT = 0.38;
          api.slowmo = 0.45;
          api.shake(4);
          goal = clamp(goal + 0.5, 0, room);
        } else if (perfect) {
          api.sfx.pop();
        }
        if (healed) {
          shield = Math.min(4, shield + 1);
          api.lives = shield;
          api.callout('MENDED');
        }
        if (bosses) {
          boss.left = Math.max(0, boss.left - bosses);
          if (boss.wave >= 3 && boss.left <= 0 && !boss.missed && !won) {
            won = true;
            goal = 100;
            api.goal = 100;
            api.stars = 3;
            api.slowmo = 0.38;
            api.sfx.pop();
            api.sfx.tone(240, 0.2, 0.03);
            api.sfx.tone(480, 0.32, 0.02);
            api.end('clear');
          }
        }
        api.goal = goal;
        api.lives = shield;
      },
      draw(g) {
        const sky = g.createLinearGradient(0, 0, 0, api.h);
        sky.addColorStop(0, '#243246');
        sky.addColorStop(1, '#1a140e');
        g.fillStyle = sky;
        g.fillRect(0, 0, api.w, api.h);
        const hearth = api.h * 0.84;
        const glow = g.createRadialGradient(api.w * 0.5, hearth, 8, api.w * 0.5, hearth, 90);
        glow.addColorStop(0, 'rgba(226,181,106,' + (0.28 + shield * 0.08) + ')');
        glow.addColorStop(1, 'rgba(226,181,106,0)');
        g.fillStyle = glow;
        g.beginPath();
        g.arc(api.w * 0.5, hearth, 90, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = hexAlpha(AMBER, 0.9);
        g.lineWidth = 7;
        g.beginPath();
        g.arc(api.w * 0.5, hearth, 40, Math.PI, Math.PI + Math.PI * (shield / 4));
        g.stroke();
        g.fillStyle = hexAlpha(TEAL, 0.9);
        g.fillRect(16, 168, (api.w - 32) * (goal / 100), 7);
        g.strokeStyle = hexAlpha(TEAL, 0.45);
        g.strokeRect(16, 168, api.w - 32, 7);
        g.fillStyle = hexAlpha(AMBER, 0.9);
        g.font = '700 13px sans-serif';
        g.fillText((api.actName || 'KINDLE') + '   ' + Math.round(goal) + '%', 16, 158);
        if (api.runT < 3.4) {
          g.globalAlpha = api.runT < 2.4 ? 0.95 : 0.95 * (3.4 - api.runT);
          g.fillStyle = '#e7eef4';
          g.font = '600 22px Georgia, serif';
          g.fillText('KEEP THE HEARTH LIT', 16, api.h * 0.22);
          g.globalAlpha = 1;
        }
        if (guide > 0) {
          g.strokeStyle = hexAlpha(AMBER, 0.35);
          g.setLineDash([5, 8]);
          g.beginPath();
          g.moveTo(api.w * 0.5, api.h * 0.2);
          g.lineTo(api.w * 0.5, hearth - 24);
          g.stroke();
          g.setLineDash([]);
        }
        if (actAt(api.runT) === 2) {
          g.strokeStyle = hexAlpha(TEAL, 0.25);
          g.lineWidth = 2;
          const y = api.h * 0.3;
          const dir = Math.sin(api.runT * 0.75) >= 0 ? 1 : -1;
          g.beginPath();
          g.moveTo(api.w * 0.5 - dir * 40, y);
          g.lineTo(api.w * 0.5 + dir * 50, y);
          g.stroke();
        }
        const line = lineOf(api.finger());
        const pairs = classify(dots, line, thresh());
        drawFold(g, line, pairs);
        const hot = new Set();
        pairs.safe.concat(pairs.danger).forEach((p) => { hot.add(p.a); hot.add(p.b); });
        for (const d of dots) {
          if (d.saved) continue;
          if (d.spec.heal) {
            g.strokeStyle = hexAlpha(AMBER, 0.7);
            g.lineWidth = 2;
            g.beginPath();
            g.arc(d.x, d.y, 14, 0, Math.PI * 2);
            g.stroke();
          }
          if (d.spec.boss) {
            g.strokeStyle = hexAlpha(TEAL, 0.6);
            g.lineWidth = 2;
            g.beginPath();
            g.arc(d.x, d.y, 16, 0, Math.PI * 2);
            g.stroke();
          }
          drawDot(g, d, hot.has(d));
        }
        if (shock > 0) {
          g.strokeStyle = hexAlpha(TEAL, 0.35);
          g.lineWidth = 8;
          g.beginPath();
          g.arc(api.w * 0.5, hearth, shockR, 0, Math.PI * 2);
          g.stroke();
        }
      },
    };
  },
});
