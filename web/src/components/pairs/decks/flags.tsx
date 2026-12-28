/** 國旗：畫在 90×60 的格子裡，再縮到牌面中間。顏色是國旗本來的顏色，所以不能選單色 */
import type { ReactNode } from 'react';
import { PAIRS_FACES } from '@planehunt/shared';
import { around, at, box, dot, dots, icon, line, path, star, type PairIcon } from './kit';

const W = '#ffffff';

/** 橫條、直條；weights 是每一條的寬度比例 */
const stripes = (across: boolean, colors: string, weights?: number[]) => {
  const list = colors.split(' ');
  const parts = weights ?? list.map(() => 1);
  const unit = (across ? 60 : 90) / parts.reduce((a, b) => a + b, 0);
  let from = 0;
  return list.map((c, i) => {
    const start = from;
    from += parts[i] * unit;
    const size = parts[i] * unit + 0.3; // 多一點點，中間才不會有縫
    return across ? <rect key={i} x="0" y={start} width="90" height={size} fill={c} /> : <rect key={i} x={start} y="0" width={size} height="60" fill={c} />;
  });
};
const rows = (colors: string, weights?: number[]) => stripes(true, colors, weights);
const cols = (colors: string, weights?: number[]) => stripes(false, colors, weights);
const full = (c: string) => box(0, 0, 90, 60, 0, c);
/** 北歐十字 */
const nordic = (bg: string, cross: string, inner?: string) => [
  full(bg),
  box(24, 0, inner ? 16 : 12, 60, 0, cross),
  box(0, inner ? 22 : 24, 90, inner ? 16 : 12, 0, cross),
  ...(inner ? [box(28, 0, 8, 60, 0, inner), box(0, 26, 90, 8, 0, inner)] : []),
];

/** 南韓國旗四個角落的卦：1 是連著的、0 是斷開的 */
const trigram = (turn: number, right: boolean, bars: number[]) =>
  at(
    `rotate(${turn} 45 30)`,
    ...bars.flatMap((solid, i) => {
      const x = (right ? 67.5 : 12.5) + i * 3.75;
      return solid ? [box(x, 22.5, 2.5, 15, 0, '#1b1b1b')] : [box(x, 22.5, 2.5, 6.8, 0, '#1b1b1b'), box(x, 30.7, 2.5, 6.8, 0, '#1b1b1b')];
    }),
  );
const TILT = 33.69;

const MAPLE = 'M24 1l5 9 5-3-2 12 7-7 1.500 4.500 7-1-2.500 8 3.500 2L36 35l1.500 4.500L25.300 38v9h-2.600v-9l-12.200 1.500L12 35-.500 25.500 3 23.500.500 15.500l7 1L9 12l7 7-2-12 5 3z';

const FLAGS: Record<string, ReactNode[]> = {
  日本: [full(W), dot(45, 30, 18, '#bc002d')],
  臺灣: [full('#e4002b'), box(0, 0, 45, 30, 0, '#000095'), at('translate(22.5 15)', around(12, path('M-2.600-6h5.200L0-12z', W), 0, 0), dot(0, 0, 6.6, '#000095'), dot(0, 0, 5.6, W))],
  南韓: [
    full(W),
    dot(45, 30, 15, '#0047a0'),
    at(`rotate(${TILT} 45 30)`, path('M30 30A15 15 0 0 1 60 30A7.5 7.5 0 0 0 45 30A7.5 7.5 0 0 1 30 30z', '#cd2e3a')),
    trigram(TILT, false, [1, 1, 1]),
    trigram(-TILT, true, [0, 1, 0]),
    trigram(-TILT, false, [1, 0, 1]),
    trigram(TILT, true, [0, 0, 0]),
  ],
  泰國: rows('#a51931 #f4f5f8 #2d2a4a #f4f5f8 #a51931', [1, 1, 2, 1, 1]),
  越南: [full('#da251d'), star(45, 31, 18, '#ffde00')],
  印尼: rows('#ce1126 #ffffff'),
  新加坡: [...rows('#ee2536 #ffffff'), dot(18, 15, 11, W), dot(22.5, 15, 10, '#ee2536'), ...[0, 1, 2, 3, 4].map((i) => star(29 + 6 * Math.sin((i * 2 * Math.PI) / 5), 15 - 6 * Math.cos((i * 2 * Math.PI) / 5), 2.9, W))],
  寮國: [...rows('#ce1126 #002868 #ce1126', [1, 2, 1]), dot(45, 30, 12, W)],
  孟加拉: [full('#006a4e'), dot(40.5, 30, 18, '#f42a41')],
  帛琉: [full('#4aadd6'), dot(39, 30, 17, '#ffde00')],
  法國: cols('#0055a4 #ffffff #ef4135'),
  德國: rows('#1b1b1b #dd0000 #ffce00'),
  英國: [
    full('#012169'),
    line('M0 0 90 60M90 0 0 60', W, 13, { strokeLinecap: 'butt' }),
    line('M0 0 90 60M90 0 0 60', '#c8102e', 5, { strokeLinecap: 'butt' }),
    line('M45 0v60M0 30h90', W, 20, { strokeLinecap: 'butt' }),
    line('M45 0v60M0 30h90', '#c8102e', 12, { strokeLinecap: 'butt' }),
  ],
  義大利: cols('#009246 #ffffff #ce2b37'),
  荷蘭: rows('#ae1c28 #ffffff #21468b'),
  比利時: cols('#1b1b1b #fae042 #ed2939'),
  愛爾蘭: cols('#169b62 #ffffff #ff883e'),
  瑞士: [full('#d52b1e'), box(39, 11, 12, 38, 0, W), box(26, 24, 38, 12, 0, W)],
  奧地利: rows('#ed2939 #ffffff #ed2939'),
  希臘: [...rows('#0d5eaf #ffffff #0d5eaf #ffffff #0d5eaf #ffffff #0d5eaf #ffffff #0d5eaf'), box(0, 0, 33.4, 33.4, 0, '#0d5eaf'), box(13.4, 0, 6.6, 33.4, 0, W), box(0, 13.4, 33.4, 6.6, 0, W)],
  瑞典: nordic('#006aa7', '#fecc00'),
  挪威: nordic('#ba0c2f', W, '#00205b'),
  丹麥: nordic('#c8102e', W),
  芬蘭: nordic(W, '#003580'),
  冰島: nordic('#02529c', W, '#dc1e35'),
  波蘭: rows('#ffffff #dc143c'),
  捷克: [...rows('#ffffff #d7141a'), path('M0 0 45 30 0 60z', '#11457e')],
  匈牙利: rows('#cd2a3e #ffffff #436f4d'),
  保加利亞: rows('#ffffff #00966e #d62612'),
  羅馬尼亞: cols('#002b7f #fcd116 #ce1126'),
  愛沙尼亞: rows('#0072ce #1b1b1b #ffffff'),
  立陶宛: rows('#fdb913 #006a44 #c1272d'),
  烏克蘭: rows('#0057b7 #ffd700'),
  俄羅斯: rows('#ffffff #0039a6 #d52b1e'),
  土耳其: [full('#e30a17'), dot(32, 30, 15, W), dot(36, 30, 12, '#e30a17'), at('rotate(-90 52 30)', star(52, 30, 8, W))],
  美國: [
    ...rows(Array.from({ length: 13 }, (_, i) => (i % 2 ? '#ffffff' : '#b22234')).join(' ')),
    box(0, 0, 40, 32.3, 0, '#3c3b6e'),
    ...[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].map((c) => star(5 + c * 7.5, 5 + r * 7.4, 2.8, W))),
  ],
  加拿大: [...cols('#d80621 #ffffff #d80621', [1, 2, 1]), at('translate(27 11.500) scale(.77)', path(MAPLE, '#d80621'))],
  古巴: [...rows('#002a8f #ffffff #002a8f #ffffff #002a8f'), path('M0 0 52 30 0 60z', '#cf142b'), star(17.3, 30, 10, W)],
  牙買加: [full('#fed100'), path('M12 0h66L45 22zM12 60h66L45 38z', '#009b3a'), path('M0 8v44l33-22zM90 8v44L57 30z', '#1b1b1b')],
  哥倫比亞: rows('#fcd116 #003893 #ce1126', [2, 1, 1]),
  智利: [...rows('#ffffff #d52b1e'), box(0, 0, 30, 30, 0, '#0039a6'), star(15, 15.5, 9, W)],
  祕魯: cols('#d91023 #ffffff #d91023'),
  巴西: [full('#009c3b'), path('M45 5 84 30 45 55 6 30z', '#ffdf00'), dot(45, 30, 13.5, '#002776'), line('M32.500 26.500c9-1.500 18 1.500 24.500 8', W, 2.8, { strokeLinecap: 'butt' }), dots([[40, 35], [45, 38], [50, 38.5], [38, 31]], 0.9, W)],
  奈及利亞: cols('#008751 #ffffff #008751'),
};

export const FLAG: PairIcon[] = PAIRS_FACES.flag.kinds.map((name) => ({
  ...icon(
    '#000000',
    <svg x="1" y="8.700" width="46" height="30.600" viewBox="0 0 90 60">
      {at('scale(1)', ...(FLAGS[name] ?? []))}
    </svg>,
    <rect x="1" y="8.700" width="46" height="30.600" fill="none" stroke="#b9c6d2" strokeWidth=".8" />,
  ),
  fit: 'wide',
}));
