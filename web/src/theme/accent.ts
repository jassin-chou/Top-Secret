import { DEFAULT_ACCENT, fitAccent, type Accent } from '@planehunt/shared';

/**
 * 新版的主色。只存「色相」（0～360）和「彩度」（1 是正常，越小越灰）；
 * 每個用到主色的地方該多亮、多淡，由 fresh/tokens.css 用 oklch 算出來。
 * 亮度是固定的，所以不管選哪個色相，上面的字都一樣看得清楚。
 */
export type { Accent };

/** 配好的顏色：前面照色相繞一圈，最後六個是比較柔和的。第一個是預設 */
export const ACCENTS: Array<Accent & { name: string }> = [
  { name: '矢車菊藍', ...DEFAULT_ACCENT },
  { name: '寶石藍', hue: 262, chroma: 1.6 },
  { name: '天空藍', hue: 235, chroma: 1.1 },
  { name: '孔雀藍', hue: 212, chroma: 0.95 },
  { name: '湖水綠', hue: 182, chroma: 1 },
  { name: '薄荷綠', hue: 163, chroma: 1.15 },
  { name: '草地綠', hue: 145, chroma: 1.1 },
  { name: '橄欖綠', hue: 118, chroma: 1.05 },
  { name: '芥末黃', hue: 95, chroma: 1.1 },
  { name: '琥珀', hue: 72, chroma: 1.15 },
  { name: '蜜橘', hue: 48, chroma: 1.15 },
  { name: '珊瑚', hue: 28, chroma: 1.3 },
  { name: '玫瑰', hue: 10, chroma: 1.35 },
  { name: '莓果粉', hue: 352, chroma: 1.3 },
  { name: '桃紅', hue: 336, chroma: 1.6 },
  { name: '紫羅蘭', hue: 317, chroma: 1.35 },
  { name: '葡萄紫', hue: 298, chroma: 1.25 },
  { name: '靛藍', hue: 281, chroma: 1.35 },
  { name: '霧藍', hue: 245, chroma: 0.55 },
  { name: '抹茶', hue: 135, chroma: 0.55 },
  { name: '奶茶', hue: 65, chroma: 0.5 },
  { name: '乾燥玫瑰', hue: 12, chroma: 0.6 },
  { name: '薰衣草', hue: 300, chroma: 0.6 },
  { name: '石墨', hue: 250, chroma: 0.25 },
];

const KEY = 'planehunt.accent';

export const sameAccent = (a: Accent, b: Accent) => a.hue === b.hue && a.chroma === b.chroma;

export function savedAccent(): Accent {
  try {
    const { hue, chroma } = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? DEFAULT_ACCENT;
    return Number.isFinite(hue) && Number.isFinite(chroma) ? { hue, chroma } : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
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
export function applyAccent(accent: Accent) {
  const { hue, chroma } = fitAccent(accent);
  const { style } = document.documentElement;
  style.setProperty('--accent-h', String(hue));
  style.setProperty('--accent-c', String(chroma));
}

/** 選色時的色塊：跟新版主色同樣的亮度 */
export const accentColor = ({ hue, chroma }: Accent) => `oklch(0.65 ${0.114 * chroma} ${hue})`;
