/**
 * 對對碰牌面的圖案（48×48，全部自己畫的）。順序跟 shared/src/pairs.ts 的 PAIRS_FACES 一樣。
 *
 * 每個圖案只用三個顏色：a 主色、b 第二色、c 第三色（加上眼睛、籽的深色 k 和白色）。
 * 「單色」就是把這三個顏色換成同一個顏色的深淺，所以圖案不用畫兩份。
 */
import type { ReactNode } from 'react';

export interface PairIcon {
  c: [a: string, b?: string, c?: string];
  art: ReactNode;
}

const A = 'var(--a)';
const B = 'var(--b)';
const C = 'var(--c)';
const K = 'var(--k)';
const W = '#ffffff';

const dots = (list: Array<[number, number]>, r: number, fill: string) =>
  list.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={r} fill={fill} />);
const line = (d: string, stroke: string, w = 2.4) => <path d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const shine = (d: string) => <path d={d} fill="none" stroke={W} strokeWidth={2.6} strokeLinecap="round" opacity={0.55} />;
const eyes = (x: number, y: number, r = 2) => dots([[24 - x, y], [24 + x, y]], r, K);

const PEAR = 'M24 9c5 0 7 4 7 8 0 5 8 8 8 17 0 6-6 9-15 9S9 40 9 34c0-9 8-12 8-17 0-4 2-8 7-8z';

export const FRUIT: PairIcon[] = [
  {
    c: ['#e5484d', '#4fa83d', '#8a5a35'],
    art: (
      <>
        {line('M24 17c0-4 1-7 3-10', C, 2.8)}
        <path d="M24 16c-3-3-8-4-12-1-5 4-5 13-1 20 2 4 5 7 8 7 2 0 3-1 5-1s3 1 5 1c3 0 6-3 8-7 4-7 4-16-1-20-4-3-9-2-12 1z" fill={A} />
        <path d="M27 11c2-5 7-7 12-6-1 5-7 8-12 6z" fill={B} />
        {shine('M13 24c0-3 1-5 3-6')}
      </>
    ),
  },
  {
    c: ['#f7cb2d', '#e2a414', '#6b4a2b'],
    art: (
      <>
        <path d="M11 9c-1 15 7 28 27 31 4 .6 5-4 2-6C28 28 20 20 18 8z" fill={A} />
        <path d="M11 9c-1 15 7 28 27 31 2 .3 3.500-.8 3.600-2.300C25 36 14 25 13.500 8.600z" fill={B} />
        <path d="M10.600 5h7v5h-7z" fill={C} />
        <circle cx="40.500" cy="37" r="2.800" fill={C} />
      </>
    ),
  },
  {
    c: ['#d92c43', '#4fa83d', '#6f9a3a'],
    art: (
      <>
        {line('M15 30C17 20 24 12 35 8M34 31C32 22 33 14 35 8', C)}
        <path d="M35 8c-5-5-12-5-16 0 5 5 11 5 16 0z" fill={B} />
        <circle cx="14" cy="34" r="9.500" fill={A} />
        <circle cx="34" cy="35" r="9.500" fill={A} />
        {shine('M9 33c0-2 1-3.500 3-4.500M29 34c0-2 1-3.500 3-4.500')}
      </>
    ),
  },
  {
    c: ['#7c4dbd', '#5fae3f', '#8a5a35'],
    art: (
      <>
        {line('M24 14V6', C, 3)}
        <path d="M25 11c3-6 10-7 14-4-3 6-9 8-14 4z" fill={B} />
        {dots([[12, 19], [24, 18], [36, 19], [18, 28], [30, 28], [24, 37]], 6.6, A)}
        {dots([[10, 17], [22, 16], [34, 17], [16, 26], [28, 26], [22, 35]], 1.6, 'rgba(255,255,255,.6)')}
      </>
    ),
  },
  {
    c: ['#e23b4e', '#4fa83d', '#ffdf96'],
    art: (
      <>
        <path d="M24 44C13 38 7 28 8 20c.6-5 6-7 10-5 2 1 10 1 12 0 4-2 9.400 0 10 5 1 8-5 18-16 24z" fill={A} />
        <path d="m24 19-10-1 4-4-5-5 8 1 3-6 3 6 8-1-5 5 4 4z" fill={B} />
        {dots([[15, 24], [24, 25], [33, 24], [19, 31], [29, 31], [24, 37]], 1.5, C)}
      </>
    ),
  },
  {
    c: ['#e5484d', '#3f9a45', '#dcf3c8'],
    art: (
      <g transform="translate(0 6)">
        <path d="M3 15h42a21 21 0 0 1-42 0z" fill={B} />
        <path d="M6.500 15h35a17.500 17.500 0 0 1-35 0z" fill={C} />
        <path d="M9.500 15h29a14.500 14.500 0 0 1-29 0z" fill={A} />
        {dots([[17, 19], [24, 21.5], [31, 19], [20.500, 25], [27.500, 25]], 1.5, K)}
      </g>
    ),
  },
  {
    c: ['#f58a1f', '#ffe2b8'],
    art: (
      <>
        <circle cx="24" cy="24" r="19" fill={A} />
        <circle cx="24" cy="24" r="15.500" fill={B} />
        <circle cx="24" cy="24" r="13.500" fill={A} />
        {line('M24 10.500v27M10.500 24h27M14.500 14.500l19 19M33.500 14.500l-19 19', B, 2.2)}
      </>
    ),
  },
  {
    c: ['#a9c93a', '#4fa83d', '#8a5a35'],
    art: (
      <>
        {line('M24 11c0-3 1-5 2-7', C, 2.8)}
        <path d={PEAR} fill={A} />
        <path d="M26 8c3-4 8-5 12-3-2 5-8 6-12 3z" fill={B} />
        {shine('M14 33c0-3 1-5 3-7')}
      </>
    ),
  },
  {
    c: ['#f6d32d', '#e0ac00', '#4fa83d'],
    art: (
      <>
        <path d="M3 27c1-3 5-4 7-7 3-5 8-8 14-8s11 3 14 8c2 3 6 4 7 7-1 3-5 4-7 7-3 5-8 8-14 8s-11-3-14-8c-2-3-6-4-7-7z" fill={A} />
        {dots([[18, 24], [25, 20], [31, 26], [22, 32], [30, 33]], 1.3, B)}
        <path d="M24 12c1-6 8-9 14-7-2 6-8 9-14 7z" fill={C} />
      </>
    ),
  },
  {
    c: ['#f2b01e', '#4fa83d', '#c67a10'],
    art: (
      <>
        <ellipse cx="24" cy="31" rx="12" ry="14" fill={A} />
        {line('m15 24 14 17M20 19l14 17M14 33l8 10M33 24 19 41M28 19 14 36M34 33l-8 10', C, 1.7)}
        <path d="M24 20c-2-4-8-6-13-5 3-3 7-3 9-2-3-3-4-7-3-11 3 1 6 4 7 8 1-4 4-7 7-8 1 4 0 8-3 11 2-1 6-1 9 2-5-1-11 1-13 5z" fill={B} />
      </>
    ),
  },
  {
    c: ['#f8a3a5', '#6cb24a', '#dd5f6b'],
    art: (
      <>
        <path d="M24 44C12 40 5 33 5 24c0-7 6-12 13-11 2 .3 4 1 6 2 2-1 4-1.700 6-2 7-1 13 4 13 11 0 9-7 16-19 20z" fill={A} />
        {line('M25 16c-4 5-5 12-2 19', C)}
        <path d="M24 14c1-6 8-10 14-8-1 6-8 10-14 8z" fill={B} />
      </>
    ),
  },
  {
    c: ['#8b6b3a', '#9ccc3c', '#f5f8dd'],
    art: (
      <>
        <circle cx="24" cy="24" r="19" fill={A} />
        <circle cx="24" cy="24" r="16" fill={B} />
        <ellipse cx="24" cy="24" rx="5" ry="6" fill={C} />
        {Array.from({ length: 12 }, (_, i) => (
          <ellipse key={i} cx="24" cy="14.500" rx="1.100" ry="1.900" fill={K} transform={`rotate(${i * 30} 24 24)`} />
        ))}
      </>
    ),
  },
  {
    c: ['#4c6fd1', '#2c4391', '#5fae3f'],
    art: (
      <>
        <path d="M22 17c-1-7 5-12 13-12 0 8-6 13-13 12z" fill={C} />
        <circle cx="16" cy="29" r="12" fill={A} />
        <circle cx="33" cy="31" r="12" fill={A} stroke={W} strokeWidth="2" />
        <path d="m33 25 1.600 3.200 3.500-.5-2.400 2.600 2.400 2.600-3.500-.5-1.600 3.200-1.600-3.200-3.500.5 2.400-2.600-2.400-2.600 3.500.5z" fill={B} />
        <path d="m13 23 1.300 2.700 2.900-.4-2 2.200 2 2.200-2.900-.4-1.300 2.700-1.300-2.700-2.900.4 2-2.200-2-2.200 2.900.4z" fill={B} />
      </>
    ),
  },
  {
    c: ['#f07f22', '#4fa83d', '#c2570c'],
    art: (
      <>
        <path d="M29 18c-3-5-1-11 2-15 2 3 2 6 1 9 3-4 8-5 13-4-2 5-7 9-13 10z" fill={B} />
        <path d="M6 43c-3-3 9-23 18-28 5-3 12 4 9 9-5 9-24 22-27 19z" fill={A} />
        {line('m18 24 5 4M13 32l4 3M25 19l3 3', C, 2)}
      </>
    ),
  },
  {
    c: ['#f7cb2d', '#62a83c', '#dd9d12'],
    art: (
      <>
        <path d="M24 3c7 5 10 13 10 22 0 8-4 15-10 17-6-2-10-9-10-17 0-9 3-17 10-22z" fill={A} />
        {line('M19 10v28M24 5v36M29 10v28M15 17h18M14 24h20M15 31h18', C, 1.3)}
        <path d="M7 21c8 2 14 10 17 24C12 45 5 36 7 21zM41 21c-8 2-14 10-17 24 12 0 19-9 17-24z" fill={B} />
      </>
    ),
  },
  {
    c: ['#d9483b', '#f1dcbb', '#ffffff'],
    art: (
      <>
        <path d="M17 26h14c0 6 1 10 3 14 .7 1.700-.5 4-2.500 4h-15c-2 0-3.200-2.300-2.500-4 2-4 3-8 3-14z" fill={B} />
        <path d="M3 27C3 14 12 5 24 5s21 9 21 22c0 2.500-2 4-4.500 4h-33C5 31 3 29.500 3 27z" fill={A} />
        {dots([[14, 18], [27, 13], [36, 22], [23, 25]], 3.4, C)}
      </>
    ),
  },
  {
    c: ['#6d3fa0', '#4fa83d', '#a67fd3'],
    art: (
      <>
        <path d="M33 15c6 6 9 14 5 21-5 8-17 10-25 5-7-4-6-12 0-15 7-3 8-7 9-11 2-5 8-3 11 0z" fill={A} />
        {line('M12 34c2 3 6 4 10 4', C)}
        <path d="M20 17c1-6 8-10 15-6 4 2 5 7 4 10-2-2-5-3-7-1-2-3-4-4-7-3-1 1-4 1-5 0z" fill={B} />
        {line('m34 10 4-6', B, 3.4)}
      </>
    ),
  },
  {
    c: ['#3f8a3a', '#dcea92', '#9a5f2c'],
    art: (
      <>
        <path d={PEAR} fill={A} transform="translate(-3.600 -5.200) scale(1.150)" />
        <path d={PEAR} fill={B} transform="translate(3.600 4.200) scale(.85)" />
        <circle cx="24" cy="32" r="6.800" fill={C} />
        {shine('M20.500 31c.3-1.500 1-2.500 2.500-3')}
      </>
    ),
  },
];

const ears = (x: number, y: number, r: number, inner: number) => (
  <>
    {dots([[24 - x, y], [24 + x, y]], r, A)}
    {inner > 0 && dots([[24 - x, y], [24 + x, y]], inner, B)}
  </>
);

/** 只有眼睛和鼻子，不畫表情 */
export const ANIMAL: PairIcon[] = [
  {
    c: ['#c89d72', '#f2b4bf'],
    art: (
      <>
        <g transform="rotate(-9 17 14)">
          <ellipse cx="17" cy="13" rx="5" ry="11.500" fill={A} />
          <ellipse cx="17" cy="13.500" rx="2.300" ry="7.500" fill={B} />
        </g>
        <g transform="rotate(9 31 14)">
          <ellipse cx="31" cy="13" rx="5" ry="11.500" fill={A} />
          <ellipse cx="31" cy="13.500" rx="2.300" ry="7.500" fill={B} />
        </g>
        <ellipse cx="24" cy="31" rx="15" ry="13" fill={A} />
        {eyes(6.5, 29)}
        <ellipse cx="24" cy="34" rx="2.600" ry="1.900" fill={B} />
      </>
    ),
  },
  {
    c: ['#f0a03c', '#cf7417'],
    art: (
      <>
        <path d="M8 27V6l14 10zM40 27V6L26 16z" fill={A} />
        <ellipse cx="24" cy="29" rx="18" ry="14.500" fill={A} />
        {line('M24 16v6M17.500 17l1.200 5M30.500 17l-1.200 5', B, 2.8)}
        {eyes(7.5, 29, 2.3)}
        <path d="M21.500 33h5L24 36z" fill={K} />
        {line('m2 30 7 1M2 37l7-1M46 30l-7 1M46 37l-7-1', K, 1.4)}
      </>
    ),
  },
  {
    c: ['#9b6a3f', '#e6c8a3'],
    art: (
      <>
        {ears(14, 13, 7.5, 3.8)}
        <circle cx="24" cy="27" r="17.500" fill={A} />
        <ellipse cx="24" cy="33.500" rx="8" ry="6.200" fill={B} />
        {eyes(7, 24)}
        <ellipse cx="24" cy="31" rx="3" ry="2.200" fill={K} />
      </>
    ),
  },
  {
    c: ['#ecd3ac', '#8a5a35'],
    art: (
      <>
        <ellipse cx="24" cy="26" rx="16" ry="17" fill={A} />
        <circle cx="31.500" cy="21.500" r="6.500" fill={B} />
        <path d="M13 9C5 8 1 18 3 30c1 5 8 5 9 0 1-6 5-10 5-16zM35 9c8-1 12 9 10 21-1 5-8 5-9 0-1-6-5-10-5-16z" fill={B} />
        <circle cx="16.500" cy="22" r="2.100" fill={K} />
        <circle cx="31.500" cy="22" r="2.100" fill={W} />
        <ellipse cx="24" cy="31" rx="3.800" ry="2.900" fill={K} />
      </>
    ),
  },
  {
    c: ['#f7a1b5', '#df6584'],
    art: (
      <>
        <path d="M7 7l15 6-11 12zM41 7l-15 6 11 12z" fill={B} />
        <circle cx="24" cy="27" r="17.500" fill={A} />
        <ellipse cx="24" cy="32" rx="8.500" ry="6.200" fill={B} />
        {eyes(8.5, 22.5)}
        <ellipse cx="21" cy="32" rx="1.500" ry="2.300" fill={K} />
        <ellipse cx="27" cy="32" rx="1.500" ry="2.300" fill={K} />
      </>
    ),
  },
  {
    c: ['#f8cf3a', '#ee8420'],
    art: (
      <>
        <path d="M24 13c-4-2-5-7-2-11 1 2 2 3 3 4 0-2 2-4 4-4 2 5 0 10-5 11z" fill={A} />
        <circle cx="24" cy="28" r="17.500" fill={A} />
        <path d="M16.500 29h15L24 38z" fill={B} />
        {eyes(8.5, 23.5, 2.2)}
      </>
    ),
  },
  {
    c: ['#5cb04a', '#c9ecab'],
    art: (
      <>
        {dots([[13, 14], [35, 14]], 8.5, A)}
        <ellipse cx="24" cy="29" rx="21" ry="14.500" fill={A} />
        <ellipse cx="24" cy="36.500" rx="13" ry="5.500" fill={B} />
        {dots([[13, 13.500], [35, 13.500]], 5, W)}
        {dots([[13, 13.500], [35, 13.500]], 2.6, K)}
        {dots([[21.500, 26], [26.500, 26]], 1.2, K)}
      </>
    ),
  },
  {
    c: ['#8f9bb0', '#e3e8f0'],
    art: (
      <>
        {ears(14.5, 16, 9, 5.2)}
        <ellipse cx="24" cy="27" rx="15.500" ry="16" fill={A} />
        {eyes(8, 24)}
        <ellipse cx="24" cy="29.500" rx="4" ry="6" fill={K} />
      </>
    ),
  },
  {
    c: ['#33415a', '#ffffff'],
    art: (
      <>
        {dots([[10, 12], [38, 12]], 7.5, A)}
        <circle cx="24" cy="27" r="17" fill={B} stroke={A} strokeWidth="1.800" />
        <ellipse cx="16" cy="25" rx="4.800" ry="6.200" transform="rotate(25 16 25)" fill={A} />
        <ellipse cx="32" cy="25" rx="4.800" ry="6.200" transform="rotate(-25 32 25)" fill={A} />
        {dots([[16.500, 24.500], [31.500, 24.500]], 1.8, W)}
        <ellipse cx="24" cy="33.500" rx="3" ry="2.200" fill={A} />
      </>
    ),
  },
  {
    c: ['#ee7a2b', '#fff0df', '#5b3a24'],
    art: (
      <>
        <path d="M5 4l17 11L9 28zM43 4L26 15l13 13z" fill={A} />
        <path d="M5 4l7.500 5-5.700 9zM43 4l-7.500 5 5.700 9z" fill={C} />
        <path d="M24 45 5 24c4-9 12-12 19-12s15 3 19 12z" fill={A} />
        <path d="M24 45 5 24c9 0 15 5 19 21zM24 45l19-21c-9 0-15 5-19 21z" fill={B} />
        {eyes(7, 22, 2.1)}
        <circle cx="24" cy="42.500" r="3.200" fill={C} />
      </>
    ),
  },
  {
    c: ['#f6c04c', '#b9651a'],
    art: (
      <>
        {Array.from({ length: 12 }, (_, i) => (
          <circle key={i} cx="24" cy="8.500" r="6" fill={B} transform={`rotate(${i * 30} 24 25)`} />
        ))}
        <circle cx="24" cy="25" r="17" fill={B} />
        <circle cx="24" cy="26" r="13.500" fill={A} />
        {eyes(5.8, 23.5)}
        <path d="M20.500 28.500h7L24 32.500z" fill={K} />
      </>
    ),
  },
  {
    c: ['#85552f', '#f1d0a2'],
    art: (
      <>
        {ears(17.5, 24, 6.5, 3.4)}
        <circle cx="24" cy="24" r="17.500" fill={A} />
        <path d="M24 17c3-5 12-4 12 4 0 4-2 5-2 8 0 7-4 11-10 11s-10-4-10-11c0-3-2-4-2-8 0-8 9-9 12-4z" fill={B} />
        {eyes(5.5, 23)}
        {dots([[22.200, 30], [25.800, 30]], 1.1, K)}
      </>
    ),
  },
  {
    c: ['#a4adc0', '#f2a9b8'],
    art: (
      <>
        {ears(13.5, 14, 10.5, 6.5)}
        <path d="M24 45c-6 0-14-7-14-15 0-7 6-12 14-12s14 5 14 12c0 8-8 15-14 15z" fill={A} />
        {eyes(6, 28.5)}
        <circle cx="24" cy="39" r="3.200" fill={B} />
        {line('m8 36 8 1M8 42l8-2M40 36l-8 1M40 42l-8-2', K, 1.2)}
      </>
    ),
  },
  {
    c: ['#7698c4', '#b4c9e2'],
    art: (
      <>
        <path d="M15 9C4 6-1 17 2 28c2 7 10 8 13 3zM33 9c11-3 16 8 13 19-2 7-10 8-13 3z" fill={B} />
        <ellipse cx="24" cy="20" rx="13.500" ry="15" fill={A} />
        <path d="M17.500 26h13c0 9 1 12 4 13 2.500.8 2.500 5 0 5.600C24 46.500 17.500 40 17.500 26z" fill={A} />
        {line('M20 31h8M20.500 35h8', B, 1.6)}
        {eyes(6.5, 20)}
      </>
    ),
  },
  {
    c: ['#33415a', '#ffffff', '#f3a12f'],
    art: (
      <>
        <circle cx="24" cy="25" r="19.500" fill={A} />
        <path d="M24 19c3-6 13-5 13 4 0 11-5 17-13 17s-13-6-13-17c0-9 10-10 13-4z" fill={B} />
        {eyes(6, 23.5, 2.2)}
        <path d="M18.500 27.500h11L24 34z" fill={C} />
      </>
    ),
  },
  {
    c: ['#8d6a48', '#f3e0bf', '#f0962a'],
    art: (
      <>
        <path d="M6 5c5 1 10 4 12 7h12c2-3 7-6 12-7-1 5 1 11 1 20 0 12-8 19-19 19S5 37 5 25C5 16 7 10 6 5z" fill={A} />
        {dots([[15.500, 22], [32.500, 22]], 8.4, B)}
        {dots([[15.500, 22], [32.500, 22]], 3.8, K)}
        <path d="M20.500 27h7L24 34z" fill={C} />
        {line('M17 38l2 2 2-2M27 38l2 2 2-2', B, 1.8)}
      </>
    ),
  },
  {
    c: ['#e9e2d8', '#4a4f5c', '#f3a9b4'],
    art: (
      <>
        <path d="M13 11C9 10 6 7 6 2c6 0 10 3 11 7zM35 11c4-1 7-4 7-9-6 0-10 3-11 7z" fill="var(--b)" opacity=".5" />
        <path d="M11 17C5 14 0 17 1 21c3 4 8 4 11 1zM37 17c6-3 11 0 10 4-3 4-8 4-11 1z" fill={B} />
        <path d="M10 16c2-6 8-9 14-9s12 3 14 9c1 5-1 11-2 16H12c-1-5-3-11-2-16z" fill={A} />
        <circle cx="32" cy="19" r="6.800" fill={B} />
        <ellipse cx="24" cy="35" rx="15" ry="9.500" fill={C} />
        <circle cx="16.500" cy="20" r="2.200" fill={K} />
        <circle cx="31.500" cy="20" r="2.200" fill={W} />
        <ellipse cx="18.500" cy="35" rx="1.900" ry="2.700" fill={K} />
        <ellipse cx="29.500" cy="35" rx="1.900" ry="2.700" fill={K} />
      </>
    ),
  },
  {
    c: ['#f08c2e', '#ffeed8', '#33415a'],
    art: (
      <>
        {ears(14, 12, 7.5, 3.6)}
        <circle cx="24" cy="27" r="18" fill={A} />
        {line('M24 10v8M17 11.500l2 6.500M31 11.500l-2 6.500M6.500 25l6 1.500M7.500 32.500l5.500-1M41.500 25l-6 1.500M40.500 32.500l-5.500-1', C, 2.8)}
        <ellipse cx="24" cy="35" rx="8.500" ry="6.500" fill={B} />
        {eyes(7, 25, 2.1)}
        <ellipse cx="24" cy="32" rx="3" ry="2.200" fill={K} />
      </>
    ),
  },
];

export const SHAPE: PairIcon[] = [
  { c: ['#e5484d'], art: <circle cx="24" cy="24" r="18.500" fill={A} /> },
  { c: ['#2f74d0'], art: <rect x="7" y="7" width="34" height="34" rx="5" fill={A} /> },
  { c: ['#3c9a45'], art: <path d="M21 7.500a3.500 3.500 0 0 1 6 0l16 29a3.500 3.500 0 0 1-3 5H8a3.500 3.500 0 0 1-3-5z" fill={A} /> },
  { c: ['#f2b01e'], art: <path d="m24 4 6.200 12.700 14 2-10.100 9.800 2.400 14L24 35.900l-12.500 6.600 2.400-14L3.800 18.700l14-2z" fill={A} stroke={A} strokeWidth="2" strokeLinejoin="round" /> },
  { c: ['#e0508a'], art: <path d="M24 42C10 33 4 26 4 18 4 7 18 4 24 14 30 4 44 7 44 18c0 8-6 15-20 24z" fill={A} /> },
  { c: ['#7a4fc0'], art: <path d="M24 3.500 41 24 24 44.500 7 24z" fill={A} stroke={A} strokeWidth="2.500" strokeLinejoin="round" /> },
  { c: ['#e38a1c'], art: <path d="M32 6a19 19 0 1 0 11 26A16 16 0 0 1 32 6z" fill={A} /> },
  { c: ['#12a594'], art: <path d="M17 6h14v11h11v14H31v11H17V31H6V17h11z" fill={A} stroke={A} strokeWidth="2.500" strokeLinejoin="round" /> },
  { c: ['#8a5a35'], art: <path d="M24 4.500 41 14v20l-17 9.500L7 34V14z" fill={A} stroke={A} strokeWidth="2.500" strokeLinejoin="round" /> },
  { c: ['#3aa5dd'], art: <path d="M24 3c8 11 14 18 14 26a14 14 0 0 1-28 0C10 21 16 14 24 3z" fill={A} /> },
  {
    c: ['#d95fb0', '#ffd34d'],
    art: (
      <>
        {Array.from({ length: 6 }, (_, i) => (
          <ellipse key={i} cx="24" cy="11.500" rx="7" ry="9" fill={A} transform={`rotate(${i * 60} 24 24)`} />
        ))}
        <circle cx="24" cy="24" r="6" fill={B} />
      </>
    ),
  },
  { c: ['#caa000'], art: <path d="M28 3 9 27h12l-3 18 21-26H26z" fill={A} stroke={A} strokeWidth="2" strokeLinejoin="round" /> },
  { c: ['#7f93b2'], art: <path d="M13 39a9 9 0 0 1-1.500-17.900A12.500 12.500 0 0 1 35.600 18.600 10.300 10.300 0 0 1 35 39z" fill={A} /> },
  { c: ['#c2323e'], art: <circle cx="24" cy="24" r="14" fill="none" stroke={A} strokeWidth="9" /> },
  { c: ['#33415a'], art: <path d="M24 4 42 23H31v20H17V23H6z" fill={A} stroke={A} strokeWidth="2.500" strokeLinejoin="round" /> },
  {
    c: ['#5fae3f', '#d6efc4'],
    art: (
      <>
        <path d="M42 6C18 5 5 16 7 40c23 3 35-10 35-34z" fill={A} />
        {line('M12 36 33 15M20 28v-9M20 28h9', B, 2.2)}
      </>
    ),
  },
  {
    c: ['#f58a1f'],
    art: (
      <>
        <circle cx="24" cy="24" r="10.500" fill={A} />
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x="21.800" y="3" width="4.400" height="7.500" rx="2.200" fill={A} transform={`rotate(${i * 45} 24 24)`} />
        ))}
      </>
    ),
  },
  {
    c: ['#5868c4', '#aeb8ee'],
    art: (
      <>
        <path d="M24 22v16a4.500 4.500 0 0 1-9 0" fill="none" stroke={K} strokeWidth="3" strokeLinecap="round" />
        <path d="M4 25C5 13 13 6 24 6s19 7 20 19c-3-3-7-3-10 0-3-3-7-3-10 0-3-3-7-3-10 0-3-3-7-3-10 0z" fill={A} />
        <path d="M24 6c-5 4-9 11-10 19 3-3 7-3 10 0 3-3 7-3 10 0C33 17 29 10 24 6z" fill={B} />
      </>
    ),
  },
];

/** 撲克牌花色：紅心、方塊、黑桃、梅花 */
export const SUIT_PATHS = [
  'M24 42C10 32 5 26 5 18 5 7 18 5 24 14 30 5 43 7 43 18c0 8-5 14-19 24z',
  'M24 4 40 24 24 44 8 24z',
  'M24 4c13 11 19 17 19 25 0 9-11 12-16 5 .5 5 2 7.500 5 10H16c3-2.500 4.500-5 5-10-5 7-16 4-16-5C5 21 11 15 24 4z',
  'M24 4a9.500 9.500 0 0 1 8 14.600A9.500 9.500 0 1 1 27.500 34c.5 4.500 2 7.500 5 10h-17c3-2.500 4.500-5.500 5-10A9.500 9.500 0 1 1 16 18.600 9.500 9.500 0 0 1 24 4z',
];
