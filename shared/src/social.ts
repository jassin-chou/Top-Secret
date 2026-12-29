/**
 * 好友：加好友、好友申請、遊戲邀請。
 * 每個人一份「社交文件」（只有本人讀得到，前端即時監聽），由後端寫入。
 * 只有用 Google 登入的人能加好友（訪客沒有固定的身分）。
 */
import { GameError } from './errors.js';

export function accountNickname(value: unknown): string {
  const name = typeof value === 'string' ? value.normalize('NFC').trim().replace(/ +/g, ' ') : '';
  if (/[@＠\p{Cc}\p{Cf}]/u.test(name)) throw new GameError('BAD_REQUEST', '暱稱不能包含 @、換行或隱藏字元');
  const length = [...name].length;
  if (length < 2 || length > 12 || !/[\p{L}\p{N}\p{S}]/u.test(name)) {
    throw new GameError('BAD_REQUEST', '請輸入 2～12 字的暱稱，至少包含一個文字、數字或符號');
  }
  return name;
}

export interface FriendEntry {
  /** 什麼時候成為好友／送出申請 */
  at: number;
}

/** 好友傳來的遊戲邀請 */
export interface GameInvite extends StoredInvite {
  fromName: string;
}

interface StoredInvite {
  id: string;
  from: string;
  gameId: string;
  /** 邀請的玩法名稱，例如「跳棋」 */
  game: string;
  /** 玩法細節，例如「3 人、每人 6 顆」 */
  detail: string;
  at: number;
}

export interface SocialDoc {
  friends: Record<string, FriendEntry>;
  /** 別人送來、還沒回覆的好友申請 */
  incoming: Record<string, FriendEntry>;
  /** 我送出、對方還沒回覆的好友申請 */
  outgoing: Record<string, FriendEntry>;
  invites: StoredInvite[];
  updatedAt: number;
}

export const MAX_FRIENDS = 100;
export const MAX_PENDING = 50;
/** 遊戲邀請多久後失效 */
export const INVITE_TTL_MS = 15 * 60 * 1000;
const MAX_INVITES = 10;

/** 心跳間隔：開著網頁、而且在看的時候才送 */
export const HEARTBEAT_MS = 90 * 1000;
/** 多久內有心跳算「在線上」 */
export const ONLINE_WINDOW_MS = 4 * 60 * 1000;

export function emptySocial(): SocialDoc {
  return { friends: {}, incoming: {}, outgoing: {}, invites: [], updatedAt: 0 };
}

/** 讀進來的資料可能是舊的或不完整，補齊欄位 */
export function normalizeSocial(raw: unknown): SocialDoc {
  const o = (raw ?? {}) as Partial<SocialDoc>;
  const map = (m: unknown): Record<string, FriendEntry> => {
    const out: Record<string, FriendEntry> = {};
    for (const [k, v] of Object.entries((m ?? {}) as Record<string, Partial<FriendEntry>>)) {
      if (typeof v?.at === 'number') out[k] = { at: v.at };
    }
    return out;
  };
  return {
    friends: map(o.friends),
    incoming: map(o.incoming),
    outgoing: map(o.outgoing),
    invites: Array.isArray(o.invites) ? o.invites
      .filter((i) => i && typeof i.id === 'string' && typeof i.from === 'string')
      .map(({ id, from, gameId, game, detail, at }) => ({ id, from, gameId, game, detail, at })) : [],
    updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : 0,
  };
}

/** 拿掉過期的邀請 */
export function liveInvites(s: SocialDoc, now: number): StoredInvite[] {
  return s.invites.filter((i) => now - i.at < INVITE_TTL_MS);
}

export interface Person {
  uid: string;
}

/**
 * 送出好友申請。如果對方也已經申請過我，直接成為好友。
 * 回傳更新後的 [我的, 對方的] 文件，以及結果。
 */
export function requestFriend(
  mine: SocialDoc,
  theirs: SocialDoc,
  me: Person,
  them: Person,
  now: number,
): { mine: SocialDoc; theirs: SocialDoc; result: 'sent' | 'accepted' | 'already' } {
  if (me.uid === them.uid) throw new GameError('BAD_REQUEST', '不能加自己當好友');
  const a = clone(mine);
  const b = clone(theirs);
  if (a.friends[them.uid]) return { mine: a, theirs: b, result: 'already' };
  if (a.incoming[them.uid]) {
    befriend(a, b, me, them, now);
    return { mine: a, theirs: b, result: 'accepted' };
  }
  if (Object.keys(a.friends).length >= MAX_FRIENDS) throw new GameError('BAD_REQUEST', `好友最多 ${MAX_FRIENDS} 位`);
  if (Object.keys(b.incoming).length >= MAX_PENDING) throw new GameError('BAD_REQUEST', '對方還有太多好友申請沒處理，晚點再試');
  if (Object.keys(a.outgoing).length >= MAX_PENDING) throw new GameError('BAD_REQUEST', '你送出的申請太多了，先等對方回覆');
  a.outgoing[them.uid] = { at: now };
  b.incoming[me.uid] = { at: now };
  a.updatedAt = b.updatedAt = now;
  return { mine: a, theirs: b, result: 'sent' };
}

/** 回覆別人送來的申請 */
export function respondFriend(
  mine: SocialDoc,
  theirs: SocialDoc,
  me: Person,
  them: Person,
  accept: boolean,
  now: number,
): { mine: SocialDoc; theirs: SocialDoc } {
  const a = clone(mine);
  const b = clone(theirs);
  if (!a.incoming[them.uid]) throw new GameError('NOT_FOUND', '找不到這個好友申請，對方可能已經取消了');
  if (accept) {
    if (Object.keys(a.friends).length >= MAX_FRIENDS) throw new GameError('BAD_REQUEST', `好友最多 ${MAX_FRIENDS} 位`);
    befriend(a, b, me, them, now);
  } else {
    delete a.incoming[them.uid];
    delete b.outgoing[me.uid];
  }
  a.updatedAt = b.updatedAt = now;
  return { mine: a, theirs: b };
}

/** 取消自己送出的申請，或刪掉好友：兩邊都清乾淨 */
export function removeFriend(mine: SocialDoc, theirs: SocialDoc, me: Person, them: Person, now: number) {
  const a = clone(mine);
  const b = clone(theirs);
  delete a.friends[them.uid];
  delete a.outgoing[them.uid];
  delete a.incoming[them.uid];
  delete b.friends[me.uid];
  delete b.incoming[me.uid];
  delete b.outgoing[me.uid];
  // 對方收到、還沒處理的我的邀請也一起收回
  b.invites = b.invites.filter((i) => i.from !== me.uid);
  a.updatedAt = b.updatedAt = now;
  return { mine: a, theirs: b };
}

/** 把遊戲邀請放進對方的社交文件（同一個人同一間房間只留一則） */
export function addInvite(theirs: SocialDoc, invite: StoredInvite, now: number): SocialDoc {
  const b = clone(theirs);
  if (!b.friends[invite.from]) throw new GameError('BAD_REQUEST', '只能邀請好友');
  b.invites = [invite, ...liveInvites(b, now).filter((i) => !(i.from === invite.from && i.gameId === invite.gameId))].slice(
    0,
    MAX_INVITES,
  );
  b.updatedAt = now;
  return b;
}

export function dismissInvite(mine: SocialDoc, id: string, now: number): SocialDoc {
  const a = clone(mine);
  a.invites = liveInvites(a, now).filter((i) => i.id !== id);
  a.updatedAt = now;
  return a;
}

function befriend(a: SocialDoc, b: SocialDoc, me: Person, them: Person, now: number) {
  delete a.incoming[them.uid];
  delete a.outgoing[them.uid];
  delete b.incoming[me.uid];
  delete b.outgoing[me.uid];
  a.friends[them.uid] = { at: now };
  b.friends[me.uid] = { at: now };
}

function clone(s: SocialDoc): SocialDoc {
  return JSON.parse(JSON.stringify(normalizeSocial(s))) as SocialDoc;
}

/** 好友清單會一直重新讀的東西，放在同一份文件裡，一位好友只要讀一次 */
export interface Presence {
  nickname?: string;
  lastSeen?: number;
  /** 正在對戰（自己回報的：在房間裡、而且遊戲已經開始） */
  playing?: boolean;
  /** 頭貼的代號（跟戰績裡的一樣，見 avatar.ts） */
  avatar?: string | null;
}

export type OnlineState = 'playing' | 'online' | 'offline';

export function onlineState(p: Presence | null | undefined, now: number): OnlineState {
  if (!p?.lastSeen || now - p.lastSeen > ONLINE_WINDOW_MS) return 'offline';
  return p.playing ? 'playing' : 'online';
}

/** 好友申請裡的人（別人送來的、我送出的） */
export interface RequestView {
  uid: string;
  name: string;
  avatar: string | null;
  at: number;
}

/** 前端拿到的好友清單（含線上狀態） */
export interface FriendView {
  uid: string;
  name: string;
  avatar: string | null;
  since: number;
  state: OnlineState;
  lastSeen: number | null;
}

export interface SocialView {
  me: { uid: string; name: string; friendCode: string; hasNickname: boolean } | null;
  friends: FriendView[];
  incoming: RequestView[];
  outgoing: RequestView[];
  invites: GameInvite[];
}
