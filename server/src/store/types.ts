import type { GameMode, GameRecord, HistoryEntry, PlayLog, PlayerStats, Presence, SocialDoc } from '@planehunt/shared';

/** 自己上傳的頭貼（小張的 JPEG） */
export interface StoredAvatar {
  version: string;
  image: Uint8Array;
}

export interface GameStore {
  /** 建立新房間；房號已存在時回傳 false */
  create(rec: GameRecord): Promise<boolean>;
  get(id: string): Promise<GameRecord | null>;
  /**
   * 原子性地讀取 → 套用規則 → 寫回。fn 必須是純函式（Firestore 交易衝突時會重跑）。
   * 房間不存在時丟出 NOT_FOUND。
   */
  update(id: string, fn: (rec: GameRecord) => GameRecord): Promise<GameRecord>;
  /** 寫入一筆對戰紀錄（同一個 entry.id 重複寫入會覆蓋） */
  addHistory(uid: string, entry: HistoryEntry): Promise<void>;
  /**
   * 對戰紀錄，最新的在前面。
   * since：只要比這個時間更新的（瀏覽器已經存了舊的，只補新的）；limit：最多幾筆
   */
  listHistory(uid: string, opts?: { since?: number; limit?: number }): Promise<HistoryEntry[]>;
  /** 一共有幾筆對戰紀錄（給瀏覽器檢查自己存的是不是完整的） */
  countHistory(uid: string): Promise<number>;
  /** 一筆對戰紀錄（含逐步紀錄）；找不到回傳 null */
  getHistory(uid: string, id: string): Promise<HistoryEntry | null>;
  /** 戰績與獎牌；沒有資料時回傳 null */
  getStats(uid: string): Promise<PlayerStats | null>;
  /** 原子性地更新戰績（fn 必須是純函式） */
  updateStats(uid: string, fn: (s: PlayerStats | null) => PlayerStats): Promise<PlayerStats>;
  /** 頭貼的圖檔；沒有上傳過回傳 null（目前是哪一張記在戰績的 avatar 欄位） */
  getAvatar(uid: string): Promise<StoredAvatar | null>;
  /** 換頭貼；null 是刪掉 */
  setAvatar(uid: string, avatar: StoredAvatar | null): Promise<void>;
  /** 所有用 Google 登入過的玩家（排行榜用） */
  listRankedPlayers(): Promise<Array<{ uid: string; stats: PlayerStats }>>;
  /** 熱門遊戲：這種遊戲今天多了幾人次 */
  addPlays(mode: GameMode, people: number, now: number): Promise<void>;
  /** 最近每天每種遊戲幾人次 */
  getPlays(): Promise<PlayLog>;

  // ---- 好友 ----
  /** 同一筆交易保留好友碼並建立帳號，已經有碼就沿用；撞碼回傳 null。 */
  claimProfile(uid: string, code: string, fallback: string): Promise<PlayerStats | null>;
  findPlayerByCode(code: string): Promise<string | null>;
  getSocial(uid: string): Promise<SocialDoc>;
  /** 原子性地同時更新兩個人的社交文件（加好友、刪好友都要兩邊一起改） */
  updateSocialPair(
    a: string,
    b: string,
    fn: (a: SocialDoc, b: SocialDoc) => { a: SocialDoc; b: SocialDoc },
  ): Promise<{ a: SocialDoc; b: SocialDoc }>;
  updateSocial(uid: string, fn: (s: SocialDoc) => SocialDoc): Promise<SocialDoc>;
  /** 只改有給的欄位（心跳和換頭貼各寫各的） */
  setPresence(uid: string, patch: Presence): Promise<void>;
  getPresence(uids: string[]): Promise<Record<string, Presence>>;
}

/** 本機模式額外提供訂閱功能，給 SSE 推播使用 */
export interface ObservableStore extends GameStore {
  subscribe(id: string, listener: (rec: GameRecord) => void): () => void;
}

export function isObservable(store: GameStore): store is ObservableStore {
  return typeof (store as ObservableStore).subscribe === 'function';
}
