// 端對端實測（新版介面）：規則和連線由 play.mjs 測過了，這裡測新版自己的畫面——
// 風格切換、首頁直接選遊戲與輸入房號、下方選單、對局工具列、固定在旁邊的聊天、每一頁手機版不會左右滑動。
import { BASE, setAccountNick, clickCell, cellPoint, myPlanes, openBrowser, setNick, shot, shotAll, step, tapCell, watchErrors } from './helpers.mjs';

const browser = await openBrowser();
const ctxA = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const A = await ctxA.newPage();
const B = await ctxB.newPage();
watchErrors('A', A);
watchErrors('B', B);

/** 等風格換好（樣式要先下載） */
const themeIs = (page, ui) => page.waitForFunction((t) => document.documentElement.dataset.ui === t, ui, { timeout: 8000 });
const dock = (page, name) => page.getByRole('navigation', { name: '主選單' }).getByRole('link', { name });
const tool = (page, name) => page.getByRole('navigation', { name: '對局工具' }).getByRole('button', { name });
const must = (ok, msg) => {
  if (!ok) throw new Error(msg);
};
/** 這一頁不能左右滑動 */
async function fits(page, name) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  must(extra <= 0, `${name}：橫向溢出 ${extra}px`);
}

try {
  step('第一次來就是新版：先取暱稱，首頁直接有十種遊戲');
  await A.goto(BASE);
  await themeIs(A, 'fresh');
  await setNick(A, '阿明');
  must((await A.locator('.hero, .game-tile').count()) === 10, '首頁要有十種遊戲');
  await shot(A, 'n01-home-desktop');

  step('大卡片 → 飛機版設定；返回直接回首頁');
  await A.getByRole('button', { name: /飛機版/ }).click();
  await A.getByRole('heading', { name: '飛機版設定' }).waitFor();
  await A.getByRole('button', { name: '返回' }).click();
  await A.locator('.hero').waitFor();
  await A.getByRole('button', { name: /飛機版/ }).click();
  await A.getByRole('radio', { name: /迷你機/ }).check();
  await A.getByRole('radio', { name: '7×7' }).check();
  await A.getByRole('radio', { name: '2 架' }).check();
  await A.getByRole('button', { name: '開房間' }).click();
  await A.locator('.room-code').waitFor();
  const code = (await A.locator('.room-code').innerText()).replace(/\s/g, '');
  await shot(A, 'n02-waiting');

  step('B（手機）在首頁輸入房號加入；還沒取暱稱會先問');
  await B.goto(BASE);
  await B.getByRole('button', { name: '關閉' }).click();
  await B.getByLabel('房號').fill('AB');
  await B.getByRole('button', { name: '加入' }).click();
  await B.locator('.toast', { hasText: '房號是 6 碼' }).waitFor();
  await B.getByLabel('房號').fill(code.toLowerCase());
  await B.getByRole('button', { name: '加入' }).click();
  await setNick(B, '小華');
  await fits(B, '首頁');
  await B.getByRole('button', { name: '加入' }).click();
  await B.locator('.placement').waitFor();
  must(!(await dock(B, '玩遊戲').isVisible()), '對局中主選單要換成對局工具');

  step('兩邊擺好開戰；手機和電腦都不會左右滑動');
  for (const p of [A, B]) {
    await p.getByRole('button', { name: '隨機擺放' }).click();
    await fits(p, '擺飛機');
    await p.getByRole('button', { name: '擺好了，準備開戰' }).click();
  }
  for (const p of [A, B]) await p.locator('.fbattle').waitFor();
  await fits(A, '對戰');
  await fits(B, '對戰');

  step('電腦：聊天固定在右邊；手機：聊天在下方工具列，有未讀數字');
  must((await tool(A, /聊天/).count()) === 0, '聊天已經固定顯示，工具列不該再有');
  await A.locator('.fbattle-chat').getByRole('button', { name: '我會贏喔！' }).click();
  await B.locator('.chat-bubble', { hasText: '我會贏喔！' }).waitFor();
  await tool(B, '聊天（1 則新訊息）').click();
  await B.getByLabel('自己打字').fill('才怪');
  await B.getByRole('button', { name: '送出' }).click();
  await shot(B, 'n03-chat-mobile');
  await B.getByRole('button', { name: '關閉聊天' }).click();
  await A.locator('.fbattle-chat .chat-msg', { hasText: '才怪' }).waitFor();

  step('工具列的「催他」：輪到對方時才能按，對方會看到');
  const [waiting, playing] = (await A.locator('.banner--mine').count()) ? [B, A] : [A, B];
  must(await tool(playing, /太慢了/).isDisabled(), '輪到自己時不該能催');
  await waiting.waitForTimeout(1200); // 同一個人兩則訊息至少隔一秒
  await tool(waiting, /太慢了/).click();
  await playing.locator('.chat-msg--poke, .chat-bubble--poke').first().waitFor();

  step('標記模式：點格子只做記號；切回開火才會打出去');
  await tool(A, '標記').click();
  await clickCell(A, 0, 6, 6);
  await A.locator('.fbattle-enemy .note-dot').waitFor();
  must((await A.locator('.fbattle-enemy .hit').count()) === 0, '標記模式不該開火');
  await clickCell(A, 0, 6, 6);
  must((await A.locator('.fbattle-enemy .note-dot').count()) === 0, '再點一次要取消記號');
  await tool(A, '開火').click();

  const planesA = await myPlanes(A, code);
  const planesB = await myPlanes(B, code);
  const isHead = (planes, x, y) => planes.some((p) => p.x === x && p.y === y);
  const misses = [];
  for (let i = 0; i < 49 && misses.length < 3; i++) if (!isHead(planesB, i % 7, Math.floor(i / 7))) misses.push({ x: i % 7, y: Math.floor(i / 7) });
  const aMoves = [...misses, ...planesB];
  const bMoves = [];
  for (let i = 48; i >= 0; i--) if (!isHead(planesA, i % 7, Math.floor(i / 7))) bMoves.push({ x: i % 7, y: Math.floor(i / 7) });

  step('輪流開火（手機點兩下），打中機頭有提醒，「標示邊界」可以開關');
  const over = () => A.locator('.banner--win, .banner--lose').count();
  const fire = async (page, tap, m) => {
    const n = await page.locator('.fbattle-enemy .hit').count();
    for (let i = 0; i < (tap === tapCell ? 2 : 1); i++) await tap(page, 0, m.x, m.y);
    await page.waitForFunction((k) => document.querySelectorAll('.fbattle-enemy .hit').length > k, n);
  };
  let checkedEdge = false;
  while (!(await over())) {
    if (await A.locator('.banner--mine').count()) {
      await fire(A, clickCell, aMoves.shift());
      if (!checkedEdge && aMoves.length === 1) {
        checkedEdge = true;
        await A.locator('.headhit-note', { hasText: '這架算找到了' }).waitFor();
        await tool(A, '標示邊界').click();
        must((await tool(A, '標示邊界').getAttribute('aria-pressed')) === 'true', '標示邊界要顯示開著');
        await A.locator('.headhit-note', { hasText: /種可能的方向|位置推出來了/ }).waitFor();
        await shot(A, 'n04-battle-desktop');
        await B.waitForTimeout(400);
        await shot(B, 'n04-battle-mobile');
      }
    } else if (await B.locator('.banner--mine').count()) await fire(B, tapCell, bMoves.shift());
    else await A.waitForTimeout(80);
  }

  step('分出勝負：彈窗、關掉後看得到對手的飛機');
  await A.getByRole('dialog').getByText('你贏了！').waitFor();
  await A.getByRole('dialog').getByText('新獎牌！').waitFor({ timeout: 8000 });
  await shot(A, 'n05-result');
  await B.getByRole('dialog').getByText('這局輸了').waitFor();
  await B.getByRole('dialog').getByRole('button', { name: '看棋盤' }).click();
  await B.getByRole('button', { name: '看結果' }).waitFor();
  const bodyHits = B.locator('.fbattle-enemy .hit--body');
  must((await bodyHits.count()) === (await B.locator('.fbattle-enemy .hit--body.is-on-piece').count()), '飛機畫出來之後，打中的格子要改成黃色圈圈');
  await shot(B, 'n06-lost-mobile');
  await A.getByRole('dialog').getByRole('link', { name: '看全部獎牌' }).click();
  await A.locator('.medal-card.is-earned', { hasText: '初登場勝利' }).waitFor();
  must((await A.locator('.lb-list, .history-empty').count()) === 0, '新版的獎牌頁不該有排行榜');

  step('下方選單：每一頁都到得了，目前的頁面會標出來');
  await A.goto(BASE);
  await A.locator('.player-medals', { hasText: /獎牌 [1-9]/ }).waitFor();
  for (const [name, heading] of [['好友', '好友'], ['對戰紀錄', '對戰紀錄'], ['排行榜', '排行榜'], ['獎牌', '獎牌']]) {
    await dock(A, name).click();
    await A.getByRole('heading', { name: heading, exact: true }).waitFor();
    must((await dock(A, name).getAttribute('aria-current')) === 'page', `${name}：選單沒有標出目前的頁面`);
  }
  await dock(A, '對戰紀錄').click();
  await A.locator('.history-item').first().click();
  await A.locator('.replay-board').first().waitFor();
  await A.locator('.review-card[aria-busy="false"]').waitFor();
  await A.getByLabel(/機頭機率/).check();
  await shot(A, 'n07-record');

  step('手機：每一頁、每個遊戲都不會左右滑動，練習可以開始玩');
  await B.goto(BASE);
  await B.locator('.player-card').waitFor();
  await shot(B, 'n08-home-mobile');
  for (const hash of ['#/new', '#/join', '#/friends', '#/history', '#/leaderboard', '#/leaderboard/games', '#/medals']) {
    await B.goto(BASE + hash);
    await B.waitForTimeout(400);
    await fits(B, hash);
  }
  for (const mode of ['飛機版', '海戰棋', '幾A幾B', '終極密碼', '珠璣妙算', '跳棋', '五子棋']) {
    await B.goto(BASE);
    await B.locator('.hero, .game-tile', { hasText: mode }).click();
    await B.getByRole('heading', { name: `${mode}設定` }).waitFor();
    await fits(B, `${mode}設定`);
    await B.getByRole('button', { name: '跟電腦練習' }).click();
    await B.locator('.room-head').waitFor();
    await fits(B, mode);
    await tool(B, '怎麼玩').click();
    await B.getByRole('heading', { name: `${mode}怎麼玩` }).waitFor();
    await B.getByRole('button', { name: '關閉說明' }).click();
  }

  step('海戰棋跟電腦打幾發');
  await A.goto(BASE);
  await A.locator('.game-tile', { hasText: '海戰棋' }).click();
  await A.getByRole('button', { name: '跟電腦練習' }).click();
  await A.getByRole('button', { name: '隨機擺放' }).click();
  await A.getByRole('button', { name: /擺好了/ }).click();
  await A.locator('.fbattle').waitFor();
  for (let i = 0; i < 4; i++) {
    await A.locator('.banner--mine').waitFor({ timeout: 10000 });
    await fire(A, clickCell, { x: i * 2, y: i * 2 });
  }
  const pt = await cellPoint(A, 0, 9, 0);
  await A.mouse.move(pt.x, pt.y);
  await shot(A, 'n09-ship-desktop');

  step('手機跳棋「自己找跳法」：跳到一半的按鈕不用往下滑就按得到');
  await B.goto(`${BASE}#/new/checkers`);
  await B.getByRole('radio', { name: /2 人/ }).check();
  await B.getByRole('radio', { name: /自己找跳法/ }).check();
  await B.getByRole('button', { name: '跟電腦練習' }).click();
  await B.locator('.banner--mine').waitFor({ timeout: 10000 });
  await B.locator('.ck-cell[data-cell="117"]').tap();
  await B.locator('.ck-cell[data-cell="106"]').tap();
  await B.getByRole('button', { name: '停在這裡' }).waitFor();
  await B.evaluate(() => scrollTo(0, 0));
  const spot = async (sel) => B.locator(sel).evaluate((el) => el.getBoundingClientRect().toJSON());
  const bar = await spot('.ck-chain-actions');
  must(bar.top >= (await spot('.ck-board-wrap')).bottom, '按鈕不能蓋住棋盤');
  must(bar.bottom <= (await spot('.dock--room .is-active .dock-icon')).top, '按鈕不能被工具列蓋住');
  await B.getByRole('button', { name: '退一跳' }).tap();
  must((await B.locator('.ck-chain-actions').count()) === 0, '退回起點後按鈕要收起來');
  await B.locator('.ck-cell[data-cell="106"]').tap();
  await shot(B, 'n09b-checkers-jump');
  await B.getByRole('button', { name: '停在這裡' }).tap();
  await B.locator('.ck-cell[data-cell="106"] .ck-peg').waitFor();

  step('頭貼：登入後上傳照片、裁切，對手看得到；可以換回小動物');
  // 一張左紅右藍的直式照片：裁好的頭貼中間那條線兩邊顏色要不一樣
  const photo = await A.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 1600;
    const g = c.getContext('2d');
    g.fillStyle = '#d02020';
    g.fillRect(0, 0, 450, 1600);
    g.fillStyle = '#2040d0';
    g.fillRect(450, 0, 450, 1600);
    return c.toDataURL('image/png').split(',')[1];
  });
  await A.goto(BASE);
  await A.locator('.player-card').click();
  const mine = A.getByRole('dialog', { name: '我的' });
  await mine.getByText('登入後可以上傳照片').waitFor();
  await mine.getByRole('button', { name: /登入/ }).click();
  await setAccountNick(A, '小隊長');
  await mine.getByRole('button', { name: '上傳照片' }).waitFor();
  const picker = A.getByLabel('選頭貼照片');
  await picker.setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') });
  await mine.getByText('這個檔案打不開').waitFor();
  await picker.setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
  await A.locator('.crop-frame img').waitFor();
  await shot(A, 'n09c-avatar-crop');
  await A.getByRole('button', { name: '用這張' }).click();
  await mine.locator('.me-avatar img').waitFor();
  await mine.getByRole('button', { name: '關閉' }).click();
  await A.locator('.game-tile', { hasText: '五子棋' }).click();
  await A.getByRole('button', { name: '開房間' }).click();
  await A.locator('.room-code').waitFor();
  await B.goto(BASE);
  await B.getByLabel('房號').fill((await A.locator('.room-code').innerText()).replace(/\s/g, ''));
  await B.getByRole('button', { name: /^加入/ }).click();
  const seen = B.locator('.scoreboard .avatar img');
  await seen.waitFor();
  const sides = await seen.evaluate(async (img) => {
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = img.naturalWidth;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const at = (x) => [...g.getImageData(Math.round(x * c.width), c.height / 2, 1, 1).data];
    return { left: at(0.25), right: at(0.75) };
  });
  must(sides.left[0] > 150 && sides.right[2] > 150, `頭貼的內容不對：${JSON.stringify(sides)}`);
  await shot(B, 'n09d-avatar-game');

  step('頭貼：排行榜、好友頁也看得到');
  // 用 API 準備兩個新帳號：互加好友、打滿 3 場才會上榜。
  // 不用 A 的帳號：A 玩過飛機版，會留在排行榜上影響 play.mjs 的檢查
  const api = async (who, action, body = {}) => {
    const res = await fetch(new URL(`api/${action}`, BASE), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${who.token}|${who.email}` },
      body: JSON.stringify(body),
    });
    must(res.ok, `${action} 失敗：${res.status}`);
    return res.json();
  };
  const tag = Date.now().toString(36);
  const [star, pal] = ['star', 'pal'].map((n) => ({ token: `e2e-${n}-${tag}-token`, name: n, email: `${n}.${tag}@gmail.com` }));
  await api(star, 'setNickname', { name: '明星特務' });
  const { friendCode } = await api(pal, 'setNickname', { name: '夥伴特務' });
  const jpeg = await seen.evaluate(async (img) => {
    const bytes = new Uint8Array(await (await fetch(img.src)).arrayBuffer());
    return btoa(String.fromCharCode(...bytes));
  });
  await api(star, 'avatar', { image: jpeg });
  await api(star, 'friendAdd', { code: friendCode });
  await api(pal, 'friendRespond', { uid: (await api(star, 'whoami')).uid, accept: true });
  for (let i = 0; i < 3; i++) {
    const { game } = await api(star, 'create', { name: '明星', settings: { mode: 'ab', digits: 3 } });
    await api(pal, 'join', { gameId: game.id, name: '朋友' });
    await api(pal, 'leave', { gameId: game.id });
  }
  /** 用某個帳號打開手機畫面 */
  const openAs = async (who, path) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript((m) => {
      localStorage.setItem('planehunt.localAccount', JSON.stringify(m));
      // 已經玩過的帳號也要有本機暱稱，從排行榜進設定才不會跳出首次取名視窗。
      localStorage.setItem('planehunt.name', m.name);
    }, who);
    const page = await ctx.newPage();
    watchErrors(who.name, page);
    await page.goto(`${BASE}#${path}`);
    return page;
  };
  const S = await openAs(star, '/leaderboard');
  await S.locator('.lb-row.is-me .avatar img').waitFor();
  must((await S.locator('.lb-row').count()) === (await S.locator('.lb-row .avatar').count()), '排行榜每個人都要有頭像');
  await fits(S, '排行榜');
  await shot(S, 'n09e-avatar-leaderboard');

  step('排行榜的「熱門遊戲」：跟玩家排行分開看，點第一名就去開那種遊戲，按上一頁會回來');
  const tabs = S.locator('.lb-tabs');
  await tabs.getByText('熱門遊戲').click();
  await S.locator('.pop-top').waitFor();
  must((await S.locator('.lb-row, .game-filter, .account-card').count()) === 0, '看熱門遊戲時不要混到玩家排行');
  const plays = (await S.locator('.pop-plays').allInnerTexts()).map((t) => parseInt(t));
  must(plays.length <= 5 && plays.every((n, i) => n > 0 && (!i || plays[i - 1] >= n)), `要從多排到少，最多五個：${plays}`);
  await fits(S, '熱門遊戲');
  await shot(S, 'n09e-popular-games');
  await S.locator('.pop-top').click();
  await S.waitForURL(/#\/new\/[a-z]+$/);
  await S.goBack();
  await S.locator('.pop-top').waitFor();
  await tabs.getByText('玩家').click();
  await S.locator('.lb-row.is-me').waitFor();
  await S.goto(`${BASE}#/friends`);
  const palRow = S.locator('.friend-row', { hasText: '夥伴特務' });
  await palRow.locator('.avatar svg').waitFor();
  must((await palRow.locator('.avatar img').count()) === 0, '沒上傳的朋友要是小動物');
  await S.context().close();
  const P = await openAs(pal, '/friends');
  await P.locator('.friend-row', { hasText: '明星特務' }).locator('.avatar img').waitFor();
  await fits(P, '好友');
  await shot(P, 'n09f-avatar-friends');
  await P.context().close();
  await A.goto(BASE);
  await A.locator('.player-card').click();
  await mine.getByRole('button', { name: '用回動物' }).click();
  await mine.getByRole('button', { name: '上傳照片' }).waitFor();
  must((await A.locator('.avatar img').count()) === 0, '換回小動物後不該還有照片');
  await mine.getByRole('button', { name: '登出' }).click();
  await mine.getByText('登入後可以上傳照片').waitFor();
  await mine.getByRole('button', { name: '關閉' }).click();

  step('換外觀：玩家卡片 → 換外觀 → 換主色，馬上變色，重新整理還記得');
  const openAppearance = async (page) => {
    await page.locator('.player-card').click();
    await page.getByRole('dialog', { name: '我的' }).getByRole('button', { name: '換外觀' }).click();
    return page.getByRole('dialog', { name: '換外觀' });
  };
  const brand = (page) => page.locator('.hero').evaluate((el) => getComputedStyle(el).backgroundColor);
  await B.goto(BASE);
  const first = await brand(B);
  let looks = await openAppearance(B);
  await looks.locator('.accent-swatch').nth(3).click();
  const picked = await brand(B);
  must(picked !== first, '選了主色，畫面要馬上變色');
  await B.waitForTimeout(300);
  await shot(B, 'n10-appearance');
  must((await looks.locator('.accent-swatch').count()) === 24, '要有 24 種配好的顏色');
  const icon = () => B.evaluate(() => [document.querySelector('link[rel="icon"]').href, document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href')].join(' '));
  const pickedIcon = await icon();
  await looks.getByLabel('顏色', { exact: true }).fill('20');
  must((await brand(B)) !== picked, '拉色相也要變色');
  const vivid = await brand(B);
  await looks.getByLabel('鮮豔').fill('0.4');
  must((await brand(B)) !== vivid, '拉鮮豔度也要變色');
  must((await icon()) !== pickedIcon, '網站的圖示要跟著變色');
  must((await looks.getByText('自己調的顏色').count()) === 1, '自己調的沒有名字');
  await looks.locator('.accent-swatch').nth(3).click();
  await B.reload();
  await B.locator('.hero').waitFor();
  must((await brand(B)) === picked, '主色要記在這台裝置');
  must((await icon()) === pickedIcon, '重新整理後圖示還是自己的顏色');
  must((await B.evaluate(async () => (await (await fetch('/api/manifest')).json()).icons[0].src)) === (await B.evaluate(() => document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href').replace('180f', '192'))), '加到手機桌面的圖示要是自己的顏色');

  step('換成經典版：彈窗留著、沒有主色可以選；重新整理還記得，也換得回來');
  looks = await openAppearance(B);
  await looks.locator('.theme-option', { hasText: '經典' }).click();
  await themeIs(B, 'classic');
  await B.locator('.topbar').waitFor();
  must((await looks.locator('.accent-picker').count()) === 0, '經典版沒有主色可以選');
  await looks.getByRole('button', { name: '關閉' }).click();
  await B.reload();
  await B.locator('.topbar').waitFor();
  must((await B.locator('.dock').count()) === 0, '經典版不該有下方選單');
  await B.getByRole('button', { name: '換外觀' }).click();
  await looks.locator('.theme-option', { hasText: '新版' }).click();
  await themeIs(B, 'fresh');
  await looks.locator('.accent-picker').waitFor();

  step('一邊新版、一邊經典版，可以在同一個房間玩');
  await looks.locator('.theme-option', { hasText: '經典' }).click();
  await themeIs(B, 'classic');
  await A.goto(BASE);
  await A.locator('.game-tile', { hasText: '五子棋' }).click();
  await A.getByRole('button', { name: '開房間' }).click();
  await A.locator('.room-code').waitFor();
  const code2 = (await A.locator('.room-code').innerText()).replace(/\s/g, '');
  await B.goto(`${BASE}#/r/${code2}`);
  await B.reload();
  await B.getByRole('button', { name: '加入房間' }).click();
  await A.locator('.scoreboard').waitFor();
  await B.locator('.scoreline').waitFor();

  console.log('\n✓ 新版 E2E 全部通過');
} catch (e) {
  console.error('\n✗ 新版 E2E 失敗：', e.message);
  await shotAll(browser);
  process.exitCode = 1;
} finally {
  await browser.close();
}
