import { FieldValue, getFirestore, Timestamp, type DocumentData, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import {
  GameError,
  HOUSE_ID,
  normalizeSocial,
  normalizeStats,
  playDay,
  privateIds,
  stalePlayDays,
  type GameDoc,
  type GameMode,
  type GameRecord,
  type HistoryEntry,
  type PlayLog,
  type PlayerStats,
  type Presence,
  type PrivateDoc,
  type SocialDoc,
} from '@planehunt/shared';
import { adminApp } from '../firebase-admin.js';
import type { GameStore, StoredAvatar } from './types.js';

/** 房間在最後一次動作後保留多久（可搭配 Firestore TTL 政策自動刪除 expireAt 過期的文件） */
const KEEP_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * Firestore 資料結構：
 *   games/{roomCode}                 公開狀態（雙方即時監聽）
 *   games/{roomCode}/private/{uid}   該玩家的飛機位置（security rules 只允許本人讀取）
 *   users/{uid}/history/{entryId}    對戰紀錄（只透過後端讀寫）
 *   players/{uid}                    戰績、獎牌、排行榜名字（只透過後端讀寫）
 *   friendCodes/{code}               好友碼對應的 uid（只透過後端讀寫）
 *   avatars/{uid}                    自己上傳的頭貼圖檔（只透過後端讀寫；瀏覽器從 /api/avatar/<代號> 拿圖）
 *   social/{uid}                     好友、好友申請、遊戲邀請（security rules 只允許本人讀取，前端即時監聽）
 *   presence/{uid}                   最後上線時間、帳號暱稱、頭貼代號（好友清單用，只透過後端讀寫）
 *   site/plays                       最近每天每種遊戲幾人次（熱門遊戲用，只透過後端讀寫）
 * 所有寫入都由後端以 Admin SDK 進行，前端沒有任何寫入權限。
 */
export class FirestoreStore implements GameStore {
  private db: Firestore;

  constructor(db?: Firestore) {
    this.db = db ?? getFirestore(adminApp());
    try {
      this.db.settings({ ignoreUndefinedProperties: true });
    } catch {
      // 已經設定過（同一個 Functions instance 重複載入時）就略過
    }
  }

  private gameRef(id: string) {
    return this.db.collection('games').doc(id);
  }

  private privRef(game: DocumentReference, uid: string) {
    return game.collection('private').doc(uid);
  }

  private toDoc(pub: GameDoc) {
    return { ...pub, expireAt: Timestamp.fromMillis(pub.updatedAt + KEEP_MS) };
  }

  private fromDoc(data: DocumentData): GameDoc {
    const { expireAt: _ignored, ...pub } = data;
    return pub as GameDoc;
  }

  private historyCol(uid: string) {
    return this.db.collection('users').doc(uid).collection('history');
  }

  async addHistory(uid: string, entry: HistoryEntry): Promise<void> {
    await this.historyCol(uid).doc(entry.id).set(entry);
  }

  async getHistory(uid: string, id: string): Promise<HistoryEntry | null> {
    const snap = await this.historyCol(uid).doc(id).get();
    return snap.exists ? (snap.data() as HistoryEntry) : null;
  }

  async listHistory(uid: string, opts: { since?: number; limit?: number } = {}): Promise<HistoryEntry[]> {
    // 篩選和排序都用 finishedAt 同一個欄位：Firestore 內建的索引就夠，不用另外建
    let q = this.historyCol(uid).orderBy('finishedAt', 'desc');
    if (opts.since !== undefined) q = q.where('finishedAt', '>', opts.since);
    if (opts.limit) q = q.limit(opts.limit);
    const snap = await q.get();
    return snap.docs.map((d) => d.data() as HistoryEntry);
  }

  async countHistory(uid: string): Promise<number> {
    // 計數查詢：每 1000 筆只算 1 次讀取，比把紀錄全部讀出來便宜很多
    const snap = await this.historyCol(uid).count().get();
    return snap.data().count;
  }

  private playerRef(uid: string) {
    return this.db.collection('players').doc(uid);
  }

  async getStats(uid: string): Promise<PlayerStats | null> {
    const snap = await this.playerRef(uid).get();
    return snap.exists ? normalizeStats(snap.data() as PlayerStats) : null;
  }

  async updateStats(uid: string, fn: (s: PlayerStats | null) => PlayerStats): Promise<PlayerStats> {
    const ref = this.playerRef(uid);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const next = fn(snap.exists ? normalizeStats(snap.data() as PlayerStats) : null);
      if (next.hasNickname && next.name && (!snap.get('hasNickname') || next.name !== snap.get('name'))) {
        tx.set(this.db.collection('presence').doc(uid), { nickname: next.name }, { merge: true });
      }
      tx.set(ref, next);
      return next;
    });
  }

  private avatarRef(uid: string) {
    return this.db.collection('avatars').doc(uid);
  }

  async getAvatar(uid: string): Promise<StoredAvatar | null> {
    const snap = await this.avatarRef(uid).get();
    return snap.exists ? (snap.data() as StoredAvatar) : null;
  }

  async setAvatar(uid: string, avatar: StoredAvatar | null): Promise<void> {
    if (avatar) await this.avatarRef(uid).set({ version: avatar.version, image: Buffer.from(avatar.image) });
    else await this.avatarRef(uid).delete();
  }

  async listRankedPlayers(): Promise<Array<{ uid: string; stats: PlayerStats }>> {
    const snap = await this.db.collection('players').where('google', '==', true).limit(2000).get();
    return snap.docs.map((d) => ({ uid: d.id, stats: normalizeStats(d.data() as PlayerStats) }));
  }

  private playsRef() {
    return this.db.collection('site').doc('plays');
  }

  async addPlays(mode: GameMode, people: number, now: number): Promise<void> {
    // 直接加上去，不用先讀：一局只多一次寫入
    const old = Object.fromEntries(stalePlayDays(now).map((day) => [day, FieldValue.delete()]));
    await this.playsRef().set({ days: { ...old, [playDay(now)]: { [mode]: FieldValue.increment(people) } } }, { merge: true });
  }

  async getPlays(): Promise<PlayLog> {
    const snap = await this.playsRef().get();
    return (snap.data()?.days ?? {}) as PlayLog;
  }

  async claimProfile(uid: string, code: string, fallback: string) {
    const player = this.playerRef(uid);
    const index = this.db.collection('friendCodes').doc(code);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(player);
      const current = normalizeStats(snap.data() as PlayerStats | undefined);
      if (current.friendCode) return current;
      if ((await tx.get(index)).exists) return null;
      const next = { ...current, google: true, name: fallback, friendCode: code, hasNickname: false };
      tx.create(index, { uid });
      tx.set(player, next);
      return next;
    });
  }

  async findPlayerByCode(code: string): Promise<string | null> {
    const snap = await this.db.collection('friendCodes').doc(code).get();
    return snap.get('uid') ?? null;
  }

  private socialRef(uid: string) {
    return this.db.collection('social').doc(uid);
  }

  async getSocial(uid: string): Promise<SocialDoc> {
    const snap = await this.socialRef(uid).get();
    // 舊文件只在初次讀取時清理，交易內重新讀取以保留同時送達的好友申請。
    if (snap.exists && snap.get('schema') !== 2) return this.updateSocial(uid, (s) => s);
    return normalizeSocial(snap.data());
  }

  async updateSocial(uid: string, fn: (s: SocialDoc) => SocialDoc): Promise<SocialDoc> {
    const ref = this.socialRef(uid);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const next = fn(normalizeSocial(snap.exists ? snap.data() : null));
      tx.set(ref, { ...next, schema: 2 });
      return next;
    });
  }

  async updateSocialPair(a: string, b: string, fn: (a: SocialDoc, b: SocialDoc) => { a: SocialDoc; b: SocialDoc }) {
    const ra = this.socialRef(a);
    const rb = this.socialRef(b);
    return this.db.runTransaction(async (tx) => {
      const [sa, sb] = await tx.getAll(ra, rb);
      const next = fn(normalizeSocial(sa.exists ? sa.data() : null), normalizeSocial(sb.exists ? sb.data() : null));
      tx.set(ra, { ...next.a, schema: 2 });
      tx.set(rb, { ...next.b, schema: 2 });
      return next;
    });
  }

  async setPresence(uid: string, patch: Presence): Promise<void> {
    await this.db.collection('presence').doc(uid).set(patch, { merge: true });
  }

  async getPresence(uids: string[]): Promise<Record<string, Presence>> {
    if (!uids.length) return {};
    const snaps = await this.db.getAll(...uids.map((id) => this.db.collection('presence').doc(id)));
    const out: Record<string, Presence> = {};
    snaps.forEach((s, i) => {
      if (s.exists) out[uids[i]] = s.data() as Presence;
    });
    return out;
  }

  async create(rec: GameRecord): Promise<boolean> {
    const ref = this.gameRef(rec.pub.id);
    const batch = this.db.batch();
    batch.create(ref, this.toDoc(rec.pub));
    for (const [uid, p] of Object.entries(rec.priv)) batch.set(this.privRef(ref, uid), p);
    try {
      await batch.commit();
      return true;
    } catch (e) {
      if ((e as { code?: number }).code === 6 /* ALREADY_EXISTS */) return false;
      throw e;
    }
  }

  async get(id: string): Promise<GameRecord | null> {
    const ref = this.gameRef(id);
    const snap = await ref.get();
    if (!snap.exists) return null;
    const pub = this.fromDoc(snap.data()!);
    const priv: Record<string, PrivateDoc> = {};
    // 玩家各一份；有些玩法另有一份系統保管的（HOUSE_ID：終極密碼的數字、桌上的牌、牌堆）
    const ids = privateIds(pub);
    const refs = ids.map((uid) => this.privRef(ref, uid));
    const snaps = refs.length ? await this.db.getAll(...refs) : [];
    snaps.forEach((s, i) => {
      if (s.exists || ids[i] !== HOUSE_ID) priv[ids[i]] = (s.exists ? s.data() : { planes: null }) as PrivateDoc;
    });
    return { pub, priv };
  }

  async update(id: string, fn: (rec: GameRecord) => GameRecord): Promise<GameRecord> {
    return this.db.runTransaction(async (tx) => {
      const ref = this.gameRef(id);
      const snap = await tx.get(ref);
      if (!snap.exists) throw new GameError('NOT_FOUND', '找不到這個房間');
      const pub = this.fromDoc(snap.data()!);

      const ids = privateIds(pub);
      const refs = ids.map((uid) => this.privRef(ref, uid));
      const snaps = refs.length ? await tx.getAll(...refs) : [];
      const priv: Record<string, PrivateDoc> = {};
      const before: Record<string, string> = {};
      snaps.forEach((s, i) => {
        const uid = ids[i];
        // 系統保管的數字還沒產生時（還在等人）不要放空的進去
        if (!s.exists && uid === HOUSE_ID) return;
        priv[uid] = (s.exists ? s.data() : { planes: null }) as PrivateDoc;
        before[uid] = s.exists ? JSON.stringify(priv[uid]) : '';
      });

      const next = fn({ pub, priv });
      tx.set(ref, this.toDoc(next.pub));
      // 私密文件只有變動時才寫，省 Firestore 寫入額度
      for (const [uid, p] of Object.entries(next.priv)) {
        if (JSON.stringify(p) !== before[uid]) tx.set(this.privRef(ref, uid), p);
      }
      // 座位換給別的身分後（訪客改用 Google 帳號），舊身分的私密文件刪掉
      for (const uid of pub.playerIds) {
        if (!(uid in next.priv)) tx.delete(this.privRef(ref, uid));
      }
      return next;
    });
  }
}
