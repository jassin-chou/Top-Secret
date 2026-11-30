/**
 * 跳棋棋盤（六角星，121 個洞）。
 * 自己的角落永遠轉到畫面下方；可以點自己的棋子、再點亮起來的洞走過去。
 */
import { useMemo } from 'react';
import { CELLS, cellXY, cornerTriangle, seatRotation, targetCorner } from '@planehunt/shared';

/** 依加入順序的棋子顏色：筆跡藍、印章紅、打中綠 */
export const CHECKER_COLORS = ['#223f94', '#cf2338', '#1d8a4e'];
export const CHECKER_COLOR_NAMES = ['藍', '紅', '綠'];

export interface BoardPlayer {
  seat: number;
  cells: number[];
  /** 顏色索引（CHECKER_COLORS） */
  color: number;
  /** 離開的人棋子已經收走，終點也不用標 */
  left?: boolean;
}

interface Props {
  players: BoardPlayer[];
  /** 從誰的角度看（這個座位轉到下方） */
  viewSeat: number;
  /** 可以點的棋子（輪到自己時是自己的棋子） */
  selectable?: number[];
  selected?: number | null;
  /** 選了棋子之後可以走到的洞 */
  targets?: number[];
  lastPath?: number[] | null;
  /** 最後一步是誰走的（顏色） */
  lastColor?: number;
  onCell?(cell: number): void;
  label: string;
  /** 示意圖用：小一點、不能點 */
  small?: boolean;
  /** 每人幾顆棋子：決定起點、終點區畫多大 */
  pieces?: number;
  /** 「自己跳」模式：每個洞都可以點（不標出能走的位置） */
  openClick?: boolean;
}

const R_HOLE = 0.13;
const R_PEG = 0.4;

export function CheckersBoard({
  players,
  viewSeat,
  selectable = [],
  selected = null,
  targets = [],
  lastPath = null,
  lastColor = 0,
  onCell,
  label,
  small = false,
  pieces = 10,
  openClick = false,
}: Props) {
  const owner = useMemo(() => {
    const m = new Map<number, number>();
    players.forEach((p) => p.cells.forEach((c) => m.set(c, p.color)));
    return m;
  }, [players]);
  const canPick = new Set(selectable);
  const canGo = new Set(targets);
  const rot = seatRotation(viewSeat);
  const xy = (c: number) => cellXY(c);
  const tri = (k: number) => {
    const corners = cornerTriangle(k, pieces);
    const cx = corners.reduce((s, i) => s + xy(i).x, 0) / 3;
    const cy = corners.reduce((s, i) => s + xy(i).y, 0) / 3;
    // 三角形往外撐一點，把洞包在裡面（小三角形撐多一點）
    const grow = pieces === 6 ? 1.45 : 1.32;
    return corners
      .map((c) => {
        const { x, y } = xy(c);
        return `${cx + (x - cx) * grow},${cy + (y - cy) * grow}`;
      })
      .join(' ');
  };
  const landing = lastPath ? lastPath[lastPath.length - 1] : null;

  return (
    <svg
      className={`ck-board${small ? ' ck-board--small' : ''}`}
      viewBox="-7.6 -7.6 15.2 15.2"
      role="img"
      aria-label={label}
    >
      <g transform={`rotate(${rot})`}>
        {/* 每個人的起點塗淡色、終點畫虛線框 */}
        {players.map((p) => (
          <g key={`zone-${p.seat}`}>
            {!p.left && (
              <polygon points={tri(p.seat)} className="ck-zone" style={{ fill: CHECKER_COLORS[p.color] }} />
            )}
            {!p.left && (
              <polygon points={tri(targetCorner(p.seat))} className="ck-goal" style={{ stroke: CHECKER_COLORS[p.color] }} />
            )}
          </g>
        ))}

        {lastPath && lastPath.length > 1 && (
          <polyline
            key={lastPath.join('-')}
            className="ck-trail"
            points={lastPath.map((c) => `${xy(c).x},${xy(c).y}`).join(' ')}
            style={{ stroke: CHECKER_COLORS[lastColor] }}
          />
        )}
        {lastPath && (
          <circle className="ck-from" cx={xy(lastPath[0]).x} cy={xy(lastPath[0]).y} r={R_PEG * 0.72} style={{ stroke: CHECKER_COLORS[lastColor] }} />
        )}

        {CELLS.map((_, c) => {
          const { x, y } = xy(c);
          const who = owner.get(c);
          const pick = canPick.has(c);
          const go = canGo.has(c);
          const interactive = !small && (pick || go || (openClick && who === undefined));
          const name = `第 ${c + 1} 個洞`;
          return (
            <g
              key={c}
              className={`ck-cell${pick ? ' is-pickable' : ''}${selected === c ? ' is-selected' : ''}${go ? ' is-target' : ''}`}
              role={interactive ? 'button' : undefined}
              tabIndex={interactive ? 0 : undefined}
              aria-label={interactive ? (who === undefined ? `走到${name}` : `選這顆棋子（${name}）`) : undefined}
              data-cell={c}
              onClick={interactive ? () => onCell?.(c) : undefined}
              onKeyDown={
                interactive
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onCell?.(c);
                      }
                    }
                  : undefined
              }
            >
              {/* 點擊範圍比洞大一點，手機比較好點 */}
              {interactive && <circle cx={x} cy={y} r={0.5} className="ck-hit" />}
              {who === undefined ? (
                <circle cx={x} cy={y} r={go ? R_PEG * 0.62 : R_HOLE} className={go ? 'ck-dest' : 'ck-hole'} />
              ) : (
                <circle
                  cx={x}
                  cy={y}
                  r={R_PEG}
                  className={`ck-peg${c === landing ? ' is-landed' : ''}`}
                  style={{ fill: CHECKER_COLORS[who] }}
                />
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
