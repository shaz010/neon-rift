import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SHOTS = '/tmp/comet-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const PORT = 8766;
const START = `http://127.0.0.1:${PORT}/comet-1/`;
const GOAL = 'Dodge missiles to catch them. Release your tail to destroy.';

const errors = [];
function fail(msg) {
  console.error('FAIL:', msg);
  process.exitCode = 1;
}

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
  deviceScaleFactor: 2,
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
      bubbles: true,
      cancelable: true,
      pointerId: 7,
      pointerType: 'touch',
      isPrimary: true,
      clientX: x,
      clientY: y,
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
    }));
    const key = axis === 'y' ? 'ty' : 'tx';
    const actual = axis === 'y' ? 'y' : 'x';
    const wpp = axis === 'y' ? window.__COMET.wppY : window.__COMET.wpp;
    const sign = axis === 'y' ? -1 : 1;
    let guard = 0;
    while (Math.abs(window.__COMET[key] - target) > 0.2 && guard < 8) {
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
        const cx = axis === 'y' ? fixed : cpos;
        const cy = axis === 'y' ? cpos : fixed;
        fire('pointermove', cx, cy);
        remain -= (cpos - prev);
        if (cpos <= 16 || cpos >= (axis === 'y' ? 900 : 424)) {
          fire('pointerup', cx, cy);
          cpos = axis === 'y' ? 430 : 200;
          fire('pointerdown', axis === 'y' ? fixed : cpos, axis === 'y' ? cpos : fixed);
        }
      }
      const cx = axis === 'y' ? fixed : cpos;
      const cy = axis === 'y' ? cpos : fixed;
      fire('pointerup', cx, cy);
    }
    return { have: window.__COMET[key], actual: window.__COMET[actual], target, axis };
  }, { axis, target });
  if (Math.abs(res.have - target) > 0.45) throw new Error('set ' + axis + ' missed ' + JSON.stringify(res));
  await page.waitForFunction(({ axis, target }) => {
    const actual = axis === 'y' ? window.__COMET.y : window.__COMET.x;
    return Math.abs(actual - target) < 0.7;
  }, { axis, target }, { timeout: 4000 });
}
async function setX(target) { await setAxis('x', target); }
async function setY(target) { await setAxis('y', target); }

const guideSeen = [];
async function guideIs(text) {
  await page.waitForFunction((text) => {
    const card = document.getElementById('guide');
    return card.classList.contains('on') && document.getElementById('guide-k').textContent === text;
  }, text, { timeout: 12000 });
  guideSeen.push(text);
}

async function latchGuide(minTail) {
  await page.waitForFunction(() => {
    const t = window.__COMET.threat;
    return t && t.guide && t.phase === 'commit';
  }, null, { timeout: 8000 });
  const razorX = await page.evaluate(() => window.__COMET.threat.razorX);
  const beforeTail = await page.evaluate(() => window.__COMET.tail);
  const beforeMult = await page.evaluate(() => window.__COMET.mult);
  await setX(razorX);
  await page.waitForFunction((beforeTail) => {
    const rate = document.getElementById('rate');
    const word = document.getElementById('rate-word').textContent;
    return window.__COMET.tail > beforeTail
      && rate.classList.contains('on')
      && (word === 'RAZOR' || word === 'CLOSE' || word === 'NEAR');
  }, beforeTail, { timeout: 8000 });
  const snap = await page.evaluate(() => ({
    tail: window.__COMET.tail,
    mult: window.__COMET.mult,
    word: document.getElementById('rate-word').textContent,
    pts: document.getElementById('rate-pts').textContent,
    note: document.getElementById('rate-note').textContent,
    tailText: document.getElementById('tailcount').textContent,
    multText: document.getElementById('mult').textContent,
    runT: window.__COMET.runT,
    x: window.__COMET.x,
  }));
  if (snap.tail < minTail) throw new Error('tail did not reach ' + minTail + ' ' + JSON.stringify(snap));
  if (!(snap.mult > beforeMult)) throw new Error('multiplier did not rise ' + beforeMult + ' -> ' + snap.mult);
  if (!/TIGHT LATCH|FIRM LATCH|LOOSE LATCH/.test(snap.note)) throw new Error('latch note ' + snap.note);
  if (!snap.tailText.includes(String(snap.tail))) throw new Error('hud tail ' + snap.tailText);
  if (!snap.multText.includes(snap.mult.toFixed(1))) throw new Error('hud mult ' + snap.multText);
  return snap;
}

try {
  await page.goto(START, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const g = window.__COMET;
    return g && g.ready && g.jet === 'ok' && g.mode === 'menu';
  }, null, { timeout: 20000 });
  const goal = await page.locator('#goal').innerText();
  if (!goal.includes(GOAL)) throw new Error('start goal ' + goal);
  await page.screenshot({ path: path.join(SHOTS, 'start_goal.png') });

  await page.locator('#fly').click();
  await page.waitForFunction((GOAL) => {
    const el = document.getElementById('goalrun');
    return window.__COMET.mode === 'run' && el.classList.contains('on') && el.textContent.includes(GOAL);
  }, GOAL, { timeout: 5000 });

  await guideIs('STEER');
  await page.screenshot({ path: path.join(SHOTS, 'guide_steer.png') });
  await page.evaluate(() => {
    const c = document.querySelector('canvas');
    const fire = (type, x, y) => c.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1,
    }));
    fire('pointerdown', 180, 430);
    fire('pointermove', 260, 400);
    fire('pointermove', 180, 430);
    fire('pointerup', 180, 430);
  });

  await guideIs('LATCH');
  await page.screenshot({ path: path.join(SHOTS, 'guide_latch.png') });
  const first = await latchGuide(1);
  if (!(first.runT < 10)) throw new Error('first latch late ' + first.runT);
  if (first.word !== 'RAZOR' && first.word !== 'CLOSE') throw new Error('expected a close rating ' + first.word);
  await page.screenshot({ path: path.join(SHOTS, 'latch_rating.png') });

  await guideIs('TAIL');
  const second = await latchGuide(first.tail + 1);
  if (!(second.mult > first.mult)) throw new Error('multiplier did not rise again');
  await page.screenshot({ path: path.join(SHOTS, 'tail_grown.png') });

  await guideIs('RELEASE');
  await page.waitForFunction(() => window.__COMET.guideTargets >= 3, null, { timeout: 4000 });
  await page.screenshot({ path: path.join(SHOTS, 'guide_release.png') });
  await page.locator('#release').click();
  await page.waitForFunction(() => {
    const label = document.getElementById('chain-n').textContent;
    return window.__COMET.lastChain >= 3
      && window.__COMET.guideTargets === 0
      && /3 HITS/.test(label);
  }, null, { timeout: 8000 });
  await page.screenshot({ path: path.join(SHOTS, 'chain_hits.png') });

  const order = guideSeen.join(' > ');
  if (order !== 'STEER > LATCH > TAIL > RELEASE') throw new Error('guide order ' + order);

  const endAt = Date.now() + 25000;
  while (Date.now() < endAt) {
    const mode = await page.evaluate(() => window.__COMET.mode);
    if (mode === 'end') break;
    const threat = await page.evaluate(() => window.__COMET.threat);
    if (threat) {
      await setX(threat.hitX);
      await setY(threat.hitY);
    }
    await page.waitForTimeout(120);
  }
  await page.waitForFunction(() => window.__COMET.mode === 'end', null, { timeout: 4000 });
  const scores = await page.evaluate(() => ({
    score: document.getElementById('end-score').textContent,
    tail: document.getElementById('end-tail').textContent,
    note: document.getElementById('end-note').textContent,
    best: localStorage.getItem('comet1-best'),
    guide: localStorage.getItem('comet1-guide'),
  }));
  if (!/^\d+$/.test(scores.score) || Number(scores.score) <= 0) throw new Error('end score ' + JSON.stringify(scores));
  if (!/^\d+$/.test(scores.tail) || Number(scores.tail) < 2) throw new Error('end tail ' + JSON.stringify(scores));
  const saved = JSON.parse(scores.best || 'null');
  if (!saved || !(saved.score > 0)) throw new Error('best not stored ' + scores.best);
  if (scores.guide !== 'done') throw new Error('guide not remembered');
  await page.screenshot({ path: path.join(SHOTS, 'end_score.png') });

  const ready = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return { active: !!(reg && reg.active), controller: !!navigator.serviceWorker.controller };
  });
  if (!ready.active) throw new Error('service worker did not activate ' + JSON.stringify(ready));
  if (!ready.controller) {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => navigator.serviceWorker.controller);
  }
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#goal').waitFor({ timeout: 8000 });
  const offlineGoal = await page.locator('#goal').innerText();
  if (!offlineGoal.includes(GOAL)) throw new Error('offline goal ' + offlineGoal);
  await page.waitForFunction(() => window.__COMET && window.__COMET.ready && window.__COMET.jet === 'ok', null, { timeout: 12000 });
  await page.screenshot({ path: path.join(SHOTS, 'offline_reload.png') });

  console.log(JSON.stringify({
    goal: true,
    guide: order,
    first,
    second,
    chain: 3,
    scores,
    offline: true,
    errors,
  }, null, 2));
  const err = await page.evaluate(() => window.__COMET.err || '');
  if (err) throw new Error('frame error\n' + err);
  if (errors.length) throw new Error('console errors:\n' + errors.join('\n'));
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
