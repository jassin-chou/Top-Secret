import { EventEmitter } from 'node:events';
import {
  GameError,
  normalizeSocial,
  normalizeStats,
  playDay,
  stalePlayDays,
  type GameMode,
  type GameRecord,
  type HistoryEntry,
  type PlayLog,
  type PlayerStats,
  type Presence,
  type SocialDoc,
} from '@planehunt/shared';
import type { ObservableStore, StoredAvatar } from './types.js';

/** 本機測試用：資料存在記憶體，伺服器重啟就清空 */
export class MemoryStore implements ObservableStore {
  private games = new Map<string, GameRecord>();
  private history = new Map<string, Map<string, HistoryEntry>>();
  private stats = new Map<string, PlayerStats>();
  private codes = new Map<string, string>();
  private avatars = new Map<string, StoredAvatar>();
  private social = new Map<string, SocialDoc>();
  private presence = new Map<string, Presence>();
  private plays: PlayLog = {};
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(0);
  }

  async create(rec: GameRecord): Promise<boolean> {
    if (this.games.has(rec.pub.id)) return false;
    this.games.set(rec.pub.id, structuredClone(rec));
    this.emitter.emit(rec.pub.id, structuredClone(rec));
    return true;
  }

  async get(id: string): Promise<GameRecord | null> {
    const rec = this.games.get(id);
    return rec ? structuredClone(rec) : null;
  }

  async update(id: string, fn: (rec: GameRecord) => GameRecord): Promise<GameRecord> {
    // fn 是同步的，JS 單執行緒下「讀 → 改 → 寫」不會被打斷，不需要額外上鎖
    const cur = this.games.get(id);
    if (!cur) throw new GameError('NOT_FOUND', '找不到這個房間');
    const next = fn(structuredClone(cur));
    this.games.set(id, next);
    this.emitter.emit(id, structuredClone(next));
    return structuredClone(next);
  }

  async addHistory(uid: string, entry: HistoryEntry): Promise<void> {
    let mine = this.history.get(uid);
    if (!mine) this.history.set(uid, (mine = new Map()));
    mine.set(entry.id, structuredClone(entry));
  }

  async listHistory(uid: string, opts: { since?: number; limit?: number } = {}): Promise<HistoryEntry[]> {
    const since = opts.since ?? -Infinity;
    const all = [...(this.history.get(uid)?.values() ?? [])].filter((e) => e.finishedAt > since);
    all.sort((a, b) => b.finishedAt - a.finishedAt);
    return structuredClone(opts.limit ? all.slice(0, opts.limit) : all);
  }

  async countHistory(uid: string): Promise<number> {
    return this.history.get(uid)?.size ?? 0;
  }

  async getHistory(uid: string, id: string): Promise<HistoryEntry | null> {
    const e = this.history.get(uid)?.get(id);
    return e ? structuredClone(e) : null;
  }

  async getStats(uid: string): Promise<PlayerStats | null> {
    const s = this.stats.get(uid);
    return s ? structuredClone(s) : null;
  }

  async updateStats(uid: string, fn: (s: PlayerStats | null) => PlayerStats): Promise<PlayerStats> {
    const current = this.stats.get(uid);
    const next = fn(current ? structuredClone(current) : null);
    if (next.hasNickname && next.name && (!current?.hasNickname || next.name !== current.name)) {
      this.presence.set(uid, { ...this.presence.get(uid), nickname: next.name });
    }
    this.stats.set(uid, structuredClone(next));
    return structuredClone(next);
  }

  async getAvatar(uid: string): Promise<StoredAvatar | null> {
    return this.avatars.get(uid) ?? null;
  }

  async setAvatar(uid: string, avatar: StoredAvatar | null): Promise<void> {
    if (avatar) this.avatars.set(uid, avatar);
    else this.avatars.delete(uid);
  }

  async listRankedPlayers(): Promise<Array<{ uid: string; stats: PlayerStats }>> {
    return [...this.stats.entries()].filter(([, s]) => s.google).map(([uid, s]) => ({ uid, stats: structuredClone(s) }));
  }

  async addPlays(mode: GameMode, people: number, now: number): Promise<void> {
    const today = (this.plays[playDay(now)] ??= {});
    today[mode] = (today[mode] ?? 0) + people;
    for (const day of stalePlayDays(now)) delete this.plays[day];
  }

  async getPlays(): Promise<PlayLog> {
    return structuredClone(this.plays);
  }

  async claimProfile(uid: string, code: string, fallback: string) {
    const current = normalizeStats(this.stats.get(uid));
    if (current.friendCode) return structuredClone(current);
    if (this.codes.has(code)) return null;
    const next = { ...current, google: true, name: fallback, friendCode: code, hasNickname: false };
    this.codes.set(code, uid);
    this.stats.set(uid, structuredClone(next));
    return next;
  }

  async findPlayerByCode(code: string) {
    return this.codes.get(code) ?? null;
  }

  async getSocial(uid: string): Promise<SocialDoc> {
    return normalizeSocial(structuredClone(this.social.get(uid) ?? null));
  }

  async updateSocial(uid: string, fn: (s: SocialDoc) => SocialDoc): Promise<SocialDoc> {
    const next = fn(await this.getSocial(uid));
    this.social.set(uid, structuredClone(next));
    return structuredClone(next);
  }

  async updateSocialPair(a: string, b: string, fn: (a: SocialDoc, b: SocialDoc) => { a: SocialDoc; b: SocialDoc }) {
    const next = fn(await this.getSocial(a), await this.getSocial(b));
    this.social.set(a, structuredClone(next.a));
    this.social.set(b, structuredClone(next.b));
    return structuredClone(next);
  }

  async setPresence(uid: string, patch: Presence): Promise<void> {
    this.presence.set(uid, { ...this.presence.get(uid), ...patch });
  }

  async getPresence(uids: string[]): Promise<Record<string, Presence>> {
    const out: Record<string, Presence> = {};
    for (const id of uids) {
      const p = this.presence.get(id);
      if (p) out[id] = { ...p };
    }
    return out;
  }

  subscribe(id: string, listener: (rec: GameRecord) => void): () => void {
    this.emitter.on(id, listener);
    return () => this.emitter.off(id, listener);
  }

  /** 清掉太久沒動的房間 */
  sweep(maxIdleMs: number, now = Date.now()): number {
    let removed = 0;
    for (const [id, rec] of this.games) {
      if (now - rec.pub.updatedAt > maxIdleMs) {
        this.games.delete(id);
        removed++;
      }
    }
    return removed;
  }
}
