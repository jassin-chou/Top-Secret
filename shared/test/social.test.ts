import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addInvite,
  dismissInvite,
  emptySocial,
  INVITE_TTL_MS,
  liveInvites,
  onlineState,
  ONLINE_WINDOW_MS,
  removeFriend,
  requestFriend,
  respondFriend,
} from '../src/index.js';

const A = { uid: 'uid-aaaaaa', name: 'ann' };
const B = { uid: 'uid-bbbbbb', name: 'bob' };

test('friend requests: send, mutual request becomes friends, decline, remove clears both sides', () => {
  let a = emptySocial();
  let b = emptySocial();
  assert.throws(() => requestFriend(a, a, A, A, 1), /自己/);

  let r = requestFriend(a, b, A, B, 1);
  assert.equal(r.result, 'sent');
  ({ mine: a, theirs: b } = r);
  assert.ok(a.outgoing[B.uid] && b.incoming[A.uid]);

  // 對方也送申請給我：直接成為好友
  const r2 = requestFriend(b, a, B, A, 2);
  assert.equal(r2.result, 'accepted');
  b = r2.mine;
  a = r2.theirs;
  assert.equal(a.friends[B.uid].name, 'bob');
  assert.equal(b.friends[A.uid].name, 'ann');
  assert.deepEqual([a.outgoing, a.incoming, b.outgoing, b.incoming], [{}, {}, {}, {}]);
  assert.equal(requestFriend(a, b, A, B, 3).result, 'already');

  // 邀請：只能邀請好友；同一間房間只留一則；會過期
  const inv = { id: 'i1', from: A.uid, fromName: 'ann', gameId: 'ROOM11', game: '跳棋', detail: '2 人', at: 10 };
  b = addInvite(b, inv, 10);
  b = addInvite(b, { ...inv, id: 'i2', at: 20 }, 20);
  assert.deepEqual(b.invites.map((i) => i.id), ['i2']);
  assert.equal(liveInvites(b, 20 + INVITE_TTL_MS).length, 0);
  assert.throws(() => addInvite(emptySocial(), inv, 10), /只能邀請好友/);
  assert.equal(dismissInvite(b, 'i2', 21).invites.length, 0);

  // 刪好友：兩邊都清掉，連我送的邀請也收回
  const gone = removeFriend(a, b, A, B, 30);
  assert.deepEqual(gone.mine.friends, {});
  assert.deepEqual(gone.theirs.friends, {});
  assert.equal(gone.theirs.invites.length, 0);

  // 拒絕申請
  const s = requestFriend(emptySocial(), emptySocial(), A, B, 40);
  const no = respondFriend(s.theirs, s.mine, B, A, false, 41);
  assert.deepEqual([no.mine.incoming, no.theirs.outgoing, no.mine.friends], [{}, {}, {}]);
  assert.throws(() => respondFriend(no.mine, no.theirs, B, A, true, 42), /找不到/);
});

test('online state from heartbeats', () => {
  assert.equal(onlineState(null, 100), 'offline');
  assert.equal(onlineState({ lastSeen: 100, playing: false }, 100 + ONLINE_WINDOW_MS - 1), 'online');
  assert.equal(onlineState({ lastSeen: 100, playing: true }, 200), 'playing');
  assert.equal(onlineState({ lastSeen: 100, playing: false }, 100 + ONLINE_WINDOW_MS + 1), 'offline');
});
