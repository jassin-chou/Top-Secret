import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOUSE_ID,
  TABLE,
  addBot,
  createGameRecord,
  historyEntries,
  historyEntryFor,
  joinGame,
  leaveGame,
  normalizePracticeEntry,
  normalizeSettings,
  partyMove,
  removeBot,
  runBotTurn,
  startGame,
  trioDeal,
  trioLinks,
  trioWins,
  updateSettings,
  viewFor,
  voteRematch,
  type GameRecord,
} from '../src/index.js';

const trio = (rule: 'simple' | 'spicy' = 'simple') => normalizeSettings({ mode: 'trio', rule });

function room(names: string[], rule: 'simple' | 'spicy' = 'simple') {
  let rec = createGameRecord({ id: 'TRIO22', uid: names[0], name: names[0], settings: trio(rule), now: 1 });
  for (const n of names.slice(1)) rec = joinGame(rec, n, n, 2);
  return rec;
}

/** 三個人、排好牌的局：a 先 */
function table3(rule: 'simple' | 'spicy' = 'simple'): GameRecord {
  const rec = startGame(room(['a', 'b', 'c'], rule), 'a', 3, () => 0);
  rec.priv.a.cards = [1, 1, 2, 5, 6, 8, 9, 11, 12];
  rec.priv.b.cards = [1, 2, 3, 5, 6, 8, 9, 10, 12];
  rec.priv.c.cards = [2, 3, 4, 6, 7, 8, 10, 11, 12];
  rec.priv[HOUSE_ID].cards = [7, 7, 3, 4, 4, 5, 9, 10, 11];
  rec.pub.turn = rec.pub.firstTurn = 'a';
  return rec;
}
const flip = (rec: GameRecord, uid: string, from: string, i: number) => partyMove(rec, uid, { do: 'flip', from, i }, 9);

test('trio: every table size uses each number exactly three times', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    const { top, hand, table } = trioDeal(n);
    assert.equal(hand * n + table, top * 3, `${n} 人`);
    const rec = startGame(room(['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n)), 'a', 3);
    const all = [...rec.pub.playerIds, HOUSE_ID].flatMap((id) => rec.priv[id].cards as number[]);
    for (let v = 1; v <= top; v++) assert.equal(all.filter((x) => x === v).length, 3);
    assert.deepEqual(rec.priv.a.cards, [...(rec.priv.a.cards as number[])].sort((x, y) => x - y));
  }
  assert.throws(() => startGame(room(['a']), 'a', 3), /至少要兩位/);
});

test('trio: only the host starts; hidden cards never reach the public document', () => {
  let rec = room(['a', 'b', 'c']);
  assert.equal(rec.pub.status, 'waiting', '人來了也要等開房的人按開始');
  assert.throws(() => startGame(rec, 'b', 3), /開房的人/);
  rec = startGame(rec, 'a', 3);
  assert.equal(rec.pub.status, 'playing');
  const seen = JSON.stringify(viewFor(rec, 'b').game.trio);
  assert.ok(!seen.includes('"v"') && !seen.includes('cards'), seen);
  assert.deepEqual(viewFor(rec, 'b').me!.cards, rec.priv.b.cards);
});

test('trio: a mismatch ends the turn and puts everything back', () => {
  let rec = table3();
  rec = flip(rec, 'a', 'a', 0); // 自己最小：1
  rec = flip(rec, 'a', 'b', 0); // b 最小：1
  assert.deepEqual(rec.pub.trio!.open.map((r) => r.v), [1, 1]);
  assert.equal(rec.pub.turn, 'a');
  assert.throws(() => flip(rec, 'b', TABLE, 0), /還沒輪到你/);
  rec = flip(rec, 'a', TABLE, 2); // 3：不一樣
  assert.equal(rec.pub.turn, 'b');
  assert.equal(rec.pub.trio!.open.length, 0);
  assert.deepEqual(rec.pub.trio!.turns.at(-1), {
    by: 'a',
    ok: false,
    open: [
      { from: 'a', i: 0, v: 1 },
      { from: 'b', i: 0, v: 1 },
      { from: TABLE, i: 2, v: 3 },
    ],
  });
  assert.equal(rec.pub.trio!.hands.a, 9);
  assert.equal(rec.pub.trio!.table[2], true);
});

test('trio: asking the same end again shows the next card; three alike are taken', () => {
  let rec = table3();
  rec = flip(rec, 'a', 'a', 0);
  rec = flip(rec, 'a', 'a', 0); // 第二小的也是 1
  rec = flip(rec, 'a', 'b', 0);
  assert.deepEqual(rec.pub.trio!.won.a, [1]);
  assert.deepEqual([rec.pub.trio!.hands.a, rec.pub.trio!.hands.b], [7, 8]);
  assert.deepEqual(rec.priv.a.cards, [2, 5, 6, 8, 9, 11, 12]);
  assert.equal(rec.pub.turn, 'b', '收下之後也換人');
  // 同一張桌上的牌不能翻兩次、收走的不能再翻
  rec = flip(rec, 'b', TABLE, 0);
  assert.throws(() => flip(rec, 'b', TABLE, 0), /不能翻/);
  assert.throws(() => flip(rec, 'b', TABLE, 99), /不能翻/);
  assert.throws(() => flip(rec, 'b', 'zed', 0), /沒有這位玩家/);
});

test('trio: three 7s win at once; the record can rebuild the opening deal', () => {
  let rec = table3();
  rec.priv.c.cards = [2, 3, 4, 6, 6, 6, 6, 6, 7]; // 為了測試：c 最大的是 7
  rec = flip(rec, 'a', TABLE, 0);
  rec = flip(rec, 'a', TABLE, 1);
  rec = flip(rec, 'a', 'c', 1);
  assert.equal(rec.pub.status, 'finished');
  assert.equal(rec.pub.winner, 'a');
  const { hands, table } = rec.pub.trio!.final!;
  assert.equal(hands.c.length, 8);
  assert.deepEqual(table.slice(0, 3), [null, null, 3]);
  const e = historyEntryFor(rec, 'b', { vs: 'friend' })!;
  assert.equal(e.result, 'lose');
  assert.equal(e.players, 3);
  assert.equal(e.summary, '3 人，簡單規則');
  assert.deepEqual(historyEntryFor(rec, 'a', { vs: 'friend' })!.trios, [7]);
  assert.deepEqual(e.detail!.trio!.table, [7, 7, 3, 4, 4, 5, 9, 10, 11]);
  assert.deepEqual(e.detail!.trio!.players[2], { name: 'c', me: false, hand: [2, 3, 4, 6, 6, 6, 6, 6, 7] });
});

test('trio: winning rules', () => {
  assert.deepEqual(trioLinks(1).sort(), [6, 8]);
  assert.deepEqual(trioLinks(5).sort(), [12, 2]);
  assert.deepEqual(trioLinks(12), [5]);
  assert.equal(trioWins([1, 2], 'simple'), false);
  assert.equal(trioWins([1, 2, 3], 'simple'), true);
  assert.equal(trioWins([7], 'simple'), true);
  assert.equal(trioWins([1, 2, 3], 'spicy'), false);
  assert.equal(trioWins([1, 2, 8], 'spicy'), true);
  assert.equal(trioWins([7], 'spicy'), true);
});

test('trio: bots fill seats, play on request, and a single human counts as practice', () => {
  let rec = createGameRecord({ id: 'TRIO33', uid: 'a', name: 'A', settings: trio(), now: 1 });
  rec = addBot(rec, 'a', 'easy', 2);
  rec = addBot(rec, 'a', 'hard', 2);
  rec = addBot(rec, 'a', 'normal', 2);
  assert.equal(rec.pub.status, 'waiting');
  const [, b1, b2, b3] = rec.pub.playerIds;
  assert.deepEqual([b1, b2, b3].map((id) => rec.pub.players[id].name), ['電腦 A（簡單）', '電腦 B（困難）', '電腦 C（普通）']);
  rec = removeBot(rec, 'a', b1, 3);
  assert.throws(() => removeBot(rec, 'a', 'a', 3), /沒有這台電腦/);
  rec = addBot(rec, 'a', 'normal', 3);
  assert.equal(rec.pub.players[b1].name, '電腦 A（普通）', '空出來的名字可以再用');
  rec = startGame(rec, 'a', 4);
  for (let guard = 0; rec.pub.status === 'playing' && guard < 3000; guard++) {
    if (rec.pub.turn === 'a') {
      const at = rec.pub.trio!.table.findIndex((on, i) => on && !rec.pub.trio!.open.some((r) => r.from === TABLE && r.i === i));
      rec = at >= 0 ? flip(rec, 'a', TABLE, at) : flip(rec, 'a', rec.pub.playerIds.find((id) => rec.pub.trio!.hands[id] > 2)!, 0);
    } else rec = runBotTurn(rec, 'a', rec.pub.seq, 5);
  }
  assert.equal(rec.pub.status, 'finished');
  const entries = historyEntries(rec);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].entry.vs, 'bot', '房裡只有一位真人不算排行榜');
  assert.equal(entries[0].entry.level, 'normal', '難度照最弱的算');
  assert.equal(entries[0].entry.oppName, '3 台電腦');
  const clean = normalizePracticeEntry(JSON.parse(JSON.stringify(entries[0].entry)), 7);
  assert.deepEqual(clean.detail, entries[0].entry.detail);
  assert.equal(normalizePracticeEntry({ ...entries[0].entry, detail: { ...clean.detail, trio: { players: [] } } }, 7).detail, undefined);
  rec = voteRematch(rec, 'a', 8);
  assert.equal(rec.pub.status, 'playing');
  assert.equal(rec.pub.trio!.turns.length, 0);
});

test('trio: people can leave mid-game; the rest play on, and can rematch without them', () => {
  let rec = table3();
  rec = flip(rec, 'a', 'a', 0);
  rec = leaveGame(rec, 'a', 10);
  assert.equal(rec.pub.turn, 'b');
  assert.equal(rec.pub.trio!.open.length, 0, '翻到一半的牌蓋回去');
  rec = flip(rec, 'b', 'a', 0); // 走掉的人的手牌還是可以問
  assert.equal(rec.pub.trio!.open[0].v, 1);
  rec = leaveGame(rec, 'c', 11);
  assert.equal(rec.pub.status, 'finished');
  assert.equal(rec.pub.winner, 'b');
  assert.equal(rec.pub.endReason, 'forfeit');

  // 四個人打完，走掉一個，剩下三個再來一局
  let four = startGame(room(['a', 'b', 'c', 'd']), 'a', 3);
  four = { ...four, pub: { ...four.pub, status: 'finished', winner: 'a', turn: null } };
  four = leaveGame(four, 'd', 12);
  four = voteRematch(four, 'a', 13);
  four = voteRematch(four, 'b', 13);
  assert.equal(four.pub.status, 'finished');
  four = voteRematch(four, 'c', 13);
  assert.equal(four.pub.status, 'playing');
  assert.deepEqual(four.pub.playerIds, ['a', 'b', 'c']);
  assert.equal(four.pub.trio!.hands.a, 9);
});

test('switching the game keeps the friends and drops computers that no longer fit', () => {
  let rec = room(['a', 'b']);
  for (const lv of ['easy', 'normal', 'hard']) rec = addBot(rec, 'a', lv, 3);
  assert.equal(rec.pub.playerIds.length, 5);
  rec = updateSettings(rec, 'a', { mode: 'davinci' }, 4);
  assert.equal(rec.pub.playerIds.length, 4);
  rec = updateSettings(rec, 'a', { mode: 'gomoku' }, 5);
  assert.deepEqual(rec.pub.playerIds, ['a', 'b']);
  assert.equal(rec.pub.status, 'playing', '兩個人的玩法到齊就開始');
  assert.throws(() => updateSettings(room(['a', 'b', 'c']), 'a', { mode: 'ab' }, 5), /最多 2 人/);
  // 等人的時候離開：讓出位子；只剩電腦就關房
  let wait = addBot(room(['a', 'b']), 'a', 'easy', 3);
  wait = leaveGame(wait, 'a', 4);
  assert.equal(wait.pub.hostId, 'b');
  wait = leaveGame(wait, 'b', 5);
  assert.equal(wait.pub.status, 'closed');
});
