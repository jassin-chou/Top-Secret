/**
 * 三重奏（Trio）的規則。
 *
 * 1～12 各三張。每人幾張手牌（由小到大排好）、其他蓋在桌上。
 * 輪到的人一次翻一張：翻桌上任何一張，或指定一位玩家（包括自己）亮出最小或最大的一張。
 * 翻到不一樣的數字就換人、牌蓋回去；三張一樣就收下，也換人。
 *
 * 手牌和桌上的數字只放在私密文件：玩家的手牌在自己那份，桌上的牌在 HOUSE_ID 那份。
 */
import { GameError } from './errors.js';
import { clone, endGame, nextPlayer, requirePlayer, shuffle, touch, type Rng } from './record.js';
import { HOUSE_ID } from './types.js';
import type { GameRecord, TrioReveal, TrioSettings, TrioState } from './types.js';

export const TRIO_PLAYERS = { min: 2, max: 6 } as const;
export const DEFAULT_TRIO: TrioSettings = { mode: 'trio', rule: 'simple' };
/** 湊齊三張 7 直接獲勝 */
export const TRIO_LUCKY = 7;
export const TABLE = 'table';

/** 幾個人玩：用到幾號、每人幾張、桌上幾張（兩個人玩時拿掉 11 和 12） */
const DEALS: Record<number, { top: number; hand: number; table: number }> = {
  2: { top: 10, hand: 10, table: 10 },
  3: { top: 12, hand: 9, table: 9 },
  4: { top: 12, hand: 7, table: 8 },
  5: { top: 12, hand: 6, table: 6 },
  6: { top: 12, hand: 5, table: 6 },
};

export function trioDeal(players: number) {
  const deal = DEALS[players];
  if (!deal) throw new GameError('BAD_REQUEST', `三重奏要 ${TRIO_PLAYERS.min} 到 ${TRIO_PLAYERS.max} 個人玩`);
  return deal;
}

/** 進階規則：跟 v 有關聯的數字（加起來是 7，或相差 7） */
export function trioLinks(v: number): number[] {
  return [TRIO_LUCKY - v, v + TRIO_LUCKY, v - TRIO_LUCKY].filter((w) => w >= 1 && w <= 12 && w !== v);
}

/** 收下這些三條算不算贏了 */
export function trioWins(won: number[], rule: TrioSettings['rule']): boolean {
  if (won.includes(TRIO_LUCKY)) return true;
  if (rule === 'simple') return won.length >= 3;
  return won.some((v) => trioLinks(v).some((w) => won.includes(w)));
}

/** 發牌並開始 */
export function startTrio(rec: GameRecord, rng: Rng) {
  const g = rec.pub;
  const ids = g.playerIds;
  const { top, hand, table } = trioDeal(ids.length);
  const deck = shuffle(
    Array.from({ length: top * 3 }, (_, i) => 1 + Math.floor(i / 3)),
    rng,
  );
  const state: TrioState = { hands: {}, table: Array<boolean>(table).fill(true), open: [], turns: [], won: {}, final: null };
  for (const id of ids) {
    rec.priv[id] = { planes: null, secret: null, cards: deck.splice(0, hand).sort((a, b) => a - b) };
    state.hands[id] = hand;
    state.won[id] = [];
    g.players[id].ready = true;
  }
  rec.priv[HOUSE_ID] = { planes: null, secret: null, cards: deck };
  g.trio = state;
  g.status = 'playing';
  if (!g.firstTurn) g.firstTurn = ids[Math.floor(rng() * ids.length)];
  g.turn = g.firstTurn;
}

/** 這一回合從某位玩家手上已經亮了幾張最小、幾張最大 */
export function shownFrom(open: TrioReveal[], id: string): [low: number, high: number] {
  return [open.filter((r) => r.from === id && r.i === 0).length, open.filter((r) => r.from === id && r.i === 1).length];
}

/** 這張牌現在能不能翻 */
export function canReveal(state: TrioState, from: string, i: number): boolean {
  if (from === TABLE) return !!state.table[i] && !state.open.some((r) => r.from === TABLE && r.i === i);
  if (i !== 0 && i !== 1) return false;
  const [low, high] = shownFrom(state.open, from);
  return low + high < (state.hands[from] ?? 0);
}

/** 翻一張牌 */
export function revealTrio(input: GameRecord, uid: string, from: string, i: number, now: number): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  const state = g.trio;
  if (g.settings.mode !== 'trio' || !state) throw new GameError('WRONG_PHASE', '這個玩法不是三重奏');
  if (g.status !== 'playing') throw new GameError('WRONG_PHASE', '現在不能翻牌');
  if (g.turn !== uid) throw new GameError('NOT_YOUR_TURN', '還沒輪到你');
  if (from !== TABLE && !g.playerIds.includes(from)) throw new GameError('BAD_REQUEST', '沒有這位玩家');
  if (!canReveal(state, from, i)) throw new GameError('BAD_REQUEST', '這張牌不能翻');

  const cards = (rec.priv[from === TABLE ? HOUSE_ID : from]?.cards ?? []) as Array<number | null>;
  const [low, high] = shownFrom(state.open, from);
  const v = from === TABLE ? cards[i] : i === 0 ? cards[low] : cards[cards.length - 1 - high];
  if (typeof v !== 'number') throw new GameError('INTERNAL', '找不到這張牌');

  g.seq += 1;
  state.open.push({ from, i, v });
  const same = state.open.every((r) => r.v === v);
  if (same && state.open.length < 3) {
    touch(rec, now);
    return rec; // 還一樣：繼續翻
  }

  state.turns.push({ by: uid, open: state.open, ok: same });
  if (same) {
    takeTrio(rec, state.open);
    state.won[uid].push(v);
  }
  state.open = [];
  if (same && trioWins(state.won[uid], g.settings.rule)) {
    endGame(g, uid, 'cleared');
    revealRest(rec);
  } else {
    g.turn = nextPlayer(g, uid);
  }
  touch(rec, now);
  return rec;
}

/** 把湊成三條的牌從桌上和手上拿走 */
function takeTrio(rec: GameRecord, open: TrioReveal[]) {
  const state = rec.pub.trio!;
  const table = [...(rec.priv[HOUSE_ID]?.cards ?? [])];
  for (const r of open) {
    if (r.from !== TABLE) continue;
    table[r.i] = null;
    state.table[r.i] = false;
  }
  rec.priv[HOUSE_ID] = { ...rec.priv[HOUSE_ID], cards: table };
  for (const id of rec.pub.playerIds) {
    const [low, high] = shownFrom(open, id);
    if (!low && !high) continue;
    const cards = rec.priv[id].cards ?? [];
    rec.priv[id] = { ...rec.priv[id], cards: cards.slice(low, cards.length - high) };
    state.hands[id] = cards.length - low - high;
  }
}

/** 結束後公開剩下的牌 */
export function revealRest(rec: GameRecord) {
  const state = rec.pub.trio;
  if (!state) return;
  const hands: Record<string, number[]> = {};
  for (const id of rec.pub.playerIds) hands[id] = (rec.priv[id]?.cards ?? []) as number[];
  state.final = { hands, table: rec.priv[HOUSE_ID]?.cards ?? [] };
}
