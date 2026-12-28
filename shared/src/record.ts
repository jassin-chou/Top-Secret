/** 改棋局時共用的小工具（engine.ts、trio.ts、davinci.ts 都用這幾個） */
import { GameError } from './errors.js';
import type { GameDoc, GameRecord, PrivateDoc } from './types.js';

export type Rng = () => number;

export function clone(rec: GameRecord): GameRecord {
  return structuredClone(rec);
}

export function requirePlayer(game: GameDoc, uid: string) {
  if (!game.playerIds.includes(uid)) throw new GameError('NOT_PLAYER', '你不是這個房間的玩家');
}

export function touch(rec: GameRecord, now: number) {
  rec.pub.updatedAt = now;
}

/** 輪流順序裡 uid 的下一位；預設跳過已經離開的人 */
export function nextPlayer(g: GameDoc, uid: string, canPlay = (id: string) => !g.players[id].left): string | null {
  const ids = g.playerIds;
  const at = ids.indexOf(uid);
  for (let i = 1; i <= ids.length; i++) {
    const id = ids[(at + i) % ids.length];
    if (canPlay(id)) return id;
  }
  return null;
}

/** 分出勝負（各玩法要公開的牌、棋子由 engine.ts 的 finish 處理） */
export function endGame(g: GameDoc, winner: string, reason: 'cleared' | 'forfeit') {
  g.status = 'finished';
  g.turn = null;
  g.winner = winner;
  g.endReason = reason;
  g.players[winner].wins += 1;
  g.rematch = [];
}

export const emptyPrivate = (): PrivateDoc => ({ planes: null, secret: null });

/** 跟電腦練習時的電腦（練習在瀏覽器裡跑，電腦的 id 是 p_bot 開頭） */
export const isPracticeBot = (id: string) => id.startsWith('p_bot');

/** 線上房間裡的電腦玩家（真人的 id 不會用底線開頭） */
export const isOnlineBot = (game: Pick<GameDoc, 'players'>, id: string | null | undefined) => !!id && !!game.players[id]?.bot;

/** 不管線上或練習，這一位是不是電腦 */
export const isBot = (game: Pick<GameDoc, 'players'>, id: string) => isPracticeBot(id) || isOnlineBot(game, id);

export function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
