/**
 * 產生分享預覽圖（LINE、Messenger 等 App 的連結卡片用）：web/public/og/*.png，1200×630。
 * 平常不用跑，圖已經放在專案裡；改設計時才需要：
 *   CHROME_PATH=/path/to/chrome node scripts/make-og-images.mjs
 * 需要 playwright（npm i -D playwright 或用全域安裝的）。
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'web/public/og');

const INK = '#223f94';
const INK_DEEP = '#182e70';
const RED = '#cf2338';
const GRID = '#c9d3ea';
const PAPER = '#f6f9f4';

const LOGO = `<svg viewBox="0 0 5 4" width="64" height="52"><path d="M2 0h1v1h2v1H3v1h1v1H1V3h1V2H0V1h2z" fill="#ffffff"/><circle cx="2.5" cy="0.5" r="0.42" fill="${RED}"/></svg>`;

/** 方格棋盤：cells 是 { x, y, kind } */
function board(n, cells, cellSize = 54) {
  const size = n * cellSize;
  const parts = [];
  for (let i = 0; i <= n; i++) {
    parts.push(`<line x1="${i * cellSize}" y1="0" x2="${i * cellSize}" y2="${size}" stroke="${GRID}" stroke-width="2"/>`);
    parts.push(`<line x1="0" y1="${i * cellSize}" x2="${size}" y2="${i * cellSize}" stroke="${GRID}" stroke-width="2"/>`);
  }
  for (const c of cells) {
    const x = c.x * cellSize;
    const y = c.y * cellSize;
    const cx = x + cellSize / 2;
    const cy = y + cellSize / 2;
    if (c.kind === 'piece') parts.push(`<rect x="${x + 3}" y="${y + 3}" width="${cellSize - 6}" height="${cellSize - 6}" rx="6" fill="${INK}" opacity="0.9"/>`);
    if (c.kind === 'head') {
      parts.push(`<rect x="${x + 3}" y="${y + 3}" width="${cellSize - 6}" height="${cellSize - 6}" rx="6" fill="${INK}" opacity="0.9"/>`);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${cellSize * 0.3}" fill="${RED}"/>`);
    }
    if (c.kind === 'miss') parts.push(`<circle cx="${cx}" cy="${cy}" r="6" fill="#9aa6c4"/>`);
    if (c.kind === 'hit')
      parts.push(
        `<path d="M${x + 14} ${y + 14}L${x + cellSize - 14} ${y + cellSize - 14}M${x + cellSize - 14} ${y + 14}L${x + 14} ${y + cellSize - 14}" stroke="${RED}" stroke-width="6" stroke-linecap="round"/>`,
      );
    if (c.kind === 'ring') parts.push(`<circle cx="${cx}" cy="${cy}" r="${cellSize * 0.36}" fill="none" stroke="${RED}" stroke-width="5"/>`);
  }
  return `<svg width="${size}" height="${size}" viewBox="-2 -2 ${size + 4} ${size + 4}">${parts.join('')}</svg>`;
}

function planeArt() {
  // 經典飛機（機頭朝上），機頭被打中；旁邊幾發打空、一發打中機身
  const rows = ['..H..', '#####', '..#..', '.###.'];
  const cells = [];
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === 'H') cells.push({ x: x + 1, y: y + 1, kind: 'head' });
    if (ch === '#') cells.push({ x: x + 1, y: y + 1, kind: 'piece' });
  }));
  cells.push({ x: 3, y: 1, kind: 'ring' }, { x: 1, y: 2, kind: 'hit' }, { x: 6, y: 0, kind: 'miss' }, { x: 0, y: 5, kind: 'miss' }, { x: 5, y: 6, kind: 'miss' }, { x: 6, y: 4, kind: 'miss' });
  return board(7, cells);
}

function shipArt() {
  const cells = [];
  const ship = (x, y, len, dir) => {
    for (let i = 0; i < len; i++) cells.push({ x: dir === 'h' ? x + i : x, y: dir === 'h' ? y : y + i, kind: 'piece' });
  };
  ship(1, 1, 4, 'h');
  ship(5, 3, 3, 'v');
  ship(1, 4, 2, 'v');
  cells.push({ x: 2, y: 1, kind: 'hit' }, { x: 3, y: 1, kind: 'hit' }, { x: 5, y: 4, kind: 'hit' }, { x: 0, y: 0, kind: 'miss' }, { x: 3, y: 5, kind: 'miss' }, { x: 6, y: 1, kind: 'miss' });
  return board(7, cells);
}

function abArt() {
  const digit = (d) =>
    `<span style="display:inline-grid;place-items:center;width:92px;height:116px;border:4px solid ${INK};border-radius:16px;font-size:72px;font-weight:700;color:${INK};background:#fff;font-family:'Noto Sans CJK TC',sans-serif">${d}</span>`;
  const row = (g, res) =>
    `<div style="display:flex;align-items:center;gap:18px;font-size:34px;color:${INK_DEEP}"><span style="letter-spacing:.2em;font-size:40px">${g}</span><span style="padding:4px 16px;border-radius:999px;background:${res === '4A0B' ? RED : INK};color:#fff">${res}</span></div>`;
  return `<div style="display:grid;gap:26px;justify-items:center">
    <div style="display:flex;gap:14px">${['?', '?', '?', '?'].map(digit).join('')}</div>
    <div style="display:grid;gap:12px">${row('1234', '1A1B')}${row('5207', '2A0B')}${row('5291', '4A0B')}</div>
  </div>`;
}

function homeArt() {
  const chip = (t) => `<span style="padding:12px 28px;border:3px solid ${INK};border-radius:999px;font-size:38px;color:${INK};background:#fff">${t}</span>`;
  return `<div style="display:grid;gap:22px;justify-items:start">${chip('尋機頭（飛機版）')}${chip('海戰棋')}${chip('幾A幾B')}</div>`;
}

const PAGES = {
  plane: { kicker: '朋友邀請你來對戰', title: '尋機頭', sub: '藏好飛機，先找到對方所有機頭就贏', art: planeArt() },
  ship: { kicker: '朋友邀請你來對戰', title: '海戰棋', sub: '藏好艦隊，先擊沉對方整支艦隊就贏', art: shipArt() },
  ab: { kicker: '朋友邀請你來對戰', title: '幾A幾B', sub: '設一組密碼，先猜中對方的數字就贏', art: abArt() },
  home: { kicker: '跟朋友線上對戰', title: '絕對機密', sub: '藏好你的機密，看誰先破解對方', art: homeArt() },
};

function html(p) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}
    body{width:1200px;height:630px;font-family:'Noto Sans CJK TC','Noto Sans TC',sans-serif;background:${PAPER};color:${INK};overflow:hidden}
    .band{height:118px;background:${INK};display:flex;align-items:center;gap:22px;padding:0 64px;color:#fff}
    .band b{font-size:44px;font-weight:700;letter-spacing:.08em}
    .band span{font-size:30px;opacity:.8;letter-spacing:.04em}
    .main{display:flex;align-items:center;justify-content:space-between;height:512px;padding:0 64px}
    .text{display:grid;gap:18px;max-width:600px}
    .kicker{justify-self:start;padding:8px 22px;border-radius:999px;background:${RED};color:#fff;font-size:30px}
    h1{font-size:128px;line-height:1.05;color:${INK};font-weight:900;letter-spacing:.04em}
    .sub{font-size:36px;line-height:1.45;color:${INK_DEEP}}
    .stamp{position:absolute;right:46px;top:24px;transform:rotate(-8deg);border:5px solid ${RED};color:${RED};padding:4px 18px;font-size:34px;font-weight:900;letter-spacing:.1em;border-radius:10px;background:transparent}
  </style></head><body>
    <div class="band">${LOGO}<b>絕對機密</b><span>Top Secret</span></div>
    <div class="stamp">TOP SECRET</div>
    <div class="main"><div class="text"><span class="kicker">${p.kicker}</span><h1>${p.title}</h1><p class="sub">${p.sub}</p></div><div>${p.art}</div></div>
  </body></html>`;
}

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [name, p] of Object.entries(PAGES)) {
  await page.setContent(html(p));
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  console.log('✓', `web/public/og/${name}.png`);
}
await browser.close();
