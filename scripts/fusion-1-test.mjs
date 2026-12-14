import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { extname, join, normalize } from 'path';
import { fileURLToPath } from 'url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.glb': 'model/gltf-binary', '.txt': 'text/plain' };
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
async function stroke(page, pid, points) {
  await page.evaluate(({ pid, points }) => {
    const fire = (type, x, y, buttons) => window.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons,
    }));
    fire('pointerdown', points[0][0], points[0][1], 1);
    for (let i = 1; i < points.length; i++) fire('pointermove', points[i][0], points[i][1], 1);
    const last = points[points.length - 1];
    fire('pointerup', last[0], last[1], 0);
  }, { pid, points });
}

try {
  for (const [w, h, label] of [[440, 956, 'portrait'], [956, 440, 'landscape']]) {
    const { page, errors } = await openPage(w, h);
    for (const [path, lastId, openRe] of [['/core-fusion-1/', 'CF-C', /\/a\/$/], ['/surprise-fusion-1/', 'SF-C', /\/a\/$/]]) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      const reach = await page.evaluate(() => {
        const links = [...document.querySelectorAll('a.choice')];
        const last = links[2];
        last.scrollIntoView({ block: 'end' });
        const r = last.getBoundingClientRect();
        const touch = new Touch({ identifier: 3, target: document.body, clientX: 40, clientY: 40, pageX: 40, pageY: 40 });
        const ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] });
        document.dispatchEvent(ev);
        return { bottom: r.bottom, top: r.top, view: innerHeight, blocked: ev.defaultPrevented, id: last.querySelector('.letter').textContent };
      });
      if (reach.blocked || reach.top < -1 || reach.bottom > reach.view + 1 || reach.id !== lastId) fail(errors, label + ' menu ' + path, JSON.stringify(reach));
      await page.evaluate(() => document.querySelector('a.choice').scrollIntoView({ block: 'center' }));
      const box = await page.evaluate(() => {
        const r = document.querySelector('a.choice').getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      await stroke(page, 4, [[box.x, box.y], [box.x, box.y]]);
      try { await page.waitForURL(openRe, { timeout: 4000 }); }
      catch (e) { fail(errors, label + ' tap stayed ' + page.url()); }
      console.log(label, path, 'menu ok');
    }

    for (const [path, id] of [['/core-fusion-1/a/', 'CF-A'], ['/core-fusion-1/b/', 'CF-B'], ['/core-fusion-1/c/', 'CF-C']]) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__CORE && window.__CORE.ready && !window.__CORE.err, null, { timeout: 20000 });
      await page.waitForTimeout(400);
      const badge = await page.evaluate(() => {
        const el = document.getElementById('gid');
        const r = el.getBoundingClientRect();
        const c = document.querySelector('#c').getBoundingClientRect();
        return { text: el.textContent, size: parseFloat(getComputedStyle(el).fontSize), top: r.top, bottom: r.bottom, left: r.left, right: r.right, dw: Math.abs(c.width - innerWidth), dh: Math.abs(c.height - innerHeight), err: window.__CORE.err };
      });
      if (badge.text !== id || badge.size < 15 || badge.right > w + 1 || badge.bottom > h + 1) fail(errors, label + ' ' + id + ' badge', JSON.stringify(badge));
      if (badge.dw > 2 || badge.dh > 2) fail(errors, label + ' ' + id + ' fill', JSON.stringify(badge));
      for (let round = 1; round <= 3; round++) {
        const pts = await page.evaluate(() => {
          const pts = [];
          for (let x = 0.12; x <= 0.88; x += 0.12) pts.push([innerWidth * x, innerHeight * 0.42]);
          for (let y = 0.25; y <= 0.75; y += 0.1) pts.push([innerWidth * 0.5, innerHeight * y]);
          return pts;
        });
        await stroke(page, 10 + round, pts);
        try {
          await page.waitForFunction(() => window.__CORE.salvoFired > 0 || window.__CORE.score > 0 || window.__CORE.locks > 0, null, { timeout: 2500 });
        } catch (e) {
          const snap = await page.evaluate(() => window.__CORE);
          fail(errors, label + ' ' + id + ' round ' + round + ' no lock', JSON.stringify(snap));
        }
        const restart = await page.evaluate(() => {
          const r = document.getElementById('restart').getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, bottom: r.bottom, right: r.right };
        });
        if (restart.right > w + 1 || restart.bottom > h + 1) fail(errors, label + ' restart off', JSON.stringify(restart));
        await page.waitForFunction(() => window.__CORE.runT > 0.4, null, { timeout: 3000 });
        await stroke(page, 30 + round, [[restart.x, restart.y], [restart.x, restart.y]]);
        try { await page.waitForFunction(() => window.__CORE.mode === 'run' && window.__CORE.runT < 0.35, null, { timeout: 2000 }); }
        catch (e) {
          const snap = await page.evaluate(() => window.__CORE);
          fail(errors, label + ' ' + id + ' restart ' + round, JSON.stringify(snap));
        }
      }
      if (errors.length) fail(errors, label + ' ' + id + ' console');
      console.log(label, id, '3 rounds');
    }

    async function surpriseRound(path, id, play) {
      errors.length = 0;
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__PLAY && window.__PLAY.ready, null, { timeout: 8000 });
      const badge = await page.evaluate(() => {
        const el = document.getElementById('gid');
        const r = el.getBoundingClientRect();
        const c = document.querySelector('canvas').getBoundingClientRect();
        return { text: el.textContent, size: parseFloat(getComputedStyle(el).fontSize), right: r.right, bottom: r.bottom, top: r.top, left: r.left, dw: Math.abs(c.width - innerWidth), dh: Math.abs(c.height - innerHeight), err: window.__PLAY.err };
      });
      if (badge.text !== id || badge.size < 15 || badge.right > w + 2 || badge.bottom > h + 2) fail(errors, label + ' ' + id + ' badge', JSON.stringify(badge));
      if (badge.dw > 2 || badge.dh > 2) fail(errors, label + ' ' + id + ' fill', JSON.stringify(badge));
      for (let round = 1; round <= 3; round++) {
        await play(page, round);
        try { await page.waitForFunction(() => window.__PLAY.score > 0 && window.__PLAY.mode === 'run', null, { timeout: 2000 }); }
        catch (e) {
          const snap = await page.evaluate(() => window.__PLAY);
          fail(errors, label + ' ' + id + ' round ' + round, JSON.stringify(snap));
        }
        await page.waitForFunction(() => window.__PLAY.runT > 0.3, null, { timeout: 3000 });
        const restart = await page.evaluate(() => {
          const r = document.getElementById('restart').getBoundingClientRect();
          return [r.left + r.width / 2, r.top + r.height / 2];
        });
        await stroke(page, 40 + round, [restart, restart]);
        try { await page.waitForFunction(() => window.__PLAY.mode === 'run' && window.__PLAY.score === 0 && window.__PLAY.runT < 0.4, null, { timeout: 2000 }); }
        catch (e) {
          const snap = await page.evaluate(() => window.__PLAY);
          fail(errors, label + ' ' + id + ' restart ' + round, JSON.stringify(snap));
        }
      }
      if (errors.length) fail(errors, label + ' ' + id + ' console');
      console.log(label, id, '3 rounds');
    }

    await surpriseRound('/surprise-fusion-1/a/', 'SF-A', async (page, round) => {
      const c = await page.evaluate(() => [innerWidth / 2, innerHeight / 2]);
      await page.evaluate(({ x, y, pid }) => {
        window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 1 }));
      }, { x: c[0], y: c[1], pid: 60 + round });
      await page.waitForTimeout(450);
      await page.evaluate(({ x, y, pid }) => {
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 0 }));
      }, { x: c[0], y: c[1], pid: 60 + round });
    });

    await surpriseRound('/surprise-fusion-1/b/', 'SF-B', async (page, round) => {
      const pts = await page.evaluate(() => {
        const x = innerWidth / 2;
        const pts = [];
        for (let t = 0; t <= 1; t += 0.1) pts.push([x, innerHeight * (0.28 + 0.44 * t)]);
        return pts;
      });
      await stroke(page, 70 + round, pts);
      if (round === 1 && label === 'portrait') {
        await page.evaluate(() => {
          const down = (pid, x, y) => window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: pid === 81, clientX: x, clientY: y, buttons: 1 }));
          down(81, innerWidth * 0.5, innerHeight * 0.4);
          down(82, innerWidth * 0.78, innerHeight * 0.58);
        });
        try { await page.waitForFunction(() => window.__PLAY.live >= 2, null, { timeout: 1500 }); }
        catch (e) { fail(errors, 'SF-B did not see two fingers'); }
        await page.evaluate(() => {
          const ups = [[81, innerWidth * 0.5, innerHeight * 0.4], [82, innerWidth * 0.78, innerHeight * 0.58]];
          ups.forEach(([pid, x, y]) => window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: 0 })));
        });
      }
    });

    await surpriseRound('/surprise-fusion-1/c/', 'SF-C', async (page, round) => {
      const c = await page.evaluate(() => [innerWidth / 2, innerHeight / 2]);
      await stroke(page, 90 + round, [c, c]);
    });

    await page.close();
  }
  console.log('ALL OK');
} finally {
  await browser.close();
  server.close();
}
