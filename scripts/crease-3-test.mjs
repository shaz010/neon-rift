import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { extname, join, normalize } from 'path';
import { fileURLToPath } from 'url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = normalize(join(root, rel));
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch (err) {
    res.writeHead(404); res.end('no');
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] });

function fail(errors, msg, extra) {
  const err = errors.splice(0, errors.length);
  throw new Error(msg + (extra ? '\n' + extra : '') + (err.length ? '\n' + err.join('\n') : ''));
}
async function openPage(w, h) {
  const errors = [];
  const page = await browser.newPage({
    viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  return { page, errors };
}
async function fold(page, pid) {
  await page.evaluate((pid) => {
    const x = innerWidth / 2;
    const y0 = innerHeight * 0.22;
    const y1 = innerHeight * 0.8;
    const fire = (type, y, buttons) => window.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons,
    }));
    fire('pointerdown', y0, 1);
    for (let i = 1; i <= 14; i++) fire('pointermove', y0 + (y1 - y0) * (i / 14), 1);
    fire('pointerup', y1, 0);
  }, pid);
}

try {
  for (const [w, h, label] of [[440, 956, 'portrait'], [956, 440, 'landscape']]) {
    const { page, errors } = await openPage(w, h);
    await page.goto(base + '/crease-3/', { waitUntil: 'domcontentloaded' });
    const reach = await page.evaluate(() => {
      const last = document.querySelectorAll('a.choice')[2];
      last.scrollIntoView({ block: 'end' });
      const r = last.getBoundingClientRect();
      const touch = new Touch({ identifier: 2, target: document.body, clientX: 20, clientY: 20, pageX: 20, pageY: 20 });
      const ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] });
      document.dispatchEvent(ev);
      return { top: r.top, bottom: r.bottom, view: innerHeight, blocked: ev.defaultPrevented, id: last.querySelector('.letter').textContent };
    });
    if (reach.blocked || reach.top < -1 || reach.bottom > reach.view + 1 || reach.id !== 'CR3-C') fail(errors, label + ' menu', JSON.stringify(reach));
    await page.evaluate(() => document.querySelector('a.choice').scrollIntoView({ block: 'center' }));
    await page.evaluate(() => {
      const r = document.querySelector('a.choice').getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 3, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 1 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 3, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 0 }));
    });
    try { await page.waitForURL(/\/a\/$/, { timeout: 4000 }); }
    catch (e) { fail(errors, label + ' tap stayed ' + page.url()); }
    console.log(label, 'menu ok');

    async function rounds(path, id, extra) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__PLAY && window.__PLAY.ready, null, { timeout: 8000 });
      await page.waitForTimeout(250);
      const badge = await page.evaluate(() => {
        const el = document.getElementById('gid');
        const r = el.getBoundingClientRect();
        const c = document.querySelector('canvas').getBoundingClientRect();
        return {
          text: el.textContent, size: parseFloat(getComputedStyle(el).fontSize),
          right: r.right, bottom: r.bottom, left: r.left, top: r.top,
          dw: Math.abs(c.width - innerWidth), dh: Math.abs(c.height - innerHeight),
          err: window.__PLAY.err, dense: window.__PLAY.mark, lives: window.__PLAY.lives,
        };
      });
      if (badge.text !== id || badge.size < 16 || badge.right > w + 2 || badge.bottom > h + 2) fail(errors, label + ' ' + id + ' badge', JSON.stringify(badge));
      if (badge.dw > 2 || badge.dh > 2 || badge.err) fail(errors, label + ' ' + id, JSON.stringify(badge));
      if (id === 'CR3-A' && badge.dense < 18) fail(errors, label + ' ' + id + ' field too empty', JSON.stringify(badge));
      for (let round = 1; round <= 3; round++) {
        if (extra && round === 1) await extra(page);
        await fold(page, 10 + round);
        try {
          await page.waitForFunction(() => window.__PLAY.score > 400 && window.__PLAY.mode === 'run', null, { timeout: 2000 });
        } catch (e) {
          const snap = await page.evaluate(() => window.__PLAY);
          fail(errors, label + ' ' + id + ' round ' + round, JSON.stringify(snap));
        }
        await page.waitForFunction(() => window.__PLAY.runT > 0.25, null, { timeout: 3000 });
        const restart = await page.evaluate(() => {
          const r = document.getElementById('restart').getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, right: r.right, bottom: r.bottom };
        });
        if (restart.right > w + 1 || restart.bottom > h + 1) fail(errors, label + ' restart off', JSON.stringify(restart));
        await page.evaluate(({ x, y, pid }) => {
          window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 1 }));
          window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 0 }));
        }, { ...restart, pid: 40 + round });
        try { await page.waitForFunction(() => window.__PLAY.mode === 'run' && window.__PLAY.score === 0 && window.__PLAY.runT < 0.45, null, { timeout: 2000 }); }
        catch (e) {
          const snap = await page.evaluate(() => window.__PLAY);
          fail(errors, label + ' ' + id + ' restart ' + round, JSON.stringify(snap));
        }
      }
      if (errors.length) fail(errors, label + ' ' + id + ' console');
      console.log(label, id, '3 rounds');
    }

    await rounds('/crease-3/a/', 'CR3-A');
    await rounds('/crease-3/b/', 'CR3-B', async (page) => {
      await page.evaluate(() => {
        const down = (id, x, y) => window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: id, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 1 }));
        down(7, innerWidth * 0.5, innerHeight * 0.4);
        down(8, innerWidth * 0.72, innerHeight * 0.45);
      });
      try { await page.waitForFunction(() => window.__PLAY.live >= 2, null, { timeout: 1500 }); }
      catch (e) { fail(errors, label + ' CR3-B two fingers'); }
      await page.evaluate(() => {
        [[7, innerWidth * 0.5, innerHeight * 0.7], [8, innerWidth * 0.72, innerHeight * 0.45]].forEach(([id, x, y]) => {
          window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: id, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 0 }));
        });
      });
    });
    await rounds('/crease-3/c/', 'CR3-C');

    if (label === 'portrait') {
      errors.length = 0;
      await page.goto(base + '/crease-3/a/', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__PLAY && window.__PLAY.ready);
      const start = Date.now();
      while (Date.now() - start < 26000) {
        const wave = await page.evaluate(() => window.__PLAY.wave);
        if (wave >= 2) break;
        if (await page.evaluate(() => window.__PLAY.ended)) {
          await fold(page, 90);
        }
        await fold(page, 91);
        await page.waitForTimeout(700);
      }
      const wave = await page.evaluate(() => window.__PLAY.wave);
      if (wave < 2) fail(errors, 'wave did not escalate', String(wave));
      console.log('wave', wave);

      await page.goto(base + '/crease-3/a/', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__PLAY && window.__PLAY.ready);
      try { await page.waitForFunction(() => window.__PLAY.ended, null, { timeout: 16000 }); }
      catch (e) {
        const snap = await page.evaluate(() => window.__PLAY);
        fail(errors, 'idle run did not end', JSON.stringify(snap));
      }
      const note = await page.evaluate(() => document.getElementById('end-note').textContent);
      if (!/WAVE/.test(note) || !/COMBO/.test(note)) fail(errors, 'summary missing', note);
      console.log('down', note);
    }
    await page.close();
  }
  console.log('ALL OK');
} finally {
  await browser.close();
  server.close();
}
