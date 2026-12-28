/** 三重奏、達文西密碼、對對碰共用的部分：玩家的動作入口、讓電腦走一步 */
import type { BotLevel } from './bot.js';
import {
  arrangeDavinci,
  drawDavinci,
  guessDavinci,
  openDavinci,
  placeDavinci,
  stopDavinci,
  takeDavinci,
} from './davinci.js';
import { chooseDavinciColor, chooseDavinciGuess, chooseDavinciSlot } from './davinciBot.js';
import { GameError } from './errors.js';
import { pickPair } from './pairs.js';
import { choosePairsPick } from './pairsBot.js';
import type { Rng } from './record.js';
import { revealTrio } from './trio.js';
import { chooseTrioPick } from './trioBot.js';
import type { GameDoc, GameRecord, Settings } from './types.js';

/** 人數不固定、由開房的人按「開始」的玩法 */
export const isParty = (settings: Settings) => settings.mode === 'trio' || settings.mode === 'davinci' || settings.mode === 'pairs';

/** 玩家在這幾種遊戲裡能做的事（瀏覽器送來的，格式要再檢查） */
export type PartyMove =
  | { do: 'flip'; from: string; i: number }
  | { do: 'take'; black: number }
  | { do: 'arrange'; row: number[] }
  | { do: 'draw'; c: 0 | 1 }
  | { do: 'guess'; to: string; k: number; v: number }
  | { do: 'stop'; at?: number }
  | { do: 'place'; at: number }
  | { do: 'open'; k: number }
  | { do: 'pick'; i: number };

export function partyMove(rec: GameRecord, uid: string, raw: unknown, now: number, rng: Rng = Math.random): GameRecord {
  const o = (raw ?? {}) as Record<string, unknown>;
  const int = (v: unknown): number => {
    if (typeof v !== 'number' || !Number.isInteger(v)) throw new GameError('BAD_REQUEST', '動作的格式不正確');
    return v;
  };
  switch (o.do) {
    case 'flip':
      return revealTrio(rec, uid, String(o.from ?? ''), int(o.i), now);
    case 'take':
      return takeDavinci(rec, uid, int(o.black), now, rng);
    case 'arrange':
      return arrangeDavinci(rec, uid, Array.isArray(o.row) ? o.row.slice(0, 30).map(int) : [], now, rng);
    case 'draw':
      return drawDavinci(rec, uid, int(o.c), now);
    case 'guess':
      return guessDavinci(rec, uid, String(o.to ?? ''), int(o.k), int(o.v), now);
    case 'stop':
      return stopDavinci(rec, uid, o.at === undefined || o.at === null ? null : int(o.at), now);
    case 'place':
      return placeDavinci(rec, uid, int(o.at), now);
    case 'open':
      return openDavinci(rec, uid, int(o.k), now);
    case 'pick':
      return pickPair(rec, uid, int(o.i), now);
  }
  throw new GameError('BAD_REQUEST', '沒有這個動作');
}

/** 讓電腦走一步（線上由伺服器呼叫，練習由瀏覽器呼叫） */
export function partyBotStep(input: GameRecord, bot: string, level: BotLevel, now: number, rng: Rng = Math.random): GameRecord {
  const g = input.pub;
  const cards = (input.priv[bot]?.cards ?? []) as number[];
  if (g.settings.mode === 'trio' && g.trio) {
    const pick = chooseTrioPick({ state: g.trio, ids: g.playerIds, me: bot, hand: cards, rule: g.settings.rule, level }, rng);
    return revealTrio(input, bot, pick.from, pick.i, now);
  }
  if (g.pairs) return pickPair(input, bot, choosePairsPick(g.pairs, bot, level, rng), now);
  const state = g.davinci;
  if (g.settings.mode !== 'davinci' || !state) return input;
  const drawn = input.priv[bot]?.drawn ?? null;
  const slot = () => (drawn === null ? null : chooseDavinciSlot(cards, drawn, rng));
  if (state.phase === 'draw') return drawDavinci(input, bot, chooseDavinciColor(state, rng), now);
  if (state.phase === 'place') return placeDavinci(input, bot, slot()!, now);
  if (state.phase === 'open') {
    const hidden = state.rows[bot].filter((x) => x.v === null);
    return openDavinci(input, bot, hidden[Math.floor(rng() * hidden.length)].k, now);
  }
  const guess = chooseDavinciGuess({ game: g, me: bot, cards, drawn, level }, rng);
  return guess ? guessDavinci(input, bot, guess.to, guess.k, guess.v, now) : stopDavinci(input, bot, slot(), now);
}

/** 電腦走下一步之前要等多久（毫秒）：剛翻完牌、剛猜完要留時間給大家看 */
export function partyBotDelay(g: GameDoc): number {
  if (g.trio) return g.trio.open.length ? 1100 : g.trio.turns.length ? 2600 : 1300;
  if (g.pairs) {
    // 沒中的兩張牌要留久一點，大家才記得住
    const prev = g.pairs.turns.at(-1);
    return g.pairs.open.length ? 1200 : prev ? (prev.ok ? 1500 : 2600) : 1300;
  }
  const last = g.davinci?.log.at(-1);
  if (g.davinci?.phase === 'draw') return last ? 1900 : 1200;
  return last?.t === 'guess' ? 1900 : 1400;
}
