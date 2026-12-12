import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SHOTS = '/tmp/graze-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const PORT = 8765;
const START = `http://127.0.0.1:${PORT}/graze-1/`;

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

async function pointer(type, x, y) {
  await page.evaluate(({ type, x, y }) => {
    const c = document.querySelector('canvas');
    c.dispatchEvent(new PointerEvent(type, {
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
  }, { type, x, y });
}

async function setX(target) {
  const left = await page.evaluate((target) => {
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
    let guard = 0;
    while (Math.abs(window.__GRAZE.x - target) > 0.3 && guard < 8) {
      guard += 1;
      const dx = (target - window.__GRAZE.x) / window.__GRAZE.wpp;
      let cx = 180;
      const cy = 420;
      fire('pointerdown', cx, cy);
      let remain = dx;
      let hops = 0;
      while (Math.abs(remain) > 0.5 && hops < 8) {
        hops += 1;
        const step = Math.max(-120, Math.min(120, remain));
        const prev = cx;
        cx = Math.max(24, Math.min(400, cx + step));
        fire('pointermove', cx, cy);
        remain -= (cx - prev);
        if (cx <= 24 || cx >= 400) {
          fire('pointerup', cx, cy);
          cx = 180;
          fire('pointerdown', cx, cy);
        }
      }
      fire('pointerup', cx, cy);
    }
    return { left: Math.abs(window.__GRAZE.x - target), x: window.__GRAZE.x, moves: window.__GRAZE.moves || 0 };
  }, target);
  if (left.left > 0.8) throw new Error('setX missed ' + target + ' by ' + left.left + ' x=' + left.x + ' moves=' + left.moves);
}

const guideSeen = [];
async function guideIs(text) {
  await page.waitForFunction((text) => {
    const card = document.getElementById('guide');
    return card.classList.contains('on') && document.getElementById('guide-k').textContent === text;
  }, text, { timeout: 12000 });
  guideSeen.push(text);
}

try {
  await page.goto(START, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const g = window.__GRAZE;
    return g && g.ready && g.jet === 'ok' && g.mode === 'menu';
  }, null, { timeout: 20000 });
  await page.locator('#goal').waitFor();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, 'start_goal.png') });

  const speedBefore = await page.evaluate(() => window.__GRAZE.show);
  await page.locator('#fly').click();
  await page.waitForFunction(() => {
    const g = window.__GRAZE;
    const card = document.getElementById('guide');
    return g.mode === 'run' && g.s > 6 && g.runT < 0.95 && !card.classList.contains('on');
  }, null, { timeout: 5000 });
  await page.screenshot({ path: path.join(SHOTS, 'calm_sea.png') });

  await guideIs('STEER');
  await page.screenshot({ path: path.join(SHOTS, 'guide_steer.png') });
  await pointer('pointerdown', 150, 430);
  await pointer('pointermove', 210, 430);
  await pointer('pointerup', 210, 430);

  await guideIs('NEAR MISS');
  await page.waitForFunction(() => window.__GRAZE.nearest && window.__GRAZE.nearest.s > window.__GRAZE.s + 40);
  const razorX = await page.evaluate(() => window.__GRAZE.nearest.razorX);
  const showBeforeGraze = await page.evaluate(() => window.__GRAZE.show);
  await setX(razorX);
  await page.waitForFunction(() => {
    const rate = document.getElementById('rate');
    return rate.classList.contains('on') && document.getElementById('rate-word').textContent === 'RAZOR';
  }, null, { timeout: 8000 });
  const showAfter = await page.evaluate(() => window.__GRAZE.show);
  if (!(showAfter > showBeforeGraze)) throw new Error('razor did not raise speed ' + showBeforeGraze + ' -> ' + showAfter);
  await page.screenshot({ path: path.join(SHOTS, 'razor_boost.png') });

  await guideIs('FIRE');
  await page.waitForFunction(() => window.__GRAZE.drone === true, null, { timeout: 4000 });
  const beforeShot = await page.evaluate(() => window.__GRAZE.show);
  const killsBefore = await page.evaluate(() => window.__GRAZE.shotKills);
  await page.locator('#fire').click();
  await page.waitForFunction((killsBefore) => window.__GRAZE.shotKills > killsBefore && window.__GRAZE.drone === false, killsBefore, { timeout: 6000 });
  const afterShot = await page.evaluate(() => window.__GRAZE.show);
  if (!(afterShot < beforeShot - 8)) throw new Error('gun did not slow ' + beforeShot + ' -> ' + afterShot);

  await guideIs('GHOST');
  await page.locator('#guide-next').click();
  await page.waitForFunction(() => window.__GRAZE.guide === null);

  const order = guideSeen.join(' > ');
  if (order !== 'STEER > NEAR MISS > FIRE > GHOST') throw new Error('guide order ' + order);

  let grazed = 0;
  for (let i = 0; i < 5; i++) {
    const state = await page.evaluate(() => ({ look: window.__GRAZE.look, halfW: window.__GRAZE.halfW }));
    if (state.look > 0.82) break;
    const before = await page.evaluate(() => window.__GRAZE.grazeCount);
    await page.waitForFunction(() => window.__GRAZE.nearest && window.__GRAZE.nearest.s > window.__GRAZE.s + 60, null, { timeout: 8000 });
    const x = await page.evaluate(() => window.__GRAZE.nearest.razorX);
    await setX(x);
    await page.waitForFunction((before) => window.__GRAZE.grazeCount > before, before, { timeout: 8000 });
    grazed += 1;
  }
  await page.waitForFunction(() => window.__GRAZE.look > 0.8 && window.__GRAZE.biome === 'storm', null, { timeout: 12000 });
  await setX(0);
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(SHOTS, 'fast_world.png') });

  await setX(await page.evaluate(() => window.__GRAZE.wallX));
  await page.waitForFunction(() => {
    const call = document.getElementById('call');
    return window.__GRAZE.hits >= 1 && call.textContent.includes('HULL HIT');
  }, null, { timeout: 8000 });
  const endAt = Date.now() + 15000;
  while (Date.now() < endAt) {
    const mode = await page.evaluate(() => window.__GRAZE.mode);
    if (mode === 'end') break;
    const wallX = await page.evaluate(() => window.__GRAZE.wallX);
    await setX(wallX);
    await page.waitForTimeout(180);
  }
  await page.waitForFunction(() => window.__GRAZE.mode === 'end', null, { timeout: 4000 });
  const scores = await page.evaluate(() => ({
    top: document.getElementById('end-top').textContent,
    avg: document.getElementById('end-avg').textContent,
    dist: document.getElementById('end-dist').textContent,
  }));
  if (!/^\d+$/.test(scores.top) || !/^\d+$/.test(scores.avg) || !/KM/.test(scores.dist)) {
    throw new Error('score panel ' + JSON.stringify(scores));
  }

  await page.locator('#again').click({ force: true });
  await page.waitForFunction(() => window.__GRAZE.mode === 'run' && window.__GRAZE.ghost > 8 && window.__GRAZE.runT > 0.2 && window.__GRAZE.runT < 1.4 && document.getElementById('ghostchip').classList.contains('on'), null, { timeout: 5000 });
  await page.screenshot({ path: path.join(SHOTS, 'ghost_trail.png') });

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
  await page.waitForFunction(() => window.__GRAZE && window.__GRAZE.ready && window.__GRAZE.jet === 'ok', null, { timeout: 12000 });

  console.log(JSON.stringify({
    speedBefore,
    showBeforeGraze,
    showAfter,
    beforeShot,
    afterShot,
    guide: order,
    extraGrazes: grazed,
    scores,
    offline: true,
    errors,
  }, null, 2));
  const err = await page.evaluate(() => window.__GRAZE.err || '');
  if (err) throw new Error('frame error\n' + err);
  if (errors.length) throw new Error('console errors:\n' + errors.join('\n'));
} catch (err) {
  const snap = await page.evaluate(() => window.__GRAZE).catch(() => null);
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
