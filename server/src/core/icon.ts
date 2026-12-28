/**
 * 手機桌面的圖示：依照主色現畫成 PNG，還有告訴手機用哪張圖的 manifest。
 * 圖案的設計在 shared/src/icon.ts。這裡只需要畫圓角方塊，所以自己算，不用另外裝影像套件。
 */
import { deflateSync } from 'node:zlib';
import { DEFAULT_ACCENT, ICON_CORNER, ICON_COOKIE, ICON_GRID, accentHex, iconShapes, iconUrl, parseIconFile, parseIconKey, type IconLook, type IconShape } from '@planehunt/shared';
import type { ApiResponse } from './http.js';

/** 這個點在圓角方塊裡佔多少（0～1）；邊緣是中間值，看起來才平滑 */
function coverage(s: Pick<IconShape, 'x' | 'y' | 'w' | 'h' | 'r'>, px: number, py: number, scale: number): number {
  const qx = Math.abs(px - (s.x + s.w / 2)) - s.w / 2 + s.r;
  const qy = Math.abs(py - (s.y + s.h / 2)) - s.h / 2 + s.r;
  const distance = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - s.r;
  return Math.min(Math.max(0.5 - distance * scale, 0), 1);
}

export function drawIcon(look: IconLook, size: number, full: boolean): Buffer {
  const scale = size / ICON_GRID;
  const rgb = new Float32Array(size * size * 3);
  for (const s of iconShapes(look)) {
    const color = [1, 3, 5].map((i) => parseInt(s.fill.slice(i, i + 2), 16));
    const [x0, x1] = [Math.max(0, Math.floor(s.x * scale) - 1), Math.min(size, Math.ceil((s.x + s.w) * scale) + 1)];
    const [y0, y1] = [Math.max(0, Math.floor(s.y * scale) - 1), Math.min(size, Math.ceil((s.y + s.h) * scale) + 1)];
    // 底色填滿整張，邊緣不用平滑（不然最外圈會變暗）
    const whole = s.w >= ICON_GRID && s.h >= ICON_GRID;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const a = whole ? 1 : coverage(s, (x + 0.5) / scale, (y + 0.5) / scale, scale);
        if (!a) continue;
        const at = (y * size + x) * 3;
        for (let i = 0; i < 3; i++) rgb[at + i] += (color[i] - rgb[at + i]) * a;
      }
    }
  }
  const corner = { x: 0, y: 0, w: ICON_GRID, h: ICON_GRID, r: ICON_CORNER };
  const rows = Buffer.alloc(size * (size * 4 + 1)); // 每一列前面有一個位元組：濾波方式，0 是不用
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = y * (size * 4 + 1) + 1 + x * 4;
      const from = (y * size + x) * 3;
      for (let i = 0; i < 3; i++) rows[at + i] = Math.round(rgb[from + i]);
      rows[at + 3] = full ? 255 : Math.round(255 * coverage(corner, (x + 0.5) / scale, (y + 0.5) / scale, scale));
    }
  }
  return png(size, rows);
}

/* ---------- PNG 檔案格式 ---------- */

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (data: Buffer) => (data.reduce((c, byte) => CRC[(c ^ byte) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size: number, rows: Buffer): Buffer {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6, 0, 0, 0], 8); // 每色 8 位元、RGBA
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------- 網址 ---------- */

/** GET /api/icon/<版本>.<顏色>.<大小>.png：同一個網址永遠是同一張圖，可以一直快取 */
export function renderIcon(file: string): ApiResponse {
  const want = parseIconFile(file);
  if (!want) return { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, body: '沒有這個圖示' };
  return {
    status: 200,
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
    body: drawIcon(want.look, want.size, want.full),
  };
}

/**
 * GET /api/manifest：加到手機桌面時，名字和圖示從這裡來。
 * 網址固定不變、顏色看 cookie：網址一變，手機就不會再檢查圖示有沒有更新。
 */
export function renderManifest(cookie: string | undefined): ApiResponse {
  const saved = new RegExp(`(?:^|;\\s*)${ICON_COOKIE}=([\\w-]+)`).exec(cookie ?? '')?.[1];
  const look = parseIconKey(saved ?? '') ?? DEFAULT_ACCENT;
  const color = look === 'classic' ? '#ffffff' : accentHex(look).ground;
  const icon = (size: number, full: boolean) => ({ src: iconUrl(look, size, full), sizes: `${size}x${size}`, type: 'image/png', purpose: full ? 'maskable' : 'any' });
  return {
    status: 200,
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'private, no-cache', Vary: 'Cookie' },
    body: JSON.stringify({
      id: '/',
      name: '絕對機密 Top Secret',
      short_name: '絕對機密',
      lang: 'zh-Hant-TW',
      start_url: '/',
      scope: '/',
      display: 'minimal-ui', // 保留網址列：跟現在加到桌面打開的樣子一樣
      background_color: color,
      theme_color: color,
      icons: [icon(192, false), icon(512, false), icon(192, true), icon(512, true)],
    }),
  };
}
