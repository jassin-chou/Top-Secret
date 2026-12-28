/**
 * 遊戲規則引擎：全部是純函式 (record, ...) => 新 record。
 * 後端在 Firestore 交易 / 記憶體鎖裡呼叫它們；Firestore 交易可能重跑，所以這裡不能有副作用。
 */
import { GameError } from './errors.js';
import {
  DEFAULT_SETTINGS,
  MAX_PLANES,
  MAX_SIZE,
  MIN_PLANES,
  MIN_SIZE,
  NO_DIAGONAL_TOUCH,
  cellKey,
  inBounds,
  isBoardSettings,
  isFeasible,
  pieceAt,
  pieceCount,
  pieceShapes,
  planeCells,
  shapeTooBig,
  validatePlacement,
} from './plane.js';
import { CLASSIC_FLEET, checkFleet, checkShape, shipName } from './shapes.js';
import {
  DEFAULT_AB,
  DEFAULT_COLOR,
  DEFAULT_RANGE_MAX,
  MAX_COLORS,
  MAX_DIGITS,
  MAX_PEGS,
  MAX_RANGE_MAX,
  MIN_COLORS,
  MIN_DIGITS,
  MIN_PEGS,
  MIN_RANGE_MAX,
  abScore,
  checkCode,
  codeLength,
  isCodeSettings,
} from './code.js';
import {
  CHECKERS_PIECES,
  DEFAULT_CHECKERS,
  chooseCheckersMove,
  checkerColorOf,
  pegColor,
  checkPath,
  hasAnyMove,
  homeCells,
  legalMoves,
  pegOccupancy,
  reachedTarget,
  seatsFor,
} from './checkers.js';
import { DEFAULT_GOMOKU, GOMOKU_SIZES, chooseGomokuMove, fiveFrom } from './gomoku.js';
import { DEFAULT_TRIO, TRIO_PLAYERS, revealRest, startTrio } from './trio.js';
import { DAVINCI_PLAYERS, DEFAULT_DAVINCI, dvAlive, leaveDavinci, resumeDavinci, revealDavinci, startDavinci } from './davinci.js';
import { isParty, partyBotStep } from './party.js';
import { PAIRS_PLAYERS, normalizePairsSettings, revealPairs, startPairs } from './pairs.js';
import { clone, emptyPrivate, endGame, isBot, isOnlineBot, isPracticeBot, nextPlayer, requirePlayer, touch, type Rng } from './record.js';
import { CHAT_GAP_MS, CHAT_KEEP, POKE_GAP_MS, POKE_LINE, cleanChatText, isQuickLine } from './chat.js';
import { HOUSE_ID } from './types.js';
import { ALL_MODES } from './modes.js';
import type { ChatMessage, CheckersSettings, GameDoc, GameMode, GameRecord, GameView, Guess, Plane, Settings, Shot, ShotResult } from './types.js';

export { isBot, isOnlineBot, isPracticeBot, type Rng } from './record.js';

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 6;
export const CODE_RE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;

export function generateRoomCode(rng: Rng = Math.random): string {
  let s = '';
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
  return s;
}

export function normalizeRoomCode(input: unknown): string {
  if (typeof input !== 'string') throw new GameError('BAD_REQUEST', '房號格式不正確');
  const code = input.trim().toUpperCase().replace(/[\s-]/g, '');
  if (!CODE_RE.test(code)) throw new GameError('BAD_REQUEST', '房號是 6 碼英數字，請再確認一次');
  return code;
}

export function normalizeName(input: unknown): string {
  if (typeof input !== 'string') throw new GameError('BAD_REQUEST', '請輸入暱稱');
  // 去掉控制字元，限制長度
  const name = input.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 12);
  if (!name) throw new GameError('BAD_REQUEST', '請輸入暱稱');
  return name;
}

export function normalizeSettings(input: unknown): Settings {
  const s = (input ?? {}) as Record<string, unknown>;
  const mode = s.mode ?? 'plane';
  if (!ALL_MODES.includes(mode as GameMode)) throw new GameError('BAD_REQUEST', '沒有這個玩法');

  if (mode === 'pairs') return normalizePairsSettings(s);

  if (mode === 'trio') {
    const rule = s.rule ?? DEFAULT_TRIO.rule;
    if (rule !== 'simple' && rule !== 'spicy') throw new GameError('BAD_REQUEST', '三重奏的規則設定不正確');
    return { mode: 'trio', rule };
  }

  if (mode === 'davinci') {
    const joker = s.joker ?? DEFAULT_DAVINCI.joker;
    if (typeof joker !== 'boolean') throw new GameError('BAD_REQUEST', '「－」的設定不正確');
    return { mode: 'davinci', joker };
  }

  if (mode === 'gomoku') {
    const size = (s.size as number | undefined) ?? DEFAULT_GOMOKU.size;
    if (!(GOMOKU_SIZES as readonly number[]).includes(size)) throw new GameError('BAD_REQUEST', '五子棋的棋盤只能是 15 路或 19 路');
    const rule = s.rule ?? DEFAULT_GOMOKU.rule;
    if (rule !== 'free' && rule !== 'exact') throw new GameError('BAD_REQUEST', '五子棋的規則設定不正確');
    return { mode: 'gomoku', size, rule };
  }

  if (mode === 'checkers') {
    const players = (s.players as number | undefined) ?? DEFAULT_CHECKERS.players;
    if (players !== 2 && players !== 3) throw new GameError('BAD_REQUEST', '跳棋可以 2 個人或 3 個人玩');
    const pieces = (s.pieces as number | undefined) ?? DEFAULT_CHECKERS.pieces;
    if (!(CHECKERS_PIECES as readonly number[]).includes(pieces)) throw new GameError('BAD_REQUEST', '跳棋每人可以用 6 顆或 10 顆棋子');
    const superJump = s.superJump === undefined ? DEFAULT_CHECKERS.superJump : s.superJump;
    if (typeof superJump !== 'boolean') throw new GameError('BAD_REQUEST', '「超級跳」設定不正確');
    const assist = s.assist === undefined ? DEFAULT_CHECKERS.assist : s.assist;
    if (typeof assist !== 'boolean') throw new GameError('BAD_REQUEST', '「落點提示」設定不正確');
    return { mode: 'checkers', players, pieces, superJump, assist };
  }

  if (mode === 'range') {
    const max = (s.max as number | undefined) ?? DEFAULT_RANGE_MAX;
    if (!Number.isInteger(max) || max < MIN_RANGE_MAX || max > MAX_RANGE_MAX) {
      throw new GameError('BAD_REQUEST', `終極密碼的範圍要在 1～${MIN_RANGE_MAX} 到 1～${MAX_RANGE_MAX} 之間`);
    }
    return { mode: 'range', max };
  }

  if (mode === 'color') {
    const pegs = (s.pegs as number | undefined) ?? DEFAULT_COLOR.pegs;
    if (!Number.isInteger(pegs) || pegs < MIN_PEGS || pegs > MAX_PEGS) {
      throw new GameError('BAD_REQUEST', `珠璣妙算的珠子要在 ${MIN_PEGS} 到 ${MAX_PEGS} 顆之間`);
    }
    const colors = (s.colors as number | undefined) ?? DEFAULT_COLOR.colors;
    if (!Number.isInteger(colors) || colors < MIN_COLORS || colors > MAX_COLORS) {
      throw new GameError('BAD_REQUEST', `珠璣妙算的顏色要在 ${MIN_COLORS} 到 ${MAX_COLORS} 種之間`);
    }
    const repeat = s.repeat === undefined ? DEFAULT_COLOR.repeat : s.repeat;
    if (typeof repeat !== 'boolean') throw new GameError('BAD_REQUEST', '「顏色可否重複」設定不正確');
    if (!repeat && colors < pegs) throw new GameError('BAD_REQUEST', `顏色不能重複時，至少要有 ${pegs} 種顏色`);
    return { mode: 'color', pegs, colors, repeat };
  }

  if (mode === 'ab') {
    const digits = (s.digits as number | undefined) ?? DEFAULT_AB.digits;
    if (!Number.isInteger(digits) || digits < MIN_DIGITS || digits > MAX_DIGITS) {
      throw new GameError('BAD_REQUEST', `幾A幾B 的位數要在 ${MIN_DIGITS} 到 ${MAX_DIGITS} 位之間`);
    }
    const repeat = s.repeat === undefined ? DEFAULT_AB.repeat : s.repeat;
    if (typeof repeat !== 'boolean') throw new GameError('BAD_REQUEST', '「數字可否重複」設定不正確');
    return { mode: 'ab', digits, repeat };
  }

  const size = (s.size as number | undefined) ?? DEFAULT_SETTINGS.size;
  if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) {
    throw new GameError('BAD_REQUEST', `棋盤大小需介於 ${MIN_SIZE}×${MIN_SIZE} 到 ${MAX_SIZE}×${MAX_SIZE}`);
  }
  const apart = NO_DIAGONAL_TOUCH ? '完全分開的' : '分開的';

  if (mode === 'ship') {
    const [fleet, fleetErr] = s.fleet === undefined ? [CLASSIC_FLEET, null] : checkFleet(s.fleet);
    if (!fleet) throw new GameError('BAD_REQUEST', fleetErr);
    if (fleet[0] > size) throw new GameError('BAD_REQUEST', `${shipName(fleet[0])}（${fleet[0]} 格）放不進 ${size}×${size} 的棋盤`);
    const settings: Settings = { mode: 'ship', size, fleet };
    if (!isFeasible(settings)) {
      throw new GameError(
        'BAD_REQUEST',
        `${size}×${size} 的棋盤放不下這支${fleet.length > 1 ? apart : ''}艦隊，請減少船隻或把格子調大`,
      );
    }
    return settings;
  }

  const planes = (s.planes as number | undefined) ?? DEFAULT_SETTINGS.planes;
  if (!Number.isInteger(planes) || planes < MIN_PLANES || planes > MAX_PLANES) {
    throw new GameError('BAD_REQUEST', `飛機數需介於 ${MIN_PLANES} 到 ${MAX_PLANES} 架`);
  }
  const [shape, shapeErr] = s.shape === undefined ? [DEFAULT_SETTINGS.shape, null] : checkShape(s.shape);
  if (!shape) throw new GameError('BAD_REQUEST', shapeErr);
  if (shapeTooBig(shape, size)) {
    throw new GameError('BAD_REQUEST', `這種飛機放不進 ${size}×${size} 的棋盤，請把格子調大`);
  }
  const settings: Settings = { mode: 'plane', size, planes, shape };
  if (!isFeasible(settings)) {
    throw new GameError(
      'BAD_REQUEST',
      `${size}×${size} 的棋盤放不下 ${planes} 架${planes > 1 ? apart : ''}「${shape.name}」，請減少飛機或把格子調大`,
    );
  }
  return settings;
}

/**
 * 對手：兩人對戰就是另一個人。
 * 三人跳棋時回傳「現在最相關的那位」：輪到別人時是正在走的人，否則是下一位。
 */
export function opponentOf(game: GameDoc, uid: string): string | null {
  const others = game.playerIds.filter((id) => id !== uid);
  if (others.length <= 1) return others[0] ?? null;
  if (game.turn && game.turn !== uid && others.includes(game.turn)) return game.turn;
  if (game.winner && game.winner !== uid) return game.winner;
  return others.find((id) => !game.players[id]?.left) ?? others[0];
}

/** 房裡除了自己以外的玩家 */
export function othersOf(game: Pick<GameDoc, 'playerIds'>, uid: string): string[] {
  return game.playerIds.filter((id) => id !== uid);
}

/** 這個玩法最多幾個人 */
export function maxPlayers(settings: Settings): number {
  if (settings.mode === 'checkers') return settings.players;
  if (settings.mode === 'trio') return TRIO_PLAYERS.max;
  if (settings.mode === 'davinci') return DAVINCI_PLAYERS.max;
  if (settings.mode === 'pairs') return PAIRS_PLAYERS.max;
  return 2;
}

/** 線上房間可以加電腦的玩法 */
export const canHaveBots = (settings: Settings) => isParty(settings) || (settings.mode === 'checkers' && settings.players > 2);

/** 剛進房間的玩家（Firestore 不接受 undefined，沒有頭貼就不要寫這個欄位） */
function newPlayer(name: string, avatar?: string | null): GameDoc['players'][string] {
  return { name, ready: false, left: false, wins: 0, ...(avatar ? { avatar } : {}) };
}

export function createGameRecord(opts: {
  id: string;
  uid: string;
  name: string;
  settings: Settings;
  now: number;
  /** 跳棋：開房的人選的棋子顏色 */
  color?: unknown;
  avatar?: string | null;
}): GameRecord {
  const { id, uid, name, settings, now } = opts;
  const color = settings.mode === 'checkers' ? pegColor(typeof opts.color === 'string' ? opts.color : null) : null;
  return {
    pub: {
      id,
      status: 'waiting',
      settings,
      hostId: uid,
      playerIds: [uid],
      players: { [uid]: newPlayer(name, opts.avatar) },
      turn: null,
      firstTurn: null,
      shots: { [uid]: [] },
      found: { [uid]: 0 },
      sunk: { [uid]: [] },
      guesses: { [uid]: [] },
      lastGuess: null,
      codes: null,
      range: null,
      answer: null,
      winner: null,
      endReason: null,
      reveal: null,
      rematch: [],
      round: 1,
      seq: 0,
      last: null,
      chat: [],
      ...(color ? { colors: { [uid]: color.key } } : {}),
      createdAt: now,
      updatedAt: now,
    },
    priv: { [uid]: { planes: null, secret: null } },
  };
}

/** 把每個人現在看到的棋子顏色固定下來（之後有人換色、離開，別人的預設色才不會跟著跳） */
function freezeColors(g: GameDoc): Record<string, string> {
  const colors: Record<string, string> = {};
  for (const id of g.playerIds) colors[id] = checkerColorOf(g, id).key;
  return colors;
}

/**
 * 房間超過這麼久沒有任何動作就算過期：
 * 邀請連結不能再加入，房裡的人也不能再下棋（還是看得到最後的棋盤）。
 */
export const ROOM_IDLE_MS = 24 * 60 * 60 * 1000;

export function isRoomExpired(game: GameDoc, now: number): boolean {
  return game.status !== 'closed' && now - game.updatedAt > ROOM_IDLE_MS;
}

/** 後端在每個會改變棋局的動作前呼叫（離開房間除外） */
export function assertRoomActive(game: GameDoc, uid: string, now: number) {
  if (!isRoomExpired(game, now)) return;
  if (game.playerIds.includes(uid)) {
    throw new GameError('ROOM_EXPIRED', '這間房間超過 24 小時沒有動靜，已經關閉了，請重新開一間');
  }
  throw new GameError('ROOM_EXPIRED', '這個邀請連結已經過期了（房間超過 24 小時沒有動靜），請朋友重新開一間房間');
}

/**
 * 把房間裡的某位玩家換成另一個身分（訪客改用以前登入過的 Google 帳號時用）。
 * uid 是很長的亂數字串，所以直接把整份公開資料裡的舊 uid 換成新 uid。
 */
export function reassignPlayer(input: GameRecord, from: string, to: string, now: number, avatar?: string | null): GameRecord {
  if (from === to || !input.pub.playerIds.includes(from)) return input;
  if (input.pub.playerIds.includes(to)) {
    throw new GameError(
      'SAME_ACCOUNT',
      '這個 Google 帳號已經是這間房間裡的另一位玩家了。同一個帳號不能跟自己對戰：請換一個 Google 帳號，或等這局結束再登入',
    );
  }
  const json = JSON.stringify(input.pub).split(JSON.stringify(from)).join(JSON.stringify(to));
  const rec: GameRecord = { pub: JSON.parse(json) as GameDoc, priv: structuredClone(input.priv) };
  if (rec.priv[from]) {
    rec.priv[to] = rec.priv[from];
    delete rec.priv[from];
  }
  if (avatar) rec.pub.players[to].avatar = avatar;
  touch(rec, now);
  return rec;
}

/**
 * 終極密碼不用準備：兩個人到齊就由系統藏好數字、直接開始（再來一局時也一樣）。
 * 數字放在只有後端讀得到的 HOUSE_ID 私密文件，雙方都看不到。
 */
function startRange(rec: GameRecord, rng: Rng) {
  const g = rec.pub;
  if (g.settings.mode !== 'range') return;
  const answer = 1 + Math.floor(rng() * g.settings.max);
  rec.priv[HOUSE_ID] = { planes: null, secret: String(answer) };
  g.range = { lo: 1, hi: g.settings.max };
  g.answer = null;
  for (const id of g.playerIds) g.players[id].ready = true;
  g.status = 'playing';
  if (!g.firstTurn) g.firstTurn = g.playerIds[Math.floor(rng() * 2)];
  g.turn = g.firstTurn;
}

/**
 * 跳棋不用準備：人到齊就擺好棋子開始。
 * 照加入的順序坐：第一位在下方，其他人順時針（兩人對面、三人隔一個角落）。
 */
function startCheckers(rec: GameRecord, rng: Rng) {
  const g = rec.pub;
  if (g.settings.mode !== 'checkers' || g.playerIds.length < g.settings.players) return;
  const seats = seatsFor(g.settings.players);
  g.seats = {};
  g.pegs = {};
  g.playerIds.forEach((id, i) => {
    g.seats![id] = seats[i];
    g.pegs![id] = homeCells(seats[i], (g.settings as CheckersSettings).pieces);
    g.players[id].ready = true;
  });
  g.moves = [];
  // 開始了：每個人的顏色固定下來
  g.colors = freezeColors(g);
  g.status = 'playing';
  if (!g.firstTurn) g.firstTurn = g.playerIds[Math.floor(rng() * g.playerIds.length)];
  g.turn = g.firstTurn;
}

/** 五子棋不用準備：兩個人到齊就開始，先下的人拿黑子 */
function startGomoku(rec: GameRecord, rng: Rng) {
  const g = rec.pub;
  if (g.settings.mode !== 'gomoku' || g.playerIds.length < 2) return;
  for (const id of g.playerIds) g.players[id].ready = true;
  g.stones = [];
  g.winLine = null;
  g.status = 'playing';
  if (!g.firstTurn) g.firstTurn = g.playerIds[Math.floor(rng() * g.playerIds.length)];
  g.turn = g.firstTurn;
}

/** 五子棋目前的棋盤：0 空、1 黑（先下的人）、2 白 */
export function gomokuBoard(g: Pick<GameDoc, 'settings' | 'stones' | 'firstTurn'>): Uint8Array {
  const size = g.settings.mode === 'gomoku' ? g.settings.size : 0;
  const board = new Uint8Array(size * size);
  for (const s of g.stones ?? []) board[s.c] = s.by === g.firstTurn ? 1 : 2;
  return board;
}

/** 五子棋：下一顆子在 at（y * size + x） */
export function placeStone(input: GameRecord, uid: string, at: number, now: number): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.settings.mode !== 'gomoku') throw new GameError('WRONG_PHASE', '這個玩法不是五子棋');
  if (g.status !== 'playing') throw new GameError('WRONG_PHASE', '現在不能下棋');
  if (g.turn !== uid) throw new GameError('NOT_YOUR_TURN', '還沒輪到你');
  const { size, rule } = g.settings;
  if (!Number.isInteger(at) || at < 0 || at >= size * size) throw new GameError('BAD_REQUEST', '要下在棋盤上');
  const board = gomokuBoard(g);
  if (board[at]) throw new GameError('BAD_REQUEST', '那裡已經有棋子了');

  g.seq += 1;
  g.stones = [...(g.stones ?? []), { by: uid, c: at, n: g.seq }];
  board[at] = uid === g.firstTurn ? 1 : 2;
  const line = fiveFrom(board, size, at, rule);
  if (line) {
    g.winLine = line;
    finish(rec, uid, 'cleared');
  } else if (g.stones.length >= size * size) {
    // 棋盤下滿還沒人連五：平手，換人拿黑子重下一局（不算輸贏）
    g.draws = (g.draws ?? 0) + 1;
    g.round += 1;
    g.firstTurn = opponentOf(g, g.firstTurn ?? uid) ?? uid;
    g.stones = [];
    g.turn = g.firstTurn;
  } else {
    g.turn = opponentOf(g, uid);
  }
  touch(rec, now);
  return rec;
}

/**
 * 跳棋：走一顆棋子到 to。
 * 沒給 path 時伺服器自己找路線；「自己跳」模式會給玩家一跳一跳點出來的 path，要逐跳檢查。
 */
export function moveChecker(
  input: GameRecord,
  uid: string,
  from: number,
  to: number,
  now: number,
  given?: number[] | null,
): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.settings.mode !== 'checkers') throw new GameError('WRONG_PHASE', '這個玩法不是跳棋');
  if (g.status !== 'playing') throw new GameError('WRONG_PHASE', '現在不能走棋');
  if (g.turn !== uid) throw new GameError('NOT_YOUR_TURN', '還沒輪到你');
  const settings = g.settings;
  const pegs = g.pegs ?? {};
  const mine = pegs[uid];
  const seat = g.seats?.[uid];
  if (!mine || seat === undefined) throw new GameError('INTERNAL', '找不到你的棋子');
  if (!Number.isInteger(from) || !Number.isInteger(to)) throw new GameError('BAD_REQUEST', '走法格式不正確');
  if (!mine.includes(from)) throw new GameError('BAD_REQUEST', '那不是你的棋子');

  const ids = g.playerIds;
  const occ = pegOccupancy(ids.map((id) => pegs[id] ?? []));
  let path: number[] | undefined;
  if (given) {
    if (!Array.isArray(given) || given[0] !== from || given[given.length - 1] !== to) throw new GameError('BAD_REQUEST', '走法格式不正確');
    const err = checkPath(occ, given, { superJump: settings.superJump, seat });
    if (err) throw new GameError('BAD_REQUEST', err);
    path = [...given];
  } else {
    path = legalMoves(occ, from, { superJump: settings.superJump, seat }).get(to);
  }
  if (!path) throw new GameError('BAD_REQUEST', '這顆棋子不能走到那裡');

  pegs[uid] = mine.map((c) => (c === from ? to : c)).sort((a, b) => a - b);
  g.pegs = pegs;
  g.seq += 1;
  g.moves = [...(g.moves ?? []), { by: uid, path, n: g.seq }];

  const after = pegOccupancy(ids.map((id) => pegs[id] ?? []));
  if (reachedTarget(after, pegs[uid], seat, settings.pieces)) {
    finish(rec, uid, 'cleared');
  } else {
    // 換下一位；沒有棋可以走的人這回合跳過
    let next = nextPlayer(g, uid);
    for (let i = 0; next && i < ids.length; i++) {
      const s = g.seats?.[next];
      if (s !== undefined && hasAnyMove(after, pegs[next] ?? [], { superJump: settings.superJump, seat: s })) break;
      next = nextPlayer(g, next);
    }
    g.turn = next;
  }
  touch(rec, now);
  return rec;
}

/** 這間房間在私密文件裡有哪些人的資料（終極密碼、三重奏、達文西密碼、對對碰多一份系統保管的） */
export function privateIds(game: Pick<GameDoc, 'playerIds' | 'settings'>): string[] {
  return game.settings.mode === 'range' || isParty(game.settings) ? [...game.playerIds, HOUSE_ID] : game.playerIds;
}

/** 房間裡多一位玩家 */
function addSeat(rec: GameRecord, uid: string, player: GameDoc['players'][string]) {
  const g = rec.pub;
  g.playerIds.push(uid);
  g.players[uid] = player;
  g.shots[uid] = [];
  g.found[uid] = 0;
  g.sunk[uid] = [];
  g.guesses[uid] = [];
  rec.priv[uid] = emptyPrivate();
}

export function joinGame(
  input: GameRecord,
  uid: string,
  name: string,
  now: number,
  rng: Rng = Math.random,
  /** 跳棋：想用的棋子顏色；別人已經用了就照預設給 */
  color?: unknown,
  avatar?: string | null,
): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  if (g.playerIds.includes(uid)) {
    // 重新進入同一房間：不改任何狀態
    return rec;
  }
  if (g.status === 'closed') throw new GameError('ROOM_CLOSED', '這個房間已經關閉了');
  if (g.playerIds.length >= maxPlayers(g.settings)) throw new GameError('ROOM_FULL', '房間已經滿了');
  if (g.status !== 'waiting') throw new GameError('ROOM_FULL', '這個房間已經開始了');
  addSeat(rec, uid, newPlayer(name, avatar));
  if (g.settings.mode === 'checkers') {
    const want = pegColor(typeof color === 'string' ? color : null);
    const others = g.playerIds.filter((id) => id !== uid);
    const colors = freezeColors({ ...g, playerIds: others });
    if (want && !Object.values(colors).includes(want.key)) colors[uid] = want.key;
    g.colors = colors;
  }
  startIfFull(rec, rng);
  touch(rec, now);
  return rec;
}

/** 人到齊了就進入下一階段（跳棋三人房還沒到齊就繼續等；三重奏這類人數不固定的，等開房的人按開始） */
function startIfFull(rec: GameRecord, rng: Rng) {
  const g = rec.pub;
  if (g.status !== 'waiting' || isParty(g.settings) || g.playerIds.length < maxPlayers(g.settings)) return;
  startRound(rec, rng);
}

/** 開始一局：不用準備的玩法直接發牌、擺好棋子，其他的進入準備階段 */
function startRound(rec: GameRecord, rng: Rng) {
  rec.pub.status = 'placing';
  startRange(rec, rng);
  startCheckers(rec, rng);
  startGomoku(rec, rng);
  if (rec.pub.settings.mode === 'trio') startTrio(rec, rng);
  if (rec.pub.settings.mode === 'davinci') startDavinci(rec, rng);
  if (rec.pub.settings.mode === 'pairs') startPairs(rec, rng);
}

/** 人數不固定的玩法（isParty）：開房的人覺得人夠了就開始 */
export function startGame(input: GameRecord, uid: string, now: number, rng: Rng = Math.random): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.hostId !== uid) throw new GameError('NOT_HOST', '只有開房的人可以按開始');
  if (g.status !== 'waiting') throw new GameError('WRONG_PHASE', '遊戲已經開始了');
  if (!isParty(g.settings)) throw new GameError('BAD_REQUEST', '人到齊就會自動開始');
  if (g.playerIds.length < 2) throw new GameError('BAD_REQUEST', '至少要兩位玩家，可以等朋友或加電腦');
  startRound(rec, rng);
  touch(rec, now);
  return rec;
}

/**
 * 開房的人在還沒開始前改玩法或細項（朋友打開連結時看到的就是新的玩法）。
 * 改完如果人數已經夠了（例如三人跳棋改成兩人），就直接開始。
 */
export function updateSettings(input: GameRecord, uid: string, raw: unknown, now: number, rng: Rng = Math.random): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.hostId !== uid) throw new GameError('NOT_HOST', '只有開房的人可以改玩法');
  if (g.status !== 'waiting') throw new GameError('WRONG_PHASE', '遊戲已經開始了，不能再改玩法');
  const settings = normalizeSettings(raw);
  const cap = maxPlayers(settings);
  const bots = g.playerIds.filter((id) => g.players[id].bot);
  const humans = g.playerIds.length - bots.length;
  if (humans > cap) throw new GameError('BAD_REQUEST', `房裡已經有 ${humans} 個人，這個玩法最多 ${cap} 人`);
  // 新的玩法坐不下的電腦就請它離開
  const keep = canHaveBots(settings) ? cap - humans : 0;
  for (const id of bots.slice(keep)) removeSeat(rec, id);
  g.settings = settings;
  startIfFull(rec, rng);
  touch(rec, now);
  return rec;
}

/**
 * 換跳棋的棋子顏色：只能在開始前（等人的時候）換，開始之後就固定了。
 * 別的真人已經用了就不行；被電腦用了，就跟電腦交換。
 */
export function setPegColor(input: GameRecord, uid: string, color: unknown, now: number): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.settings.mode !== 'checkers') throw new GameError('BAD_REQUEST', '只有跳棋可以選棋子顏色');
  if (g.status !== 'waiting') throw new GameError('WRONG_PHASE', '開始之後就不能換顏色了');
  const want = pegColor(typeof color === 'string' ? color : null);
  if (!want) throw new GameError('BAD_REQUEST', '沒有這個顏色');
  const colors = freezeColors(g);
  const mine = colors[uid];
  if (mine === want.key) return input;
  const holder = g.playerIds.find((id) => id !== uid && colors[id] === want.key);
  if (holder && !g.players[holder].bot && !isPracticeBot(holder)) {
    throw new GameError('BAD_REQUEST', `${g.players[holder].name} 已經用了${want.name}色，換一個吧`);
  }
  if (holder) colors[holder] = mine; // 跟電腦交換
  colors[uid] = want.key;
  g.colors = colors;
  touch(rec, now);
  return rec;
}

const BOT_LEVEL_LABEL = { easy: '簡單', normal: '普通', hard: '困難' } as const;
/** 線上房間裡的電腦，照順序用這幾個名字 */
const BOT_LETTERS = ['A', 'B', 'C', 'D', 'E'];
const botId = (letter: string) => `_bot${letter}`;

function hostOnly(g: GameDoc, uid: string, what: string) {
  requirePlayer(g, uid);
  if (g.hostId !== uid) throw new GameError('NOT_HOST', `只有開房的人可以${what}`);
  if (g.status !== 'waiting') throw new GameError('WRONG_PHASE', '遊戲已經開始了');
}

/** 等人的時候，開房的人可以用電腦補位子；三人跳棋坐滿就直接開始 */
export function addBot(input: GameRecord, uid: string, level: unknown, now: number, rng: Rng = Math.random): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  hostOnly(g, uid, '加電腦');
  if (!canHaveBots(g.settings)) throw new GameError('BAD_REQUEST', '這個玩法不能加電腦');
  if (g.playerIds.length >= maxPlayers(g.settings)) throw new GameError('ROOM_FULL', '位子已經滿了');
  const letter = BOT_LETTERS.find((x) => !g.players[botId(x)])!;
  const lv = level === 'easy' || level === 'hard' ? level : 'normal';
  addSeat(rec, botId(letter), { name: `電腦 ${letter}（${BOT_LEVEL_LABEL[lv]}）`, ready: true, left: false, wins: 0, bot: lv });
  if (g.settings.mode === 'checkers') g.colors = freezeColors(g);
  startIfFull(rec, rng);
  touch(rec, now);
  return rec;
}

/** 等人的時候，把加進來的電腦請走 */
export function removeBot(input: GameRecord, uid: string, id: unknown, now: number): GameRecord {
  const rec = clone(input);
  hostOnly(rec.pub, uid, '移除電腦');
  if (typeof id !== 'string' || !isOnlineBot(rec.pub, id)) throw new GameError('BAD_REQUEST', '沒有這台電腦');
  removeSeat(rec, id);
  touch(rec, now);
  return rec;
}

/**
 * 輪到線上的電腦時，由房裡任何一位真人的瀏覽器提醒伺服器「該電腦走了」。
 * seq 用來避免兩個人同時提醒、電腦走兩步：局面已經變了就什麼都不做。
 */
export function runBotTurn(input: GameRecord, uid: string, seq: number, now: number, rng: Rng = Math.random): GameRecord {
  const g0 = input.pub;
  requirePlayer(g0, uid);
  if (g0.status !== 'playing' || g0.seq !== seq || !isOnlineBot(g0, g0.turn)) return input;
  const bot = g0.turn!;
  const settings = g0.settings;
  if (settings.mode === 'gomoku') {
    const board = gomokuBoard(g0);
    const me = bot === g0.firstTurn ? 1 : 2;
    const at = chooseGomokuMove(board, settings.size, me, 3 - me, g0.players[bot].bot ?? 'normal', settings.rule, rng);
    return placeStone(input, bot, at, now);
  }
  if (isParty(settings)) return partyBotStep(input, bot, g0.players[bot].bot ?? 'normal', now, rng);
  if (settings.mode !== 'checkers') return input;
  const occ = pegOccupancy(g0.playerIds.map((id) => g0.pegs?.[id] ?? []));
  const last = [...(g0.moves ?? [])].reverse().find((m) => m.by === bot)?.path;
  const m = chooseCheckersMove(
    occ,
    g0.pegs?.[bot] ?? [],
    { ...settings, seat: g0.seats?.[bot] ?? 0, level: g0.players[bot].bot ?? 'normal', last },
    rng,
  );
  if (!m) return input;
  return moveChecker(input, bot, m.from, m.to, now);
}

/** 標記準備好；雙方都準備好就開始對戰 */
function markReady(rec: GameRecord, uid: string, rng: Rng) {
  const g = rec.pub;
  g.players[uid].ready = true;
  const bothReady = g.playerIds.length === 2 && g.playerIds.every((id) => g.players[id].ready);
  if (bothReady) {
    g.status = 'playing';
    if (!g.firstTurn) g.firstTurn = g.playerIds[Math.floor(rng() * 2)];
    g.turn = g.firstTurn;
  }
}

export function placePlanes(input: GameRecord, uid: string, planes: Plane[], now: number, rng: Rng = Math.random): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.status !== 'placing') throw new GameError('WRONG_PHASE', '現在不是擺放的階段');
  if (!isBoardSettings(g.settings)) throw new GameError('WRONG_PHASE', '這個玩法不用擺棋子');
  const err = validatePlacement(planes, g.settings);
  if (err) throw new GameError('INVALID_PLACEMENT', err);
  rec.priv[uid] = { ...rec.priv[uid], planes: planes.map((p) => ({ x: p.x, y: p.y, dir: p.dir })) };
  markReady(rec, uid, rng);
  touch(rec, now);
  return rec;
}

/** 幾A幾B、珠璣妙算：設定自己的密碼 */
export function setSecret(input: GameRecord, uid: string, secret: string, now: number, rng: Rng = Math.random): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.status !== 'placing') throw new GameError('WRONG_PHASE', '現在不能設定密碼');
  if (!isCodeSettings(g.settings)) throw new GameError('WRONG_PHASE', '這個玩法不用設定密碼');
  const [code, err] = checkCode(secret, g.settings);
  if (!code) throw new GameError('INVALID_PLACEMENT', err!);
  rec.priv[uid] = { ...rec.priv[uid], secret: code };
  markReady(rec, uid, rng);
  touch(rec, now);
  return rec;
}

export function unready(input: GameRecord, uid: string, now: number): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.status !== 'placing') throw new GameError('WRONG_PHASE', '對戰已經開始，不能再修改');
  g.players[uid].ready = false;
  touch(rec, now);
  return rec;
}

export function fire(input: GameRecord, uid: string, x: number, y: number, now: number): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.status !== 'playing') throw new GameError('WRONG_PHASE', '現在不能開火');
  if (g.turn !== uid) throw new GameError('NOT_YOUR_TURN', '還沒輪到你');
  if (!isBoardSettings(g.settings)) throw new GameError('WRONG_PHASE', '這個玩法不用開火，請用猜的');
  if (!inBounds({ x, y }, g.settings.size)) throw new GameError('BAD_REQUEST', '座標超出棋盤');
  const mine = g.shots[uid];
  if (mine.some((s) => s.x === x && s.y === y)) throw new GameError('ALREADY_SHOT', '這一格已經打過了');

  const opp = opponentOf(g, uid)!;
  const oppPlanes = rec.priv[opp]?.planes;
  if (!oppPlanes) throw new GameError('INTERNAL', '找不到對手的棋子資料');

  const shapes = pieceShapes(g.settings);
  const hit = pieceAt(oppPlanes, shapes, x, y);
  let r: ShotResult;
  let k: number | undefined;
  if (!hit) r = 'miss';
  else if (g.settings.mode === 'plane') r = hit.part === 'head' ? 'head' : 'body';
  else {
    // 海戰棋：這艘船的每一格（含這一發）都被打過了，就是擊沉
    const done = new Set(mine.map((s) => cellKey(s.x, s.y)));
    done.add(cellKey(x, y));
    const sunk = planeCells(oppPlanes[hit.piece], shapes[hit.piece]).every((c) => done.has(cellKey(c.x, c.y)));
    r = sunk ? 'sunk' : 'hit';
    if (sunk) k = hit.piece;
  }

  g.seq += 1;
  // Firestore 不接受 undefined：k 只有擊沉時才寫入
  const shot: Shot = k === undefined ? { x, y, r, n: g.seq } : { x, y, r, n: g.seq, k };
  mine.push(shot);
  g.last = { by: uid, ...shot };
  if (r === 'head' || r === 'sunk') g.found[uid] += 1;
  if (k !== undefined) g.sunk[uid].push({ ...oppPlanes[k], k });

  if (g.found[uid] >= pieceCount(g.settings)) {
    finish(rec, uid, 'cleared');
  } else {
    g.turn = opp;
  }
  touch(rec, now);
  return rec;
}

/**
 * 猜：幾A幾B、珠璣妙算猜對方的密碼；終極密碼猜系統藏的數字（猜中的人輸）。
 */
export function makeGuess(input: GameRecord, uid: string, guess: string, now: number): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.status !== 'playing') throw new GameError('WRONG_PHASE', '現在不能猜');
  if (g.turn !== uid) throw new GameError('NOT_YOUR_TURN', '還沒輪到你');
  if (g.settings.mode === 'range') return rangeGuess(rec, uid, guess, now);
  if (!isCodeSettings(g.settings)) throw new GameError('WRONG_PHASE', '這個玩法請用開火');
  const [code, err] = checkCode(guess, g.settings);
  if (!code) throw new GameError('BAD_REQUEST', err!);
  const mine = g.guesses[uid] ?? (g.guesses[uid] = []);
  if (mine.some((x) => x.g === code)) {
    throw new GameError('ALREADY_SHOT', g.settings.mode === 'color' ? '這組顏色已經猜過了' : '這個數字已經猜過了');
  }

  const opp = opponentOf(g, uid)!;
  const secret = rec.priv[opp]?.secret;
  if (!secret) throw new GameError('INTERNAL', '找不到對手的密碼');

  const { a, b } = abScore(secret, code);
  g.seq += 1;
  const entry = { g: code, a, b, n: g.seq };
  mine.push(entry);
  g.lastGuess = { ...entry, by: uid };

  if (a === codeLength(g.settings)) finish(rec, uid, 'cleared');
  else g.turn = opp;
  touch(rec, now);
  return rec;
}

/** 終極密碼：猜一個還在範圍內的數字。沒踩到就縮小範圍換對方；踩到了就是對方贏 */
function rangeGuess(rec: GameRecord, uid: string, raw: string, now: number): GameRecord {
  const g = rec.pub;
  const range = g.range;
  const answer = Number(rec.priv[HOUSE_ID]?.secret);
  if (!range || !Number.isInteger(answer)) throw new GameError('INTERNAL', '找不到這局的密碼');
  const text = String(raw ?? '').trim();
  if (!/^\d{1,4}$/.test(text)) throw new GameError('BAD_REQUEST', '請輸入一個數字');
  const n = Number(text);
  if (n < range.lo || n > range.hi) throw new GameError('BAD_REQUEST', `要猜 ${range.lo} 到 ${range.hi} 之間的數字`);

  g.seq += 1;
  const opp = opponentOf(g, uid)!;
  const mine = g.guesses[uid] ?? (g.guesses[uid] = []);
  if (n === answer) {
    const entry: Guess = { g: String(n), a: 1, b: 0, n: g.seq, lo: range.lo, hi: range.hi };
    mine.push(entry);
    g.lastGuess = { ...entry, by: uid };
    finish(rec, opp, 'cleared');
  } else {
    const next = n < answer ? { lo: n + 1, hi: range.hi } : { lo: range.lo, hi: n - 1 };
    const entry: Guess = { g: String(n), a: 0, b: 0, n: g.seq, ...next };
    mine.push(entry);
    g.lastGuess = { ...entry, by: uid };
    g.range = next;
    g.turn = opp;
  }
  touch(rec, now);
  return rec;
}

function finish(rec: GameRecord, winner: string, reason: 'cleared' | 'forfeit') {
  const g = rec.pub;
  endGame(g, winner, reason);
  if (g.settings.mode === 'trio') {
    revealRest(rec);
  } else if (g.settings.mode === 'davinci') {
    revealDavinci(rec);
  } else if (g.settings.mode === 'pairs') {
    revealPairs(rec);
  } else if (g.settings.mode === 'checkers' || g.settings.mode === 'gomoku') {
    // 跳棋、五子棋的棋子本來就是公開的，沒有要揭曉的東西
  } else if (g.settings.mode === 'range') {
    const answer = Number(rec.priv[HOUSE_ID]?.secret);
    g.answer = Number.isInteger(answer) ? answer : null;
  } else if (isCodeSettings(g.settings)) {
    const codes: Record<string, string> = {};
    for (const id of g.playerIds) codes[id] = rec.priv[id]?.secret ?? '';
    g.codes = codes;
  } else {
    const reveal: Record<string, Plane[]> = {};
    for (const id of g.playerIds) reveal[id] = rec.priv[id]?.planes ?? [];
    g.reveal = reveal;
  }
}

export function voteRematch(input: GameRecord, uid: string, now: number, rng: Rng = Math.random): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.status !== 'finished') throw new GameError('WRONG_PHASE', '這局還沒結束');
  // 人數不固定的玩法：有人走了，剩下的人還是可以接著玩
  if (isParty(g.settings)) for (const id of g.playerIds.filter((id) => g.players[id].left)) removeSeat(rec, id);
  const others = othersOf(g, uid);
  if (!others.length || others.some((id) => g.players[id].left)) {
    throw new GameError('OPPONENT_LEFT', others.length > 1 ? '有玩家已經離開房間了' : '對手已經離開房間');
  }
  if (!g.rematch.includes(uid)) g.rematch.push(uid);
  // 電腦一律同意再來一局
  for (const id of g.playerIds) if (isBot(g, id) && !g.rematch.includes(id)) g.rematch.push(id);

  if (g.playerIds.every((id) => g.rematch.includes(id))) {
    // 開新的一局：保留雙方上一局的擺法當作預設，換另一個人先攻
    g.round += 1;
    g.firstTurn = g.firstTurn ? nextPlayer(g, g.firstTurn) : null;
    g.turn = null;
    g.winner = null;
    g.endReason = null;
    g.reveal = null;
    g.codes = null;
    g.range = null;
    g.answer = null;
    g.rematch = [];
    g.last = null;
    g.lastGuess = null;
    for (const id of g.playerIds) {
      g.players[id].ready = false;
      g.shots[id] = [];
      g.found[id] = 0;
      g.sunk[id] = [];
      g.guesses[id] = [];
    }
    g.seats = null;
    g.pegs = null;
    g.moves = null;
    g.stones = null;
    g.winLine = null;
    // 不用準備的玩法會直接重新開始（換另一個人先）
    startRound(rec, rng);
  }
  touch(rec, now);
  return rec;
}

export function leaveGame(input: GameRecord, uid: string, now: number, rng: Rng = Math.random): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  g.players[uid].left = true;
  if ((isParty(g.settings) && g.playerIds.length > 1) || (g.settings.mode === 'checkers' && g.playerIds.length > 2)) {
    return leaveCrowd(rec, uid, now, rng);
  }
  const opp = opponentOf(g, uid);
  if (g.status === 'waiting' && g.settings.mode === 'checkers' && opp) {
    // 跳棋三人房還在等人：走的人讓出位子，房間留給其他人
    removeSeat(rec, uid);
    if (g.playerIds.every((id) => isBot(g, id))) g.status = 'closed';
  } else if (g.status === 'waiting' || !opp) {
    g.status = 'closed';
  } else if (g.status === 'placing' || g.status === 'playing') {
    finish(rec, opp, 'forfeit');
  } else if (g.status === 'finished') {
    g.rematch = g.rematch.filter((id) => id !== uid);
    if (g.players[opp].left) g.status = 'closed';
  }
  touch(rec, now);
  return rec;
}

/** 把一位玩家從房間拿掉，位子空出來 */
function removeSeat(rec: GameRecord, uid: string) {
  const g = rec.pub;
  g.playerIds = g.playerIds.filter((id) => id !== uid);
  for (const field of [g.players, g.shots, g.found, g.sunk, g.guesses, g.colors ?? {}] as Array<Record<string, unknown>>) delete field[uid];
  delete rec.priv[uid];
  g.rematch = g.rematch.filter((id) => id !== uid);
  if (g.hostId === uid) g.hostId = g.playerIds.find((id) => !isBot(g, id)) ?? g.playerIds[0];
  // 先攻的人不在了：下一局重新抽
  if (g.firstTurn === uid) g.firstTurn = null;
}

/**
 * 多人房有人離開：
 *   - 還在等人：讓出位子
 *   - 對戰中：他的棋子收走（三重奏的手牌留著給大家問、達文西密碼的牌全部攤開、對對碰收下的就算他的），剩下的人繼續；只剩一個人就算他贏
 *   - 結束後：大家都走了就關房
 */
function leaveCrowd(rec: GameRecord, uid: string, now: number, rng: Rng): GameRecord {
  const g = rec.pub;
  const wasTurn = g.turn === uid;
  const stay = g.playerIds.filter((id) => !g.players[id].left);
  const humans = stay.filter((id) => !isBot(g, id));
  if (g.status === 'waiting') {
    removeSeat(rec, uid);
    if (!humans.length) g.status = 'closed';
  } else if (g.status === 'placing' || g.status === 'playing') {
    if (g.pegs) delete g.pegs[uid];
    if (g.settings.mode === 'davinci') leaveDavinci(rec, uid, rng);
    // 達文西密碼：牌全部被猜出來的人雖然還在房間，也算出局了
    const alive = g.settings.mode === 'davinci' && g.status === 'playing' ? stay.filter((id) => dvAlive(g, id)) : stay;
    if (!humans.length) {
      // 真人都走了：剩下電腦也不用下了
      g.status = 'closed';
    } else if (alive.length <= 1) {
      finish(rec, alive[0], 'forfeit');
    } else if (g.settings.mode === 'davinci') {
      resumeDavinci(rec, uid, rng);
    } else if (wasTurn) {
      g.turn = nextPlayer(g, uid);
    }
    // 走的人剛好翻到一半：翻開的牌先蓋回去
    if (g.trio && wasTurn) g.trio.open = [];
    if (g.pairs && wasTurn) g.pairs.open = [];
  } else if (g.status === 'finished') {
    g.rematch = g.rematch.filter((id) => id !== uid);
    if (!humans.length) g.status = 'closed';
  }
  touch(rec, now);
  return rec;
}

/**
 * 說一句話：快捷句（line）或自己打的字（text）。
 * 對手進房後到房間關閉前都可以說；太頻繁會被擋下。
 */
export function say(input: GameRecord, uid: string, msg: { line?: unknown; text?: unknown }, now: number): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  if (g.status === 'waiting') throw new GameError('WRONG_PHASE', '朋友還沒進來，等一下再聊');
  if (g.status === 'closed') throw new GameError('ROOM_CLOSED', '這個房間已經關閉了');

  const entry: ChatMessage = { n: 0, by: uid, at: now };
  if (msg.line !== undefined && msg.line !== null) {
    if (!isQuickLine(msg.line)) throw new GameError('BAD_REQUEST', '不認得這句話');
    entry.line = msg.line;
  } else {
    entry.text = cleanChatText(msg.text);
  }

  const chat = g.chat ?? [];
  const mine = chat.filter((m) => m.by === uid);
  const lastMine = mine[mine.length - 1];
  if (lastMine && now - lastMine.at < CHAT_GAP_MS) throw new GameError('TOO_FAST', '說太快了，休息一下');
  if (entry.line === POKE_LINE) {
    const lastPoke = [...mine].reverse().find((m) => m.line === POKE_LINE);
    if (lastPoke && now - lastPoke.at < POKE_GAP_MS) throw new GameError('TOO_FAST', '剛剛才催過，等幾秒再催');
  }

  entry.n = (chat[chat.length - 1]?.n ?? 0) + 1;
  g.chat = [...chat, entry].slice(-CHAT_KEEP);
  touch(rec, now);
  return rec;
}

/** 某位玩家能看到的資料 */
export function viewFor(rec: GameRecord, uid: string | null): GameView {
  return {
    game: rec.pub,
    me: uid && rec.pub.playerIds.includes(uid) ? (rec.priv[uid] ?? { planes: null, secret: null }) : null,
  };
}
