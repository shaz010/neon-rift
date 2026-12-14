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
  ['/stitch-3/a/', 'needle'],
  ['/stitch-3/b/', 'fence'],
  ['/stitch-3/c/', 'hem'],
];
await mkdir('/tmp/stitch3', { recursive: true });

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

async function point(page, id, x, y, down) {
  await page.evaluate(({ id, x, y, down }) => {
    window.dispatchEvent(new PointerEvent(down ? 'pointerdown' : 'pointerup', {
      bubbles: true, cancelable: true, pointerId: id, pointerType: 'mouse', isPrimary: true,
      clientX: x, clientY: y, buttons: down ? 1 : 0,
    }));
  }, { id, x, y, down });
}

try {
  for (const [w, h, label] of [[440, 956, 'portrait'], [956, 440, 'landscape']]) {
    const { page, errors } = await openPage(w, h);
    errors.length = 0;
    await page.goto(base + '/stitch-3/', { waitUntil: 'domcontentloaded' });
    const reach = await page.evaluate(() => {
      const last = document.querySelectorAll('a.choice')[2];
      last.scrollIntoView({ block: 'end' });
      const r = last.getBoundingClientRect();
      const touch = new Touch({ identifier: 4, target: document.body, clientX: 120, clientY: 120, pageX: 120, pageY: 120 });
      const ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] });
      document.dispatchEvent(ev);
      return { top: r.top, bottom: r.bottom, view: innerHeight, blocked: ev.defaultPrevented };
    });
    if (reach.blocked) fail(errors, label + ' index cancels touchmove');
    if (reach.top < -1 || reach.bottom > reach.view + 1) fail(errors, label + ' index cannot reach HEM', JSON.stringify(reach));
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
      fail(errors, label + ' first tap did not open NEEDLE', tap + ' stayed ' + page.url());
    }
    console.log(label, 'index reaches HEM, first tap', tap);

    for (const [path, name] of games) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__PLAY && window.__PLAY.ready, null, { timeout: 8000 });
      const fit = await page.evaluate(() => {
        const c = document.querySelector('canvas').getBoundingClientRect();
        const b = document.getElementById('restart').getBoundingClientRect();
        return {
          dw: Math.abs(c.width - innerWidth), dh: Math.abs(c.height - innerHeight),
          restart: b.top >= -1 && b.bottom <= innerHeight + 1 && b.left >= -1 && b.right <= innerWidth + 1,
          armed: window.__PLAY.armed, err: window.__PLAY.err,
        };
      });
      if (fit.dw > 2 || fit.dh > 2) fail(errors, label + ' ' + name + ' does not fill the screen', JSON.stringify(fit));
      if (!fit.restart) fail(errors, label + ' ' + name + ' restart is off screen', JSON.stringify(fit));
      if (fit.err) fail(errors, label + ' ' + name + ' error', fit.err);
      if (label === 'portrait') await page.screenshot({ path: '/tmp/stitch3/' + name + '-rest.png' });

      for (let round = 1; round <= 3; round++) {
        const center = await page.evaluate(() => ({ x: innerWidth / 2, y: innerHeight / 2 }));
        await point(page, 30 + round, center.x, center.y, true);
        try {
          await page.waitForFunction(() => window.__PLAY.score > 0 && window.__PLAY.mode === 'run', null, { timeout: 1500 });
        } catch (err) {
          const snap = await page.evaluate(() => window.__PLAY);
          fail(errors, label + ' ' + name + ' round ' + round + ' did not score', JSON.stringify(snap));
        }
        if (label === 'portrait' && round === 1) await page.screenshot({ path: '/tmp/stitch3/' + name + '-touch.png' });
        await point(page, 30 + round, center.x, center.y, false);
        const restart = await page.evaluate(() => {
          const b = document.getElementById('restart');
          const r = b.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
        await point(page, 60 + round, restart.x, restart.y, true);
        await point(page, 60 + round, restart.x, restart.y, false);
        try {
          await page.waitForFunction(() => window.__PLAY.mode === 'run' && window.__PLAY.score === 0 && window.__PLAY.armed === 1 && window.__PLAY.runT < 2, null, { timeout: 2000 });
        } catch (err) {
          const snap = await page.evaluate(() => window.__PLAY);
          fail(errors, label + ' ' + name + ' restart ' + round + ' stalled', JSON.stringify(snap));
        }
      }

      const miss = await page.evaluate(() => ({ x: 16, y: innerHeight * 0.55 }));
      await point(page, 90, miss.x, miss.y, true);
      if (label === 'portrait') {
        await page.waitForTimeout(900);
        await page.screenshot({ path: '/tmp/stitch3/' + name + '-miss.png' });
      }
      try {
        await page.waitForFunction(() => window.__PLAY.ended, null, { timeout: 24000 });
      } catch (err) {
        const snap = await page.evaluate(() => window.__PLAY);
        fail(errors, label + ' ' + name + ' did not end after misses', JSON.stringify(snap));
      }
      await point(page, 90, miss.x, miss.y, false);
      const again = await page.evaluate(() => {
        const b = document.querySelector('#end button[data-press="restart"]');
        const r = b.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
      });
      if (again.w < 40 || again.h < 40) fail(errors, label + ' ' + name + ' again button is tiny', JSON.stringify(again));
      await point(page, 91, again.x, again.y, true);
      await point(page, 91, again.x, again.y, false);
      try {
        await page.waitForFunction(() => window.__PLAY.mode === 'run' && window.__PLAY.score === 0 && window.__PLAY.armed === 1, null, { timeout: 2000 });
      } catch (err) {
        const snap = await page.evaluate(() => window.__PLAY);
        fail(errors, label + ' ' + name + ' AGAIN stalled', JSON.stringify(snap));
      }
      const center = await page.evaluate(() => ({ x: innerWidth / 2, y: innerHeight / 2 }));
      await point(page, 92, center.x, center.y, true);
      try {
        await page.waitForFunction(() => window.__PLAY.score > 0 && window.__PLAY.mode === 'run', null, { timeout: 1500 });
      } catch (err) {
        const snap = await page.evaluate(() => window.__PLAY);
        fail(errors, label + ' ' + name + ' replay after AGAIN did not score', JSON.stringify(snap));
      }
      await point(page, 92, center.x, center.y, false);
      if (errors.length) fail(errors, label + ' ' + name + ' console');
      console.log(label, name, 'fill', w + 'x' + h, '3 rounds + AGAIN ok');
    }
    await page.close();
  }
  console.log('ALL OK');
} finally {
  await browser.close();
  server.close();
}
