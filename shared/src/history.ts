/**
 * 對戰紀錄：每打完一局，替每位玩家各留一筆。
 * 線上對戰由後端在棋局結束的那一刻寫入；跟電腦練習則由瀏覽器算好後送給後端保存。
 */
import { BOT_LEVELS, type BotLevel } from './bot.js';
import { GameError } from './errors.js';
import { normalizeSettings, opponentOf, othersOf } from './engine.js';
import { isParty } from './party.js';
import { ALL_MODES } from './modes.js';
import { isBot } from './record.js';
import { TABLE, TRIO_PLAYERS } from './trio.js';
import { DASH, DAVINCI_PLAYERS } from './davinci.js';
import { PAIRS_FACES, PAIRS_PLAYERS, bestPairsRun, maxPairsCards } from './pairs.js';
import { CELLS, checkerColorOf, hopCount, pegColor, seatsFor } from './checkers.js';
import { isBoardSettings, pieceCount, validatePlacement } from './plane.js';
import { codeLength, codeSymbols, isCodeSettings } from './code.js';
import { reviewShots, summarizeReview } from './review.js';
import { HOUSE_ID } from './types.js';
import type { DvEvent, GameDoc, GameMode, GameRecord, Guess, PairsSettings, Plane, PlaneSettings, Settings, Shot, ShotResult } from './types.js';

/** 飛機版覆盤摘要：推理分數、幾砲打在最好的格子、最幸運的一砲、幾次推到 100% */
export interface PlaneReviewStats {
  score: number;
  shots: number;
  best: number;
  /** 打中機頭的砲裡，當時機率最低的（第一砲不算） */
  lucky?: number;
  sure: number;
}

export function planeReviewStats(settings: PlaneSettings, shots: Shot[]): PlaneReviewStats {
  const sum = summarizeReview(reviewShots(settings, shots));
  const out: PlaneReviewStats = { score: sum.score, shots: sum.shots, best: sum.bestPicks, sure: sum.sureHeads };
  if (sum.luckiest !== null) out.lucky = Math.round(sum.luckiest * 10000) / 10000;
  return out;
}

/** 一方在這局的完整資料（結束後才記，所以棋子位置、密碼都可以公開） */
export interface SideDetail {
  /** 飛機版、海戰棋：自己藏的飛機／船 */
  pieces?: Plane[];
  /** 飛機版、海戰棋：自己打出去的每一發（n 是全局順序） */
  shots?: Shot[];
  /** 幾A幾B、珠璣妙算：自己的密碼 */
  code?: string;
  /** 幾A幾B、珠璣妙算、終極密碼：自己猜的每一次 */
  guesses?: Guess[];
}

/** 一局的詳細紀錄，可以在對戰紀錄裡一步一步重播 */
export interface GameDetail {
  settings: Settings;
  /** 這局是不是我先攻 */
  meFirst: boolean;
  me: SideDetail;
  opp: SideDetail;
  /** 終極密碼：系統藏的數字 */
  answer?: number;
  /** 跳棋：每位玩家（照輪流順序）和每一步 */
  checkers?: CheckersDetail;
  /** 五子棋：照順序的每一手（me：是不是我下的）和連成五顆的那一排 */
  gomoku?: GomokuDetail;
  trio?: TrioDetail;
  davinci?: DavinciDetail;
  pairs?: PairsDetail;
}

/** 對對碰：整副牌（牌的編號）和每一次翻了哪兩個位置；p 是第幾位玩家 */
export interface PairsDetail {
  players: Array<{ name: string; me: boolean }>;
  cards: number[];
  turns: Array<{ p: number; ok: boolean; open: number[] }>;
}

/** 三重奏：開局的牌和每一回合翻了什麼。s 是 -1 代表桌上，否則是第幾位玩家 */
export interface TrioDetail {
  players: Array<{ name: string; me: boolean; hand: number[] }>;
  table: number[];
  turns: Array<{ p: number; ok: boolean; open: Array<{ s: number; i: number; v: number }> }>;
}

/** 達文西密碼：每人最後的那一排（k 代號、t 牌的編號）和每一個動作；by、to 換成第幾位玩家 */
export interface DavinciDetail {
  players: Array<{ name: string; me: boolean; ks: number[]; ts: number[] }>;
  steps: DavinciStep[];
}

export interface DavinciStep {
  t: DvEvent['t'];
  p: number;
  k?: number;
  /** draw：黑 0、白 1 */
  c?: number;
  /** guess：猜誰、猜幾、對不對 */
  to?: number;
  v?: number;
  ok?: boolean;
  /** place：攤開還是蓋著 */
  open?: boolean;
}

export interface GomokuDetail {
  stones: Array<{ me: boolean; c: number }>;
  winLine?: number[];
}

/** 跳棋的逐步紀錄：p 是第幾位玩家（players 的索引） */
export interface CheckersDetail {
  /** color：棋子顏色（PEG_PALETTE 的 key）；舊紀錄沒有，照順序用預設色 */
  players: Array<{ name: string; seat: number; me: boolean; color?: string }>;
  moves: Array<{ p: number; path: number[] }>;
}

export interface HistoryEntry {
  /** 線上：房號-局數；練習：p-練習代碼-局數。同一局重複寫入會覆蓋，不會變兩筆 */
  id: string;
  mode: GameMode;
  result: 'win' | 'lose';
  endReason: 'cleared' | 'forfeit';
  vs: 'friend' | 'bot';
  /** 跟電腦練習時的難度 */
  level?: BotLevel;
  myName: string;
  oppName: string;
  /** 對手是誰（真人的 uid；電腦不列）。用來看「跟某位好友的對戰紀錄」，舊紀錄沒有這欄 */
  oppUids?: string[];
  gameId: string;
  round: number;
  /** 這局的設定，例如「10×10，3 架經典」 */
  summary: string;
  /** 飛機版、海戰棋：開了幾砲；其他玩法：猜了幾次 */
  moves: number;
  /** 飛機版、海戰棋：打中幾砲 */
  hits?: number;
  /** 飛機版、海戰棋：每人有幾架飛機／幾艘船 */
  pieces?: number;
  /** 飛機版、海戰棋：對手打下了我幾架飛機／幾艘船 */
  oppFound?: number;
  /** 五子棋：我拿白子（後下） */
  second?: boolean;
  /** 飛機版：我的第一砲就打中機頭 */
  firstShotHead?: boolean;
  /** 飛機版：賽後覆盤的摘要（給獎牌用；詳細的每一砲在紀錄頁再算） */
  review?: PlaneReviewStats;
  /** 終極密碼：只剩 2 個數字時輪到我，還喊中安全的那個 */
  closeCall?: boolean;
  /** 跳棋：我一步最多連跳幾次 */
  longestHop?: number;
  /** 跳棋、三重奏、達文西密碼、對對碰：這局幾個人玩 */
  players?: number;
  /** 三重奏：我收下了哪幾組 */
  trios?: number[];
  /** 對對碰：我收下幾對 */
  pairs?: number;
  /** 達文西密碼、對對碰：一回合最多連續猜中幾張、連續收下幾對 */
  bestRun?: number;
  finishedAt: number;
  /** 逐步紀錄（加入這個功能之前打的局沒有） */
  detail?: GameDetail;
}

/**
 * 一次最多送幾筆對戰紀錄給瀏覽器（只是保險：一般人打不到這麼多局；
 * 列表不帶逐步紀錄，一筆不到 1KB，5000 筆也還在 Vercel 回應大小限制內）
 */
export const HISTORY_LIMIT = 5000;

export function settingsSummary(s: Settings): string {
  if (s.mode === 'checkers') return `${s.players} 人、每人 ${s.pieces} 顆${s.superJump ? '，超級跳' : ''}${s.assist ? '' : '，自己跳'}`;
  if (s.mode === 'trio') return s.rule === 'simple' ? '簡單規則' : '進階規則';
  if (s.mode === 'davinci') return s.joker ? '有「－」牌' : '經典';
  if (s.mode === 'pairs') return `${PAIRS_FACES[s.face].name} ${s.cards} 張${s.mono ? '，單色' : ''}`;
  if (s.mode === 'gomoku') return `${s.size} 路，${s.rule === 'exact' ? '標準規則（長連不算）' : '自由規則'}`;
  if (s.mode === 'range') return `1～${s.max}`;
  if (s.mode === 'color') return `${s.pegs} 顆珠子、${s.colors} 種顏色${s.repeat ? '，顏色可重複' : ''}`;
  if (s.mode === 'ab') return `${s.digits} 位數${s.repeat ? '，數字可重複' : ''}`;
  if (s.mode === 'ship') return `${s.size}×${s.size}，${s.fleet.length} 艘船`;
  return `${s.size}×${s.size}，${s.planes} 架「${s.shape.name}」`;
}

/** 從一局已結束的棋局，算出某位玩家的紀錄；還沒分出勝負就回傳 null */
export function historyEntryFor(
  rec: GameRecord,
  uid: string,
  opts: { vs: 'friend' | 'bot'; level?: BotLevel; idPrefix?: string },
): HistoryEntry | null {
  const g = rec.pub;
  if (g.status !== 'finished' || !g.winner || !g.playerIds.includes(uid)) return null;
  const opp = opponentOf(g, uid);
  if (!opp) return null;
  const shots = g.shots?.[uid] ?? [];
  const entry: HistoryEntry = {
    id: `${opts.idPrefix ?? ''}${g.id}-${g.round}`,
    mode: g.settings.mode,
    result: g.winner === uid ? 'win' : 'lose',
    endReason: g.endReason === 'forfeit' ? 'forfeit' : 'cleared',
    vs: opts.vs,
    myName: g.players[uid]?.name ?? '',
    oppName: oppNames(g, uid),
    oppUids: othersOf(g, uid).filter((id) => !g.players[id]?.bot),
    gameId: g.id,
    round: g.round,
    summary: `${isParty(g.settings) ? `${g.playerIds.length} 人，` : ''}${settingsSummary(g.settings)}`,
    moves: countMoves(g, uid),
    finishedAt: g.updatedAt,
  };
  if (g.settings.mode === 'range' && survivedLastTwo(g, uid)) entry.closeCall = true;
  if (g.settings.mode === 'gomoku' && g.firstTurn !== uid) entry.second = true;
  if (isParty(g.settings)) entry.players = g.playerIds.length;
  if (g.trio) entry.trios = [...(g.trio.won[uid] ?? [])];
  if (g.davinci) {
    entry.hits = dvGuessesOf(g, uid).filter((e) => e.ok).length;
    entry.bestRun = bestRun(g, uid);
  }
  if (g.pairs) {
    entry.pairs = g.pairs.won[uid]?.length ?? 0;
    entry.bestRun = bestPairsRun(g.pairs, uid);
  }
  if (g.settings.mode === 'checkers') {
    entry.players = g.playerIds.length;
    entry.longestHop = Math.max(0, ...(g.moves ?? []).filter((m) => m.by === uid).map((m) => hopCount(m.path)));
  }
  if (isBoardSettings(g.settings)) {
    entry.hits = shots.filter((s) => s.r !== 'miss').length;
    entry.pieces = pieceCount(g.settings);
    entry.oppFound = g.found?.[opp] ?? 0;
    if (g.settings.mode === 'plane') {
      entry.firstShotHead = shots[0]?.r === 'head';
      if (shots.length) entry.review = planeReviewStats(g.settings, shots);
    }
  }
  if (opts.level) entry.level = opts.level;
  entry.detail = gameDetail(rec, uid, opp);
  return entry;
}

/** 對手的名字：很多人就一起列；兩台以上的電腦合成「3 台電腦」 */
function oppNames(g: GameDoc, uid: string): string {
  const others = othersOf(g, uid);
  const bots = others.filter((id) => isBot(g, id));
  const names = others.filter((id) => bots.length < 2 || !bots.includes(id)).map((id) => g.players[id]?.name ?? '');
  return [...names, ...(bots.length > 1 ? [`${bots.length} 台電腦`] : [])].join('、');
}

/** 開了幾砲、猜了幾次、走了幾步… */
function countMoves(g: GameDoc, uid: string): number {
  const mine = (list: Array<{ by: string }> | null | undefined) => (list ?? []).filter((x) => x.by === uid).length;
  if (isBoardSettings(g.settings)) return g.shots?.[uid]?.length ?? 0;
  if (g.settings.mode === 'checkers') return mine(g.moves);
  if (g.settings.mode === 'gomoku') return mine(g.stones);
  if (g.trio) return mine(g.trio.turns);
  if (g.davinci) return dvGuessesOf(g, uid).length;
  if (g.pairs) return mine(g.pairs.turns);
  return g.guesses?.[uid]?.length ?? 0;
}

const dvGuessesOf = (g: GameDoc, uid: string) =>
  (g.davinci?.log ?? []).filter((e): e is Extract<DvEvent, { t: 'guess' }> => e.t === 'guess' && e.by === uid);

/** 達文西密碼：同一回合裡連續猜中幾張（換人就重新算） */
function bestRun(g: GameDoc, uid: string): number {
  let best = 0;
  let run = 0;
  for (const e of g.davinci?.log ?? []) {
    if (e.t === 'guess' && e.by === uid && e.ok) best = Math.max(best, ++run);
    else if (e.t !== 'leave') run = 0;
  }
  return best;
}

/** 終極密碼：有沒有在只剩 2 個數字時輪到自己、還喊中安全的那個 */
function survivedLastTwo(g: GameDoc, uid: string): boolean {
  if (g.settings.mode !== 'range') return false;
  const all = g.playerIds.flatMap((id) => (g.guesses?.[id] ?? []).map((x) => ({ ...x, by: id }))).sort((a, b) => a.n - b.n);
  let lo = 1;
  let hi = g.settings.max;
  for (const x of all) {
    if (x.by === uid && hi - lo === 1 && x.a === 0) return true;
    if (x.lo !== undefined && x.hi !== undefined) {
      lo = x.lo;
      hi = x.hi;
    }
  }
  return false;
}

/** Firestore 不收 undefined：沒有的欄位就不要放 */
function side(rec: GameRecord, id: string): SideDetail {
  const g = rec.pub;
  const out: SideDetail = {};
  if (g.settings.mode === 'checkers' || g.settings.mode === 'gomoku' || isParty(g.settings)) return out; // 步驟記在 detail 的同名欄位
  if (g.settings.mode === 'range') {
    out.guesses = (g.guesses?.[id] ?? []).map(({ g: guess, a, b, n, lo, hi }) =>
      lo !== undefined && hi !== undefined ? { g: guess, a, b, n, lo, hi } : { g: guess, a, b, n },
    );
  } else if (isCodeSettings(g.settings)) {
    const code = rec.priv[id]?.secret ?? g.codes?.[id];
    if (code) out.code = code;
    out.guesses = (g.guesses?.[id] ?? []).map(({ g: guess, a, b, n }) => ({ g: guess, a, b, n }));
  } else {
    const pieces = rec.priv[id]?.planes ?? g.reveal?.[id];
    if (pieces?.length) out.pieces = pieces.map(({ x, y, dir }) => ({ x, y, dir }));
    out.shots = (g.shots?.[id] ?? []).map(({ x, y, r, n, k }) => (k === undefined ? { x, y, r, n } : { x, y, r, n, k }));
  }
  return out;
}

export function gameDetail(rec: GameRecord, uid: string, opp: string): GameDetail {
  const detail: GameDetail = { settings: rec.pub.settings, meFirst: rec.pub.firstTurn === uid, me: side(rec, uid), opp: side(rec, opp) };
  if (rec.pub.settings.mode === 'range') {
    const answer = rec.pub.answer ?? Number(rec.priv[HOUSE_ID]?.secret);
    if (Number.isInteger(answer)) detail.answer = answer;
  }
  if (rec.pub.settings.mode === 'gomoku') {
    const g = rec.pub;
    detail.gomoku = { stones: (g.stones ?? []).map((s) => ({ me: s.by === uid, c: s.c })) };
    if (g.winLine?.length) detail.gomoku.winLine = [...g.winLine];
  }
  if (rec.pub.settings.mode === 'checkers') {
    const g = rec.pub;
    const ids = g.playerIds;
    detail.checkers = {
      players: ids.map((id) => ({
        name: g.players[id]?.name ?? '',
        seat: g.seats?.[id] ?? 0,
        me: id === uid,
        color: checkerColorOf(g, id).key,
      })),
      moves: (g.moves ?? []).map((m) => ({ p: ids.indexOf(m.by), path: [...m.path] })),
    };
  }
  if (rec.pub.trio) detail.trio = trioDetail(rec.pub, uid);
  if (rec.pub.davinci) detail.davinci = davinciDetail(rec.pub, uid);
  if (rec.pub.pairs) detail.pairs = pairsDetail(rec.pub, uid);
  return detail;
}

function pairsDetail(g: GameDoc, uid: string): PairsDetail {
  const { final, turns } = g.pairs!;
  const ids = g.playerIds;
  return {
    players: ids.map((id) => ({ name: g.players[id]?.name ?? '', me: id === uid })),
    cards: [...(final ?? [])],
    turns: turns.map((t) => ({ p: ids.indexOf(t.by), ok: t.ok, open: t.open.map((o) => o.i) })),
  };
}

function trioDetail(g: GameDoc, uid: string): TrioDetail {
  const { final, turns } = g.trio!;
  const ids = g.playerIds;
  const table = (final?.table ?? []).map((v) => v ?? 0);
  const hands = ids.map((id) => [...(final?.hands[id] ?? [])]);
  // 收走的牌放回去，就是開局的樣子
  for (const { ok, open } of turns) {
    if (!ok) continue;
    for (const r of open) {
      if (r.from === TABLE) table[r.i] = r.v;
      else hands[ids.indexOf(r.from)]?.push(r.v);
    }
  }
  return {
    players: ids.map((id, i) => ({ name: g.players[id]?.name ?? '', me: id === uid, hand: hands[i].sort((a, b) => a - b) })),
    table,
    turns: turns.map((x) => ({
      p: ids.indexOf(x.by),
      ok: x.ok,
      open: x.open.map((r) => ({ s: r.from === TABLE ? -1 : ids.indexOf(r.from), i: r.i, v: r.v })),
    })),
  };
}

function davinciDetail(g: GameDoc, uid: string): DavinciDetail {
  const { rows, log } = g.davinci!;
  const ids = g.playerIds;
  return {
    players: ids.map((id) => ({
      name: g.players[id]?.name ?? '',
      me: id === uid,
      ks: (rows[id] ?? []).map((x) => x.k),
      ts: (rows[id] ?? []).map((x) => (x.v ?? 0) * 2 + x.c),
    })),
    steps: log.map((e): DavinciStep => {
      const p = ids.indexOf(e.by);
      if (e.t === 'draw') return { t: e.t, p, k: e.k, c: e.c };
      if (e.t === 'guess') return { t: e.t, p, k: e.k, to: ids.indexOf(e.to), v: e.v, ok: e.ok };
      if (e.t === 'place') return { t: e.t, p, k: e.k, open: e.open };
      return e.t === 'open' ? { t: e.t, p, k: e.k } : { t: e.t, p };
    }),
  };
}

/** 列表只需要摘要；逐步紀錄等點進去再拿 */
export function withoutDetail(entry: HistoryEntry): HistoryEntry {
  const { detail: _detail, ...rest } = entry;
  return rest;
}

/** 線上對戰結束時，雙方各一筆 */
export function historyEntries(rec: GameRecord): Array<{ uid: string; entry: HistoryEntry }> {
  const out: Array<{ uid: string; entry: HistoryEntry }> = [];
  const g = rec.pub;
  const bots = g.playerIds.filter((id) => g.players[id]?.bot);
  // 房裡只有一位真人：算跟電腦練習，不列入排行榜；難度照最弱的那台算
  const alone = g.playerIds.length - bots.length === 1;
  const weakest = BOT_LEVELS.find((lv) => bots.some((id) => g.players[id].bot === lv));
  for (const uid of g.playerIds) {
    if (bots.includes(uid)) continue; // 線上的電腦玩家沒有紀錄
    const entry = historyEntryFor(rec, uid, alone ? { vs: 'bot', level: weakest } : { vs: 'friend' });
    if (entry) out.push({ uid, entry });
  }
  return out;
}

// ---- 練習紀錄由瀏覽器送來，後端要逐欄檢查 ----

function str(v: unknown, max: number, field: string): string {
  if (typeof v !== 'string') throw new GameError('BAD_REQUEST', `${field} 格式不正確`);
  return v.trim().slice(0, max);
}

function count(v: unknown, field: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 10000) {
    throw new GameError('BAD_REQUEST', `${field} 格式不正確`);
  }
  return v;
}

/** 檢查瀏覽器送來的練習紀錄，只留下認得的欄位 */
export function normalizePracticeEntry(raw: unknown, now: number): HistoryEntry {
  const o = (raw ?? {}) as Record<string, unknown>;
  const mode = o.mode as GameMode;
  if (!ALL_MODES.includes(mode)) throw new GameError('BAD_REQUEST', '玩法不正確');
  if (o.result !== 'win' && o.result !== 'lose') throw new GameError('BAD_REQUEST', '勝負不正確');
  const gameId = str(o.gameId, 12, '代碼');
  if (!/^[A-Z0-9]{4,12}$/.test(gameId)) throw new GameError('BAD_REQUEST', '代碼不正確');
  const round = count(o.round, '局數');
  const entry: HistoryEntry = {
    id: `p-${gameId}-${round}`,
    mode,
    result: o.result,
    endReason: o.endReason === 'forfeit' ? 'forfeit' : 'cleared',
    vs: 'bot',
    myName: str(o.myName, 20, '暱稱'),
    oppName: str(o.oppName, 20, '對手名稱'),
    gameId,
    round,
    summary: str(o.summary, 60, '設定'),
    moves: count(o.moves, '步數'),
    finishedAt: now,
  };
  if (o.hits !== undefined && (mode === 'plane' || mode === 'ship')) entry.hits = count(o.hits, '命中數');
  if (mode === 'range' && o.closeCall === true) entry.closeCall = true;
  if (mode === 'gomoku' && o.second === true) entry.second = true;
  if (mode === 'checkers') {
    if (o.longestHop !== undefined) entry.longestHop = count(o.longestHop, '連跳次數');
    if (o.players === 2 || o.players === 3) entry.players = o.players;
  }
  if (mode === 'trio' || mode === 'davinci') {
    if (isInt(o.players, 2, TRIO_PLAYERS.max)) entry.players = o.players;
    if (mode === 'davinci' && o.hits !== undefined) entry.hits = count(o.hits, '猜中次數');
    if (mode === 'davinci' && o.bestRun !== undefined) entry.bestRun = count(o.bestRun, '連續猜中');
    if (mode === 'trio' && isInts(o.trios, 1, 12, 12)) entry.trios = o.trios;
  }
  if (mode === 'pairs') {
    if (isInt(o.players, 2, PAIRS_PLAYERS.max)) entry.players = o.players;
    if (o.pairs !== undefined) entry.pairs = count(o.pairs, '收下幾對');
    if (o.bestRun !== undefined) entry.bestRun = count(o.bestRun, '連續收下');
  }
  if (BOT_LEVELS.includes(o.level as BotLevel)) entry.level = o.level as BotLevel;
  const detail = normalizeDetail(o.detail, mode);
  if (detail) entry.detail = detail;
  return entry;
}

// ---- 練習的逐步紀錄也是瀏覽器送來的：格式不對就整個不存（不影響紀錄本身） ----

const SHOT_RESULTS: ShotResult[] = ['head', 'body', 'miss', 'hit', 'sunk'];
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

const isInts = (v: unknown, min: number, max: number, most: number): v is number[] =>
  Array.isArray(v) && v.length <= most && v.every((x) => isInt(x, min, max));

function normalizeSide(raw: unknown, settings: Settings): SideDetail | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const out: SideDetail = {};
  if (settings.mode === 'range') {
    const { max } = settings;
    if (!Array.isArray(o.guesses) || o.guesses.length > max) return null;
    const guesses: Guess[] = [];
    for (const raw of o.guesses as Array<Record<string, unknown>>) {
      if (typeof raw?.g !== 'string' || !/^\d{1,4}$/.test(raw.g) || Number(raw.g) < 1 || Number(raw.g) > max) return null;
      if (!isInt(raw.a, 0, 1) || !isInt(raw.n, 0, 100000)) return null;
      const guess: Guess = { g: raw.g, a: raw.a, b: 0, n: raw.n };
      if (raw.lo !== undefined || raw.hi !== undefined) {
        if (!isInt(raw.lo, 1, max) || !isInt(raw.hi, 0, max)) return null;
        guess.lo = raw.lo;
        guess.hi = raw.hi;
      }
      guesses.push(guess);
    }
    out.guesses = guesses;
    return out;
  }
  if (isCodeSettings(settings)) {
    const len = codeLength(settings);
    const symbols = codeSymbols(settings);
    const valid = (v: unknown): v is string =>
      typeof v === 'string' && v.length === len && [...v].every((c) => /\d/.test(c) && Number(c) < symbols);
    if (o.code !== undefined) {
      if (!valid(o.code)) return null;
      out.code = o.code;
    }
    if (!Array.isArray(o.guesses) || o.guesses.length > 500) return null;
    const guesses: Guess[] = [];
    for (const raw of o.guesses as Array<Record<string, unknown>>) {
      if (!valid(raw?.g)) return null;
      if (!isInt(raw.a, 0, len) || !isInt(raw.b, 0, len) || !isInt(raw.n, 0, 100000)) return null;
      guesses.push({ g: raw.g, a: raw.a, b: raw.b, n: raw.n });
    }
    out.guesses = guesses;
    return out;
  }
  if (!isBoardSettings(settings)) return null;
  if (o.pieces !== undefined) {
    if (validatePlacement(o.pieces, settings)) return null;
    out.pieces = (o.pieces as Plane[]).map(({ x, y, dir }) => ({ x, y, dir }));
  }
  const max = settings.size * settings.size;
  if (!Array.isArray(o.shots) || o.shots.length > max) return null;
  const shots: Shot[] = [];
  for (const raw of o.shots as Array<Record<string, unknown>>) {
    if (!isInt(raw?.x, 0, settings.size - 1) || !isInt(raw.y, 0, settings.size - 1)) return null;
    if (!SHOT_RESULTS.includes(raw.r as ShotResult) || !isInt(raw.n, 0, 100000)) return null;
    const shot: Shot = { x: raw.x, y: raw.y, r: raw.r as ShotResult, n: raw.n };
    if (raw.k !== undefined) {
      if (!isInt(raw.k, 0, pieceCount(settings) - 1)) return null;
      shot.k = raw.k;
    }
    shots.push(shot);
  }
  out.shots = shots;
  return out;
}

export function normalizeDetail(raw: unknown, mode: GameMode): GameDetail | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  let settings: Settings;
  try {
    settings = normalizeSettings(o.settings);
  } catch {
    return null;
  }
  if (settings.mode !== mode) return null;
  if (settings.mode === 'gomoku') {
    const gomoku = normalizeGomoku(o.gomoku, settings.size);
    if (!gomoku) return null;
    return { settings, meFirst: o.meFirst === true, me: {}, opp: {}, gomoku };
  }
  if (settings.mode === 'checkers') {
    const checkers = normalizeCheckers(o.checkers, settings.players);
    if (!checkers) return null;
    return { settings, meFirst: o.meFirst === true, me: {}, opp: {}, checkers };
  }
  if (settings.mode === 'trio') {
    const trio = normalizeTrio(o.trio);
    return trio && { settings, meFirst: o.meFirst === true, me: {}, opp: {}, trio };
  }
  if (settings.mode === 'davinci') {
    const davinci = normalizeDavinci(o.davinci);
    return davinci && { settings, meFirst: o.meFirst === true, me: {}, opp: {}, davinci };
  }
  if (settings.mode === 'pairs') {
    const pairs = normalizePairs(o.pairs, settings);
    return pairs && { settings, meFirst: o.meFirst === true, me: {}, opp: {}, pairs };
  }
  const me = normalizeSide(o.me, settings);
  const opp = normalizeSide(o.opp, settings);
  if (!me || !opp) return null;
  const detail: GameDetail = { settings, meFirst: o.meFirst === true, me, opp };
  if (settings.mode === 'range' && o.answer !== undefined) {
    if (!isInt(o.answer, 1, settings.max)) return null;
    detail.answer = o.answer;
  }
  return detail;
}

function normalizeGomoku(raw: unknown, size: number): GomokuDetail | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(o.stones) || o.stones.length > size * size) return null;
  const seen = new Set<number>();
  const stones: GomokuDetail['stones'] = [];
  for (const s of o.stones as Array<Record<string, unknown>>) {
    if (!isInt(s?.c, 0, size * size - 1) || seen.has(s.c as number)) return null;
    seen.add(s.c as number);
    stones.push({ me: s.me === true, c: s.c as number });
  }
  const out: GomokuDetail = { stones };
  if (Array.isArray(o.winLine) && o.winLine.length >= 5 && o.winLine.length <= size && o.winLine.every((c) => isInt(c, 0, size * size - 1))) {
    out.winLine = o.winLine as number[];
  }
  return out;
}

function normalizeCheckers(raw: unknown, count: number): CheckersDetail | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(o.players) || o.players.length !== count || !Array.isArray(o.moves) || o.moves.length > 3000) return null;
  const seats = seatsFor(count);
  const players: CheckersDetail['players'] = [];
  for (const p of o.players as Array<Record<string, unknown>>) {
    if (typeof p?.name !== 'string' || !seats.includes(p.seat as number)) return null;
    const color = pegColor(typeof p.color === 'string' ? p.color : null)?.key;
    players.push({ name: p.name.slice(0, 20), seat: p.seat as number, me: p.me === true, ...(color ? { color } : {}) });
  }
  if (players.filter((p) => p.me).length !== 1) return null;
  const moves: CheckersDetail['moves'] = [];
  for (const m of o.moves as Array<Record<string, unknown>>) {
    if (!isInt(m?.p, 0, count - 1) || !Array.isArray(m.path) || m.path.length < 2 || m.path.length > 80) return null;
    if (!m.path.every((c) => isInt(c, 0, CELLS.length - 1))) return null;
    moves.push({ p: m.p, path: m.path as number[] });
  }
  return { players, moves };
}

/** 多人玩法的玩家名單：剛好一位是自己 */
function normalizePlayers<T>(raw: unknown, most: number, rest: (p: Record<string, unknown>) => T | null) {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > most) return null;
  const out: Array<{ name: string; me: boolean } & T> = [];
  for (const p of raw as Array<Record<string, unknown>>) {
    const more = typeof p?.name === 'string' ? rest(p) : null;
    if (!more) return null;
    out.push({ name: (p.name as string).slice(0, 20), me: p.me === true, ...more });
  }
  return out.filter((p) => p.me).length === 1 ? out : null;
}

function normalizeTrio(raw: unknown): TrioDetail | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const players = normalizePlayers(o.players, TRIO_PLAYERS.max, (p) => (isInts(p.hand, 1, 12, 12) ? { hand: p.hand } : null));
  if (!players || !isInts(o.table, 1, 12, 12) || !Array.isArray(o.turns) || o.turns.length > 1000) return null;
  const turns: TrioDetail['turns'] = [];
  for (const x of o.turns as Array<Record<string, unknown>>) {
    if (!isInt(x?.p, 0, players.length - 1) || !Array.isArray(x.open) || !x.open.length || x.open.length > 3) return null;
    const open: TrioDetail['turns'][number]['open'] = [];
    for (const r of x.open as Array<Record<string, unknown>>) {
      if (!isInt(r?.s, -1, players.length - 1) || !isInt(r.i, 0, 11) || !isInt(r.v, 1, 12)) return null;
      open.push({ s: r.s, i: r.i, v: r.v });
    }
    turns.push({ p: x.p, ok: x.ok === true, open });
  }
  return { players, table: o.table, turns };
}

function normalizePairs(raw: unknown, { face, cards: size }: PairsSettings): PairsDetail | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const players = normalizePlayers(o.players, PAIRS_PLAYERS.max, () => ({}));
  if (!players || !isInts(o.cards, 0, maxPairsCards(face) - 1, size) || new Set(o.cards).size !== size) return null;
  if (!Array.isArray(o.turns) || o.turns.length > 2000) return null;
  const turns: PairsDetail['turns'] = [];
  for (const x of o.turns as Array<Record<string, unknown>>) {
    if (!isInt(x?.p, 0, players.length - 1) || !isInts(x.open, 0, size - 1, 2) || x.open.length !== 2) return null;
    turns.push({ p: x.p, ok: x.ok === true, open: x.open });
  }
  return { players, cards: o.cards, turns };
}

const STEP_KINDS: DavinciStep['t'][] = ['draw', 'guess', 'place', 'open', 'leave'];

function normalizeDavinci(raw: unknown): DavinciDetail | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const tiles = (DASH + 1) * 2;
  const players = normalizePlayers(o.players, DAVINCI_PLAYERS.max, (p) =>
    isInts(p.ks, 0, 99, tiles) && isInts(p.ts, 0, tiles - 1, tiles) && p.ks.length === p.ts.length ? { ks: p.ks, ts: p.ts } : null,
  );
  if (!players || !Array.isArray(o.steps) || o.steps.length > 1000) return null;
  const steps: DavinciStep[] = [];
  for (const x of o.steps as Array<Record<string, unknown>>) {
    if (!STEP_KINDS.includes(x?.t as DavinciStep['t']) || !isInt(x.p, 0, players.length - 1)) return null;
    const step: DavinciStep = { t: x.t as DavinciStep['t'], p: x.p };
    if (isInt(x.k, 0, 99)) step.k = x.k;
    if (isInt(x.c, 0, 1)) step.c = x.c;
    if (isInt(x.to, 0, players.length - 1)) step.to = x.to;
    if (isInt(x.v, 0, DASH)) step.v = x.v;
    if (typeof x.ok === 'boolean') step.ok = x.ok;
    if (typeof x.open === 'boolean') step.open = x.open;
    steps.push(step);
  }
  return { players, steps };
}
