import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { extname, join, normalize } from 'path';
import { fileURLToPath } from 'url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');

const root = fileURLToPath(new URL('..', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.txt': 'text/plain; charset=utf-8',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = normalize(join(root, rel));
    if (!file.startsWith(root)) {
      res.writeHead(403);
      res.end('no');
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  } catch (err) {
    res.writeHead(404);
    res.end(String(err && err.code || err));
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = 'http://127.0.0.1:' + port;
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader'],
});
const page = await browser.newPage({
  viewport: { width: 440, height: 956 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
});
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(err && err.stack ? err.stack : String(err)));

function fail(msg, extra) {
  const err = errors.splice(0, errors.length);
  const text = msg + (extra ? '\n' + extra : '') + (err.length ? '\nconsole:\n' + err.join('\n') : '');
  throw new Error(text);
}

async function boot(path) {
  errors.length = 0;
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__CORE && window.__CORE.ready && window.__CORE.mode === 'run', null, { timeout: 20000 });
  await page.waitForFunction(() => {
    const j = window.__CORE.jet;
    return j === 'ok' || j === 'fail';
  }, null, { timeout: 20000 });
  if (errors.length) fail(path + ' console on start');
  const core = await page.evaluate(() => ({
    err: window.__CORE.err, jet: window.__CORE.jet, line: document.getElementById('line').textContent,
  }));
  if (core.err) fail(path + ' err', core.err);
  if (!core.line || !core.line.trim()) fail(path + ' missing instruction');
  return core;
}

async function survive(label) {
  await page.waitForFunction(() => window.__CORE.runT >= 10, null, { timeout: 40000 });
  const st = await page.evaluate(() => ({
    mode: window.__CORE.mode,
    ended: window.__CORE.ended,
    hull: window.__CORE.hull,
    shield: window.__CORE.shield,
    runT: window.__CORE.runT,
    err: window.__CORE.err,
    timeScale: window.__CORE.timeScale,
    lures: window.__CORE.lures,
    holding: window.__CORE.holding,
  }));
  if (st.err) fail(label + ' err during survive', st.err);
  if (st.mode !== 'run' || st.ended) fail(label + ' died with no input', JSON.stringify(st));
  if (st.hull < 3) fail(label + ' hull hit with no input', JSON.stringify(st));
  if (errors.length) fail(label + ' console during survive');
  return st;
}

async function pointer(type, x, y, buttons) {
  await page.evaluate(({ type, x, y, buttons }) => {
    window.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: 0, buttons,
    }));
  }, { type, x, y, buttons });
}

async function rapidPointers() {
  return page.evaluate(() => {
    const before = window.__CORE.lifts;
    for (let i = 0; i < 12; i++) {
      const y = 520 + (i % 3);
      window.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
        clientX: 210, clientY: y, button: 0, buttons: 1,
      }));
      window.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
        clientX: 210, clientY: y + 1, button: 0, buttons: 0,
      }));
    }
    return { before, lifts: window.__CORE.lifts, holding: window.__CORE.holding, live: window.__CORE.live };
  });
}

async function rapidTouches() {
  return page.evaluate(() => {
    const before = window.__CORE.lifts;
    const fire = (type, id, x, y, live) => {
      const mk = (p) => new Touch({
        identifier: p.id, target: document.body, clientX: p.x, clientY: p.y,
        pageX: p.x, pageY: p.y, radiusX: 8, radiusY: 8, force: 0.5,
      });
      const changed = [mk({ id, x, y })];
      const list = live == null
        ? (type === 'touchstart' || type === 'touchmove' ? [{ id, x, y }] : [])
        : live;
      window.dispatchEvent(new TouchEvent(type, {
        bubbles: true, cancelable: true, touches: list.map(mk), changedTouches: changed,
      }));
    };
    for (let i = 0; i < 12; i++) {
      fire('touchstart', 1, 200, 540);
      fire('touchend', 1, 200, 542, []);
    }
    fire('touchstart', 7, 180, 500);
    fire('touchcancel', 7, 180, 500, []);
    const afterCancel = { lifts: window.__CORE.lifts, holding: window.__CORE.holding };
    fire('touchstart', 3, 160, 480);
    fire('touchstart', 8, 200, 480, [{ id: 3, x: 160, y: 480 }, { id: 8, x: 200, y: 480 }]);
    fire('touchend', 8, 200, 470, []);
    return { before, afterCancel, lifts: window.__CORE.lifts, holding: window.__CORE.holding, live: window.__CORE.live };
  });
}

try {
  await page.goto(base + '/core-1/', { waitUntil: 'domcontentloaded' });
  const links = await page.locator('a.choice').count();
  if (links !== 3) fail('index should have 3 choices, got ' + links);
  const letters = await page.locator('.letter').allTextContents();
  if (letters.join('') !== 'ABC') fail('letters ' + letters.join(','));
  if (errors.length) fail('index console');

  await boot('/core-1/a/');
  const aLine = await page.locator('#line').innerText();
  if (!/lock/i.test(aLine)) fail('A line ' + aLine);
  await survive('A');
  const swept = await page.evaluate(() => {
    const pts = (window.__CORE.enemies || []).filter((e) => e.alive && e.kind !== 'shot' && e.screen && e.screen.y > 140 && e.screen.y < 860 && e.screen.x > 24 && e.screen.x < 416).slice(0, 4);
    return pts.map((e) => ({ x: e.screen.x, y: e.screen.y, id: e.id }));
  });
  if (swept.length < 2) {
    const dump = await page.evaluate(() => window.__CORE.enemies);
    fail('A enemies not on screen', JSON.stringify(swept) + '\n' + JSON.stringify(dump));
  }
  await pointer('pointerdown', swept[0].x, swept[0].y, 1);
  for (const p of swept) await pointer('pointermove', p.x, p.y, 1);
  await page.waitForFunction(() => window.__CORE.locks >= 2, null, { timeout: 3000 });
  await pointer('pointerup', swept[swept.length - 1].x, swept[swept.length - 1].y, 0);
  await page.waitForFunction(() => window.__CORE.salvoFired >= 2 && window.__CORE.holding === false, null, { timeout: 3000 });
  await page.waitForFunction(() => window.__CORE.kills >= 1 && window.__CORE.booms >= 1, null, { timeout: 4000 });
  if (errors.length) fail('A mechanic console');

  const restartBox = await page.locator('#restart').boundingBox();
  await pointer('pointerdown', restartBox.x + restartBox.width / 2, restartBox.y + restartBox.height / 2, 1);
  await pointer('pointerup', restartBox.x + restartBox.width / 2, restartBox.y + restartBox.height / 2 + 34, 0);
  await page.waitForFunction(() => window.__CORE.mode === 'run' && window.__CORE.score === 0 && window.__CORE.runT < 1 && window.__CORE.hull === 3, null, { timeout: 3000 });

  const rapidA = await rapidPointers();
  if (rapidA.lifts < rapidA.before + 12 || rapidA.holding) fail('A rapid pointer lifts', JSON.stringify(rapidA));
  const touchA = await rapidTouches();
  if (touchA.afterCancel.holding) fail('A touchcancel stuck', JSON.stringify(touchA));
  if (touchA.afterCancel.lifts < rapidA.lifts + 13) fail('A rapid touch lifts', JSON.stringify(touchA));
  if (touchA.holding || touchA.live !== 0) fail('A missed-end stuck', JSON.stringify(touchA));
  if (errors.length) fail('A input console');
  console.log('A ok', aLine);

  await boot('/core-1/b/');
  const bLine = await page.locator('#line').innerText();
  if (!/still/i.test(bLine)) fail('B line ' + bLine);
  const bSurvive = await survive('B');
  if (!(bSurvive.timeScale < 0.25)) fail('B did not stay slow while still', JSON.stringify(bSurvive));
  if (!(bSurvive.lures >= 1)) fail('B shots did not destroy anything while slow', JSON.stringify(bSurvive));
  await page.evaluate(() => {
    const fire = (type, x, y, buttons) => window.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: 0, buttons,
    }));
    fire('pointerdown', 200, 500, 1);
    for (let i = 1; i <= 8; i++) fire('pointermove', 200 + i * 16, 500, 1);
  });
  await page.waitForFunction(() => window.__CORE.timeScale > 0.75, null, { timeout: 3000 });
  await new Promise((r) => setTimeout(r, 800));
  const slowed = await page.evaluate(() => window.__CORE.timeScale);
  if (!(slowed < 0.4)) fail('B did not slow when the finger stopped', String(slowed));
  await pointer('pointerup', 300, 470, 0);
  await page.waitForFunction(() => window.__CORE.holding === false && window.__CORE.timeScale < 0.4, null, { timeout: 2000 });
  const bRestart = await page.locator('#restart').boundingBox();
  await pointer('pointerdown', bRestart.x + 20, bRestart.y + 20, 1);
  await pointer('pointerup', bRestart.x + 20, bRestart.y + 48, 0);
  await page.waitForFunction(() => window.__CORE.score === 0 && window.__CORE.runT < 1 && window.__CORE.mode === 'run', null, { timeout: 3000 });
  const rapidB = await rapidPointers();
  if (rapidB.lifts < rapidB.before + 12 || rapidB.holding) fail('B rapid pointer lifts', JSON.stringify(rapidB));
  const touchB = await rapidTouches();
  if (touchB.holding || touchB.live !== 0) fail('B touch lifts stuck', JSON.stringify(touchB));
  if (errors.length) fail('B console');
  console.log('B ok', bLine, 'lures', bSurvive.lures);

  await boot('/core-1/c/');
  const cLine = await page.locator('#line').innerText();
  if (!/charge/i.test(cLine)) fail('C line ' + cLine);
  await survive('C');
  await pointer('pointerdown', 220, 560, 1);
  await page.waitForFunction(() => window.__CORE.holding && window.__CORE.charge >= 0.8, null, { timeout: 3000 });
  await pointer('pointerup', 220, 560, 0);
  await page.waitForFunction(() => window.__CORE.kills >= 1 && window.__CORE.holding === false && window.__CORE.booms >= 1, null, { timeout: 3000 });
  const afterPlain = await page.evaluate(() => ({
    kills: window.__CORE.kills,
    chain: window.__CORE.chain,
    glanced: window.__CORE.glanced,
    armored: (window.__CORE.enemies || []).filter((e) => e.armored).map((e) => ({ id: e.id, gap: e.gap, x: e.x })),
  }));
  if (!afterPlain.armored.length) fail('C armored destroyed by the opening ram', JSON.stringify(afterPlain));
  if (afterPlain.glanced !== 0) fail('C glanced a plain enemy', JSON.stringify(afterPlain));
  await pointer('pointerdown', 220, 560, 1);
  await page.waitForFunction(() => window.__CORE.charge >= 0.8, null, { timeout: 3000 });
  await pointer('pointerup', 222, 560, 0);
  await page.waitForFunction(() => window.__CORE.glanced >= 1, null, { timeout: 3000 });
  const afterGlance = await page.evaluate(() => ({
    armored: (window.__CORE.enemies || []).some((e) => e.armored),
    glanced: window.__CORE.glanced,
    x: window.__CORE.x,
  }));
  if (!afterGlance.armored) fail('C front ram destroyed armor', JSON.stringify(afterGlance));
  await pointer('pointerdown', 200, 560, 1);
  await pointer('pointermove', 238, 560, 1);
  await page.waitForFunction(() => window.__CORE.charge >= 0.8 && window.__CORE.x > 4, null, { timeout: 3000 });
  await pointer('pointerup', 238, 560, 0);
  await page.waitForFunction(() => !(window.__CORE.enemies || []).some((e) => e.armored), null, { timeout: 3000 });
  const flank = await page.evaluate(() => ({ kills: window.__CORE.kills, glanced: window.__CORE.glanced, x: window.__CORE.x }));
  if (flank.kills < 2) fail('C flank ram did not count a kill', JSON.stringify(flank));
  const cRestart = await page.locator('#restart').boundingBox();
  await pointer('pointerdown', cRestart.x + cRestart.width / 2, cRestart.y + 10, 1);
  await pointer('pointercancel', cRestart.x + cRestart.width / 2, cRestart.y + 10, 0);
  await page.waitForFunction(() => window.__CORE.mode === 'run' && window.__CORE.score === 0 && window.__CORE.runT < 1 && window.__CORE.holding === false, null, { timeout: 3000 });
  const rapidC = await rapidPointers();
  if (rapidC.lifts < rapidC.before + 12 || rapidC.holding) fail('C rapid pointer lifts', JSON.stringify(rapidC));
  const touchC = await rapidTouches();
  if (touchC.holding || touchC.live !== 0) fail('C touch lifts stuck', JSON.stringify(touchC));
  if (errors.length) fail('C console');
  console.log('C ok', cLine, JSON.stringify(afterPlain), JSON.stringify(flank));

  console.log('ALL OK');
} finally {
  await browser.close();
  server.close();
}
