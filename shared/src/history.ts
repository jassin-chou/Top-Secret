/**
 * 對戰紀錄：每打完一局，替每位玩家各留一筆。
 * 線上對戰由後端在棋局結束的那一刻寫入；跟電腦練習則由瀏覽器算好後送給後端保存。
 */
import { BOT_LEVELS, type BotLevel } from './bot.js';
import { GameError } from './errors.js';
import { normalizeSettings, opponentOf, othersOf } from './engine.js';
import { CELLS, checkerColorOf, hopCount, pegColor, seatsFor } from './checkers.js';
import { isBoardSettings, pieceCount, validatePlacement } from './plane.js';
import { codeLength, codeSymbols, isCodeSettings } from './code.js';
import { reviewShots, summarizeReview } from './review.js';
import { HOUSE_ID } from './types.js';
import type { GameDoc, GameMode, GameRecord, Guess, Plane, PlaneSettings, Settings, Shot, ShotResult } from './types.js';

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
  /** 跳棋：這局幾個人玩 */
  players?: number;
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
    // 三人跳棋：兩位對手的名字一起列
    oppName: othersOf(g, uid)
      .map((id) => g.players[id]?.name ?? '')
      .join('、'),
    oppUids: othersOf(g, uid).filter((id) => !g.players[id]?.bot),
    gameId: g.id,
    round: g.round,
    summary: settingsSummary(g.settings),
    moves: isBoardSettings(g.settings)
      ? shots.length
      : g.settings.mode === 'checkers'
        ? (g.moves ?? []).filter((m) => m.by === uid).length
        : g.settings.mode === 'gomoku'
          ? (g.stones ?? []).filter((s) => s.by === uid).length
          : (g.guesses?.[uid]?.length ?? 0),
    finishedAt: g.updatedAt,
  };
  if (g.settings.mode === 'range' && survivedLastTwo(g, uid)) entry.closeCall = true;
  if (g.settings.mode === 'gomoku' && g.firstTurn !== uid) entry.second = true;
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
  if (g.settings.mode === 'checkers' || g.settings.mode === 'gomoku') return out; // 步驟記在 detail.checkers／detail.gomoku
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
  return detail;
}

/** 列表只需要摘要；逐步紀錄等點進去再拿 */
export function withoutDetail(entry: HistoryEntry): HistoryEntry {
  const { detail: _detail, ...rest } = entry;
  return rest;
}

/** 線上對戰結束時，雙方各一筆 */
export function historyEntries(rec: GameRecord): Array<{ uid: string; entry: HistoryEntry }> {
  const out: Array<{ uid: string; entry: HistoryEntry }> = [];
  for (const uid of rec.pub.playerIds) {
    if (rec.pub.players[uid]?.bot) continue; // 線上的電腦玩家沒有紀錄
    const entry = historyEntryFor(rec, uid, { vs: 'friend' });
    if (entry) out.push({ uid, entry });
  }
  return out;
}

// ---- 練習紀錄由瀏覽器送來，後端要逐欄檢查 ----

const MODES: GameMode[] = ['plane', 'ship', 'ab', 'range', 'color', 'checkers', 'gomoku'];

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
  if (!MODES.includes(mode)) throw new GameError('BAD_REQUEST', '玩法不正確');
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
  if (BOT_LEVELS.includes(o.level as BotLevel)) entry.level = o.level as BotLevel;
  const detail = normalizeDetail(o.detail, mode);
  if (detail) entry.detail = detail;
  return entry;
}

// ---- 練習的逐步紀錄也是瀏覽器送來的：格式不對就整個不存（不影響紀錄本身） ----

const SHOT_RESULTS: ShotResult[] = ['head', 'body', 'miss', 'hit', 'sunk'];
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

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
