// 本機的真實房間，重現 A7、背景漏推、斷網及 HTTP 卡住。WEBKIT=1 可另跑 WebKit。
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium, devices, webkit } from 'playwright';
import { BASE, shot, step } from './helpers.mjs';

const engine = process.env.WEBKIT ? webkit : chromium;
const browser = await engine.launch({ executablePath: engine === chromium ? process.env.CHROME_PATH : undefined });
const request = async (token, action, body) => {
  const res = await fetch(`${BASE}api/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  assert.ok(res.ok, JSON.stringify(data.error));
  return data.game;
};

async function fixture() {
  const a = randomUUID(), b = randomUUID();
  const { id: gameId, hostId } = await request(a, 'create', { name: '小藍', settings: { mode: 'plane', size: 9, planes: 3 } });
  await request(b, 'join', { gameId, name: '小白' });
  const planes = [{ x: 0, y: 6, dir: 'left' }, { x: 4, y: 0, dir: 'up' }, { x: 8, y: 6, dir: 'right' }];
  await request(a, 'place', { gameId, planes });
  const { turn } = await request(b, 'place', { gameId, planes });
  const [mine, other] = turn === hostId ? [a, b] : [b, a];
  for (const [x, y] of [[2, 2], [1, 4], [2, 6], [0, 6]]) {
    await request(mine, 'fire', { gameId, x, y });
    if (x) await request(other, 'fire', { gameId, x, y });
  }
  return { mine, other, gameId };
}

try {
  for (const ui of ['fresh', 'classic']) {
    const { mine, other, gameId } = await fixture();
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    await ctx.addInitScript(({ ui, mine }) => {
      localStorage.setItem('planehunt.ui', ui);
      localStorage.setItem('planehunt.name', '測試');
      sessionStorage.setItem('planehunt.localToken', mine);
      const Source = window.EventSource;
      window.EventSource = class extends Source {
        constructor(...args) { super(...args); window.stream = this; }
      };
    }, { ui, mine });
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const workers = [];
    p.on('worker', (worker) => workers.push(worker.url()));
    try {
      step(`${engine.name()} ${ui}：9×9，C3 沒中、B5 和 C7 機身、A7 機頭`);
      await p.goto(`${BASE}#/r/${gameId}`);
      const plane = p.locator('.enemy .plane--sunk, .fbattle-enemy .piece--sunk');
      const dots = p.locator('.enemy .empty-hint, .fbattle-enemy .empty-dot');
      const toggle = p.getByRole('button', { name: /標示邊界/ });
      await plane.waitFor();
      assert.ok(workers.some((url) => url.includes('plane.worker')), '推理要在 worker 裡執行');
      assert.equal(await dots.count(), 0);
      await toggle.tap();
      await dots.first().waitFor();
      await toggle.tap();
      assert.equal(await dots.count(), 0);
      assert.equal(await plane.count(), 1);
      await p.screenshot({ path: `e2e/screens/a7-${engine.name()}-${ui}.png`, scale: 'css' });

      step('背景斷線，對手走棋，切回前景後不重整就輪到我');
      await p.evaluate(() => {
        window.stream.close();
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await ctx.setOffline(true);
      await request(other, 'fire', { gameId, x: 8, y: 8 });
      await ctx.setOffline(false);
      const synced = p.waitForResponse('**/api/state');
      await p.evaluate(() => {
        delete document.visibilityState;
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      });
      await synced;
      await p.locator('.banner--mine').waitFor();
      await p.evaluate(() => window.stream.close());

      step('第一次開火卡住，逾時後用同一個序號重試，棋盤只前進一步');
      await p.evaluate(() => {
        const fetch = window.fetch;
        window.fires = [];
        window.fetch = async (url, opts) => {
          if (String(url).endsWith('/fire')) {
            window.fires.push(JSON.parse(opts.body));
            if (window.fires.length === 1) {
              opts.signal.addEventListener('abort', () => { window.aborted = true; });
              // 已收到標頭，內容永遠不回來，且底層沒有理會 abort。
              return { ok: true, json: () => new Promise(() => {}) };
            }
          }
          return fetch(url, opts);
        };
      });
      const point = await p.locator('.board svg').first().evaluate((svg) => {
        const { x, y } = new DOMPoint(8.5, 8.5).matrixTransform(svg.getScreenCTM());
        return { x, y, reachable: window.scrollY === 0 && svg.contains(document.elementFromPoint(x, y)) };
      });
      assert.ok(point.reachable, '不用捲動畫面也要點得到 I9');
      await p.touchscreen.tap(point.x, point.y);
      await p.touchscreen.tap(point.x, point.y);
      await p.locator('.banner--theirs').waitFor();
      const { fires, aborted } = await p.evaluate(() => ({ fires: window.fires, aborted: window.aborted }));
      assert.equal(aborted, true);
      assert.deepEqual(fires, Array(2).fill({ gameId, x: 8, y: 8, seq: 8, round: 1 }));
      assert.equal((await request(mine, 'state', { gameId })).seq, 9);
      step('推播靜默中斷，對手走棋後自動補回');
      await request(other, 'fire', { gameId, x: 7, y: 8 });
      await p.locator('.banner--mine').waitFor();
      assert.deepEqual(errors, []);
    } catch (err) {
      await shot(p, `recovery-failed-${engine.name()}-${ui}`);
      throw err;
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
