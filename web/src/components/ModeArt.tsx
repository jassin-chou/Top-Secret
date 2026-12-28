/** 每種玩法的小圖。經典版是筆畫的示意圖，新版是填色的插圖 */
import type { ReactNode } from 'react';
import { CLASSIC_SHAPE, type GameMode } from '@planehunt/shared';
import { themed } from '../theme/theme';
import { ShipIcon } from './Fleet';
import { GameArt } from './GameArt';
import { PegRow } from './Pegs';
import { ShapePreview } from './ShapePreview';

/** 首頁卡片上的小跳棋：一個三角形的棋子 */
function CheckersMini() {
  return (
    <svg className="mode-big-ck" viewBox="5 0 42 37" aria-hidden="true">
      {[
        [26, 6],
        [19, 18],
        [33, 18],
        [12, 30],
        [26, 30],
        [40, 30],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="5.2" fill={i === 0 ? 'var(--red)' : 'var(--ink)'} />
      ))}
      <path d="M26 30 Q33 22 40 30" fill="none" stroke="var(--red)" strokeWidth="1.6" strokeDasharray="2.5 2.5" />
    </svg>
  );
}

/** 首頁卡片上的小五子棋：一排黑子連成五顆，旁邊夾著白子 */
export function GomokuMini() {
  const black = [
    [8, 30],
    [16, 23],
    [24, 16],
    [32, 9],
    [40, 2],
  ];
  const white = [
    [16, 9],
    [24, 30],
    [32, 23],
  ];
  return (
    <svg className="mode-big-ck gm-mini" viewBox="0 -4 48 40" aria-hidden="true">
      {[2, 9, 16, 23, 30].map((v) => (
        <g key={v}>
          <line x1="2" y1={v} x2="46" y2={v} stroke="var(--grid-strong)" strokeWidth="0.8" />
          <line x1={v + 6} y1="-2" x2={v + 6} y2="34" stroke="var(--grid-strong)" strokeWidth="0.8" />
        </g>
      ))}
      {white.map(([x, y], i) => (
        <circle key={`w${i}`} cx={x} cy={y} r="3.4" fill="#ffffff" stroke="var(--ink)" strokeWidth="1.2" />
      ))}
      {black.map(([x, y], i) => (
        <circle key={`b${i}`} cx={x} cy={y} r="3.6" fill="var(--ink-deep, #1b2a5e)" />
      ))}
      <line x1="8" y1="30" x2="40" y2="2" stroke="var(--red)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** 首頁卡片上的三張一樣的牌、一排黑白牌（字用圖畫，縮放才不會跑掉） */
function TrioMini() {
  return (
    <svg className="mode-big-ck" viewBox="0 0 54 36" aria-hidden="true">
      {[1, 19, 37].map((x) => (
        <g key={x}>
          <rect x={x} y="4" width="16" height="26" rx="3" fill="#ffffff" stroke="var(--ink)" strokeWidth="1.5" />
          <text x={x + 8} y="22" textAnchor="middle" fontSize="14" fill="var(--red)">
            7
          </text>
        </g>
      ))}
    </svg>
  );
}

function DavinciMini() {
  return (
    <svg className="mode-big-ck" viewBox="0 0 54 36" aria-hidden="true">
      {['3', '?', '8'].map((s, i) => (
        <g key={s}>
          <rect x={1 + i * 18} y="4" width="16" height="26" rx="3" fill={i === 1 ? '#ffffff' : 'var(--ink-deep)'} stroke="var(--ink-deep)" strokeWidth="1.5" />
          <text x={9 + i * 18} y="22" textAnchor="middle" fontSize="13" fill={i === 1 ? 'var(--red)' : '#ffffff'}>
            {s}
          </text>
        </g>
      ))}
    </svg>
  );
}

function PairsMini() {
  const heart = 'M0 5C-6 1-6-5-2-5-.8-5 0-4 0-3 0-4 .8-5 2-5 6-5 6 1 0 5z';
  return (
    <svg className="mode-big-ck" viewBox="0 0 54 36" aria-hidden="true">
      {[1, 19, 37].map((x, i) => (
        <g key={x}>
          <rect x={x} y="4" width="16" height="26" rx="3" fill={i === 1 ? 'var(--ink)' : '#ffffff'} stroke="var(--ink)" strokeWidth="1.5" />
          {i === 1 ? <circle cx={x + 8} cy="17" r="3" fill="#ffffff" /> : <path d={heart} transform={`translate(${x + 8} 17)`} fill="var(--red)" />}
        </g>
      ))}
    </svg>
  );
}

const CLASSIC_ART: Record<GameMode, ReactNode> = {
  plane: <ShapePreview shape={CLASSIC_SHAPE} decorative />,
  ship: (
    <span className="mode-big-ships">
      <ShipIcon len={4} />
      <ShipIcon len={3} />
      <ShipIcon len={2} />
    </span>
  ),
  ab: (
    <span className="mode-big-ab">
      <span className="code-tiles code-tiles--sm">
        {['1', 'A', '2', 'B'].map((c, i) => (
          <span key={i} className={`code-tile${i % 2 ? ' is-letter' : ''}`}>
            {c}
          </span>
        ))}
      </span>
    </span>
  ),
  range: (
    <span className="mode-big-range">
      <span className="code-tile">35</span>
      <span className="mode-big-range-sep">～</span>
      <span className="code-tile">72</span>
    </span>
  ),
  color: <PegRow code="0425" length={4} label="彩色珠子" />,
  checkers: <CheckersMini />,
  gomoku: <GomokuMini />,
  trio: <TrioMini />,
  davinci: <DavinciMini />,
  pairs: <PairsMini />,
};

function ClassicModeArt({ mode }: { mode: GameMode }) {
  return CLASSIC_ART[mode];
}

export const ModeArt = themed<{ mode: GameMode }>({ classic: ClassicModeArt, fresh: GameArt });
