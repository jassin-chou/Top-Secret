// 端對端測試共用的工具
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const BASE = process.env.E2E_BASE ?? 'http://localhost:5173/';
const OUT = fileURLToPath(new URL('./screens/', import.meta.url));

/** 開瀏覽器。ui：每個分頁一開始用哪種介面風格（不給就是網站的預設） */
export async function openBrowser(ui) {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  if (ui) {
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (options) => {
      const ctx = await newContext(options);
      await ctx.addInitScript((theme) => localStorage.setItem('planehunt.ui', theme), ui);
      return ctx;
    };
  }
  return browser;
}

/** 把網頁裡的錯誤印出來 */
export function watchErrors(name, page) {
  page.on('pageerror', (e) => console.error(`[${name} pageerror]`, e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('fonts.g') && console.error(`[${name} console]`, m.text()));
}

/** 在暱稱彈窗裡取名字 */
export async function setNick(page, name) {
  const dlg = page.getByRole('dialog', { name: /暱稱/ });
  await dlg.getByLabel('暱稱', { exact: true }).fill(name);
  await dlg.getByRole('button', { name: /開始玩|儲存/ }).click();
  await dlg.waitFor({ state: 'hidden' });
}

export async function setAccountNick(page, name) {
  const dialog = page.locator('dialog[open]:has(#account-nickname)');
  await dialog.locator('#account-nickname').fill(name);
  await dialog.getByRole('button', { name: '儲存暱稱' }).click();
  await dialog.waitFor({ state: 'hidden' });
}

/** 「怎麼玩」：一路按下一步看完，最後一步按「知道了」。回傳總共幾步 */
export async function readLessons(page, eachStep = async () => {}) {
  const dlg = page.locator('.modal--lessons');
  await dlg.locator('.lesson').waitFor();
  for (let n = 1; ; n++) {
    await eachStep(n);
    const next = dlg.getByRole('button', { name: '下一步' });
    if (await next.count()) {
      await next.click();
      continue;
    }
    await dlg.getByRole('button', { name: '知道了' }).click();
    await dlg.waitFor({ state: 'hidden' });
    return n;
  }
}

export const shot = (p, name) => p.screenshot({ path: `${OUT}${name}.png`, fullPage: true });
export const step = (msg) => console.log('•', msg);

/** 失敗時把每個分頁都截圖下來 */
export async function shotAll(browser) {
  let i = 0;
  for (const ctx of browser.contexts()) for (const pg of ctx.pages()) await shot(pg, `fail-${i++}`).catch(() => {});
}

/** 棋盤上某一格在螢幕上的位置（SVG 上有 data-size 與 data-margin，換算成螢幕座標） */
export async function cellPoint(page, boardIndex, x, y) {
  const svg = page.locator('.board svg').nth(boardIndex);
  await svg.scrollIntoViewIfNeeded();
  const box = await svg.boundingBox();
  const [size, margin] = await svg.evaluate((el) => [Number(el.dataset.size), Number(el.dataset.margin)]);
  const unit = box.width / (size + margin + 0.1);
  return { x: box.x + (x + margin + 0.5) * unit, y: box.y + (y + margin + 0.5) * unit };
}
export async function clickCell(page, boardIndex, x, y) {
  const pt = await cellPoint(page, boardIndex, x, y);
  await page.mouse.click(pt.x, pt.y);
}
export async function tapCell(page, boardIndex, x, y) {
  const pt = await cellPoint(page, boardIndex, x, y);
  await page.touchscreen.tap(pt.x, pt.y);
}

/** 直接用該分頁的 token 問 API 自己的飛機位置（測試用來「作弊」決定要打哪裡） */
export async function myPlanes(page, code) {
  return page.evaluate(async (gameId) => {
    const token = sessionStorage.getItem('planehunt.localToken');
    const r = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ gameId }),
    });
    return (await r.json()).me.planes;
  }, code);
}
