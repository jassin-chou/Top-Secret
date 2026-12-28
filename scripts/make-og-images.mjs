/**
 * 產生分享預覽圖（LINE、Messenger 等 App 的連結卡片用）：web/public/og/*.png，1200×630。
 * 平常不用跑，圖已經放在專案裡；改設計時才需要：
 *   CHROME_PATH=/path/to/chrome node scripts/make-og-images.mjs [只產生某幾張，例如 checkers home]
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

function rangeArt() {
  const bound = (n) => `<span style="display:inline-grid;place-items:center;min-width:150px;height:130px;padding:0 18px;border:4px solid ${INK};border-radius:20px;background:#fff;font-size:84px;font-weight:700;color:${INK}">${n}</span>`;
  const call = (n, cls) =>
    `<span style="padding:6px 18px;border-radius:999px;font-size:34px;${cls === 'safe' ? `background:${INK};color:#fff` : `border:3px dashed ${GRID};color:#7d89a8`}">${n}</span>`;
  return `<div style="display:grid;gap:30px;justify-items:center">
    <div style="display:flex;align-items:center;gap:22px">${bound(35)}<span style="font-size:72px;color:${INK_DEEP}">～</span>${bound(72)}</div>
    <div style="display:flex;gap:14px">${call('20', 'safe')}${call('80', 'safe')}${call('34', 'safe')}${call('73', 'safe')}${call('?', 'next')}</div>
    <div style="font-size:34px;color:${RED};font-weight:700">喊中密碼的人就輸了！</div>
  </div>`;
}

// 跟網站的珠子同一組顏色（shared/src/code.ts 的 PEG_COLORS）
const PEG = ['#cf2338', '#d8742c', '#ecc94b', '#1d8a4e', '#4a78cf', '#6f52a8'];
function colorArt() {
  const peg = (c, size = 64) => `<span style="width:${size}px;height:${size}px;border-radius:50%;background:${c};box-shadow:inset 0 0 0 3px rgba(24,46,112,.22)"></span>`;
  const keys = (black, white) =>
    `<span style="display:grid;grid-template-columns:repeat(2,22px);gap:6px">${[...Array(black)].map(() => `<span style="width:22px;height:22px;border-radius:50%;background:${INK_DEEP}"></span>`).join('')}${[...Array(white)].map(() => `<span style="width:22px;height:22px;border-radius:50%;background:#fff;border:3px solid ${INK_DEEP};box-sizing:border-box"></span>`).join('')}${[...Array(4 - black - white)].map(() => `<span style="width:22px;height:22px;border-radius:50%;background:${GRID}"></span>`).join('')}</span>`;
  const row = (codes, b, w) => `<div style="display:flex;align-items:center;gap:16px">${codes.map((i) => peg(PEG[i])).join('')}<span style="width:20px"></span>${keys(b, w)}</div>`;
  const hidden = `<div style="display:flex;align-items:center;gap:16px">${[0, 1, 2, 3].map(() => `<span style="display:inline-grid;place-items:center;width:64px;height:64px;box-sizing:border-box;border-radius:50%;background:${PAPER};border:4px solid ${INK};color:${INK};font-size:34px;font-weight:700">?</span>`).join('')}</div>`;
  return `<div style="display:grid;gap:18px">${hidden}<div style="height:2px;background:${GRID}"></div>${row([0, 1, 2, 3], 0, 2)}${row([4, 0, 2, 5], 2, 2)}${row([4, 2, 0, 5], 4, 0)}</div>`;
}

// 跳棋：六角星棋盤（121 個洞），三個人各從一個角落出發
function checkersArt() {
  const cells = [];
  for (let r = -8; r <= 8; r++)
    for (let q = -8; q <= 8; q++) {
      const s = -q - r;
      if ((q >= -4 && r >= -4 && s >= -4) || (q <= 4 && r <= 4 && s <= 4)) cells.push({ q, r, s });
    }
  const gap = 25;
  const color = ({ q, r, s }) => {
    // 下方（藍）往上跳、左上（紅）、右上（綠）各一組棋子
    if (r >= 5) return INK;
    if (s >= 5) return RED;
    if (q >= 5) return '#1d8a4e';
    return null;
  };
  // 藍色有一顆已經跳到中間
  const moved = (c) => c.q === -1 && c.r === 2;
  const dots = cells
    .map((c) => {
      const x = (c.q + c.r / 2) * gap;
      const y = ((c.r * Math.sqrt(3)) / 2) * gap;
      let fill = color(c);
      if (c.q === -2 && c.r === 5) fill = null;
      if (moved(c)) fill = INK;
      return fill
        ? `<circle cx="${x}" cy="${y}" r="10" fill="${fill}"/>`
        : `<circle cx="${x}" cy="${y}" r="4.5" fill="${GRID}"/>`;
    })
    .join('');
  const half = 9 * gap;
  return `<svg width="460" height="460" viewBox="${-half} ${-half} ${half * 2} ${half * 2}">${dots}</svg>`;
}

function gomokuArt() {
  // 11 路的一角：黑子斜著連成五顆，白子沒擋住
  const n = 11;
  const gap = 40;
  const pad = 30;
  const size = (n - 1) * gap + pad * 2;
  const parts = [`<rect x="0" y="0" width="${size}" height="${size}" rx="18" fill="#f2dfb4" stroke="#c9a660" stroke-width="3"/>`];
  for (let i = 0; i < n; i++) {
    const v = pad + i * gap;
    parts.push(`<line x1="${pad}" y1="${v}" x2="${size - pad}" y2="${v}" stroke="#8a6a35" stroke-width="2"/>`);
    parts.push(`<line x1="${v}" y1="${pad}" x2="${v}" y2="${size - pad}" stroke="#8a6a35" stroke-width="2"/>`);
  }
  const at = (x, y) => [pad + x * gap, pad + y * gap];
  const black = [[2, 8], [3, 7], [4, 6], [5, 5], [6, 4]];
  const white = [[3, 6], [4, 7], [5, 6], [2, 7], [6, 5]];
  for (const [x, y] of white) {
    const [cx, cy] = at(x, y);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="17" fill="#fff" stroke="#6b6f7a" stroke-width="2.5"/>`);
  }
  for (const [x, y] of black) {
    const [cx, cy] = at(x, y);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="17" fill="#1d1f26"/>`);
  }
  const [x1, y1] = at(2, 8);
  const [x2, y2] = at(6, 4);
  parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${RED}" stroke-width="7" stroke-linecap="round" opacity="0.85"/>`);
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${parts.join('')}</svg>`;
}

function trioArt() {
  // 三張 7：中間那張在最上面
  const card = (x, y, turn, color) =>
    `<g transform="rotate(${turn} ${x + 85} ${y + 120})"><rect x="${x}" y="${y}" width="170" height="240" rx="26" fill="#fff" stroke="${color}" stroke-width="7"/><text x="${x + 85}" y="${y + 160}" text-anchor="middle" font-size="120" font-weight="900" fill="${color}">7</text></g>`;
  return `<svg width="440" height="380" viewBox="0 0 440 380">${card(28, 76, -13, INK)}${card(242, 76, 13, INK)}${card(135, 48, 0, RED)}</svg>`;
}

function davinciArt() {
  // 一排立起來的黑白牌，有兩張還蓋著
  const tiles = [
    ['1', 1],
    ['?', 0],
    ['6', 1],
    ['?', 0],
    ['11', 1],
  ];
  const parts = tiles.map(([t, black], i) => {
    const x = 6 + i * 90;
    const text = black ? '#fff' : t === '?' ? RED : INK;
    return `<rect x="${x}" y="70" width="80" height="150" rx="16" fill="${black ? '#1d2431' : '#fff'}" stroke="#1d2431" stroke-width="5"/><text x="${x + 40}" y="166" text-anchor="middle" font-size="58" font-weight="900" fill="${text}">${t}</text>`;
  });
  return `<svg width="460" height="280" viewBox="0 0 460 280">${parts.join('')}<rect x="0" y="228" width="452" height="16" rx="8" fill="#c9a660"/></svg>`;
}

function pairsArt() {
  // 兩排牌：翻開的兩張一樣，其他蓋著
  const heart = 'M0 34C-38 10-38-28-14-28-6-28 0-22 0-14 0-22 6-28 14-28 38-28 38 10 0 34z';
  const card = (x, y, up) => {
    const box = `x="${x}" y="${y}" width="102" height="134" rx="18"`;
    if (up) return `<rect ${box} fill="#fff" stroke="${RED}" stroke-width="7"/><path d="${heart}" transform="translate(${x + 51} ${y + 64})" fill="${RED}"/>`;
    const dots = [28, 51, 74].flatMap((dx) => [36, 67, 98].map((dy) => `<circle cx="${x + dx}" cy="${y + dy}" r="5" fill="#fff" opacity=".35"/>`)).join('');
    return `<rect ${box} fill="${INK}"/>${dots}`;
  };
  const cards = [0, 1, 2, 3, 4, 5].map((i) => card(16 + (i % 3) * 124, 26 + Math.floor(i / 3) * 158, i === 1 || i === 3));
  return `<svg width="400" height="340" viewBox="0 0 400 340">${cards.join('')}</svg>`;
}

function homeArt() {
  const chip = (t) => `<span style="padding:4px 22px;border:3px solid ${INK};border-radius:999px;font-size:27px;color:${INK};background:#fff">${t}</span>`;
  const games = ['尋機頭', '海戰棋', '幾A幾B', '終極密碼', '珠璣妙算', '跳棋', '五子棋', '三重奏', '達文西密碼', '對對碰'];
  return `<div style="display:flex;flex-wrap:wrap;gap:12px;width:400px">${games.map(chip).join('')}</div>`;
}

const PAGES = {
  plane: { kicker: '朋友邀請你來對戰', title: '尋機頭', sub: '藏好飛機，先找到對方所有機頭就贏', art: planeArt() },
  ship: { kicker: '朋友邀請你來對戰', title: '海戰棋', sub: '藏好艦隊，先擊沉對方整支艦隊就贏', art: shipArt() },
  ab: { kicker: '朋友邀請你來對戰', title: '幾A幾B', sub: '設一組密碼，先猜中對方的數字就贏', art: abArt() },
  range: { kicker: '朋友邀請你來對戰', title: '終極密碼', sub: '範圍越縮越小，誰喊中密碼誰就輸', art: rangeArt() },
  color: { kicker: '朋友邀請你來對戰', title: '珠璣妙算', sub: '藏好一排彩色珠子，先猜中就贏', art: colorArt() },
  checkers: { kicker: '朋友邀請你來下棋', title: '跳棋', sub: '2～3 人輪流跳，先把棋子全部<br>移到對面角落就贏', art: checkersArt() },
  gomoku: { kicker: '朋友邀請你來下棋', title: '五子棋', sub: '輪流下黑白子，先把五顆<br>連成一直線就贏', art: gomokuArt() },
  trio: { kicker: '朋友邀請你來玩牌', title: '三重奏', sub: '2～6 人一起玩，靠記憶湊齊<br>三張一樣的就收下', art: trioArt() },
  davinci: { kicker: '朋友邀請你來對戰', title: '達文西密碼', size: 104, sub: '2～4 人輪流猜別人蓋著的數字，<br>最後還有秘密的人就贏', art: davinciArt() },
  pairs: { kicker: '朋友邀請你來玩牌', title: '對對碰', sub: '2～6 人輪流翻牌，靠記性<br>收到最多對的人贏', art: pairsArt() },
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
    <div class="main"><div class="text"><span class="kicker">${p.kicker}</span><h1${p.size ? ` style="font-size:${p.size}px"` : ''}>${p.title}</h1><p class="sub">${p.sub}</p></div><div>${p.art}</div></div>
  </body></html>`;
}

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
// 可以只產生指定的幾張：node scripts/make-og-images.mjs checkers home
const only = process.argv.slice(2);
for (const [name, p] of Object.entries(PAGES)) {
  if (only.length && !only.includes(name)) continue;
  await page.setContent(html(p));
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  console.log('✓', `web/public/og/${name}.png`);
}
await browser.close();
