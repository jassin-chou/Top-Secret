/**
 * 五子棋的棋盤：線的交叉點下黑白子。
 * - 滑鼠：移上去先看到半透明的棋子，點一下就下
 * - 手機：第一下先「預下」（半透明＋確認按鈕由外面顯示），再點同一點才真的下，避免手指點歪
 * - 鍵盤：方向鍵移動、Enter 下
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { pointLabel, pointX, pointY, starPoints } from '@planehunt/shared';

export interface GomokuStoneView {
  c: number;
  black: boolean;
  /** 第幾手（重播時顯示） */
  no?: number;
}

interface Props {
  size: number;
  stones: GomokuStoneView[];
  /** 最後一手（畫一個紅點） */
  last?: number | null;
  /** 連成五顆的那一排 */
  winLine?: number[] | null;
  /** 輪到我下時才可以點 */
  canPlay?: boolean;
  /** 我下的是黑子嗎（半透明預覽用） */
  black?: boolean;
  /** 手機「預下」的那一點 */
  pending?: number | null;
  /** 點了一個空的點；touch：是手指（或觸控筆）點的，不是滑鼠或鍵盤 */
  onPick?(c: number, touch: boolean): void;
  /** 在棋子上標出第幾手 */
  numbers?: boolean;
  label: string;
}

const LETTERS = 'ABCDEFGHJKLMNOPQRST';

export function GomokuBoard({ size, stones, last = null, winLine = null, canPlay = false, black = true, pending = null, onPick, numbers = false, label }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  /** 最近一次按下去的是滑鼠還是手指（看實際的點法，不猜裝置） */
  const pointerKind = useRef<string>('mouse');
  const [hover, setHover] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const taken = new Set(stones.map((s) => s.c));
  const center = Math.floor(size / 2) * size + Math.floor(size / 2);

  // 換人下的時候把滑鼠預覽清掉
  useEffect(() => {
    if (!canPlay) setHover(null);
  }, [canPlay]);

  /** 從畫面座標找最近的交叉點 */
  const pointAt = (e: { clientX: number; clientY: number }): number | null => {
    const el = svg.current;
    if (!el) return null;
    const m = el.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const x = Math.round(p.x - 1);
    const y = Math.round(p.y - 1);
    if (x < 0 || y < 0 || x >= size || y >= size) return null;
    return y * size + x;
  };

  const pick = (c: number | null, touch: boolean) => {
    if (c === null || !canPlay || taken.has(c)) return;
    onPick?.(c, touch);
  };

  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!canPlay) return;
    const cur = cursor ?? pending ?? center;
    const x = pointX(cur, size);
    const y = pointY(cur, size);
    const move: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (move[e.key]) {
      e.preventDefault();
      const [dx, dy] = move[e.key];
      const nx = Math.min(size - 1, Math.max(0, x + dx));
      const ny = Math.min(size - 1, Math.max(0, y + dy));
      setCursor(ny * size + nx);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick(cur, false);
    }
  };

  const lines = [];
  for (let i = 0; i < size; i++) {
    lines.push(<line key={`h${i}`} x1={1} y1={1 + i} x2={size} y2={1 + i} className="gm-line" />);
    lines.push(<line key={`v${i}`} x1={1 + i} y1={1} x2={1 + i} y2={size} className="gm-line" />);
  }
  const ghost = canPlay ? (pending ?? hover) : null;
  const win = winLine && winLine.length >= 2 ? [winLine[0], winLine[winLine.length - 1]] : null;
  const focusAt = canPlay && cursor !== null ? cursor : null;

  return (
    <svg
      ref={svg}
      className={`gm-board${canPlay ? ' is-playable' : ''}`}
      viewBox={`0 0 ${size + 1} ${size + 1}`}
      role="img"
      aria-label={label}
      tabIndex={canPlay ? 0 : -1}
      onKeyDown={onKey}
      onBlur={() => setCursor(null)}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' && canPlay) {
          const c = pointAt(e);
          setHover(c !== null && !taken.has(c) ? c : null);
        }
      }}
      onPointerLeave={() => setHover(null)}
      onPointerDown={(e) => {
        pointerKind.current = e.pointerType;
      }}
      onClick={(e) => pick(pointAt(e), pointerKind.current !== 'mouse')}
    >
      <rect x={0.03} y={0.03} width={size + 0.94} height={size + 0.94} rx={0.3} className="gm-wood" />
      {lines}
      <rect x={1} y={1} width={size - 1} height={size - 1} className="gm-frame" />
      {starPoints(size).map((c) => (
        <circle key={c} cx={1 + pointX(c, size)} cy={1 + pointY(c, size)} r={0.11} className="gm-star" />
      ))}
      {Array.from({ length: size }, (_, i) => (
        <g key={`l${i}`} className="gm-coord" aria-hidden="true">
          <text x={1 + i} y={0.42} textAnchor="middle">
            {LETTERS[i]}
          </text>
          <text x={0.42} y={1 + i + 0.13} textAnchor="middle">
            {i + 1}
          </text>
        </g>
      ))}
      {stones.map((s) => {
        const x = 1 + pointX(s.c, size);
        const y = 1 + pointY(s.c, size);
        return (
          <g key={s.c}>
            <circle cx={x} cy={y} r={0.44} className={s.black ? 'gm-stone gm-black' : 'gm-stone gm-white'} />
            {numbers && s.no !== undefined && (
              <text x={x} y={y + 0.13} textAnchor="middle" className={`gm-no${s.black ? ' on-black' : ''}`}>
                {s.no}
              </text>
            )}
          </g>
        );
      })}
      {last !== null && !numbers && <circle cx={1 + pointX(last, size)} cy={1 + pointY(last, size)} r={0.13} className="gm-last" />}
      {win && (
        <line
          x1={1 + pointX(win[0], size)}
          y1={1 + pointY(win[0], size)}
          x2={1 + pointX(win[1], size)}
          y2={1 + pointY(win[1], size)}
          className="gm-win"
        />
      )}
      {ghost !== null && !taken.has(ghost) && (
        <circle cx={1 + pointX(ghost, size)} cy={1 + pointY(ghost, size)} r={0.44} className={`gm-ghost ${black ? 'gm-black' : 'gm-white'}`} />
      )}
      {focusAt !== null && (
        <rect x={pointX(focusAt, size) + 0.5} y={pointY(focusAt, size) + 0.5} width={1} height={1} rx={0.2} className="gm-cursor">
          <title>{pointLabel(focusAt, size)}</title>
        </rect>
      )}
    </svg>
  );
}
