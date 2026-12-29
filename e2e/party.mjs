// 端對端實測（三重奏、達文西密碼、對對碰）：線上房間加電腦、按開始、輪流玩到結束、有人離開、重播；手機上的按鈕不用往下滑。
// UI=classic node e2e/party.mjs 可以改測經典版
import { BASE, openBrowser, setNick, shot, shotAll, step, watchErrors } from './helpers.mjs';

const ui = process.env.UI ?? 'fresh';
const browser = await openBrowser(ui);
const ctxA = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const ctxB = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
const A = await ctxA.newPage();
const B = await ctxB.newPage();
watchErrors('A', A);
watchErrors('B', B);
const must = (ok, msg) => {
  if (!ok) throw new Error(msg);
};
async function fits(page, name) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  must(extra <= 0, `${name}：橫向溢出 ${extra}px`);
}
/** 這個分頁現在看到的房間資料（從伺服器拿） */
const view = (page, gameId) =>
  page.evaluate(async (id) => {
    const token = sessionStorage.getItem('planehunt.localToken');
    const r = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ gameId: id }),
    });
    return r.json();
  }, gameId);
/** 按鈕現在就看得到、點得到（不用捲動，也沒被蓋住） */
async function reachable(page, locator, name) {
  await page.evaluate(() => scrollTo(0, 0));
  const box = await locator.boundingBox();
  const h = page.viewportSize().height;
  must(box && box.y >= 0 && box.y + box.height <= h, `${name}：要往下滑才按得到（${Math.round(box?.y ?? -1)}）`);
  const top = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return el.contains(hit) || el === hit;
  });
  must(top, `${name}：被別的東西蓋住了`);
}

/** 開一間房，B 加入，電腦照 bots 加 */
async function openRoom(mode, bots) {
  await A.goto(`${BASE}#/new/${mode}`);
  await A.getByRole('button', { name: '開房間' }).click();
  await A.locator('.room-code').waitFor();
  const code = (await A.locator('.room-code').innerText()).replace(/\s/g, '');
  must(await A.getByRole('button', { name: '至少要 2 位才能開始' }).isDisabled(), '只有一個人不能開始');
  for (const lv of bots) {
    await A.locator('.add-bot').getByText(lv, { exact: true }).click();
    const n = await A.locator('.seat-list li.is-filled').count();
    await A.getByRole('button', { name: '加電腦' }).click();
    await A.waitForFunction((k) => document.querySelectorAll('.seat-list li.is-filled').length === k, n + 1);
  }
  await B.goto(`${BASE}#/r/${code}`);
  await B.getByRole('button', { name: '加入房間' }).click();
  await B.getByText('按開始').waitFor();
  must((await B.locator('.add-bot').count()) === 0, '只有房主可以加電腦');
  await A.getByRole('button', { name: `${bots.length + 2} 個人開始玩` }).waitFor();
  return code;
}

/** 輪到誰就讓誰動，直到分出勝負 */
async function playOut(turn, limitMs) {
  const end = Date.now() + limitMs;
  while (Date.now() < end) {
    if (await A.locator('.banner--win, .banner--lose').count()) return;
    for (const p of [A, B]) if (await p.locator('.banner--mine').count()) await turn(p).catch((e) => must(/Timeout|detached|intercepts/.test(e.message), e.message));
    await A.waitForTimeout(150);
  }
  throw new Error('一直沒有分出勝負');
}
const quick = { timeout: 1500 };
const some = async (locator) => locator.nth(Math.floor(Math.random() * (await locator.count())));

try {
  step(`（${ui}）兩個人先取暱稱`);
  for (const [p, name] of [[A, '阿明'], [B, '小華']]) {
    await p.goto(BASE);
    const dlg = p.getByRole('dialog', { name: /暱稱/ });
    await dlg.waitFor({ timeout: 1500 }).catch(() => p.getByRole('button', { name: /暱稱|名字/ }).first().click());
    await setNick(p, name);
  }

  step('三重奏：房主加三台電腦、移除一台，朋友加入後按開始');
  const t = await openRoom('trio', ['普通', '困難', '困難']);
  await shot(A, `p01-${ui}-trio-waiting`);
  await fits(B, '等待頁');
  await A.locator('.seat-list li', { hasText: '電腦 A' }).getByRole('button', { name: '移除' }).click();
  await reachable(A, A.getByRole('button', { name: '4 個人開始玩' }), '開始');
  await A.getByRole('button', { name: '4 個人開始玩' }).click();
  for (const p of [A, B]) await p.locator('.tr-battle').waitFor();
  const seen = await view(B, t);
  must(!JSON.stringify(seen.game).includes('cards') && seen.me.cards.length === 7, '只能看到自己的手牌');
  must((await B.locator('.tr-mycard').count()) === 7, '手牌要有 7 張');

  step('三重奏：輪流翻牌到有人贏；手機上每張能翻的牌都不用往下滑');
  let checked = false;
  await playOut(async (p) => {
    const spots = p.locator('.tr-spot:not(:disabled), .tr-end:not(:disabled), .tr-mycard:not(:disabled)');
    await spots.first().waitFor(quick);
    if (p === B && !checked) {
      checked = true;
      for (const s of [p.locator('.tr-mycard:not(:disabled)').last(), p.locator('.tr-spot:not(:disabled)').last(), p.locator('.tr-end:not(:disabled)').last()])
        await reachable(p, s, '翻牌');
      await fits(p, '三重奏');
      await shot(p, `p02-${ui}-trio-mobile`);
      const back = p.getByRole('button', { name: '上一步' });
      if (await back.isEnabled()) {
        // 往回看的時候不能翻牌；按「輪到你了」回來
        await back.click();
        await p.locator('.banner--past').waitFor();
        must((await spots.count()) === 0, '往回看時不能翻牌');
        await fits(p, '三重奏往回看');
        await p.getByRole('button', { name: '輪到你了' }).click();
        await spots.first().waitFor(quick);
      }
    }
    await (await some(spots)).click(quick);
  }, 240_000);
  await A.locator('dialog.result[open]').waitFor();
  await shot(A, `p03-${ui}-trio-result`);
  await B.locator('dialog.result[open]').getByRole('button', { name: '看牌' }).click();
  await B.locator('.tr-seat .tr-rest').first().waitFor();
  await shot(B, `p04-${ui}-trio-end-mobile`);

  step('三重奏：每回合都記成一格，可以一步一步往回看');
  const { turns, table } = (await view(B, t)).game.trio;
  must((await B.locator('.trail-step').count()) === turns.length, '每一回合都要有一格');
  await reachable(B, B.getByRole('button', { name: '上一步' }), '上一步');
  for (let i = 0; i < turns.length; i++) await B.getByRole('button', { name: '上一步' }).click();
  await B.locator('.banner--past', { hasText: '第 1 輪' }).waitFor();
  must(!(await B.getByRole('button', { name: '上一步' }).isEnabled()), '第一回合不能再往前');
  must((await B.locator('.tr-spot.is-gone').count()) === 0 && (await B.locator('.tr-spot').count()) === table.length, '第一回合桌上的牌都還在');
  must((await B.locator('.is-open').count()) >= 1, '那回合翻的牌要標出來');
  await shot(B, `p04b-${ui}-trio-lookback-mobile`);
  await B.getByRole('button', { name: '下一步' }).click();
  await B.locator('.trail-step').nth(1).and(B.locator('.is-at')).waitFor();
  await B.getByRole('button', { name: '回到現在' }).click();
  await B.locator('.banner--past').waitFor({ state: 'detached' });

  step('三重奏：小華離開後，阿明還是可以跟電腦再來一局');
  await B.getByRole('button', { name: '回首頁' }).first().click();
  await A.locator('dialog.result[open]').getByRole('button', { name: '再來一局' }).click();
  await A.locator('dialog.result[open]').waitFor({ state: 'detached' });
  must((await A.locator('.tr-seat').count()) === 2, '再來一局只剩兩台電腦');

  step('對戰紀錄：三重奏可以一回合一回合重播');
  await A.goto(`${BASE}#/history/${t}-1`);
  await A.locator('.party-replay').waitFor();
  await A.getByRole('button', { name: '回到開局' }).click();
  await A.getByText('開局：每個人的手牌').waitFor();
  await A.getByRole('button', { name: '下一步' }).click();
  must((await A.locator('.party-replay .tr-card.is-on').count()) >= 2, '這回合翻的牌要標出來');
  await shot(A, `p05-${ui}-trio-replay`);

  step('達文西密碼：兩個人加一台電腦，選好黑白牌就開始');
  const d = await openRoom('davinci', ['困難']);
  await A.getByRole('button', { name: '3 個人開始玩' }).click();
  for (const p of [A, B]) await p.locator('.dv-setup').waitFor();
  await B.locator('.dv-counts').getByText('3', { exact: true }).click();
  await reachable(B, B.getByRole('button', { name: '拿 3 黑 1 白' }), '拿牌');
  await B.getByRole('button', { name: '拿 3 黑 1 白' }).click();
  await B.getByText(/等阿明\s*選牌/).waitFor();
  await A.getByRole('button', { name: /拿 2 黑 2 白/ }).click();
  for (const p of [A, B]) await p.locator('.dv-battle').waitFor();
  const dv = await view(B, d);
  const rows = Object.values(dv.game.davinci.rows).flat();
  must(rows.length === 12 && rows.every((x) => x.v === null || dv.game.davinci.log.length), '蓋著的數字不能出現在公開資料');

  step('達文西密碼：拿牌、猜數字、停手，玩到有人贏');
  let padChecked = false;
  await playOut(async (p) => {
    const draw = p.locator('.dv-draw-btn:not(:disabled)');
    const slot = p.locator('.dv-slot:not(:disabled)');
    const own = p.locator('.dv-mine .dv-pick.is-choice:not(:disabled)');
    const stop = p.getByRole('button', { name: /^停手/ });
    if (await draw.count()) return (await some(draw)).click(quick);
    if (await slot.count()) return slot.first().click(quick);
    if (await own.count()) return own.first().click(quick);
    if ((await stop.count()) && Math.random() < 0.5) return stop.click(quick);
    await (await some(p.locator('.dv-others .dv-pick:not(:disabled)'))).click(quick);
    const keys = p.locator('.dv-key:not(:disabled)');
    await keys.first().waitFor(quick);
    await (await some(keys)).click(quick);
    const go = p.getByRole('button', { name: /^猜是/ });
    if (p === B && !padChecked) {
      padChecked = true;
      await reachable(p, go, '猜');
      await fits(p, '達文西密碼');
      await shot(p, `p06-${ui}-davinci-mobile`);
    }
    await go.click(quick);
  }, 420_000);
  await A.locator('dialog.result[open]').waitFor();
  await A.locator('dialog.result[open]').getByRole('button', { name: '看牌' }).click();
  must((await A.locator('.dv-others .dv-tile.is-hidden').count()) === 0, '結束後要全部攤開');
  await shot(A, `p07-${ui}-davinci-end`);

  step('達文西密碼：往回看，當時還蓋著的牌要蓋回去');
  await A.locator('.trail-step').first().click();
  await A.locator('.banner--past', { hasText: '第 1 輪' }).waitFor();
  must((await A.locator('.dv-others .dv-tile.is-hidden').count()) >= 5, '第一回合大部分的牌還蓋著');
  await shot(A, `p07b-${ui}-davinci-lookback`);
  await A.locator('.trail-step').first().click();
  await A.locator('.banner--past').waitFor({ state: 'detached' });
  await B.goto(`${BASE}#/history/${d}-1`);
  await B.locator('.party-replay').waitFor();
  for (let i = 0; i < 3; i++) await B.getByRole('button', { name: '上一步' }).click();
  await fits(B, '重播');
  await shot(B, `p08-${ui}-davinci-replay-mobile`);

  step('對對碰：選撲克牌、藍色牌背、12 張，兩個人加一台電腦');
  await A.goto(`${BASE}#/new/pairs`);
  const pickDeck = async (p, group, name) => {
    await p.getByRole('button', { name: '選牌庫', exact: true }).click();
    await p.locator('.pr-groups').getByText(group, { exact: true }).click();
    await p.locator('.pr-deck').filter({ hasText: new RegExp(`${name}$`) }).click();
    await p.locator('.modal--decks[open]').waitFor({ state: 'hidden' });
  };
  await pickDeck(A, '牌和符號', '撲克牌');
  must((await A.getByText('圖案的顏色').count()) === 0, '撲克牌固定紅黑兩色');
  await A.getByText('52 張', { exact: true }).click();
  await pickDeck(A, '圖案', '動物');
  must(await A.getByRole('radio', { name: /^36 張/ }).isChecked(), '動物最多 36 張');
  await A.locator('.pr-matches .chip-option', { hasText: '圖配影子' }).click();
  must(await A.getByRole('radio', { name: /^30 張/ }).isChecked(), '影子太像的不用，最多 30 張');

  step('對對碰：四十種牌庫都打得開，每張樣本牌都有東西');
  await A.getByRole('button', { name: '選牌庫', exact: true }).click();
  let decks = 0;
  for (const group of ['圖案', '牌和符號', '題庫']) {
    await A.locator('.pr-groups').getByText(group, { exact: true }).click();
    await A.waitForTimeout(150);
    decks += await A.locator('.pr-deck').count();
    must((await A.locator('.pr-deck .pr-front:empty').count()) === 0, `${group}有空白的牌`);
    await shot(A, `p09-${ui}-pairs-${group}`);
  }
  must(decks === 40, `要有四十種牌庫，現在 ${decks} 種`);
  await A.locator('.modal--decks').getByRole('button', { name: '關閉' }).click();

  await pickDeck(A, '牌和符號', '撲克牌');
  await A.getByText('12 張', { exact: true }).click();
  await A.getByRole('radio', { name: '藍', exact: true }).check({ force: true });
  await shot(A, `p09-${ui}-pairs-setup`);
  const c = await openRoom('pairs', ['簡單']);
  await A.getByRole('button', { name: '3 個人開始玩' }).click();
  for (const p of [A, B]) await p.locator('.pr-table').waitFor();
  step('對對碰：轉向、重整、縮短視窗都只改牌的大小');
  const columns = () => B.locator('.pr-table').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  const initial = await columns();
  await B.setViewportSize({ width: 800, height: 390 });
  await B.reload();
  await B.locator('.pr-table').waitFor();
  for (const height of [390, 650, 800]) {
    await B.setViewportSize({ width: height === 390 ? 800 : 390, height });
    await B.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    must(await columns() === initial, '同一局每排的張數不能變');
    const table = await B.locator('.pr-table').boundingBox();
    must(table.y + table.height <= height, `牌桌超出畫面 ${table.y + table.height - height}px`);
  }
  const hidden = await view(B, c);
  must(hidden.game.pairs.table.length === 12 && !JSON.stringify(hidden).includes('"v"'), '看不到蓋著的牌');
  must(hidden.game.settings.back === 'blue' && hidden.game.settings.face === 'poker', '設定要跟選的一樣');

  step('對對碰：翻牌、收下、換人，玩到收完；手機上整張桌子不用往下滑');
  let pairsChecked = false;
  await playOut(async (p) => {
    const cards = p.locator('.pr-card:not(:disabled)');
    await cards.first().waitFor(quick);
    if (p === B && !pairsChecked) {
      pairsChecked = true;
      await reachable(p, cards.last(), '最後一張牌');
      await reachable(p, cards.first(), '第一張牌');
      await fits(p, '對對碰');
      await shot(p, `p10-${ui}-pairs-mobile`);
      await cards.first().click(quick);
      await p.locator('.pr-card.is-open .pr-poker').waitFor(quick);
      return;
    }
    await (await some(cards)).click(quick);
  }, 420_000);
  await A.locator('dialog.result[open]').getByRole('button', { name: '看大家收的牌' }).click();
  must((await A.locator('.pr-collections .pr-mini').count()) === 6, '六對都要列出來');
  await shot(A, `p11-${ui}-pairs-end`);
  await B.goto(`${BASE}#/history/${c}-1`);
  await B.locator('.pr-replay').waitFor();
  await B.getByRole('button', { name: '回到開局' }).click();
  must((await B.locator('.pr-replay .pr-mini').count()) === 12, '開局要有 12 張牌');
  await B.getByRole('button', { name: '下一步' }).click();
  must((await B.locator('.pr-replay .is-hit, .pr-replay .is-miss').count()) === 2, '翻的兩張要標出來');
  await fits(B, '對對碰重播');
  await shot(B, `p12-${ui}-pairs-replay-mobile`);

  step('對對碰題庫：跟電腦玩一局成語接龍，收下的一對寫成一句');
  await B.goto(`${BASE}#/new/pairs`);
  await pickDeck(B, '題庫', '成語接龍');
  await B.getByText('12 張', { exact: true }).click();
  await B.locator('.chip-option', { hasText: '1 台' }).click();
  await fits(B, '對對碰設定');
  await B.getByRole('button', { name: '跟電腦練習' }).click();
  for (let n = 0; n < 400 && !(await B.locator('dialog.result[open]').count()); n++) {
    const free = B.locator('.pr-card:not(:disabled)');
    if (await free.count()) await free.nth(Math.floor(Math.random() * (await free.count()))).click(quick).catch(() => {});
    else await B.waitForTimeout(150);
  }
  await B.locator('dialog.result[open]').getByRole('button', { name: '看大家收的牌' }).click();
  const said = await B.locator('.pr-answer-pair').allInnerTexts();
  must(said.length === 6 && said.every((s) => s.length === 4), `要列出六句成語：${said}`);
  await shot(B, `p13-${ui}-pairs-idiom-end-mobile`);

  step('跟電腦練習：三台電腦，達文西密碼加「－」');
  await B.goto(`${BASE}#/new/davinci`);
  await B.getByText(/加黑白各一張/).click();
  await B.locator('.chip-option', { hasText: '3 台' }).click();
  await B.getByRole('button', { name: '跟電腦練習' }).click();
  await B.getByRole('button', { name: /拿 \d 黑/ }).click();
  for (let i = 0; i < 2; i++) if (await B.locator('.dv-slot').count()) await B.locator('.dv-slot').first().click();
  if (await B.getByRole('button', { name: '就這樣' }).count()) await B.getByRole('button', { name: '就這樣' }).click();
  await B.locator('.dv-battle').waitFor();
  must((await B.locator('.dv-seat').count()) === 3, '要有三台電腦');
  await B.locator('.banner--mine').waitFor({ timeout: 90_000 });

  console.log(`全部通過（${ui}）`);
} catch (e) {
  await shotAll(browser);
  console.error('失敗：', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
