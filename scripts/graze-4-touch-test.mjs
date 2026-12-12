import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(pathToFileURL(process.argv[1]).pathname), '..');
const PORT = 8776;
const START = `http://127.0.0.1:${PORT}/graze-4/`;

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
async function state() { return page.evaluate(() => ({ ...window.__GRAZE })); }
function round(n) { return Math.round(n * 10) / 10; }
function mean(samples, key) { return samples.reduce((a, p) => a + p[key], 0) / samples.length; }
function spread(samples, key) {
  const v = samples.map((p) => p[key]);
  return Math.max(...v) - Math.min(...v);
}
async function hold(x, y, ms) {
  await touch('touchStart', x, y);
  const samples = [];
  const steps = Math.ceil(ms / 200);
  for (let i = 0; i < steps; i++) {
    await page.waitForTimeout(200);
    const s = await state();
    samples.push({ sx: round(s.sx), sy: round(s.sy), x: round(s.x), y: round(s.y), mode: s.mode });
  }
  return samples;
}

try {
  await page.goto(START, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__GRAZE && window.__GRAZE.ready && window.__GRAZE.jet === 'ok', null, { timeout: 20000 });
  await page.locator('#fly').click();
  await page.waitForFunction(() => window.__GRAZE.mode === 'run' && window.__GRAZE.runT > 0.3);

  const mid = await hold(220, 500, 2500);
  await touch('touchEnd', 220, 500);
  const lifted = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(200);
    const s = await state();
    lifted.push({ sx: round(s.sx), sy: round(s.sy) });
  }
  const left = await hold(8, 500, 1200);
  await touch('touchEnd', 8, 500);
  await page.waitForTimeout(150);
  const right = await hold(432, 500, 1200);
  await touch('touchEnd', 432, 500);
  await page.waitForTimeout(150);
  const top = await hold(220, 16, 1000);
  await touch('touchEnd', 220, 16);
  await page.waitForTimeout(150);
  const bottom = await hold(160, 948, 700);
  await touch('touchEnd', 160, 948);

  const midS = mid.slice(2);
  const leftS = left.slice(2);
  const rightS = right.slice(2);
  const topS = top.slice(2);
  const botS = bottom.slice(-2);
  const holdS = lifted.slice(1);
  const atLift = mid[mid.length - 1];
  const checks = [];
  const midSx = mean(midS, 'sx');
  const midSy = mean(midS, 'sy');
  if (Math.abs(midSx - 220) > 18) checks.push('mid x ' + midSx);
  if (Math.abs((500 - midSy) - 120) > 16) checks.push('lift offset ' + (500 - midSy));
  if (spread(midS, 'sx') > 12 || spread(midS, 'sy') > 12) checks.push('mid drifted');
  if (Math.hypot(mean(holdS, 'sx') - atLift.sx, mean(holdS, 'sy') - atLift.sy) > 14) checks.push('release moved');
  if (spread(holdS, 'sx') > 10 || spread(holdS, 'sy') > 10) checks.push('release wandered');
  if (mean(leftS, 'sx') > 28) checks.push('left edge ' + mean(leftS, 'sx'));
  if (Math.abs(mean(leftS, 'sy') - midSy) > 20) checks.push('left y ' + mean(leftS, 'sy'));
  if (mean(rightS, 'sx') < 412) checks.push('right edge ' + mean(rightS, 'sx'));
  if (mean(topS, 'sy') > 24) checks.push('top edge ' + mean(topS, 'sy'));
  if (mean(botS, 'sy') < 900) checks.push('bottom edge ' + mean(botS, 'sy'));

  const report = {
    mid: { finger: [220, 500], screen: [round(midSx), round(midSy)], above: round(500 - midSy), spread: [round(spread(midS, 'sx')), round(spread(midS, 'sy'))] },
    lift: { at: [atLift.sx, atLift.sy], held: [round(mean(holdS, 'sx')), round(mean(holdS, 'sy'))], spread: [round(spread(holdS, 'sx')), round(spread(holdS, 'sy'))] },
    left: { finger: [8, 500], screen: [round(mean(leftS, 'sx')), round(mean(leftS, 'sy'))] },
    right: { finger: [432, 500], screen: [round(mean(rightS, 'sx')), round(mean(rightS, 'sy'))] },
    top: { finger: [220, 16], screen: [round(mean(topS, 'sx')), round(mean(topS, 'sy'))] },
    bottom: { finger: [160, 948], screen: [round(mean(botS, 'sx')), round(mean(botS, 'sy'))], samples: bottom },
  };
  console.log(JSON.stringify(report, null, 2));
  if (checks.length) throw new Error(checks.join('; '));

  async function crashOut() {
    const endAt = Date.now() + 10000;
    while (Date.now() < endAt) {
      const s = await state();
      if (s.mode === 'end') return s;
      await touch('touchStart', 160, 948);
      await page.waitForTimeout(600);
      await touch('touchEnd', 160, 948);
      await page.waitForTimeout(120);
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
