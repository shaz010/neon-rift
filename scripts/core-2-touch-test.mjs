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
      res.writeHead(403); res.end('no'); return;
    }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch (err) {
    res.writeHead(404); res.end(String(err && err.code || err));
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
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(err && err.stack ? err.stack : String(err)));

function fail(msg, extra) {
  const err = errors.splice(0, errors.length);
  throw new Error(msg + (extra ? '\n' + extra : '') + (err.length ? '\nconsole:\n' + err.join('\n') : ''));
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
    mode: window.__CORE.mode, ended: window.__CORE.ended, hull: window.__CORE.hull,
    runT: window.__CORE.runT, err: window.__CORE.err, timeScale: window.__CORE.timeScale, holding: window.__CORE.holding,
  }));
  if (st.err) fail(label + ' err during survive', st.err);
  if (st.mode !== 'run' || st.ended) fail(label + ' died with no input', JSON.stringify(st));
  if (st.hull < 3) fail(label + ' hull hit with no input', JSON.stringify(st));
  if (!(st.timeScale < 0.3)) fail(label + ' not slow while still', JSON.stringify(st));
  if (errors.length) fail(label + ' console during survive');
  return st;
}

async function sweepAndFire(label) {
  const pts = await page.evaluate(() => (window.__CORE.enemies || [])
    .filter((e) => e.alive && e.kind !== 'bolt' && e.kind !== 'mine' && e.kind !== 'caught' && e.screen && e.screen.y > 150 && e.screen.y < 840 && e.screen.x > 28 && e.screen.x < 410)
    .slice(0, 4)
    .map((e) => ({ x: e.screen.x, y: e.screen.y, kind: e.kind })));
  if (pts.length < 2) {
    const dump = await page.evaluate(() => window.__CORE.enemies);
    fail(label + ' enemies not on screen', JSON.stringify(pts) + '\n' + JSON.stringify(dump));
  }
  await page.evaluate((pts) => {
    const fire = (type, x, y, buttons) => window.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: 0, buttons,
    }));
    fire('pointerdown', pts[0].x, pts[0].y, 1);
    for (const p of pts) fire('pointermove', p.x, p.y, 1);
  }, pts);
  await page.waitForFunction(() => window.__CORE.locks >= 2, null, { timeout: 3000 });
  const before = await page.evaluate(() => window.__CORE.lifts);
  await page.evaluate((p) => {
    window.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
      clientX: p.x, clientY: p.y, button: 0, buttons: 0,
    }));
  }, pts[pts.length - 1]);
  await page.waitForFunction(() => window.__CORE.salvoFired >= 2 && window.__CORE.holding === false && window.__CORE.lifts > 0, null, { timeout: 3000 });
  const lifts = await page.evaluate(() => window.__CORE.lifts);
  if (lifts < before + 1) fail(label + ' lift did not register', String(lifts));
  await page.waitForFunction(() => window.__CORE.kills >= 1 && window.__CORE.booms >= 1, null, { timeout: 6000 });
}

async function timeBend(label) {
  await page.evaluate(() => {
    const fire = (type, x, y, buttons) => window.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 6, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: 0, buttons,
    }));
    fire('pointerdown', 200, 520, 1);
    for (let i = 1; i <= 8; i++) fire('pointermove', 200 + i * 14, 520, 1);
  });
  await page.waitForFunction(() => window.__CORE.timeScale > 0.75, null, { timeout: 3000 });
  await page.evaluate(() => {
    window.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, cancelable: true, pointerId: 6, pointerType: 'touch', isPrimary: true,
      clientX: 312, clientY: 520, button: 0, buttons: 0,
    }));
  });
  await new Promise((r) => setTimeout(r, 800));
  const slowed = await page.evaluate(() => ({ t: window.__CORE.timeScale, h: window.__CORE.holding }));
  if (slowed.h) fail(label + ' still holding after lift');
  if (!(slowed.t < 0.45)) fail(label + ' did not slow after the finger stopped', JSON.stringify(slowed));
}

async function rapidLift(label) {
  const res = await page.evaluate(() => {
    const before = window.__CORE.lifts;
    for (let i = 0; i < 8; i++) {
      window.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
        clientX: 210, clientY: 500, button: 0, buttons: 1,
      }));
      window.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
        clientX: 210, clientY: 502, button: 0, buttons: 0,
      }));
    }
    const mk = (id, x, y) => new Touch({
      identifier: id, target: document.body, clientX: x, clientY: y, pageX: x, pageY: y, radiusX: 8, radiusY: 8, force: 0.5,
    });
    const touch = (type, id, x, y, live) => {
      window.dispatchEvent(new TouchEvent(type, {
        bubbles: true, cancelable: true,
        changedTouches: [mk(id, x, y)],
        touches: live.map((p) => mk(p.id, p.x, p.y)),
      }));
    };
    const mid = window.__CORE.lifts;
    touch('touchstart', 3, 180, 480, [{ id: 3, x: 180, y: 480 }]);
    touch('touchcancel', 3, 180, 480, []);
    touch('touchstart', 9, 190, 470, [{ id: 9, x: 190, y: 470 }]);
    touch('touchend', 9, 190, 470, []);
    return { before, mid, lifts: window.__CORE.lifts, holding: window.__CORE.holding, live: window.__CORE.live };
  });
  if (res.mid < res.before + 8 || res.holding || res.live !== 0) fail(label + ' rapid lift stuck', JSON.stringify(res));
  if (res.lifts < res.mid + 2) fail(label + ' touch end/cancel missed', JSON.stringify(res));
}

try {
  await page.goto(base + '/core-2/', { waitUntil: 'domcontentloaded' });
  const names = await page.locator('.name').allTextContents();
  if (names.join('|') !== 'SHEAR|VOLLEY|PLUNGE') fail('index names ' + names.join('|'));
  if (errors.length) fail('index console');

  await boot('/core-2/a/');
  const aLine = await page.locator('#line').innerText();
  if (!/waterline/i.test(aLine)) fail('A line ' + aLine);
  await survive('A');
  await timeBend('A');
  await sweepAndFire('A');
  await rapidLift('A');
  if (errors.length) fail('A console');
  console.log('A ok', aLine);

  await boot('/core-2/b/');
  const bLine = await page.locator('#line').innerText();
  if (!/mines/i.test(bLine)) fail('B line ' + bLine);
  await survive('B');
  const mine = await page.evaluate(() => {
    const m = (window.__CORE.enemies || []).find((e) => e.kind === 'mine' && e.screen && e.screen.y > 140 && e.screen.y < 840);
    return m ? m.screen : null;
  });
  if (mine) {
    await page.evaluate((m) => {
      const fire = (type, x, y, buttons) => window.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerId: 8, pointerType: 'touch', isPrimary: true,
        clientX: x, clientY: y, button: 0, buttons,
      }));
      fire('pointerdown', m.x, m.y, 1);
      fire('pointermove', m.x + 4, m.y + 2, 1);
    }, mine);
    await page.waitForFunction(() => window.__CORE.caught >= 1, null, { timeout: 2000 });
    await page.evaluate((m) => {
      window.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, cancelable: true, pointerId: 8, pointerType: 'touch', isPrimary: true,
        clientX: m.x, clientY: m.y, button: 0, buttons: 0,
      }));
    }, mine);
  }
  await timeBend('B');
  await sweepAndFire('B');
  await rapidLift('B');
  if (errors.length) fail('B console');
  console.log('B ok', bLine, mine ? 'caught a mine' : 'no mine on screen');

  await boot('/core-2/c/');
  const cLine = await page.locator('#line').innerText();
  if (!/deep/i.test(cLine)) fail('C line ' + cLine);
  const y0 = await page.evaluate(() => window.__CORE.y);
  await survive('C');
  await page.evaluate(() => {
    const fire = (type, x, y, buttons) => window.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: 0, buttons,
    }));
    fire('pointerdown', 220, 620, 1);
    fire('pointermove', 220, 280, 1);
  });
  await page.waitForFunction(() => window.__CORE.y > 24, null, { timeout: 2000 });
  await page.evaluate(() => {
    window.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', isPrimary: true,
      clientX: 220, clientY: 280, button: 0, buttons: 0,
    }));
  });
  const y1 = await page.evaluate(() => window.__CORE.y);
  if (!(y1 > y0 + 6)) fail('C altitude did not climb', y0 + ' -> ' + y1);
  await timeBend('C');
  await sweepAndFire('C');
  await rapidLift('C');
  if (errors.length) fail('C console');
  console.log('C ok', cLine, 'y', y0, '->', y1);
  console.log('ALL OK');
} finally {
  await browser.close();
  server.close();
}
