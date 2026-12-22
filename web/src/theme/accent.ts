/**
 * 新版的主色。只存「色相」（0～360）和「彩度」（1 是正常，越小越灰）；
 * 每個用到主色的地方該多亮、多淡，由 fresh/tokens.css 用 oklch 算出來。
 * 亮度是固定的，所以不管選哪個色相，上面的字都一樣看得清楚。
 */
export interface Accent {
  hue: number;
  chroma: number;
}

export const ACCENTS: Array<Accent & { name: string }> = [
  { name: '湖水綠', hue: 182, chroma: 1 },
  { name: '天空藍', hue: 235, chroma: 1.1 },
  { name: '寶石藍', hue: 262, chroma: 1.35 },
  { name: '葡萄紫', hue: 298, chroma: 1.25 },
  { name: '莓果粉', hue: 352, chroma: 1.3 },
  { name: '蜜橘', hue: 48, chroma: 1.15 },
  { name: '草地綠', hue: 145, chroma: 1.1 },
  { name: '石墨', hue: 250, chroma: 0.25 },
];

const KEY = 'planehunt.accent';
const DEFAULT: Accent = ACCENTS[0];

export const sameAccent = (a: Accent, b: Accent) => a.hue === b.hue && a.chroma === b.chroma;

export function savedAccent(): Accent {
  try {
    const { hue, chroma } = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? DEFAULT;
    return Number.isFinite(hue) && Number.isFinite(chroma) ? { hue, chroma } : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

export function saveAccent({ hue, chroma }: Accent) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ hue, chroma }));
  } catch {
    // 不能存的話，重新整理後會回到預設
  }
}

/** 套到整個網頁。經典版不會用到這兩個變數，先設好也沒關係 */
export function applyAccent({ hue, chroma }: Accent) {
  const { style } = document.documentElement;
  style.setProperty('--accent-h', String(hue));
  style.setProperty('--accent-c', String(chroma));
}

/** 選色時的色塊：跟新版主色同樣的亮度 */
export const accentColor = ({ hue, chroma }: Accent) => `oklch(0.65 ${0.114 * chroma} ${hue})`;
