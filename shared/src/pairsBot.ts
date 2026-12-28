/**
 * 對對碰的電腦：差別在記性。
 * - 簡單：只記得最近翻過的一部分
 * - 普通：記得六成左右
 * - 困難：九成都記得
 * 記得一對就直接收；不記得就翻沒看過的牌。只看大家都看過的牌，不會偷看。
 */
import type { BotLevel } from './bot.js';
import { canPick, pairKind } from './pairs.js';
import type { Rng } from './record.js';
import type { PairsState } from './types.js';

/** 這次翻開的牌記不記得：同一次每回問都是同樣的答案 */
function remembers(level: BotLevel, me: string, turn: number, nth: number, age: number): boolean {
  let h = turn * 31 + nth * 17 + 7;
  for (const ch of me) h = (h * 33 + ch.charCodeAt(0)) % 9973;
  const dice = (h * 7919) % 100;
  if (level === 'hard') return dice < 92;
  if (level === 'normal') return dice < 60;
  return age <= 6 && dice < 40;
}

/** 電腦記得的牌：位置 → 第幾種 */
export function recallPairs(state: PairsState, me: string, level: BotLevel): Map<number, number> {
  const seen = new Map<number, number>();
  state.turns.forEach((turn, t) => {
    turn.open.forEach(({ i, v }, n) => {
      if (state.table[i] && remembers(level, me, t, n, state.turns.length - t)) seen.set(i, pairKind(v));
    });
  });
  return seen;
}

export function choosePairsPick(state: PairsState, me: string, level: BotLevel, rng: Rng = Math.random): number {
  const left = state.table.map((_, i) => i).filter((i) => canPick(state, i));
  const seen = recallPairs(state, me, level);
  const any = (list: number[]) => list[Math.floor(rng() * list.length)];
  const fresh = left.filter((i) => !seen.has(i));
  if (state.open.length) {
    const kind = pairKind(state.open[0].v);
    return left.find((i) => seen.get(i) === kind) ?? any(fresh.length ? fresh : left);
  }
  const sure = left.filter((i) => seen.has(i) && left.some((j) => j !== i && seen.get(j) === seen.get(i)));
  return any(sure.length ? sure : fresh.length ? fresh : left);
}
