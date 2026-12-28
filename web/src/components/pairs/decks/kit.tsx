/**
 * 畫牌面圖案的小工具（48×48，全部自己畫的）。
 *
 * 每個圖案最多四個顏色：A 主色、B、C、D，再加眼睛和細線的深色 K、白色 W。
 * 「單色」就是把這幾個顏色換成同一個顏色的深淺，所以圖案不用畫兩份。
 * 塗滿、不加外框；動物只有眼睛和鼻子，沒有表情。
 */
import { cloneElement, isValidElement, type ReactNode, type SVGProps } from 'react';

export interface PairIcon {
  c: [a: string, b?: string, c?: string, d?: string];
  art: ReactNode;
  /** round：畫滿整張的圖樣，四個角修圓；wide：扁的圖，放寬一點 */
  fit?: 'round' | 'wide';
}

export const A = 'var(--a)';
export const B = 'var(--b)';
export const C = 'var(--c)';
export const D = 'var(--d)';
export const K = 'var(--k)';
export const W = '#ffffff';

/** 攤平成一排，key 照順序重編 */
const spread = (nodes: ReactNode[]) => ((nodes as unknown[]).flat(4) as ReactNode[]).map((node, i) => (isValidElement(node) ? cloneElement(node, { key: i }) : node));

/** 一個圖案。colors 用空白隔開，照 A B C D 的順序；後面的疊在前面的上面 */
export function icon(colors: string, ...art: ReactNode[]): PairIcon {
  return { c: colors.split(' ') as PairIcon['c'], art: <g>{spread(art)}</g> };
}

export const path = (d: string, fill: string, more?: SVGProps<SVGPathElement>) => <path d={d} fill={fill} {...more} />;
export const dot = (x: number, y: number, r: number, fill: string) => <circle cx={x} cy={y} r={r} fill={fill} />;
export const dots = (list: Array<[number, number]>, r: number, fill: string) => list.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={r} fill={fill} />);
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, turn = 0) => (
  <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={fill} transform={turn ? `rotate(${turn} ${x} ${y})` : undefined} />
);
export const box = (x: number, y: number, w: number, h: number, r: number, fill: string, turn = 0) => (
  <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} transform={turn ? `rotate(${turn} ${x + w / 2} ${y + h / 2})` : undefined} />
);
export const line = (d: string, stroke: string, w = 2.4, more?: SVGProps<SVGPathElement>) => (
  <path d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" {...more} />
);
/** 空心的圈 */
export const hoop = (x: number, y: number, r: number, stroke: string, w: number) => <circle cx={x} cy={y} r={r} fill="none" stroke={stroke} strokeWidth={w} />;
export const shine = (d: string) => <path d={d} fill="none" stroke={W} strokeWidth={2.6} strokeLinecap="round" opacity={0.55} />;
export const eyes = (x: number, y: number, r = 2) => dots([[24 - x, y], [24 + x, y]], r, K);
export const wheel = (x: number, y: number, r: number, hub = '#dfe6ee') => [<circle key="t" cx={x} cy={y} r={r} fill={K} />, <circle key="h" cx={x} cy={y} r={r * 0.42} fill={hub} />];

/** 整組一起轉或移動 */
export const at = (transform: string, ...nodes: ReactNode[]) => <g transform={transform}>{spread(nodes)}</g>;
/** 繞著一點排一圈 */
export const around = (n: number, node: ReactNode, x = 24, y = 24, from = 0) =>
  Array.from({ length: n }, (_, i) => (
    <g key={i} transform={`rotate(${from + (i * 360) / n} ${x} ${y})`}>
      {node}
    </g>
  ));

const starPath = (x: number, y: number, r: number, inner = 0.45) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    const d = i % 2 ? r * inner : r;
    return `${(x + d * Math.cos(a)).toFixed(2)} ${(y + d * Math.sin(a)).toFixed(2)}`;
  }).join('L')}z`;
export const star = (x: number, y: number, r: number, fill: string) => path(starPath(x, y, r), fill);

/** 牌面上的字（福、麻將、象棋） */
export const glyph = (text: string, x: number, y: number, size: number, fill: string) => (
  <text x={x} y={y} fontSize={size} fontWeight={800} textAnchor="middle" dominantBaseline="central" fill={fill}>
    {text}
  </text>
);
