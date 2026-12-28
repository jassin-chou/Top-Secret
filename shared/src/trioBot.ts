/**
 * 三重奏的電腦：差別在記性。
 * - 簡單：只記得剛剛兩回合的一部分，常常隨便翻
 * - 普通：記得六成左右
 * - 困難：翻過的都記得，沒把握時挑機率最高的翻
 * 電腦只看得到自己的手牌和大家都看過的牌，不會偷看。
 */
import type { BotLevel } from './bot.js';
import type { Rng } from './record.js';
import { TABLE, canReveal, shownFrom, trioDeal, trioLinks, trioWins } from './trio.js';
import type { TrioSettings, TrioState } from './types.js';

export interface TrioPick {
  from: string;
  i: number;
}

interface View {
  state: TrioState;
  ids: string[];
  me: string;
  /** 電腦自己的手牌（由小到大） */
  hand: number[];
  rule: TrioSettings['rule'];
  level: BotLevel;
}

interface Memory {
  table: Map<number, number>;
  /** 每位玩家從最小（或最大）數過來，記得的牌 */
  low: Record<string, Array<number | undefined>>;
  high: Record<string, Array<number | undefined>>;
}

/** 這張牌記不記得：同一張牌每次問都是同樣的答案 */
function remembers(level: BotLevel, me: string, turn: number, nth: number, age: number): boolean {
  if (level === 'hard') return true;
  let h = turn * 31 + nth * 17 + 7;
  for (const ch of me) h = (h * 33 + ch.charCodeAt(0)) % 9973;
  const dice = (h * 7919) % 100;
  if (level === 'normal') return dice < 60;
  return age <= 2 && dice < 45;
}

function recall({ state, ids, me, hand, level }: View): Memory {
  const m: Memory = { table: new Map(), low: {}, high: {} };
  for (const id of ids) {
    m.low[id] = [];
    m.high[id] = [];
  }
  state.turns.forEach((turn, t) => {
    const nth: Record<string, [number, number]> = {};
    turn.open.forEach((r, n) => {
      const keep = remembers(level, me, t, n, state.turns.length - t);
      if (r.from === TABLE) {
        if (keep) m.table.set(r.i, r.v);
        return;
      }
      const at = (nth[r.from] ??= [0, 0]);
      const side = r.i === 0 ? m.low[r.from] : m.high[r.from];
      if (keep) side[at[r.i]] = r.v;
      at[r.i] += 1;
    });
    if (!turn.ok) return;
    // 被收走的牌：後面的往前遞補
    for (const r of turn.open) if (r.from === TABLE) m.table.delete(r.i);
    for (const [id, [a, b]] of Object.entries(nth)) {
      m.low[id] = m.low[id].slice(a);
      m.high[id] = m.high[id].slice(b);
    }
  });
  m.low[me] = [...hand];
  m.high[me] = [...hand].reverse();
  return m;
}

/** 這個來源下一張會是什麼（不記得就是 undefined） */
function nextFrom(v: View, m: Memory, p: TrioPick): number | undefined {
  if (p.from === TABLE) return m.table.get(p.i);
  const shown = shownFrom(v.state.open, p.from)[p.i];
  return (p.i === 0 ? m.low : m.high)[p.from][shown];
}

/** 靠記得的牌，還能再翻出幾張 v */
function reachable(view: View, m: Memory, v: number): number {
  const { state, ids } = view;
  let n = [...m.table].filter(([i, x]) => x === v && canReveal(state, TABLE, i)).length;
  for (const id of ids) {
    const [low, high] = shownFrom(state.open, id);
    const left = state.hands[id] - low - high;
    const run = (side: Array<number | undefined>, from: number) => {
      let k = 0;
      while (k < left && side[from + k] === v) k++;
      return k;
    };
    n += Math.min(left, run(m.low[id], low) + run(m.high[id], high));
  }
  return Math.min(n, 3);
}

/** 沒看過的牌裡，每個數字還有幾張 */
function unseen(view: View, m: Memory): number[] {
  const { top } = trioDeal(view.ids.length);
  const left = Array.from({ length: 13 }, (_, v) => (v >= 1 && v <= top ? 3 : 0));
  const see = (v: number | undefined) => {
    if (v !== undefined && left[v] > 0) left[v] -= 1;
  };
  for (const won of Object.values(view.state.won)) for (const v of won) left[v] = 0;
  for (const v of m.table.values()) see(v);
  for (const id of view.ids) {
    if (id === view.me) view.hand.forEach(see);
    else {
      m.low[id].forEach(see);
      m.high[id].forEach(see);
    }
  }
  return left;
}

/** 猜這個來源下一張是 v 的機率 */
function chance(view: View, m: Memory, left: number[], p: TrioPick, v: number): number {
  const sum = (lo: number, hi: number) => {
    let n = 0;
    for (let x = Math.max(1, lo); x <= Math.min(12, hi); x++) n += left[x];
    return n;
  };
  if (p.from === TABLE) return left[v] / Math.max(1, sum(1, 12));
  // 手牌排好了：下一張最小的，是「剩下那幾張裡最小的」
  const side = p.i === 0 ? m.low[p.from] : m.high[p.from];
  const shown = shownFrom(view.state.open, p.from)[p.i];
  const bound = side[shown - 1] ?? (p.i === 0 ? 1 : 12);
  const cards = view.state.hands[p.from] - shown;
  // 剩下幾張都不小於（不大於）x 的機率
  const atLeast = (x: number) => {
    const pool = p.i === 0 ? sum(bound, 12) : sum(1, bound);
    const good = p.i === 0 ? sum(x, 12) : sum(1, x);
    let q = 1;
    for (let k = 0; k < cards; k++) q *= Math.max(0, good - k) / Math.max(1, pool - k);
    return q;
  };
  if (p.i === 0 ? v < bound : v > bound) return 0;
  return Math.max(0, atLeast(v) - atLeast(p.i === 0 ? v + 1 : v - 1));
}

const pickRandom = <T>(items: T[], rng: Rng): T => items[Math.floor(rng() * items.length)];

export function chooseTrioPick(view: View, rng: Rng = Math.random): TrioPick {
  const { state, ids, me, level, rule } = view;
  const picks: TrioPick[] = [
    ...state.table.map((_, i) => ({ from: TABLE, i })),
    ...ids.flatMap((id) => [
      { from: id, i: 0 },
      { from: id, i: 1 },
    ]),
  ].filter((p) => canReveal(state, p.from, p.i));
  const m = recall(view);
  const known = picks.filter((p) => nextFrom(view, m, p) !== undefined);
  const fresh = picks.filter((p) => nextFrom(view, m, p) === undefined);
  const best = (from: TrioPick[], score: (p: TrioPick) => number) => {
    const scored = from.map((p) => ({ p, s: score(p) }));
    const top = Math.max(...scored.map((x) => x.s));
    return pickRandom(
      scored.filter((x) => x.s >= top - 1e-9).map((x) => x.p),
      rng,
    );
  };

  const target = state.open[0]?.v;
  const left = unseen(view, m);
  if (target !== undefined) {
    // 已經翻開一、兩張：找一樣的
    const sure = known.filter((p) => nextFrom(view, m, p) === target);
    if (sure.length) return pickRandom(sure, rng);
    if (!fresh.length) return pickRandom(known, rng);
    if (level === 'easy' && rng() < 0.5) return pickRandom(fresh, rng);
    return best(fresh, (p) => chance(view, m, left, p, target));
  }

  // 第一張：先看有沒有已經湊得出來的三條，會贏的優先
  const wins = (v: number) => trioWins([...state.won[me], v], rule);
  const complete = Array.from({ length: 12 }, (_, i) => i + 1).filter((v) => reachable(view, m, v) >= 3);
  if (complete.length) {
    const linked = (v: number) => (rule === 'spicy' ? trioLinks(v).filter((w) => left[w] > 0).length : 0);
    const v = [...complete].sort((a, b) => Number(wins(b)) - Number(wins(a)) || linked(b) - linked(a))[0];
    return pickRandom(
      known.filter((p) => nextFrom(view, m, p) === v),
      rng,
    );
  }
  if (!fresh.length) return best(known, (p) => reachable(view, m, nextFrom(view, m, p)!));
  if (level === 'easy') return pickRandom(rng() < 0.5 ? picks : fresh, rng);
  if (level === 'normal' && rng() < 0.35) return pickRandom(fresh, rng);
  // 先翻一張沒看過的：最好剛好跟已經知道兩張的數字一樣，不然也多知道一張
  const worth = Array.from({ length: 13 }, (_, v) => (v ? [0, 0.15, 1][Math.min(2, reachable(view, m, v))] * (wins(v) ? 1.5 : 1) : 0));
  return best(fresh, (p) => worth.reduce((sum, w, v) => sum + (w ? w * chance(view, m, left, p, v) : 0), 0));
}
