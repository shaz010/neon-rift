import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(pathToFileURL(process.argv[1]).pathname), '..');
const PORT = 8774;
const START = `http://127.0.0.1:${PORT}/graze-3/`;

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
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
const context = await browser.newContext({
  viewport: { width: 440, height: 956 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
});
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(err && err.stack ? err.stack : String(err)));
const cdp = await context.newCDPSession(page);

async function touch(type, x, y) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
  });
}
async function state() {
  return page.evaluate(() => ({ ...window.__GRAZE }));
}
function round(n) { return Math.round(n * 10) / 10; }

async function hold(name, x, y, ms) {
  await touch('touchStart', x, y);
  const samples = [];
  const steps = Math.ceil(ms / 250);
  for (let i = 0; i < steps; i++) {
    await page.waitForTimeout(250);
    const s = await state();
    samples.push({ t: round(s.runT), sx: round(s.sx), sy: round(s.sy), x: round(s.x), y: round(s.y) });
  }
  return samples;
}

try {
  await page.goto(START, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__GRAZE && window.__GRAZE.ready && window.__GRAZE.jet === 'ok', null, { timeout: 20000 });
  await page.locator('#fly').click();
  await page.waitForFunction(() => window.__GRAZE.mode === 'run' && window.__GRAZE.runT > 0.05);

  const spots = {
    left: [28, 478],
    right: [410, 478],
    top: [220, 72],
    bottom: [180, 700],
  };
  const held = {};
  for (const [name, [x, y]] of Object.entries(spots)) {
    held[name] = await hold(name, x, y, 3200);
    await touch('touchEnd', x, y);
    await page.waitForTimeout(200);
  }

  const bottom = held.bottom;
  const atLift = bottom[bottom.length - 1];
  await page.waitForTimeout(200);
  const after = [];
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(250);
    const s = await state();
    after.push({ t: round(s.runT), sx: round(s.sx), sy: round(s.sy), x: round(s.x), y: round(s.y) });
  }

  function settled(samples) {
    return samples.slice(2);
  }
  function spread(samples, key) {
    const v = samples.map((p) => p[key]);
    return Math.max(...v) - Math.min(...v);
  }
  function mean(samples, key) {
    return samples.reduce((a, p) => a + p[key], 0) / samples.length;
  }

  const checks = [];
  const leftS = settled(held.left);
  const rightS = settled(held.right);
  const topS = settled(held.top);
  const botS = settled(held.bottom);
  const holdS = after.slice(1);

  if (mean(leftS, 'sx') > 120) checks.push('left did not stay left ' + mean(leftS, 'sx'));
  if (mean(rightS, 'sx') < 320) checks.push('right did not stay right ' + mean(rightS, 'sx'));
  if (mean(topS, 'sy') > 220) checks.push('top did not stay high ' + mean(topS, 'sy'));
  if (mean(botS, 'sy') < 640) checks.push('bottom did not stay low ' + mean(botS, 'sy'));
  if (Math.abs(mean(leftS, 'sx') - 28) > 24) checks.push('left not on finger');
  if (Math.abs(mean(rightS, 'sx') - 410) > 24) checks.push('right not on finger');
  if (Math.abs(mean(topS, 'sy') - 72) > 28) checks.push('top not on finger');
  if (Math.abs(mean(botS, 'sy') - 700) > 36) checks.push('bottom not on finger ' + mean(botS, 'sy'));
  if (spread(leftS, 'sx') > 28) checks.push('left drifted ' + spread(leftS, 'sx'));
  if (spread(rightS, 'sx') > 28) checks.push('right drifted ' + spread(rightS, 'sx'));
  if (spread(topS, 'sy') > 28) checks.push('top drifted ' + spread(topS, 'sy'));
  if (spread(botS, 'sy') > 28) checks.push('bottom drifted ' + spread(botS, 'sy'));
  if (Math.hypot(mean(holdS, 'sx') - atLift.sx, mean(holdS, 'sy') - atLift.sy) > 18) {
    checks.push('lift did not hold ' + JSON.stringify({ atLift, mean: [mean(holdS, 'sx'), mean(holdS, 'sy')] }));
  }
  if (spread(holdS, 'sx') > 16 || spread(holdS, 'sy') > 16) checks.push('lift wandered');
  const report = {};
  for (const [name, samples] of Object.entries(held)) {
    const s = settled(samples);
    report[name] = {
      finger: spots[name],
      screen: [round(mean(s, 'sx')), round(mean(s, 'sy'))],
      spread: [round(spread(s, 'sx')), round(spread(s, 'sy'))],
      world: [round(mean(s, 'x')), round(mean(s, 'y'))],
    };
  }
  report.lift = {
    at: [atLift.sx, atLift.sy],
    held: [round(mean(holdS, 'sx')), round(mean(holdS, 'sy'))],
    spread: [round(spread(holdS, 'sx')), round(spread(holdS, 'sy'))],
  };
  console.log(JSON.stringify(report, null, 2));
  if (checks.length) throw new Error(checks.join('; '));

  async function crashOut() {
    const endAt = Date.now() + 18000;
    while (Date.now() < endAt) {
      const s = await state();
      if (s.mode === 'end') return s;
      await touch('touchStart', 180, 900);
      await page.waitForTimeout(400);
      await touch('touchEnd', 180, 900);
      await page.waitForTimeout(200);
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
