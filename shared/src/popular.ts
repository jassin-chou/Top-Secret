/**
 * 全站熱門遊戲：最近 7 天哪種遊戲最多人玩。
 *
 * 每打完一局，把「幾個真人玩了這一局」加到當天那種遊戲上（跟電腦練習也算 1 人次）。
 * 只記數字，不記是誰玩的。資料還太少時，改用玩家戰績裡以前跟真人對戰的場數來排。
 */
import type { PlayerStats } from './medals.js';
import { ALL_MODES } from './modes.js';
import type { GameMode } from './types.js';

/** 日期（台灣時間，例如 2026-12-28）→ 那天每種遊戲幾人次 */
export type PlayLog = Record<string, Partial<Record<GameMode, number>>>;

export interface Popular {
  /** true：最近 7 天；false：最近的資料太少，用以前全部的 */
  recent: boolean;
  /** 多的在前面，沒有人玩過的不列 */
  games: Array<{ mode: GameMode; plays: number }>;
}

export const POPULAR_DAYS = 7;
/** 最近 7 天至少要有幾人次、幾種遊戲，排出來才有意義 */
const ENOUGH = { plays: 20, games: 3 };

const DAY = 86_400_000;
const TAIWAN = 8 * 3_600_000;

export const playDay = (ts: number) => new Date(ts + TAIWAN).toISOString().slice(0, 10);
const daysAgo = (now: number, from: number, to: number) => Array.from({ length: to - from }, (_, i) => playDay(now - (from + i) * DAY));

/** 不會再用到的日期，記新的一局時順便清掉（多清幾天，中間沒人玩也不會留下來） */
export const stalePlayDays = (now: number) => daysAgo(now, POPULAR_DAYS + 1, POPULAR_DAYS + 31);

function rank(count: (m: GameMode) => number): Popular['games'] {
  return ALL_MODES.map((mode) => ({ mode, plays: count(mode) }))
    .filter((g) => g.plays > 0)
    .sort((a, b) => b.plays - a.plays); // 一樣多就照選單上的順序
}

export function popularGames(log: PlayLog, players: Array<Pick<PlayerStats, 'modes'>>, now: number): Popular {
  const days = daysAgo(now, 0, POPULAR_DAYS);
  const recent = rank((m) => days.reduce((sum, d) => sum + (log[d]?.[m] ?? 0), 0));
  const plays = recent.reduce((sum, g) => sum + g.plays, 0);
  const past = rank((m) => players.reduce((sum, p) => sum + p.modes[m].games, 0));
  if ((plays >= ENOUGH.plays && recent.length >= ENOUGH.games) || !past.length) return { recent: true, games: recent };
  return { recent: false, games: past };
}
