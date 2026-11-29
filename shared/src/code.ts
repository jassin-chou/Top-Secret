/**
 * 互猜密碼的規則：幾A幾B（數字）與珠璣妙算（顏色）。
 * 珠璣妙算把顏色當成數字 0～colors-1，所以兩者共用同一套計分與檢查。
 */
import type { AbSettings, CodeSettings, ColorSettings, Settings } from './types.js';

export const MIN_DIGITS = 3;
export const MAX_DIGITS = 5;
export const DEFAULT_AB: AbSettings = { mode: 'ab', digits: 4, repeat: false };

export const MIN_PEGS = 3;
export const MAX_PEGS = 5;
export const MIN_COLORS = 4;
export const MAX_COLORS = 8;
export const DEFAULT_COLOR: ColorSettings = { mode: 'color', pegs: 4, colors: 6, repeat: true };

/**
 * 珠璣妙算的顏色（依編號）；name 是畫面上和讀螢幕軟體用的名字。
 * 配色跟網站一致：像印在紙上的油墨，紅、綠直接用網站的主題色，其他顏色降低彩度配合深藍主色。
 */
export const PEG_COLORS: Array<{ name: string; hex: string; ink: string }> = [
  { name: '紅', hex: '#cf2338', ink: '#ffffff' },
  { name: '橙', hex: '#d8742c', ink: '#ffffff' },
  { name: '黃', hex: '#ecc94b', ink: '#5b4500' },
  { name: '綠', hex: '#1d8a4e', ink: '#ffffff' },
  { name: '藍', hex: '#4a78cf', ink: '#ffffff' },
  { name: '紫', hex: '#6f52a8', ink: '#ffffff' },
  { name: '粉', hex: '#e48aa9', ink: '#5a1630' },
  { name: '棕', hex: '#8c6446', ink: '#ffffff' },
];

export function isCodeSettings(settings: Settings): settings is CodeSettings {
  return settings.mode === 'ab' || settings.mode === 'color';
}

/** 密碼長度：幾A幾B 是位數，珠璣妙算是珠子數 */
export function codeLength(settings: CodeSettings): number {
  return settings.mode === 'ab' ? settings.digits : settings.pegs;
}

/** 每一格可以放幾種符號：數字 10 種，顏色看設定 */
export function codeSymbols(settings: CodeSettings): number {
  return settings.mode === 'ab' ? 10 : settings.colors;
}

/** 顏色編號組成的密碼 → 「紅黃藍綠」 */
export function colorNames(code: string): string {
  return [...code].map((c) => PEG_COLORS[Number(c)]?.name ?? '?').join('');
}

/**
 * 計分：A = 符號和位置都對；B = 符號對但位置不對。
 * 可以重複時，同一個符號最多算到雙方都有的次數（例如密碼 1123、猜 1111 → 2A0B）。
 * 珠璣妙算的 A 就是黑釘、B 就是白釘。
 */
export function abScore(secret: string, guess: string): { a: number; b: number } {
  let a = 0;
  const cs = new Array(10).fill(0);
  const cg = new Array(10).fill(0);
  for (let i = 0; i < secret.length; i++) {
    if (secret[i] === guess[i]) a++;
    cs[secret.charCodeAt(i) - 48]++;
    cg[guess.charCodeAt(i) - 48]++;
  }
  let common = 0;
  for (let d = 0; d < 10; d++) common += Math.min(cs[d], cg[d]);
  return { a, b: common - a };
}

/** 驗證密碼或猜測。回傳 [整理後的字串, null] 或 [null, 錯誤訊息] */
export function checkCode(input: unknown, settings: CodeSettings): [string, null] | [null, string] {
  if (settings.mode === 'color') {
    const { pegs, colors } = settings;
    if (typeof input !== 'string') return [null, `請選 ${pegs} 顆珠子`];
    const code = input.replace(/\s/g, '');
    if (![...code].every((c) => /\d/.test(c) && Number(c) < colors)) return [null, `只能用這局的 ${colors} 種顏色`];
    if (code.length !== pegs) return [null, `要剛好 ${pegs} 顆珠子`];
    if (!settings.repeat && new Set(code).size !== code.length) return [null, '這一局顏色不能重複'];
    return [code, null];
  }
  if (typeof input !== 'string') return [null, `請輸入 ${settings.digits} 位數字`];
  const code = input.replace(/\s/g, '');
  if (!/^\d+$/.test(code)) return [null, '只能輸入 0 到 9 的數字'];
  if (code.length !== settings.digits) return [null, `要剛好 ${settings.digits} 位數`];
  if (!settings.repeat && new Set(code).size !== code.length) return [null, '這一局數字不能重複'];
  return [code, null];
}

export function randomCode(settings: CodeSettings, rng: () => number = Math.random): string {
  const pool = Array.from({ length: codeSymbols(settings) }, (_, i) => String(i));
  let out = '';
  for (let i = 0; i < codeLength(settings); i++) {
    const j = Math.floor(rng() * pool.length);
    out += pool[j];
    if (!settings.repeat) pool.splice(j, 1);
  }
  return out;
}

/** 這個設定下所有可能的密碼（最多 5 位可重複 = 10 萬組；顏色最多 8^5 = 32768 組） */
const allCache = new Map<string, string[]>();
export function allCodes(settings: CodeSettings): string[] {
  const len = codeLength(settings);
  const base = codeSymbols(settings);
  const key = `${base}-${len}-${settings.repeat}`;
  const hit = allCache.get(key);
  if (hit) return hit;
  const out: string[] = [];
  const max = base ** len;
  for (let n = 0; n < max; n++) {
    const s = n.toString(base).padStart(len, '0');
    if (settings.repeat || new Set(s).size === s.length) out.push(s);
  }
  allCache.set(key, out);
  return out;
}

/** 總共有幾種可能的密碼 */
export function codeCombos(settings: CodeSettings): number {
  const len = codeLength(settings);
  const base = codeSymbols(settings);
  let n = 1;
  for (let i = 0; i < len; i++) n *= settings.repeat ? base : base - i;
  return n;
}

// ---------------------------------------------------------------------------
// 終極密碼
// ---------------------------------------------------------------------------

export const RANGE_MAX_CHOICES = [30, 50, 100, 200, 500, 1000];
export const MIN_RANGE_MAX = 10;
export const MAX_RANGE_MAX = 1000;
export const DEFAULT_RANGE_MAX = 100;
