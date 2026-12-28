/** 新版的遊戲插圖：每種玩法一張。飛機和「A」的方塊跟著主色走，其他是固定的顏色 */
import type { ReactNode } from 'react';
import type { GameMode } from '@planehunt/shared';

const INK = '#1f2a3c';

/** 飛機：跟棋盤上的飛機同一個形狀。window 是機頭和機翼上小窗的顏色 */
export function PlaneArt({ body = 'var(--brand)', shade = 'var(--brand-shade)', window = '#ffffff' }: { body?: string; shade?: string; window?: string }) {
  const d = 'M2.3.3h.4v1h2v.4h-2v1.6h1v.4H1.3v-.4h1V1.7H.3v-.4h2z';
  return (
    <>
      <path d={d} transform="translate(0 .1)" fill={shade} stroke={shade} strokeWidth=".56" strokeLinejoin="round" />
      <path d={d} fill={body} stroke={body} strokeWidth=".56" strokeLinejoin="round" />
      <g fill={window}>
        <rect x="2.26" y=".28" width=".48" height=".4" rx=".17" />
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
        <circle cx="24" cy="48" r="2.6" />
        <circle cx="36" cy="48" r="2.6" />
        <circle cx="48" cy="48" r="2.6" />
      </g>
      <path d="M4 65q5-4 10 0t10 0 10 0 10 0 10 0 10 0" fill="none" stroke="#a9d9ee" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  ab: (
    <g transform="rotate(-8 36 36)" fontWeight="800" fontSize="19" textAnchor="middle">
      <rect x="6" y="6" width="28" height="28" rx="9" fill="#e6eef2" />
      <rect x="38" y="6" width="28" height="28" rx="9" fill="var(--brand)" />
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
    </>
  ),
  color: (
    <>
      <circle cx="20" cy="21" r="14.5" fill="#e5575a" />
      <circle cx="52" cy="21" r="14.5" fill="#f6a516" />
      <circle cx="20" cy="53" r="14.5" fill="#4377d1" />
      <circle cx="52" cy="53" r="14.5" fill="#12a594" />
      <path d="M12 18a9 9 0 0 1 5-5M44 18a9 9 0 0 1 5-5M12 50a9 9 0 0 1 5-5M44 50a9 9 0 0 1 5-5" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" opacity=".7" />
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
      <path d="M53 39a7 7 0 0 1 4-4" fill="none" stroke="#f6b7b8" strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  trio: (
    <>
      <rect x="8" y="17" width="29" height="42" rx="8" transform="rotate(-14 22 38)" fill="#e5575a" />
      <rect x="35" y="17" width="29" height="42" rx="8" transform="rotate(14 50 38)" fill="#4377d1" />
      <rect x="20" y="8" width="32" height="46" rx="9" fill="#ffffff" />
      <rect x="22" y="10" width="28" height="42" rx="7.5" fill="#f6a516" />
      <text x="36" y="41" fill="#ffffff" fontWeight="800" fontSize="27" textAnchor="middle">
        7
      </text>
    </>
  ),
  davinci: (
    <>
      <g fontWeight="800" fontSize="19" textAnchor="middle">
        <rect x="4" y="16" width="20" height="36" rx="6" fill="#33415a" />
        <text x="14" y="41" fill="#ffffff">
          3
        </text>
        <rect x="26" y="16" width="20" height="36" rx="6" fill="#dfe7ec" />
        <text x="36" y="41" fill="var(--ink)">
          ?
        </text>
        <rect x="48" y="16" width="20" height="36" rx="6" fill="#33415a" />
        <text x="58" y="41" fill="#ffffff">
          8
        </text>
      </g>
      <rect x="2" y="56" width="68" height="6" rx="3" fill="#d9b67c" />
    </>
  ),
  pairs: (
    <>
      <rect x="21" y="6" width="30" height="42" rx="8" fill="var(--brand)" />
      <g fill="#ffffff" opacity=".45">
        <circle cx="30" cy="14" r="2.2" />
        <circle cx="42" cy="14" r="2.2" />
        <circle cx="36" cy="20" r="2.2" />
      </g>
      <g stroke="#dfe7ec" strokeWidth="2">
        <rect x="6" y="23" width="29" height="42" rx="8" transform="rotate(-8 20 44)" fill="#ffffff" />
        <rect x="37" y="23" width="29" height="42" rx="8" transform="rotate(8 52 44)" fill="#ffffff" />
      </g>
      <path d="M0 10C-11 3-11-8-4-8-1.500-8 0-6 0-4.500 0-6 1.500-8 4-8 11-8 11 3 0 10z" transform="translate(20.500 44) rotate(-8)" fill="#e5575a" />
      <path d="M0 10C-11 3-11-8-4-8-1.500-8 0-6 0-4.500 0-6 1.500-8 4-8 11-8 11 3 0 10z" transform="translate(51.500 44) rotate(8)" fill="#e5575a" />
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
      </g>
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
