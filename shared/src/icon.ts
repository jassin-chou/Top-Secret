/**
 * 網站的圖示（瀏覽器分頁、手機桌面），以及新版主色的計算。
 *
 * 圖示只有一份設計（一堆圓角方塊），兩個地方都用它：
 *   - 瀏覽器：iconSvg() 做成 SVG，換主色時馬上換掉分頁上的圖示
 *   - 後端：server/src/core/icon.ts 畫成 PNG（手機桌面的圖示不收 SVG）
 */

/** 新版的主色：色相 0～359，彩度 1 是正常、越小越灰。亮度固定，由 tokens.css 決定 */
export interface Accent {
  hue: number;
  chroma: number;
}

export const DEFAULT_ACCENT: Accent = { hue: 265, chroma: 1.15 };
export const CHROMA_RANGE = { min: 0.1, max: 1.7 } as const;

/** 圖示要用哪種樣子：經典版固定一種，新版跟著主色 */
export type IconLook = Accent | 'classic';

/** 圖示的代號：'classic'，或「色相-彩度百分比」例如 265-115；放進網址和 cookie 用 */
export const iconKey = (look: IconLook) => (look === 'classic' ? look : `${Math.round(look.hue)}-${Math.round(look.chroma * 100)}`);

export function parseIconKey(key: string): IconLook | null {
  if (key === 'classic') return key;
  const m = /^(\d{1,3})-(\d{1,3})$/.exec(key);
  if (!m) return null;
  const [hue, chroma] = [Number(m[1]), Number(m[2]) / 100];
  return hue < 360 && chroma >= CHROMA_RANGE.min && chroma <= CHROMA_RANGE.max ? { hue, chroma } : null;
}

/** 記住圖示樣子的 cookie：手機加到桌面時，瀏覽器會去拿 /api/manifest，後端靠它知道要給哪個顏色 */
export const ICON_COOKIE = 'planehunt_icon';
/** 圖示重新設計時加一，瀏覽器才不會用到舊圖 */
const ICON_VERSION = 1;

/** 圖示 PNG 的網址。full：整張塗滿（iPhone、Android 會自己裁形狀）；否則四個角是圓的 */
export const iconUrl = (look: IconLook, size: number, full = false) => `/api/icon/${ICON_VERSION}.${iconKey(look)}.${size}${full ? 'f' : ''}.png`;

export const ICON_SIZES = [180, 192, 512] as const;
export function parseIconFile(file: string): { look: IconLook; size: number; full: boolean } | null {
  const m = /^\d+\.([\w-]+)\.(\d{3})(f?)\.png$/.exec(file);
  const look = m && parseIconKey(m[1]);
  const size = Number(m?.[2]);
  return m && look && (ICON_SIZES as readonly number[]).includes(size) ? { look, size, full: m[3] === 'f' } : null;
}

/* ---------- 顏色 ---------- */

function oklchToLinear(l: number, c: number, hue: number): number[] {
  const rad = (hue * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
}

/** 螢幕顯示得出來的最大彩度（不超過 c） */
function fitChroma(l: number, c: number, hue: number): number {
  let chroma = c;
  while (chroma > 0 && oklchToLinear(l, chroma, hue).some((v) => v < -0.001 || v > 1.001)) chroma -= 0.001;
  return Math.max(chroma, 0);
}

/** 這個色相太鮮豔時螢幕顯示不出來，會變成別的亮度、字就不清楚了：減到顯示得出來為止 */
export const fitAccent = ({ hue, chroma }: Accent): Accent => ({ hue, chroma: Math.min(chroma, fitChroma(0.65, 0.114 * chroma, hue) / 0.114) });

/** OKLCH 轉成 #rrggbb */
export const oklchHex = (l: number, c: number, hue: number) =>
  `#${oklchToLinear(l, fitChroma(l, c, hue), hue)
    .map((v) => {
      const x = Math.min(Math.max(v, 0), 1);
      return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;

/** 圖示會用到的主色，亮度跟 tokens.css 的 --brand、--brand-shade、--ground 一樣（格子比首頁的淡一點，縮小才不會花） */
export const accentHex = ({ hue, chroma }: Accent) => ({
  brand: oklchHex(0.65, 0.114 * chroma, hue),
  tile: oklchHex(0.688, 0.114 * chroma, hue),
  shade: oklchHex(0.505, 0.088 * chroma, hue),
  ground: oklchHex(0.94, 0.02 * chroma, hue),
});

/* ---------- 圖案 ---------- */

/** 圓角方塊；圓形就是圓角等於一半 */
export interface IconShape {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  fill: string;
}
/** 圖示畫在 64×64 的格子裡 */
export const ICON_GRID = 64;

const box = (x: number, y: number, w: number, h: number, r: number, fill: string): IconShape => ({ x, y, w, h, r, fill });

/** 新版：跟首頁大卡片一樣，白色圓角飛機停在主色的格子上。small 給瀏覽器分頁：不畫格子、飛機大一點 */
function freshShapes(accent: Accent, small: boolean): IconShape[] {
  const { brand, tile, shade } = accentHex(accent);
  const cell = small ? 11 : 9.8; // 一格多大；飛機是 5×4 格。9.8 以內不會被手機的圓形外框切到
  const [left, top] = [(ICON_GRID - cell * 5) / 2, (ICON_GRID - cell * 4) / 2];
  const at = (cx: number, cy: number, w: number, h: number, r: number, fill: string, down = 0) => box(left + cx * cell, top + cy * cell + down, w * cell, h * cell, r * cell, fill);
  const plane = (fill: string, down: number) => [at(2, 0, 1, 4, 0.3, fill, down), at(0, 1, 5, 1, 0.3, fill, down), at(1, 3, 3, 1, 0.3, fill, down)];
  const tiles = small ? [] : [-1, 0, 1, 2, 3, 4].flatMap((cy) => [-1, 0, 1, 2, 3, 4, 5].map((cx) => at(cx + 0.06, cy + 0.06, 0.88, 0.88, 0.26, tile)));
  return [
    box(0, 0, ICON_GRID, ICON_GRID, 0, brand),
    ...tiles,
    ...plane(shade, 1.3),
    ...plane('#ffffff', 0),
    at(2.25, 0.27, 0.5, 0.42, 0.17, brand),
    at(0.5, 1.38, 0.24, 0.24, 0.12, brand),
    at(4.26, 1.38, 0.24, 0.24, 0.12, brand),
  ];
}

/** 經典版：白紙上的藍墨水飛機，紅色機頭 */
function classicShapes(): IconShape[] {
  const cell = 9.6;
  const [left, top] = [(ICON_GRID - cell * 5) / 2, (ICON_GRID - cell * 4) / 2];
  const at = (cx: number, cy: number, w: number, h: number, r: number, fill: string) => box(left + cx * cell, top + cy * cell, w * cell, h * cell, r * cell, fill);
  return [box(0, 0, ICON_GRID, ICON_GRID, 0, '#ffffff'), at(2, 0, 1, 4, 0, '#223f94'), at(0, 1, 5, 1, 0, '#223f94'), at(1, 3, 3, 1, 0, '#223f94'), at(2.08, 0.08, 0.84, 0.84, 0.42, '#cf2338')];
}

export const iconShapes = (look: IconLook, small = false) => (look === 'classic' ? classicShapes() : freshShapes(look, small));
/** 四個角是圓的那種，圓角多大 */
export const ICON_CORNER = 15;

export function iconSvg(look: IconLook, small = false): string {
  const n = (v: number) => String(Math.round(v * 100) / 100);
  const rects = iconShapes(look, small).map((s) => `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}" rx="${n(s.r)}" fill="${s.fill}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ICON_GRID} ${ICON_GRID}"><clipPath id="c"><rect width="${ICON_GRID}" height="${ICON_GRID}" rx="${ICON_CORNER}"/></clipPath><g clip-path="url(#c)">${rects.join('')}</g></svg>`;
}
