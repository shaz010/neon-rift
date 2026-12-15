import { boot } from '../shared/session.js';
import { actAt, classify, hexAlpha, hintLine, lineOf } from '../shared/fold.js';

const ACT = ['', 'STILLWATER', 'UPWELL', 'CAVERN', 'NARROWS', 'THE GATE'];
const SAY = ['', 'REACH THE GATE', 'THE CURRENT TURNS', 'THE CAVERN RESTS', 'FOLD THE BEND', 'OPEN THE GATE'];
const TEAL = '#7dcec4';
const MINT = '#b7ead4';
const DEEP = '#073042';
const VIOLET = '#8e9ed4';

boot({
  id: 'b',
  duration: 168,
  create(api) {
    let motes = [];
    let life = [];
    let shafts = [];
    let seq = 1;
    let goal = 0;
    let flame = 4;
    let combo = 0;
    let bestCombo = 0;
    let comboT = 0;
    let spawn = 0.3;
    let hurtLock = 0;
    let prev = 1;
    let won = false;
    let bloom = 0;
    let chainT = 0;
    let chainN = 0;
    let slowT = 0;
    let scroll = 0;
    const gate = { wave: 0, left: 0, wait: 0.4, missed: false };

    const $ = (id) => document.getElementById(id);
    function mod() { return api.modOn(); }
    function thresh() {
      const act = actAt(api.runT);
      return (act === 3 ? 110 : act >= 4 ? 82 : 94) + (mod() ? 20 : 0);
    }
    function hands() {
      const all = api.fingers();
      if (all.length >= 2) {
        const fold = all.slice().sort((a, b) => b.moved - a.moved)[0];
        return { fold, ring: all.find((g) => g !== fold) || null };
      }
      if (!all[0]) return { fold: null, ring: null };
      return all[0].moved > 14 ? { fold: all[0], ring: null } : { fold: null, ring: all[0] };
    }
    function addPair(y, kind, lane, bend) {
      const red = kind === 'ash';
      const spread = Math.min(50, api.w * 0.11);
      const spec = {
        id: seq++, anchor: lane, spread, red, bend: bend || 0,
        gate: kind === 'gate', heal: kind === 'glow',
        threat: kind === 'school' || kind === 'gate',
        up: actAt(api.runT) === 2,
      };
      const y2 = y + (spec.bend ? spec.bend * 28 : 3);
      const x2 = lane + spread * (spec.bend ? 0.4 : 1);
      motes.push({ t: red ? 2 : 0, x: lane - spread, y, saved: false, spec });
      motes.push({ t: red ? 3 : 1, x: x2, y: y2, saved: false, spec });
      if (spec.gate) gate.left += 1;
    }
    function school(y, kind, lane, n, bend) {
      for (let i = 0; i < (n || 8); i++) addPair(y + i * 16, kind, lane, bend);
    }
    function seedLife() {
      life = [];
      shafts = [];
      for (let i = 0; i < 4; i++) shafts.push({ x: api.w * (0.15 + i * 0.22), w: 36 + i * 8, p: Math.random() });
      for (let i = 0; i < 22; i++) {
        life.push({
          kind: 'jelly', x: Math.random() * api.w, y: Math.random() * api.h,
          r: 18 + Math.random() * 22, vy: 18 + Math.random() * 30, z: 0.25 + Math.random() * 0.3,
          phase: Math.random() * 6, charged: false,
        });
      }
      for (let i = 0; i < 42; i++) {
        life.push({
          kind: 'fish', x: Math.random() * api.w, y: Math.random() * api.h,
          r: 7 + Math.random() * 8, vy: 40 + Math.random() * 50, z: 0.55 + Math.random() * 0.25,
          phase: Math.random() * 6, charged: false,
        });
      }
      for (let i = 0; i < 48; i++) {
        life.push({
          kind: 'spark', x: Math.random() * api.w, y: Math.random() * api.h,
          r: 2 + Math.random() * 2.5, vy: 60 + Math.random() * 70, z: 0.85,
          phase: Math.random() * 6, charged: false,
        });
      }
    }
    function paint() {
      $('score').textContent = String(api.score);
      $('best').textContent = api.best ? 'BEST ' + api.best : '';
      $('depthfill').style.height = Math.max(4, goal) + '%';
      $('actname').textContent = api.actName || 'STILLWATER';
      $('lamps').textContent = '||||'.slice(0, flame) + '····'.slice(flame);
    }
    function layout() {
      motes = [];
      seq = 1;
      goal = 0;
      flame = 4;
      combo = 0;
      bestCombo = 0;
      comboT = 0;
      spawn = 0.35;
      hurtLock = 0;
      prev = 1;
      won = false;
      bloom = 0;
      slowT = 0;
      scroll = 0;
      gate.wave = 0;
      gate.left = 0;
      gate.wait = 0.4;
      gate.missed = false;
      api.lives = 4;
      api.goal = 0;
      api.acted = 0;
      api.act = 1;
      api.stars = 0;
      api.actName = ACT[1];
      api.chain = 0;
      api.slowmo = 1;
      $('obj').textContent = SAY[1];
      $('end').hidden = true;
      seedLife();
      school(api.h * 0.2, 'school', api.w * 0.5, 8, 0);
      school(api.h * 0.42, 'school', api.w * 0.48, 6, 0);
      school(api.h * 0.58, 'drift', api.w * 0.34, 5, 0);
      paint();
    }
    function canHurt() { return api.acted >= 1 && api.runT >= 3; }
    function slip() {
      if (!canHurt() || hurtLock > 0 || won) return;
      hurtLock = 0.7;
      flame = Math.max(0, flame - 1);
      api.lives = flame;
      goal = Math.max(0, goal - 3);
      combo = 0;
      api.tone(520, 0.1, 0.03, 'sine');
      api.shake(4);
      if (flame <= 0) api.end('down');
    }
    function onAct(act) {
      api.actName = ACT[act];
      $('obj').textContent = SAY[act];
      $('call').textContent = act === 2 ? 'UPWELL' : ACT[act];
      $('call').classList.add('on');
      api.tone(420 + act * 40, 0.16, 0.028, 'sine');
      api.tone(680 + act * 30, 0.2, 0.016, 'sine');
      for (const d of motes) if (!d.saved) d.spec.up = act === 2;
      if (act === 5) {
        motes = [];
        gate.wave = 0;
        gate.left = 0;
        gate.wait = 0.3;
        gate.missed = false;
        if (goal >= 55) {
          flame = 4;
          api.lives = 4;
          $('call').textContent = 'THE DEEP KNOWS YOU';
        }
      }
    }
    function stars() {
      if (won || goal >= 100) return 3;
      const act = actAt(api.runT);
      if (act >= 4 || goal >= 48) return 2;
      if (goal > 3 || act >= 2) return 1;
      return 0;
    }
    function pointHint() {
      const act = actAt(api.runT);
      const cand = motes.filter((d) => !d.saved && d.t === 0 && !d.spec.red);
      if (!cand.length) { api.hintX = -1; return; }
      cand.sort((a, b) => (act === 2 || a.spec.up ? a.y - b.y : b.y - a.y));
      const a = cand[0];
      const b = motes.find((d) => d !== a && d.spec === a.spec && !d.saved);
      hintLine(api, a, b);
    }
    function reset() { layout(); }

    return {
      reset,
      toggleMod() {
        try {
          if (localStorage.getItem('crease-5-b-unlock') !== '1') return;
          const on = localStorage.getItem('crease-5-b-mod') === '1';
          localStorage.setItem('crease-5-b-mod', on ? '0' : '1');
          $('mod').classList.toggle('on', !on);
        } catch (e) { /* ignore */ }
      },
      onEnd(why) {
        $('endscore').textContent = String(api.score);
        $('endbest').textContent = api.best ? 'BEST ' + api.best : '';
        $('endwhy').textContent = (why === 'clear' ? 'THE GATE' : 'DIVE AGAIN') + '  ·  ' + Math.round(goal) + '%';
        $('endact').textContent = (api.actName || '') + '  ·  CHAIN ' + (api.bestCombo || 0);
        const starsEl = $('stars');
        starsEl.innerHTML = '<i></i><i></i><i></i>';
        for (let i = 0; i < 3; i++) if (i < api.stars) starsEl.children[i].className = 'on';
        let unlocked = false;
        try { unlocked = localStorage.getItem('crease-5-b-unlock') === '1'; } catch (e) { unlocked = false; }
        $('mod').hidden = !unlocked;
        $('end').hidden = false;
      },
      veil(g) {
        g.fillStyle = 'rgba(8, 40, 54, 0.18)';
        g.fillRect(0, 0, api.w, api.h);
      },
      update(dt) {
        const act = actAt(api.runT);
        api.act = act;
        if (act !== prev) { prev = act; onAct(act); }
        const dir = act === 2 ? -1 : 1;
        scroll += dt * dir * (36 + goal * 0.2);
        const { ring } = hands();
        const R = ring ? Math.min(130, 28 + (performance.now() - ring.t0) * 0.08) : 0;
        for (const c of life) {
          c.y += c.vy * c.z * dir * dt;
          c.x += Math.sin(api.runT * 1.4 + c.phase) * 18 * dt;
          if (c.y > api.h + 30) c.y = -20;
          if (c.y < -30) c.y = api.h + 20;
          if (ring && Math.hypot(c.x - ring.x, c.y - ring.y) < R) c.charged = true;
        }
        const pace = ([0, 112, 150, 90, 168, 140][act]) * (api.runT < 2.2 ? 0.55 : 1) * (slowT > 0 ? 0.4 : 1);
        for (const d of motes) {
          if (d.saved) continue;
          const up = d.spec.up ? -1 : 1;
          d.y += pace * up * dt;
          const side = d.t % 2 === 0 ? -1 : 1;
          const tx = d.spec.anchor + side * d.spec.spread * (d.t % 2 === 0 || !d.spec.bend ? 1 : 0.4);
          d.x += (tx - d.x) * Math.min(1, dt * 8);
          if (d.spec.bend && d.t % 2 === 1) {
            const lead = motes.find((o) => o.spec === d.spec && o.t % 2 === 0);
            if (lead) d.y += ((lead.y + d.spec.bend * 28) - d.y) * Math.min(1, dt * 6);
          }
        }
        const groups = new Map();
        for (const d of motes) if (!d.saved && d.t % 2 === 0 && !groups.has(d.spec)) groups.set(d.spec, d);
        for (const [spec, d] of groups) {
          const passed = spec.up ? d.y < api.h * 0.08 : d.y > api.h * 0.93;
          if (!passed) continue;
          for (const m of motes) if (m.spec === spec) m.saved = true;
          if (spec.red || !spec.threat) continue;
          if (spec.gate) { gate.left = Math.max(0, gate.left - 1); gate.missed = true; }
          slip();
        }
        hurtLock = Math.max(0, hurtLock - dt);
        comboT = Math.max(0, comboT - dt);
        if (comboT <= 0) combo = 0;
        if (slowT > 0) { slowT -= dt; if (slowT <= 0) api.slowmo = 1; }
        bloom = Math.max(0, bloom - dt);
        chainT = Math.max(0, chainT - dt);
        spawn -= dt;
        const safeLeft = motes.some((d) => !d.saved && d.spec.threat && !d.spec.red);
        if (spawn <= 0 && act < 5 && !won) {
          spawn = safeLeft ? (act === 3 ? 0.7 : 0.46) : 0.1;
          const y = act === 2 ? api.h * 0.96 : api.h * 0.04;
          if (act >= 4) school(y, 'school', api.w * (Math.random() < 0.5 ? 0.32 : 0.68), 7, Math.random() < 0.5 ? 1 : -1);
          else if (act >= 2 && act !== 3 && Math.random() < 0.25) school(y, 'ash', api.w * (Math.random() < 0.5 ? 0.18 : 0.82), 5, 0);
          else if (act === 3 && Math.random() < 0.35) school(y, 'glow', api.w * 0.5, 6, 0);
          else school(y, Math.random() < 0.4 ? 'drift' : 'school', api.w * 0.5, 8, 0);
        }
        if (act === 5 && !won && gate.left <= 0 && gate.wave < 3) {
          gate.wait -= dt;
          if (gate.wait <= 0) {
            gate.wave += 1;
            gate.missed = false;
            school(api.h * 0.08, 'gate', api.w * [0.34, 0.5, 0.66][gate.wave - 1], 9, 0);
            gate.wait = 0.9;
          }
        }
        if (act === 5 && !won && gate.wave >= 3 && gate.left <= 0 && gate.missed) {
          gate.wave = 2;
          gate.wait = 0.65;
          gate.missed = false;
        }
        if (motes.length > 150) motes = motes.filter((d) => !d.saved);
        api.count = life.length + motes.filter((d) => !d.saved).length + shafts.length;
        api.goal = goal;
        api.lives = flame;
        api.bestCombo = bestCombo;
        api.stars = stars();
        api.chain = chainT > 0 ? chainN : 0;
        pointHint();
        paint();
      },
      onLift(g) {
        const line = lineOf(g);
        if (!line) return;
        api.acted += 1;
        const hit = classify(motes, line, thresh());
        if (hit.danger.length) {
          hit.danger.concat(hit.safe).forEach((p) => { p.a.saved = true; p.b.saved = true; });
          combo = 0;
          slip();
          return;
        }
        if (!hit.safe.length) return;
        const charged = life.filter((c) => c.charged).length;
        const loaded = charged >= 6;
        const perfect = hit.safe.every((p) => p.dist < 20);
        let gates = 0;
        let healed = false;
        hit.safe.forEach((p) => {
          p.a.saved = true;
          p.b.saved = true;
          if (p.a.spec.gate) gates += 1;
          if (p.a.spec.heal && perfect) healed = true;
          api.burst(p.a.x, p.a.y, TEAL, 5, 100);
          api.burst(p.b.x, p.b.y, MINT, 4, 80);
        });
        let extra = 0;
        if (loaded) {
          for (const c of life) if (c.charged) { c.charged = false; extra += 1; api.burst(c.x, c.y, MINT, 3, 60); }
        }
        const chain = hit.safe.length * 2 + extra;
        combo = comboT > 0 ? combo + 1 : 1;
        comboT = 1.4;
        if (combo > bestCombo) bestCombo = combo;
        api.bestCombo = bestCombo;
        chainN = chain;
        chainT = 0.8;
        const gain = Math.round(chain * 16 * (1 + Math.min(8, combo) * 0.14) * (loaded ? 1.8 : 1) * (perfect ? 1.3 : 1));
        api.addScore(gain);
        const room = actAt(api.runT) >= 5 ? 100 : 92;
        goal = api.clamp(goal + (loaded ? 0.42 : 0.2) + (chain >= 24 ? 0.12 : 0), 0, room);
        api.tone(480 + Math.min(20, chain) * 16, 0.08, 0.026, 'sine');
        api.tone(720 + chain * 8, 0.12, 0.014, 'sine');
        if (chain >= 10 || loaded) {
          bloom = Math.min(0.6, 0.24 + chain * 0.01);
          api.shake(chain >= 24 || loaded ? 7 : 4);
        }
        if (chain >= 30 || loaded) {
          slowT = 0.1;
          api.slowmo = 0.5;
        }
        if (healed) {
          flame = Math.min(4, flame + 1);
          api.lives = flame;
        }
        if (gates) {
          gate.left = Math.max(0, gate.left - gates);
          if (gate.wave >= 3 && gate.left <= 0 && !gate.missed && !won) {
            won = true;
            goal = 100;
            api.goal = 100;
            api.stars = 3;
            bloom = 0.7;
            api.slowmo = 0.4;
            api.tone(520, 0.18, 0.03, 'sine');
            api.tone(880, 0.26, 0.02, 'sine');
            api.end('clear');
          }
        }
        api.goal = goal;
      },
      draw(g) {
        const act = actAt(api.runT);
        g.fillStyle = '#042833';
        g.fillRect(0, 0, api.w, api.h);
        for (let i = 0; i < 10; i++) {
          const band = api.h / 10;
          const y = ((i * band + scroll * (0.4 + i * 0.15)) % (api.h + band) + api.h) % (api.h + band) - band;
          g.fillStyle = i % 2 ? 'rgba(16, 110, 120, 0.42)' : 'rgba(6, 46, 78, 0.5)';
          g.fillRect(0, y, api.w, band * 0.92);
        }
        for (const s of shafts) {
          const x = s.x + Math.sin(api.runT * 0.4 + s.p) * 24;
          const grad = g.createLinearGradient(x, 0, x + s.w, api.h);
          grad.addColorStop(0, 'rgba(125, 206, 196, 0.0)');
          grad.addColorStop(0.5, 'rgba(125, 206, 196, 0.09)');
          grad.addColorStop(1, 'rgba(125, 206, 196, 0.0)');
          g.fillStyle = grad;
          g.fillRect(x, 0, s.w, api.h);
        }
        const { ring } = hands();
        for (const c of life) {
          g.globalAlpha = c.kind === 'spark' ? 0.75 : 0.88;
          if (c.kind === 'jelly') {
            g.fillStyle = c.charged ? MINT : hexAlpha(TEAL, 0.55);
            g.beginPath();
            g.ellipse(c.x, c.y, c.r, c.r * 0.72, 0, 0, Math.PI * 2);
            g.fill();
            g.strokeStyle = hexAlpha(MINT, 0.45);
            g.lineWidth = 1.5;
            for (let k = -1; k <= 1; k++) {
              g.beginPath();
              g.moveTo(c.x + k * c.r * 0.4, c.y + c.r * 0.4);
              g.quadraticCurveTo(c.x + k * 10, c.y + c.r + 16, c.x + k * 16, c.y + c.r + 28 + Math.sin(api.runT * 3 + c.phase) * 6);
              g.stroke();
            }
          } else if (c.kind === 'fish') {
            const ang = Math.sin(api.runT * 2 + c.phase) * 0.4 + (act === 2 ? -1.2 : 1.2);
            g.save();
            g.translate(c.x, c.y);
            g.rotate(ang);
            g.fillStyle = c.charged ? MINT : VIOLET;
            g.beginPath();
            g.ellipse(0, 0, c.r, c.r * 0.42, 0, 0, Math.PI * 2);
            g.fill();
            g.beginPath();
            g.moveTo(-c.r * 0.7, 0);
            g.lineTo(-c.r * 1.35, c.r * 0.4);
            g.lineTo(-c.r * 1.35, -c.r * 0.4);
            g.fill();
            g.restore();
          } else {
            g.fillStyle = c.charged ? MINT : TEAL;
            g.beginPath();
            g.arc(c.x, c.y, c.r, 0, Math.PI * 2);
            g.fill();
          }
        }
        g.globalAlpha = 1;
        if (ring) {
          const rad = Math.min(130, 28 + (performance.now() - ring.t0) * 0.08);
          g.strokeStyle = hexAlpha(MINT, 0.8);
          g.lineWidth = 3;
          g.beginPath();
          g.arc(ring.x, ring.y, rad, 0, Math.PI * 2);
          g.stroke();
        }
        const fold = hands().fold;
        const line = lineOf(fold);
        if (line) {
          g.strokeStyle = hexAlpha(MINT, 0.9);
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(line.ax - line.dx * 800, line.ay - line.dy * 800);
          g.lineTo(line.ax + line.dx * 800, line.ay + line.dy * 800);
          g.stroke();
          g.strokeStyle = hexAlpha(TEAL, 0.25);
          g.lineWidth = 14;
          g.stroke();
        }
        for (const d of motes) {
          if (d.saved) continue;
          const ang = d.spec.up ? -1.15 : 1.15;
          g.save();
          g.translate(d.x, d.y);
          g.rotate(ang + (d.spec.bend || 0) * 0.4);
          g.fillStyle = d.spec.red ? '#d9899a' : d.spec.heal ? '#f0e2a8' : MINT;
          g.globalAlpha = 0.95;
          g.beginPath();
          g.ellipse(0, 0, 9, 4.2, 0, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.moveTo(-6, 0);
          g.lineTo(-13, 4);
          g.lineTo(-13, -4);
          g.fill();
          g.restore();
        }
        g.globalAlpha = 1;
        if (bloom > 0) {
          const wash = g.createRadialGradient(api.w * 0.5, api.h * 0.4, 20, api.w * 0.5, api.h * 0.5, api.h * 0.75);
          wash.addColorStop(0, 'rgba(183, 234, 212, ' + (0.26 * Math.min(1, bloom / 0.4)) + ')');
          wash.addColorStop(1, 'rgba(8, 40, 60, 0)');
          g.fillStyle = wash;
          g.fillRect(0, 0, api.w, api.h);
        }
        if (chainT > 0) {
          g.fillStyle = 'rgba(214, 246, 236, 0.92)';
          g.font = '700 28px ui-monospace, Menlo, monospace';
          g.fillText('CHAIN ' + chainN, 18, api.h * 0.34);
        }
        if (api.runT < 3.2) {
          g.globalAlpha = api.runT < 2.3 ? 0.95 : (3.2 - api.runT);
          g.fillStyle = '#d7f6ee';
          g.font = '700 26px ui-monospace, Menlo, monospace';
          g.fillText('REACH THE GATE', 16, api.h * 0.2);
          g.globalAlpha = 1;
        }
      },
    };
  },
});
