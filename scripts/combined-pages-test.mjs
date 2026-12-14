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
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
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

const menus = [
  ['/cores-all/', /\/c1\/a\/$/, 'CORE2-C', 'CORE1-A'],
  ['/surprises-all/', /\/s1\/a\/$/, 'S2-C', 'S1-A'],
];
const cores = [
  ['/cores-all/c1/a/', 'CORE1-A'],
  ['/cores-all/c1/b/', 'CORE1-B'],
  ['/cores-all/c1/c/', 'CORE1-C'],
  ['/cores-all/c2/a/', 'CORE2-A'],
  ['/cores-all/c2/b/', 'CORE2-B'],
  ['/cores-all/c2/c/', 'CORE2-C'],
];
const surprises = [
  ['/surprises-all/s1/a/', 'S1-A CREASE', true],
  ['/surprises-all/s1/b/', 'S1-B WELL', false],
  ['/surprises-all/s1/c/', 'S1-C RIM', false],
  ['/surprises-all/s2/b/', 'S2-B VEIL', false],
  ['/surprises-all/s2/c/', 'S2-C BOB', false],
];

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
async function tap(page, x, y, pid) {
  await page.evaluate(({ x, y, pid }) => {
    window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 1 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 0 }));
  }, { x, y, pid });
}

try {
  for (const [w, h, label] of [[440, 956, 'portrait'], [956, 440, 'landscape']]) {
    const { page, errors } = await openPage(w, h);
    for (const [path, opened, lastId, firstId] of menus) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      const reach = await page.evaluate(() => {
        const links = [...document.querySelectorAll('a.choice')];
        const last = links[links.length - 1];
        last.scrollIntoView({ block: 'end' });
        const r = last.getBoundingClientRect();
        const touch = new Touch({ identifier: 4, target: document.body, clientX: 80, clientY: 80, pageX: 80, pageY: 80 });
        const ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] });
        document.dispatchEvent(ev);
        return { top: r.top, bottom: r.bottom, view: innerHeight, blocked: ev.defaultPrevented, id: last.querySelector('.letter').textContent, n: links.length };
      });
      if (reach.blocked) fail(errors, label + ' ' + path + ' cancels touchmove');
      if (reach.top < -1 || reach.bottom > reach.view + 1) fail(errors, label + ' ' + path + ' cannot reach last', JSON.stringify(reach));
      if (reach.id !== lastId) fail(errors, label + ' ' + path + ' last id', JSON.stringify(reach));
      await page.evaluate(() => document.querySelector('a.choice').scrollIntoView({ block: 'center' }));
      const box = await page.evaluate(() => {
        const r = document.querySelector('a.choice').getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, id: document.querySelector('.letter').textContent };
      });
      if (box.id !== firstId) fail(errors, label + ' first id', box.id);
      await tap(page, box.x, box.y, 7);
      try { await page.waitForURL(opened, { timeout: 4000 }); }
      catch (err) { fail(errors, label + ' ' + path + ' first tap stayed ' + page.url()); }
      console.log(label, path, 'reaches', lastId);
    }

    for (const [path, id] of cores) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__CORE && window.__CORE.ready, null, { timeout: 20000 });
      const badge = await page.evaluate(() => {
        const el = document.getElementById('gid');
        const r = el.getBoundingClientRect();
        const c = document.querySelector('canvas').getBoundingClientRect();
        return {
          text: el.textContent, size: parseFloat(getComputedStyle(el).fontSize),
          top: r.top, bottom: r.bottom, left: r.left, right: r.right,
          dw: Math.abs(c.width - innerWidth), dh: Math.abs(c.height - innerHeight),
          err: window.__CORE.err,
        };
      });
      if (badge.text !== id) fail(errors, label + ' ' + id + ' badge', JSON.stringify(badge));
      if (badge.size < 15 || badge.right > w + 1 || badge.bottom > h + 1 || badge.left < -1 || badge.top < -1) fail(errors, label + ' ' + id + ' badge layout', JSON.stringify(badge));
      if (badge.dw > 2 || badge.dh > 2) fail(errors, label + ' ' + id + ' canvas', JSON.stringify(badge));
      if (badge.err) fail(errors, label + ' ' + id + ' error', badge.err);
      for (let round = 1; round <= 3; round++) {
        await page.waitForFunction(() => window.__CORE.runT > 0.45, null, { timeout: 4000 });
        const restart = await page.evaluate(() => {
          const r = document.getElementById('restart').getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, bottom: r.bottom, right: r.right };
        });
        if (restart.bottom > h + 1 || restart.right > w + 1) fail(errors, label + ' ' + id + ' restart off screen', JSON.stringify(restart));
        await tap(page, restart.x, restart.y, 30 + round);
        try {
          await page.waitForFunction(() => window.__CORE.mode === 'run' && window.__CORE.runT < 0.4, null, { timeout: 2000 });
        } catch (err) {
          const snap = await page.evaluate(() => window.__CORE);
          fail(errors, label + ' ' + id + ' restart ' + round, JSON.stringify(snap));
        }
      }
      if (errors.length) fail(errors, label + ' ' + id + ' console');
      console.log(label, id, '3 restarts ok');
    }

    for (const [path, id, fold] of surprises) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__PLAY && window.__PLAY.ready, null, { timeout: 15000 });
      const badge = await page.evaluate(() => {
        const el = document.getElementById('gid');
        const r = el.getBoundingClientRect();
        const c = document.querySelector('canvas').getBoundingClientRect();
        return {
          text: el.textContent, size: parseFloat(getComputedStyle(el).fontSize),
          top: r.top, bottom: r.bottom, left: r.left, right: r.right,
          dw: Math.abs(c.width - innerWidth), dh: Math.abs(c.height - innerHeight),
          err: window.__PLAY.err,
        };
      });
      if (badge.text !== id) fail(errors, label + ' ' + id + ' badge', JSON.stringify(badge));
      if (badge.size < 15 || badge.right > w + 1 || badge.bottom > h + 1 || badge.left < -1 || badge.top < -1) fail(errors, label + ' ' + id + ' badge layout', JSON.stringify(badge));
      if (badge.dw > 2 || badge.dh > 2) fail(errors, label + ' ' + id + ' canvas', JSON.stringify(badge));
      if (badge.err) fail(errors, label + ' ' + id + ' error', badge.err);
      if (fold) {
        await page.evaluate(() => {
          const x = innerWidth / 2, y0 = innerHeight * 0.3, y1 = innerHeight * 0.7, pid = 11;
          window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y0, buttons: 1 }));
          for (let i = 1; i <= 8; i++) {
            const y = y0 + (y1 - y0) * i / 8;
            window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 1 }));
          }
          window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y1, buttons: 0 }));
        });
        try { await page.waitForFunction(() => window.__PLAY.score > 0, null, { timeout: 2000 }); }
        catch (err) {
          const snap = await page.evaluate(() => window.__PLAY);
          fail(errors, label + ' CREASE copy did not score', JSON.stringify(snap));
        }
      }
      for (let round = 1; round <= 3; round++) {
        await page.waitForFunction(() => window.__PLAY.runT > 0.35, null, { timeout: 4000 });
        const restart = await page.evaluate(() => {
          const r = document.getElementById('restart').getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
        await tap(page, restart.x, restart.y, 50 + round);
        try {
          await page.waitForFunction(() => window.__PLAY.mode === 'run' && window.__PLAY.runT < 0.35, null, { timeout: 2000 });
        } catch (err) {
          const snap = await page.evaluate(() => window.__PLAY);
          fail(errors, label + ' ' + id + ' restart ' + round, JSON.stringify(snap));
        }
      }
      if (errors.length) fail(errors, label + ' ' + id + ' console');
      console.log(label, id, '3 restarts ok');
    }
    await page.close();
  }
  console.log('ALL OK');
} finally {
  await browser.close();
  server.close();
}
