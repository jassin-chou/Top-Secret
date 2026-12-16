// 端對端實測：開兩個獨立瀏覽器身分，從開房間一路打到分出勝負，並截圖。
// 用法：先 npm run dev，再另開終端機執行 npm run e2e
// 需要 Playwright：npm i -D playwright && npx playwright install chromium
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.E2E_BASE ?? 'http://localhost:5173/';
const OUT = new URL('./screens/', import.meta.url).pathname;
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const ctxA = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const A = await ctxA.newPage();
const B = await ctxB.newPage();
for (const [name, p] of [['A', A], ['B', B]]) {
  p.on('pageerror', (e) => console.error(`[${name} pageerror]`, e.message));
  p.on('console', (m) => m.type() === 'error' && !m.text().includes('fonts.g') && console.error(`[${name} console]`, m.text()));
}

/** 在暱稱彈窗裡取名字 */
async function setNick(page, name) {
  const dlg = page.getByRole('dialog', { name: /暱稱/ });
  await dlg.getByLabel('暱稱', { exact: true }).fill(name);
  await dlg.getByRole('button', { name: /開始玩|儲存/ }).click();
  await dlg.waitFor({ state: 'hidden' });
}

const shot = (p, name) => p.screenshot({ path: `${OUT}${name}.png`, fullPage: true });
const step = (msg) => console.log('•', msg);

/** 點棋盤上的某一格（SVG 上有 data-size 與 data-margin，換算成螢幕座標） */
async function cellPoint(page, boardIndex, x, y) {
  const svg = page.locator('.board svg').nth(boardIndex);
  await svg.scrollIntoViewIfNeeded();
  const box = await svg.boundingBox();
  const [size, margin] = await svg.evaluate((el) => [Number(el.dataset.size), Number(el.dataset.margin)]);
  const unit = box.width / (size + margin + 0.1);
  return { x: box.x + (x + margin + 0.5) * unit, y: box.y + (y + margin + 0.5) * unit };
}
async function editorCell(page, x, y) {
  await page.locator(`[data-cell="${x},${y}"]`).click();
}
async function clickCell(page, boardIndex, x, y) {
  const pt = await cellPoint(page, boardIndex, x, y);
  await page.mouse.click(pt.x, pt.y);
}
async function tapCell(page, boardIndex, x, y) {
  const pt = await cellPoint(page, boardIndex, x, y);
  await page.touchscreen.tap(pt.x, pt.y);
}

/** 直接用該分頁的 token 問 API 自己的飛機位置（測試用來「作弊」決定要打哪裡） */
async function myPlanes(page, code) {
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

try {
  // ---------- 首頁 ----------
  step('A 打開首頁');
  await A.goto(BASE);
  await A.getByRole('heading', { name: '絕對機密' }).waitFor();
  step('第一次來：自動跳出取暱稱的彈窗；空白不能送出');
  await A.getByRole('dialog', { name: '先取個暱稱' }).waitFor();
  await A.waitForTimeout(300);
  await shot(A, '01a-nickname-dialog');
  await A.getByRole('button', { name: '開始玩' }).click();
  await A.getByText('暱稱不能空白').waitFor();
  await A.getByRole('button', { name: '關閉' }).click();
  await shot(A, '01-home-desktop');
  await B.goto(BASE);
  await B.getByRole('dialog', { name: '先取個暱稱' }).waitFor();
  await B.waitForTimeout(300);
  await shot(B, '01-home-mobile');

  step('A 關掉彈窗後按開新房間 → 彈窗再出現，取好名字直接進到選玩法');
  if (await A.getByLabel('暱稱', { exact: true }).count()) throw new Error('首頁不該再有暱稱欄位');
  await A.getByRole('button', { name: /開新房間/ }).click();
  await setNick(A, '阿明');
  await A.getByRole('heading', { name: '阿明，想玩哪一種？' }).waitFor();
  await A.getByRole('button', { name: /暱稱：阿明/ }).waitFor();

  step('重新整理首頁：記得暱稱，不會再跳彈窗');
  await A.goto(BASE);
  await A.getByRole('heading', { name: '絕對機密' }).waitFor();
  await A.waitForTimeout(400);
  if (await A.getByRole('dialog').count()) throw new Error('取過暱稱後不該再跳彈窗');
  await A.getByRole('button', { name: /開新房間/ }).click();
  await A.getByRole('heading', { name: '阿明，想玩哪一種？' }).waitFor();

  step('在選玩法頁改暱稱');
  await A.getByRole('button', { name: /暱稱：阿明/ }).click();
  await setNick(A, '阿明明');
  await A.getByRole('heading', { name: '阿明明，想玩哪一種？' }).waitFor();
  await A.getByRole('button', { name: /暱稱：阿明明/ }).click();
  await setNick(A, '阿明');
  await A.getByRole('heading', { name: '阿明，想玩哪一種？' }).waitFor();
  step('打開「飛機版怎麼玩」');
  await A.getByRole('button', { name: '飛機版怎麼玩' }).click();
  await A.getByRole('heading', { name: '飛機版怎麼玩' }).waitFor();
  await shot(A, '01c-howto');
  await A.getByRole('button', { name: '知道了' }).click();
  await A.getByRole('heading', { name: '飛機版怎麼玩' }).waitFor({ state: 'hidden' });
  await shot(A, '01d-mode');
  await A.locator('.mode-big', { hasText: '飛機版' }).click();
  await A.getByRole('heading', { name: '飛機版設定' }).waitFor();

  step('5×5 的棋盤放經典飛機只能放 1 架');
  await A.getByRole('radio', { name: '5×5' }).check();
  // 放不下的架數會停用；沒問題時不再顯示一長串說明
  await A.getByRole('radio', { name: '2 架', disabled: true }).waitFor();
  if (await A.locator('.create-status').innerText()) throw new Error('設定沒問題時不該顯示說明');
  await A.getByRole('radio', { name: /客機/ }).check();
  await A.getByText('「客機」至少要 7×7 的棋盤').waitFor();
  if (!(await A.getByRole('button', { name: '開房間' }).isDisabled())) throw new Error('放不下時不能開房');

  step('A 自己畫一架「火箭」');
  await A.getByRole('radio', { name: /自己畫/ }).check();
  await A.locator('.editor-grid').waitFor();
  await A.getByRole('button', { name: '全部擦掉' }).click();
  await A.getByText('還沒放機頭').waitFor();
  for (const [x, y] of [[3, 2], [2, 3], [3, 3], [4, 3], [3, 4]]) await editorCell(A, x, y);
  await A.getByRole('radio', { name: '放機頭' }).check();
  await editorCell(A, 3, 1);
  await A.getByRole('radio', { name: '畫機身' }).check();
  await editorCell(A, 6, 6); // 沒連在一起
  await A.getByText('每一格都要連在一起').first().waitFor();
  await editorCell(A, 6, 6); // 擦掉
  await A.getByLabel('幫它取個名字').fill('火箭');
  await A.getByText('「火箭」共 6 格').waitFor();
  await A.getByRole('radio', { name: '7×7' }).check();
  await A.getByRole('radio', { name: '2 架' }).check();
  await A.locator('.create-status:empty').waitFor({ state: 'attached' });
  await shot(A, '01b-create-custom');
  await A.getByRole('button', { name: '開房間' }).click();
  await A.getByText('等朋友加入中').waitFor();
  await A.getByText('每人 2 架「火箭」').waitFor();
  const code = (await A.url()).split('#/r/')[1];
  step(`房號 ${code}`);
  await shot(A, '02-waiting');

  step('邀請連結是 /i/房號：LINE 抓得到「誰邀請你玩哪一種」的預覽卡片，帶 ?openExternalBrowser=1');
  const invite = `${BASE}i/${code}?openExternalBrowser=1`;
  const card = await (await fetch(invite)).text();
  const ogTitle = /property="og:title" content="([^"]*)"/.exec(card)?.[1];
  if (ogTitle !== '阿明 邀請你玩「尋機頭（飛機版）」｜絕對機密 Top Secret') throw new Error(`預覽卡片標題不對：${ogTitle}`);
  if (!/property="og:description" content="房號 [A-Z0-9]+：7×7 空域，每人 2 架「火箭」/.test(card)) throw new Error('預覽卡片說明要有設定');
  if (!/property="og:image" content="http[^"]+\/og\/plane\.png"/.test(card)) throw new Error('預覽卡片要有飛機版的圖');
  if ((await fetch(/property="og:image" content="([^"]+)"/.exec(card)[1])).status !== 200) throw new Error('預覽圖要抓得到');

  step('從 LINE 內建瀏覽器打開：上方有提醒，按 Google 登入不會開彈窗、改成提示');
  const ctxL = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.0.0',
  });
  const L = await ctxL.newPage();
  await L.goto(invite);
  await L.getByText('阿明找你來玩尋機頭').waitFor();
  await L.getByText('你正在 LINE 的內建瀏覽器裡').waitFor();
  const openHref = await L.getByRole('link', { name: '用瀏覽器開啟' }).getAttribute('href');
  if (!openHref.includes('openExternalBrowser=1') || !openHref.includes(`#/r/${code}`)) throw new Error('「用瀏覽器開啟」網址不對：' + openHref);
  await L.getByRole('button', { name: '登入' }).click();
  await L.locator('.toast', { hasText: '內建瀏覽器不能用 Google 登入' }).waitFor();
  if (ctxL.pages().length !== 1) throw new Error('在 LINE 裡不該跳出登入視窗');
  await shot(L, '02b-line-inapp');
  await ctxL.close();

  step('邀請過了 24 小時沒人加入 → 顯示已過期（把瀏覽器時間調快 25 小時）');
  const ctxOld = await browser.newContext();
  await ctxOld.addInitScript(() => {
    const shift = 25 * 60 * 60 * 1000;
    const realNow = Date.now.bind(Date);
    Date.now = () => realNow() + shift;
  });
  const Old = await ctxOld.newPage();
  await Old.goto(invite);
  await Old.getByRole('heading', { name: '這個邀請已經過期了' }).waitFor();
  if (await Old.getByRole('button', { name: '加入房間' }).count()) throw new Error('過期的邀請不該還能加入');
  await ctxOld.close();

  // ---------- B 從邀請連結加入 ----------
  step('B 打開邀請連結');
  await B.goto(invite);
  await B.getByText('阿明找你來玩尋機頭').waitFor();
  await shot(B, '03-join-mobile');
  await B.getByLabel('先取個暱稱').fill('小華');
  await B.getByRole('button', { name: '加入房間' }).click();

  // ---------- 擺放 ----------
  await A.getByRole('heading', { name: '藏好你的飛機' }).waitFor();
  await B.getByRole('heading', { name: '藏好你的飛機' }).waitFor();
  step('雙方進入擺放階段（A 沒有重新整理就自動切換）');

  step('A 用鍵盤擺第一架（方向鍵移動、Enter 放下）');
  await A.locator('.board svg').first().focus();
  await A.locator('.board.is-kbd').waitFor();
  for (let i = 0; i < 3; i++) await A.keyboard.press('ArrowUp'); // (3,3) → (3,0)
  for (let i = 0; i < 2; i++) await A.keyboard.press('ArrowLeft'); // → (1,0)
  await A.keyboard.press('Enter');
  await A.getByText('已擺 1 / 2 架').waitFor();

  step('A 用滑鼠擺第二架：斜角碰到會被擋下，隔開就可以');
  const bad = await cellPoint(A, 0, 4, 1);
  await A.mouse.move(bad.x, bad.y);
  await A.locator('.plane--invalid').waitFor();
  await shot(A, '04-placing-touch');
  await A.mouse.click(bad.x, bad.y);
  await A.locator('.toast', { hasText: '飛機之間要完全分開' }).waitFor();
  const p = await cellPoint(A, 0, 5, 0);
  await A.mouse.move(p.x, p.y);
  await A.locator('.plane--ghost').waitFor();
  if (await A.locator('.board.is-kbd').count()) throw new Error('滑鼠移動後不應該顯示鍵盤外框');
  await A.mouse.click(p.x, p.y);
  await A.getByText('已擺 2 / 2 架').waitFor();
  // 點已放好的飛機 → 拿起來，再放回去
  await clickCell(A, 0, 5, 1);
  await A.getByText('已擺 1 / 2 架').waitFor();
  await clickCell(A, 0, 5, 0);
  await A.getByText('已擺 2 / 2 架').waitFor();
  await shot(A, '05-placing-full');
  await A.getByRole('button', { name: '擺好了，準備開戰' }).click();
  await A.getByText('你已經擺好了').waitFor();

  step('B 在手機上：點兩下放一架；隨機補不下時會整盤重擺');
  await tapCell(B, 0, 3, 2);
  await tapCell(B, 0, 3, 2); // 放在正中間，剩下的空間擺不下第二架
  await B.getByText('已擺 1 / 2 架').waitFor();
  await B.getByRole('button', { name: '隨機擺放' }).click();
  await B.getByText('已擺 2 / 2 架').waitFor();
  await B.locator('.toast', { hasText: '整盤重新擺放' }).waitFor();
  await B.getByText('阿明已經擺好了').waitFor();
  await shot(B, '06-placing-mobile');

  step('聊天：A 擺好了在等 B → 按「太慢了！」戳 B；B 看到泡泡、聊天按鈕有未讀');
  await A.getByRole('button', { name: '戳小華一下：太慢了！' }).click();
  await B.locator('.chat-bubble--poke', { hasText: '阿明戳了你一下' }).waitFor();
  await B.getByRole('button', { name: '聊天（1 則新訊息）' }).waitFor();
  await shot(B, '06b-poked-mobile');
  await A.locator('.poke-btn:disabled', { hasText: '催了！' }).waitFor(); // 冷卻中不能連按
  if (await B.getByRole('button', { name: /太慢了/ }).count()) throw new Error('B 還沒擺好，不該能催 A');

  step('B 打開聊天，自己打字回 A；A 收到泡泡；A 隱藏對方打的字');
  await B.getByRole('button', { name: '聊天（1 則新訊息）' }).click();
  await B.locator('.chat-msg--poke', { hasText: '太慢了！' }).waitFor();
  await B.getByLabel('自己打字').fill('  馬上好啦  ');
  await B.getByRole('button', { name: '送出' }).click();
  await B.locator('.chat-msg--mine', { hasText: '馬上好啦' }).waitFor();
  if ((await B.getByLabel('自己打字').inputValue()) !== '') throw new Error('送出後輸入框要清空');
  await A.locator('.chat-bubble', { hasText: '馬上好啦' }).waitFor();
  await shot(A, '06c-chat-bubble');
  await A.getByRole('button', { name: /^聊天/ }).click();
  await A.getByLabel(/隱藏對方打的字/).check();
  await A.getByText('（已隱藏對方打的字）').waitFor();
  await A.getByLabel(/隱藏對方打的字/).uncheck();
  await A.getByRole('button', { name: '關閉聊天' }).click();
  await B.getByRole('button', { name: '關閉聊天' }).click();
  await B.getByRole('button', { name: '擺好了，準備開戰' }).click();

  // ---------- 對戰 ----------
  await A.locator('.battle').waitFor();
  await B.locator('.battle').waitFor();
  step('開戰；A 重新整理頁面，身分與棋局都還在');
  await A.reload();
  await A.locator('.battle').waitFor();

  const planesA = await myPlanes(A, code);
  const planesB = await myPlanes(B, code);
  const isATurn = async () => (await A.locator('.banner--mine').count()) > 0;

  // 先攻的人前兩發故意打空，看看各種標記
  const missesA = [[0, 6], [6, 6], [3, 3], [1, 1]].filter(([x, y]) => !planesB.some((pl) => pl.x === x && pl.y === y));
  let aMoves = [...missesA.slice(0, 2).map(([x, y]) => ({ x, y })), ...planesB.map((pl) => ({ x: pl.x, y: pl.y }))];
  // B 從右下角往回掃，避開 A 的機頭（不然可能提早結束）
  const bMoves = [];
  for (let i = 48; i >= 0; i--) {
    const m = { x: i % 7, y: Math.floor(i / 7) };
    if (!planesA.some((pl) => pl.x === m.x && pl.y === m.y)) bMoves.push(m);
  }

  step('B 的手機切到背景再回來（模擬 iOS 鎖螢幕）：會自己跟伺服器對一次，畫面不卡');
  const setVisibility = (page, state) =>
    page.evaluate((st) => {
      Object.defineProperty(document, 'visibilityState', { value: st, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await setVisibility(B, 'hidden');
  await B.waitForTimeout(1800);
  await setVisibility(B, 'visible');
  await B.locator('.battle').waitFor();

  // A 先做一個鉛筆記號（右鍵）
  const mk = await cellPoint(A, 0, 6, 0);
  await A.mouse.click(mk.x, mk.y, { button: 'right' });

  let turns = 0;
  let tookA = false;
  let tookB = false;
  while (turns < 30) {
    turns++;
    const status = await A.locator('.banner').getAttribute('class');
    if (status.includes('win') || status.includes('lose')) break;
    if (await isATurn()) {
      const m = aMoves.shift();
      if (!m) throw new Error('A 沒步可走了');
      const before = await A.locator('.enemy .shot').count();
      await clickCell(A, 0, m.x, m.y);
      await A.waitForFunction((n) => document.querySelectorAll('.enemy .shot').length > n, before);
      if (aMoves.length === 1) {
        // 剛打中第一個機頭：「標示邊界」預設關著，按了才幫忙推理、標出一定空的格子（偏好記在這台裝置）
        const hints = () => A.locator('.enemy .empty-hint, .enemy .plane--sunk').count();
        await A.getByRole('button', { name: '標示邊界', exact: true }).waitFor();
        if ((await hints()) !== 0) throw new Error('預設不該自動標記');
        // 打中機頭時整架不會現形：要有醒目的提醒，不然玩家會以為是 BUG
        await A.locator('.headhit-note', { hasText: /這架算找到了.*可以開「標示邊界」/ }).waitFor();
        await shot(A, '07a-head-hit-note');
        await A.getByRole('button', { name: '標示邊界', exact: true }).click();
        await A.getByRole('button', { name: '標示邊界：開' }).waitFor();
        await A.locator('.headhit-note', { hasText: /種可能的方向|位置推出來了/ }).waitFor();
        const on = await hints();
        await shot(A, '07b-auto-mark');
        if (!(await A.evaluate(() => localStorage.getItem('planehunt.autoMark')))) throw new Error('偏好要記在這台裝置');
        await A.getByRole('button', { name: '標示邊界：開' }).click();
        await A.getByRole('button', { name: '標示邊界', exact: true }).waitFor();
        if ((await hints()) !== 0) throw new Error('關掉後不該有自動的點');
        step(`標示邊界：預設關，打開後標出 ${on} 個提示，可以再關掉`);
      }
      if (!tookA && turns >= 3) {
        tookA = true;
        await shot(A, '07-battle-desktop');
      }
    } else if ((await B.locator('.banner--mine').count()) > 0) {
      const m = bMoves.shift();
      const before = await B.locator('.enemy .shot').count();
      await tapCell(B, 0, m.x, m.y); // 第一下瞄準
      if (!tookB && turns >= 2) {
        tookB = true;
        await shot(B, '08-battle-mobile-aim');
      }
      await tapCell(B, 0, m.x, m.y); // 第二下開火
      await B.waitForFunction((n) => document.querySelectorAll('.enemy .shot').length > n, before);
    } else {
      await A.waitForTimeout(100);
    }
  }

  await A.locator('.banner--win').waitFor();
  await B.locator('.banner--lose').waitFor();
  step('雙方都跳出勝負彈窗');
  await A.getByRole('dialog', { name: '你贏了！' }).waitFor();
  await B.getByRole('dialog', { name: '這局輸了' }).waitFor();
  step('A 找齊 2 個機頭獲勝，彈窗裡拿到第一面獎牌');
  await A.getByRole('dialog').getByText('新獎牌！').waitFor({ timeout: 8000 });
  await A.getByRole('dialog').getByText('初登場勝利').waitFor();
  await A.waitForTimeout(600);
  await shot(A, '09-finished-desktop');
  await shot(B, '10-finished-mobile');

  // ---------- 再來一局 ----------
  step('雙方同意再來一局');
  await B.getByRole('button', { name: '再來一局' }).click();
  await A.getByRole('button', { name: '小華想再來一局，接受' }).click();
  await A.getByRole('heading', { name: '藏好你的飛機' }).waitFor();
  await A.getByText('已擺 2 / 2 架').waitFor(); // 上一局擺法被帶進來
  await A.getByText('第 2 局').waitFor();

  step('B 離開 → A 直接獲勝');
  await B.getByRole('button', { name: '離開房間' }).click();
  await B.getByRole('button', { name: /確定離開/ }).click();
  await B.getByRole('heading', { name: '絕對機密' }).waitFor();
  await A.getByText('小華離開了，這局算你贏').waitFor();
  await A.getByText('小華已經離開房間').waitFor();
  await shot(A, '11-forfeit');

  step('第三個人用同一個連結 → 看到房間已滿；用房號加入 → 提示已滿');
  const ctxC = await browser.newContext();
  const C = await ctxC.newPage();
  await C.goto(`${BASE}#/r/${code}`);
  await C.getByText('這個房間已經滿了（2 位玩家）').waitFor();
  await C.goto(BASE);
  await setNick(C, '路人');
  await C.getByRole('button', { name: /加入朋友的房間/ }).click();
  await C.getByRole('heading', { name: '加入朋友的房間' }).waitFor();
  await shot(C, '11b-join-step');
  await C.getByLabel('房號').fill(code.toLowerCase());
  await C.getByRole('button', { name: '加入房間' }).click();
  await C.locator('.toast', { hasText: '房間已經滿了' }).waitFor();
  await C.getByRole('button', { name: '返回' }).click();
  await C.getByRole('heading', { name: '絕對機密' }).waitFor();

  // ---------- 海戰棋：跟電腦練習（手機畫面）----------
  step('海戰棋跟電腦練習：小艦隊（3、2、2）、7×7、普通');
  const ctxP = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const P = await ctxP.newPage();
  P.on('pageerror', (e) => console.error('[P pageerror]', e.message));
  await P.goto(BASE);
  await setNick(P, '小美');
  await P.getByRole('button', { name: /開新房間/ }).click();
  await P.locator('.mode-big', { hasText: '海戰棋' }).click();
  await P.getByRole('heading', { name: '海戰棋設定' }).waitFor();
  await P.getByRole('radio', { name: /小艦隊/ }).check();
  await P.getByRole('radio', { name: '7×7' }).check();
  await P.locator('.create-status:empty').waitFor({ state: 'attached' });
  // 自訂艦隊：加一艘超級航艦（6 格）在 7×7 也放得下；大艦隊在 6×6 放不下
  await P.getByRole('radio', { name: /大艦隊/ }).check();
  await P.getByRole('radio', { name: '6×6' }).check();
  await P.getByText('放不下這支艦隊').waitFor();
  if (!(await P.getByRole('button', { name: '跟電腦練習' }).isDisabled())) throw new Error('放不下時不能開始');
  await P.getByRole('radio', { name: /小艦隊/ }).check();
  await P.getByRole('radio', { name: '7×7' }).check();
  await shot(P, '12-ship-create');
  await P.getByRole('radio', { name: '普通' }).check();
  await P.getByRole('button', { name: '跟電腦練習' }).click();
  await P.getByRole('heading', { name: '佈置你的艦隊' }).waitFor();
  await P.getByText('電腦（普通）已經擺好了').waitFor();
  const pcode = P.url().split('#/p/')[1];

  step('擺船：第一艘改成直的放在 A1，其他隨機');
  await P.getByRole('button', { name: '改成直的' }).click();
  await tapCell(P, 0, 0, 0);
  await tapCell(P, 0, 0, 0);
  await P.getByText('已擺 1 / 3 艘').waitFor();
  // 第二艘緊貼著第一艘會被擋下
  await tapCell(P, 0, 1, 0);
  await tapCell(P, 0, 1, 0);
  await P.locator('.toast', { hasText: '完全分開' }).waitFor();
  await P.getByRole('button', { name: '隨機擺放' }).click();
  await P.getByText('已擺 3 / 3 艘').waitFor();
  await shot(P, '13-ship-placing');
  await P.getByRole('button', { name: '擺好了，準備開戰' }).click();
  await P.locator('.battle').waitFor();

  const botShips = await P.evaluate((id) => {
    const g = JSON.parse(sessionStorage.getItem(`planehunt.practice.${id}`));
    const fleet = g.rec.pub.settings.fleet;
    const step = { up: [0, 1], left: [1, 0], right: [-1, 0], down: [0, -1] };
    return g.rec.priv.p_bot.planes.map((p, i) =>
      Array.from({ length: fleet[i] }, (_, k) => ({ x: p.x + step[p.dir][0] * k, y: p.y + step[p.dir][1] * k })),
    );
  }, pcode);
  const shipCells = new Set(botShips.flat().map((c) => `${c.x},${c.y}`));

  const myTurn = () => P.locator('.banner--mine').count();
  const over = () => P.locator('.banner--win, .banner--lose').count();
  const waitMyTurn = async () => {
    for (let i = 0; i < 60 && !(await myTurn()) && !(await over()); i++) await P.waitForTimeout(100);
  };
  const fireAt = async (c) => {
    const before = await P.locator('.enemy .shot').count();
    await tapCell(P, 0, c.x, c.y);
    await tapCell(P, 0, c.x, c.y);
    await P.waitForFunction((n) => document.querySelectorAll('.enemy .shot').length > n, before);
  };

  step('先打一發空的，等電腦回擊，再重新整理確認可以續玩');
  await waitMyTurn();
  let probe = null;
  for (let i = 0; i < 49 && !probe; i++) {
    const c = { x: i % 7, y: Math.floor(i / 7) };
    if (!shipCells.has(`${c.x},${c.y}`)) probe = c;
  }
  await fireAt(probe);
  await P.locator('.mine .shot').first().waitFor({ timeout: 5000 });
  await P.reload();
  await P.locator('.battle').waitFor();

  step('把電腦的船一艘一艘打沉');
  let sawSunk = false;
  for (const ship of botShips) {
    for (const c of ship) {
      if (await over()) break;
      await waitMyTurn();
      if (await over()) break;
      await fireAt(c);
    }
    if (!sawSunk && (await P.locator('.log-item--sunk').count())) {
      sawSunk = true;
      await P.locator('.fleet-status li.is-sunk').first().waitFor();
      await shot(P, '14-ship-battle');
    }
  }
  await P.locator('.banner--win, .banner--lose').waitFor({ timeout: 10000 });
  if (!sawSunk && (await P.locator('.banner--win').count())) throw new Error('應該看到擊沉紀錄');
  await P.locator('dialog.result[open]').waitFor();
  await P.waitForTimeout(500);
  await shot(P, '15-ship-finished');
  await P.getByRole('button', { name: '再來一局' }).click();
  await P.getByText('第 2 局').waitFor();
  await P.getByText('電腦（普通）已經擺好了').waitFor();

  // ---------- 幾A幾B：跟電腦練習（桌機）----------
  step('幾A幾B 跟電腦練習：3 位數、不重複、普通');
  const Q = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  Q.on('pageerror', (e) => console.error('[Q pageerror]', e.message));
  await Q.goto(BASE);
  await setNick(Q, '小安');
  await Q.getByRole('button', { name: /開新房間/ }).click();
  await Q.getByRole('button', { name: '幾A幾B怎麼玩' }).click();
  await Q.getByRole('heading', { name: '幾A幾B怎麼玩' }).waitFor();
  await Q.waitForTimeout(300);
  await shot(Q, '16-ab-howto');
  await Q.getByRole('button', { name: '知道了' }).click();
  await Q.locator('.mode-big', { hasText: '幾A幾B' }).click();
  await Q.getByRole('heading', { name: '幾A幾B設定' }).waitFor();
  await Q.getByRole('radio', { name: '3 位' }).check();
  await Q.getByRole('radio', { name: /可以，例如/ }).check();
  await Q.getByRole('radio', { name: /不可以/ }).check();
  await shot(Q, '17-ab-setup');
  await Q.getByRole('button', { name: '跟電腦練習' }).click();

  step('設密碼：重複的數字會被擋下');
  await Q.getByRole('heading', { name: '設定你的密碼' }).waitFor();
  await Q.getByText('電腦（普通）已經設好密碼了').waitFor();
  await Q.getByLabel(/你的密碼/).fill('112');
  await Q.getByText('這一局數字不能重複').waitFor();
  if (!(await Q.getByRole('button', { name: '就用這組密碼' }).isDisabled())) throw new Error('重複數字不能送出');
  await Q.getByLabel(/你的密碼/).fill('123');
  await Q.getByRole('button', { name: '就用這組密碼' }).click();
  await Q.locator('.code-battle').waitFor();
  const qcode = Q.url().split('#/p/')[1];
  const botSecret = await Q.evaluate((id) => JSON.parse(sessionStorage.getItem(`planehunt.practice.${id}`)).rec.priv.p_bot.secret, qcode);

  const qTurn = () => Q.locator('.banner--mine').count();
  const qOver = () => Q.locator('.banner--win, .banner--lose').count();
  const qWait = async () => {
    for (let i = 0; i < 60 && !(await qTurn()) && !(await qOver()); i++) await Q.waitForTimeout(100);
  };
  const guessOnce = async (code) => {
    const before = await Q.locator('.code-main .guess-table li').count();
    await Q.getByLabel(/猜一組/).fill(code);
    await Q.getByRole('button', { name: '猜', exact: true }).click();
    await Q.waitForFunction((n) => document.querySelectorAll('.code-main .guess-table li').length > n, before);
  };

  step('跟電腦聊天：說「我會贏喔！」，電腦大多會回話');
  await Q.getByRole('button', { name: /^聊天/ }).click();
  let botTalked = false;
  for (let i = 0; i < 4 && !botTalked; i++) {
    await Q.getByRole('button', { name: i % 2 ? '哈哈哈' : '我會贏喔！' }).click();
    try {
      await Q.locator('.chat-msg:not(.chat-msg--mine)').first().waitFor({ timeout: 3000 });
      botTalked = true;
    } catch {
      // 電腦偶爾已讀不回，再說一次
    }
  }
  if (!botTalked) throw new Error('電腦都沒有回話');
  await shot(Q, '17b-chat-bot');
  await Q.getByRole('button', { name: '關閉聊天' }).click();

  step('先猜一組錯的，等電腦回猜，做數字筆記，再重新整理');
  await qWait();
  let wrong = '012';
  if (wrong === botSecret) wrong = '345';
  await guessOnce(wrong);
  await Q.locator('.code-main .guess-ab').first().waitFor();
  await Q.locator('.code-side .guess-table li').first().waitFor({ timeout: 5000 });
  await Q.getByRole('button', { name: '數字 9' }).click();
  await Q.getByRole('button', { name: '數字 9：確定沒有' }).click();
  await Q.getByRole('button', { name: '數字 9：確定有' }).waitFor();
  await shot(Q, '18-ab-battle');
  await Q.reload();
  await Q.locator('.code-battle').waitFor();
  await Q.getByRole('button', { name: '數字 9：確定有' }).waitFor(); // 筆記留著

  step('猜中電腦的密碼（或被電腦先猜中）');
  await qWait();
  if (!(await qOver())) await guessOnce(botSecret);
  await Q.locator('.banner--win, .banner--lose').waitFor({ timeout: 10000 });
  await Q.locator('dialog.result[open]').waitFor();
  await Q.getByRole('dialog').getByText('電腦（普通）的密碼是').waitFor();
  await Q.waitForTimeout(500);
  await shot(Q, '19-ab-finished');

  step('關掉勝負彈窗 → 重新整理不會再跳 → 按「看結果」可以再打開');
  await Q.getByRole('button', { name: '看紀錄' }).click();
  await Q.reload();
  await Q.locator('.code-battle').waitFor();
  await Q.waitForTimeout(300);
  if (await Q.locator('dialog.result[open]').count()) throw new Error('關掉的勝負彈窗不該再自動跳出');
  await Q.getByRole('button', { name: '看結果' }).click();
  await Q.locator('dialog.result[open]').waitFor();
  await Q.getByRole('button', { name: '再來一局' }).click();
  await Q.getByRole('heading', { name: '設定你的密碼' }).waitFor();
  await Q.getByText('第 2 局').waitFor();

  // ---------- 對戰紀錄與登入 ----------
  step('對戰紀錄：訪客看得到剛剛的練習紀錄');
  await Q.getByRole('link', { name: '對戰紀錄' }).click();
  await Q.getByRole('heading', { name: '對戰紀錄' }).waitFor();
  await Q.getByRole('heading', { name: '你現在是訪客' }).waitFor();
  await Q.locator('.history-item', { hasText: '幾A幾B' }).first().waitFor();
  await Q.locator('.history-item', { hasText: '練習（普通）' }).first().waitFor();
  if ((await Q.locator('.history-item').count()) !== 1) throw new Error('練習紀錄應該剛好一筆');
  await shot(Q, '20-history-guest');

  step('用（模擬的）Google 登入：身分不變，紀錄還在');
  await Q.getByRole('button', { name: '用 Google 登入' }).click();
  await Q.getByText(/tester[0-9a-f]*@example\.com/).waitFor();
  await Q.getByRole('link', { name: '我的帳號' }).waitFor();
  await Q.locator('.history-item').first().waitFor();
  await Q.reload();
  await Q.getByText(/tester[0-9a-f]*@example\.com/).waitFor();
  await Q.locator('.history-item').first().waitFor();
  await shot(Q, '21-history-signed-in');

  step('點進練習的幾A幾B 紀錄：看得到雙方密碼和每一次猜測');
  await Q.locator('a.history-item').first().click();
  await Q.getByRole('heading', { name: /幾A幾B\s+對 電腦/ }).waitFor();
  await Q.locator('.ab-codes', { hasText: '123' }).waitFor();
  await Q.locator('.ab-codes', { hasText: botSecret }).waitFor();
  await Q.locator('.ab-record .guess-table li').first().waitFor();
  // 幾A幾B 也有賽後推理分數：每一猜標出「之前 → 之後剩幾種」
  await Q.locator('.review-card', { hasText: '賽後推理分數' }).waitFor();
  await Q.locator('.review-card .review-score b').first().waitFor();
  await Q.locator('.ab-record .guess-left').first().waitFor();
  if ((await Q.locator('.ab-record .guess-left').first().innerText()).indexOf('→') < 0) throw new Error('要顯示剩幾種可能');
  await shot(Q, '21b-record-ab');
  await Q.getByRole('button', { name: '返回對戰紀錄' }).click();
  await Q.getByRole('heading', { name: '對戰紀錄' }).waitFor();

  step('登出：變回新的訪客，看不到帳號的紀錄');
  await Q.getByRole('button', { name: '登出' }).click();
  await Q.getByRole('heading', { name: '你現在是訪客' }).waitFor();
  await Q.getByText('還沒有紀錄').waitFor();

  step('線上對戰：A 的紀錄有兩局都贏（一局找齊機頭、一局對手離開）');
  await A.goto(`${BASE}#/history`);
  await A.getByRole('heading', { name: '對戰紀錄' }).waitFor();
  await A.locator('.history-item--win', { hasText: '對 小華' }).nth(1).waitFor();
  await A.getByText('對手中途離開').waitFor();
  await shot(A, '22-history-online');

  step('點進線上那局飛機版：雙方棋盤、可以一步一步重播');
  await A.locator('a.history-item--win', { hasText: '飛機版' }).last().click();
  await A.getByRole('heading', { name: /飛機版\s+對 小華/ }).waitFor();
  const stepText = await A.locator('.replay-count').innerText();
  const [, cur, all] = /第\s*(\d+)\s*\/\s*(\d+)/.exec(stepText) ?? [];
  if (!all || cur !== all) throw new Error(`一開始要停在最後一步：${stepText}`);
  if ((await A.locator('.replay-board').count()) !== 2) throw new Error('要有雙方兩個棋盤');
  if ((await A.locator('.replay-board').first().locator('.plane--reveal').count()) === 0) throw new Error('對手的飛機位置要畫出來');
  await A.locator('.replay-caption', { hasText: '命中機頭' }).waitFor();
  const capBg = await A.locator('.replay-caption').evaluate((el) => getComputedStyle(el).backgroundColor);
  if (capBg === 'rgba(0, 0, 0, 0)' || capBg.includes('255, 255, 255')) throw new Error(`命中機頭要紅底白字：${capBg}`);
  // 賽後覆盤：雙方的推理分數、每一砲的機率、棋盤上的機率
  await A.locator('.review-card', { hasText: '賽後推理分數' }).waitFor();
  await A.locator('.review-who', { hasText: /^你$/ }).waitFor();
  await A.locator('.review-who', { hasText: '小華' }).waitFor();
  await A.locator('.review-chips li', { hasText: /最佳選擇 \d+\/\d+/ }).first().waitFor();
  if (await A.locator('.review-note').count()) throw new Error('灰色說明已經拿掉');
  await A.locator('.review-score b').first().waitFor();
  const myScore = Number(await A.locator('.review-score b').first().innerText());
  if (!(myScore >= 0 && myScore <= 100)) throw new Error(`推理分數要在 0～100：${myScore}`);
  await A.locator('.replay-odds', { hasText: /機頭的機率|當時最好的選擇/ }).waitFor();
  if ((await A.locator('.replay-log .log-odds').count()) !== Number(all)) throw new Error('每一砲都要有機率');
  await shot(A, '22b-record-plane');
  await A.getByRole('button', { name: '回到開局' }).click();
  await A.locator('.replay-count', { hasText: `第 0 / ${all} 步` }).waitFor();
  if (await A.locator('.replay-board .shot').count()) throw new Error('開局時棋盤上不該有砲彈');
  // 開局：對手棋盤上顯示我第一砲之前的機率；可以關掉
  await A.locator('.replay-board').first().locator('.odds-cell').first().waitFor({ state: 'attached' });
  await shot(A, '22c-record-odds');
  await A.getByLabel(/在棋盤上顯示機頭機率/).uncheck();
  if (await A.locator('.odds-cell').count()) throw new Error('關掉之後棋盤上不該有機率');
  await A.getByLabel(/在棋盤上顯示機頭機率/).check();
  await A.locator('.replay-log .log-item').first().click();
  await A.locator('.replay-count', { hasText: `第 1 / ${all} 步` }).waitFor();
  await A.getByRole('button', { name: '下一步' }).click();
  await A.locator('.replay-count', { hasText: `第 2 / ${all} 步` }).waitFor();
  await A.getByRole('button', { name: '播放' }).click();
  await A.locator('.replay-count', { hasText: `第 ${all} / ${all} 步` }).waitFor({ timeout: 15000 });
  await A.getByRole('button', { name: '從頭播放' }).waitFor();
  await A.goBack();
  await A.getByRole('heading', { name: '對戰紀錄' }).waitFor();

  // ---------- 排行榜與獎牌 ----------
  step('排行榜：訪客 A 看得到登入提示，獎牌收藏裡已經有「初登場勝利」');
  await A.getByRole('link', { name: '排行榜' }).click();
  await A.getByRole('heading', { name: '排行榜' }).waitFor();
  await A.getByRole('heading', { name: '登入 Google 才會上榜' }).waitFor();
  await A.locator('.medal-card.is-earned', { hasText: '初登場勝利' }).waitFor();
  await A.getByText(/已獲得 \d+ \/ 39/).waitFor();

  step('排行榜：幾位（模擬的）Google 玩家互相打幾A幾B，名字用 Gmail 前綴');
  const G = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  G.on('pageerror', (e) => console.error('[G pageerror]', e.message));
  await G.goto(`${BASE}#/history`);
  await G.getByRole('button', { name: '用 Google 登入' }).click();
  await G.getByRole('link', { name: '我的帳號' }).waitFor();
  const gToken = await G.evaluate(() => {
    const acct = JSON.parse(localStorage.getItem('planehunt.localAccount'));
    return { token: `${acct.token}|${acct.email}`, prefix: acct.email.split('@')[0] };
  });
  const api = (token) => async (action, body = {}) => {
    const r = await fetch(`${BASE}api/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(`${action}: ${j.error?.message ?? r.status}`);
    return j;
  };
  const rnd = () => Math.random().toString(16).slice(2, 10);
  const me = api(gToken.token);
  const rivals = ['captain.lee', 'meimei0912', 'xiaoming.chen'].map((n) => ({ n, call: api(`e2e-${n.replace(/\./g, "_")}-${rnd()}${rnd()}|${n}@gmail.com`) }));
  /** 一局幾A幾B：贏的人直接猜中對方的密碼 */
  const abGame = async (host, guest, hostWins) => {
    const { game } = await host('create', { name: '主', settings: { mode: 'ab', digits: 3 } });
    await guest('join', { gameId: game.id, name: '客' });
    await host('secret', { gameId: game.id, secret: '123' });
    const started = await guest('secret', { gameId: game.id, secret: '456' });
    const hostFirst = started.game.turn === started.game.hostId;
    if (hostWins !== hostFirst) await (hostWins ? guest : host)('guess', { gameId: game.id, guess: '789' });
    await (hostWins ? host : guest)('guess', { gameId: game.id, guess: hostWins ? '456' : '123' });
  };
  // 我：對三個人各打，5 勝 1 敗（連贏 5 場幾A幾B → 密碼破譯大師）
  for (const [i, win] of [false, true, true, true, true, true].entries()) await abGame(me, rivals[i % 3].call, win);
  await abGame(rivals[0].call, rivals[1].call, true);
  await abGame(rivals[0].call, rivals[2].call, true);
  await abGame(rivals[1].call, rivals[2].call, false);

  await G.getByRole('link', { name: '排行榜' }).click();
  await G.locator('.lb-row.is-me', { hasText: gToken.prefix }).waitFor();
  await G.locator('.lb-row', { hasText: 'captain.lee' }).first().waitFor();
  await G.locator('.lb-row.is-me .lb-rate', { hasText: '83' }).waitFor();
  await G.locator('.lb-row.is-me').getByRole('button', { name: /密碼破譯大師/ }).waitFor();
  if ((await G.locator('.lb-row.is-me .medal-btn').count()) !== 4) throw new Error('名字後面最多顯示 4 面獎牌');
  const firstMedal = await G.locator('.lb-row.is-me .medal-btn').first().getAttribute('class');
  if (!(await G.locator('.lb-row.is-me .medal-btn').first().locator('.medal--t4').count())) throw new Error(`最稀有的獎牌要排第一（${firstMedal}）`);
  await G.locator('.lb-row.is-me').getByRole('button', { name: /密碼破譯大師/ }).click();
  await G.locator('.toast', { hasText: '幾A幾B 跟真人連贏 5 場' }).waitFor();
  if (await G.locator('.lb-row', { hasText: '測試' }).count()) throw new Error('不該出現暱稱，要用 Gmail 前綴');
  await G.locator('.medal-card.is-earned', { hasText: '好人緣' }).count();
  await shot(G, '23-leaderboard');

  step('自己挑展示的獎牌：最多 4 面，照點的順序；也可以改回自動');
  const myMedals = G.locator('.lb-row.is-me .medal-btn');
  await G.getByRole('button', { name: '選擇展示的獎牌' }).click();
  const filled = G.locator('.showcase-slot.is-filled');
  if ((await filled.count()) !== 4) throw new Error('一開始要帶入目前自動顯示的 4 面');
  while (await filled.count()) await filled.first().click();
  await G.locator('button.medal-card', { hasText: '初登場勝利' }).click();
  await G.locator('button.medal-card', { hasText: '密碼破譯大師' }).click();
  await G.locator('button.medal-card.is-picked', { hasText: '初登場勝利' }).locator('.medal-card-pick', { hasText: '1' }).waitFor();
  if (await G.locator('div.medal-card:not(.is-earned)').first().locator('xpath=ancestor::button').count()) throw new Error('沒拿到的獎牌不能選');
  await shot(G, '23b-showcase-picking');
  await G.getByRole('button', { name: '儲存' }).click();
  await G.locator('.toast', { hasText: '展示的獎牌更新好了' }).waitFor();
  await G.locator('.showcase-editor').waitFor({ state: 'detached' });
  await G.waitForFunction(() => document.querySelectorAll('.lb-row.is-me .medal-btn').length === 2);
  const order = await myMedals.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent));
  if (!/初登場勝利/.test(order[0] ?? '') || !/密碼破譯大師/.test(order[1] ?? '')) throw new Error(`要照挑的順序：${order}`);
  await G.locator('.lb-row.is-me .lb-more', { hasText: /^\+[2-9]\d*$/ }).waitFor(); // 自己挑的也要顯示還有幾面沒顯示
  await G.getByText('（自己挑的 2 面）').waitFor();
  // 第 5 面選不進去
  await G.getByRole('button', { name: '選擇展示的獎牌' }).click();
  for (const name of ['三連勝', '讀心術', '速解密碼']) {
    const card = G.locator('button.medal-card', { hasText: name });
    if (await card.count()) await card.click();
  }
  if ((await G.locator('.showcase-slot.is-filled').count()) > 4) throw new Error('最多 4 面');
  await G.getByRole('button', { name: /改回自動/ }).click();
  await G.locator('.toast', { hasText: '改回自動顯示最稀有的獎牌' }).waitFor();
  await G.waitForFunction(() => document.querySelectorAll('.lb-row.is-me .medal-btn').length === 4);
  await G.getByText(/自動顯示最稀有的 4 面/).waitFor();

  await G.getByLabel('玩法').selectOption({ label: '飛機版' });
  await G.getByText('上榜的人裡還沒有人跟真人玩過飛機版').waitFor();
  await G.getByLabel('玩法').selectOption({ label: '幾A幾B' });
  await G.locator('.lb-row.is-me').waitFor();
  await G.setViewportSize({ width: 390, height: 844 });
  await G.getByLabel('玩法').selectOption({ label: '全部玩法' });
  await G.waitForTimeout(200);
  await shot(G, '24-leaderboard-mobile');
  const overflow = await G.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) throw new Error(`手機版排行榜橫向溢出 ${overflow}px`);

  // ---------- 終極密碼：線上對戰（桌機 × 手機）----------
  step('選玩法頁有七種玩法；打開「終極密碼怎麼玩」');
  const R1 = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  R1.on('pageerror', (e) => console.error('[R1 pageerror]', e.message));
  await R1.goto(BASE);
  await setNick(R1, '阿炸');
  await R1.getByRole('button', { name: /開新房間/ }).click();
  await R1.locator('.mode-big', { hasText: '跳棋' }).waitFor();
  if ((await R1.locator('.mode-big').count()) !== 7) throw new Error('要有七種玩法');
  await shot(R1, '25-modes');
  await R1.getByRole('button', { name: '終極密碼怎麼玩' }).click();
  await R1.getByRole('heading', { name: '終極密碼怎麼玩' }).waitFor();
  await R1.locator('.range-example').waitFor();
  await R1.waitForTimeout(300);
  await shot(R1, '25b-range-howto');
  await R1.getByRole('button', { name: '知道了' }).click();

  step('終極密碼設定 1～30 → 開房間；LINE 預覽卡片寫「終極密碼」');
  await R1.locator('.mode-big', { hasText: '終極密碼' }).click();
  await R1.getByRole('heading', { name: '終極密碼設定' }).waitFor();
  await R1.getByRole('radio', { name: '1～30' }).check();
  await R1.getByRole('button', { name: '開房間' }).click();
  await R1.getByText('等朋友加入中').waitFor();
  const rcode = R1.url().split('#/r/')[1];
  const rcard = await (await fetch(`${BASE}i/${rcode}`)).text();
  if (!/property="og:title" content="阿炸 邀請你玩「終極密碼」/.test(rcard)) throw new Error('終極密碼的預覽卡片標題不對');
  if (!/og\/range\.png/.test(rcard) || (await fetch(`${BASE}og/range.png`)).status !== 200) throw new Error('終極密碼要有自己的預覽圖');

  step('手機上的朋友打開邀請連結加入 → 直接開始（不用準備）');
  const R2 = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  R2.on('pageerror', (e) => console.error('[R2 pageerror]', e.message));
  await R2.goto(`${BASE}i/${rcode}?openExternalBrowser=1`);
  await R2.getByText('阿炸找你來玩終極密碼').waitFor();
  await R2.getByLabel('先取個暱稱').fill('小怕');
  await R2.getByRole('button', { name: '加入房間' }).click();
  for (const pg of [R1, R2]) await pg.locator('.range-battle').waitFor();
  await R1.getByText('還剩 30 個數字').waitFor();

  step('輪流喊數字，範圍一路縮小，直到有人踩到密碼');
  const rangeOf = async (pg) => {
    const nums = await pg.locator('.range-big .range-num').allInnerTexts();
    return nums.map(Number);
  };
  let rturns = 0;
  for (;;) {
    const done1 = await R1.locator('.range-battle .range-label', { hasText: '密碼是' }).count();
    if (done1) break;
    let mover = null;
    for (const pg of [R1, R2]) if (await pg.locator('.banner--mine').count()) mover = pg;
    if (!mover) {
      await R1.waitForTimeout(150);
      continue;
    }
    const forced = mover.getByRole('button', { name: /^喊 \d+$/ });
    if (await forced.count()) {
      await forced.click();
    } else {
      const [lo, hi] = await rangeOf(mover);
      if (rturns === 2) {
        // 範圍外的數字會被擋下
        await mover.getByLabel(/喊一個/).fill(String(hi + 1));
        await mover.getByText(`要喊 ${lo} 到 ${hi} 之間的數字`).first().waitFor();
      }
      await mover.getByLabel(/喊一個/).fill(String(Math.floor((lo + hi) / 2)));
      await mover.getByRole('button', { name: '喊', exact: true }).click();
    }
    rturns++;
    if (rturns === 2) await shot(R2, '26-range-mobile');
    if (rturns === 2) await shot(R1, '26b-range-desktop');
    await R1.waitForTimeout(250);
    if (rturns > 40) throw new Error('終極密碼喊太多次了');
  }
  for (const pg of [R1, R2]) await pg.getByRole('dialog').getByText('密碼是').waitFor();
  const rwon = await R1.getByRole('dialog').getByText(/你贏了|這局輸了/).innerText();
  step(`終極密碼結束（喊了 ${rturns} 次），阿炸：${rwon}`);
  await R2.waitForTimeout(500);
  await shot(R2, '27-range-result-mobile');
  const roverflow = await R2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (roverflow > 0) throw new Error(`手機版終極密碼橫向溢出 ${roverflow}px`);

  step('再來一局：系統重新藏數字，直接開始');
  for (const pg of [R1, R2]) await pg.getByRole('dialog').getByRole('button', { name: '再來一局' }).click();
  for (const pg of [R1, R2]) await pg.getByText('還剩 30 個數字').waitFor();

  step('對戰紀錄：點進終極密碼那局，看得到密碼和每一步');
  await R1.getByRole('link', { name: '對戰紀錄' }).click();
  await R1.getByLabel('玩法').selectOption({ label: '終極密碼' });
  await R1.locator('a.history-item', { hasText: '終極密碼' }).first().click();
  await R1.getByRole('heading', { name: /終極密碼\s+對 小怕/ }).waitFor();
  await R1.locator('.range-record .ab-codes', { hasText: '這局的密碼' }).waitFor();
  await R1.locator('.range-record .log-item').first().click();
  await R1.getByText('第 1 步之後').waitFor();
  await shot(R1, '28-range-record');

  // ---------- 珠璣妙算：跟電腦練習（手機）----------
  step('珠璣妙算設定：4 顆、6 色、可重複；顏色不重複又太少色會提示');
  const C2 = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  C2.on('pageerror', (e) => console.error('[C2 pageerror]', e.message));
  await C2.goto(BASE);
  await setNick(C2, '彩彩');
  await C2.getByRole('button', { name: /開新房間/ }).click();
  await C2.locator('.mode-big', { hasText: '珠璣妙算' }).click();
  await C2.getByRole('heading', { name: '珠璣妙算設定' }).waitFor();
  await C2.getByRole('radio', { name: /5 顆/ }).check();
  await C2.getByRole('radio', { name: /4 色/ }).check();
  await C2.getByRole('radio', { name: '不可以' }).check();
  await C2.getByText('顏色不能重複時，5 顆珠子至少要有 5 種顏色').waitFor();
  if (!(await C2.getByRole('button', { name: '開房間' }).isDisabled())) throw new Error('設定不合法時不能開房');
  await C2.getByRole('radio', { name: /4 顆/ }).check();
  await C2.getByRole('radio', { name: /6 色/ }).check();
  await C2.getByRole('radio', { name: /可以（經典）/ }).check();
  await shot(C2, '29-color-setup');
  await C2.getByRole('radio', { name: '困難' }).check();
  await C2.getByRole('button', { name: '跟電腦練習' }).click();

  step('藏珠子：點調色盤排一排，點珠子可以拿掉');
  await C2.getByRole('heading', { name: '藏好你的珠子' }).waitFor();
  for (const c of ['紅', '藍', '藍', '黃']) await C2.getByRole('button', { name: `放入${c}色` }).click();
  await C2.getByRole('button', { name: /第 2 顆：藍色/ }).click(); // 拿掉第 2 顆
  await C2.getByRole('button', { name: '放入綠色' }).click();
  await C2.getByRole('button', { name: '就用這一排' }).click();
  await C2.locator('.color-battle').waitFor();
  await C2.locator('.code-side .peg-row[aria-label="顏色：紅、藍、黃、綠"]').waitFor();

  step('輪流猜顏色，看黑白釘，直到分出勝負');
  const palette = ['紅', '橙', '黃', '綠', '藍', '紫'];
  let shotColor = false;
  for (let t = 0; t < 30; t++) {
    if (await C2.getByRole('dialog').getByText(/藏的是/).count()) break;
    if (!(await C2.locator('.banner--mine').count())) {
      await C2.waitForTimeout(300);
      continue;
    }
    for (let i = 0; i < 4; i++) await C2.getByRole('button', { name: `放入${palette[(t + i * 2) % 6]}色` }).click();
    if (await C2.getByText('這組顏色已經猜過了').count()) {
      for (let i = 0; i < 4; i++) await C2.getByRole('button', { name: '退一格' }).click();
      for (let i = 0; i < 4; i++) await C2.getByRole('button', { name: `放入${palette[(t + i) % 6]}色` }).click();
    }
    await C2.getByRole('button', { name: '猜', exact: true }).click();
    if (!shotColor) {
      await C2.locator('.code-main .color-guess-table .key-pegs').first().waitFor();
      await shot(C2, '30-color-battle-mobile');
      shotColor = true;
    }
  }
  await C2.getByRole('dialog').getByText(/藏的是/).waitFor({ timeout: 20000 });
  await C2.waitForTimeout(500);
  await shot(C2, '31-color-result-mobile');
  const coverflow = await C2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (coverflow > 0) throw new Error(`手機版珠璣妙算橫向溢出 ${coverflow}px`);

  step('珠璣妙算的紀錄：雙方的珠子和每一次的黑白釘');
  await C2.getByRole('dialog').getByRole('button', { name: '看紀錄' }).click();
  await C2.getByRole('link', { name: '對戰紀錄' }).click();
  await C2.locator('a.history-item', { hasText: '珠璣妙算' }).first().click();
  await C2.locator('.ab-codes .peg-row[aria-label="顏色：紅、藍、黃、綠"]').waitFor();
  await C2.locator('.color-guess-table .key-pegs').first().waitFor();
  await shot(C2, '32-color-record-mobile');

  // ---------- 跳棋：三個人線上對戰（桌機 × 手機 × 桌機）----------
  step('跳棋：打開「跳棋怎麼玩」，設定 3 人、6 顆 → 開房間；LINE 預覽寫「跳棋」、還差 2 位');
  const newPage = async (mobile, label) => {
    const ctx = await browser.newContext(
      mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } },
    );
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => console.error(`[${label} pageerror]`, e.message));
    return pg;
  };
  const K1 = await newPage(false, 'K1');
  await K1.goto(BASE);
  await setNick(K1, '跳跳');
  await K1.getByRole('button', { name: /開新房間/ }).click();
  await K1.getByRole('button', { name: '跳棋怎麼玩' }).click();
  await K1.getByRole('heading', { name: '跳棋怎麼玩' }).waitFor();
  await K1.locator('.ck-example .ck-trail').waitFor({ state: 'attached' });
  await K1.getByRole('button', { name: '知道了' }).click();
  await K1.locator('.mode-big', { hasText: '跳棋' }).click();
  await K1.getByRole('heading', { name: '跳棋設定' }).waitFor();
  await K1.getByRole('radio', { name: /3 人/ }).check();
  await K1.getByRole('radio', { name: /6 顆/ }).check();
  await K1.getByRole('button', { name: '超級跳是什麼？' }).click();
  const sj = K1.getByRole('dialog', { name: '超級跳是什麼？' });
  await sj.getByText('前面空 2 格、後面也空 2 格，可以跳').waitFor();
  if (!(await sj.locator('animateMotion').count())) throw new Error('超級跳說明要有示意動畫');
  await shot(K1, '33a-super-jump-help');
  await sj.getByRole('button', { name: '知道了' }).click();
  await sj.waitFor({ state: 'hidden' });
  await shot(K1, '33-checkers-setup');
  await K1.getByRole('button', { name: '開房間' }).click();
  await K1.getByText('還差 2 位').waitFor();
  const kcode = K1.url().split('#/r/')[1];
  const kcard = await (await fetch(`${BASE}i/${kcode}`)).text();
  if (!/property="og:title" content="跳跳 邀請你玩「跳棋」/.test(kcard)) throw new Error('跳棋的預覽卡片標題不對');
  if (!/還差 2 位/.test(kcard)) throw new Error('三人房的預覽要寫還差幾位');
  if (!/og\/checkers\.png/.test(kcard) || (await fetch(`${BASE}og/checkers.png`)).status !== 200) throw new Error('跳棋要有自己的預覽圖');

  step('第二位（手機）加入 → 還在等；第三位加入 → 三個人同時開始');
  const K2 = await newPage(true, 'K2');
  await K2.goto(`${BASE}i/${kcode}?openExternalBrowser=1`);
  await K2.getByText('跳跳找你來玩跳棋').waitFor();
  await K2.getByLabel('先取個暱稱').fill('小跳');
  await K2.getByRole('button', { name: '加入房間' }).click();
  for (const pg of [K1, K2]) await pg.getByText('還差 1 位').waitFor();
  await K1.locator('.seat-list li.is-filled', { hasText: '小跳' }).waitFor();
  await shot(K2, '34-checkers-waiting-mobile');
  const K3 = await newPage(false, 'K3');
  await K3.goto(`${BASE}#/r/${kcode}`);
  await K3.getByLabel('先取個暱稱').fill('蹦蹦');
  await K3.getByRole('button', { name: '加入房間' }).click();
  for (const pg of [K1, K2, K3]) await pg.locator('.ck-battle').waitFor();
  const K4 = await newPage(false, 'K4');
  await K4.goto(`${BASE}#/r/${kcode}`);
  await K4.getByText('這個房間已經滿了（3 位玩家）').waitFor();
  await K4.context().close();

  step('輪流走：點自己的棋子 → 點亮起來的洞；不是自己的回合不能點');
  for (let t = 0; t < 6; t++) {
    let mover = null;
    for (let w = 0; w < 50 && !mover; w++) {
      for (const pg of [K1, K2, K3]) if (await pg.locator('.banner--mine').count()) mover = pg;
      if (!mover) await K1.waitForTimeout(150);
    }
    if (!mover) throw new Error('等不到輪到誰');
    for (const pg of [K1, K2, K3]) {
      if (pg !== mover && (await pg.locator('.ck-cell.is-pickable').count())) throw new Error('不是自己的回合不能選棋子');
    }
    const before = await mover.evaluate(() => document.querySelector('.banner')?.textContent);
    await mover.locator('.ck-cell.is-pickable').first().click();
    await mover.locator('.ck-cell.is-target').first().waitFor();
    if (t === 0) await shot(mover, '35-checkers-pick');
    await mover.locator('.ck-cell.is-target').last().click();
    await mover.waitForFunction((b) => document.querySelector('.banner')?.textContent !== b, before);
  }
  for (const pg of [K1, K2, K3]) await pg.locator('.ck-trail').waitFor({ state: 'attached' });
  await shot(K2, '36-checkers-mobile');
  await shot(K1, '36b-checkers-desktop');
  const koverflow = await K2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (koverflow > 0) throw new Error(`手機版跳棋橫向溢出 ${koverflow}px`);

  step('三人聊天：泡泡上寫是誰說的');
  await K2.locator('.chat-dock-open', { hasText: '跟大家聊天' }).click();
  await K2.locator('.chat-quick button:not([disabled])').first().click();
  await K1.locator('.chat-bubble', { hasText: '小跳' }).waitFor();
  await K3.locator('.chat-bubble', { hasText: '小跳' }).waitFor();
  await K2.getByRole('button', { name: '關閉聊天' }).click();

  step('蹦蹦離開 → 剩兩個人繼續；小跳也離開 → 跳跳獲勝');
  const leaveRoom = async (pg) => {
    await pg.getByRole('button', { name: '離開房間' }).click();
    await pg.getByRole('button', { name: /確定離開/ }).click();
  };
  await leaveRoom(K3);
  await K1.locator('.ck-players li.is-left', { hasText: '蹦蹦' }).waitFor();
  if (await K1.locator('.ck-battle .banner--win, .ck-battle .banner--lose').count()) throw new Error('還有兩個人，這局不該結束');
  await leaveRoom(K2);
  await K1.getByRole('dialog').getByText('其他人都離開了，這局算你贏。').waitFor();
  await K1.getByRole('dialog').getByText('小跳、蹦蹦已經離開房間').first().waitFor();
  await shot(K1, '37-checkers-result');

  step('對戰紀錄：跳棋那局，對手兩個名字，可以一步一步重播');
  await K1.getByRole('dialog').getByRole('button', { name: '看棋盤' }).click();
  await K1.getByRole('link', { name: '對戰紀錄' }).click();
  await K1.getByLabel('玩法').selectOption({ label: '跳棋' });
  await K1.locator('a.history-item', { hasText: '小跳、蹦蹦' }).first().click();
  await K1.getByRole('heading', { name: /跳棋\s+對 小跳、蹦蹦/ }).waitFor();
  await K1.getByText(/第 6 \/ 6 步/).waitFor();
  await K1.getByRole('button', { name: '回到開局' }).click();
  await K1.getByText('開局：大家都在自己的角落').waitFor();
  await K1.getByRole('button', { name: '下一步' }).click();
  await K1.locator('.replay-caption', { hasText: /走了一步|跳了一次|連跳/ }).waitFor();
  await shot(K1, '38-checkers-record');

  step('跳棋跟電腦練習（手機，2 人、超級跳）：走一步，電腦會接著走');
  const K5 = await newPage(true, 'K5');
  await K5.goto(BASE);
  await setNick(K5, '練跳');
  await K5.getByRole('button', { name: /開新房間/ }).click();
  await K5.locator('.mode-big', { hasText: '跳棋' }).click();
  await K5.getByRole('radio', { name: /2 人/ }).check();
  await K5.getByRole('radio', { name: /超級跳/ }).check();
  await K5.getByRole('button', { name: '跟電腦練習' }).click();
  await K5.locator('.ck-battle').waitFor();
  for (let t = 0; t < 2; t++) {
    await K5.locator('.banner--mine').waitFor({ timeout: 10000 });
    await K5.locator('.ck-cell.is-pickable').last().click();
    await K5.locator('.ck-cell.is-target').last().click();
    await K5.locator('.banner--theirs').waitFor();
  }
  await K5.locator('.banner--mine').waitFor({ timeout: 10000 });
  await shot(K5, '39-checkers-practice-mobile');

  step('跳棋「自己找跳法」：不標落點，點錯會提示；一跳一跳點完按「停在這裡」');
  const K6 = await newPage(false, 'K6');
  await K6.goto(BASE);
  await setNick(K6, '動腦');
  await K6.goto(`${BASE}#/new/checkers`);
  await K6.getByRole('radio', { name: /2 人/ }).check();
  await K6.getByRole('radio', { name: /自己找跳法/ }).check();
  // 選自己的棋子顏色（記在這台裝置上）
  await K6.getByRole('radiogroup', { name: '你的棋子顏色' }).getByRole('radio', { name: '薄荷' }).click();
  await K6.getByRole('button', { name: '跟電腦練習' }).click();
  await K6.locator('.banner--mine').waitFor({ timeout: 10000 });
  // 開局就是剛剛選的薄荷色；對戰中不能換
  await K6.locator('.ck-my-color', { hasText: '薄荷色' }).waitFor();
  if (!(await K6.locator('.ck-peg[style*="79, 194, 163"], .ck-peg[style*="#4fc2a3"]').count())) throw new Error('棋子要變成薄荷色');
  if (await K6.getByRole('button', { name: '換顏色' }).count()) throw new Error('對戰中不能換顏色');
  if (await K6.getByRole('radiogroup', { name: /棋子顏色/ }).count()) throw new Error('對戰中不該出現選顏色');
  await shot(K6, '40a-checkers-colors');
  const cell = (i) => K6.locator(`.ck-cell[data-cell="${i}"]`);
  await cell(117).click(); // (-2,6) 後排的棋子
  if (await K6.locator('.ck-cell.is-target').count()) throw new Error('自己跳模式不能標出落點');
  await cell(79).click(); // 太遠，跳不到
  await K6.locator('.toast', { hasText: '走不到那裡' }).waitFor();
  await cell(106).click(); // 越過前排自己的棋子，跳到 (0,4)
  await K6.getByRole('button', { name: '停在這裡' }).waitFor();
  await K6.getByText('已經跳了 1 次').waitFor();
  await shot(K6, '40-checkers-manual');
  await K6.getByRole('button', { name: '停在這裡' }).click();
  await K6.locator('.banner--theirs, .banner--mine').first().waitFor();
  if ((await K6.locator('.ck-cell[data-cell="106"] .ck-peg').count()) !== 1) throw new Error('棋子要跳到 (0,4)');

  step('開好房間後回去改玩法：飛機版 → 三人跳棋，朋友打開連結看到的是新玩法');
  const L1 = await newPage(false, 'L1');
  await L1.goto(BASE);
  await setNick(L1, '房主');
  await L1.goto(`${BASE}#/new/plane`);
  await L1.getByRole('button', { name: '開房間' }).click();
  await L1.getByRole('button', { name: '複製邀請連結' }).waitFor();
  const lcode = L1.url().split('#/r/')[1];
  // 房號旁邊可以直接複製；取消房間是紅色按鈕
  await L1.getByRole('button', { name: '複製房號' }).click();
  await L1.locator('.toast', { hasText: /已複製房號|無法自動複製/ }).waitFor();
  if (!(await L1.getByRole('button', { name: '取消房間' }).evaluate((b) => b.classList.contains('btn--danger')))) throw new Error('取消房間要是紅色按鈕');
  await L1.locator('.room-rules', { hasText: '這間房間玩的是 飛機版' }).waitFor();
  await shot(L1, '40b-waiting-room-rules');
  // 「調整細項」到目前玩法的設定頁；上方可以直接切換遊戲，不用按返回
  await L1.getByRole('button', { name: '調整細項' }).click();
  await L1.locator('.edit-banner', { hasText: lcode }).waitFor();
  if (await L1.getByRole('button', { name: '跟電腦練習' }).count()) throw new Error('改房間時不該出現跟電腦練習');
  await L1.getByRole('navigation', { name: '換遊戲' }).getByRole('button', { name: '幾A幾B' }).click();
  await L1.getByRole('heading', { name: '幾A幾B設定' }).waitFor();
  await L1.locator('.edit-banner', { hasText: lcode }).waitFor();
  // 「不改了」回房間；再按「換遊戲」到選玩法
  await L1.getByRole('button', { name: '不改了，回房間' }).click();
  await L1.getByRole('button', { name: '換遊戲' }).click();
  await L1.getByRole('heading', { name: '要換成哪一種？' }).waitFor();
  await L1.locator('.mode-big', { hasText: '跳棋' }).click();
  await L1.getByRole('radio', { name: /3 人/ }).check();
  await L1.getByRole('radio', { name: /6 顆/ }).check();
  await shot(L1, '41-edit-room-settings');
  await L1.getByRole('button', { name: '套用到房間' }).click();
  await L1.waitForURL(new RegExp(`#/r/${lcode}$`));
  await L1.getByText('跳棋：3 人對戰，每人 6 顆棋子').waitFor();
  await L1.getByText('還差 2 位').waitFor();
  const lcard = await (await fetch(`${BASE}i/${lcode}`)).text();
  if (!/邀請你玩「跳棋」/.test(lcard)) throw new Error('改完玩法，邀請預覽也要跟著變');

  step('三人跳棋只來兩個人：房主加一台電腦，2 真人 + 1 電腦開始，電腦會自己走');
  const L2 = await newPage(true, 'L2');
  await L2.goto(`${BASE}#/r/${lcode}`);
  // 加入前就能選顏色；房主在用的藍色不能選
  const joinPick = L2.getByRole('radiogroup', { name: '選你的棋子顏色' });
  if (!(await joinPick.getByRole('radio', { name: /藍，房主 在用/ }).isDisabled())) throw new Error('別人在用的顏色要不能選');
  await joinPick.getByRole('radio', { name: '草綠' }).click();
  await shot(L2, '41a-join-color');
  await L2.getByLabel('先取個暱稱').fill('朋友');
  await L2.getByRole('button', { name: '加入房間' }).click();
  await L2.getByText('開房的人也可以加一台電腦').waitFor();
  // 等人的時候還能換：換成桃紅，房主那邊的座位馬上跟著變
  const waitPick = L2.getByRole('radiogroup', { name: '你的棋子顏色' });
  if ((await waitPick.getByRole('radio', { checked: true }).getAttribute('aria-label')) !== '草綠') throw new Error('要用加入時選的顏色');
  await waitPick.getByRole('radio', { name: '桃紅' }).click();
  await L1.locator('.seat-list li', { hasText: '朋友' }).locator('.ck-dot[style*="208, 58, 140"], .ck-dot[style*="#d03a8c"]').waitFor();
  if (!(await L1.getByRole('radiogroup', { name: '你的棋子顏色' }).getByRole('radio', { name: /桃紅，朋友 在用/ }).isDisabled()))
    throw new Error('房主不能選朋友在用的顏色');
  if (await L2.getByRole('button', { name: '加電腦開始' }).count()) throw new Error('只有房主可以加電腦');
  if (await L2.getByRole('button', { name: '換遊戲' }).count()) throw new Error('只有房主可以改玩法');
  await L1.locator('.add-bot').waitFor();
  await shot(L1, '42-add-bot');
  await L1.locator('.add-bot').getByText('簡單').click();
  await L1.getByRole('button', { name: '加電腦開始' }).click();
  for (const pg of [L1, L2]) {
    await pg.locator('.ck-battle').waitFor();
    await pg.locator('.ck-players li', { hasText: '電腦（簡單）' }).waitFor();
  }
  // 開始了：顏色照等人時選的，不能再換
  await L1.locator('.ck-players li', { hasText: '朋友' }).locator('.ck-dot[style*="208, 58, 140"], .ck-dot[style*="#d03a8c"]').waitFor();
  if (await L2.getByRole('radiogroup', { name: /棋子顏色/ }).count()) throw new Error('開始後不該還能選顏色');
  let botMoved = false;
  for (let t = 0; t < 8 && !botMoved; t++) {
    let mover = null;
    for (let w = 0; w < 80 && !mover; w++) {
      if ((await L1.locator('.banner', { hasText: '電腦' }).count()) && (await L1.locator('.banner', { hasText: /電腦.*(走了一步|跳了一次|連跳)/ }).count())) {
        botMoved = true;
        break;
      }
      for (const pg of [L1, L2]) if (await pg.locator('.banner--mine').count()) mover = pg;
      if (!mover) await L1.waitForTimeout(150);
    }
    if (botMoved) break;
    if (!mover) throw new Error('等不到輪到誰（電腦沒有走？）');
    const before = await mover.evaluate(() => document.querySelector('.banner')?.textContent);
    await mover.locator('.ck-cell.is-pickable').first().click();
    await mover.locator('.ck-cell.is-target').last().click();
    await mover.waitForFunction((b) => document.querySelector('.banner')?.textContent !== b, before);
  }
  if (!botMoved) throw new Error('電腦一直沒有走');
  await shot(L2, '43-two-humans-and-bot-mobile');
  await L1.context().close();
  await L2.context().close();

  step('好友：兩位（模擬的）Google 玩家互加好友，看得到對方在線上');
  const signedIn = async (mobile, label, nick) => {
    const pg = await newPage(mobile, label);
    await pg.goto(BASE);
    await setNick(pg, nick);
    await pg.goto(`${BASE}#/friends`);
    await pg.getByRole('heading', { name: '登入 Google 才能加好友' }).waitFor();
    await pg.getByRole('button', { name: '用 Google 登入' }).first().click();
    await pg.locator('.my-id-value').waitFor();
    return pg;
  };
  const F1 = await signedIn(false, 'F1', '阿一');
  const F2 = await signedIn(true, 'F2', '阿二');
  const id1 = (await F1.locator('.my-id-value').innerText()).trim();
  const id2 = (await F2.locator('.my-id-value').innerText()).trim();
  await F2.getByLabel('加好友').fill(id1.toUpperCase()); // 大小寫不分
  await F2.getByRole('button', { name: '送出申請' }).click();
  await F2.locator('.toast', { hasText: '已送出好友申請' }).waitFor();
  await F2.locator('.friend-row', { hasText: id1 }).getByRole('button', { name: '取消申請' }).waitFor();
  // F1 不用重新整理：上方「好友」出現數字，好友頁出現申請
  await F1.getByRole('link', { name: /好友（1 則新通知）/ }).waitFor({ timeout: 10000 });
  await F1.locator('.friend-row', { hasText: id2 }).getByRole('button', { name: '接受' }).click();
  await F1.locator('.toast', { hasText: `你和 ${id2} 成為好友了` }).waitFor();
  await F1.locator('.friend-row.is-online', { hasText: id2 }).getByText('在線上').waitFor();
  await F2.locator('.friend-row.is-online', { hasText: id1 }).waitFor({ timeout: 40000 });
  await shot(F1, '44-friends');
  await shot(F2, '45-friends-mobile');
  const fOverflow = await F2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (fOverflow > 0) throw new Error(`手機版好友頁橫向溢出 ${fOverflow}px`);

  step('挑戰好友：選玩法開房 → 自動邀請；對方在別的頁面也會跳出邀請，按加入就進房');
  await F2.locator('.friend-row', { hasText: id1 }).getByRole('button', { name: '挑戰' }).click();
  await F2.locator('.edit-banner', { hasText: `要挑戰 ${id1}` }).waitFor();
  await F2.locator('.mode-big', { hasText: '幾A幾B' }).click();
  await F2.locator('.edit-banner', { hasText: `要挑戰 ${id1}` }).waitFor();
  await F2.getByRole('button', { name: '開房間' }).click();
  await F2.locator('.toast', { hasText: `已邀請 ${id1}` }).waitFor();
  const fcode = F2.url().split('#/r/')[1];
  // 等待頁的「邀請好友」清單也看得到他
  await F2.locator('.invite-friends .friend-row', { hasText: id1 }).getByRole('button', { name: /邀請/ }).waitFor();
  await F1.goto(`${BASE}#/leaderboard`);
  const toastCard = F1.locator('.invite-toast', { hasText: id2 });
  await toastCard.waitFor({ timeout: 10000 });
  await toastCard.getByText('邀請你玩 幾A幾B').waitFor();
  await shot(F1, '46-invite-toast');
  await toastCard.getByRole('button', { name: '加入' }).click();
  await F1.waitForURL(new RegExp(`#/r/${fcode}$`));
  await F1.getByRole('button', { name: '加入房間' }).click();
  for (const pg of [F1, F2]) await pg.getByRole('heading', { name: /設定你的密碼|幾A幾B/ }).first().waitFor();
  if (await F1.locator('.invite-toast').count()) throw new Error('加入後邀請要消失');

  step('打完（F1 離開）→ 好友頁「對戰紀錄」只列跟這位好友的局');
  await F1.getByRole('button', { name: '離開房間' }).click();
  await F1.getByRole('button', { name: /確定離開/ }).click();
  await F2.getByRole('dialog').getByRole('button', { name: /看/ }).first().waitFor();
  await F2.goto(`${BASE}#/friends`);
  await F2.locator('.friend-row', { hasText: id1 }).getByRole('button', { name: '對戰紀錄' }).click();
  await F2.getByRole('heading', { name: `跟 ${id1} 的對戰紀錄` }).waitFor();
  await F2.locator('a.history-item').first().waitFor();
  if ((await F2.locator('a.history-item').count()) !== 1) throw new Error('只該列出跟這位好友的那一局');
  await shot(F2, '47-head-to-head-mobile');

  step('刪好友：兩邊都不見');
  await F2.goto(`${BASE}#/friends`);
  await F2.locator('.friend-row', { hasText: id1 }).getByRole('button', { name: '刪除' }).click();
  await F2.getByRole('button', { name: `確定刪除 ${id1}？` }).click();
  await F2.getByText('還沒有好友').waitFor();
  await F1.goto(`${BASE}#/friends`);
  await F1.getByText('還沒有好友').waitFor({ timeout: 10000 });
  await F1.context().close();
  await F2.context().close();

  // ---------- 五子棋：桌機 × 手機 ----------
  step('五子棋：「五子棋怎麼玩」有示意圖；開房間，LINE 預覽有自己的圖');
  const gmPage = async (mobile, label) => {
    const ctx = await browser.newContext(
      mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } },
    );
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => console.error(`[${label} pageerror]`, e.message));
    return pg;
  };
  const W1 = await gmPage(false, 'W1');
  await W1.goto(BASE);
  await setNick(W1, '黑白');
  await W1.getByRole('button', { name: /開新房間/ }).click();
  await W1.getByRole('button', { name: '五子棋怎麼玩' }).click();
  await W1.getByRole('heading', { name: '五子棋怎麼玩' }).waitFor();
  await W1.locator('.gm-example .gm-win').waitFor({ state: 'attached' });
  await W1.getByRole('button', { name: '知道了' }).click();
  await W1.locator('.mode-big', { hasText: '五子棋' }).click();
  await W1.getByRole('heading', { name: '五子棋設定' }).waitFor();
  await W1.getByRole('radio', { name: /15 路/ }).check();
  await W1.getByRole('radio', { name: /自由/ }).check();
  await W1.getByRole('button', { name: '開房間' }).click();
  await W1.getByText('等朋友加入').first().waitFor();
  const wcode = W1.url().split('#/r/')[1];
  const wcard = await (await fetch(`${BASE}i/${wcode}`)).text();
  if (!/property="og:title" content="黑白 邀請你玩「五子棋」/.test(wcard)) throw new Error('五子棋的預覽卡片標題不對');
  if (!/og\/gomoku\.png/.test(wcard) || (await fetch(`${BASE}og/gomoku.png`)).status !== 200) throw new Error('五子棋要有自己的預覽圖');

  step('手機的朋友點連結加入 → 兩個人到齊直接開始，先下的人拿黑子');
  const W2 = await gmPage(true, 'W2');
  await W2.goto(`${BASE}i/${wcode}?openExternalBrowser=1`);
  await W2.getByText('黑白找你來玩五子棋').waitFor();
  await W2.locator('.rule-summary', { hasText: '五子棋：15 路棋盤' }).waitFor();
  await W2.getByLabel('先取個暱稱').fill('小棋');
  await W2.getByRole('button', { name: '加入房間' }).click();
  for (const pg of [W1, W2]) await pg.locator('.gm-board').waitFor();
  /** 在 (x, y) 下一顆：桌機點一下；手機點兩下（第一下預覽、第二下確定） */
  const gmPlace = async (pg, x, y) => {
    await pg.locator('.gm-board.is-playable').waitFor({ timeout: 10000 });
    const box = await pg.locator('.gm-board').boundingBox();
    const u = box.width / 16;
    const px = box.x + (1 + x) * u;
    const py = box.y + (1 + y) * u;
    const before = await pg.locator('.gm-board .gm-stone').count();
    if (pg === W2) {
      await pg.touchscreen.tap(px, py);
      await pg.locator('.gm-confirm', { hasText: '下在' }).waitFor();
      await pg.touchscreen.tap(px, py);
    } else await pg.mouse.click(px, py);
    await pg.waitForFunction((n) => document.querySelectorAll('.gm-board .gm-stone').length > n, before);
  };
  const blackName = await W1.locator('.gm-score', { has: W1.locator('.gm-dot.is-black') }).locator('.score-name').innerText();
  const [blackPg, whitePg] = blackName === '黑白' ? [W1, W2] : [W2, W1];
  for (const pg of [W1, W2]) await pg.locator('.gm-dot.is-black').first().waitFor();
  // 黑子連 H 列 4 顆、白子在 3 列亂擺；手機那位第一手先截一張「預下」的圖
  for (let k = 0; k < 4; k++) {
    await gmPlace(blackPg, 5 + k, 7);
    if (k === 0 && whitePg === W2) {
      await whitePg.locator('.gm-board.is-playable').waitFor();
      const box = await W2.locator('.gm-board').boundingBox();
      await W2.touchscreen.tap(box.x + 4 * (box.width / 16), box.y + 3 * (box.width / 16));
      await W2.locator('.gm-confirm').waitFor();
      await shot(W2, '41b-gomoku-pending-mobile');
      await W2.getByRole('button', { name: '取消' }).click();
    }
    await gmPlace(whitePg, 2 + k * 3, 2);
  }
  // 手機那位：點一下只是預覽，還沒下
  if (blackPg === W2) {
    const box = await W2.locator('.gm-board').boundingBox();
    await W2.touchscreen.tap(box.x + 10 * (box.width / 16), box.y + 8 * (box.width / 16));
    await W2.locator('.gm-confirm', { hasText: '下在 K8' }).waitFor();
    if ((await W2.locator('.gm-board .gm-stone').count()) !== 8) throw new Error('手機點一下只能預覽，不能直接下');
    await W2.getByRole('button', { name: '下在 K8' }).click();
  } else {
    await gmPlace(blackPg, 9, 7);
  }

  step('黑子連成五顆：紅線標出來、勝負彈窗；紀錄裡可以一手一手重播');
  await blackPg.getByRole('dialog').getByText('你贏了').waitFor();
  await whitePg.getByRole('dialog').waitFor();
  await blackPg.locator('.gm-board .gm-win').waitFor({ state: 'attached' });
  await shot(W1, '41-gomoku-finished');
  await shot(W2, '41a-gomoku-finished-mobile');

  step('再來一局：換人拿黑子');
  await whitePg.getByRole('dialog').getByRole('button', { name: '再來一局' }).click();
  await blackPg.getByRole('dialog').getByRole('button', { name: /想再來一局，接受/ }).click();
  for (const pg of [W1, W2]) await pg.getByText('第 2 局').waitFor();
  const black2 = await W1.locator('.gm-score', { has: W1.locator('.gm-dot.is-black') }).locator('.score-name').innerText();
  if (black2 === blackName) throw new Error('再來一局要換人拿黑子');
  if (await W1.locator('.gm-board .gm-stone').count()) throw new Error('新的一局棋盤要是空的');

  await W1.getByRole('link', { name: '對戰紀錄' }).click();
  await W1.getByLabel('玩法').selectOption({ label: '五子棋' });
  await W1.locator('a.history-item', { hasText: '五子棋' }).first().click();
  await W1.locator('.replay-count', { hasText: '第 9 / 9 手' }).waitFor();
  await W1.locator('.replay-caption', { hasText: '連成五顆' }).waitFor();
  await W1.getByLabel('在棋子上標出第幾手').check();
  await W1.locator('.gm-replay .gm-no').first().waitFor({ state: 'attached' });
  await W1.getByRole('button', { name: '回到開局' }).click();
  if (await W1.locator('.gm-replay .gm-stone').count()) throw new Error('開局棋盤要是空的');
  await shot(W1, '42-gomoku-record');
  await W1.context().close();
  await W2.context().close();

  step('五子棋跟電腦練習：下一手，電腦會接著下');
  const W3 = await gmPage(false, 'W3');
  await W3.goto(`${BASE}#/new/gomoku`);
  await setNick(W3, '練棋');
  await W3.getByRole('button', { name: '跟電腦練習' }).click();
  await W3.locator('.gm-board').waitFor();
  const firstCount = await W3.locator('.gm-board .gm-stone').count();
  await gmPlace(W3, 3, 3);
  await W3.waitForFunction((n) => document.querySelectorAll('.gm-board .gm-stone').length >= n + 2, firstCount, { timeout: 10000 });
  await W3.context().close();

  step('對戰紀錄沒有 100 局上限：分頁，每頁 15／50／100 筆；新的一局會補進來');
  const ctxH = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const H = await ctxH.newPage();
  await H.goto(`${BASE}#/history`);
  await H.getByRole('heading', { name: '對戰紀錄' }).waitFor();
  // 直接送 120 局練習紀錄（跟練習打完時瀏覽器送的一樣）
  await H.evaluate(async () => {
    const token = sessionStorage.getItem('planehunt.localToken');
    for (let i = 0; i < 120; i++) {
      await fetch('/api/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          entry: { mode: i % 2 ? 'ab' : 'range', result: i % 3 ? 'win' : 'lose', myName: '翻頁', oppName: '電腦（普通）', gameId: `PG${String(i).padStart(4, '0')}`, round: 1, summary: '測試', moves: 3 },
        }),
      });
    }
  });
  await H.reload();
  await H.locator('.pager-range', { hasText: '第 1–15 局，共 120 局' }).waitFor();
  if ((await H.locator('.history-item').count()) !== 15) throw new Error('預設一頁 15 筆');
  if (await H.getByText(/只顯示最近/).count()) throw new Error('不該再有 100 局上限');
  await shot(H, '25-history-pager');
  await H.getByRole('button', { name: '下一頁' }).click();
  await H.locator('.pager-range', { hasText: '第 16–30 局' }).waitFor();
  await H.getByLabel('跳到第幾頁').selectOption('8');
  await H.locator('.pager-range', { hasText: '第 106–120 局' }).waitFor();
  if (!(await H.getByRole('button', { name: '下一頁' }).isDisabled())) throw new Error('最後一頁不能再下一頁');
  await H.locator('.pager-size select').selectOption('100');
  await H.locator('.pager-range', { hasText: '第 1–100 局，共 120 局' }).waitFor();
  if ((await H.locator('.history-item').count()) !== 100) throw new Error('每頁 100 筆');
  // 換玩法：只算那個玩法，回到第 1 頁
  await H.getByLabel('玩法').selectOption({ label: '終極密碼' });
  await H.locator('.pager-range', { hasText: '共 60 局' }).waitFor();
  // 每頁筆數記在這台裝置上；再多一局：只補新的那一局（瀏覽器存著舊的）
  await H.evaluate(async () => {
    const token = sessionStorage.getItem('planehunt.localToken');
    await fetch('/api/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ entry: { mode: 'range', result: 'win', myName: '翻頁', oppName: '電腦（普通）', gameId: 'PGNEW1', round: 1, summary: '最新', moves: 2 } }),
    });
  });
  const histCalls = [];
  H.on('request', (r) => r.url().endsWith('/api/history') && histCalls.push(r.postData() ?? ''));
  await H.reload();
  await H.locator('.pager-range', { hasText: '共 121 局' }).waitFor();
  if (await H.locator('.pager-size select').inputValue() !== '100') throw new Error('每頁筆數要記住');
  if (!histCalls.some((b) => b.includes('since'))) throw new Error('應該只跟伺服器要新的紀錄');
  await ctxH.close();

  step('提示訊息會自動消失');
  await A.waitForTimeout(4600);
  if (await A.locator('.toast').count()) throw new Error('toast 沒有自動消失');

  console.log('\n✓ E2E 全部通過');
} catch (e) {
  console.error('\n✗ E2E 失敗：', e.message);
  let i = 0;
  for (const ctx of browser.contexts()) for (const pg of ctx.pages()) await shot(pg, `fail-${i++}`).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
