/**
 * 戰績、獎牌與排行榜規則。
 *
 * - 每位玩家一份 PlayerStats（後端存在 players/{uid}），每打完一局更新一次
 * - 勝率、連勝只算「跟真人」的對戰；跟電腦練習另外計數，只影響練習類獎牌
 * - 排行榜只列出用 Google 登入、而且跟真人打滿 MIN_RANKED_GAMES 局的玩家
 */
import type { BotLevel } from './bot.js';
import { GameError } from './errors.js';
import type { HistoryEntry } from './history.js';
import { ALL_MODES } from './modes.js';
import type { GameMode } from './types.js';

export interface ModeRecord {
  games: number;
  wins: number;
  /** 目前連勝 */
  streak: number;
  bestStreak: number;
}

export interface EarnedMedal {
  at: number;
  /** 在哪一局拿到的（對戰紀錄的 id） */
  game: string;
}

export interface PlayerStats {
  /** 排行榜上的名字：Gmail 的 @ 前面那段；訪客是 null */
  name: string | null;
  google: boolean;
  /** 自己上傳的頭貼（代號，見 avatar.ts）；沒有是 null */
  avatar: string | null;
  // ---- 跟真人 ----
  games: number;
  wins: number;
  streak: number;
  bestStreak: number;
  modes: Record<GameMode, ModeRecord>;
  /** 對戰過的真人（uid，最多記 50 位） */
  opponents: string[];
  // ---- 跟電腦 ----
  botGames: number;
  botWins: number;
  botHardWins: number;
  medals: Partial<Record<MedalId, EarnedMedal>>;
  /**
   * 自己挑的展示獎牌（最多 SHOWCASE_MAX 面，照挑的順序）。
   * 沒挑過是 null：排行榜自動顯示最稀有的 DEFAULT_SHOWN 面；挑了空的就只顯示 +N。
   */
  showcase: MedalId[] | null;
  /** 最近算過的對戰紀錄 id，避免同一局算兩次 */
  recent: string[];
  updatedAt: number;
}

export const MIN_RANKED_GAMES = 3;
/** 自己挑的展示獎牌最多幾面 */
export const SHOWCASE_MAX = 4;
/** 沒挑過時，排行榜自動顯示最稀有的幾面 */
export const DEFAULT_SHOWN = SHOWCASE_MAX;

const emptyMode = (): ModeRecord => ({ games: 0, wins: 0, streak: 0, bestStreak: 0 });

const everyMode = (of: (m: GameMode) => ModeRecord) => Object.fromEntries(ALL_MODES.map((m) => [m, of(m)])) as Record<GameMode, ModeRecord>;

export function emptyStats(): PlayerStats {
  return {
    name: null,
    google: false,
    avatar: null,
    games: 0,
    wins: 0,
    streak: 0,
    bestStreak: 0,
    modes: everyMode(emptyMode),
    opponents: [],
    botGames: 0,
    botWins: 0,
    botHardWins: 0,
    medals: {},
    showcase: null,
    recent: [],
    updatedAt: 0,
  };
}

/** 舊資料或缺欄位時補齊 */
export function normalizeStats(raw: Partial<PlayerStats> | null | undefined): PlayerStats {
  const base = emptyStats();
  if (!raw) return base;
  return {
    ...base,
    ...raw,
    modes: everyMode((m) => ({ ...emptyMode(), ...raw.modes?.[m] })),
    opponents: raw.opponents ?? [],
    medals: raw.medals ?? {},
    showcase: Array.isArray(raw.showcase) ? raw.showcase : null,
    recent: raw.recent ?? [],
  };
}

/** Gmail 的 @ 前面那段，當排行榜名字 */
export function nameFromEmail(email: string | null | undefined): string | null {
  const prefix = email?.split('@')[0]?.trim();
  return prefix ? prefix.slice(0, 30) : null;
}

// ---------------------------------------------------------------------------
// 獎牌
// ---------------------------------------------------------------------------

export type MedalShape = 'round' | 'shield' | 'star' | 'hex' | 'ribbon' | 'diamond' | 'crown' | 'heart';
export type MedalColor =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'ruby'
  | 'sapphire'
  | 'teal'
  | 'amethyst'
  | 'emerald'
  | 'rose'
  | 'obsidian'
  | 'midnight';
export type MedalIcon =
  | 'star'
  | 'swords'
  | 'trophy'
  | 'flame'
  | 'plane'
  | 'ship'
  | 'digits'
  | 'triad'
  | 'target'
  | 'bolt'
  | 'shield'
  | 'arrow'
  | 'eye'
  | 'leap'
  | 'hexstar'
  | 'people'
  | 'repeat'
  | 'moon'
  | 'chip'
  | 'bomb'
  | 'palette'
  | 'pentad'
  | 'lens'
  | 'dice'
  | 'stones'
  | 'fiveRow'
  | 'trio'
  | 'tiles'
  | 'pairs'
  | 'code';

/** 1 普通、2 稀有、3 史詩、4 傳說：排行榜上越稀有的排越前面 */
export type MedalTier = 1 | 2 | 3 | 4;

const TIER_NAME: Record<MedalTier, string> = { 1: '普通', 2: '稀有', 3: '史詩', 4: '傳說' };

interface MedalDef {
  id: string;
  name: string;
  desc: string;
  tier: MedalTier;
  shape: MedalShape;
  color: MedalColor;
  icon: MedalIcon;
  /** 專屬獎牌：打不出來，由後端發給指定的人；沒有的人看不到這一格 */
  exclusive?: true;
  /** s 是已經加上這一局之後的戰績，e 是這一局 */
  check(s: PlayerStats, e: HistoryEntry): boolean;
}

const vsFriend = (e: HistoryEntry) => e.vs === 'friend';
const cleanWin = (e: HistoryEntry) => e.result === 'win' && e.endReason === 'cleared';
const boardMode = (e: HistoryEntry) => e.mode === 'plane' || e.mode === 'ship';
/** 尋機頭跟真人、有覆盤資料；many：至少 2 架飛機（1 架太容易推） */
const planeReview = (e: HistoryEntry, many = false) =>
  vsFriend(e) && e.mode === 'plane' && e.review && (!many || (e.pieces ?? 0) >= 2) ? e.review : null;
/** 台灣時間幾點 */
const taipeiHour = (ts: number) => new Date(ts + 8 * 3600_000).getUTCHours();

const DEFS = [
  // ---- 入門 ----
  { id: 'first_win', name: '初登場勝利', desc: '第一次贏真人', tier: 1, shape: 'round', color: 'bronze', icon: 'star',
    check: (s) => s.wins >= 1 },
  { id: 'games_10', name: '十戰老兵', desc: '跟真人打滿 10 場', tier: 1, shape: 'round', color: 'silver', icon: 'swords',
    check: (s) => s.games >= 10 },
  { id: 'rematch', name: '再來一局！', desc: '在同一個房間打到第 5 局', tier: 1, shape: 'ribbon', color: 'teal', icon: 'repeat',
    check: (_s, e) => vsFriend(e) && e.round >= 5 },
  { id: 'night_owl', name: '夜貓子', desc: '半夜 0～5 點跟真人打完一局', tier: 1, shape: 'round', color: 'midnight', icon: 'moon',
    check: (_s, e) => vsFriend(e) && taipeiHour(e.finishedAt) < 5 },
  { id: 'trainee', name: '勤奮練習生', desc: '跟電腦練習 10 局', tier: 1, shape: 'round', color: 'bronze', icon: 'chip',
    check: (s) => s.botGames >= 10 },

  // ---- 稀有 ----
  { id: 'streak_3', name: '三連勝', desc: '跟真人連贏 3 場', tier: 2, shape: 'ribbon', color: 'ruby', icon: 'flame',
    check: (s) => s.bestStreak >= 3 },
  { id: 'plane_ace', name: '王牌飛行員', desc: '尋機頭贏真人 10 場', tier: 2, shape: 'hex', color: 'sapphire', icon: 'plane',
    check: (s) => s.modes.plane.wins >= 10 },
  { id: 'ship_admiral', name: '艦隊司令', desc: '海戰棋贏真人 10 場', tier: 2, shape: 'hex', color: 'teal', icon: 'ship',
    check: (s) => s.modes.ship.wins >= 10 },
  { id: 'ab_genius', name: '數字神算', desc: '幾A幾B 贏真人 10 場', tier: 2, shape: 'hex', color: 'amethyst', icon: 'digits',
    check: (s) => s.modes.ab.wins >= 10 },
  { id: 'all_rounder', name: '三棲全能', desc: '尋機頭、海戰棋、幾A幾B 都贏過真人', tier: 2, shape: 'diamond', color: 'emerald', icon: 'triad',
    check: (s) => (['plane', 'ship', 'ab'] as const).every((m) => s.modes[m].wins >= 1) },
  { id: 'sharpshooter', name: '神射手', desc: '尋機頭或海戰棋贏真人，命中率 60% 以上（至少開 8 砲）', tier: 2, shape: 'round', color: 'ruby', icon: 'target',
    check: (_s, e) => vsFriend(e) && boardMode(e) && cleanWin(e) && e.moves >= 8 && (e.hits ?? 0) / e.moves >= 0.6 },
  { id: 'quick_crack', name: '速解密碼', desc: '幾A幾B 跟真人對戰，5 次以內猜中', tier: 2, shape: 'star', color: 'amethyst', icon: 'bolt',
    check: (_s, e) => vsFriend(e) && e.mode === 'ab' && cleanWin(e) && e.moves <= 5 },
  { id: 'close_call', name: '死裡逃生', desc: '終極密碼只剩 2 個數字時輪到你，還喊中安全的那個', tier: 2, shape: 'ribbon', color: 'rose', icon: 'bomb',
    check: (_s, e) => vsFriend(e) && e.mode === 'range' && e.closeCall === true },
  { id: 'color_eye', name: '火眼金睛', desc: '珠璣妙算跟真人對戰，5 次以內猜中', tier: 2, shape: 'star', color: 'emerald', icon: 'palette',
    check: (_s, e) => vsFriend(e) && e.mode === 'color' && cleanWin(e) && e.moves <= 5 },
  { id: 'leapfrog', name: '連環跳', desc: '跳棋跟真人對戰，一步連跳 5 次以上', tier: 2, shape: 'star', color: 'sapphire', icon: 'leap',
    check: (_s, e) => vsFriend(e) && e.mode === 'checkers' && (e.longestHop ?? 0) >= 5 },
  { id: 'social', name: '好人緣', desc: '跟 5 位不同的人對戰過', tier: 2, shape: 'round', color: 'rose', icon: 'people',
    check: (s) => s.opponents.length >= 5 },
  { id: 'review_lucky', name: '神來一筆', desc: '尋機頭跟真人對戰，用當時機率不到 5% 的一砲打中機頭（第一砲不算）', tier: 2, shape: 'star', color: 'amethyst', icon: 'dice',
    check: (_s, e) => (planeReview(e)?.lucky ?? 1) < 0.05 },
  { id: 'review_sure', name: '鐵口直斷', desc: '尋機頭跟真人對戰，一局裡有 2 砲是推到 100% 一定是機頭才開火', tier: 2, shape: 'shield', color: 'sapphire', icon: 'target',
    check: (_s, e) => (planeReview(e)?.sure ?? 0) >= 2 },
  { id: 'bot_slayer', name: '電腦剋星', desc: '打敗「困難」的電腦', tier: 2, shape: 'hex', color: 'obsidian', icon: 'chip',
    check: (s) => s.botHardWins >= 1 },

  // ---- 史詩 ----
  { id: 'plane_general', name: '尋機頭大元帥', desc: '尋機頭跟真人連贏 5 場', tier: 3, shape: 'shield', color: 'sapphire', icon: 'plane',
    check: (s) => s.modes.plane.bestStreak >= 5 },
  { id: 'ship_general', name: '海戰棋大將軍', desc: '海戰棋跟真人連贏 5 場', tier: 3, shape: 'shield', color: 'teal', icon: 'ship',
    check: (s) => s.modes.ship.bestStreak >= 5 },
  { id: 'ab_general', name: '密碼破譯大師', desc: '幾A幾B 跟真人連贏 5 場', tier: 3, shape: 'shield', color: 'amethyst', icon: 'digits',
    check: (s) => s.modes.ab.bestStreak >= 5 },
  { id: 'range_general', name: '拆彈專家', desc: '終極密碼跟真人連贏 5 場', tier: 3, shape: 'shield', color: 'ruby', icon: 'bomb',
    check: (s) => s.modes.range.bestStreak >= 5 },
  { id: 'color_general', name: '調色大師', desc: '珠璣妙算跟真人連贏 5 場', tier: 3, shape: 'shield', color: 'emerald', icon: 'palette',
    check: (s) => s.modes.color.bestStreak >= 5 },
  { id: 'gomoku_white', name: '後發制人', desc: '五子棋跟真人對戰，拿白子（後下）贏一場', tier: 1, shape: 'round', color: 'silver', icon: 'stones',
    check: (_s, e) => vsFriend(e) && e.mode === 'gomoku' && e.result === 'win' && e.second === true },
  { id: 'gomoku_quick', name: '速戰速決', desc: '五子棋跟真人對戰，自己只下 10 手以內就連成五子', tier: 2, shape: 'star', color: 'ruby', icon: 'fiveRow',
    check: (_s, e) => vsFriend(e) && e.mode === 'gomoku' && e.result === 'win' && e.endReason === 'cleared' && e.moves <= 10 },
  { id: 'gomoku_general', name: '五子棋國手', desc: '五子棋跟真人連贏 5 場', tier: 3, shape: 'shield', color: 'midnight', icon: 'stones',
    check: (s) => s.modes.gomoku.bestStreak >= 5 },
  { id: 'checkers_general', name: '跳棋國手', desc: '跳棋跟真人連贏 5 場', tier: 3, shape: 'shield', color: 'midnight', icon: 'hexstar',
    check: (s) => s.modes.checkers.bestStreak >= 5 },
  { id: 'trio_seven', name: '幸運七', desc: '三重奏跟真人對戰，湊齊三張 7 獲勝', tier: 2, shape: 'star', color: 'gold', icon: 'trio',
    check: (_s, e) => vsFriend(e) && e.mode === 'trio' && cleanWin(e) && (e.trios ?? []).includes(7) },
  { id: 'trio_general', name: '金頭腦', desc: '三重奏跟真人連贏 3 場', tier: 3, shape: 'shield', color: 'rose', icon: 'trio',
    check: (s) => s.modes.trio.bestStreak >= 3 },
  { id: 'davinci_run', name: '勢如破竹', desc: '達文西密碼跟真人對戰，一回合連續猜中 4 張', tier: 2, shape: 'star', color: 'midnight', icon: 'tiles',
    check: (_s, e) => vsFriend(e) && e.mode === 'davinci' && (e.bestRun ?? 0) >= 4 },
  { id: 'davinci_general', name: '達文西傳人', desc: '達文西密碼跟真人連贏 3 場', tier: 3, shape: 'shield', color: 'obsidian', icon: 'tiles',
    check: (s) => s.modes.davinci.bestStreak >= 3 },
  { id: 'pairs_run', name: '過目不忘', desc: '對對碰跟真人對戰，一回合連續收下 4 對', tier: 2, shape: 'star', color: 'emerald', icon: 'pairs',
    check: (_s, e) => vsFriend(e) && e.mode === 'pairs' && (e.bestRun ?? 0) >= 4 },
  { id: 'pairs_general', name: '記憶大師', desc: '對對碰跟真人連贏 3 場', tier: 3, shape: 'shield', color: 'teal', icon: 'pairs',
    check: (s) => s.modes.pairs.bestStreak >= 3 },
  { id: 'pentathlon', name: '五項全能', desc: '尋機頭、海戰棋、幾A幾B、終極密碼、珠璣妙算都贏過真人', tier: 3, shape: 'diamond', color: 'gold', icon: 'pentad',
    check: (s) => (['plane', 'ship', 'ab', 'range', 'color'] as const).every((m) => s.modes[m].wins >= 1) },
  { id: 'review_sharp', name: '料事如神', desc: '尋機頭跟真人對戰（2 架以上、至少 8 砲），賽後覆盤的推理分數 85 分以上', tier: 3, shape: 'hex', color: 'teal', icon: 'lens',
    check: (_s, e) => {
      const r = planeReview(e, true);
      return !!r && r.shots >= 8 && r.score >= 85;
    } },
  { id: 'wins_25', name: '常勝軍', desc: '贏真人 25 場', tier: 3, shape: 'star', color: 'gold', icon: 'trophy',
    check: (s) => s.wins >= 25 },
  { id: 'games_50', name: '身經百戰', desc: '跟真人打滿 50 場', tier: 3, shape: 'shield', color: 'obsidian', icon: 'swords',
    check: (s) => s.games >= 50 },
  { id: 'first_blood', name: '天選之砲', desc: '尋機頭跟真人對戰，第一砲就打中機頭', tier: 3, shape: 'star', color: 'ruby', icon: 'bolt',
    check: (_s, e) => vsFriend(e) && e.mode === 'plane' && e.firstShotHead === true },
  { id: 'flawless', name: '滴水不漏', desc: '尋機頭或海戰棋贏真人，對手一架飛機、一艘船都沒打下來', tier: 3, shape: 'shield', color: 'silver', icon: 'shield',
    check: (_s, e) => vsFriend(e) && boardMode(e) && cleanWin(e) && e.oppFound === 0 },
  { id: 'comeback', name: '絕地反攻', desc: '只剩最後一架飛機或一艘船時，逆轉贏真人', tier: 3, shape: 'ribbon', color: 'gold', icon: 'arrow',
    check: (_s, e) =>
      vsFriend(e) && boardMode(e) && cleanWin(e) && (e.pieces ?? 0) > 1 && e.oppFound === (e.pieces ?? 0) - 1 },

  // ---- 傳說 ----
  { id: 'streak_10', name: '十連霸', desc: '跟真人連贏 10 場', tier: 4, shape: 'crown', color: 'gold', icon: 'flame',
    check: (s) => s.bestStreak >= 10 },
  { id: 'mind_reader', name: '讀心術', desc: '幾A幾B 跟真人對戰，3 次以內猜中', tier: 4, shape: 'star', color: 'obsidian', icon: 'eye',
    check: (_s, e) => vsFriend(e) && e.mode === 'ab' && cleanWin(e) && e.moves <= 3 },
  { id: 'review_perfect', name: '完美覆盤', desc: '尋機頭跟真人對戰（2 架以上、至少 10 砲），每一砲都打在當時機率最高的格子', tier: 4, shape: 'crown', color: 'emerald', icon: 'lens',
    check: (_s, e) => {
      const r = planeReview(e, true);
      return !!r && r.shots >= 10 && r.best === r.shots;
    } },
  { id: 'bot_master', name: '人機大戰冠軍', desc: '打敗「困難」的電腦 10 次', tier: 4, shape: 'crown', color: 'silver', icon: 'chip',
    check: (s) => s.botHardWins >= 10 },

  // ---- 專屬（發給誰寫在 server/src/core/exclusive.ts）----
  { id: 'dev_partner', name: '開發者伴侶', desc: '送給開發者最重要的人，全站只有這一面', tier: 4, shape: 'heart', color: 'rose', icon: 'code',
    exclusive: true, check: () => false },
] as const satisfies readonly MedalDef[];

export type MedalId = (typeof DEFS)[number]['id'];
export type Medal = Omit<MedalDef, 'id' | 'check'> & { id: MedalId };

const ALL_MEDALS: Medal[] = DEFS.map(({ check: _check, ...m }) => m as Medal);

/** 獎牌頁要列出哪些（依稀有度排好）：專屬獎牌只有拿到的人看得到，放在最前面 */
export function medalBook(earned: PlayerStats['medals'] = {}): Medal[] {
  return [...ALL_MEDALS.filter((m) => m.exclusive && earned[m.id]), ...ALL_MEDALS.filter((m) => !m.exclusive)];
}

/** 名稱旁邊標的稀有度 */
export function tierName(m: Medal): string {
  return m.exclusive ? '專屬' : TIER_NAME[m.tier];
}
const MEDAL_BY_ID = new Map<string, (typeof DEFS)[number]>(DEFS.map((d) => [d.id, d]));

export function medalById(id: string): Medal | undefined {
  const d = MEDAL_BY_ID.get(id);
  if (!d) return undefined;
  const { check: _check, ...m } = d;
  return m as Medal;
}

/** 越稀有、越晚定義的排越前面（排行榜名字後面顯示用） */
export function sortMedals(ids: string[]): MedalId[] {
  const order = new Map<string, number>(DEFS.map((d, i) => [d.id, i]));
  return ids
    .filter((id): id is MedalId => MEDAL_BY_ID.has(id))
    .sort((a, b) => MEDAL_BY_ID.get(b)!.tier - MEDAL_BY_ID.get(a)!.tier || order.get(b)! - order.get(a)!);
}

// ---------------------------------------------------------------------------
// 更新戰績
// ---------------------------------------------------------------------------

/**
 * 把一局的結果加進戰績，回傳新的戰績和這局新拿到的獎牌。
 * 同一局（同一個 entry.id）重複送來不會算兩次。
 */
export function applyResult(
  input: PlayerStats | null,
  entry: HistoryEntry,
  opts: { oppUid?: string; oppUids?: string[]; now: number },
): { stats: PlayerStats; earned: MedalId[] } {
  const s = structuredClone(normalizeStats(input));
  if (s.recent.includes(entry.id)) return { stats: s, earned: [] };
  const win = entry.result === 'win';

  if (entry.vs === 'friend') {
    s.games += 1;
    s.wins += win ? 1 : 0;
    s.streak = win ? s.streak + 1 : 0;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    const m = s.modes[entry.mode];
    m.games += 1;
    m.wins += win ? 1 : 0;
    m.streak = win ? m.streak + 1 : 0;
    m.bestStreak = Math.max(m.bestStreak, m.streak);
    for (const opp of opts.oppUids ?? (opts.oppUid ? [opts.oppUid] : [])) {
      if (!s.opponents.includes(opp)) s.opponents = [...s.opponents, opp].slice(-50);
    }
  } else {
    s.botGames += 1;
    s.botWins += win ? 1 : 0;
    if (win && (entry.level as BotLevel | undefined) === 'hard') s.botHardWins += 1;
  }

  s.recent = [...s.recent, entry.id].slice(-30);
  s.updatedAt = opts.now;

  const earned: MedalId[] = [];
  for (const d of DEFS) {
    if (s.medals[d.id]) continue;
    if ((d.check as MedalDef['check'])(s, entry)) {
      s.medals[d.id] = { at: opts.now, game: entry.id };
      earned.push(d.id);
    }
  }
  return { stats: s, earned };
}

// ---------------------------------------------------------------------------
// 排行榜
// ---------------------------------------------------------------------------

export type BoardScope = 'all' | GameMode;

export interface LeaderRow {
  rank: number;
  uid: string;
  /** 頭貼的代號；沒有上傳是 null */
  avatar: string | null;
  name: string;
  games: number;
  wins: number;
  /** 勝率（0～100 的整數） */
  rate: number;
  bestStreak: number;
  /** 名字後面要顯示的獎牌（已經依自己挑的、或最稀有的排好） */
  medals: MedalId[];
  /** 沒顯示出來的獎牌還有幾面（自己挑過的話是 0） */
  more: number;
  me: boolean;
}

/**
 * 名字後面顯示哪些獎牌：挑過就照挑的（只留真的拿到的），
 * 沒挑過就自動顯示最稀有的 DEFAULT_SHOWN 面，其餘用 +N 表示。
 */
export function shownMedals(s: Pick<PlayerStats, 'medals' | 'showcase'>): { medals: MedalId[]; more: number } {
  const earned = sortMedals(Object.keys(s.medals));
  const medals = s.showcase ? s.showcase.filter((id) => s.medals[id]).slice(0, SHOWCASE_MAX) : earned.slice(0, DEFAULT_SHOWN);
  // 不管是自己挑的還是自動的，沒顯示出來的都用 +N 表示
  return { medals, more: Math.max(0, earned.length - medals.length) };
}

/** 檢查使用者挑的展示獎牌；null 代表恢復成自動 */
export function normalizeShowcase(raw: unknown, s: Pick<PlayerStats, 'medals'>): MedalId[] | null {
  if (raw === null) return null;
  if (!Array.isArray(raw)) throw new GameError('BAD_REQUEST', '展示獎牌的格式不正確');
  if (raw.length > SHOWCASE_MAX) throw new GameError('BAD_REQUEST', `最多只能展示 ${SHOWCASE_MAX} 面獎牌`);
  const out: MedalId[] = [];
  for (const id of raw) {
    if (typeof id !== 'string' || !medalById(id as MedalId)) throw new GameError('BAD_REQUEST', '沒有這面獎牌');
    if (!s.medals[id as MedalId]) throw new GameError('BAD_REQUEST', '只能展示已經拿到的獎牌');
    if (!out.includes(id as MedalId)) out.push(id as MedalId);
  }
  return out;
}

export function recordFor(s: PlayerStats, scope: BoardScope) {
  if (scope === 'all') return { games: s.games, wins: s.wins, bestStreak: s.bestStreak };
  const m = s.modes[scope];
  return { games: m.games, wins: m.wins, bestStreak: m.bestStreak };
}

/** 勝率高的排前面；勝率一樣比贏的場數，再比打的場數 */
export function rankPlayers(
  players: Array<{ uid: string; stats: PlayerStats }>,
  scope: BoardScope,
  meUid: string | null,
): LeaderRow[] {
  const rows = players
    .filter((p) => p.stats.google && p.stats.name)
    .map((p) => {
      const r = recordFor(p.stats, scope);
      return {
        uid: p.uid,
        avatar: p.stats.avatar,
        name: p.stats.name!,
        ...r,
        exact: r.games ? r.wins / r.games : 0,
        ...shownMedals(p.stats),
        total: p.stats.games,
      };
    })
    // 上榜門檻看「跟真人的總場數」；分玩法的榜只要打過那個玩法就列出來
    .filter((r) => r.total >= MIN_RANKED_GAMES && r.games > 0)
    .sort((a, b) => b.exact - a.exact || b.wins - a.wins || b.games - a.games || a.name.localeCompare(b.name));

  let rank = 0;
  let prev: (typeof rows)[number] | null = null;
  return rows.map((r, i) => {
    if (!prev || prev.exact !== r.exact || prev.wins !== r.wins) rank = i + 1;
    prev = r;
    return {
      rank,
      uid: r.uid,
      avatar: r.avatar,
      name: r.name,
      games: r.games,
      wins: r.wins,
      rate: Math.round(r.exact * 100),
      bestStreak: r.bestStreak,
      medals: r.medals,
      more: r.more,
      me: r.uid === meUid,
    };
  });
}
