// 選跑：npm run dev:firebase 後執行 node e2e/firebase-recovery.mjs。WEBKIT=1 可改測 WebKit。
import assert from 'node:assert/strict';
import { chromium, devices, webkit } from 'playwright';
import { BASE, step } from './helpers.mjs';

assert.ok(['localhost', '127.0.0.1'].includes(new URL(BASE).hostname), '僅供本機模擬器使用');
const engine = process.env.WEBKIT ? webkit : chromium;
const browser = await engine.launch({ executablePath: engine === chromium ? process.env.CHROME_PATH : undefined });
const player = async (ui) => {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript((ui) => {
    localStorage.setItem('planehunt.ui', ui);
    localStorage.setItem('planehunt.name', ui);
  }, ui);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.error(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) console.error(ui, new URL(r.url()).pathname, r.status());
  });
  p.setDefaultTimeout(20000);
  return p;
};
const host = await player('fresh');
const guest = await player('classic');
const blockFirestore = '**:8080/**';
try {
  step('Firebase Auth 訪客開對對碰房間');
  const auth = host.waitForResponse((r) => new URL(r.url()).port === '9099' && r.request().method() === 'POST');
  await host.goto(BASE + '#/new/pairs');
  await auth;
  await host.waitForFunction(() => Object.keys(sessionStorage).some((k) => k.startsWith('firebase:authUser:')));
  await host.getByRole('button', { name: '開房間' }).click();
  await host.locator('.room-code, .toast--error, .join-prompt').first().waitFor();
  assert.equal(await host.locator('.join-prompt').count(), 0, '房主不能換成第二位訪客');
  assert.equal(await host.locator('.toast--error').count(), 0);

  step('新玩家沒有房間快取且 Firestore 失聯，仍能由 API 取得房間');
  let blocked = 0;
  await guest.route(blockFirestore, (route) => {
    blocked++;
    return route.abort();
  });
  const state = guest.waitForResponse((r) => r.url().endsWith('/api/state') && r.request().method() === 'POST');
  await guest.goto(host.url());
  await state;
  assert.ok(blocked > 0);
  assert.equal(await guest.getByText(/找不到這個房間/).count(), 0);
  await guest.unroute(blockFirestore);
  await guest.evaluate(() => window.dispatchEvent(new Event('online')));
  await guest.getByRole('button', { name: '加入房間' }).tap();
  await guest.getByText(/按開始/).waitFor();
  const start = host.getByRole('button', { name: '2 個人開始玩' });
  await start.waitFor();

  step('訪客離線時房主開始遊戲，恢復網路後自動進入同一牌局');
  await guest.context().setOffline(true);
  await guest.locator('.conn-warning').waitFor();
  await host.getByRole('button', { name: '2 個人開始玩' }).tap();
  await host.locator('.pr-table').waitFor();
  await guest.context().setOffline(false);
  await guest.locator('.pr-table').waitFor();
  await guest.locator('.conn-warning').waitFor({ state: 'hidden' });
  const [active, other] = await host.locator('.banner--mine').count() ? [host, guest] : [guest, host];
  step('恢復後翻牌，另一端也看到翻開的牌');
  await active.locator('.pr-card').first().tap();
  await Promise.all([active, other].map((p) => p.locator('.pr-card.is-open').waitFor()));
  assert.equal(await active.locator('.pr-card.is-open').getAttribute('aria-label'), await other.locator('.pr-card.is-open').getAttribute('aria-label'));
} catch (err) {
  for (const page of [host, guest]) console.error((await page.locator('body').innerText()).slice(-240));
  throw err;
} finally {
  await browser.close();
}
