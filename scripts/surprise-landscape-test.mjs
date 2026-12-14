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
const indexes = ['/surprise-1b/', '/surprise-2b/'];
const games = ['/surprise-1b/a/', '/surprise-1b/b/', '/surprise-1b/c/', '/surprise-2b/a/', '/surprise-2b/b/', '/surprise-2b/c/'];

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
    for (const path of indexes) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      const reach = await page.evaluate(() => {
        const sheet = document.querySelector('main');
        const last = document.querySelectorAll('a.choice')[2];
        last.scrollIntoView({ block: 'end' });
        const r = last.getBoundingClientRect();
        const touch = new Touch({ identifier: 4, target: document.body, clientX: 120, clientY: 120, pageX: 120, pageY: 120 });
        const ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] });
        document.dispatchEvent(ev);
        return { top: r.top, bottom: r.bottom, view: innerHeight, blocked: ev.defaultPrevented, scroll: sheet.scrollHeight - sheet.clientHeight };
      });
      if (reach.blocked) fail(errors, label + ' ' + path + ' cancels touchmove');
      if (reach.top < -1 || reach.bottom > reach.view + 1) fail(errors, label + ' ' + path + ' cannot reach C', JSON.stringify(reach));
      await page.evaluate(() => document.querySelector('a.choice').scrollIntoView({ block: 'center' }));
      const tap = await page.evaluate(() => {
        const link = document.querySelector('a.choice');
        const r = link.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 1 }));
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 0 }));
        return link.querySelector('.name').textContent;
      });
      try {
        await page.waitForURL(/\/a\/$/, { timeout: 4000 });
      } catch (err) {
        fail(errors, label + ' ' + path + ' first tap did not open A', tap + ' stayed ' + page.url());
      }
      if (errors.length) fail(errors, label + ' ' + path + ' console');
      console.log(label, path, 'reaches C, first tap', tap);
    }
    for (const path of games) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__PLAY && window.__PLAY.ready, null, { timeout: 15000 });
      const fit = await page.evaluate(() => {
        const c = document.querySelector('canvas').getBoundingClientRect();
        return { dw: Math.abs(c.width - innerWidth), dh: Math.abs(c.height - innerHeight), w: innerWidth, h: innerHeight };
      });
      if (fit.dw > 2 || fit.dh > 2) fail(errors, label + ' ' + path + ' canvas does not fill', JSON.stringify(fit));
      await page.evaluate(() => {
        window.dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
          clientX: innerWidth / 2, clientY: innerHeight * 0.55, buttons: 1,
        }));
      });
      await page.waitForFunction(() => window.__PLAY.holding === true, null, { timeout: 2000 });
      await page.evaluate(() => {
        window.dispatchEvent(new PointerEvent('pointerup', {
          bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch', isPrimary: true,
          clientX: innerWidth / 2, clientY: innerHeight * 0.55, buttons: 0,
        }));
      });
      await page.waitForFunction(() => window.__PLAY.holding === false && window.__PLAY.lifts >= 1, null, { timeout: 2000 });
      if (errors.length) fail(errors, label + ' ' + path + ' console');
      console.log(label, path, 'fill', fit.w + 'x' + fit.h, 'touch ok');
    }
    await page.close();
  }
  console.log('ALL OK');
} finally {
  await browser.close();
  server.close();
}
