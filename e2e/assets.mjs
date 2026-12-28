// 端對端實測（建置好的網站）：樣式檔或程式檔漏抓時會自己補救，排版不會壞在那裡。
// 先 npm run build，不用開 dev server。
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { openBrowser, step } from './helpers.mjs';

const DIST = new URL('../web/dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const must = (ok, msg) => {
  if (!ok) throw new Error(msg);
};

/** 會故意漏檔案的網站。fail(網址)：'404'、'drop'（斷線）或不給（正常） */
let fail = () => undefined;
let pageLoads = 0;
const server = http.createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  // 最壞的情況：連「找不到檔案」都叫瀏覽器記一年（2.5.0 以前就是這樣）
  const cache = path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate';
  if (path === '/') pageLoads++;
  const how = fail(path);
  if (how === 'drop') return req.socket.destroy();
  const body = how === '404' ? null : await readFile(join(DIST, path === '/' ? 'index.html' : path)).catch(() => null);
  res.writeHead(body ? 200 : 404, { 'content-type': body ? (TYPES[extname(path)] ?? 'text/html') : 'text/plain', 'cache-control': cache });
  res.end(body ?? 'NOT_FOUND');
});
await new Promise((ok) => server.listen(0, ok));
const url = `http://localhost:${server.address().port}/`;

/** 前 n 次要這種檔案時失敗 */
const failFirst = (n, pattern, how = '404') => {
  let left = n;
  return (path) => (pattern.test(path) && left-- > 0 ? how : undefined);
};
const laidOut = () => {
  const h1 = document.querySelector('h1.sr-only');
  return !!h1 && getComputedStyle(h1).position === 'absolute' && getComputedStyle(document.documentElement).visibility === 'visible';
};

const browser = await openBrowser();
try {
  const cases = [
    ['都正常：只開一次', () => undefined, 1],
    ['主要樣式漏抓一次', failFirst(1, /index-.*\.css$/), 2],
    ['主要樣式漏抓好幾次（重抓也失敗）', failFirst(3, /index-.*\.css$/), 4],
    ['主要樣式斷線', failFirst(2, /index-.*\.css$/, 'drop'), 2],
    ['主程式漏抓', failFirst(1, /index-.*\.js$/), 2],
    ['新版外觀漏抓', failFirst(1, /fresh-.*\.css$/), 2],
  ];
  for (const [name, how, loads] of cases) {
    fail = how;
    pageLoads = 0;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(url);
    await page.waitForFunction(laidOut, null, { timeout: 20000 }).catch(() => must(false, `${name}：排版沒有恢復`));
    await page.waitForTimeout(800);
    must(await page.evaluate(laidOut), `${name}：排版又跑掉了`);
    must(pageLoads === loads, `${name}：應該開 ${loads} 次，實際 ${pageLoads} 次`);
    step(`${name} ✓`);
    await ctx.close();
  }

  fail = (path) => (/index-.*\.css$/.test(path) ? '404' : undefined);
  pageLoads = 0;
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForTimeout(16000);
  must(pageLoads === 5, `一直抓不到：應該試 4 次就停，實際開了 ${pageLoads} 次`);
  must((await page.evaluate(() => getComputedStyle(document.documentElement).visibility)) === 'visible', '放棄之後畫面要看得到');
  step('一直抓不到：試 4 次就停，不會無限重新整理 ✓');
  console.log('✓ 全部通過');
} catch (e) {
  console.error('✗', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
  server.closeAllConnections();
}
