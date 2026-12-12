import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(pathToFileURL(process.argv[1]).pathname), '..');
const PORT = 8772;
const START = `http://127.0.0.1:${PORT}/graze-2/`;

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
async function frame() {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
}
async function state() {
  return page.evaluate(() => ({ ...window.__GRAZE }));
}

try {
  await page.goto(START, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__GRAZE && window.__GRAZE.ready && window.__GRAZE.jet === 'ok', null, { timeout: 20000 });
  await page.locator('#fly').click();
  await page.waitForFunction(() => window.__GRAZE.mode === 'run');

  await touch('touchStart', 40, 520);
  const xs = [];
  const moves = [];
  for (let i = 1; i <= 36; i++) {
    await touch('touchMove', 40 + i * 8, 520);
    await frame();
    const s = await state();
    xs.push(s.x);
    moves.push(s.moves || 0);
  }
  await touch('touchEnd', 40 + 36 * 8, 520);
  for (let i = 0; i < 24; i++) await frame();
  const settled = await state();
  const expected = 36 * 8 * 0.12;
  let stuck = 0;
  let maxStuck = 0;
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] - xs[i - 1] < 0.05) stuck += 1;
    else stuck = 0;
    maxStuck = Math.max(maxStuck, stuck);
  }
  if ((moves[moves.length - 1] || 0) < 30) throw new Error('touchmoves not applied ' + moves[moves.length - 1]);
  if (maxStuck >= 5) throw new Error('steering stuck for ' + maxStuck + ' samples ' + xs.map((v) => v.toFixed(2)).join(','));
  if (Math.abs(settled.x - expected) > 2.5) throw new Error('jet did not track finger ' + settled.x + ' expected ' + expected);
  if (settled.x < xs[0] + 8) throw new Error('jet barely moved ' + xs[0] + ' -> ' + settled.x);

  await touch('touchStart', 300, 520);
  for (let i = 1; i <= 28; i++) {
    await touch('touchMove', 300 + i * 6, 500);
    if (i % 2 === 0) await frame();
  }
  await touch('touchEnd', 300 + 28 * 6, 500);
  for (let i = 0; i < 30; i++) await frame();
  const beforeDie = await state();
  const t0 = beforeDie.runT;
  const endAt = Date.now() + 20000;
  let ended = false;
  while (Date.now() < endAt) {
    const s = await state();
    if (s.mode === 'end') { ended = true; break; }
    if (s.x < s.wallX - 1) {
      await touch('touchStart', 30, 480);
      await touch('touchMove', 420, 480);
      await touch('touchEnd', 420, 480);
      for (let i = 0; i < 10; i++) await frame();
    } else {
      await page.waitForTimeout(220);
    }
  }
  if (!ended) throw new Error('run 1 did not end ' + JSON.stringify(await state()));
  const score = await page.evaluate(() => ({
    top: document.getElementById('end-top').textContent,
    avg: document.getElementById('end-avg').textContent,
    dist: document.getElementById('end-dist').textContent,
  }));
  if (!/^\d+$/.test(score.top) || !/KM/.test(score.dist)) throw new Error('bad score ' + JSON.stringify(score));

  async function assertRunning(label) {
    await page.locator('#again').click();
    await page.waitForFunction(() => window.__GRAZE.mode === 'run' && window.__GRAZE.runT > 0.05, null, { timeout: 8000 });
    const samples = [];
    for (let i = 0; i < 12; i++) {
      await frame();
      samples.push(await page.evaluate(() => window.__GRAZE.runT));
    }
    const gain = samples[samples.length - 1] - samples[0];
    if (!(gain > 0.02)) throw new Error(label + ' frozen ' + samples.join(','));
    const b = await state();
    if (b.err) throw new Error(label + ' error ' + b.err);
    if (!(b.ghost > 2)) throw new Error(label + ' ghost missing ' + b.ghost);
    if (!(b.s > 1)) throw new Error(label + ' not moving ' + b.s);
    return b;
  }

  await assertRunning('run 2');
  const end2 = Date.now() + 15000;
  let died2 = false;
  while (Date.now() < end2) {
    const s = await state();
    if (s.mode === 'end') { died2 = true; break; }
    await touch('touchStart', 20, 460);
    await touch('touchMove', 410, 460);
    await touch('touchEnd', 410, 460);
    await page.waitForTimeout(250);
  }
  if (!died2) throw new Error('run 2 did not end ' + JSON.stringify(await state()));

  await assertRunning('run 3');
  const end3 = Date.now() + 15000;
  let died3 = false;
  while (Date.now() < end3) {
    const s = await state();
    if (s.mode === 'end') { died3 = true; break; }
    await touch('touchStart', 20, 440);
    await touch('touchMove', 410, 440);
    await touch('touchEnd', 410, 440);
    await page.waitForTimeout(250);
  }
  if (!died3) throw new Error('run 3 did not end');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__GRAZE && window.__GRAZE.ready && window.__GRAZE.jet === 'ok', null, { timeout: 20000 });
  await page.locator('#fly').click();
  await page.waitForFunction(() => window.__GRAZE.mode === 'run' && window.__GRAZE.runT > 0.05, null, { timeout: 8000 });
  const reloadSamples = [];
  for (let i = 0; i < 12; i++) {
    await frame();
    reloadSamples.push(await page.evaluate(() => window.__GRAZE.runT));
  }
  const r0 = { runT: reloadSamples[0] };
  const r1 = await state();
  if (!(reloadSamples[reloadSamples.length - 1] > reloadSamples[0] + 0.02)) throw new Error('reload run frozen ' + reloadSamples.join(','));
  if (r1.err) throw new Error(r1.err);
  if (!(r1.ghost > 2)) throw new Error('ghost missing after reload');

  const err = await page.evaluate(() => window.__GRAZE.err || '');
  if (err) throw new Error(err);
  if (errors.length) throw new Error('console errors\n' + errors.join('\n'));
  console.log(JSON.stringify({
    tracked: { start: xs[0], mid: xs[17], end: xs[xs.length - 1], settled: settled.x, expected, maxStuck, moves: moves[moves.length - 1] },
    run1: { from: t0, score },
    reload: { t0: r0.runT, t1: r1.runT, s: r1.s, ghost: r1.ghost },
    errors,
  }, null, 2));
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
