import {
  GameError,
  avatarKey,
  HISTORY_LIMIT,
  withoutDetail,
  settingsSummary,
  applyResult,
  nameFromEmail,
  normalizeShowcase,
  normalizeStats,
  popularGames,
  rankPlayers,
  createGameRecord,
  assertRoomActive,
  historyEntries,
  normalizePracticeEntry,
  reassignPlayer,
  say,
  fire,
  generateRoomCode,
  joinGame,
  leaveGame,
  makeGuess,
  placeStone,
  moveChecker,
  setPegColor,
  ALL_MODES,
  addBot,
  partyMove,
  removeBot,
  startGame,
  runBotTurn,
  updateSettings,
  normalizeName,
  normalizeRoomCode,
  normalizeSettings,
  placePlanes,
  setSecret,
  unready,
  viewFor,
  voteRematch,
  addInvite,
  dismissInvite,
  liveInvites,
  maxPlayers,
  onlineState,
  removeFriend,
  requestFriend,
  respondFriend,
  type GameMode,
  type GameRecord,
  type SocialDoc,
  type SocialView,
  type HistoryEntry,
  type PlayerStats,
  type Plane,
  type Rng,
} from '@planehunt/shared';
import type { GameStore } from '../store/types.js';
import { decodeAvatar } from './avatar.js';
import { withExclusive } from './exclusive.js';
import { MODE_TITLE } from './invite.js';
import type { Authenticator, Identity } from '../auth/index.js';

export interface ActionDeps {
  store: GameStore;
  /** 用來驗證「另一個身分」的 token（merge 動作）；沒有提供時 merge 無法使用 */
  auth?: Authenticator;
  /** 呼叫者的身分（含 Google Email），排行榜名字用 */
  me?: Identity;
  now?: () => number;
  rng?: Rng;
}

type Body = Record<string, unknown>;

function int(v: unknown, field: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new GameError('BAD_REQUEST', `${field} 必須是整數`);
  return v;
}

function parsePlanes(v: unknown): Plane[] {
  if (!Array.isArray(v) || v.length > 5) throw new GameError('BAD_REQUEST', '飛機資料格式不正確');
  return v.map((p) => {
    const o = (p ?? {}) as Record<string, unknown>;
    return { x: int(o.x, 'x'), y: int(o.y, 'y'), dir: o.dir as Plane['dir'] };
  });
}

export const ACTIONS = [
  'whoami',
  'create',
  'join',
  'state',
  'place',
  'secret',
  'unready',
  'fire',
  'guess',
  'move',
  'stone',
  'pegColor',
  'settings',
  'addBot',
  'removeBot',
  'start',
  'play',
  'botMove',
  'rematch',
  'leave',
  'history',
  'historyEntry',
  'record',
  'merge',
  'say',
  'profile',
  'leaderboard',
  'showcase',
  'stats',
  'avatar',
  'social',
  'heartbeat',
  'friendAdd',
  'friendRespond',
  'friendRemove',
  'invite',
  'inviteDismiss',
] as const;
export type ActionName = (typeof ACTIONS)[number];

export function isAction(s: string): s is ActionName {
  return (ACTIONS as readonly string[]).includes(s);
}

/** 所有遊戲動作的入口；本機 dev server 與 Azure Functions 共用 */
export async function runAction(deps: ActionDeps, uid: string, action: ActionName, body: Body): Promise<unknown> {
  const now = deps.now ?? Date.now;
  const rng = deps.rng ?? Math.random;
  const { store } = deps;

  /**
   * 改棋局；如果這一步讓棋局分出勝負，順便替雙方寫對戰紀錄。
   * Firestore 交易衝突時 fn 會重跑，所以用最後一次的結果判斷。
   */
  const mutate = async (id: string, fn: (r: GameRecord) => GameRecord, opts: { allowExpired?: boolean } = {}) => {
    let ended = false;
    const rec = await store.update(id, (r) => {
      // 超過 24 小時沒動靜的房間不能再加入或下棋（離開不受限制）
      if (!opts.allowExpired) assertRoomActive(r.pub, uid, now());
      // 和寫入放在同一個交易內。舊版沒有帶序號，仍可正常遊玩。
      if (['fire', 'guess', 'stone', 'move', 'play'].includes(action) &&
          ((body.seq !== undefined && int(body.seq, 'seq') !== r.pub.seq) ||
           (body.round !== undefined && int(body.round, 'round') !== r.pub.round))) {
        throw new GameError('STALE_MOVE', '棋局已更新，這一步沒有重複執行');
      }
      const next = fn(r);
      ended = r.pub.status !== 'finished' && next.pub.status === 'finished';
      return next;
    });
    if (ended) {
      try {
        const entries = historyEntries(rec);
        await Promise.all(entries.map(({ uid: who, entry }) => store.addHistory(who, entry)));
        // 戰績與獎牌：雙方各更新一次（對手 uid 用來算「跟幾位不同的人打過」）
        await Promise.all(
          entries.map(({ uid: who, entry }) =>
            countGame(
              who,
              entry,
              rec.pub.playerIds.filter((p) => p !== who && !rec.pub.players[p]?.bot),
            ),
          ),
        );
        await countPlays(rec.pub.settings.mode, entries.length);
      } catch (e) {
        // 紀錄寫失敗不影響這一步棋
        console.error('寫入對戰紀錄失敗', e);
      }
    }
    return rec;
  };

  /** 把一局加進某人的戰績（同一局重複送來不會算兩次）；回傳是不是第一次算 */
  const countGame = async (who: string, entry: HistoryEntry, oppUids: string[] = []): Promise<boolean> => {
    let first = false;
    await store.updateStats(who, (s) => {
      first = !normalizeStats(s).recent.includes(entry.id);
      return applyResult(s, entry, { oppUids, now: now() }).stats;
    });
    return first;
  };

  /** 熱門遊戲：這一局有幾個真人玩（記不到也不影響遊戲） */
  const countPlays = async (mode: GameMode, people: number) => {
    try {
      await store.addPlays(mode, people, now());
    } catch (e) {
      console.error('記錄熱門遊戲失敗', e);
    }
  };

  /** 用 Google 登入的人：記下排行榜名字（Gmail 的 @ 前面那段） */
  const syncProfile = async (): Promise<PlayerStats> => {
    const me = deps.me;
    const cur = await store.getStats(uid);
    if (!me?.google) return normalizeStats(cur);
    const name = nameFromEmail(me.email);
    if (cur?.google && cur.name === name) return cur;
    return store.updateStats(uid, (s) => ({ ...normalizeStats(s), google: true, name }));
  };

  /** 開房、加入房間前：順便記下排行榜名字，回傳自己的頭貼（失敗也不影響開房） */
  const enter = async (): Promise<string | null> => {
    try {
      return (await syncProfile()).avatar;
    } catch (e) {
      console.error('讀取玩家資料失敗', e);
      return null;
    }
  };

  const setAvatarKey = async (avatar: string | null) => {
    await store.updateStats(uid, (s) => ({ ...normalizeStats(s), avatar }));
    await store.setPresence(uid, { avatar });
    return { avatar };
  };

  /** 好友功能要用 Google 登入（訪客沒有固定身分）；回傳自己的 ID（排行榜名字） */
  const requireGoogle = async (): Promise<{ uid: string; name: string }> => {
    const s = await syncProfile();
    if (!deps.me?.google || !s.name) throw new GameError('NOT_SIGNED_IN', '登入 Google 才能使用好友功能');
    return { uid, name: s.name };
  };

  /** 好友的 uid 要是乾淨的字串（不能是任意路徑） */
  const friendUid = (v: unknown): string => {
    const id = String(v ?? '');
    if (!/^[A-Za-z0-9_-]{6,128}$/.test(id)) throw new GameError('BAD_REQUEST', '好友資料不正確');
    return id;
  };

  /**
   * 這些人的線上狀態和頭貼。頭貼這一欄是後來才加的：
   * 還沒有的人從戰績讀一次補上，之後就不用再多讀。
   */
  const presenceOf = async (ids: string[]) => {
    const presence = await store.getPresence(ids);
    const missing = ids.filter((id) => presence[id]?.avatar === undefined);
    await Promise.all(
      missing.map(async (id) => {
        const { avatar } = normalizeStats(await store.getStats(id));
        await store.setPresence(id, { avatar });
        presence[id] = { ...presence[id], avatar };
      }),
    );
    return presence;
  };

  /** 前端好友頁要的資料：好友清單（含線上狀態）、申請、邀請 */
  const socialView = async (me: { uid: string; name: string } | null, s: SocialDoc): Promise<SocialView> => {
    const t = now();
    const ids = Object.keys(s.friends);
    const presence = await presenceOf([...ids, ...Object.keys(s.incoming), ...Object.keys(s.outgoing)]);
    const avatarOf = (id: string) => presence[id]?.avatar ?? null;
    const requests = (m: SocialDoc['incoming']) => Object.entries(m).map(([id, v]) => ({ uid: id, name: v.name, avatar: avatarOf(id), at: v.at }));
    const order = { playing: 1, online: 0, offline: 2 } as const;
    return {
      me,
      friends: ids
        .map((id) => ({
          uid: id,
          name: s.friends[id].name,
          avatar: avatarOf(id),
          since: s.friends[id].at,
          state: onlineState(presence[id], t),
          lastSeen: presence[id]?.lastSeen ?? null,
        }))
        // 線上的排前面，再來是對戰中、離線的照最後上線時間
        .sort((a, b) => order[a.state] - order[b.state] || (b.lastSeen ?? 0) - (a.lastSeen ?? 0) || a.name.localeCompare(b.name)),
      incoming: requests(s.incoming),
      outgoing: requests(s.outgoing),
      invites: liveInvites(s, t),
    };
  };

  switch (action) {
    case 'social': {
      // 沒登入 Google 的人：給空的清單（前端顯示「登入才能加好友」）
      if (!deps.me?.google) return { me: null, friends: [], incoming: [], outgoing: [], invites: [] } satisfies SocialView;
      const me = await requireGoogle();
      return socialView(me, await store.getSocial(uid));
    }

    case 'heartbeat': {
      // 開著網頁時每隔一陣子送一次，好友才看得到你在線上；訪客不記
      if (!deps.me?.google) return { ok: false };
      await store.setPresence(uid, { lastSeen: now(), playing: body.playing === true });
      return { ok: true };
    }

    case 'friendAdd': {
      const me = await requireGoogle();
      // 可以貼整個 Gmail，只取 @ 前面那段；先照原樣找，找不到再用小寫找（Gmail 不分大小寫）
      const name = String(body.name ?? '')
        .trim()
        .replace(/@.*$/, '')
        .slice(0, 30);
      if (!name) throw new GameError('BAD_REQUEST', '請輸入朋友的 ID');
      if (name.toLowerCase() === me.name.toLowerCase()) throw new GameError('BAD_REQUEST', '這是你自己的 ID');
      const them = (await store.findPlayerByName(name)) ?? (await store.findPlayerByName(name.toLowerCase()));
      if (!them) throw new GameError('NOT_FOUND', `找不到 ID 是「${name}」的玩家；對方要先用 Google 登入過一次`);
      let result = '';
      const next = await store.updateSocialPair(uid, them.uid, (a, b) => {
        const r = requestFriend(a, b, me, them, now());
        result = r.result;
        return { a: r.mine, b: r.theirs };
      });
      return { result, social: await socialView(me, next.a) };
    }

    case 'friendRespond': {
      const me = await requireGoogle();
      const other = friendUid(body.uid);
      const next = await store.updateSocialPair(uid, other, (a, b) => {
        const them = { uid: other, name: a.incoming[other]?.name ?? '' };
        const r = respondFriend(a, b, me, them, body.accept === true, now());
        return { a: r.mine, b: r.theirs };
      });
      return { social: await socialView(me, next.a) };
    }

    case 'friendRemove': {
      // 刪好友，或取消自己送出的申請
      const me = await requireGoogle();
      const other = friendUid(body.uid);
      const next = await store.updateSocialPair(uid, other, (a, b) => {
        const r = removeFriend(a, b, me, { uid: other, name: '' }, now());
        return { a: r.mine, b: r.theirs };
      });
      return { social: await socialView(me, next.a) };
    }

    case 'invite': {
      // 邀請好友進我的房間（還在等人的房間才能邀請）
      const me = await requireGoogle();
      const other = friendUid(body.uid);
      const id = normalizeRoomCode(body.gameId);
      const rec = await store.get(id);
      if (!rec) throw new GameError('NOT_FOUND', '找不到這個房間');
      const g = rec.pub;
      if (!g.playerIds.includes(uid)) throw new GameError('NOT_PLAYER', '你不在這個房間裡');
      if (g.status !== 'waiting' || g.playerIds.length >= maxPlayers(g.settings)) {
        throw new GameError('WRONG_PHASE', '房間已經開始或滿了，不能再邀請');
      }
      if (g.playerIds.includes(other)) throw new GameError('BAD_REQUEST', '對方已經在房間裡了');
      await store.updateSocial(other, (s) =>
        addInvite(
          s,
          {
            id: `${id}-${uid.slice(0, 8)}-${now().toString(36)}`,
            from: uid,
            fromName: me.name,
            gameId: id,
            game: MODE_TITLE[g.settings.mode],
            detail: settingsSummary(g.settings),
            at: now(),
          },
          now(),
        ),
      );
      return { ok: true };
    }

    case 'inviteDismiss': {
      await requireGoogle();
      const id = String(body.id ?? '').slice(0, 80);
      await store.updateSocial(uid, (s) => dismissInvite(s, id, now()));
      return { ok: true };
    }

    case 'whoami':
      return { uid };

    case 'create': {
      const avatar = await enter();
      const name = normalizeName(body.name);
      const settings = normalizeSettings(body.settings);
      for (let attempt = 0; attempt < 8; attempt++) {
        const id = generateRoomCode(rng);
        const rec = createGameRecord({ id, uid, name, settings, now: now(), color: body.color, avatar });
        if (await store.create(rec)) return viewFor(rec, uid);
      }
      throw new GameError('INTERNAL', '暫時無法建立房間，請再試一次');
    }

    case 'join': {
      const avatar = await enter();
      const id = normalizeRoomCode(body.gameId);
      const name = normalizeName(body.name);
      const rec = await mutate(id, (r) => joinGame(r, uid, name, now(), rng, body.color, avatar));
      return viewFor(rec, uid);
    }

    case 'state': {
      const id = normalizeRoomCode(body.gameId);
      const rec = await store.get(id);
      if (!rec) throw new GameError('NOT_FOUND', '找不到這個房間');
      return viewFor(rec, uid);
    }

    case 'place': {
      const id = normalizeRoomCode(body.gameId);
      const planes = parsePlanes(body.planes);
      const rec = await mutate(id, (r) => placePlanes(r, uid, planes, now(), rng));
      return viewFor(rec, uid);
    }

    case 'secret': {
      const id = normalizeRoomCode(body.gameId);
      if (typeof body.secret !== 'string') throw new GameError('BAD_REQUEST', '請輸入密碼');
      const secret = body.secret;
      const rec = await mutate(id, (r) => setSecret(r, uid, secret, now(), rng));
      return viewFor(rec, uid);
    }

    case 'guess': {
      const id = normalizeRoomCode(body.gameId);
      if (typeof body.guess !== 'string') throw new GameError('BAD_REQUEST', '請輸入要猜的數字');
      const guess = body.guess;
      const rec = await mutate(id, (r) => makeGuess(r, uid, guess, now()));
      const last = rec.pub.lastGuess;
      return { ...viewFor(rec, uid), result: last ? { a: last.a, b: last.b } : null };
    }

    case 'stone': {
      // 五子棋：下一顆子在 at（y * size + x）
      const id = normalizeRoomCode(body.gameId);
      const at = int(body.at, 'at');
      const rec = await mutate(id, (r) => placeStone(r, uid, at, now()));
      return viewFor(rec, uid);
    }

    case 'move': {
      // 跳棋：把 from 那顆棋子走到 to（路線由伺服器找）
      const id = normalizeRoomCode(body.gameId);
      const from = int(body.from, 'from');
      const to = int(body.to, 'to');
      // 「自己跳」模式會送來一跳一跳的路線
      const path = Array.isArray(body.path) ? (body.path as unknown[]).slice(0, 80).map((c) => int(c, 'path')) : null;
      const rec = await mutate(id, (r) => moveChecker(r, uid, from, to, now(), path));
      return viewFor(rec, uid);
    }

    case 'pegColor': {
      // 跳棋換棋子顏色
      const id = normalizeRoomCode(body.gameId);
      const rec = await mutate(id, (r) => setPegColor(r, uid, body.color, now()));
      return viewFor(rec, uid);
    }

    case 'settings': {
      // 開房的人在朋友進來前改玩法
      const id = normalizeRoomCode(body.gameId);
      const rec = await mutate(id, (r) => updateSettings(r, uid, body.settings, now(), rng));
      return viewFor(rec, uid);
    }

    case 'addBot': {
      // 開房的人用電腦補位子
      const id = normalizeRoomCode(body.gameId);
      const rec = await mutate(id, (r) => addBot(r, uid, body.level, now(), rng));
      return viewFor(rec, uid);
    }

    case 'removeBot': {
      const id = normalizeRoomCode(body.gameId);
      const rec = await mutate(id, (r) => removeBot(r, uid, body.bot, now()));
      return viewFor(rec, uid);
    }

    case 'start': {
      // 三重奏、達文西密碼：開房的人按開始
      const id = normalizeRoomCode(body.gameId);
      const rec = await mutate(id, (r) => startGame(r, uid, now(), rng));
      return viewFor(rec, uid);
    }

    case 'play': {
      // 三重奏、達文西密碼：翻牌、拿牌、猜數字…
      const id = normalizeRoomCode(body.gameId);
      const rec = await mutate(id, (r) => partyMove(r, uid, body.move, now(), rng));
      return viewFor(rec, uid);
    }

    case 'botMove': {
      // 輪到線上的電腦：房裡的真人瀏覽器來提醒，seq 對不上就不動
      const id = normalizeRoomCode(body.gameId);
      const seq = int(body.seq, 'seq');
      const rec = await mutate(id, (r) => runBotTurn(r, uid, seq, now(), rng));
      return viewFor(rec, uid);
    }

    case 'unready': {
      const id = normalizeRoomCode(body.gameId);
      const rec = await mutate(id, (r) => unready(r, uid, now()));
      return viewFor(rec, uid);
    }

    case 'fire': {
      const id = normalizeRoomCode(body.gameId);
      const x = int(body.x, 'x');
      const y = int(body.y, 'y');
      const rec = await mutate(id, (r) => fire(r, uid, x, y, now()));
      return { ...viewFor(rec, uid), result: rec.pub.last?.r ?? null };
    }

    case 'rematch': {
      const id = normalizeRoomCode(body.gameId);
      const rec = await mutate(id, (r) => voteRematch(r, uid, now(), rng));
      return viewFor(rec, uid);
    }

    case 'leave': {
      const id = normalizeRoomCode(body.gameId);
      const rec = await mutate(id, (r) => leaveGame(r, uid, now(), rng), { allowExpired: true });
      return viewFor(rec, uid);
    }

    case 'history': {
      // 列表不帶逐步紀錄（點進去才拿），回應比較小。
      // since：瀏覽器已經存了這個時間以前的，只補更新的，再附上總數讓瀏覽器檢查有沒有缺
      const since = Number(body.since);
      if (Number.isFinite(since) && since > 0) {
        const [entries, count] = await Promise.all([
          store.listHistory(uid, { since, limit: HISTORY_LIMIT }),
          store.countHistory(uid),
        ]);
        return { entries: entries.map(withoutDetail), count, full: false };
      }
      const entries = await store.listHistory(uid, { limit: HISTORY_LIMIT });
      return { entries: entries.map(withoutDetail), count: entries.length, full: true };
    }

    case 'historyEntry': {
      const id = String(body.id ?? '');
      if (!/^(p-)?[A-Z0-9]{4,12}-\d{1,5}$/.test(id)) throw new GameError('BAD_REQUEST', '紀錄編號不正確');
      const entry = await store.getHistory(uid, id);
      if (!entry) throw new GameError('NOT_FOUND', '找不到這局的紀錄');
      return { entry };
    }

    case 'profile': {
      // 登入 Google 後由前端呼叫一次：讓自己出現在排行榜上
      const s = await syncProfile();
      return { google: s.google, name: s.name };
    }

    case 'stats': {
      // 自己的戰績與獎牌（獎牌收藏、這局拿到哪些新獎牌）
      const s = withExclusive(uid, normalizeStats(await store.getStats(uid)));
      return { stats: publicStats(s) };
    }

    case 'avatar': {
      // 換頭貼：image 是裁好的 JPEG（base64）；null 是刪掉，換回小動物。
      // 訪客關掉分頁就換一個身分，存了也用不到，所以要先登入
      if (!deps.me?.google) throw new GameError('NOT_SIGNED_IN', '登入 Google 才能上傳頭貼');
      if (body.image === null) {
        const done = await setAvatarKey(null);
        await store.setAvatar(uid, null);
        return done;
      }
      const image = decodeAvatar(body.image);
      const version = now().toString(36);
      // 先存圖再改代號：別人看到新代號的時候，圖一定已經在了
      await store.setAvatar(uid, { version, image });
      return setAvatarKey(avatarKey(uid, version));
    }

    case 'leaderboard': {
      const mine = await syncProfile();
      const [ranked, plays] = await Promise.all([
        store.listRankedPlayers(),
        store.getPlays().catch(() => ({})), // 讀不到熱門遊戲，排行榜還是要看得到
      ]);
      const players = ranked.map((p) => ({ ...p, stats: withExclusive(p.uid, p.stats) }));
      const boards = Object.fromEntries(
        (['all', ...ALL_MODES] as const).map((scope) => [scope, rankPlayers(players, scope, uid)]),
      );
      const popular = popularGames(plays, ranked.map((p) => p.stats), now());
      return { boards, me: publicStats(withExclusive(uid, mine)), popular };
    }

    case 'showcase': {
      // 自己挑排行榜上要展示的獎牌（最多 4 面）；要先用 Google 登入
      if (!deps.me?.google) throw new GameError('BAD_REQUEST', '登入 Google 才能選擇展示的獎牌');
      const s = await store.updateStats(uid, (cur) => {
        const stats = normalizeStats(cur);
        return { ...stats, showcase: normalizeShowcase(body.medals, withExclusive(uid, stats)) };
      });
      return { stats: publicStats(withExclusive(uid, s)) };
    }

    case 'say': {
      const id = normalizeRoomCode(body.gameId);
      const rec = await mutate(id, (r) => say(r, uid, { line: body.line, text: body.text }, now()));
      return viewFor(rec, uid);
    }

    case 'merge': {
      // 訪客改用「以前就登入過的 Google 帳號」時：把訪客在這間房間的座位和對戰紀錄搬到帳號底下。
      // 要同時拿得出兩個身分的 token（目前的帳號 + 訪客），才能搬。
      if (!deps.auth) throw new GameError('BAD_REQUEST', '目前無法合併身分');
      const from = await deps.auth.verifyToken(String(body.guestToken ?? ''));
      if (from.uid === uid) return { ok: true };
      if (body.gameId) {
        const id = normalizeRoomCode(body.gameId);
        const { avatar } = normalizeStats(await store.getStats(uid));
        try {
          await mutate(id, (r) => reassignPlayer(r, from.uid, uid, now(), avatar), { allowExpired: true });
        } catch (e) {
          if (!(e instanceof GameError && e.code === 'NOT_FOUND')) throw e;
        }
      }
      const old = await store.listHistory(from.uid);
      await Promise.all(old.map((entry) => store.addHistory(uid, entry)));
      // 訪客時打的局也算進帳號的戰績（照時間先後，連勝才算得對）
      for (const entry of [...old].sort((a, b) => a.finishedAt - b.finishedAt)) await countGame(uid, entry);
      return { ok: true };
    }

    case 'record': {
      // 跟電腦練習的紀錄（練習在瀏覽器裡跑，打完才送來保存）
      const entry = normalizePracticeEntry(body.entry, now());
      await store.addHistory(uid, entry);
      if (await countGame(uid, entry)) await countPlays(entry.mode, 1);
      return { ok: true };
    }
  }
}

/** 給前端看的戰績：對手 uid 只回傳人數 */
function publicStats(s: PlayerStats) {
  const { opponents, ...rest } = normalizeStats(s);
  return { ...rest, opponentCount: opponents.length };
}

export type PublicStats = ReturnType<typeof publicStats>;
