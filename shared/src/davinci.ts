/**
 * 達文西密碼的規則。
 *
 * 黑、白各一組 0～11（可以再加黑白各一張「－」）。每人一排牌由左到右、由小到大排好，
 * 同一個數字黑的在左邊；「－」可以放在任何位置。
 * 輪到的人先從牌堆拿一張，再指定別人蓋著的一張猜數字：
 *   猜中 → 那張攤開，可以繼續猜，也可以停手（拿到的牌蓋著插進自己那排）
 *   猜錯 → 拿到的牌攤開插進自己那排，換人；牌堆空了就改成攤開自己的一張
 * 牌全部被攤開就出局，最後還有牌蓋著的人贏。
 *
 * 蓋著的數字只放在私密文件：每個人的在自己那份，牌堆在 HOUSE_ID 那份。
 * 一張牌的編號 = 數字 × 2 + 顏色（黑 0、白 1），剛好就是排列順序；「－」的數字當作 12。
 */
import { GameError } from './errors.js';
import { clone, emptyPrivate, endGame, isBot, nextPlayer, requirePlayer, shuffle, touch, type Rng } from './record.js';
import { HOUSE_ID } from './types.js';
import type { DavinciSettings, DavinciState, DvTile, GameDoc, GameRecord } from './types.js';

export const DAVINCI_PLAYERS = { min: 2, max: 4 } as const;
export const DEFAULT_DAVINCI: DavinciSettings = { mode: 'davinci', joker: false };
/** 「－」 */
export const DASH = 12;

export const tileValue = (t: number) => Math.floor(t / 2);
export const tileColor = (t: number) => (t % 2) as 0 | 1;
export const isDash = (t: number) => tileValue(t) === DASH;
/** 牌上寫的字 */
export const dvLabel = (v: number) => (v === DASH ? '－' : String(v));

/** 開局每人幾張：2、3 個人是 4 張，4 個人是 3 張 */
export const dvHandSize = (players: number) => (players >= 4 ? 3 : 4);

/** 猜的時候有哪些數字可以選 */
export const dvValues = (s: DavinciSettings) => Array.from({ length: s.joker ? 13 : 12 }, (_, v) => v);

/** 一張牌可以插進這一排的哪些位置（插在第幾張前面） */
export function dvSlots(row: number[], t: number): number[] {
  const all = Array.from({ length: row.length + 1 }, (_, i) => i);
  if (isDash(t)) return all;
  return all.filter((at) => row.every((x, i) => isDash(x) || (i < at ? x < t : x > t)));
}

/** 一整排的順序對不對（「－」放哪裡都可以） */
export function dvInOrder(row: number[]): boolean {
  const nums = row.filter((t) => !isDash(t));
  return nums.every((t, i) => i === 0 || nums[i - 1] < t);
}

/** 還在玩：沒離開、而且還有牌蓋著 */
export function dvAlive(g: GameDoc, id: string): boolean {
  return !g.players[id]?.left && (g.davinci?.rows[id] ?? []).some((x) => x.v === null);
}

/** 下一張上桌的牌的代號 */
const nextK = (state: DavinciState) => Math.max(-1, ...Object.values(state.rows).flatMap((row) => row.map((x) => x.k))) + 1;

const cardsOf = (rec: GameRecord, id: string) => (rec.priv[id]?.cards ?? []) as number[];

// ---- 開局：每個人決定要拿幾張黑的 ----

export function startDavinci(rec: GameRecord, rng: Rng) {
  const g = rec.pub;
  if (g.settings.mode !== 'davinci') return;
  const top = g.settings.joker ? DASH : DASH - 1;
  const deck = shuffle(
    Array.from({ length: (top + 1) * 2 }, (_, t) => t),
    rng,
  );
  const state: DavinciState = { rows: {}, pile: { b: top + 1, w: top + 1 }, phase: 'draw', drawn: null, hits: 0, log: [] };
  for (const id of g.playerIds) {
    rec.priv[id] = { ...emptyPrivate(), cards: [] };
    state.rows[id] = [];
    g.players[id].ready = false;
  }
  rec.priv[HOUSE_ID] = { ...emptyPrivate(), cards: deck };
  g.davinci = state;
  g.status = 'placing';
  g.turn = null;
  for (const id of g.playerIds) if (isBot(g, id)) dealDavinci(rec, id, Math.floor(rng() * (dvHandSize(g.playerIds.length) + 1)), rng);
}

function takeFromPile(rec: GameRecord, c: 0 | 1): number {
  const pile = rec.priv[HOUSE_ID].cards as number[];
  const at = pile.findIndex((t) => tileColor(t) === c);
  if (at < 0) throw new GameError('BAD_REQUEST', `${c ? '白' : '黑'}色的牌已經拿完了`);
  rec.priv[HOUSE_ID] = { ...rec.priv[HOUSE_ID], cards: pile.filter((_, i) => i !== at) };
  const { pile: left } = rec.pub.davinci!;
  if (c) left.w -= 1;
  else left.b -= 1;
  return pile[at];
}

/** 拿開局的牌；沒拿到「－」（或是電腦）就直接排好 */
function dealDavinci(rec: GameRecord, id: string, black: number, rng: Rng) {
  const g = rec.pub;
  const n = dvHandSize(g.playerIds.length);
  const cards: number[] = [];
  for (let i = 0; i < n; i++) cards.push(takeFromPile(rec, i < black ? 0 : 1));
  cards.sort((a, b) => a - b);
  let row = cards.filter((t) => !isDash(t));
  for (const dash of cards.filter(isDash)) {
    const at = isBot(g, id) ? Math.floor(rng() * (row.length + 1)) : row.length;
    row = [...row.slice(0, at), dash, ...row.slice(at)];
  }
  rec.priv[id] = { ...rec.priv[id], cards: row };
  if (isBot(g, id) || !row.some(isDash)) standUp(rec, id, rng);
}

/** 排好了：把這一排（只有顏色）放上桌；大家都排好就開始 */
function standUp(rec: GameRecord, id: string, rng: Rng) {
  const g = rec.pub;
  const state = g.davinci!;
  let k = nextK(state);
  state.rows[id] = cardsOf(rec, id).map((t) => ({ k: k++, c: tileColor(t), v: null }));
  g.players[id].ready = true;
  beginIfReady(rec, rng);
}

function beginIfReady(rec: GameRecord, rng: Rng) {
  const g = rec.pub;
  if (!g.playerIds.every((id) => g.players[id].ready || g.players[id].left)) return;
  g.status = 'playing';
  const stay = g.playerIds.filter((id) => !g.players[id].left);
  if (!g.firstTurn || g.players[g.firstTurn].left) g.firstTurn = stay[Math.floor(rng() * stay.length)];
  openTurn(g, g.firstTurn);
}

function openTurn(g: GameDoc, id: string | null) {
  const state = g.davinci!;
  g.turn = id;
  state.phase = state.pile.b + state.pile.w > 0 ? 'draw' : 'guess';
  state.drawn = null;
  state.hits = 0;
}

/** 開局拿牌：black 張黑的，其他拿白的 */
export function takeDavinci(input: GameRecord, uid: string, black: number, now: number, rng: Rng = Math.random): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.settings.mode !== 'davinci' || g.status !== 'placing') throw new GameError('WRONG_PHASE', '現在不是拿牌的時候');
  if (cardsOf(rec, uid).length) throw new GameError('WRONG_PHASE', '你已經拿過牌了');
  const n = dvHandSize(g.playerIds.length);
  if (!Number.isInteger(black) || black < 0 || black > n) throw new GameError('BAD_REQUEST', `黑色的牌要拿 0 到 ${n} 張`);
  dealDavinci(rec, uid, black, rng);
  g.seq += 1;
  touch(rec, now);
  return rec;
}

/** 開局拿到「－」：決定好它們要放在哪 */
export function arrangeDavinci(input: GameRecord, uid: string, row: number[], now: number, rng: Rng = Math.random): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.settings.mode !== 'davinci' || g.status !== 'placing') throw new GameError('WRONG_PHASE', '現在不能排牌');
  if (g.players[uid].ready) throw new GameError('WRONG_PHASE', '已經排好了，不能再換位置');
  const mine = cardsOf(rec, uid);
  const same = row.length === mine.length && mine.length > 0 && [...row].sort((a, b) => a - b).join() === [...mine].sort((a, b) => a - b).join();
  if (!same || !dvInOrder(row)) throw new GameError('BAD_REQUEST', '數字要由小到大排');
  rec.priv[uid] = { ...rec.priv[uid], cards: [...row] };
  standUp(rec, uid, rng);
  g.seq += 1;
  touch(rec, now);
  return rec;
}

// ---- 對戰 ----

function myTurn(input: GameRecord, uid: string): { rec: GameRecord; g: GameDoc; state: DavinciState } {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.settings.mode !== 'davinci' || !g.davinci) throw new GameError('WRONG_PHASE', '這個玩法不是達文西密碼');
  if (g.status !== 'playing') throw new GameError('WRONG_PHASE', '現在還不能猜');
  if (g.turn !== uid) throw new GameError('NOT_YOUR_TURN', '還沒輪到你');
  return { rec, g, state: g.davinci };
}

/** 從牌堆拿一張黑的（0）或白的（1） */
export function drawDavinci(input: GameRecord, uid: string, c: number, now: number): GameRecord {
  const { rec, g, state } = myTurn(input, uid);
  if (state.phase !== 'draw') throw new GameError('WRONG_PHASE', '這回合已經拿過牌了');
  if (c !== 0 && c !== 1) throw new GameError('BAD_REQUEST', '要拿黑色或白色');
  const t = takeFromPile(rec, c);
  const k = nextK(state);
  rec.priv[uid] = { ...rec.priv[uid], drawn: t };
  state.drawn = { k, c };
  state.phase = 'guess';
  state.log.push({ t: 'draw', by: uid, c, k });
  g.seq += 1;
  touch(rec, now);
  return rec;
}

/** 猜 to 的第 k 號牌是 v */
export function guessDavinci(input: GameRecord, uid: string, to: string, k: number, v: number, now: number): GameRecord {
  const { rec, g, state } = myTurn(input, uid);
  const settings = g.settings as DavinciSettings;
  if (state.phase !== 'guess') throw new GameError('WRONG_PHASE', state.phase === 'draw' ? '先拿一張牌再猜' : '這回合已經猜錯了');
  if (to === uid || !g.playerIds.includes(to)) throw new GameError('BAD_REQUEST', '要猜別人的牌');
  const at = (state.rows[to] ?? []).findIndex((x) => x.k === k);
  if (at < 0) throw new GameError('BAD_REQUEST', '沒有這張牌');
  const tile = state.rows[to][at];
  if (tile.v !== null) throw new GameError('BAD_REQUEST', '這張已經攤開了');
  if (!dvValues(settings).includes(v)) throw new GameError('BAD_REQUEST', '沒有這個數字');

  const ok = tileValue(cardsOf(rec, to)[at]) === v;
  g.seq += 1;
  state.log.push({ t: 'guess', by: uid, to, k, v, ok });
  if (ok) {
    tile.v = v;
    state.hits += 1;
    if (!g.playerIds.some((id) => id !== uid && dvAlive(g, id))) finishDavinci(rec, uid, 'cleared');
  } else if (state.drawn) {
    const slots = dvSlots(cardsOf(rec, uid), rec.priv[uid].drawn!);
    if (slots.length > 1) state.phase = 'place';
    else {
      insertDrawn(rec, uid, slots[0], true);
      openTurn(g, nextPlayer(g, uid, (id) => dvAlive(g, id)));
    }
  } else {
    const hidden = state.rows[uid].filter((x) => x.v === null);
    if (hidden.length > 1) state.phase = 'open';
    else openOwn(rec, uid, hidden[0].k);
  }
  touch(rec, now);
  return rec;
}

/** 猜中之後不猜了：新拿的牌蓋著插進自己那排。有一個以上的位置可以放時要給 at */
export function stopDavinci(input: GameRecord, uid: string, at: number | null, now: number): GameRecord {
  const { rec, g, state } = myTurn(input, uid);
  if (state.phase !== 'guess' || !state.hits) throw new GameError('WRONG_PHASE', '至少要猜中一次才能停手');
  if (state.drawn) insertDrawn(rec, uid, pickSlot(rec, uid, at), false);
  openTurn(g, nextPlayer(g, uid, (id) => dvAlive(g, id)));
  g.seq += 1;
  touch(rec, now);
  return rec;
}

/** 猜錯了，選新牌要攤開在哪個位置（拿到「－」，或旁邊有「－」的時候） */
export function placeDavinci(input: GameRecord, uid: string, at: number, now: number): GameRecord {
  const { rec, g, state } = myTurn(input, uid);
  if (state.phase !== 'place') throw new GameError('WRONG_PHASE', '現在不用放牌');
  insertDrawn(rec, uid, pickSlot(rec, uid, at), true);
  openTurn(g, nextPlayer(g, uid, (id) => dvAlive(g, id)));
  g.seq += 1;
  touch(rec, now);
  return rec;
}

/** 牌堆空了又猜錯：攤開自己的一張 */
export function openDavinci(input: GameRecord, uid: string, k: number, now: number): GameRecord {
  const { rec, g, state } = myTurn(input, uid);
  if (state.phase !== 'open') throw new GameError('WRONG_PHASE', '現在不用攤牌');
  if (!state.rows[uid].some((x) => x.k === k && x.v === null)) throw new GameError('BAD_REQUEST', '要選自己還蓋著的一張');
  openOwn(rec, uid, k);
  g.seq += 1;
  touch(rec, now);
  return rec;
}

function pickSlot(rec: GameRecord, uid: string, at: number | null): number {
  const slots = dvSlots(cardsOf(rec, uid), rec.priv[uid].drawn!);
  if (at === null && slots.length === 1) return slots[0];
  if (at === null) throw new GameError('BAD_REQUEST', '先選新牌要放在哪個位置');
  if (!slots.includes(at)) throw new GameError('BAD_REQUEST', '不能放在這個位置');
  return at;
}

/** silent：結束時才放進去的，不算玩家做的動作 */
function insertDrawn(rec: GameRecord, uid: string, at: number, open: boolean, silent = false) {
  const state = rec.pub.davinci!;
  const t = rec.priv[uid].drawn!;
  const { k, c } = state.drawn!;
  const put = <T>(row: T[], x: T) => [...row.slice(0, at), x, ...row.slice(at)];
  state.rows[uid] = put<DvTile>(state.rows[uid], { k, c, v: open ? tileValue(t) : null });
  rec.priv[uid] = { ...rec.priv[uid], cards: put(cardsOf(rec, uid), t), drawn: null };
  state.drawn = null;
  if (!silent) state.log.push({ t: 'place', by: uid, k, open });
}

function openOwn(rec: GameRecord, uid: string, k: number) {
  const g = rec.pub;
  const state = g.davinci!;
  const at = state.rows[uid].findIndex((x) => x.k === k);
  state.rows[uid][at].v = tileValue(cardsOf(rec, uid)[at]);
  state.log.push({ t: 'open', by: uid, k });
  const alive = g.playerIds.filter((id) => dvAlive(g, id));
  if (alive.length === 1) finishDavinci(rec, alive[0], 'cleared');
  else openTurn(g, nextPlayer(g, uid, (id) => dvAlive(g, id)));
}

export function finishDavinci(rec: GameRecord, winner: string, reason: 'cleared' | 'forfeit') {
  endGame(rec.pub, winner, reason);
  revealDavinci(rec);
}

/** 結束後把所有牌攤開 */
export function revealDavinci(rec: GameRecord) {
  const g = rec.pub;
  const state = g.davinci;
  if (!state) return;
  const holder = g.playerIds.find((id) => typeof rec.priv[id]?.drawn === 'number');
  if (state.drawn && holder) insertDrawn(rec, holder, dvSlots(cardsOf(rec, holder), rec.priv[holder].drawn!)[0], false, true);
  for (const id of g.playerIds) {
    const cards = cardsOf(rec, id);
    state.rows[id] = (state.rows[id] ?? []).map((x, i) => ({ ...x, v: tileValue(cards[i]) }));
  }
}

/** 有人中途離開：還沒開始就把牌還回去，已經開始就全部攤開 */
export function leaveDavinci(rec: GameRecord, uid: string, rng: Rng) {
  const g = rec.pub;
  const state = g.davinci!;
  const cards = cardsOf(rec, uid);
  if (g.status === 'placing') {
    rec.priv[HOUSE_ID] = { ...rec.priv[HOUSE_ID], cards: shuffle([...cardsOf(rec, HOUSE_ID), ...cards], rng) };
    for (const t of cards) {
      if (tileColor(t)) state.pile.w += 1;
      else state.pile.b += 1;
    }
    rec.priv[uid] = { ...rec.priv[uid], cards: [] };
    state.rows[uid] = [];
    return;
  }
  if (g.turn === uid && state.drawn) insertDrawn(rec, uid, dvSlots(cards, rec.priv[uid].drawn!)[0], true);
  const row = cardsOf(rec, uid);
  state.rows[uid] = state.rows[uid].map((x, i) => ({ ...x, v: tileValue(row[i]) }));
  state.log.push({ t: 'leave', by: uid });
}

/** 有人離開之後接著玩 */
export function resumeDavinci(rec: GameRecord, uid: string, rng: Rng) {
  const g = rec.pub;
  if (g.status === 'placing') return beginIfReady(rec, rng);
  if (g.turn === uid) openTurn(g, nextPlayer(g, uid, (id) => dvAlive(g, id)));
}
