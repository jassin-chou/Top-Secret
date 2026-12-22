/** 新版的棋盤與記號：圓圓的格子、有表情的飛機和船 */
import { useMemo } from 'react';
import { planeCells, type Cell } from '@planehunt/shared';
import type { CellProps, HighlightProps, PlaneShapeProps, PlaneVariant, ShipShapeProps, ShotProps } from './types';

const GAP = 0.05;
const TILE = 1 - GAP * 2;

/** 圓角方塊的路徑（全部的格子畫成同一條路徑，比幾百個元素省） */
function tilePath(x: number, y: number, r: number): string {
  const side = TILE - r * 2;
  const arc = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
  return `M${x + GAP + r} ${y + GAP}h${side}${arc(r, r)}v${side}${arc(-r, r)}h${-side}${arc(-r, -r)}v${-side}${arc(r, -r)}z`;
}

/** 一格一格的圓角小方塊；下緣的深色讓它看起來可以按 */
export function BoardPaper({ size }: { size: number }) {
  const d = useMemo(
    () => Array.from({ length: size * size }, (_, i) => tilePath(i % size, Math.floor(i / size), 0.24)).join(''),
    [size],
  );
  return (
    <>
      <path d={d} className="tile-shade" />
      <path d={d} className="tile" transform={`translate(0 -${GAP})`} />
    </>
  );
}

const EYE = 0.075;

/** 小小的臉：兩顆眼睛加微笑，永遠正著看 */
function Face({ x, y }: Cell) {
  return (
    <g className="face">
      <circle cx={x + 0.34} cy={y + 0.45} r={EYE} />
      <circle cx={x + 0.66} cy={y + 0.45} r={EYE} />
      <path d={`M${x + 0.42} ${y + 0.62}q.08 .09 .16 0`} />
    </g>
  );
}

/** 機頭：白色圓角方塊加一張臉 */
function FaceTile({ x, y }: Cell) {
  return (
    <>
      <rect x={x + 0.09} y={y + 0.09} width={0.82} height={0.82} rx={0.28} className="face-tile" />
      <Face x={x} y={y} />
    </>
  );
}

/** 相鄰的格子連成一整塊：每格一個圓角方塊，相鄰的地方再補滿 */
function Blob({ cells, className }: { cells: Cell[]; className: string }) {
  const has = new Set(cells.map((c) => `${c.x},${c.y}`));
  const at = (x: number, y: number) => has.has(`${x},${y}`);
  const i = 0.06;
  const w = 1 - i * 2;
  return (
    <g className={className}>
      {cells.map(({ x, y }) => (
        <g key={`${x},${y}`}>
          <rect x={x + i} y={y + i} width={w} height={w} rx={0.28} />
          {at(x + 1, y) && <rect x={x + 0.5} y={y + i} width={1} height={w} />}
          {at(x, y + 1) && <rect x={x + i} y={y + 0.5} width={w} height={1} />}
          {at(x + 1, y) && at(x, y + 1) && at(x + 1, y + 1) && <rect x={x + 0.5} y={y + 0.5} width={1} height={1} />}
        </g>
      ))}
    </g>
  );
}

/** 飛機和船共用：先畫一層帶框線的當外框，再蓋上本體 */
function Piece({ cells, kind, variant }: { cells: Cell[]; kind: 'plane' | 'ship'; variant: PlaneVariant }) {
  return (
    <>
      <Blob cells={cells} className={`blob-edge blob-edge--${kind}`} />
      <Blob cells={cells} className={`blob blob--${kind} blob--${variant}`} />
    </>
  );
}

export function PlaneShape({ plane, shape, variant = 'mine' }: PlaneShapeProps) {
  const cells = planeCells(plane, shape);
  return (
    <g className={`piece piece--${variant}`}>
      <Piece cells={cells} kind="plane" variant={variant} />
      <FaceTile x={cells[0].x} y={cells[0].y} />
    </g>
  );
}

export function ShipShape({ plane, shape, variant = 'mine' }: ShipShapeProps) {
  const cells = planeCells(plane, shape);
  return (
    <g className={`piece piece--${variant} piece--ship`}>
      <Piece cells={cells} kind="ship" variant={variant} />
      <Face x={cells[0].x} y={cells[0].y} />
      {cells.slice(1).map((c) => (
        <circle key={`${c.x},${c.y}`} cx={c.x + 0.5} cy={c.y + 0.5} r={0.13} className="porthole" />
      ))}
    </g>
  );
}

/** 開火結果：整格換顏色。灰色叉叉＝沒打中、綠色圈圈＝打中、紅底白字＝機頭 */
export function ShotMark({ shot, fresh = false }: ShotProps) {
  const { x, y } = shot;
  const r = shot.r === 'hit' || shot.r === 'sunk' ? 'body' : shot.r;
  return (
    <g className={`hit hit--${r}${fresh ? ' is-fresh' : ''}`}>
      <rect x={x + GAP} y={y + GAP} width={TILE} height={TILE} rx={0.24} className="hit-tile" />
      {r === 'miss' && <path d={`M${x + 0.34} ${y + 0.34}l.32 .32m0 -.32l-.32 .32`} className="hit-cross" />}
      {r === 'body' && <circle cx={x + 0.5} cy={y + 0.5} r={0.2} className="hit-ring" />}
      {r === 'head' && (
        <text x={x + 0.5} y={y + 0.69} className="hit-text" textAnchor="middle">
          頭
        </text>
      )}
    </g>
  );
}

/** 規則保證一定是空的格子：淡淡的小點 */
export function EmptyHint({ cell }: CellProps) {
  return <circle className="empty-dot" cx={cell.x + 0.5} cy={cell.y + 0.5} r={0.08} />;
}

/** 自己的推理筆記：橘色小點 */
export function PencilMark({ cell }: CellProps) {
  return <circle className="note-dot" cx={cell.x + 0.5} cy={cell.y + 0.5} r={0.13} />;
}

/** 瞄準位置、對手最新一發、不能打的格子 */
export function Highlight({ cell, kind = 'aim' }: HighlightProps) {
  return <rect x={cell.x + GAP} y={cell.y + GAP} width={TILE} height={TILE} rx={0.24} className={`glow glow--${kind}`} />;
}
