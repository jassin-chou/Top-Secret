// 端對端實測（手機）：版本紀錄、十個遊戲的「怎麼玩」圖解每一步都點得動；現在要按的按鈕不用往下滑；分享連結。兩種外觀都跑一次。
import { BASE, cellPoint, openBrowser, readLessons, setNick, shot, shotAll, step, watchErrors } from './helpers.mjs';
import { fileURLToPath } from 'node:url';

const must = (ok, msg) => {
  if (!ok) throw new Error(msg);
};
const SIZES = { fresh: { width: 390, height: 664 }, classic: { width: 375, height: 640 } };

for (const ui of ['fresh', 'classic']) {
  const browser = await openBrowser(ui);
  const ctx = await browser.newContext({ viewport: SIZES[ui], hasTouch: true, isMobile: true });
  // 測試用的瀏覽器沒有分享選單：假裝有，記下分享了什麼
  await ctx.addInitScript(() => {
    navigator.share = async (data) => {
      window.shared = data;
    };
  });
  const P = await ctx.newPage();
  watchErrors(ui, P);
  const fits = async (name) => {
    const extra = await P.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    must(extra <= 0, `${name}：橫向溢出 ${extra}px`);
  };
  /** 整個按鈕都在畫面裡，而且沒有被別的東西蓋住 */
  const onScreen = async (btn, name) => {
    await btn.waitFor();
    const ok = await btn.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth && el.contains(top);
    });
    must(ok, `${name}：要不用滑動就按得到`);
  };

  try {
    step(`【${ui}】先取名字`);
    await P.goto(BASE);
    await setNick(P, '阿明');

    step(`【${ui}】版本號點開看得到歷次更新，關掉會回到原本的地方`);
    if (ui === 'fresh') await P.locator('.player-card').click();
    await P.getByRole('button', { name: /^版本 \d/ }).click();
    const versions = P.getByRole('dialog', { name: '版本紀錄' });
    must((await versions.locator('.version-list > li').count()) > 10, '要列出歷次更新');
    must((await versions.locator('.version-now').count()) === 1, '要標出目前版本');
    await shot(P, `h-${ui}-version`);
    await versions.getByRole('button', { name: '關閉' }).click();
    await versions.waitFor({ state: 'hidden' });
    if (ui === 'fresh') await P.getByRole('dialog', { name: '我的' }).getByRole('button', { name: '關閉' }).click();

    const lesson = P.locator('.lesson');
    const say = P.locator('.lesson-say');
    const button = (name) => lesson.getByRole('button', { name, exact: typeof name === 'string' });
    const says = (text) => lesson.locator('.lesson-say', { hasText: text }).waitFor({ timeout: 5000 });
    const tap = async (x, y) => {
      const pt = await cellPoint(P, 0, x, y);
      await P.touchscreen.tap(pt.x, pt.y);
    };
    /** 一格一格點，直到出現這句話 */
    const sweep = async (text) => {
      for (let i = 0; i < 36; i++) {
        if ((await say.innerText()).includes(text)) return;
        await tap(i % 6, Math.floor(i / 6));
      }
      await says(text);
    };

    /** 每個遊戲、每一步要做的事 */
    const PLAY = {
      plane: [
        async () => {
          await tap(0, 5);
          await says('超出格子');
          await tap(2, 1);
          await button('轉向').click();
        },
        () => sweep('找到機頭'),
        async () => {
          must((await lesson.locator('.board text').count()) > 12, '要標出可能是機頭的格子');
        },
      ],
      ship: [
        async () => {
          await tap(2, 3);
          await says('太近了');
          await tap(2, 5);
          await says('可以');
        },
        () => sweep('擊沉'),
      ],
      ab: [
        async () => {
          const before = await say.innerText();
          for (let i = 0; i < 9 && (await say.innerText()) === before; i++) await lesson.locator('.lesson-cell').nth(1).click();
          must((await say.innerText()) !== before, '換了數字，幾A幾B 要跟著變');
        },
        () => button('猜').click(),
      ],
      range: [
        async () => {
          await button('10').click();
          await lesson.locator('.lesson-say', { hasText: /換你|輸|贏/ }).waitFor();
        },
        async () => {
          await lesson.locator('.lesson-slider').fill('10');
          await says('對手最危險');
        },
      ],
      color: [() => lesson.locator('.lesson-cell').nth(3).click(), () => button('猜').click()],
      checkers: [
        () => lesson.locator('.ck-cell.is-target').last().click(),
        async () => {
          await says('能去 6 個洞');
          await button('超級跳').click();
          await says('能去 10 個洞');
        },
        async () => {
          await lesson.locator('.ck-cell.is-target').first().click();
        },
      ],
      gomoku: [() => lesson.locator('.gm-board').click(), async () => {}],
      trio: [
        async () => {
          const table = lesson.locator('.lesson-table .lesson-card');
          await table.nth(0).click();
          await table.nth(1).click();
          await says('不一樣');
          await P.waitForTimeout(1600);
          await table.nth(0).click();
          await table.nth(3).click();
          await button('你最小').click();
          await says('收下');
        },
        () => button('問最大').click(),
        async () => {
          await button('進階規則').click();
          await lesson.locator('.lesson-chip', { hasText: /^3$/ }).click();
          await lesson.locator('.lesson-chip', { hasText: /^10$/ }).click();
          await says('贏了');
        },
      ],
      davinci: [
        async () => {
          await button('拿一張').click();
          await says('黑的在左邊');
          await button('拿「－」').click();
          await lesson.locator('.dv-slot').first().click();
        },
        async () => {
          await button(/^猜 3，機率 50%/).click();
          await says('機率又變了');
          await button(/^猜 5，機率 100%/).click();
          await says('猜中了');
        },
        async () => {
          await button('拿牌').click();
          await button('假設猜中').click();
          await button('繼續猜').click();
          await button('假設猜錯').click();
          await says('攤開');
        },
      ],
      pairs: [
        async () => {
          // 一張一張記下來，直到收完四對
          const cards = lesson.locator('.lesson-pairs > *');
          for (let i = 0; i < 60 && !(await say.innerText()).includes('全部收完'); i++) {
            const free = lesson.locator('.pr-card:not(:disabled)');
            if (await free.count()) await free.nth(Math.floor(Math.random() * (await free.count()))).click({ timeout: 500 }).catch(() => {});
            else await P.waitForTimeout(150);
          }
          must((await cards.count()) === 8, '要有八個位置');
        },
        async () => {
          await button('撲克牌').click();
          const picks = lesson.locator('.lesson-pick');
          await picks.nth(0).click();
          await picks.nth(1).click();
          await says('同樣是紅色或黑色');
          await picks.nth(0).click();
          await picks.nth(2).click();
          await says('就是一對');
        },
        async () => {
          await button(/^小明收下一對/).click();
          await button(/^你收下一對/).click();
          await says('先收到的小明領先');
          await button(/^你收下一對/).click();
          await says('你收最多');
        },
      ],
    };

    for (const [mode, plays] of Object.entries(PLAY)) {
      step(`【${ui}】${mode}：圖解每一步都能動手玩`);
      await P.goto(`${BASE}#/new/${mode}`);
      await P.locator('.create').waitFor();
      await onScreen(P.getByRole('button', { name: '開房間' }), `${mode} 開房間`);
      await P.getByRole('button', { name: '怎麼玩' }).click();
      const total = await readLessons(P, async (n) => {
        await P.waitForTimeout(150);
        await fits(`${mode} 第 ${n} 步`);
        await onScreen(P.locator('.lesson-foot .btn').last(), `${mode} 第 ${n} 步的「下一步」`);
        must(await lesson.locator('svg, .lesson-number, .lesson-split, .lesson-card, .lesson-chip, .dv-tile, .lesson-cell, .pr-card, .pr-mini').count(), `${mode} 第 ${n} 步要有圖`);
        await plays[n - 1]();
        await P.screenshot({ path: fileURLToPath(new URL(`./screens/h-${ui}-${mode}-${n}.png`, import.meta.url)) });
      });
      must(total === plays.length, `${mode} 應該有 ${plays.length} 步，實際 ${total} 步`);
    }

    step(`【${ui}】說明裡看得到完整的文字規則`);
    await P.getByRole('button', { name: '怎麼玩' }).click();
    await P.getByText('看完整的文字規則').click();
    must(await P.locator('.lesson-rules li').first().isVisible(), '要看得到文字規則');
    await P.getByRole('button', { name: '關閉說明' }).click();

    step(`【${ui}】擺飛機、擺船：轉向、隨機、送出都浮在畫面下面`);
    for (const mode of ['plane', 'ship']) {
      await P.goto(`${BASE}#/new/${mode}`);
      await P.getByRole('button', { name: '跟電腦練習' }).click();
      await P.locator('.placement').waitFor();
      must((await P.evaluate(() => scrollY)) === 0, '換頁要回到最上面');
      const random = P.getByRole('button', { name: '隨機擺放' });
      await onScreen(random, `${mode} 隨機擺放`);
      await onScreen(P.getByRole('button', { name: mode === 'plane' ? '轉向' : /改成/ }), `${mode} 轉向`);
      await random.click();
      const ready = P.getByRole('button', { name: /擺好了/ });
      await onScreen(ready, `${mode} 送出`);
      await fits(`${mode} 擺放`);
      const over = await P.locator('.float-bar').evaluate((bar) => {
        const box = bar.getBoundingClientRect();
        return [...bar.children].filter((x) => x.getBoundingClientRect().right > box.right || x.scrollWidth > x.clientWidth).map((x) => x.innerText);
      });
      must(!over.length, `${mode}：按鈕超出浮動列 ${over}`);
      await shot(P, `h-${ui}-${mode}-place`);
      await ready.click();
      await P.locator('.placement').waitFor({ state: 'detached' });
    }

    step(`【${ui}】開房間：手機直接「傳給朋友」`);
    await P.goto(`${BASE}#/new/ab`);
    await P.getByRole('button', { name: '開房間' }).click();
    const send = P.getByRole('button', { name: '傳給朋友' });
    await onScreen(send, '傳給朋友');
    await send.tap();
    const shared = await P.evaluate(() => window.shared);
    must(/\/i\/[A-Z0-9]{6}/.test(shared?.url ?? '') && shared.text.includes('幾A幾B'), `分享的內容不對：${JSON.stringify(shared)}`);
    await fits('等朋友加入');
    await shot(P, `h-${ui}-share`);
  } catch (e) {
    console.error(`\n✗ 手機 E2E（${ui}）失敗：`, e.message);
    await shotAll(browser);
    process.exitCode = 1;
  }
  await browser.close();
  if (process.exitCode) break;
}
if (!process.exitCode) console.log('\n✓ 手機 E2E 全部通過');
