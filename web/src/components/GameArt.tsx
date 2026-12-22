/** 新版的遊戲插圖：每種玩法一張，都帶一張小小的臉 */
import type { ReactNode } from 'react';
import type { GameMode } from '@planehunt/shared';

const INK = '#1f2a3c';

/** 飛機：跟棋盤上的飛機同一個形狀 */
export function PlaneArt({ body = '#12a594', shade = '#0b7568', window = '#ffffff' }: { body?: string; shade?: string; window?: string }) {
  const d = 'M2.3.3h.4v1h2v.4h-2v1.6h1v.4H1.3v-.4h1V1.7H.3v-.4h2z';
  return (
    <>
      <path d={d} transform="translate(0 .1)" fill={shade} stroke={shade} strokeWidth=".56" strokeLinejoin="round" />
      <path d={d} fill={body} stroke={body} strokeWidth=".56" strokeLinejoin="round" />
      <rect x="2.1" y=".1" width=".8" height=".8" rx=".28" fill="#ffffff" />
      <g fill={INK}>
        <circle cx="2.33" cy=".48" r=".075" />
        <circle cx="2.67" cy=".48" r=".075" />
      </g>
      <path d="M2.43.6q.07.08.14 0" fill="none" stroke={INK} strokeWidth=".05" strokeLinecap="round" />
      <g fill="#f9a8a0">
        <circle cx="2.22" cy=".62" r=".07" />
        <circle cx="2.78" cy=".62" r=".07" />
      </g>
      <g fill={window}>
        <circle cx=".6" cy="1.5" r=".12" />
        <circle cx="4.4" cy="1.5" r=".12" />
      </g>
    </>
  );
}

const ART: Record<GameMode, ReactNode> = {
  plane: (
    <g transform="translate(3 9) scale(13.2)">
      <PlaneArt />
    </g>
  ),
  ship: (
    <>
      <path d="M35 15h7v12h-7z" fill="#ffffff" stroke="#f0761b" strokeWidth="2" />
      <path d="M34 19h9v9h-9z" fill="#f0761b" />
      <rect x="22" y="26" width="29" height="16" rx="6" fill="#ffd9a8" />
      <path d="M7 40h58c0 11-7 18-17 18H23C13 58 7 51 7 40z" fill="#4377d1" stroke="#4377d1" strokeWidth="3" strokeLinejoin="round" />
      <g fill="#ffffff">
        <circle cx="29" cy="47" r="2.4" />
        <circle cx="43" cy="47" r="2.4" />
      </g>
      <path d="M33.5 50q2.5 2.5 5 0" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
      <path d="M4 65q5-4 10 0t10 0 10 0 10 0 10 0 10 0" fill="none" stroke="#a9d9ee" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  ab: (
    <g transform="rotate(-8 36 36)" fontWeight="800" fontSize="19" textAnchor="middle">
      <rect x="6" y="6" width="28" height="28" rx="9" fill="#e6eef2" />
      <rect x="38" y="6" width="28" height="28" rx="9" fill="#12a594" />
      <rect x="6" y="38" width="28" height="28" rx="9" fill="#e6eef2" />
      <rect x="38" y="38" width="28" height="28" rx="9" fill="#f6a516" />
      <text x="20" y="27" fill={INK}>
        2
      </text>
      <text x="52" y="27" fill="#ffffff">
        A
      </text>
      <text x="20" y="59" fill={INK}>
        1
      </text>
      <text x="52" y="59" fill="#ffffff">
        B
      </text>
    </g>
  ),
  range: (
    <>
      <path d="M47 22c2-8 9-10 14-6" fill="none" stroke="#b98a5e" strokeWidth="3.5" strokeLinecap="round" />
      <path d="m62 6 1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z" fill="#f6a516" />
      <rect x="37" y="17" width="14" height="10" rx="3.5" transform="rotate(38 44 22)" fill="#4a566b" />
      <circle cx="32" cy="42" r="24" fill="#33415a" />
      <path d="M17 34a17 17 0 0 1 8-9" fill="none" stroke="#7c8ba5" strokeWidth="3.5" strokeLinecap="round" />
      <g fill="#ffffff">
        <circle cx="25" cy="42" r="3" />
        <circle cx="39" cy="42" r="3" />
      </g>
      <path d="M28.5 48.5q3.5-3.5 7 0" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  color: (
    <>
      <circle cx="20" cy="21" r="14.5" fill="#e5575a" />
      <circle cx="52" cy="21" r="14.5" fill="#f6a516" />
      <circle cx="20" cy="53" r="14.5" fill="#4377d1" />
      <circle cx="52" cy="53" r="14.5" fill="#12a594" />
      <path d="M12 18a9 9 0 0 1 5-5M44 18a9 9 0 0 1 5-5M12 50a9 9 0 0 1 5-5M44 50a9 9 0 0 1 5-5" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" opacity=".7" />
      <g fill={INK}>
        <circle cx="47.5" cy="54" r="2" />
        <circle cx="56.5" cy="54" r="2" />
      </g>
      <path d="M50 58q2 2 4 0" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  checkers: (
    <>
      <g fill="#e6eef2">
        <circle cx="12" cy="58" r="7" />
        <circle cx="60" cy="58" r="7" />
        <circle cx="24" cy="38" r="7" />
        <circle cx="48" cy="38" r="7" />
      </g>
      <path d="M12 50C14 20 46 6 59 34" fill="none" stroke="#f0761b" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 7" />
      <circle cx="36" cy="56" r="12" fill="#12a594" />
      <path d="M29 53a7 7 0 0 1 4-4" fill="none" stroke="#a7e3da" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="60" cy="42" r="11.5" fill="#e5575a" />
      <g fill="#ffffff">
        <circle cx="56.5" cy="42" r="1.9" />
        <circle cx="64" cy="42" r="1.9" />
      </g>
      <path d="M58.5 45.5q1.8 1.8 3.5 0" fill="none" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" />
    </>
  ),
  gomoku: (
    <>
      <rect x="3" y="3" width="66" height="66" rx="16" fill="#f7dfb4" />
      <path d="M16 9v54M36 9v54M56 9v54M9 16h54M9 36h54M9 56h54" stroke="#d9b67c" strokeWidth="2" strokeLinecap="round" />
      <g fill="#33415a">
        <circle cx="16" cy="56" r="9" />
        <circle cx="36" cy="36" r="9" />
        <circle cx="56" cy="16" r="9" />
      </g>
      <g fill="#ffffff">
        <circle cx="16" cy="16" r="9" />
        <circle cx="56" cy="56" r="9" />
        <circle cx="33" cy="35.5" r="1.6" />
        <circle cx="39" cy="35.5" r="1.6" />
      </g>
      <path d="M34.5 38.8q1.5 1.5 3 0" fill="none" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
};

export function GameArt({ mode, className = 'game-art' }: { mode: GameMode; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 72 72" aria-hidden="true" focusable="false">
      {ART[mode]}
    </svg>
  );
}
