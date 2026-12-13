import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const folder = process.argv[2];
if (!folder || !/^comet-[234]$/.test(folder)) {
  console.error('usage: node scripts/comet-preview-test.mjs comet-2|comet-3|comet-4 [--quick]');
  process.exit(1);
}
const QUICK = process.argv.includes('--quick');
const ver = Number(folder.slice(-1));
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SHOTS = `/tmp/${folder}-shots`;
fs.mkdirSync(SHOTS, { recursive: true });
const PORT = folder === 'comet-2' ? 8772 : 8773;
const START = `http://127.0.0.1:${PORT}/${folder}/`;
const GOAL = 'Dodge missiles to catch them. Release your tail to destroy.';

const errors = [];
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], {
  cwd: ROOT,
  stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('server timeout')), 8000);
  const poke = () => fetch(START).then((r) => {
    if (!r.ok) throw new Error('status ' + r.status);
    clearTimeout(t);
    resolve();
  }).catch(() => setTimeout(poke, 150));
  poke();
});

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage',
  ],
});
const context = await browser.newContext({
  viewport: { width: 440, height: 956 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 1,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
});
await context.addInitScript(() => localStorage.clear());
const page = await context.newPage();
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(err && err.stack ? err.stack : String(err)));

async function setAxis(axis, target) {
  const res = await page.evaluate(({ axis, target }) => {
    const c = document.querySelector('canvas');
    const fire = (type, x, y) => c.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1,
    }));
    const key = axis === 'y' ? 'ty' : 'tx';
    const wpp = axis === 'y' ? window.__COMET.wppY : window.__COMET.wpp;
    const sign = axis === 'y' ? -1 : 1;
    let guard = 0;
    while (Math.abs(window.__COMET[key] - target) > 0.25 && guard < 8) {
      guard += 1;
      const delta = sign * (target - window.__COMET[key]) / wpp;
      let cpos = axis === 'y' ? 430 : 200;
      const fixed = axis === 'y' ? 200 : 430;
      fire('pointerdown', axis === 'y' ? fixed : cpos, axis === 'y' ? cpos : fixed);
      let remain = delta;
      let hops = 0;
      while (Math.abs(remain) > 0.4 && hops < 8) {
        hops += 1;
        const step = Math.max(-140, Math.min(140, remain));
        const prev = cpos;
        cpos = Math.max(16, Math.min(axis === 'y' ? 900 : 424, cpos + step));
        fire('pointermove', axis === 'y' ? fixed : cpos, axis === 'y' ? cpos : fixed);
        remain -= (cpos - prev);
        if (cpos <= 16 || cpos >= (axis === 'y' ? 900 : 424)) {
          fire('pointerup', axis === 'y' ? fixed : cpos, axis === 'y' ? cpos : fixed);
          cpos = axis === 'y' ? 430 : 200;
          fire('pointerdown', axis === 'y' ? fixed : cpos, axis === 'y' ? cpos : fixed);
        }
      }
      fire('pointerup', axis === 'y' ? fixed : cpos, axis === 'y' ? cpos : fixed);
    }
    return { have: window.__COMET[key], target };
  }, { axis, target });
  if (Math.abs(res.have - target) > 0.5) throw new Error('set ' + axis + ' ' + JSON.stringify(res));
  await page.waitForFunction(({ axis, target }) => {
    const actual = axis === 'y' ? window.__COMET.y : window.__COMET.x;
    return Math.abs(actual - target) < 0.85;
  }, { axis, target }, { timeout: 4000 });
}

function installPilot() {
  return page.evaluate(() => {
    if (window.__pilotOn) return;
    window.__pilotOn = true;
    window.__moods = { min: 1, max: 0 };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const tick = () => {
      if (!window.__pilotOn) return;
      const g = window.__COMET;
      if (g && g.mode === 'run' && !g.guide) {
        if (typeof g.mood === 'number') {
          window.__moods.min = Math.min(window.__moods.min, g.mood);
          window.__moods.max = Math.max(window.__moods.max, g.mood);
        }
        const list = (g.flyers && g.flyers.length) ? g.flyers : (g.threat ? [g.threat] : []);
        const ahead = [];
        for (const f of list) {
          const ds = f.s - g.s;
          if (ds > 6 && ds < 220) ahead.push({ f, ds, x: f.hitX != null ? f.hitX : f.x, y: f.y });
        }
        const near = ahead.slice().sort((a, b) => a.ds - b.ds)[0];
        if (g.tail >= 1 && near && near.ds < 90 && Math.hypot(g.x - near.x, g.y - near.y) < 8) {
          document.getElementById('release').click();
        }
        if (ahead.length) {
          let wantX = 0;
          let wantY = 18;
          let best = -1;
          for (let x = -12; x <= 12; x += 4) {
            for (const y of [12, 18, 26]) {
              let room = 999;
              for (const a of ahead) {
                const d = Math.hypot(x - a.x, y - a.y);
                const weight = 1 + 90 / a.ds;
                room = Math.min(room, d / weight);
              }
              if (room > best) { best = room; wantX = x; wantY = y; }
            }
          }
          const c = document.querySelector('canvas');
          const fire = (type, x, y, buttons) => c.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true,
            clientX: x, clientY: y, button: 0, buttons,
          }));
          const x0 = 210;
          const y0 = 480;
          const dx = (wantX - g.tx) / g.wpp;
          const dy = -((wantY - g.ty) / g.wppY);
          fire('pointerdown', x0, y0, 1);
          fire('pointermove', x0 + clamp(dx, -150, 150), y0 + clamp(dy, -150, 150), 1);
          fire('pointerup', x0, y0, 0);
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

try {
  await page.goto(START, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction((ver) => {
    const g = window.__COMET;
    return g && g.ready && g.jet === 'ok' && g.mode === 'menu' && g.ver === ver;
  }, ver, { timeout: 20000 });
  const goal = await page.locator('#goal').innerText();
  if (!goal.includes(GOAL)) throw new Error('goal ' + goal);
  const fov = await page.evaluate(() => window.__COMET.fov);
  if (ver >= 2 && !(fov >= 88)) throw new Error('fov ' + fov);
  await page.screenshot({ path: path.join(SHOTS, 'menu.png') });

  await page.locator('#fly').click();
  await page.waitForFunction(() => window.__COMET.mode === 'run' && document.getElementById('goalrun').classList.contains('on'), null, { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById('guide').classList.contains('on'), null, { timeout: 8000 });
  await page.evaluate(() => {
    const c = document.querySelector('canvas');
    const fire = (type, x, y) => c.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1,
    }));
    fire('pointerdown', 180, 430);
    fire('pointermove', 250, 410);
    fire('pointermove', 180, 430);
    fire('pointerup', 180, 430);
  });
  await page.waitForFunction(() => window.__COMET.guide === 'latch', null, { timeout: 8000 });
  await page.waitForFunction(() => {
    const t = window.__COMET.threat;
    return t && t.guide && t.phase === 'commit';
  }, null, { timeout: 8000 });
  const razor = await page.evaluate(() => window.__COMET.threat.razorX);
  await setAxis('x', razor);
  await page.waitForFunction(() => {
    const word = document.getElementById('rate-word').textContent;
    return window.__COMET.tail >= 1 && (word === 'RAZOR' || word === 'CLOSE' || word === 'NEAR');
  }, null, { timeout: 8000 });
  const wpp = await page.evaluate(() => ({ wpp: window.__COMET.wpp, wppY: window.__COMET.wppY, mult: window.__COMET.mult, tail: window.__COMET.tail }));
  if (wpp.wpp !== 0.15 || wpp.wppY !== 0.1) throw new Error('steering scale changed ' + JSON.stringify(wpp));
  if (ver === 4) {
    const hud = await page.evaluate(() => {
      const box = (id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
      };
      return { score: box('score'), mult: box('mult'), rate: box('rate'), stage: box('stage') };
    });
    if (hud.score.right > 150 || hud.score.bottom > 120) throw new Error('score blocks center ' + JSON.stringify(hud.score));
    if (hud.mult.x < 300) throw new Error('multiplier not in the corner ' + JSON.stringify(hud.mult));
    if (hud.rate.right > 170) throw new Error('rating covers the center ' + JSON.stringify(hud.rate));
  }
  if (!(wpp.mult > 1)) throw new Error('multiplier ' + wpp.mult);
  await page.screenshot({ path: path.join(SHOTS, 'latch.png') });

  await page.locator('#guide-skip').click();
  await page.waitForFunction(() => window.__COMET.guide === null, null, { timeout: 4000 });
  if (wpp.tail > 0) await page.locator('#release').click();
  await page.screenshot({ path: path.join(SHOTS, 'wide.png') });

  if (ver === 4) {
    await page.waitForFunction(() => (window.__COMET.flyers || []).some((f) => !f.guide), null, { timeout: 10000 });
    let independent = false;
    for (let attempt = 0; attempt < 4 && !independent; attempt++) {
      const sample = await page.evaluate(() => {
        const f = (window.__COMET.flyers || []).find((f) => !f.guide);
        return f ? { id: f.id, x: f.x, px: window.__COMET.x } : null;
      });
      if (!sample) break;
      await page.waitForTimeout(500);
      const next = await page.evaluate((id) => {
        const f = (window.__COMET.flyers || []).find((f) => f.id === id);
        return { x: f ? f.x : null, px: window.__COMET.x, alive: !!f };
      }, sample.id);
      if (next.alive && Math.abs((next.x - sample.x) - (next.px - sample.px)) > 0.8) independent = true;
    }
    if (!independent) throw new Error('enemies did not move independently of the jet');
    const stage = await page.evaluate(() => document.getElementById('stage').textContent);
    if (!stage || !/STAGE/.test(stage)) throw new Error('stage goal missing ' + stage);
  }
  await installPilot();
  if (!QUICK) {
    let shot = false;
    const deadline = Date.now() + 420000;
    while (Date.now() < deadline) {
      const st = await page.evaluate(() => ({
        mode: window.__COMET.mode,
        why: window.__COMET.endWhy,
        runT: window.__COMET.runT,
        mood: window.__COMET.mood,
        booms: window.__COMET.booms || 0,
      }));
      if (!shot && st.mode === 'run' && st.runT > 32 && (st.mood == null || st.mood > 0.65)) {
        shot = true;
        await page.screenshot({ path: path.join(SHOTS, 'surge.png') });
      }
      if (st.mode === 'end' && st.why === 'time' && st.runT >= 185) break;
      if (st.mode === 'end') throw new Error('run ended early ' + JSON.stringify(st));
      if (ver === 4 && st.mode === 'run' && st.runT > 25 && st.booms < 3) {
        throw new Error('too few explosions ' + st.booms);
      }
      if (Math.floor(st.runT) % 20 === 0) console.log(folder, 'runT', st.runT.toFixed(1), 'mood', st.mood, 'booms', st.booms);
      await page.waitForTimeout(1000);
    }
    const done = await page.evaluate(() => window.__COMET.mode === 'end' && window.__COMET.endWhy === 'time');
    if (!done) throw new Error('did not finish the run');
    if (ver === 3) {
      const moods = await page.evaluate(() => window.__moods);
      if (!(moods.min < 0.3 && moods.max > 0.7)) throw new Error('mood swing ' + JSON.stringify(moods));
    }
  } else {
    await page.waitForTimeout(1500);
    const mid = await page.evaluate(() => window.__COMET.mode);
    if (mid !== 'run') throw new Error('quick run died ' + mid + ' ' + (await page.evaluate(() => window.__COMET.endWhy)));
  }
  if (!QUICK) {
    const end = await page.evaluate(() => ({
      kicker: document.getElementById('end-kicker').textContent,
      score: document.getElementById('end-score').textContent,
      tail: document.getElementById('end-tail').textContent,
      runT: window.__COMET.runT,
    }));
    if (end.kicker !== 'RUN COMPLETE') throw new Error('end ' + JSON.stringify(end));
    if (!/^\d+$/.test(end.score)) throw new Error('score ' + end.score);
    await page.screenshot({ path: path.join(SHOTS, 'complete.png') });
    await page.locator('#again').click();
    await page.waitForFunction(() => window.__COMET.mode === 'run' && window.__COMET.runT < 2 && window.__COMET.score === 0 && window.__COMET.tail === 0, null, { timeout: 5000 });
    await page.evaluate(() => document.getElementById('tomenu').click());
    await page.waitForFunction(() => window.__COMET.mode === 'menu', null, { timeout: 4000 });
    await page.locator('#fly').click();
    await page.waitForFunction(() => window.__COMET.mode === 'run' && window.__COMET.runT < 1.5, null, { timeout: 5000 });
  }

  const err = await page.evaluate(() => window.__COMET.err || '');
  if (err) throw new Error('frame error\n' + err);
  if (errors.length) throw new Error('console errors:\n' + errors.join('\n'));
  const snap = await page.evaluate(() => ({
    ver: window.__COMET.ver,
    fov: window.__COMET.fov,
    mode: window.__COMET.mode,
    wpp: window.__COMET.wpp,
    mood: window.__COMET.mood,
  }));
  console.log(JSON.stringify({ folder, quick: QUICK, snap, errors }, null, 2));
} catch (err) {
  const snap = await page.evaluate(() => window.__COMET).catch(() => null);
  console.error('SNAP', JSON.stringify(snap));
  console.error(err);
  try { await page.screenshot({ path: path.join(SHOTS, 'failure.png') }); } catch (e) {}
  if (errors.length) console.error('ERRORS', errors.join('\n'));
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
  server.kill('SIGTERM');
}
if (process.exitCode) process.exit(process.exitCode);
