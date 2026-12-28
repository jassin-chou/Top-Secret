/** 麻將、骨牌、象棋、時鐘、顏色 */
import type { ReactNode } from 'react';
import { PAIRS_FACES } from '@planehunt/shared';
import { A, B, C, K, W, around, box, dot, dots, glyph, hoop, icon, line, oval, path, type PairIcon } from './kit';

type Spot = [x: number, y: number, color: string];

/* ---------- 麻將：A 綠、B 紅、C 藍 ---------- */

const ring = (r: number) => ([x, y, c]: Spot) => [dot(x, y, r, c), dot(x, y, r * 0.66, W), dot(x, y, r * 0.42, c)];
const CIRCLES: Array<[r: number, spots: Spot[]]> = [
  [18, []],
  [9.5, [[24, 12, A], [24, 36, C]]],
  [8, [[11, 9, C], [24, 24, B], [37, 39, A]]],
  [8.5, [[13, 11, C], [35, 11, A], [13, 37, A], [35, 37, C]]],
  [7.6, [[10, 9, C], [38, 9, A], [24, 24, B], [10, 39, A], [38, 39, C]]],
  [7.2, [[14, 8, A], [34, 8, A], [14, 24, B], [34, 24, B], [14, 40, B], [34, 40, B]]],
  [6, [[8, 6, A], [22, 11, A], [36, 16, A], [15, 28, B], [33, 28, B], [15, 41, B], [33, 41, B]]],
  [5.6, [[14, 6, C], [34, 6, C], [14, 18, C], [34, 18, C], [14, 30, C], [34, 30, C], [14, 42, C], [34, 42, C]]],
  [6.8, [[8, 8, C], [24, 8, C], [40, 8, C], [8, 24, B], [24, 24, B], [40, 24, B], [8, 40, A], [24, 40, A], [40, 40, A]]],
];
const oneCircle = [dot(24, 24, 21, A), dot(24, 24, 17, W), around(8, oval(24, 12, 3, 5, B)), dot(24, 24, 7.5, C), dot(24, 24, 3, W)];

const stick = (h: number, turn = 0) => ([x, y, c]: Spot) => [box(x - 3, y - h / 2, 6, h, 3, c, turn), box(x - 1, y - h / 2 + 3, 2, h / 2 - 5, 1, W, 0), box(x - 1, y + 2, 2, h / 2 - 5, 1, W, 0)];
const STICKS: Array<[h: number, spots: Spot[]]> = [
  [0, []],
  [20, [[24, 12, A], [24, 36, C]]],
  [20, [[24, 12, C], [13, 36, A], [35, 36, A]]],
  [20, [[13, 12, A], [35, 12, C], [13, 36, C], [35, 36, A]]],
  [19, [[10, 11.5, A], [38, 11.5, C], [24, 24, B], [10, 36.5, C], [38, 36.5, A]]],
  [20, [[9, 12, A], [24, 12, A], [39, 12, A], [9, 36, C], [24, 36, C], [39, 36, C]]],
  [14.5, [[24, 7.5, B], [9, 24, A], [24, 24, A], [39, 24, A], [9, 40.5, C], [24, 40.5, C], [39, 40.5, C]]],
  [0, []],
  [14.5, [[9, 7.5, A], [24, 7.5, B], [39, 7.5, C], [9, 24, A], [24, 24, B], [39, 24, C], [9, 40.5, A], [24, 40.5, B], [39, 40.5, C]]],
];
const slant = (x: number, y: number, turn: number, c: string) => box(x - 2.8, y - 10, 5.6, 20, 2.8, c, turn);
const eightSticks = [
  [slant(6, 12, 0, A), slant(18, 12, -32, A), slant(30, 12, 32, A), slant(42, 12, 0, A)],
  [slant(6, 36, 0, C), slant(18, 36, 32, C), slant(30, 36, -32, C), slant(42, 36, 0, C)],
].flat();
/** 一條是一隻鳥 */
const bird = [
  path('M20 30C8 32 3 40 4 47c8 0 14-4 18-10z', B),
  path('M22 32c-8 5-9 11-7 15 7-2 11-7 12-12z', C),
  path('M31 6c6 0 10 4 10 10 0 14-7 22-17 22-7 0-9-7-4-11 5-3 5-7 4-11-1-6 2-10 7-10z', A),
  path('M40 12l7 3-7 3z', B),
  line('M29 5c-1-3-3-4-5-4M32 5V0', B, 2.2),
  path('M23 27c5 1 10-2 13-8 0 9-5 15-12 15-4 0-5-5-1-7z', W, { opacity: 0.5 }),
  dot(34, 13, 1.8, K),
];

const MAHJONG_COLORS = '#2c8a47 #d0312d #2458b8';
export const MAHJONG: PairIcon[] = [
  ...[...'一二三四五六七八九'].map((n) => icon(MAHJONG_COLORS, glyph(n, 24, 11.5, 22, C), glyph('萬', 24, 35.5, 23, B))),
  ...CIRCLES.map(([r, spots]) => icon(MAHJONG_COLORS, ...(spots.length ? spots.flatMap(ring(r)) : oneCircle))),
  ...STICKS.map(([h, spots], i) => icon(MAHJONG_COLORS, ...(spots.length ? spots.flatMap(stick(h)) : i ? eightSticks : bird))),
  ...[...'東南西北'].map((n) => icon(MAHJONG_COLORS, glyph(n, 24, 25, 40, K))),
  icon(MAHJONG_COLORS, glyph('中', 24, 25, 42, B)),
  icon(MAHJONG_COLORS, glyph('發', 24, 25, 40, A)),
  icon(MAHJONG_COLORS, <rect x="7" y="3" width="34" height="42" rx="4" fill="none" stroke={C} strokeWidth="4" />, <rect x="14" y="10" width="20" height="28" rx="2" fill="none" stroke={C} strokeWidth="2" />),
];

/* ---------- 骨牌：上下兩格的點數 ---------- */

const PIPS: Array<Array<[number, number]>> = [
  [],
  [[0, 0]],
  [[-7, -6], [7, 6]],
  [[-7, -6], [0, 0], [7, 6]],
  [[-7, -6], [7, -6], [-7, 6], [7, 6]],
  [[-7, -6], [7, -6], [0, 0], [-7, 6], [7, 6]],
  [[-7, -7], [7, -7], [-7, 0], [7, 0], [-7, 7], [7, 7]],
];
const DOMINO_COLORS = ['#33415a', '#2f74d0', '#12907f', '#3c8a2e', '#b9770a', '#d0432d', '#7a4fc0'];
export const DOMINO: PairIcon[] = PAIRS_FACES.domino.kinds.map((name) => {
  const [a, b] = name.split(' 和 ').map(Number);
  const half = (n: number, y: number) => dots(PIPS[n].map(([dx, dy]) => [24 + dx, y + dy]), 2.9, W);
  return icon(DOMINO_COLORS[a], box(9, 0, 30, 48, 6, A), line('M13 24h22', W, 1.6, { opacity: 0.6 }), half(a, 12.2), half(b, 35.8));
});

/* ---------- 象棋 ---------- */

export const XIANGQI: PairIcon[] = PAIRS_FACES.xiangqi.kinds.map((name) => {
  const ink = name[0] === '紅' ? '#c5282f' : '#232c3d';
  return icon('#c98a45 #f6dfb4', dot(24, 25.5, 22, '#9a6229'), dot(24, 23.5, 22, A), dot(24, 23.5, 19.5, B), hoop(24, 23.5, 16.6, ink, 1.4), glyph(name[1], 24, 24, 23, ink));
});

/* ---------- 時鐘 ---------- */

export const CLOCK: PairIcon[] = (PAIRS_FACES.clock.answers ?? []).map((time) => {
  const [h, m] = time.split(':').map(Number);
  const hand = (angle: number, length: number, w: number, color: string): ReactNode => <line x1="24" y1="24" x2="24" y2={24 - length} stroke={color} strokeWidth={w} strokeLinecap="round" transform={`rotate(${angle} 24 24)`} />;
  return icon(
    '#2f74d0 #e5484d',
    dot(24, 24, 23, A),
    dot(24, 24, 19.5, W),
    around(12, box(23.3, 6, 1.4, 3, 0.7, '#8b9ab0')),
    around(4, box(22.9, 6, 2.2, 4.5, 1, K)),
    hand((h % 12) * 30 + m / 2, 9.5, 3.8, K),
    hand(m * 6, 15, 2.6, B),
    dot(24, 24, 2.6, K),
  );
});

/* ---------- 顏色陷阱 ---------- */

export const STROOP_COLORS = ['#d92c2c', '#f07f22', '#f7cb2d', '#2f9a45', '#8fd3f4', '#2559c7', '#7a3fc0', '#f7a6c6', '#7b4a26', '#1d2230', '#97a2b1', '#ffffff'];
const SPLASH = 'M24 3c5 0 6 5 10 6s9-1 11 4-3 7-3 11 4 7 2 12-8 3-12 5-5 5-9 4-5-5-9-6-9 0-10-5 3-6 3-10-4-7-2-12 7-3 10-5 4-4 9-4z';
export const STROOP: PairIcon[] = STROOP_COLORS.map((c) => icon(c, path(SPLASH, A, c === '#ffffff' ? { stroke: '#9aa8b8', strokeWidth: 1.6 } : undefined)));
