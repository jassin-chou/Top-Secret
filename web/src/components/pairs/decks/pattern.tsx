/** 花紋、萬花筒：用程式排出來的圖樣 */
import type { ReactNode } from 'react';
import { A, B, C, D, around, box, dot, hoop, icon, line, oval, path, star, type PairIcon } from './kit';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** 每一格都畫同樣的東西，超出去的會被切掉 */
const tile = (dx: number, dy: number, draw: (x: number, y: number, c: number, r: number) => ReactNode, shift = 0) =>
  range(Math.ceil(48 / dy) + 2).flatMap((r) => range(Math.ceil(48 / dx) + 2).map((c) => draw((c - 0.5) * dx + (r % 2 ? shift : 0), (r - 0.5) * dy, c, r)));
const flat = { strokeLinecap: 'butt', strokeLinejoin: 'miter' } as const;

const pattern = (colors: string, ...art: ReactNode[]): PairIcon => ({ ...icon(colors, box(0, 0, 48, 48, 0, A), ...art), fit: 'round' });

const scale = (x: number, y: number) => [dot(x, y, 7, B), dot(x, y, 5.4, A), dot(x, y, 2.6, C)];

export const PATTERN: PairIcon[] = [
  // 橫條、直條、斜條
  pattern('#2f74d0 #bcd3f5', line('M0 6h48M0 18h48M0 30h48M0 42h48', B, 6, flat)),
  pattern('#e5484d #ffd0d2', line('M6 0v48M18 0v48M30 0v48M42 0v48', B, 6, flat)),
  pattern('#2f8f4a #c9ecc4', line('M-12 12 12-12M-12 28 28-12M-12 44 44-12M-4 52 52-4M12 52 52 12M28 52 52 28', B, 6, flat)),
  // 方格、棋盤
  pattern('#f2c21e #7a5410', line('M12 0v48M24 0v48M36 0v48M0 12h48M0 24h48M0 36h48', B, 2.2, flat)),
  pattern('#33415a #e1e8f0', tile(12, 12, (x, y, c, r) => ((c + r) % 2 ? box(x - 6, y - 6, 12, 12, 0, B) : null))),
  // 圓點、波浪、人字紋
  pattern('#e0508a #ffe3ee', tile(12, 12, (x, y) => dot(x, y, 3.4, B), 6)),
  pattern('#1f86a5 #a9e3f0', range(6).map((i) => line(`M-4 ${i * 10}q4-7 8 0t8 0 8 0 8 0 8 0 8 0 8 0`, B, 3.2, flat))),
  pattern('#7a4fc0 #dccbf7', range(8).map((i) => line(`M-2 ${i * 9 - 6}l13 9 13-9 13 9 13-9`, B, 4, flat))),
  // 魚鱗、磚牆、菱格
  pattern('#12907f #8fdccb #e2f6f1', range(11).flatMap((r) => range(6).flatMap((c) => scale(c * 12 + (r % 2 ? 6 : 0) - 6, 54 - r * 6)))),
  pattern('#c9d5e2 #c0532e', tile(16, 9.6, (x, y) => box(x - 7.2, y - 4, 14.4, 8, 0.8, B), 8)),
  pattern('#e07b1f #ffe0bf #a8530a', tile(16, 24, (x, y) => path(`M${x} ${y - 11}l7 11-7 11-7-11z`, B)), tile(16, 24, (x, y) => path(`M${x + 8} ${y + 7}l3 5-3 5-3-5z`, C))),
  // 三角形、星空、同心圓、同心方
  pattern('#3f7fc4 #f7c948', tile(16, 12, (x, y) => path(`M${x} ${y - 5}l6.500 10h-13z`, B), 8)),
  pattern('#2c3a6b #ffe08a', [star(12, 12, 7, B), star(35, 9, 4.5, B), star(27, 27, 8, B), star(8, 34, 4.5, B), star(41, 37, 6, B), star(20, 43, 4, B)]),
  pattern('#d9483b #fbe3d6', [24, 18, 12, 6].map((r) => hoop(24, 24, r + 3, B, 3))),
  pattern('#5868c4 #d5daf6', [3, 11, 19].map((d) => <rect x={d} y={d} width={48 - d * 2} height={48 - d * 2} fill="none" stroke={B} strokeWidth="4" />)),
  // 加號、蜂巢、編織
  pattern('#d95fb0 #fbd9ee', tile(16, 12, (x, y) => [box(x - 5, y - 1.7, 10, 3.4, 0, B), box(x - 1.7, y - 5, 3.4, 10, 0, B)], 8)),
  pattern('#f2b01e #7a4a10', tile(15.6, 13.5, (x, y) => line(`M${x} ${y - 9}l7.800 4.500v9L${x} ${y + 9}l-7.800-4.500v-9z`, B, 2.4), 7.8)),
  pattern('#8a5a35 #e9c79a', tile(12, 12, (x, y, c, r) => ((c + r) % 2 ? [0, 1, 2].map((i) => <rect key={i} x={x - 5} y={y - 5 + i * 3.8} width="10" height="2.400" fill={B} />) : [0, 1, 2].map((i) => <rect key={i} x={x - 5 + i * 3.8} y={y - 5} width="2.400" height="10" fill={B} />)))),
  // 放射、螺旋、大小點
  pattern('#e5484d #ffe9b8', around(12, path('M24 24 18.500-14h11z', B))),
  pattern('#12a594 #d8f5ef', line('M24 24c0-3 5-3 6 1 1 6-6 9-11 6-7-4-6-14 1-18 9-6 21 0 22 11 2 14-12 24-25 20C1 40-3 22 7 10 18-4 38-4 48 6', B, 4)),
  pattern('#4f93dd #ffffff #cfe3fa', tile(16, 16, (x, y) => dot(x, y, 5, B)), tile(16, 16, (x, y) => dot(x + 8, y + 8, 2.4, C))),
  // 階梯、半圓、蘇格蘭格
  pattern('#3c8a2e #cdebc4', range(11).map((i) => line(`M-8 ${i * 12 - 6}h8v-8h8v-8h8v-8h8v-8h8v-8h8v-8h8`, B, 4, flat))),
  pattern('#c2458c #ffd9a0', tile(16, 12, (x, y) => path(`M${x - 7} ${y + 4}a7 7 0 0 1 14 0z`, B), 8)),
  pattern(
    '#b3262e #1f5a3c #f2c21e',
    [box(6, 0, 13, 48, 0, B), box(30, 0, 13, 48, 0, B)],
    [6, 30].map((y) => <rect x="0" y={y} width="48" height="13" fill={B} opacity=".6" />),
    line('M0 1.500h48M0 24.500h48M0 47.500h48M1.500 0v48M24.500 0v48M47.500 0v48', C, 1.5, flat),
  ),
];

/* ---------- 萬花筒 ---------- */

type Petal = (y: number, size: number, fill: string) => ReactNode;
const PETALS: Petal[] = [
  (y, s, f) => dot(24, y, s * 0.8, f),
  (y, s, f) => oval(24, y, s * 0.55, s * 1.25, f),
  (y, s, f) => path(`M24 ${y - s * 1.2}l${s * 0.8} ${s * 1.2}-${s * 0.8} ${s * 1.2}-${s * 0.8}-${s * 1.2}z`, f),
  (y, s, f) => path(`M24 ${y - s * 1.2}l${s} ${s * 2}h-${s * 2}z`, f),
  (y, s, f) => path(`M24 ${y - s * 1.3}c${s * 1.6} ${s * 1.3} ${s * 1.1} ${s * 2.5} 0 ${s * 2.5}s-${s * 1.6}-${s * 1.2} 0-${s * 2.5}z`, f),
  (y, s, f) => box(24 - s * 0.45, y - s * 1.1, s * 0.9, s * 2.2, s * 0.3, f),
  (y, s, f) => hoop(24, y, s * 0.62, f, s * 0.36),
];
const PALETTES = [
  '#2b3a67 #f28a1e #ffd34d #e5484d',
  '#7a4fc0 #ffd34d #f59ab5 #ffffff',
  '#0f8f80 #ffe08a #e5484d #ffffff',
  '#d92c43 #ffd0a0 #2b3a67 #ffd34d',
  '#2f74d0 #cfe8f6 #f2b01e #e5484d',
  '#f2b01e #c2458c #ffffff #2b3a67',
  '#e0508a #ffffff #7a4fc0 #ffd34d',
  '#3c8a2e #ffd34d #ffffff #e0508a',
  '#33415a #8fe0d0 #ef7fa6 #ffd34d',
  '#f07f22 #2b3a67 #ffe08a #ffffff',
];

/** 每一號固定長一樣：幾瓣、外圈和內圈用什麼形狀、中間放什麼 */
function kaleido(k: number): PairIcon {
  const folds = [6, 8, 5, 10, 7][k % 5];
  const outer = PETALS[(k * 3 + Math.floor(k / 7)) % PETALS.length];
  const inner = PETALS[(k * 5 + 2 + Math.floor(k / 5)) % PETALS.length];
  const size = folds > 7 ? 4.6 : 6.4;
  const half = 180 / folds;
  return icon(
    PALETTES[(k * 7) % PALETTES.length],
    dot(24, 24, 23.5, A),
    around(folds, outer(9.5, size, B)),
    around(folds, inner(12.5, size * 0.62, D), 24, 24, half),
    dot(24, 24, 8.6, k % 2 ? C : B),
    around(folds, inner(18.5, 2.6, k % 2 ? B : C)),
    k % 3 ? dot(24, 24, 3, D) : star(24, 24, 5, D),
  );
}
export const KALEIDO: PairIcon[] = range(30).map(kaleido);
