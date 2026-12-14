import { createServer } from 'http';
import { mkdir, readFile } from 'fs/promises';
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
const games = [
  ['/crease-1/a/', 'CREASE-A'],
  ['/crease-1/b/', 'CREASE-B'],
  ['/crease-1/c/', 'CREASE-C'],
  ['/crease-1/x/', 'CREASE-X'],
];
await mkdir('/tmp/crease1', { recursive: true });

function fail(errors, msg, extra) {
  const err = errors.splice(0, errors.length);
  throw new Error(msg + (extra ? '\n' + extra : '') + (err.length ? '\nconsole:\n' + err.join('\n') : ''));
}

async function openPage(width, height) {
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
  return { page, errors };
}

try {
  for (const [w, h, label] of [[440, 956, 'portrait'], [956, 440, 'landscape']]) {
    const { page, errors } = await openPage(w, h);
    await page.goto(base + '/crease-1/', { waitUntil: 'domcontentloaded' });
    const reach = await page.evaluate(() => {
      const last = document.querySelectorAll('a.choice')[3];
      last.scrollIntoView({ block: 'end' });
      const r = last.getBoundingClientRect();
      const touch = new Touch({ identifier: 4, target: document.body, clientX: 120, clientY: 120, pageX: 120, pageY: 120 });
      const ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] });
      document.dispatchEvent(ev);
      return { top: r.top, bottom: r.bottom, view: innerHeight, blocked: ev.defaultPrevented, id: last.querySelector('.letter').textContent };
    });
    if (reach.blocked) fail(errors, label + ' index cancels touchmove');
    if (reach.top < -1 || reach.bottom > reach.view + 1) fail(errors, label + ' index cannot reach CREASE-X', JSON.stringify(reach));
    if (reach.id !== 'CREASE-X') fail(errors, label + ' last id', reach.id);
    await page.evaluate(() => document.querySelector('a.choice').scrollIntoView({ block: 'center' }));
    await page.evaluate(() => {
      const link = document.querySelector('a.choice');
      const r = link.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 1 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 0 }));
    });
    try {
      await page.waitForURL(/\/a\/$/, { timeout: 4000 });
    } catch (err) {
      fail(errors, label + ' first tap did not open CREASE-A', page.url());
    }
    console.log(label, 'index reaches CREASE-X, first tap CREASE-A');

    for (const [path, id] of games) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__PLAY && window.__PLAY.ready, null, { timeout: 8000 });
      const badge = await page.evaluate((want) => {
        const el = document.getElementById('gid');
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const c = document.querySelector('canvas').getBoundingClientRect();
        const b = document.getElementById('restart').getBoundingClientRect();
        return {
          text: el.textContent,
          size: parseFloat(cs.fontSize),
          w: r.width, h: r.height, top: r.top, left: r.left, bottom: r.bottom, right: r.right,
          dw: Math.abs(c.width - innerWidth), dh: Math.abs(c.height - innerHeight),
          restart: b.top >= -1 && b.bottom <= innerHeight + 1 && b.right <= innerWidth + 1,
          err: window.__PLAY.err,
        };
      }, id);
      if (badge.text !== id) fail(errors, label + ' ' + id + ' badge', JSON.stringify(badge));
      if (badge.size < 16 || badge.w < 40 || badge.h < 12) fail(errors, label + ' ' + id + ' badge too small', JSON.stringify(badge));
      if (badge.top < -1 || badge.bottom > h + 1 || badge.left < -1 || badge.right > w + 1) fail(errors, label + ' ' + id + ' badge off screen', JSON.stringify(badge));
      if (badge.dw > 2 || badge.dh > 2) fail(errors, label + ' ' + id + ' does not fill', JSON.stringify(badge));
      if (!badge.restart) fail(errors, label + ' ' + id + ' restart off screen', JSON.stringify(badge));
      if (badge.err) fail(errors, label + ' ' + id + ' error', badge.err);

      for (let round = 1; round <= 3; round++) {
        await page.evaluate((pid) => {
          const x = innerWidth / 2;
          const y0 = innerHeight * 0.28;
          const y1 = innerHeight * 0.72;
          window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y0, buttons: 1 }));
          for (let i = 1; i <= 8; i++) {
            const y = y0 + (y1 - y0) * (i / 8);
            window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 1 }));
          }
          window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y1, buttons: 0 }));
        }, 20 + round);
        try {
          await page.waitForFunction(() => window.__PLAY.score > 0 && window.__PLAY.mode === 'run', null, { timeout: 1500 });
        } catch (err) {
          const snap = await page.evaluate(() => window.__PLAY);
          fail(errors, label + ' ' + id + ' round ' + round + ' did not score', JSON.stringify(snap));
        }
        if (label === 'portrait' && round === 1) await page.screenshot({ path: '/tmp/crease1/' + id + '.png' });
        const restart = await page.evaluate(() => {
          const b = document.getElementById('restart');
          const r = b.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
        await page.evaluate(({ x, y, pid }) => {
          window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 1 }));
          window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 0 }));
        }, { ...restart, pid: 40 + round });
        try {
          await page.waitForFunction(() => window.__PLAY.mode === 'run' && window.__PLAY.score === 0 && window.__PLAY.runT < 2, null, { timeout: 2000 });
        } catch (err) {
          const snap = await page.evaluate(() => window.__PLAY);
          fail(errors, label + ' ' + id + ' restart ' + round + ' stalled', JSON.stringify(snap));
        }
      }
      if (errors.length) fail(errors, label + ' ' + id + ' console');
      console.log(label, id, 'fill', w + 'x' + h, 'badge + 3 rounds ok');
    }
    await page.close();
  }
  console.log('ALL OK');
} finally {
  await browser.close();
  server.close();
}
