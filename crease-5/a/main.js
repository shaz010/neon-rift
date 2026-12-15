import { boot } from '../shared/session.js';
import { actAt, classify, hexAlpha, hintLine, lineOf } from '../shared/fold.js';

const ACT = ['', 'KINDLING', 'CROSSWIND', 'QUIET FIRE', 'TWO RIVERS', 'THE GALE'];
const SAY = ['', 'KEEP THE HEARTH', 'LET THE ASH PASS', 'PERFECT FOLDS MEND', 'CHOOSE A RIVER', 'CLAP THE GALE'];
const FIRE = '#e7a15a';
const ASH = '#c46b7a';
const SMOKE = '#6a3d58';

boot({
  id: 'a',
  duration: 168,
  create(api) {
    let motes = [];
    let smoke = [];
    let sparks = [];
    let seq = 1;
    let goal = 0;
    let shield = 4;
    let combo = 0;
    let bestCombo = 0;
    let comboT = 0;
    let spawn = 0.35;
    let hurtLock = 0;
    let prev = 1;
    let won = false;
    let bloom = 0;
    let chainT = 0;
    let chainN = 0;
    let slowT = 0;
    let scroll = 0;
    const boss = { wave: 0, left: 0, wait: 0.45, missed: false };

    const $ = (id) => document.getElementById(id);
    function mod() { return api.modOn(); }
    function thresh() {
      const act = actAt(api.runT);
      return (act === 3 ? 108 : act >= 4 ? 80 : 92) + (mod() ? 22 : 0);
    }
    function speed() { return [0, 118, 156, 96, 172, 148][actAt(api.runT)]; }

    function addPair(y, kind, lane) {
      const red = kind === 'ash';
      const spread = Math.min(46, api.w * 0.1);
      const spec = {
        id: seq++, anchor: lane, spread, red,
        boss: kind === 'boss', heal: kind === 'mend',
        threat: kind === 'ember' || kind === 'boss',
        locked: kind === 'boss' || kind === 'ash' || actAt(api.runT) >= 4,
      };
      motes.push({ t: red ? 2 : 0, x: lane - spread, y, saved: false, spec });
      motes.push({ t: red ? 3 : 1, x: lane + spread, y: y + 2, saved: false, spec });
      if (spec.boss) boss.left += 1;
    }
    function ribbon(y, kind, lane, n) {
      const count = n || 7;
      for (let i = 0; i < count; i++) addPair(y + i * 15, kind, lane);
    }
    function ambient() {
      smoke = [];
      sparks = [];
      for (let i = 0; i < 26; i++) {
        smoke.push({
          x: Math.random() * api.w, y: Math.random() * api.h,
          r: 70 + Math.random() * 120, vy: -16 - Math.random() * 26,
          vx: (Math.random() - 0.5) * 14, a: 0.1 + Math.random() * 0.1,
        });
      }
      for (let i = 0; i < 90; i++) {
        sparks.push({
          x: Math.random() * api.w, y: Math.random() * api.h,
          r: 3.5 + Math.random() * 5.5, vy: -70 - Math.random() * 110,
          vx: (Math.random() - 0.5) * 40, hot: Math.random() < 0.45, dead: false,
        });
      }
    }
    function paint() {
      $('score').textContent = String(api.score);
      $('best').textContent = api.best ? 'BEST ' + api.best : '';
      $('wickfill').style.height = Math.max(6, goal) + '%';
      $('actname').textContent = api.actName || 'KINDLING';
      const box = $('flames');
      if (box.childElementCount !== 4) box.innerHTML = '<i></i><i></i><i></i><i></i>';
      for (let i = 0; i < 4; i++) box.children[i].className = i < shield ? 'on' : '';
    }
    function layout() {
      motes = [];
      seq = 1;
      goal = 0;
      shield = 4;
      combo = 0;
      bestCombo = 0;
      comboT = 0;
      spawn = 0.4;
      hurtLock = 0;
      prev = 1;
      won = false;
      bloom = 0;
      chainT = 0;
      slowT = 0;
      boss.wave = 0;
      boss.left = 0;
      boss.wait = 0.45;
      boss.missed = false;
      api.lives = 4;
      api.goal = 0;
      api.acted = 0;
      api.stars = 0;
      api.act = 1;
      api.actName = ACT[1];
      api.chain = 0;
      api.slowmo = 1;
      $('obj').textContent = SAY[1];
      $('end').hidden = true;
      ambient();
      ribbon(api.h * 0.16, 'ember', api.w * 0.32, 8);
      ribbon(api.h * 0.3, 'ember', api.w * 0.68, 8);
      ribbon(api.h * 0.46, 'ember', api.w * 0.5, 7);
      paint();
    }
    function canHurt() { return api.acted >= 1 && api.runT >= 3; }
    function crack() {
      if (!canHurt() || hurtLock > 0 || won) return;
      hurtLock = 0.72;
      shield = Math.max(0, shield - 1);
      api.lives = shield;
      combo = 0;
      api.tone(110, 0.12, 0.04, 'triangle');
      api.shake(5);
      if (shield <= 0) api.end('down');
    }
    function onAct(act) {
      api.actName = ACT[act];
      $('obj').textContent = SAY[act];
      $('call').textContent = ACT[act];
      $('call').classList.add('on');
      setTimeout(() => { const c = $('call'); if (c) c.classList.remove('on'); }, 1400);
      api.tone(150 + act * 24, 0.22, 0.035, 'triangle');
      api.crackle(0.2, 280, 0.05);
      if (act === 5) {
        motes = motes.filter((d) => d.spec.boss);
        boss.wave = 0;
        boss.left = 0;
        boss.wait = 0.35;
        boss.missed = false;
      }
    }
    function stars() {
      if (won || goal >= 100) return 3;
      const act = actAt(api.runT);
      if (act >= 4 || goal >= 50) return 2;
      if (goal > 3 || act >= 2) return 1;
      return 0;
    }
    function pointHint() {
      const cand = motes.filter((d) => !d.saved && d.t === 0 && !d.spec.red);
      if (!cand.length) { api.hintX = -1; return; }
      cand.sort((a, b) => b.y - a.y);
      const a = cand[0];
      const b = motes.find((d) => d !== a && d.spec === a.spec && !d.saved);
      hintLine(api, a, b);
    }
    function ignite(seeds) {
      let extra = 0;
      let front = seeds.slice();
      for (let wave = 0; wave < 3; wave++) {
        const next = [];
        for (const s of front) {
          for (const e of sparks) {
            if (e.dead) continue;
            if (Math.hypot(e.x - s.x, e.y - s.y) < (mod() ? 88 : 70)) {
              e.dead = true;
              extra += 1;
              next.push(e);
              api.burst(e.x, e.y, e.hot ? FIRE : '#c47d8a', 4, 90);
            }
          }
        }
        if (!next.length) break;
        front = next;
      }
      return extra;
    }
    function reset() { layout(); }

    return {
      reset,
      toggleMod() {
        try {
          if (localStorage.getItem('crease-5-a-unlock') !== '1') return;
          const on = localStorage.getItem('crease-5-a-mod') === '1';
          localStorage.setItem('crease-5-a-mod', on ? '0' : '1');
          $('mod').classList.toggle('on', !on);
        } catch (e) { /* ignore */ }
      },
      onEnd(why) {
        $('endscore').textContent = String(api.score);
        $('endbest').textContent = api.best ? 'BEST ' + api.best : '';
        $('endwhy').textContent = (why === 'clear' ? 'DAWN' : 'FEED THE FIRE') + '  ·  ' + Math.round(goal) + '%';
        $('endact').textContent = (api.actName || '') + '  ·  CHAIN ' + (api.bestCombo || 0);
        const starsEl = $('stars');
        starsEl.innerHTML = '<i></i><i></i><i></i>';
        for (let i = 0; i < 3; i++) if (i < api.stars) starsEl.children[i].className = 'on';
        let unlocked = false;
        try { unlocked = localStorage.getItem('crease-5-a-unlock') === '1'; } catch (e) { unlocked = false; }
        $('mod').hidden = !unlocked;
        $('end').hidden = false;
      },
      veil(g) {
        g.fillStyle = 'rgba(90, 30, 40, 0.16)';
        g.fillRect(0, 0, api.w, api.h);
      },
      update(dt) {
        const act = actAt(api.runT);
        api.act = act;
        if (act !== prev) { prev = act; onAct(act); }
        scroll += dt * 40;
        const pace = speed() * (api.runT < 2.2 ? 0.55 : 1) * (slowT > 0 ? 0.4 : 1);
        const seen = new Set();
        for (const d of motes) {
          if (d.saved || seen.has(d.spec)) continue;
          seen.add(d.spec);
          if (d.spec.red) d.spec.anchor += (d.spec.anchor < api.w * 0.5 ? -1 : 1) * 70 * dt;
          else if (act === 2 && !d.spec.locked) d.spec.anchor = api.w * 0.5 + Math.sin(api.runT * 1.4) * api.w * 0.2;
        }
        for (const d of motes) {
          if (d.saved) continue;
          d.y += pace * dt * (d.spec.red ? 0.65 : 1);
          const side = d.t % 2 === 0 ? -1 : 1;
          const tx = d.spec.anchor + side * d.spec.spread;
          d.x += (tx - d.x) * Math.min(1, dt * 9);
        }
        const groups = new Map();
        for (const d of motes) if (!d.saved && d.t % 2 === 0 && !groups.has(d.spec)) groups.set(d.spec, d);
        for (const [spec, d] of groups) {
          if (spec.red && (spec.anchor < -30 || spec.anchor > api.w + 30)) {
            for (const m of motes) if (m.spec === spec) m.saved = true;
            continue;
          }
          if (!spec.threat) {
            if (d.y > api.h + 20) for (const m of motes) if (m.spec === spec) m.saved = true;
            continue;
          }
          if (d.y > api.h * 0.9) {
            for (const m of motes) if (m.spec === spec) m.saved = true;
            api.burst(d.x, api.h * 0.88, ASH, 8, 70);
            if (spec.boss) { boss.left = Math.max(0, boss.left - 1); boss.missed = true; }
            crack();
          }
        }
        for (const s of smoke) {
          s.y += s.vy * dt;
          s.x += s.vx * dt;
          if (s.y < -120) { s.y = api.h + 40; s.x = Math.random() * api.w; }
        }
        for (const s of sparks) {
          if (s.dead) {
            s.y = api.h * (0.75 + Math.random() * 0.3);
            s.x = Math.random() * api.w;
            s.dead = false;
            continue;
          }
          s.y += s.vy * dt;
          s.x += s.vx * dt;
          if (s.y < -10) { s.y = api.h + 8; s.x = Math.random() * api.w; }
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
          spawn = safeLeft ? (act === 3 ? 0.62 : 0.42) : 0.1;
          const lanes = [0.28, 0.5, 0.72];
          const lane = api.w * lanes[Math.floor(Math.random() * (act >= 4 ? 3 : 3))];
          if (act >= 2 && act !== 3 && Math.random() < 0.28) ribbon(api.h * 0.08, 'ash', Math.random() < 0.5 ? api.w * 0.16 : api.w * 0.84, 5);
          else if (act === 3 && Math.random() < 0.4) ribbon(api.h * 0.08, 'mend', lane, 6);
          else ribbon(api.h * 0.06, act >= 4 ? 'ember' : (Math.random() < 0.45 ? 'cinder' : 'ember'), lane, act === 1 ? 8 : 7);
        }
        if (act === 5 && !won && boss.left <= 0 && boss.wave < 3) {
          boss.wait -= dt;
          if (boss.wait <= 0) {
            boss.wave += 1;
            boss.missed = false;
            ribbon(api.h * 0.1, 'boss', api.w * [0.32, 0.5, 0.68][boss.wave - 1], 10);
            boss.wait = 0.95;
          }
        }
        if (act === 5 && !won && boss.wave >= 3 && boss.left <= 0 && boss.missed) {
          boss.wave = 2;
          boss.wait = 0.7;
          boss.missed = false;
          $('call').textContent = 'THE GALE RETURNS';
          $('call').classList.add('on');
        }
        if (motes.length > 160) motes = motes.filter((d) => !d.saved);
        let sparkN = 0;
        for (const s of sparks) if (!s.dead) sparkN += 1;
        api.count = smoke.length + sparkN + motes.filter((d) => !d.saved).length + 8;
        api.goal = goal;
        api.lives = shield;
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
          hit.danger.concat(hit.safe).forEach((p) => { p.a.saved = true; p.b.saved = true; api.burst(p.a.x, p.a.y, ASH, 8, 80); });
          combo = 0;
          crack();
          return;
        }
        if (!hit.safe.length) return;
        const perfect = hit.safe.every((p) => p.dist < 18);
        const seeds = [];
        let bosses = 0;
        let healed = false;
        hit.safe.forEach((p) => {
          p.a.saved = true;
          p.b.saved = true;
          seeds.push(p.a, p.b);
          if (p.a.spec.boss) bosses += 1;
          if (p.a.spec.heal && perfect) healed = true;
          api.burst(p.a.x, p.a.y, FIRE, 6, 120);
        });
        const extra = ignite(seeds);
        const chain = hit.safe.length * 2 + extra;
        combo = comboT > 0 ? combo + hit.safe.length : hit.safe.length;
        comboT = 1.5;
        if (combo > bestCombo) bestCombo = combo;
        api.bestCombo = bestCombo;
        chainN = chain;
        chainT = 0.85;
        const gain = Math.round(chain * 18 * (1 + Math.min(8, combo) * 0.12) * (perfect ? 1.45 : 1));
        api.addScore(gain);
        const room = actAt(api.runT) >= 5 ? 100 : 92;
        goal = api.clamp(goal + 0.18 + (chain >= 24 ? 0.22 : 0) + (perfect ? 0.08 : 0), 0, room);
        api.tone(180 + Math.min(24, chain) * 14, 0.09, 0.03, 'triangle');
        api.tone(90 + chain * 6, 0.14, 0.02, 'sine');
        if (chain >= 10) {
          bloom = Math.min(0.62, 0.22 + chain * 0.012);
          api.shake(chain >= 24 ? 8 : 5);
          api.crackle(0.16, 320 + chain * 4, 0.05);
        }
        if (chain >= 30) {
          slowT = 0.12;
          api.slowmo = 0.5;
        }
        if (healed) {
          shield = Math.min(4, shield + 1);
          api.lives = shield;
          $('call').textContent = 'MENDED';
          $('call').classList.add('on');
        }
        if (bosses) {
          boss.left = Math.max(0, boss.left - bosses);
          if (boss.wave >= 3 && boss.left <= 0 && !boss.missed && !won) {
            won = true;
            goal = 100;
            api.goal = 100;
            api.stars = 3;
            bloom = 0.7;
            api.slowmo = 0.4;
            api.tone(220, 0.2, 0.04, 'triangle');
            api.tone(440, 0.28, 0.03, 'sine');
            api.end('clear');
          }
        }
        api.goal = goal;
      },
      draw(g) {
        const sky = g.createLinearGradient(0, 0, 0, api.h);
        sky.addColorStop(0, '#3a1838');
        sky.addColorStop(0.45, '#4a2030');
        sky.addColorStop(1, '#2a1020');
        g.fillStyle = sky;
        g.fillRect(0, 0, api.w, api.h);
        for (let i = 0; i < 8; i++) {
          const y = ((i * api.h) / 8 + scroll * (0.3 + i * 0.08)) % (api.h + 40) - 20;
          g.fillStyle = i % 2 ? 'rgba(190, 80, 60, 0.16)' : 'rgba(110, 40, 80, 0.14)';
          g.fillRect(0, y, api.w, api.h * 0.09);
        }
        const hearth = api.h * 0.9;
        const glow = g.createRadialGradient(api.w * 0.5, hearth, 20, api.w * 0.5, hearth, 220);
        glow.addColorStop(0, 'rgba(231,161,90,' + (0.35 + shield * 0.06) + ')');
        glow.addColorStop(0.5, 'rgba(160, 50, 60, 0.16)');
        glow.addColorStop(1, 'rgba(160, 50, 60, 0)');
        g.fillStyle = glow;
        g.beginPath();
        g.arc(api.w * 0.5, hearth, 220, 0, Math.PI * 2);
        g.fill();
        for (const s of smoke) {
          g.globalAlpha = s.a;
          g.fillStyle = SMOKE;
          g.beginPath();
          g.ellipse(s.x, s.y, s.r, s.r * 0.62, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
        for (const s of sparks) {
          if (s.dead) continue;
          g.globalAlpha = s.hot ? 0.9 : 0.55;
          g.fillStyle = s.hot ? FIRE : '#e7c49a';
          g.beginPath();
          g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
        g.strokeStyle = hexAlpha(FIRE, 0.9);
        g.lineWidth = 8;
        g.beginPath();
        g.arc(api.w * 0.5, hearth, 46, Math.PI, Math.PI + Math.PI * (shield / 4));
        g.stroke();
        const line = lineOf(api.finger());
        if (line) {
          g.strokeStyle = hexAlpha(FIRE, 0.85);
          g.lineWidth = 8;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(line.ax - line.dx * 900, line.ay - line.dy * 900);
          g.lineTo(line.ax + line.dx * 900, line.ay + line.dy * 900);
          g.stroke();
          g.strokeStyle = hexAlpha('#f0c9a0', 0.35);
          g.lineWidth = 2;
          g.stroke();
        }
        for (const d of motes) {
          if (d.saved) continue;
          g.fillStyle = d.spec.red ? ASH : d.spec.heal ? '#f0d2a4' : FIRE;
          g.globalAlpha = 0.92;
          g.beginPath();
          g.arc(d.x, d.y, d.spec.boss ? 11 : 9, 0, Math.PI * 2);
          g.fill();
          g.globalAlpha = 0.4;
          g.beginPath();
          g.arc(d.x, d.y, d.spec.boss ? 20 : 16, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
        if (bloom > 0) {
          const wash = g.createRadialGradient(api.w * 0.5, hearth, 10, api.w * 0.5, api.h * 0.5, api.h * 0.7);
          wash.addColorStop(0, 'rgba(231,161,90,' + (0.28 * bloom / 0.42) + ')');
          wash.addColorStop(1, 'rgba(120, 40, 60, 0)');
          g.fillStyle = wash;
          g.fillRect(0, 0, api.w, api.h);
        }
        if (chainT > 0) {
          g.fillStyle = 'rgba(243, 214, 180, 0.92)';
          g.font = '700 42px Georgia, serif';
          g.textAlign = 'center';
          g.fillText('×' + chainN, api.w * 0.5, api.h * 0.42);
          g.textAlign = 'left';
        }
        if (api.runT < 3.2) {
          g.globalAlpha = api.runT < 2.3 ? 0.95 : (3.2 - api.runT);
          g.fillStyle = '#f3e2d4';
          g.font = 'italic 28px Georgia, serif';
          g.fillText('Keep the hearth', 22, api.h * 0.42);
          g.globalAlpha = 1;
        }
      },
    };
  },
});
