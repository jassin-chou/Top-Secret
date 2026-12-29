/**
 * 產生分享預覽圖（LINE、Messenger 等 App 的連結卡片用）：web/public/og/*.png，1200×630。
 * 平常不用跑，圖已經放在專案裡；改設計時才需要：
 *   CHROME_PATH=/path/to/chrome node scripts/make-og-images.mjs [只產生某幾張，例如 checkers home]
 * 需要 playwright（npm i -D playwright 或用全域安裝的）。
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tsImport } from 'tsx/esm/api';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'web/public/og');

// 使用網站的圖示和昭源環方體，無須依賴產圖機器的中文字型。
const { accentHex, DEFAULT_ACCENT, iconShapes } = await tsImport('../shared/src/icon.ts', import.meta.url);
const { brand, ground, shade, tile } = accentHex(DEFAULT_ACCENT);
const INK = '#263653';
const RED = '#ef7268';
const GRID = '#c2d4fa';

function planeArt(small = false) {
  const rects = iconShapes(DEFAULT_ACCENT, small).map(({ x, y, w, h, r, fill }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`);
  return `<svg viewBox="0 0 64 64" width="${small ? 66 : 506}" style="border-radius:${small ? 17 : 52}px">${rects.join('')}</svg>`;
}

function shipArt() {
  const sea = Array.from({ length: 49 }, (_, i) =>
    `<rect x="${(i % 7) * 72 + 5}" y="${Math.floor(i / 7) * 72 + 5}" width="63" height="63" rx="18" fill="${tile}"/>`);
  const ship = (x, y, rotation, length) => {
    const w = length * 72;
    const hull = `M24 0H${w - 57}Q${w} 11 ${w} 34Q${w} 57 ${w - 57} 68H24Q0 68 0 44V24Q0 0 24 0`;
    return `<g transform="translate(${x},${y}) rotate(${rotation})">
      <path d="${hull}" fill="${shade}" transform="translate(7 7)"/>
      <path d="${hull}" fill="white"/><rect x="17" y="16" width="${w - 85}" height="36" rx="12" fill="${ground}"/>
      <rect x="28" y="22" width="38" height="24" rx="7" fill="${brand}"/>
      <circle cx="${w - 40}" cy="34" r="10" fill="${brand}"/></g>`;
  };
  return `<svg width="506" viewBox="0 0 504 504">${sea.join('')}${ship(108, 90, 0, 4)}${ship(399, 218, 90, 3)}${ship(101, 291, 0, 2)}</svg>`;
}

function abArt() {
  const digit = '<span class="number">?</span>';
  const row = (g, res) => `<div class="row"><span style="letter-spacing:.25em">${g}</span><b>${res}</b></div>`;
  return `<div class="stack"><div class="row">${digit.repeat(4)}</div>${row('1234', '0A2B')}${row('5207', '2A0B')}${row('5291', '4A0B')}</div>`;
}

function rangeArt() {
  return `<div class="stack"><div class="row" style="font-size:60px">
    <span class="number">35</span>～<span class="number">72</span></div>
    <div style="width:100%;background:${shade};height:16px;border-radius:20px"><div style="width:38%;margin-left:34%;background:#ffcf5c;height:100%;border-radius:20px"></div></div>
    <div class="row">${['20', '80', '34', '73', '?'].map((n) => `<b>${n}</b>`).join('')}</div></div>`;
}

function colorArt() {
  const colors = ['#ef7268', '#ffad67', '#ffcf5c', '#42c9ad', '#4461ae', '#a878d8'];
  const row = (codes, black, white) => `<div class="row">
    ${codes.map((i) => `<i style="background:${colors[i] ?? '#fff'}">${i < 0 ? '?' : ''}</i>`).join('')}
    <div class="keys">${[0, 1, 2, 3].map((j) => `<i style="background:${j < black ? INK : j < black + white ? '#fff' : shade}"></i>`).join('')}</div></div>`;
  return `<div class="stack">${row([-1, -1, -1, -1], 0, 0)}${row([0, 1, 2, 3], 0, 2)}${row([4, 0, 2, 5], 2, 2)}${row([4, 2, 0, 5], 4, 0)}</div>`;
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
    if (r >= 5) return '#fff';
    if (s >= 5) return RED;
    if (q >= 5) return '#66e4c8';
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
      if (moved(c)) fill = '#fff';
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
  const parts = [`<rect x="0" y="0" width="${size}" height="${size}" rx="18" fill="#ffe5b9"/>`];
  for (let i = 0; i < n; i++) {
    const v = pad + i * gap;
    parts.push(`<line x1="${pad}" y1="${v}" x2="${size - pad}" y2="${v}" stroke="#bc9562" stroke-width="2"/>`);
    parts.push(`<line x1="${v}" y1="${pad}" x2="${v}" y2="${size - pad}" stroke="#8a6a35" stroke-width="2"/>`);
  }
  const at = (x, y) => [pad + x * gap, pad + y * gap];
  const black = [[2, 8], [3, 7], [4, 6], [5, 5], [6, 4]];
  const white = [[3, 6], [4, 7], [5, 6], [2, 7], [6, 5]];
  for (const [x, y] of white) {
    const [cx, cy] = at(x, y);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="17" fill="#fff" />`);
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
    `<g transform="rotate(${turn} ${x + 85} ${y + 120})"><rect x="${x}" y="${y}" width="170" height="240" rx="26" fill="${shade}" transform="translate(0 9)"/><rect x="${x}" y="${y}" width="170" height="240" rx="26" fill="#fff"/><text x="${x + 85}" y="${y + 160}" text-anchor="middle" font-size="120" font-weight="900" fill="${color}">7</text></g>`;
  return `<svg width="440" height="380" viewBox="0 0 440 380">${card(28, 76, -13, brand)}${card(242, 76, 13, brand)}${card(135, 48, 0, RED)}</svg>`;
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
    const text = black ? '#fff' : t === '?' ? brand : INK;
    return `<rect x="${x}" y="70" width="80" height="150" rx="16" fill="${black ? INK : '#fff'}" /><text x="${x + 40}" y="166" text-anchor="middle" font-size="58" font-weight="900" fill="${text}">${t}</text>`;
  });
  return `<svg width="460" height="280" viewBox="0 0 460 280">${parts.join('')}<rect x="0" y="228" width="452" height="16" rx="8" fill="#ffcf5c"/></svg>`;
}

function pairsArt() {
  // 兩排牌：翻開的兩張一樣，其他蓋著
  const heart = 'M0 34C-38 10-38-28-14-28-6-28 0-22 0-14 0-22 6-28 14-28 38-28 38 10 0 34z';
  const card = (x, y, up) => {
    const box = `x="${x}" y="${y}" width="102" height="134" rx="18"`;
    if (up) return `<rect ${box} fill="#fff" /><path d="${heart}" transform="translate(${x + 51} ${y + 64})" fill="${RED}"/>`;
    const dots = [28, 51, 74].flatMap((dx) => [36, 67, 98].map((dy) => `<circle cx="${x + dx}" cy="${y + dy}" r="5" fill="#fff" opacity=".35"/>`)).join('');
    return `<rect ${box} fill="${shade}"/>${dots}`;
  };
  const cards = [0, 1, 2, 3, 4, 5].map((i) => card(16 + (i % 3) * 124, 26 + Math.floor(i / 3) * 158, i === 1 || i === 3));
  return `<svg width="400" height="340" viewBox="0 0 400 340">${cards.join('')}</svg>`;
}

const PAGES = {
  plane: { kicker: '朋友邀請你來對戰', title: '尋機頭', sub: '藏好飛機，<br>先找到對方所有機頭就贏', art: planeArt() },
  ship: { kicker: '朋友邀請你來對戰', title: '海戰棋', sub: '藏好艦隊，<br>先擊沉對方整支艦隊就贏', art: shipArt() },
  ab: { kicker: '朋友邀請你來對戰', title: '幾A幾B', sub: '設一組密碼，<br>先猜中對方的數字就贏', art: abArt() },
  range: { kicker: '朋友邀請你來對戰', title: '終極密碼', sub: '範圍越縮越小，<br>誰喊中密碼誰就輸', art: rangeArt() },
  color: { kicker: '朋友邀請你來對戰', title: '珠璣妙算', sub: '藏好一排彩色珠子，<br>先猜中就贏', art: colorArt() },
  checkers: { kicker: '朋友邀請你來下棋', title: '跳棋', sub: '2～3 人輪流跳，先把棋子全部<br>移到對面角落就贏', art: checkersArt() },
  gomoku: { kicker: '朋友邀請你來下棋', title: '五子棋', sub: '輪流下黑白子，先把五顆<br>連成一直線就贏', art: gomokuArt() },
  trio: { kicker: '朋友邀請你來玩牌', title: '三重奏', sub: '2～6 人一起玩，靠記憶湊齊<br>三張一樣的就收下', art: trioArt() },
  davinci: { kicker: '朋友邀請你來對戰', title: '達文西密碼', size: 98, sub: '輪流猜對手蓋著的數字，<br>最後還有秘密的人就贏', art: davinciArt() },
  pairs: { kicker: '朋友邀請你來玩牌', title: '對對碰', sub: '2～6 人輪流翻牌，靠記性<br>收到最多對的人贏', art: pairsArt() },
  home: { kicker: '跟朋友線上對戰', title: '絕對機密', sub: '藏好你的機密，<br>看誰先破解對方', art: planeArt() },
};

function html(p) {
  return `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8">
  <link rel="stylesheet" href="500.css"><link rel="stylesheet" href="800.css"><style>
    *{box-sizing:border-box;margin:0}
    body{width:1200px;height:630px;font-family:'Chiron GoRound TC',sans-serif;font-weight:800;background:${ground};color:${INK};display:flex;align-items:center;justify-content:space-between;padding:0 62px 0 76px}
    .copy{width:542px}
    header{display:flex;align-items:center;gap:16px;font-size:35px;letter-spacing:.02em}
    header span{color:${shade};font-size:31px}
    .kicker{display:inline-block;margin:59px 0 15px;background:white;color:${shade};padding:8px 22px;border-radius:99px;font-size:29px}
    h1{font-size:${p.size ?? 119}px;line-height:1.18;white-space:nowrap;letter-spacing:.02em}
    p{margin-top:24px;font-size:36px;line-height:1.4;font-weight:500;text-wrap:balance}
    .art{display:grid;place-items:center;width:506px;height:506px;border-radius:52px;overflow:hidden;background:${brand};box-shadow:0 12px ${shade};margin-bottom:12px;color:white}
    .stack{display:grid;gap:28px;justify-items:center}
    .row{display:flex;align-items:center;gap:16px;font-size:39px}
    .number{display:grid;place-items:center;background:white;color:${brand};box-shadow:0 8px ${shade};padding:0 21px;min-width:88px;height:120px;border-radius:21px;font-size:78px}
    .row b{background:${shade};padding:4px 15px 7px;border-radius:24px;font-size:32px}
    .row:last-child b:last-child{background:#ffcf5c;color:${INK}}
    i{display:grid;place-items:center;border-radius:50%;width:68px;height:68px;box-shadow:inset 0 -7px #22365b29;font-style:normal;color:${brand}}
    .keys{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-left:16px}
    .keys i{width:21px;height:21px;box-shadow:none}
  </style></head><body>
    <div class="copy"><header>${planeArt(true)}${p.title === '絕對機密' ? '' : '絕對機密'}<span>Top Secret</span></header>
      <div class="kicker">${p.kicker}</div><h1>${p.title}</h1><p>${p.sub}</p></div>
    <div class="art">${p.art}</div>
  </body></html>`;
}

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const font = dirname(fileURLToPath(import.meta.resolve('@fontsource/chiron-goround-tc/800.css')));
  // 只從 node_modules 讀取字型，讓瀏覽器依 unicode-range 選擇所需字集。
  await page.route('https://preview.test/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return path === '/' ? route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }) : route.fulfill({ path: join(font, path) });
  });
  await page.goto('https://preview.test/');
  const only = process.argv.slice(2);
  for (const [name, p] of Object.entries(PAGES)) {
    if (only.length && !only.includes(name)) continue;
    await page.setContent(html(p));
    await page.evaluate(() => document.fonts.ready);
    if (await page.evaluate(() => document.body.scrollWidth > 1200 || document.body.scrollHeight > 630 || document.querySelector('h1').scrollWidth > 542)) {
      throw new Error(`${name} 預覽圖超出範圍`);
    }
    await page.screenshot({ path: join(outDir, `${name}.png`) });
    console.log('✓', `web/public/og/${name}.png`);
  }
} finally {
  await browser.close();
}
