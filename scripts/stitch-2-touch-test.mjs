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

function fail(errors, msg, extra) {
  const err = errors.splice(0, errors.length);
  throw new Error(msg + (extra ? '\n' + extra : '') + (err.length ? '\nconsole:\n' + err.join('\n') : ''));
}

async function harness(width, height) {
  const errors = [];
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  });
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', (err) => errors.push(err && err.stack ? err.stack : String(err)));
  const ptr = (type, x, y, buttons) => page.evaluate(({ type, x, y, buttons }) => {
    window.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, button: 0, buttons,
    }));
  }, { type, x, y, buttons });
  const boot = async (path) => {
    errors.length = 0;
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__PLAY && window.__PLAY.ready && window.__PLAY.mode === 'run', null, { timeout: 15000 });
    const line = await page.locator('#line').innerText();
    if (!line.trim()) fail(errors, path + ' missing line');
    const fit = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      const r = c.getBoundingClientRect();
      const b = document.getElementById('restart').getBoundingClientRect();
      return {
        canvas: Math.abs(r.width - innerWidth) < 3 && Math.abs(r.height - innerHeight) < 3,
        button: b.top >= 0 && b.bottom <= innerHeight + 1 && b.right <= innerWidth + 1,
      };
    });
    if (!fit.canvas || !fit.button) fail(errors, path + ' does not fit', JSON.stringify(fit));
    if (errors.length) fail(errors, path + ' console');
    return line;
  };
  const play = async () => {
    const box = await page.evaluate(() => ({ x: innerWidth / 2, y: innerHeight * 0.55, w: innerWidth, h: innerHeight }));
    await ptr('pointerdown', box.x, box.y, 1);
    try {
      await page.waitForFunction(() => window.__PLAY.score > 0, null, { timeout: 4000 });
    } catch (err) {
      const st = await page.evaluate(() => window.__PLAY);
      throw new Error('no score at ' + JSON.stringify(box) + ' state ' + JSON.stringify(st));
    }
    await ptr('pointerup', box.x, box.y, 0);
    await page.waitForFunction(() => window.__PLAY.lifts >= 1 && window.__PLAY.acted >= 1 && window.__PLAY.holding === false, null, { timeout: 2000 });
  };
  const grace = async (label) => {
    await page.waitForFunction(() => window.__PLAY.runT >= 5.2, null, { timeout: 12000 });
    const st = await page.evaluate(() => ({
      mode: window.__PLAY.mode, ended: window.__PLAY.ended, err: window.__PLAY.err, lives: window.__PLAY.lives,
    }));
    if (st.err) fail(errors, label + ' err', st.err);
    if (st.mode !== 'run' || st.ended || st.lives < 4) fail(errors, label + ' failed during grace', JSON.stringify(st));
  };
  const restart = async () => {
    const b = await page.locator('#restart').boundingBox();
    await ptr('pointerdown', b.x + b.width / 2, b.y + 12, 1);
    await ptr('pointerup', b.x + b.width / 2, b.y + 20, 0);
    await page.waitForFunction(() => window.__PLAY.mode === 'run' && window.__PLAY.score === 0 && window.__PLAY.runT < 1 && window.__PLAY.holding === false, null, { timeout: 3000 });
  };
  return { page, errors, boot, play, grace, restart, ptr };
}

try {
  const port = await harness(440, 956);
  await port.page.goto(base + '/stitch-2/', { waitUntil: 'domcontentloaded' });
  const names = await port.page.locator('.name').allTextContents();
  if (names.join('|') !== 'HOOP|JAWS|TUNNEL') fail(port.errors, 'names ' + names.join('|'));
  const scrollBlocked = await port.page.evaluate(() => {
    let touch = null;
    try {
      touch = new Touch({ identifier: 1, target: document.body, clientX: 200, clientY: 200, pageX: 200, pageY: 200 });
    } catch (e) { return 'no-touch'; }
    const ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] });
    document.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  if (scrollBlocked === true) fail(port.errors, 'index still cancels touchmove');
  const aLine = await port.boot('/stitch-2/a/');
  await port.play();
  const aScore = await port.page.evaluate(() => window.__PLAY.score);
  await port.grace('A portrait');
  await port.restart();
  const rapid = await port.page.evaluate(() => {
    const before = window.__PLAY.lifts;
    for (let i = 0; i < 6; i++) {
      window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true, clientX: 180, clientY: 400, buttons: 1 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true, clientX: 180, clientY: 400, buttons: 0 }));
    }
    const mk = (id, x, y) => new Touch({ identifier: id, target: document.body, clientX: x, clientY: y, pageX: x, pageY: y, radiusX: 8, radiusY: 8, force: 0.5 });
    window.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, changedTouches: [mk(3, 160, 300)], touches: [mk(3, 160, 300)] }));
    window.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: true, changedTouches: [mk(3, 160, 300)], touches: [] }));
    return { before, lifts: window.__PLAY.lifts, holding: window.__PLAY.holding, mode: window.__PLAY.mode };
  });
  if (rapid.lifts < rapid.before + 7 || rapid.holding || rapid.mode !== 'run') fail(port.errors, 'A input', JSON.stringify(rapid));
  if (port.errors.length) fail(port.errors, 'A console');
  console.log('A portrait', aLine, aScore);

  const bLine = await port.boot('/stitch-2/b/');
  await port.play();
  console.log('B portrait', bLine, await port.page.evaluate(() => window.__PLAY.score));
  await port.grace('B portrait');
  await port.restart();
  if (port.errors.length) fail(port.errors, 'B console');

  const cLine = await port.boot('/stitch-2/c/');
  await port.play();
  console.log('C portrait', cLine, await port.page.evaluate(() => window.__PLAY.score));
  await port.grace('C portrait');
  const cBox = await port.page.locator('#restart').boundingBox();
  await port.ptr('pointerdown', cBox.x + cBox.width / 2, cBox.y + 10, 1);
  await port.ptr('pointercancel', cBox.x + cBox.width / 2, cBox.y + 10, 0);
  await port.page.waitForFunction(() => window.__PLAY.score === 0 && window.__PLAY.runT < 1 && window.__PLAY.holding === false && window.__PLAY.mode === 'run', null, { timeout: 3000 });
  if (port.errors.length) fail(port.errors, 'C console');
  await port.page.close();

  const land = await harness(956, 440);
  await land.page.goto(base + '/stitch-2/', { waitUntil: 'domcontentloaded' });
  const reach = await land.page.evaluate(() => {
    const sheet = document.getElementById('sheet');
    const last = document.querySelectorAll('a.choice')[2];
    const before = last.getBoundingClientRect();
    const needsScroll = sheet.scrollHeight > sheet.clientHeight + 8;
    last.scrollIntoView({ block: 'end' });
    const after = last.getBoundingClientRect();
    return {
      needsScroll,
      beforeBottom: before.bottom,
      view: window.innerHeight,
      afterTop: after.top,
      afterBottom: after.bottom,
      scrollable: sheet.scrollHeight - sheet.clientHeight,
    };
  });
  if (reach.afterTop < -1 || reach.afterBottom > reach.view + 1) fail(land.errors, 'landscape index cannot reach C', JSON.stringify(reach));
  const moveBlocked = await land.page.evaluate(() => {
    const touch = new Touch({ identifier: 4, target: document.body, clientX: 200, clientY: 200, pageX: 200, pageY: 200 });
    const ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] });
    document.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  if (moveBlocked) fail(land.errors, 'landscape index cancels touchmove');
  console.log('landscape index', JSON.stringify(reach));
  for (const path of ['/stitch-2/a/', '/stitch-2/b/', '/stitch-2/c/']) {
    const line = await land.boot(path);
    await land.play();
    const score = await land.page.evaluate(() => window.__PLAY.score);
    await land.grace(path + ' landscape');
    if (land.errors.length) fail(land.errors, path + ' landscape console');
    console.log('landscape', path, line, score);
  }
  await land.page.close();
  console.log('ALL OK');
} finally {
  await browser.close();
  server.close();
}
