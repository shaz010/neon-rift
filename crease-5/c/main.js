import { boot } from '../shared/session.js';
import { actAt, classify, hexAlpha, hintLine, lineOf } from '../shared/fold.js';

const ACT = ['', 'PULSE', 'TURN', 'WIDE', 'CHORD', 'CADENCE'];
const SAY = ['', 'FILL THE RING', 'THE RING TURNS', 'A WIDE BAR', 'IGNORE THE ASH', 'LAND THE CADENCE'];
const LILAC = '#d5b4ea';
const PEACH = '#f0c2ae';
const MINT = '#b7e0cf';
const PLUM = '#2a1844';

boot({
  id: 'c',
  duration: 168,
  create(api) {
    let dots = [];
    let dust = [];
    let lives = 4;
    let phrase = 0;
    let phrases = 0;
    let goal = 0;
    let combo = 0;
    let bestCombo = 0;
    let comboT = 0;
    let hurtLock = 0;
    let prev = 1;
    let won = false;
    let bloom = 0;
    let chainT = 0;
    let chainN = 0;
    let slowT = 0;
    let spin = 0;
    let spinB = 0;
    let beat = -1;
    let resolved = true;
    let finale = false;
    let cadence = 0;
    let holdT = 0;
    const safeSpec = { red: false };
    const ashSpec = { red: true };

    const $ = (id) => document.getElementById(id);
    function mod() { return api.modOn(); }
    function period() { return [0, 0.92, 0.78, 1.05, 0.7, 0.74][actAt(api.runT)]; }
    function windowBase() {
      const act = actAt(api.runT);
      if (act === 1) return 0.7;
      if (act === 3) return 0.74;
      if (act === 5) return 0.6;
      if (act === 2) return 0.64;
      return 0.64;
    }
    function phase() { return (api.runT % period()) / period(); }
    function windowOpen(extra) {
      if (api.runT < 3.2) return true;
      const p = phase();
      const base = windowBase() + (mod() ? 0.08 : 0) + (extra || 0);
      return p < base;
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
    function geom() {
      return {
        cx: api.w * 0.5,
        cy: api.h * (api.w > api.h ? 0.52 : 0.46),
        rad: Math.min(api.w, api.h) * (api.w > api.h ? 0.34 : 0.4),
      };
    }
    function place(angle) {
      const { cx, cy, rad } = geom();
      const next = [];
      for (let i = 0; i < 7; i++) {
        const R = rad * (0.28 + i * 0.1);
        next.push({ t: 0, x: cx + Math.cos(angle) * R, y: cy + Math.sin(angle) * R, spec: safeSpec, saved: false });
        next.push({ t: 1, x: cx + Math.cos(angle + Math.PI) * R, y: cy + Math.sin(angle + Math.PI) * R, spec: safeSpec, saved: false });
      }
      if (actAt(api.runT) >= 4) {
        const ash = angle + Math.PI / 2;
        for (let i = 0; i < 4; i++) {
          const R = rad * (0.4 + i * 0.14);
          next.push({ t: 2, x: cx + Math.cos(ash) * R, y: cy + Math.sin(ash) * R, spec: ashSpec, saved: false });
          next.push({ t: 3, x: cx + Math.cos(ash + Math.PI) * R, y: cy + Math.sin(ash + Math.PI) * R, spec: ashSpec, saved: false });
        }
      }
      dots = next;
    }
    function seedDust() {
      dust = [];
      for (let i = 0; i < 40; i++) {
        dust.push({
          ring: 0.2 + Math.random() * 0.85,
          ang: Math.random() * Math.PI * 2,
          size: 3 + Math.random() * 5,
          speed: 0.15 + Math.random() * 0.55,
          square: Math.random() < 0.6,
        });
      }
    }
    function paint() {
      $('score').textContent = String(api.score);
      $('best').textContent = api.best ? 'BEST ' + api.best : '';
      $('phrase').textContent = phrase + ' / 8';
      $('actname').textContent = api.actName || 'PULSE';
      $('meter').style.width = Math.max(2, goal) + '%';
      const box = $('lives');
      if (box.childElementCount !== 4) box.innerHTML = '<i></i><i></i><i></i><i></i>';
      for (let i = 0; i < 4; i++) box.children[i].className = i < lives ? 'on' : '';
    }
    function layout() {
      lives = 4;
      phrase = 0;
      phrases = 0;
      goal = 0;
      combo = 0;
      bestCombo = 0;
      comboT = 0;
      hurtLock = 0;
      prev = 1;
      won = false;
      bloom = 0;
      slowT = 0;
      spin = 0.4;
      spinB = 0;
      beat = -1;
      resolved = true;
      finale = false;
      cadence = 0;
      holdT = 0;
      api.lives = 4;
      api.goal = 0;
      api.acted = 0;
      api.act = 1;
      api.stars = 0;
      api.actName = ACT[1];
      api.chain = 0;
      api.slowmo = 1;
      api.hintX = -1;
      $('obj').textContent = SAY[1];
      $('end').hidden = true;
      seedDust();
      place(spin);
      paint();
    }
    function canHurt() { return api.acted >= 1 && api.runT >= 3; }
    function hurt() {
      if (!canHurt() || hurtLock > 0 || won) return;
      hurtLock = 0.55;
      lives = Math.max(0, lives - 1);
      api.lives = lives;
      combo = 0;
      if (finale) phrase = Math.max(0, phrase - 1);
      api.tone(196, 0.1, 0.03, 'sine');
      api.shake(4);
      if (lives <= 0) api.end('down');
    }
    function onAct(act) {
      api.actName = ACT[act];
      $('obj').textContent = SAY[act];
      $('call').textContent = act === 2 ? 'THE RING TURNS' : ACT[act];
      $('call').classList.add('on');
      api.tone(392 + act * 30, 0.14, 0.024, 'sine');
      api.tone(523 + act * 20, 0.18, 0.016, 'triangle');
      if (act === 5) {
        finale = true;
        phrase = 0;
        cadence = 0;
        $('call').textContent = 'CADENCE';
      }
    }
    function stars() {
      if (won || goal >= 100) return 3;
      const act = actAt(api.runT);
      if (act >= 4 || phrases >= 2 || goal >= 46) return 2;
      if (phrases >= 1 || goal > 3 || act >= 2) return 1;
      return 0;
    }
    function reset() { layout(); }

    return {
      reset,
      toggleMod() {
        try {
          if (localStorage.getItem('crease-5-c-unlock') !== '1') return;
          const on = localStorage.getItem('crease-5-c-mod') === '1';
          localStorage.setItem('crease-5-c-mod', on ? '0' : '1');
          $('mod').classList.toggle('on', !on);
        } catch (e) { /* ignore */ }
      },
      onEnd(why) {
        $('endscore').textContent = String(api.score);
        $('endbest').textContent = api.best ? 'BEST ' + api.best : '';
        $('endwhy').textContent = (why === 'clear' ? 'CADENCE' : 'ANOTHER PHRASE') + '  ·  ' + Math.round(goal) + '%';
        $('endact').textContent = (api.actName || '') + '  ·  CHAIN ' + (api.bestCombo || 0);
        const starsEl = $('stars');
        starsEl.innerHTML = '<i></i><i></i><i></i>';
        for (let i = 0; i < 3; i++) if (i < api.stars) starsEl.children[i].className = 'on';
        let unlocked = false;
        try { unlocked = localStorage.getItem('crease-5-c-unlock') === '1'; } catch (e) { unlocked = false; }
        $('mod').hidden = !unlocked;
        $('end').hidden = false;
      },
      veil(g) {
        g.fillStyle = 'rgba(50, 30, 80, 0.16)';
        g.fillRect(0, 0, api.w, api.h);
      },
      update(dt) {
        const act = actAt(api.runT);
        api.act = act;
        if (act !== prev) { prev = act; onAct(act); }
        const { ring } = hands();
        if (ring) holdT += dt;
        else holdT = Math.max(0, holdT - dt);
        const rate = [0, 0.32, 0.62, 0.38, 0.82, 1.05][act];
        const brake = ring ? 0.18 : 1;
        spin += rate * brake * dt;
        spinB -= (0.2 + act * 0.12) * dt;
        place(spin);
        const b = Math.floor(api.runT / period());
        if (b !== beat) {
          if (beat >= 0 && !resolved) hurt();
          beat = b;
          resolved = false;
        }
        if (resolved) dots.forEach((d) => { if (!d.spec.red) d.saved = true; });
        const p = phase();
        const comfortable = !resolved && (api.runT < 3.2 || (p > 0.01 && p < windowBase() * 0.78));
        const live = dots.filter((d) => !d.saved && d.t === 0);
        if (comfortable && live[0]) {
          const partner = dots.find((d) => d.t === 1 && !d.saved && Math.hypot(d.x - live[0].x, d.y - live[0].y) > 20);
          hintLine(api, live[0], partner);
        } else api.hintX = -1;
        for (const d of dust) d.ang += d.speed * dt * (1 + act * 0.15);
        hurtLock = Math.max(0, hurtLock - dt);
        comboT = Math.max(0, comboT - dt);
        if (comboT <= 0) combo = 0;
        if (holdT > 1.15) comboT = Math.max(0, comboT - dt);
        if (slowT > 0) { slowT -= dt; if (slowT <= 0) api.slowmo = 1; }
        bloom = Math.max(0, bloom - dt);
        chainT = Math.max(0, chainT - dt);
        api.count = dust.length + dots.filter((d) => !d.saved).length + 6 * 16;
        api.goal = goal;
        api.lives = lives;
        api.bestCombo = bestCombo;
        api.stars = stars();
        api.chain = chainT > 0 ? chainN : 0;
        paint();
      },
      onLift(g) {
        const { ring } = hands();
        const open = windowOpen(ring ? 0.12 : 0);
        const line = lineOf(g);
        if (!line || resolved) return;
        const hit = classify(dots, line, mod() ? 100 : 84);
        if (!hit.safe.length && !hit.danger.length) return;
        api.acted += 1;
        resolved = true;
        if (hit.danger.length && hit.danger.length >= hit.safe.length) {
          hit.danger.forEach((p) => api.burst(p.a.x, p.a.y, '#e09aa4', 8, 90));
          hurt();
          return;
        }
        const perfect = open && (api.runT < 3.2 || phase() < 0.2);
        if (!open) {
          combo = 0;
          api.addScore(hit.safe.length * 20);
          api.tone(240, 0.05, 0.02, 'sine');
          return;
        }
        hit.safe.forEach((p) => {
          api.burst(p.a.x, p.a.y, PEACH, 6, 110);
          api.burst(p.b.x, p.b.y, LILAC, 5, 90);
        });
        const { cx, cy, rad } = geom();
        let extra = 0;
        for (const d of dust) {
          const x = cx + Math.cos(d.ang) * rad * d.ring;
          const y = cy + Math.sin(d.ang) * rad * d.ring;
          for (const p of hit.safe) {
            if (Math.hypot(x - p.a.x, y - p.a.y) < 70 || Math.hypot(x - p.b.x, y - p.b.y) < 70) {
              extra += 1;
              api.burst(x, y, MINT, 2, 70);
              d.ang += 0.4;
              break;
            }
          }
        }
        phrase += 1;
        if (perfect && actAt(api.runT) === 3 && phrase < 8) phrase += 1;
        phrase = Math.min(8, phrase);
        combo = comboT > 0 ? combo + 1 : 1;
        comboT = 1.6;
        if (combo > bestCombo) bestCombo = combo;
        api.bestCombo = bestCombo;
        const chain = hit.safe.length * 2 + extra;
        chainN = chain;
        chainT = 0.7;
        const gain = Math.round(chain * 14 * (1 + combo * 0.12) * (perfect ? 1.5 : 1));
        api.addScore(gain);
        api.tone(392 + phrase * 28, 0.08, 0.024, 'sine');
        api.tone(523 + phrase * 18, 0.12, 0.014, 'triangle');
        const room = finale ? 100 : 92;
        if (chain >= 10) {
          bloom = Math.min(0.62, 0.28 + chain * 0.008);
          api.shake(5);
        }
        if (chain >= 36) {
          slowT = 0.1;
          api.slowmo = 0.5;
        }
        if (phrase >= 8) {
          phrases += 1;
          phrase = 0;
          goal = Math.min(room, goal + 5);
          bloom = 0.62;
          slowT = 0.28;
          api.slowmo = 0.42;
          api.shake(8);
          api.tone(659, 0.16, 0.03, 'sine');
          api.tone(880, 0.22, 0.02, 'triangle');
          $('call').textContent = 'PHRASE ' + chain;
          $('call').classList.add('on');
          if (finale) cadence += 1;
          if (finale && cadence >= 1 && !won) {
            won = true;
            goal = 100;
            api.goal = 100;
            api.stars = 3;
            api.end('clear');
          }
        } else {
          goal = Math.min(room, goal + (perfect ? 0.55 : 0.32));
        }
        api.goal = goal;
      },
      draw(g) {
        const { cx, cy, rad } = geom();
        const pulse = 0.5 + 0.5 * Math.sin(api.runT * 3.2);
        const bg = g.createRadialGradient(cx, cy, 20, cx, cy, Math.max(api.w, api.h) * 0.75);
        bg.addColorStop(0, '#3a2460');
        bg.addColorStop(0.55, '#24143c');
        bg.addColorStop(1, '#140c22');
        g.fillStyle = bg;
        g.fillRect(0, 0, api.w, api.h);
        const open = windowOpen(0);
        for (let ring = 6; ring >= 1; ring--) {
          const rr = rad * (0.22 + ring * 0.16) * (1 + pulse * 0.015 * ring);
          g.strokeStyle = hexAlpha(ring % 2 ? LILAC : MINT, open && ring > 4 ? 0.55 : 0.28);
          g.lineWidth = ring === 6 ? 10 : 2;
          g.beginPath();
          g.arc(cx, cy, rr, 0, Math.PI * 2);
          g.stroke();
          const steps = 14 + ring * 2;
          const base = ring % 2 ? spin : spinB;
          for (let i = 0; i < steps; i++) {
            const a = base + (i / steps) * Math.PI * 2;
            const x = cx + Math.cos(a) * rr;
            const y = cy + Math.sin(a) * rr;
            g.save();
            g.translate(x, y);
            g.rotate(a + api.runT);
            g.fillStyle = i % 3 === 0 ? PEACH : i % 3 === 1 ? LILAC : MINT;
            g.globalAlpha = 0.8;
            const s = 4 + (ring % 3);
            if (ring % 2) {
              g.fillRect(-s / 2, -s / 2, s, s);
            } else {
              g.beginPath();
              g.moveTo(0, -s);
              g.lineTo(s * 0.7, s * 0.6);
              g.lineTo(-s * 0.7, s * 0.6);
              g.fill();
            }
            g.restore();
          }
        }
        g.globalAlpha = 1;
        for (const d of dust) {
          const x = cx + Math.cos(d.ang) * rad * d.ring;
          const y = cy + Math.sin(d.ang) * rad * d.ring;
          g.fillStyle = hexAlpha(PEACH, 0.7);
          g.beginPath();
          g.arc(x, y, d.size * 0.45, 0, Math.PI * 2);
          g.fill();
        }
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI / 2 + (i / 8) * Math.PI * 2;
          const x = cx + Math.cos(a) * (rad * 0.22);
          const y = cy + Math.sin(a) * (rad * 0.22);
          g.fillStyle = i < phrase ? PEACH : hexAlpha(LILAC, 0.35);
          g.beginPath();
          g.arc(x, y, i < phrase ? 8 : 4, 0, Math.PI * 2);
          g.fill();
        }
        const { fold, ring } = hands();
        if (ring) {
          const R = Math.min(100, 20 + (performance.now() - ring.t0) * 0.06);
          g.strokeStyle = hexAlpha(MINT, 0.8);
          g.lineWidth = 3;
          g.beginPath();
          g.arc(ring.x, ring.y, R, 0, Math.PI * 2);
          g.stroke();
        }
        const line = lineOf(fold);
        if (line) {
          g.strokeStyle = hexAlpha(PEACH, 0.9);
          g.lineWidth = 6;
          g.beginPath();
          g.moveTo(line.ax - line.dx * 700, line.ay - line.dy * 700);
          g.lineTo(line.ax + line.dx * 700, line.ay + line.dy * 700);
          g.stroke();
        }
        for (const d of dots) {
          if (d.saved) continue;
          g.fillStyle = d.spec.red ? '#e09aa4' : PEACH;
          g.beginPath();
          g.arc(d.x, d.y, d.spec.red ? 6 : 7, 0, Math.PI * 2);
          g.fill();
        }
        if (bloom > 0) {
          const wash = g.createRadialGradient(cx, cy, 10, cx, cy, rad * 1.4);
          wash.addColorStop(0, 'rgba(240, 194, 174, ' + (0.3 * Math.min(1, bloom / 0.5)) + ')');
          wash.addColorStop(0.6, 'rgba(213, 180, 234, 0.08)');
          wash.addColorStop(1, 'rgba(40, 20, 60, 0)');
          g.fillStyle = wash;
          g.fillRect(0, 0, api.w, api.h);
        }
        if (chainT > 0) {
          g.fillStyle = 'rgba(244, 230, 248, 0.92)';
          g.font = '700 22px "Century Gothic", "Trebuchet MS", sans-serif';
          g.textAlign = 'center';
          g.fillText('×' + chainN, cx, cy + rad * 0.55);
          g.textAlign = 'left';
        }
      },
    };
  },
});
