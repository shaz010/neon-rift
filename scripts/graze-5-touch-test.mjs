import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(pathToFileURL(process.argv[1]).pathname), '..');
const PORT = 8777;
const START = `http://127.0.0.1:${PORT}/graze-5/`;
const GAIN = 1.2;

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], {
  cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('server timeout')), 8000);
  const poke = () => fetch(START).then((r) => {
    if (!r.ok) throw new Error('status ' + r.status);
    clearTimeout(t); resolve();
  }).catch(() => setTimeout(poke, 150));
  poke();
});

const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
const context = await browser.newContext({
  viewport: { width: 440, height: 956 },
  hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
});
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(err && err.stack ? err.stack : String(err)));
const cdp = await context.newCDPSession(page);

async function touch(type, x, y) {
  await cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
  });
}
async function drag(x0, y0, x1, y1, steps) {
  await touch('touchStart', x0, y0);
  for (let i = 1; i <= steps; i++) {
    await touch('touchMove', x0 + (x1 - x0) * (i / steps), y0 + (y1 - y0) * (i / steps));
    await page.waitForTimeout(16);
  }
}
async function state() { return page.evaluate(() => ({ ...window.__GRAZE })); }
function round(n) { return Math.round(n * 10) / 10; }

try {
  await page.goto(START, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__GRAZE && window.__GRAZE.ready && window.__GRAZE.jet === 'ok', null, { timeout: 20000 });
  await page.locator('#fly').click();
  await page.waitForFunction(() => window.__GRAZE.mode === 'run' && window.__GRAZE.runT > 0.4);
  const before = await state();

  await touch('touchStart', 50, 780);
  await page.waitForTimeout(700);
  const down = await state();
  const jump = Math.hypot(down.sx - before.sx, down.sy - before.sy);
  const toFinger = Math.hypot(down.sx - 50, down.sy - 780);

  const dx = 140;
  const dy = -90;
  await drag(50, 780, 50 + dx, 780 + dy, 12);
  await page.waitForTimeout(450);
  const moved = await state();
  await touch('touchEnd', 50 + dx, 780 + dy);
  const atLift = { sx: moved.sx, sy: moved.sy };
  await page.waitForTimeout(1600);
  const held = await state();

  await drag(400, 500, 8, 500, 16);
  await page.waitForTimeout(400);
  const left = await state();
  await touch('touchEnd', 8, 500);
  await page.waitForTimeout(120);
  await drag(16, 500, 430, 500, 16);
  await page.waitForTimeout(400);
  const right = await state();
  await touch('touchEnd', 430, 500);
  await page.waitForTimeout(120);
  await drag(220, 860, 220, 8, 18);
  await page.waitForTimeout(400);
  const top = await state();
  await touch('touchEnd', 220, 8);
  await page.waitForTimeout(120);
  await drag(180, 40, 180, 940, 18);
  await page.waitForTimeout(400);
  const bottom = await state();
  await touch('touchEnd', 180, 940);

  const expectX = before.sx + dx * GAIN;
  const expectY = before.sy + dy * GAIN;
  const checks = [];
  if (jump > 16) checks.push('jumped on touch-down ' + round(jump));
  if (toFinger < 80) checks.push('snapped toward finger');
  if (Math.abs(moved.sx - expectX) > 22) checks.push('dx ' + round(moved.sx) + ' expected ' + round(expectX));
  if (Math.abs(moved.sy - expectY) > 22) checks.push('dy ' + round(moved.sy) + ' expected ' + round(expectY));
  if (Math.hypot(held.sx - atLift.sx, held.sy - atLift.sy) > 14) checks.push('lift moved');
  if (left.sx > 28) checks.push('left ' + round(left.sx));
  if (right.sx < 410) checks.push('right ' + round(right.sx));
  if (top.sy > 28) checks.push('top ' + round(top.sy));
  if (bottom.sy < 900) checks.push('bottom ' + round(bottom.sy));

  const report = {
    before: [round(before.sx), round(before.sy)],
    touchDown: { finger: [50, 780], screen: [round(down.sx), round(down.sy)], jump: round(jump) },
    drag: { fingerDelta: [dx, dy], jetDelta: [round(moved.sx - before.sx), round(moved.sy - before.sy)], gain: GAIN },
    lift: { at: [round(atLift.sx), round(atLift.sy)], held: [round(held.sx), round(held.sy)] },
    edges: {
      left: round(left.sx),
      right: round(right.sx),
      top: round(top.sy),
      bottom: round(bottom.sy),
    },
  };
  console.log(JSON.stringify(report, null, 2));
  if (checks.length) throw new Error(checks.join('; '));

  async function crashOut() {
    const endAt = Date.now() + 12000;
    while (Date.now() < endAt) {
      const s = await state();
      if (s.mode === 'end') return s;
      await drag(200, 300, 200, 940, 8);
      await page.waitForTimeout(700);
      await touch('touchEnd', 200, 940);
      await page.waitForTimeout(80);
    }
    throw new Error('did not end ' + JSON.stringify(await state()));
  }
  async function assertRun(label) {
    await page.locator('#again').click();
    await page.waitForFunction(() => window.__GRAZE.mode === 'run' && window.__GRAZE.runT > 0.05, null, { timeout: 8000 });
    const a = [];
    for (let i = 0; i < 10; i++) {
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
      a.push(await page.evaluate(() => window.__GRAZE.runT));
    }
    const b = await state();
    if (!(a[a.length - 1] > a[0] + 0.02)) throw new Error(label + ' frozen ' + a.join(','));
    if (b.err) throw new Error(label + ' ' + b.err);
    if (!(b.ghost > 2)) throw new Error(label + ' no ghost ' + b.ghost);
  }
  await crashOut();
  await assertRun('run 2');
  await crashOut();
  await assertRun('run 3');
  const err = await page.evaluate(() => window.__GRAZE.err || '');
  if (err) throw new Error(err);
  if (errors.length) throw new Error(errors.join('\n'));
} catch (err) {
  console.error('SNAP', JSON.stringify(await state().catch(() => null)));
  console.error(err);
  if (errors.length) console.error(errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill('SIGTERM');
}
if (process.exitCode) process.exit(process.exitCode);
