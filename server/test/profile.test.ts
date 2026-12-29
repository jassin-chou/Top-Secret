import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountNickname, emptyStats, normalizeSocial, type SocialView } from '@planehunt/shared';
import { MemoryStore } from '../src/store/memory.js';
import { runAction } from '../src/core/actions.js';
import { ensureProfile, fallbackName } from '../src/core/profile.js';

test('舊玩家未回站也有代稱，好友、邀請、申請不再保存信箱前綴', async () => {
  const store = new MemoryStore();
  const uid = 'old-player';
  const other = 'old-friend';
  const me = { uid, email: 'before@gmail.com', google: true };
  for (const id of [uid, other]) {
    await store.updateStats(id, () => ({ ...emptyStats(), google: true, name: 'before', games: 4, wins: 3 }));
  }
  const entry = { name: 'before', at: 10 };
  const social = normalizeSocial({
    friends: { [other]: entry }, incoming: { pending1: entry }, outgoing: { pending2: entry },
    invites: [{ id: 'i', from: other, fromName: 'before', gameId: 'ABC123', game: '跳棋', detail: '', at: Date.now() }],
  });
  assert.doesNotMatch(JSON.stringify(social), /before/);
  await store.updateSocial(uid, () => social);
  const guestBoard = await runAction({ store }, 'guest', 'leaderboard', {});
  assert.doesNotMatch(JSON.stringify(guestBoard), /before|friendCode/);
  assert.ok(JSON.stringify(guestBoard).includes(fallbackName(other)));
  const stats = await runAction({ store, me }, uid, 'stats', {});
  assert.doesNotMatch(JSON.stringify(stats), /before|friendCode/);
  const v = await runAction({ store, me }, uid, 'social', {}) as SocialView;
  assert.doesNotMatch(JSON.stringify(v), /before/);
  assert.equal(v.me?.hasNickname, false);
  assert.equal(v.friends[0].name, fallbackName(other));
  assert.equal(v.invites[0].fromName, v.friends[0].name);
  assert.equal(v.incoming[0].name, fallbackName('pending1'));
  assert.equal(v.outgoing[0].name, fallbackName('pending2'));
  assert.equal((await store.getStats(uid))?.wins, 3);
  assert.equal((await store.getStats(uid))?.name, fallbackName(uid));
});

test('好友碼不能重複，同時登入只會建立一組，改名或再次登入都沿用', async () => {
  const store = new MemoryStore();
  const uid = 'account-id';
  const first = await Promise.all(Array.from({ length: 8 }, () => ensureProfile(store, uid)));
  const code = first[0].friendCode!;
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.ok(first.every((p) => p.friendCode === code));
  assert.equal(await store.claimProfile('other', code, '特務 1111'), null);
  assert.equal(await store.findPlayerByCode(code), uid);
  const me = { uid, email: 'private@example.com', google: true };
  await assert.rejects(runAction({ store, me }, uid, 'setNickname', { name: 'a@b' }), { code: 'BAD_REQUEST' });
  await runAction({ store, me }, uid, 'setNickname', { name: '  藍色  貓咪 ' });
  const profile = await ensureProfile(store, uid);
  assert.equal(profile.name, '藍色 貓咪');
  assert.equal(profile.friendCode, code);
  assert.ok(profile.hasNickname);
});

test('暱稱限制 2～12 字，拒絕空白、隱形字和信箱', () => {
  for (const name of [null, ' ', '一', 'a@b', 'a＠b', 'a\u200bb', 'a\nb', '一'.repeat(13)]) {
    assert.throws(() => accountNickname(name), { code: 'BAD_REQUEST' });
  }
  assert.equal(accountNickname('🐱'.repeat(12)), '🐱'.repeat(12));
});
