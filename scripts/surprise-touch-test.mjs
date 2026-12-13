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
  '.txt': 'text/plain; charset=utf-8',
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = normalize(join(root, rel));
    if (!file.startsWith(root)) { res.writeHead(403); res.end('no'); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch (err) {
    res.writeHead(404); res.end(String(err && err.code || err));
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] });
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
function ptr(type, x, y, buttons) {
  return page.evaluate(({ type, x, y, buttons }) => {
    window.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: 0, buttons,
    }));
  }, { type, x, y, buttons });
}

async function boot(path) {
  errors.length = 0;
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__PLAY && window.__PLAY.ready && window.__PLAY.mode === 'run', null, { timeout: 15000 });
  const line = await page.locator('#line').innerText();
  if (!line.trim()) fail(path + ' missing line');
  if (errors.length) fail(path + ' console');
  return line;
}

async function gesture() {
  await ptr('pointerdown', 220, 480, 1);
  await ptr('pointermove', 220, 560, 1);
  await ptr('pointerup', 220, 560, 0);
}

try {
  await page.goto(base + '/surprise-1/', { waitUntil: 'domcontentloaded' });
  const names = await page.locator('.name').allTextContents();
  if (names.join('|') !== 'CREASE|WELL|RIM') fail('names ' + names.join('|'));
  if (errors.length) fail('index console');

  const aLine = await boot('/surprise-1/a/');
  await gesture();
  await page.waitForFunction(() => window.__PLAY.lifts >= 1 && window.__PLAY.acted >= 1 && window.__PLAY.score > 0, null, { timeout: 3000 });
  await page.waitForFunction(() => window.__PLAY.runT >= 5.2, null, { timeout: 12000 });
  const a = await page.evaluate(() => ({ mode: window.__PLAY.mode, ended: window.__PLAY.ended, err: window.__PLAY.err, score: window.__PLAY.score }));
  if (a.err) fail('A err', a.err);
  if (a.mode !== 'run' || a.ended) fail('A failed during grace', JSON.stringify(a));
  const box = await page.locator('#restart').boundingBox();
  await ptr('pointerdown', box.x + box.width / 2, box.y + box.height / 2, 1);
  await ptr('pointerup', box.x + box.width / 2, box.y + 30, 0);
  await page.waitForFunction(() => window.__PLAY.mode === 'run' && window.__PLAY.score === 0 && window.__PLAY.runT < 1, null, { timeout: 3000 });
  const rapid = await page.evaluate(() => {
    const before = window.__PLAY.lifts;
    for (let i = 0; i < 8; i++) {
      window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true, clientX: 200, clientY: 500, buttons: 1 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true, clientX: 200, clientY: 500, buttons: 0 }));
    }
    const mk = (id, x, y) => new Touch({ identifier: id, target: document.body, clientX: x, clientY: y, pageX: x, pageY: y, radiusX: 8, radiusY: 8, force: 0.5 });
    window.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, changedTouches: [mk(2, 180, 420)], touches: [mk(2, 180, 420)] }));
    window.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: true, changedTouches: [mk(2, 180, 420)], touches: [] }));
    return { before, lifts: window.__PLAY.lifts, holding: window.__PLAY.holding, mode: window.__PLAY.mode };
  });
  if (rapid.lifts < rapid.before + 9 || rapid.holding || rapid.mode !== 'run') fail('A input', JSON.stringify(rapid));
  if (errors.length) fail('A console');
  console.log('A ok', aLine, 'score was', a.score);

  const bLine = await boot('/surprise-1/b/');
  await ptr('pointerdown', 220, 640, 1);
  await page.waitForTimeout(350);
  await ptr('pointerup', 220, 640, 0);
  await page.waitForFunction(() => window.__PLAY.lifts >= 1 && window.__PLAY.acted >= 1 && window.__PLAY.holding === false, null, { timeout: 3000 });
  await page.waitForFunction(() => window.__PLAY.runT >= 5.2, null, { timeout: 12000 });
  const b = await page.evaluate(() => ({ mode: window.__PLAY.mode, ended: window.__PLAY.ended, lives: window.__PLAY.lives, err: window.__PLAY.err }));
  if (b.err) fail('B err', b.err);
  if (b.mode !== 'run' || b.ended || b.lives < 4) fail('B failed during grace', JSON.stringify(b));
  const bBox = await page.locator('#restart').boundingBox();
  await ptr('pointerdown', bBox.x + 20, bBox.y + 20, 1);
  await ptr('pointerup', bBox.x + 20, bBox.y + 20, 0);
  await page.waitForFunction(() => window.__PLAY.score === 0 && window.__PLAY.runT < 1 && window.__PLAY.mode === 'run', null, { timeout: 3000 });
  if (errors.length) fail('B console');
  console.log('B ok', bLine);

  const cLine = await boot('/surprise-1/c/');
  await ptr('pointerdown', 220, Math.round(956 * 0.48), 1);
  await page.waitForFunction(() => window.__PLAY.mark >= 2 && window.__PLAY.holding, null, { timeout: 4000 });
  await ptr('pointerup', 220, Math.round(956 * 0.48), 0);
  await page.waitForFunction(() => window.__PLAY.acted >= 1 && window.__PLAY.score > 0 && window.__PLAY.holding === false, null, { timeout: 3000 });
  await page.waitForFunction(() => window.__PLAY.runT >= 5.2, null, { timeout: 12000 });
  const c = await page.evaluate(() => ({ mode: window.__PLAY.mode, ended: window.__PLAY.ended, lives: window.__PLAY.lives, score: window.__PLAY.score, err: window.__PLAY.err }));
  if (c.err) fail('C err', c.err);
  if (c.mode !== 'run' || c.ended || c.lives < 4) fail('C failed during grace', JSON.stringify(c));
  const cBox = await page.locator('#restart').boundingBox();
  await ptr('pointerdown', cBox.x + cBox.width / 2, cBox.y + 12, 1);
  await ptr('pointercancel', cBox.x + cBox.width / 2, cBox.y + 12, 0);
  await page.waitForFunction(() => window.__PLAY.score === 0 && window.__PLAY.runT < 1 && window.__PLAY.holding === false, null, { timeout: 3000 });
  if (errors.length) fail('C console');
  console.log('C ok', cLine, 'score', c.score);
  console.log('ALL OK');
} finally {
  await browser.close();
  server.close();
}
