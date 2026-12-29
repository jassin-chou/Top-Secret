import assert from 'node:assert/strict';
import { BASE, openBrowser, setAccountNick, shot } from './helpers.mjs';

const browser = await openBrowser();
try {
  const login = async (ui, width) => {
    const ctx = await browser.newContext({ viewport: { width, height: 844 } });
    await ctx.addInitScript((theme) => {
      localStorage.setItem('planehunt.ui', theme);
      localStorage.setItem('planehunt.name', '房間暱稱');
    }, ui);
    const page = await ctx.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(BASE + '#/friends');
    await page.getByRole('button', { name: '用 Google 登入' }).first().click();
    await page.locator('#account-nickname').waitFor();
    await page.locator('dialog[open]').last().evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await shot(page, 'nickname-' + ui);
    await page.locator('#account-nickname').fill('abc@abc.com');
    await page.getByRole('button', { name: '儲存暱稱' }).click();
    await page.locator('.account-nickname .field-error').waitFor();
    await setAccountNick(page, '同名玩家');
    await page.locator('.account-name-row strong', { hasText: '同名玩家' }).waitFor();
    await shot(page, 'friends-' + ui);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    return page;
  };
  const a = await login('fresh', 375);
  const b = await login('classic', 1200);
  const code = await a.locator('.my-id-value').innerText();
  await a.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copiedCode = text; } } });
  });
  await a.getByRole('button', { name: '複製好友碼' }).click();
  assert.equal(await a.evaluate(() => window.copiedCode), code);
  assert.match(code, /^#[A-HJ-NP-Z2-9]{6}$/);
  assert.notEqual(code, await b.locator('.my-id-value').innerText());
  await b.getByLabel('加好友').fill(code.slice(1).toLowerCase());
  await b.getByRole('button', { name: '送出申請' }).click();
  await a.getByRole('button', { name: '接受', exact: true }).click();
  await b.locator('.friend-row.is-online .friend-name', { hasText: '同名玩家' }).waitFor();
  await a.goto(BASE + '#/leaderboard');
  await a.getByRole('button', { name: '修改帳號暱稱' }).click();
  await setAccountNick(a, '換了名字');
  await b.locator('.friend-row .friend-name', { hasText: '換了名字' }).waitFor();
  await a.goto(BASE + '#/friends');
  await a.reload();
  await a.locator('.account-name-row strong', { hasText: '換了名字' }).waitFor();
  assert.equal(await a.locator('.my-id-value').innerText(), code);
  assert.equal(await a.evaluate(() => localStorage.getItem('planehunt.name')), '房間暱稱');
  assert.equal(await a.locator('#account-nickname').count(), 0);
  console.log('PASS: account nicknames, friend codes, duplicate names, renaming, persistence, room names');
} finally {
  await browser.close();
}
