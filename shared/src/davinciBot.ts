/**
 * 達文西密碼的電腦：照「由小到大」的規則，把每一張蓋著的牌可能是什麼全部算出來。
 * - 簡單：在可能的數字裡隨便猜，猜錯過的也會忘記，猜中一次多半就停
 * - 普通：大多挑機率高的猜，很有把握才會繼續
 * - 困難：每次都猜機率最高的，過半的把握就繼續猜
 * 電腦只用自己的牌和攤開的牌推理，不會偷看。
 */
import type { BotLevel } from './bot.js';
import { DASH, dvAlive, dvSlots, tileColor, tileValue } from './davinci.js';
import type { Rng } from './record.js';
import type { DavinciSettings, DavinciState, DvTile, GameDoc } from './types.js';

/** 每一張蓋著的牌（用代號查）是每個數字的機率 */
export type DvOdds = Map<number, number[]>;

/**
 * 某一排牌每張的機率：把所有合理的排法都數一遍。
 * free：還沒出現過的牌；tried：每張牌已經猜錯過哪些數字。
 */
export function dvRowOdds(row: DvTile[], free: Set<number>, tried: Map<number, Set<number>>): DvOdds {
  const memo = new Map<string, number>();
  const options = (at: number, last: number, used: number): number[] => {
    const x = row[at];
    if (x.v !== null) {
      const t = x.v * 2 + x.c;
      return x.v === DASH || t > last ? [t] : [];
    }
    const wrong = tried.get(x.k);
    return [...free].filter((t) => {
      if (tileColor(t) !== x.c || wrong?.has(tileValue(t))) return false;
      return tileValue(t) === DASH ? !(used & (1 << x.c)) : t > last;
    });
  };
  const after = (t: number, last: number, used: number): [number, number] =>
    tileValue(t) === DASH ? [last, used | (1 << tileColor(t))] : [t, used];
  /** 從第 at 張開始，後面有幾種排法 */
  const ways = (at: number, last: number, used: number): number => {
    if (at === row.length) return 1;
    const key = `${at},${last},${used}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let n = 0;
    for (const t of options(at, last, used)) n += ways(at + 1, ...after(t, last, used));
    memo.set(key, n);
    return n;
  };

  const odds: DvOdds = new Map();
  // 從左到右走一遍：front 是「走到這裡、上一張是什麼」各有幾種走法
  let front = new Map<string, [number, number, number]>([['-1,0', [-1, 0, 1]]]);
  row.forEach((x, at) => {
    const next = new Map<string, [number, number, number]>();
    const p = Array<number>(DASH + 1).fill(0);
    for (const [last, used, n] of front.values()) {
      for (const t of options(at, last, used)) {
        const [l, u] = after(t, last, used);
        p[tileValue(t)] += n * ways(at + 1, l, u);
        const key = `${l},${u}`;
        const cur = next.get(key);
        next.set(key, [l, u, n + (cur?.[2] ?? 0)]);
      }
    }
    front = next;
    if (x.v !== null) return;
    const sum = p.reduce((a, b) => a + b, 0);
    odds.set(x.k, sum ? p.map((n) => n / sum) : p);
  });
  return odds;
}

/** 從某位玩家的角度，還沒出現過的牌 */
export function dvUnseen(state: DavinciState, joker: boolean, mine: number[]): Set<number> {
  const free = new Set(Array.from({ length: (joker ? DASH + 1 : DASH) * 2 }, (_, t) => t));
  for (const t of mine) free.delete(t);
  for (const x of Object.values(state.rows).flat()) if (x.v !== null) free.delete(x.v * 2 + x.c);
  return free;
}

interface View {
  game: GameDoc;
  me: string;
  /** 電腦自己的牌 */
  cards: number[];
  drawn: number | null;
  level: BotLevel;
}

export interface DvGuess {
  to: string;
  k: number;
  v: number;
  /** 猜中的機率 */
  p: number;
}

/** 所有可以猜的組合，機率高的在前面 */
export function dvGuesses({ game, me, cards, drawn, level }: View): DvGuess[] {
  const state = game.davinci!;
  const free = dvUnseen(state, (game.settings as DavinciSettings).joker, drawn === null ? cards : [...cards, drawn]);
  const tried = new Map<number, Set<number>>();
  if (level !== 'easy') {
    for (const e of state.log) if (e.t === 'guess' && !e.ok) tried.set(e.k, (tried.get(e.k) ?? new Set()).add(e.v));
  }
  const out: DvGuess[] = [];
  for (const to of game.playerIds) {
    if (to === me || !dvAlive(game, to)) continue;
    for (const [k, p] of dvRowOdds(state.rows[to], free, tried)) p.forEach((n, v) => n > 0 && out.push({ to, k, v, p: n }));
  }
  return out.sort((a, b) => b.p - a.p);
}

/** 過多少把握才會繼續猜 */
const PRESS_ON: Record<BotLevel, number> = { easy: 0.95, normal: 0.75, hard: 0.5 };

/** 要猜什麼；回傳 null 是「猜中過了，停手」 */
export function chooseDavinciGuess(view: View, rng: Rng = Math.random): DvGuess | null {
  const all = dvGuesses(view);
  const { level } = view;
  if (view.game.davinci!.hits && (!all.length || all[0].p < PRESS_ON[level])) return null;
  if (!all.length) return null;
  const same = all.filter((g) => g.p >= all[0].p - 1e-9);
  const best = same[Math.floor(rng() * same.length)];
  if (level === 'hard' || best.p > 0.95) return best;
  if (level === 'normal' && rng() < 0.6) return best;
  // 隨便挑一張，再從它可能的數字裡挑一個
  const tiles = [...new Set(all.map((g) => g.k))];
  const k = tiles[Math.floor(rng() * tiles.length)];
  const options = all.filter((g) => g.k === k);
  return options[Math.floor(rng() * options.length)];
}

/** 要拿黑的還是白的：剩越多的越可能拿 */
export function chooseDavinciColor(state: DavinciState, rng: Rng = Math.random): 0 | 1 {
  return rng() * (state.pile.b + state.pile.w) < state.pile.b ? 0 : 1;
}

export function chooseDavinciSlot(cards: number[], drawn: number, rng: Rng = Math.random): number {
  const slots = dvSlots(cards, drawn);
  return slots[Math.floor(rng() * slots.length)];
}
