import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { AVATAR_MAX_BYTES, AVATAR_SIZE, CLASSIC_SHAPE, emptyStats, HOUSE_ID, planeCells, playDay, sortMedals, type GameView, type Plane } from '@planehunt/shared';
import { lanAddresses, startServer } from '../src/server.js';
import { MemoryStore } from '../src/store/memory.js';
import { LocalAuth } from '../src/auth/index.js';
import { runAction } from '../src/core/actions.js';

let server: Server;
let base: string;
const store = new MemoryStore();

before(async () => {
  server = await startServer(
    { config: { mode: 'local', allowedOrigins: ['http://allowed.test'] }, store, auth: new LocalAuth() },
    0,
    '127.0.0.1',
  );
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

function client(token: string) {
  return async function call<T = GameView & { result?: string }>(action: string, body: object = {}): Promise<T> {
    const res = await fetch(`${base}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { error: { message: string; code: string } } & T;
    if (!res.ok) throw Object.assign(new Error(data.error.message), { code: data.error.code, status: res.status });
    return data as T;
  };
}

/** 讀 SSE 直到 predicate 成立 */
async function waitForEvent(url: string, predicate: (v: GameView) => boolean, timeoutMs = 3000): Promise<GameView> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    assert.equal(res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) throw new Error('stream ended');
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        const data = chunk.split('\n').find((l) => l.startsWith('data: '));
        if (data) {
          const v = JSON.parse(data.slice(6)) as GameView;
          if (predicate(v)) return v;
        }
      }
    }
  } finally {
    clearTimeout(timer);
    ctrl.abort();
  }
}

const TOKEN_A = 'token-aaaaaaaaaaaaaaaa';
const TOKEN_B = 'token-bbbbbbbbbbbbbbbb';
const A_PLANES: Plane[] = [{ x: 2, y: 0, dir: 'up' }];
const B_PLANES: Plane[] = [{ x: 5, y: 9, dir: 'down' }];

test('two players play a full 1-plane game over HTTP + SSE', async () => {
  const a = client(TOKEN_A);
  const b = client(TOKEN_B);
  const { uid: uidA } = await a<{ uid: string }>('whoami');
  const { uid: uidB } = await b<{ uid: string }>('whoami');
  assert.notEqual(uidA, uidB);
  assert.ok(!uidA.includes(TOKEN_A));

  const created = await a('create', { name: '阿明', settings: { planes: 1 } });
  const gameId = created.game.id;
  assert.match(gameId, /^[A-Z2-9]{6}$/);
  assert.equal(created.game.status, 'waiting');

  // A 開著 SSE 等 B 加入
  const joinedSeen = waitForEvent(`${base}/stream?gameId=${gameId}&token=${TOKEN_A}`, (v) => v.game.status === 'placing');
  await new Promise((r) => setTimeout(r, 50));
  await b('join', { gameId: gameId.toLowerCase(), name: '小華' });
  const seen = await joinedSeen;
  assert.equal(seen.game.players[uidB].name, '小華');

  // 第三人加入會被拒絕
  await assert.rejects(client('token-cccccccccccccccc')('join', { gameId, name: 'C' }), { code: 'ROOM_FULL' });

  await assert.rejects(a('place', { gameId, planes: [{ x: 0, y: 0, dir: 'up' }] }), { code: 'INVALID_PLACEMENT' });
  await a('place', { gameId, planes: A_PLANES });
  const started = await b('place', { gameId, planes: B_PLANES });
  assert.equal(started.game.status, 'playing');
  // 公開狀態中沒有對手飛機
  assert.ok(!JSON.stringify(started.game).includes('"dir"'));
  assert.deepEqual(started.me?.planes, B_PLANES);

  // 輪流開火，先攻的人直接打對方機頭
  const first = started.game.turn === uidA ? a : b;
  const second = first === a ? b : a;
  const targetHead = first === a ? B_PLANES[0] : A_PLANES[0];
  const wing = planeCells(targetHead, CLASSIC_SHAPE).find((c) => c.part === 'body')!;

  const r1 = await first('fire', { gameId, x: wing.x, y: wing.y });
  assert.equal(r1.result, 'body');
  await assert.rejects(first('fire', { gameId, x: 0, y: 5 }), { code: 'NOT_YOUR_TURN' });
  await second('fire', { gameId, x: 9, y: 4 });
  const win = await first('fire', { gameId, x: targetHead.x, y: targetHead.y });
  assert.equal(win.result, 'head');
  assert.equal(win.game.status, 'finished');
  assert.ok(win.game.reveal);

  await a('rematch', { gameId });
  const again = await b('rematch', { gameId });
  assert.equal(again.game.status, 'placing');
  assert.equal(again.game.round, 2);
});

test('custom shapes and board sizes are validated on create', async () => {
  const a = client(TOKEN_A);
  const rocket = { name: '火箭', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 2 }, { x: 0, y: 2 }, { x: 1, y: 2 }, { x: 0, y: 3 }] };
  const ok = await a('create', { name: 'A', settings: { size: 7, planes: 2, shape: rocket } });
  assert.ok(ok.game.settings.mode === 'plane' && ok.game.settings.size === 7);
  const st = ok.game.settings;
  assert.ok(st.mode === 'plane' && st.shape.name === '火箭' && st.shape.cells.length === 6);

  await assert.rejects(a('create', { name: 'A', settings: { size: 5, planes: 2, shape: CLASSIC_SHAPE } }), /放不下 2 架/);
  await assert.rejects(
    a('create', { name: 'A', settings: { size: 7, planes: 1, shape: { cells: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }] } } }),
    /連在一起/,
  );

  // 加入後，擺得太近會被後端拒絕
  const b = client(TOKEN_B);
  const gameId = ok.game.id;
  await b('join', { gameId, name: 'B' });
  await assert.rejects(
    a('place', { gameId, planes: [{ x: 1, y: 0, dir: 'up' }, { x: 3, y: 1, dir: 'up' }] }),
    { code: 'INVALID_PLACEMENT' },
  );
  const placed = await a('place', { gameId, planes: [{ x: 1, y: 0, dir: 'up' }, { x: 5, y: 0, dir: 'up' }] });
  assert.equal(placed.game.players[placed.game.hostId].ready, true);
});

test('battleship rooms work end to end', async () => {
  const a = client(TOKEN_A);
  const b = client(TOKEN_B);
  const created = await a('create', { name: 'A', settings: { mode: 'ship', size: 6, fleet: [2] } });
  const gameId = created.game.id;
  await b('join', { gameId, name: 'B' });
  await a('place', { gameId, planes: [{ x: 0, y: 0, dir: 'left' }] }); // A1–B1
  const started = await b('place', { gameId, planes: [{ x: 5, y: 5, dir: 'down' }] }); // F5–F6
  const [first, second] = started.game.turn === started.game.hostId ? [a, b] : [b, a];
  const target = first === a ? [{ x: 5, y: 5 }, { x: 5, y: 4 }] : [{ x: 0, y: 0 }, { x: 1, y: 0 }];
  assert.equal((await first('fire', { gameId, ...target[0] })).result, 'hit');
  await second('fire', { gameId, x: 3, y: 3 });
  const win = await first('fire', { gameId, ...target[1] });
  assert.equal(win.result, 'sunk');
  assert.equal(win.game.status, 'finished');
});

test('1A2B rooms work end to end', async () => {
  const a = client(TOKEN_A);
  const b = client(TOKEN_B);
  const created = await a('create', { name: 'A', settings: { mode: 'ab', digits: 3 } });
  const gameId = created.game.id;
  await b('join', { gameId, name: 'B' });
  await assert.rejects(a('secret', { gameId, secret: '112' }), { code: 'INVALID_PLACEMENT' });
  await a('secret', { gameId, secret: '123' });
  const started = await b('secret', { gameId, secret: '987' });
  assert.equal(started.game.status, 'playing');
  assert.ok(!JSON.stringify(started.game).includes('"123"')); // 密碼字串不在公開資料（時間戳記裡可能剛好有 123）
  assert.equal(started.me?.secret, '987');
  const [first, second, target] = started.game.turn === started.game.hostId ? [a, b, '987'] : [b, a, '123'];
  const r1 = await first<GameView & { result: { a: number; b: number } }>('guess', { gameId, guess: target.split('').reverse().join('') });
  assert.deepEqual(r1.result, { a: 1, b: 2 });
  await second('guess', { gameId, guess: '456' });
  const win = await first<GameView & { result: { a: number; b: number } }>('guess', { gameId, guess: target });
  assert.deepEqual(win.result, { a: 3, b: 0 });
  assert.equal(win.game.status, 'finished');
  assert.equal(win.game.codes?.[win.game.hostId], '123');
});

test('match history is written for both players and practice results can be saved', async () => {
  type Hist = { entries: Array<Record<string, unknown>> };
  const c = client('token-cccccccccccccccc');
  const d = client('token-dddddddddddddddd');
  assert.deepEqual((await c<Hist>('history')).entries, []);

  const created = await c('create', { name: '小C', settings: { mode: 'ab', digits: 3 } });
  const gameId = created.game.id;
  await d('join', { gameId, name: '小D' });
  await c('secret', { gameId, secret: '123' });
  const started = await d('secret', { gameId, secret: '987' });
  const cFirst = started.game.turn === started.game.hostId;
  if (!cFirst) await d('guess', { gameId, guess: '456' });
  await c('guess', { gameId, guess: '987' });

  const hc = (await c<Hist>('history')).entries;
  const hd = (await d<Hist>('history')).entries;
  assert.equal(hc.length, 1);
  assert.equal(hd.length, 1);
  assert.equal(hc[0].result, 'win');
  assert.equal(hc[0].oppName, '小D');
  assert.equal(hc[0].vs, 'friend');
  assert.equal(hc[0].summary, '3 位數');
  assert.equal(hc[0].moves, 1);
  assert.equal(hd[0].result, 'lose');
  assert.equal(hd[0].id, hc[0].id);

  // 列表不帶逐步紀錄；點進去才拿得到，而且雙方密碼、每一次猜測都在
  assert.equal('detail' in hc[0], false);
  type One = { entry: { detail: { meFirst: boolean; me: { code: string; guesses: Array<{ g: string; a: number }> }; opp: { code: string; guesses: unknown[] } } } };
  const one = (await c<One>('historyEntry', { id: hc[0].id })).entry.detail;
  assert.equal(one.meFirst, cFirst);
  assert.equal(one.me.code, '123');
  assert.equal(one.opp.code, '987');
  assert.deepEqual(one.me.guesses.map((g) => [g.g, g.a]), [['987', 3]]);
  assert.equal(one.opp.guesses.length, cFirst ? 0 : 1);
  const theirs = (await d<One>('historyEntry', { id: hc[0].id })).entry.detail;
  assert.equal(theirs.me.code, '987');
  await assert.rejects(d('historyEntry', { id: 'ZZZZZZ-1' }), { code: 'NOT_FOUND' });
  await assert.rejects(d('historyEntry', { id: '../x' }), { code: 'BAD_REQUEST' });

  // 再來一局後中途離開：判負也要留紀錄，而且是另一筆
  await c('rematch', { gameId });
  await d('rematch', { gameId });
  await d('leave', { gameId });
  const hc2 = (await c<Hist>('history')).entries;
  assert.equal(hc2.length, 2);
  assert.equal(hc2[0].endReason, 'forfeit');
  assert.equal(hc2[0].result, 'win');
  assert.equal(hc2[0].round, 2);

  // 練習紀錄：後端只收認得的欄位，id 由後端決定
  const entry = {
    mode: 'plane', result: 'lose', endReason: 'cleared', myName: '小C', oppName: '電腦（困難）',
    gameId: 'ABC234', round: 1, summary: '10×10，3 架「經典」', moves: 30, hits: 12, level: 'hard', hacked: true,
  };
  await c('record', { entry });
  await c('record', { entry }); // 重送不會變兩筆
  const hc3 = (await c<Hist>('history')).entries;
  assert.equal(hc3.length, 3);
  assert.equal(hc3[0].id, 'p-ABC234-1');
  assert.equal(hc3[0].vs, 'bot');
  assert.equal(hc3[0].level, 'hard');
  assert.equal('hacked' in hc3[0], false);
  // 練習的逐步紀錄：格式正確才存，不正確就只存摘要
  const mini = { name: '迷你機', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 2 }] };
  const detail = {
    settings: { mode: 'plane', size: 5, planes: 1, shape: mini },
    meFirst: true,
    me: { pieces: [{ x: 2, y: 0, dir: 'up' }], shots: [{ x: 0, y: 0, r: 'miss', n: 1 }] },
    opp: { pieces: [{ x: 2, y: 0, dir: 'up' }], shots: [{ x: 2, y: 0, r: 'head', n: 2 }] },
  };
  type Full = { entry: { detail?: { me: { shots: unknown[] } } } };
  await c('record', { entry: { ...entry, gameId: 'DET234', detail } });
  assert.equal((await c<Full>('historyEntry', { id: 'p-DET234-1' })).entry.detail?.me.shots.length, 1);
  await c('record', { entry: { ...entry, gameId: 'BAD234', detail: { ...detail, me: { shots: [{ x: 99, y: 0, r: 'miss', n: 1 }] } } } });
  assert.equal((await c<Full>('historyEntry', { id: 'p-BAD234-1' })).entry.detail, undefined);
  await assert.rejects(c('record', { entry: { ...entry, mode: 'chess' } }), { code: 'BAD_REQUEST' });
  await assert.rejects(c('record', { entry: { ...entry, moves: -1 } }), { code: 'BAD_REQUEST' });

  // 紀錄沒有 100 局上限；瀏覽器存了舊的，只跟伺服器要比 since 更新的，加上總數
  type Paged = { entries: Array<{ id: string; finishedAt: number }>; count: number; full: boolean };
  for (let i = 0; i < 105; i++) {
    await c('record', { entry: { ...entry, gameId: `M${String(i).padStart(4, '0')}`, detail: undefined } });
  }
  const everything = await c<Paged>('history');
  assert.equal(everything.full, true);
  assert.equal(everything.entries.length, everything.count);
  assert.ok(everything.count > 105, `全部都要拿得到：${everything.count}`);
  const newest = everything.entries[0].finishedAt;
  const nothingNew = await c<Paged>('history', { since: newest });
  assert.equal(nothingNew.full, false);
  assert.equal(nothingNew.entries.length, 0);
  assert.equal(nothingNew.count, everything.count);
  const older = everything.entries[10].finishedAt;
  const some = await c<Paged>('history', { since: older });
  assert.ok(some.entries.length >= 1 && some.entries.every((e) => e.finishedAt > older));
});

test('a guest who signs in to an existing account keeps their seat and history', async () => {
  type View = { game: { id: string; hostId: string; playerIds: string[]; players: Record<string, { name: string }> }; me: unknown };
  const guestToken = 'token-guest-guest-guest-1';
  const guest = client(guestToken);
  const friend = client('token-friend-friend-frnd');
  const account = client('token-account-account-acct');

  const created = await guest<View>('create', { name: '訪客', settings: { mode: 'ab', digits: 3 } });
  const gameId = created.game.id;
  await friend('join', { gameId, name: '朋友' });
  await guest('secret', { gameId, secret: '123' });
  await guest('record', {
    entry: { mode: 'ab', result: 'win', myName: '訪客', oppName: '電腦（普通）', gameId: 'PRAC22', round: 1, summary: '4 位數', moves: 5 },
  });

  await account('merge', { guestToken, gameId });
  const me = (await account<{ uid: string }>('whoami')).uid;
  const view = await account<View>('state', { gameId });
  assert.equal(view.game.hostId, me);
  assert.ok(view.game.playerIds.includes(me));
  assert.equal(view.game.players[me].name, '訪客');
  assert.ok(view.me, '搬過來的座位要帶著自己的密碼');
  const hist = await account<{ entries: unknown[] }>('history');
  assert.equal(hist.entries.length, 1);

  // 朋友想用「已經在房間裡的帳號」合併：同一個帳號不能跟自己對戰
  await assert.rejects(friend('merge', { guestToken: 'token-account-account-acct', gameId }), { code: 'SAME_ACCOUNT' });
  // 對方的 token 不對就不能搬
  await assert.rejects(account('merge', { guestToken: 'bad token!', gameId }), { code: 'UNAUTHENTICATED' });
});

test('players can chat during a game; strangers cannot', async () => {
  type View = { game: { id: string; chat?: Array<{ by: string; line?: string; text?: string }> } };
  const a = client('token-chat-a-chat-a-chat');
  const b = client('token-chat-b-chat-b-chat');
  const c = client('token-chat-c-chat-c-chat');
  const created = await a<View>('create', { name: '小美', settings: { mode: 'ab', digits: 3 } });
  const gameId = created.game.id;
  await b('join', { gameId, name: '小華' });
  await a('say', { gameId, line: 'slow' });
  const v = await b<View>('say', { gameId, text: '馬上好' });
  assert.deepEqual(
    v.game.chat?.map((m) => m.line ?? m.text),
    ['太慢了！', '馬上好'].map((t, i) => (i === 0 ? 'slow' : t)),
  );
  await assert.rejects(a('say', { gameId, line: 'win' }), { code: 'TOO_FAST' });
  await assert.rejects(c('say', { gameId, line: 'win' }), { code: 'NOT_PLAYER' });
});

test('leaderboard: Google players, games against people only, medals', async () => {
  type Board = {
    boards: Record<string, Array<{ name: string; games: number; wins: number; rate: number; medals: string[]; more: number; me: boolean }>>;
    me: { google: boolean; name: string | null; games: number; medals: Record<string, unknown> };
  };
  const amy = client('token-amy-amy-amy-amy-a|amy.lin@gmail.com');
  const bob = client('token-bob-bob-bob-bob-b|bob@gmail.com');
  const guest = client('token-guest-lb-guest-lb');

  await amy('setNickname', { name: '特務小艾' });
  await bob('setNickname', { name: '特務小鮑' });
  // 三局幾A幾B：Amy 贏兩局、Bob 贏一局
  const gameIds: string[] = [];
  for (const winner of [amy, amy, bob]) {
    const created = await amy<{ game: { id: string; turn: string; hostId: string } }>('create', {
      name: 'Amy',
      settings: { mode: 'ab', digits: 3 },
    });
    const gameId = created.game.id;
    gameIds.push(gameId);
    await bob('join', { gameId, name: 'Bob' });
    await amy('secret', { gameId, secret: '123' });
    const started = await bob<{ game: { turn: string; hostId: string } }>('secret', { gameId, secret: '456' });
    const amyFirst = started.game.turn === started.game.hostId;
    const loser = winner === amy ? bob : amy;
    // 輸的那一方先亂猜一次，再讓贏的人猜中
    if ((winner === amy) !== amyFirst) await loser('guess', { gameId, guess: '789' });
    await winner('guess', { gameId, guess: winner === amy ? '456' : '123' });
  }
  // 跟電腦練習的勝場不算勝率
  await amy('record', {
    entry: { mode: 'ab', result: 'win', myName: 'Amy', oppName: '電腦（困難）', gameId: 'BOT234', round: 1, summary: '3 位數', moves: 4, level: 'hard' },
  });
  await guest('profile');

  const lb = await amy<Board>('leaderboard');
  assert.deepEqual(
    lb.boards.all.map((r) => [r.name, r.wins, r.games, r.rate, r.me]),
    [
      ['特務小艾', 2, 3, 67, true],
      ['特務小鮑', 1, 3, 33, false],
    ],
  );
  assert.equal(lb.boards.plane.length, 0);
  assert.equal(lb.boards.ab.length, 2);
  assert.ok('first_win' in lb.me.medals);
  assert.ok('bot_slayer' in lb.me.medals);
  // 名字後面預設只顯示最稀有的 4 面，其餘算在 more
  assert.deepEqual(lb.boards.all[0].medals, sortMedals(Object.keys(lb.me.medals)).slice(0, 4));
  assert.equal(lb.boards.all[0].medals.length + lb.boards.all[0].more, Object.keys(lb.me.medals).length);
  assert.equal(lb.me.name, '特務小艾');
  assert.doesNotMatch(JSON.stringify(lb), /amy\.lin|friendCode/);

  const mine = await bob<{ stats: { games: number; medals: Record<string, { game: string }>; opponentCount: number } }>('stats');
  assert.equal(mine.stats.games, 3);
  assert.equal(mine.stats.opponentCount, 1);
  assert.equal(mine.stats.medals.first_win.game, `${gameIds[2]}-1`);
  const g = await guest<Board>('leaderboard');
  assert.equal(g.me.google, false);
  assert.ok(g.boards.all.every((r) => !r.me));

  // 自己挑展示的獎牌：要登入 Google、最多 4 面、只能挑拿到的
  type Show = { stats: { showcase: string[] | null } };
  await assert.rejects(guest('showcase', { medals: [] }), { code: 'BAD_REQUEST' });
  await assert.rejects(amy('showcase', { medals: ['ship_general'] }), /只能展示已經拿到的獎牌/);
  await assert.rejects(amy('showcase', { medals: ['nope'] }), /沒有這面獎牌/);
  await assert.rejects(amy('showcase', { medals: ['first_win', 'first_win', 'a', 'b', 'c'] }), /最多只能展示 4 面/);
  assert.deepEqual((await amy<Show>('showcase', { medals: ['first_win'] })).stats.showcase, ['first_win']);
  const custom = (await amy<Board>('leaderboard')).boards.all.find((r) => r.me)!;
  // 自己挑的也一樣顯示還有幾面沒顯示
  assert.deepEqual([custom.medals, custom.more], [['first_win'], Object.keys(lb.me.medals).length - 1]);
  await amy('showcase', { medals: [] });
  assert.deepEqual((await amy<Board>('leaderboard')).boards.all.find((r) => r.me)!.medals, []);
  // 恢復自動：最稀有的排前面
  assert.equal((await amy<Show>('showcase', { medals: null })).stats.showcase, null);
  const back = await amy<Board>('leaderboard');
  assert.deepEqual(back.boards.all.find((r) => r.me)!.medals, sortMedals(Object.keys(back.me.medals)).slice(0, 4));
});

test('popular games: people are counted once per game, computers never, repeats never', async () => {
  type Pop = { popular: { recent: boolean; games: Array<{ mode: string; plays: number }> } };
  const ann = client('token-pop-ann-pop-ann');
  const ben = client('token-pop-ben-pop-ben');
  // 別的測試也在同一個伺服器上玩：只看這裡多了多少
  const today = async () => (await store.getPlays())[playDay(Date.now())] ?? {};
  const before = await today();
  const more = async (m: 'range' | 'gomoku') => ((await today())[m] ?? 0) - (before[m] ?? 0);

  const { game } = await ann<{ game: { id: string } }>('create', { name: 'Ann', settings: { mode: 'gomoku' } });
  await ben('join', { gameId: game.id, name: 'Ben' });
  assert.equal(await more('gomoku'), 0, '還沒分出勝負不算');
  await ben('leave', { gameId: game.id });
  assert.equal(await more('gomoku'), 2, '兩個人玩一局是 2 人次');

  const entry = { mode: 'range', result: 'win', myName: 'Ann', oppName: '電腦（簡單）', gameId: 'POP234', round: 1, summary: '1～100', moves: 4, level: 'easy' };
  await ann('record', { entry });
  await ann('record', { entry });
  assert.equal(await more('range'), 1, '同一局練習送兩次只算一次');

  const { popular } = await ann<Pop>('leaderboard');
  assert.ok(popular.games.every((g, i, all) => g.plays > 0 && (!i || all[i - 1].plays >= g.plays)), '多的在前面');
});

test('home screen icon: the manifest follows the colour cookie, and its pictures are real PNG files', async () => {
  const manifest = async (cookie?: string) => {
    const res = await fetch(`${base}/manifest`, { headers: cookie ? { cookie } : {} });
    assert.equal(res.headers.get('content-type'), 'application/manifest+json; charset=utf-8');
    return (await res.json()) as { icons: Array<{ src: string; sizes: string; purpose: string }>; background_color: string };
  };
  assert.ok((await manifest()).icons.every((i) => i.src.includes('.265-115.')), '沒有設定過就是預設的藍色');
  assert.ok((await manifest('a=1; planehunt_icon=182-100')).icons.every((i) => i.src.includes('.182-100.')));
  assert.ok((await manifest('planehunt_icon=classic')).icons.every((i) => i.src.includes('.classic.')));
  assert.ok((await manifest('planehunt_icon=<script>')).icons.every((i) => i.src.includes('.265-115.')), '亂寫的 cookie 不理它');

  for (const { src, sizes, purpose } of (await manifest()).icons) {
    const res = await fetch(new URL(src, base));
    const png = Buffer.from(await res.arrayBuffer());
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes);
    assert.match(purpose, /^(any|maskable)$/);
  }
  const bad = await fetch(`${base}/icon/1.999-115.192.png`);
  assert.equal(bad.status, 404);
  assert.equal(bad.headers.get('cache-control'), 'no-store', '找不到的不能被記住');
});

test('checkers: three players over the API, moves validated by the server', async () => {
  const one = client('token-ck-one-one-one-one');
  const two = client('token-ck-two-two-two-two');
  const three = client('token-ck-three-three-three');
  const created = await one('create', { name: '一號', settings: { mode: 'checkers', players: 3, pieces: 6 } });
  const id = created.game.id;
  const joined = await two('join', { gameId: id, name: '二號' });
  assert.equal(joined.game.status, 'waiting');
  const started = await three('join', { gameId: id, name: '三號' });
  assert.equal(started.game.status, 'playing');
  const g = started.game;
  const callers: Record<string, ReturnType<typeof client>> = {
    [g.playerIds[0]]: one,
    [g.playerIds[1]]: two,
    [g.playerIds[2]]: three,
  };
  const mover = g.turn!;
  const mine = g.pegs![mover];
  // 走到別人的棋子上、或不是自己的棋子：伺服器擋下
  await assert.rejects(callers[mover]('move', { gameId: id, from: mine[0], to: g.pegs![g.playerIds.find((p) => p !== mover)!][0] }), {
    code: 'BAD_REQUEST',
  });
  const other = g.playerIds.find((p) => p !== mover)!;
  await assert.rejects(callers[other]('move', { gameId: id, from: g.pegs![other][0], to: 60 }), { code: 'NOT_YOUR_TURN' });
  // 找一顆可以往前走一步的棋子
  const { legalMoves, pegOccupancy } = await import('@planehunt/shared');
  const occ = pegOccupancy(g.playerIds.map((p) => g.pegs![p]));
  let move: { from: number; to: number } | null = null;
  for (const from of mine) {
    const to = [...legalMoves(occ, from, { superJump: false, seat: g.seats![mover] }).keys()][0];
    if (to !== undefined) {
      move = { from, to };
      break;
    }
  }
  const after = await callers[mover]('move', { gameId: id, ...move! });
  assert.equal(after.game.moves?.length, 1);
  assert.notEqual(after.game.turn, mover);
  assert.ok(after.game.pegs![mover].includes(move!.to));
});

test('invite links expire after 24 idle hours', async () => {
  const host = client('token-host-host-host-host');
  const late = client('token-late-late-late-late');
  const created = await host<{ game: { id: string } }>('create', { name: '房主', settings: { mode: 'ab', digits: 3 } });
  const gameId = created.game.id;
  await store.update(gameId, (r) => ({ ...r, pub: { ...r.pub, updatedAt: r.pub.updatedAt - 25 * 60 * 60 * 1000 } }));
  await assert.rejects(late('join', { gameId, name: '遲到' }), { code: 'ROOM_EXPIRED' });
  // 房主自己離開不受影響
  await host('leave', { gameId });
});

test('auth, validation and CORS', async () => {
  const noAuth = await fetch(`${base}/whoami`, { method: 'POST' });
  assert.equal(noAuth.status, 401);

  const bad = await fetch(`${base}/join`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN_A}` },
    body: '{"gameId": "nope"',
  });
  assert.equal(bad.status, 400);

  await assert.rejects(client(TOKEN_A)('join', { gameId: 'ZZZZZZ', name: 'x' }), { code: 'NOT_FOUND' });

  const pre = await fetch(`${base}/fire`, { method: 'OPTIONS', headers: { Origin: 'http://allowed.test' } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), 'http://allowed.test');
  const other = await fetch(`${base}/fire`, { method: 'OPTIONS', headers: { Origin: 'http://evil.test' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);

  const health = (await (await fetch(`${base}/health`)).json()) as { ok: boolean; mode: string; lan: string[] };
  assert.equal(health.ok, true);
  assert.equal(health.mode, 'local');
  assert.ok(Array.isArray(health.lan));
});

test('phone invite link skips virtual network adapters', () => {
  const nic = (address: string) => [{ address, family: 'IPv4', internal: false }] as never;
  // 實際案例：有線網路 + VirtualBox + 兩張 VMware 虛擬網卡
  assert.deepEqual(
    lanAddresses({
      乙太網路: nic('140.124.94.50'),
      '乙太網路 2': nic('192.168.56.1'),
      'VMware Network Adapter VMnet1': nic('192.168.98.1'),
      'VMware Network Adapter VMnet8': nic('192.168.92.1'),
    }),
    ['140.124.94.50'],
  );
  assert.deepEqual(lanAddresses({ '乙太網路': nic('10.0.0.5'), 'Wi-Fi': nic('192.168.1.23') }), ['192.168.1.23', '10.0.0.5']);
});

test('invite link preview: /i/<code> shows who invites you to which game (for LINE cards)', async () => {
  const site = base.replace(/\/api$/, '');
  const host = client('token-host-host-host-hos');
  const { game } = await host('create', {
    name: '阿明<b>',
    settings: { mode: 'ship', size: 10, fleet: [5, 4, 3, 3, 2] },
  });
  const page = async (path: string) => {
    const res = await fetch(`${site}${path}`, { headers: { 'X-Forwarded-Host': 'top-secret.example', 'X-Forwarded-Proto': 'https' } });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /text\/html/);
    return res.text();
  };
  const meta = (html: string, prop: string) => new RegExp(`property="${prop}" content="([^"]*)"`).exec(html)?.[1];

  const html = await page(`/i/${game.id}?openExternalBrowser=1`);
  assert.equal(meta(html, 'og:title'), '阿明&lt;b&gt; 邀請你玩「海戰棋」｜絕對機密 Top Secret');
  assert.match(meta(html, 'og:description') ?? '', new RegExp(`房號 ${game.id}：10×10 海域，每人 5 艘船`));
  assert.equal(meta(html, 'og:image'), 'https://top-secret.example/og/ship.png?v=2');
  assert.ok(html.includes(`url=https://top-secret.example/?openExternalBrowser=1#/r/${game.id}`), '要轉進房間');
  assert.ok(!html.includes('<b>'), '暱稱要跳脫，不能變成 HTML');
  // 小寫、帶連字號也認得
  assert.match(meta(await page(`/i/${game.id.toLowerCase().slice(0, 3)}-${game.id.slice(3).toLowerCase()}`), 'og:title') ?? '', /海戰棋/);

  // 兩個人都進來了：說明房間已滿
  await client('token-gues-gues-gues-gue')('join', { gameId: game.id, name: '小華' });
  assert.match(meta(await page(`/i/${game.id}`), 'og:description') ?? '', /已經滿了（2 位玩家）/);

  // 不存在的房號：通用卡片
  const gone = await page('/i/ZZZZZZ');
  assert.match(meta(gone, 'og:title') ?? '', /邀請已經失效/);
  assert.equal(meta(gone, 'og:image'), 'https://top-secret.example/og/home.png?v=2');
});

test('終極密碼 over the API: starts on join, the number stays server-side, hitting it loses', async () => {
  const a = client('token-rnga-rnga-rnga-rng');
  const b = client('token-rngb-rngb-rngb-rng');
  const { game } = await a('create', { name: '甲', settings: { mode: 'range', max: 30 } });
  assert.equal(game.status, 'waiting');
  const joined = await b('join', { gameId: game.id, name: '乙' });
  assert.equal(joined.game.status, 'playing');
  assert.deepEqual(joined.game.range, { lo: 1, hi: 30 });
  const answer = Number((await store.get(game.id))!.priv[HOUSE_ID].secret);
  assert.ok(answer >= 1 && answer <= 30);

  const seen: string[] = [];
  const players = { [joined.game.playerIds[0]]: a, [joined.game.playerIds[1]]: b };
  let view = joined;
  // 兩邊都避開密碼、從下面往上喊，直到有人只能喊密碼
  for (let i = 0; i < 40 && view.game.status === 'playing'; i++) {
    const who = players[view.game.turn!];
    const { lo, hi } = view.game.range!;
    const pick = lo === answer ? (hi > lo ? hi : lo) : lo;
    view = await who('guess', { gameId: game.id, guess: String(pick) });
    seen.push(JSON.stringify(view));
  }
  assert.equal(view.game.status, 'finished');
  assert.equal(view.game.answer, answer);
  // 結束前的每一個回應都不能帶著密碼
  for (const v of seen.slice(0, -1)) {
    assert.ok(!/"secret":"\d+"/.test(v) && !/"answer":\d/.test(v), '玩家不該看到系統藏的數字');
  }
  const loser = view.game.lastGuess!.by;
  assert.equal(view.game.lastGuess!.g, String(answer));
  assert.notEqual(view.game.winner, loser);

  // 紀錄與排行榜分玩法
  type Hist = { entries: Array<{ mode: string; result: string; summary: string }> };
  const ha = (await a<Hist>('history')).entries[0];
  assert.deepEqual([ha.mode, ha.summary], ['range', '1～30']);

  // 再來一局：重新藏數字、直接開始
  await a('rematch', { gameId: game.id });
  const again = await b('rematch', { gameId: game.id });
  assert.equal(again.game.status, 'playing');
  assert.deepEqual(again.game.range, { lo: 1, hi: 30 });
  assert.equal(again.game.answer, null);

  // 邀請卡片
  const { game: g2 } = await a('create', { name: '甲', settings: { mode: 'range', max: 100 } });
  const html = await (await fetch(`${base.replace(/\/api$/, '')}/i/${g2.id}`)).text();
  assert.match(html, /property="og:title" content="甲 邀請你玩「終極密碼」/);
  assert.match(html, /property="og:description" content="房號 [A-Z0-9]+：密碼在 1～100 之間/);
  assert.match(html, /og\/range\.png/);
});

test('珠璣妙算 over the API: colors as secrets, black/white pegs as results', async () => {
  const a = client('token-cola-cola-cola-col');
  const b = client('token-colb-colb-colb-col');
  const { game } = await a('create', { name: '甲', settings: { mode: 'color', pegs: 4, colors: 6, repeat: true } });
  await b('join', { gameId: game.id, name: '乙' });
  await assert.rejects(a('secret', { gameId: game.id, secret: '0067' }), /6 種顏色/);
  await a('secret', { gameId: game.id, secret: '0011' });
  const started = await b('secret', { gameId: game.id, secret: '2345' });
  assert.equal(started.game.status, 'playing');
  const first = started.game.turn === started.game.playerIds[0] ? a : b;
  const target = first === a ? '2345' : '0011';
  const r = await first<{ result: { a: number; b: number } } & GameView>('guess', { gameId: game.id, guess: target.split('').reverse().join('') });
  assert.equal(r.result.a + r.result.b, 4);
  const second = first === a ? b : a;
  await second('guess', { gameId: game.id, guess: '5555' });
  const done = await first('guess', { gameId: game.id, guess: target });
  assert.equal(done.game.status, 'finished');
  assert.deepEqual(Object.values(done.game.codes ?? {}).sort(), ['0011', '2345']);
  const html = await (await fetch(`${base.replace(/\/api$/, '')}/i/${game.id}`)).text();
  assert.match(html, /邀請你玩「珠璣妙算」/);
  assert.match(html, /og\/color\.png/);
});

test('friends: request, accept, presence, invite to a room, head-to-head history, remove', async () => {
  type Social = {
    me: { uid: string; name: string } | null;
    friends: Array<{ uid: string; name: string; state: string }>;
    incoming: Array<{ uid: string; name: string }>;
    outgoing: Array<{ uid: string; name: string }>;
    invites: Array<{ id: string; from: string; fromName: string; gameId: string; game: string; detail: string }>;
  };
  // 本機模擬的 Google 帳號：token 後面接 |Email
  const ann = client('token-friend-ann-ann-ann|ann.friendtest@gmail.com');
  const bob = client('token-friend-bob-bob-bob|bob.friendtest@gmail.com');
  const guest = client('token-friend-guest-guest');
  const annProfile = await ann<{ friendCode: string }>('setNickname', { name: '小安' });
  const bobProfile = await bob<{ friendCode: string }>('setNickname', { name: '小安' });
  assert.notEqual(annProfile.friendCode, bobProfile.friendCode);

  // 訪客：不能加好友，好友清單是空的
  const g0 = await guest<Social>('social');
  assert.equal(g0.me, null);
  await assert.rejects(guest('friendAdd', { code: bobProfile.friendCode }), { code: 'NOT_SIGNED_IN' });
  await assert.rejects(guest('setNickname', { name: '訪客' }), { code: 'NOT_SIGNED_IN' });
  await assert.rejects(ann('friendAdd', { name: 'bob.friendtest' }), { code: 'BAD_REQUEST' });
  await assert.rejects(ann('friendAdd', { code: 'bob.friendtest@gmail.com' }), { code: 'BAD_REQUEST' });
  await assert.rejects(ann('friendAdd', { code: annProfile.friendCode }), /自己/);
  const sent = await ann<{ result: string; social: Social }>('friendAdd', { code: '#' + bobProfile.friendCode.toLowerCase() });
  assert.equal(sent.result, 'sent');
  assert.equal(sent.social.outgoing[0].name, '小安');
  const bobView = await bob<Social>('social');
  assert.equal(bobView.incoming[0].name, '小安');
  const annUid = bobView.incoming[0].uid;

  const acc = await bob<{ social: Social }>('friendRespond', { uid: annUid, accept: true });
  assert.equal(acc.social.friends[0].name, '小安');
  assert.equal(acc.social.friends[0].state, 'offline');

  // ann 送心跳 → bob 看到她在線上
  await ann('heartbeat', { playing: false });
  assert.equal((await bob<Social>('social')).friends[0].state, 'online');
  const bobUid = (await ann<Social>('social')).friends[0].uid;

  // ann 開房邀請 bob；bob 收到邀請，加入後打完一局
  const created = await ann('create', { name: '安', settings: { mode: 'ab', digits: 3 } });
  const room = created.game.id;
  await assert.rejects(ann('invite', { uid: 'p_not_a_friend_xx', gameId: room }), /只能邀請好友/);
  await ann('invite', { uid: bobUid, gameId: room });
  const inv = (await bob<Social>('social')).invites;
  assert.equal(inv.length, 1);
  assert.equal(inv[0].game, '幾A幾B');
  assert.equal(inv[0].fromName, '小安');
  const renamed = await ann<{ friendCode: string }>('setNickname', { name: '新名字' });
  assert.equal(renamed.friendCode, annProfile.friendCode);
  const updated = await bob<Social>('social');
  assert.equal(updated.invites[0].fromName, '新名字');
  assert.equal(updated.friends[0].name, '新名字');
  assert.ok(!JSON.stringify(updated).includes(annProfile.friendCode));
  await bob('join', { gameId: room, name: '鮑' });
  await bob('inviteDismiss', { id: inv[0].id });
  assert.equal((await bob<Social>('social')).invites.length, 0);
  await assert.rejects(ann('invite', { uid: bobUid, gameId: room }), /開始或滿了/);
  await ann('leave', { gameId: room });

  // 對戰紀錄裡記著對手是誰（看「跟這位好友的紀錄」用）
  const h = await ann<{ entries: Array<{ oppUids?: string[]; result: string }> }>('history');
  assert.deepEqual(h.entries[0].oppUids, [bobUid]);

  // 刪好友：兩邊都不見
  await ann('friendRemove', { uid: bobUid });
  assert.equal((await bob<Social>('social')).friends.length, 0);
});

/** 只有標頭的 JPEG：後端只檢查格式、大小和寬高，不解壓縮 */
function fakeJpeg(width = AVATAR_SIZE, height = AVATAR_SIZE, padding = 40): string {
  const app0 = [0xff, 0xe0, 0x00, 0x04, 0x00, 0x00];
  const sof = [0xff, 0xc0, 0x00, 0x0b, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x01, 0x01, 0x11, 0x00];
  return Buffer.from([0xff, 0xd8, ...app0, ...sof, ...Array<number>(padding).fill(0), 0xff, 0xd9]).toString('base64');
}

test('頭貼：上傳、別人看得到、換一張、刪掉；不合格的圖會擋下來', async () => {
  const a = client('token-avatar-aaaaaaaaaa|avatar.a@gmail.com');
  const b = client('token-avatar-bbbbbbbbbb');
  const { uid } = await a<{ uid: string }>('whoami');
  const set = (image: string | null) => a<{ avatar: string | null }>('avatar', { image });
  const get = (key: string) => fetch(`${base}/avatar/${key}`);

  // 不是圖片、寬高不對（小檔案解開變超大圖）、太大、沒有結尾
  for (const bad of ['hello!', '', Buffer.from('<svg onload=alert(1)>').toString('base64'), fakeJpeg(60000, 60000), fakeJpeg(AVATAR_SIZE, 20)]) {
    await assert.rejects(set(bad), { code: 'BAD_REQUEST' });
  }
  await assert.rejects(set(fakeJpeg(AVATAR_SIZE, AVATAR_SIZE, AVATAR_MAX_BYTES)), { code: 'BAD_REQUEST' });
  await assert.rejects(a('avatar', {}), { code: 'BAD_REQUEST' });
  // 訪客沒有固定身分，要先登入
  await assert.rejects(b('avatar', { image: fakeJpeg() }), { code: 'NOT_SIGNED_IN' });

  // 上傳後：自己的資料記著，圖片網址不用登入就能讀
  const image = fakeJpeg();
  const { avatar } = await set(image);
  assert.ok(avatar!.startsWith(`${uid}.`));
  assert.equal((await a<{ stats: { avatar: string } }>('stats')).stats.avatar, avatar);
  const res = await get(avatar!);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/jpeg');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(Buffer.from(await res.arrayBuffer()).toString('base64'), image);

  // 開房、對手加入：兩邊都看得到代號；沒上傳的人沒有這個欄位
  const created = await a('create', { name: '阿明', settings: { mode: 'ab', digits: 3 } });
  const joined = await b('join', { gameId: created.game.id, name: '小華' });
  const players = Object.values(joined.game.players);
  assert.equal(joined.game.players[uid].avatar, avatar);
  assert.equal(players.filter((p) => 'avatar' in p).length, 1);

  // 換一張：代號會變；房間裡記著的舊代號拿到的是新圖，而且不會被快取很久
  await new Promise((r) => setTimeout(r, 3));
  const second = await set(fakeJpeg(AVATAR_SIZE, AVATAR_SIZE, 60));
  assert.notEqual(second.avatar, avatar);
  const old = await get(avatar!);
  assert.equal(old.status, 200);
  assert.match(old.headers.get('cache-control')!, /max-age=60\b/);

  // 刪掉：圖片真的不見了
  assert.equal((await set(null)).avatar, null);
  assert.equal((await get(second.avatar!)).status, 404);
  assert.equal((await get('..%2f..%2fgames')).status, 404);
  assert.equal((await a<{ stats: { avatar: string | null } }>('stats')).stats.avatar, null);
});

test('頭貼：訪客在房間裡登入 Google，座位換成帳號的頭貼', async () => {
  const guestToken = 'token-avatar-guest-guest';
  const guest = client(guestToken);
  const me = client('token-avatar-google-goog|avatar.me@gmail.com');
  const { uid } = await me<{ uid: string }>('whoami');
  const { avatar } = await me<{ avatar: string }>('avatar', { image: fakeJpeg() });
  const room = (await guest('create', { name: '訪客', settings: { mode: 'ab', digits: 3 } })).game.id;
  await me('merge', { guestToken, gameId: room });
  assert.equal((await me('state', { gameId: room })).game.players[uid].avatar, avatar);
});

test('頭貼：排行榜和好友清單看得到；換掉、刪掉也跟著變，心跳不會把它洗掉', async () => {
  type Requests = Array<{ uid: string; avatar: string | null }>;
  type Social = { friends: Array<{ uid: string; avatar: string | null; state: string }>; incoming: Requests; outgoing: Requests };
  const ann = client('token-avlist-ann-ann-ann|ann.avlist@gmail.com');
  const bob = client('token-avlist-bob-bob-bob|bob.avlist@gmail.com');
  const { uid: annUid } = await ann<{ uid: string }>('whoami');
  const { uid: bobUid } = await bob<{ uid: string }>('whoami');
  const { friendCode } = await bob<{ friendCode: string }>('profile');
  const { avatar } = await ann<{ avatar: string }>('avatar', { image: fakeJpeg() });

  // 好友申請裡就看得到；沒上傳的人是 null
  await ann('friendAdd', { code: friendCode });
  assert.deepEqual((await bob<Social>('social')).incoming.map((r) => [r.uid, r.avatar]), [[annUid, avatar]]);
  assert.deepEqual((await ann<Social>('social')).outgoing.map((r) => [r.uid, r.avatar]), [[bobUid, null]]);

  // 只上傳過頭貼、還沒送過心跳的人是離線；送心跳之後頭貼還在
  await bob('friendRespond', { uid: annUid, accept: true });
  assert.equal((await bob<Social>('social')).friends[0].state, 'offline');
  await ann('heartbeat', { playing: false });
  assert.deepEqual((await bob<Social>('social')).friends.map((f) => [f.avatar, f.state]), [[avatar, 'online']]);

  // 排行榜（打滿 3 場才上榜）
  for (let i = 0; i < 3; i++) {
    const room = (await ann('create', { name: '安', settings: { mode: 'ab', digits: 3 } })).game.id;
    await bob('join', { gameId: room, name: '鮑' });
    await bob('leave', { gameId: room });
  }
  type Board = { boards: { all: Array<{ uid: string; avatar: string | null }> } };
  const row = async (uid: string) => (await bob<Board>('leaderboard')).boards.all.find((r) => r.uid === uid);
  assert.equal((await row(annUid))?.avatar, avatar);
  assert.equal((await row(bobUid))?.avatar, null);

  // 好友頁有頭貼之前就上傳的人：本人不用再開網頁，好友一看就補上；線上狀態不受影響，而且只補一次
  await store.setPresence(annUid, { avatar: undefined });
  assert.deepEqual((await bob<Social>('social')).friends.map((f) => [f.avatar, f.state]), [[avatar, 'online']]);
  assert.equal((await store.getPresence([annUid]))[annUid].avatar, avatar);

  await ann('avatar', { image: null });
  assert.equal((await bob<Social>('social')).friends[0].avatar, null);
  assert.equal((await row(annUid))?.avatar, null);
});

test('專屬獎牌：只給名單上的帳號，名字一樣的別人拿不到；本人不用上線，排行榜就看得到', async () => {
  const db = new MemoryStore();
  const PARTNER = 'oxbZVRZueAOGAEwws6oKbG2PbMX2';
  const TWIN = 'someone-with-the-same-name';
  for (const id of [PARTNER, TWIN]) {
    await db.updateStats(id, () => ({ ...emptyStats(), google: true, name: 'same.name', games: 5, wins: 3, medals: { first_win: { at: 1, game: 'G1' } } }));
  }
  const as = <T,>(uid: string, action: 'stats' | 'leaderboard' | 'showcase', body = {}) =>
    runAction({ store: db, me: { uid, email: 'same.name@gmail.com', google: true } }, uid, action, body) as Promise<T>;
  type Board = { boards: { all: Array<{ uid: string; medals: string[] }> }; me: { medals: object } };

  // 別人看排行榜：只有名單上的那位有，而且排在最前面
  const { boards, me } = await as<Board>(TWIN, 'leaderboard');
  const medalsOf = (id: string) => boards.all.find((r) => r.uid === id)!.medals;
  assert.deepEqual(medalsOf(PARTNER), ['dev_partner', 'first_win']);
  assert.deepEqual(medalsOf(TWIN), ['first_win']);
  assert.ok(!('dev_partner' in me.medals));

  // 本人看得到、可以挑來展示；別人不能挑
  assert.ok('dev_partner' in (await as<{ stats: { medals: object } }>(PARTNER, 'stats')).stats.medals);
  await as(PARTNER, 'showcase', { medals: ['first_win', 'dev_partner'] });
  await assert.rejects(as(TWIN, 'showcase', { medals: ['dev_partner'] }), { code: 'BAD_REQUEST' });
  assert.deepEqual((await as<Board>(TWIN, 'leaderboard')).boards.all.find((r) => r.uid === PARTNER)!.medals, ['first_win', 'dev_partner']);

  // 不寫進資料庫：從名單拿掉就收回
  assert.deepEqual(Object.keys((await db.getStats(PARTNER))!.medals), ['first_win']);
});

test('trio room over HTTP: host adds computers and starts; hidden cards stay private; the result is saved', async () => {
  const [a, b] = [client('token-trio-aaaaaaaaaaaa'), client('token-trio-bbbbbbbbbbbb')];
  const made = await a('create', { name: '房主', settings: { mode: 'trio' } });
  const id = made.game.id;
  await assert.rejects(a('start', { gameId: id }), /至少要兩位/);
  await a('addBot', { gameId: id, level: 'hard' });
  const two = await a('addBot', { gameId: id, level: 'hard' });
  await a('removeBot', { gameId: id, bot: two.game.playerIds[1] });
  await b('join', { gameId: id, name: '朋友' });
  await assert.rejects(b('start', { gameId: id }), /開房的人/);
  await assert.rejects(b('addBot', { gameId: id }), /開房的人/);
  let g = (await a('start', { gameId: id })).game;
  assert.equal(g.status, 'playing');

  const seen = await b('state', { gameId: id });
  assert.equal(seen.me!.cards!.length, 9);
  assert.ok(!JSON.stringify(seen.game).includes('cards'));
  assert.equal(seen.game.trio!.table.length, 9);

  // 兩個真人隨便翻、電腦由任何一位提醒，直到有人贏
  const callers = { [made.game.hostId]: a, [seen.game.playerIds[2]]: b };
  for (let guard = 0; g.status === 'playing' && guard < 2000; guard++) {
    const { trio, turn } = g;
    const call = callers[turn!];
    if (!call) {
      g = (await b('botMove', { gameId: id, seq: g.seq })).game;
      continue;
    }
    const at = trio!.table.findIndex((on, i) => on && !trio!.open.some((r) => r.from === 'table' && r.i === i));
    const from = at >= 0 ? 'table' : g.playerIds.find((p) => trio!.hands[p] > 2)!;
    g = (await call('play', { gameId: id, move: { do: 'flip', from, i: Math.max(0, at) } })).game;
  }
  assert.equal(g.status, 'finished');
  const { entries } = await b<{ entries: Array<{ id: string; mode: string; vs: string; players: number }> }>('history');
  assert.deepEqual([entries[0].id, entries[0].mode, entries[0].vs, entries[0].players], [`${id}-1`, 'trio', 'friend', 3]);
  await assert.rejects(a('play', { gameId: id, move: { do: 'dance' } }), /沒有這個動作/);
});

test('simultaneous moves based on the same position only change the game once', async () => {
  const a = client(TOKEN_A);
  const b = client(TOKEN_B);
  const { game: { id: gameId, hostId } } = await a('create', { name: '甲', settings: { mode: 'pairs', cards: 12 } });
  await b('join', { gameId, name: '乙' });
  const { game: { turn, round, seq } } = await a('start', { gameId });
  const player = turn === hostId ? a : b;
  const flip = (i: number, r = round) => player('play', { gameId, seq, round: r, move: { do: 'pick', i } });
  await assert.rejects(flip(0, round - 1), { code: 'STALE_MOVE', status: 409 });
  const results = await Promise.allSettled([flip(0), flip(1)]);
  assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal(results.find((x) => x.status === 'rejected')?.reason.code, 'STALE_MOVE');
  await assert.rejects(flip(0), { code: 'STALE_MOVE' });
  const { game } = await a('state', { gameId });
  assert.equal(game.seq, seq + 1);
  assert.equal(game.pairs!.open.length, 1);
});

test('pairs room over HTTP: the layout stays secret, players take turns, and the result is saved', async () => {
  const { renderInvite } = await import('../src/core/invite.js');
  const [a, b] = [client('token-pairs-aaaaaaaaaaa'), client('token-pairs-bbbbbbbbbbb')];
  const { game } = await a('create', { name: '記記', settings: { mode: 'pairs', face: 'poker', cards: 12, back: 'red' } });
  const html = await renderInvite(store, game.id, 'https://x.test');
  assert.match(html, /記記 邀請你玩「對對碰」/);
  assert.match(html, /撲克牌 12 張/);
  assert.match(html, /og\/pairs\.png/);
  await b('join', { gameId: game.id, name: '憶憶' });
  let g = (await a('start', { gameId: game.id })).game;
  const seen = await b('state', { gameId: game.id });
  assert.equal(seen.game.pairs!.table.length, 12);
  assert.ok(!JSON.stringify(seen).includes('"v"') && !seen.me?.cards, '看不到蓋著的牌');

  // 兩個人都把看過的記下來，記得一對就收
  const known = new Map<number, number>();
  const calls = { [g.playerIds[0]]: a, [g.playerIds[1]]: b };
  for (let guard = 0; g.status === 'playing' && guard < 400; guard++) {
    const { table, open } = g.pairs!;
    const left = table.map((_, i) => i).filter((i) => table[i] && i !== open[0]?.i);
    const mate = (i: number) => left.find((j) => j !== i && known.has(i) && known.get(j) === known.get(i));
    const i = open.length ? (mate(open[0].i) ?? left.find((j) => !known.has(j)) ?? left[0]) : (left.find((j) => mate(j) !== undefined) ?? left.find((j) => !known.has(j)) ?? left[0]);
    g = (await calls[g.turn!]('play', { gameId: game.id, move: { do: 'pick', i } })).game;
    for (const f of [...g.pairs!.open, ...(g.pairs!.turns.at(-1)?.open ?? [])]) known.set(f.i, Math.floor(f.v / 2));
  }
  assert.equal(g.status, 'finished');
  assert.equal(g.pairs!.final!.length, 12);
  const { entries } = await b<{ entries: Array<{ mode: string; vs: string; pairs: number; summary: string }> }>('history');
  assert.deepEqual([entries[0].mode, entries[0].vs, entries[0].summary], ['pairs', 'friend', '2 人，撲克牌 12 張']);
  assert.equal(entries[0].pairs, g.pairs!.won[g.playerIds[1]].length);
});

test('davinci invite card tells how many people are in; playing alone with computers is practice, not ranking', async () => {
  const { renderInvite } = await import('../src/core/invite.js');
  const me = client('token-davinci-aaaaaaaa');
  const { game } = await me('create', { name: '達達', settings: { mode: 'davinci', joker: true } });
  await me('addBot', { gameId: game.id, level: 'easy' });
  const html = await renderInvite(store, game.id, 'https://x.test');
  assert.match(html, /達達 邀請你玩「達文西密碼」/);
  assert.match(html, /已經有 2 位，還可以再加 2 位/);
  assert.match(html, /og\/davinci\.png/);
  let v = await me('start', { gameId: game.id });
  assert.equal(v.game.status, 'placing');
  v = await me('play', { gameId: game.id, move: { do: 'take', black: 2 } });
  assert.equal(v.me!.cards!.length, 4);
  // 自己離開：只剩電腦，房間直接關掉
  assert.equal((await me('leave', { gameId: game.id })).game.status, 'closed');
  const { stats } = await me<{ stats: { games: number } }>('stats');
  assert.equal(stats.games, 0);
});
