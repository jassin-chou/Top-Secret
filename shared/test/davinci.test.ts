import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DASH,
  HOUSE_ID,
  addBot,
  createGameRecord,
  dvInOrder,
  dvRowOdds,
  dvSlots,
  historyEntryFor,
  joinGame,
  leaveGame,
  normalizePracticeEntry,
  normalizeSettings,
  partyMove,
  runBotTurn,
  startGame,
  viewFor,
  type GameRecord,
  type PartyMove,
} from '../src/index.js';

const B = (v: number) => v * 2;
const W = (v: number) => v * 2 + 1;
const move = (rec: GameRecord, uid: string, m: PartyMove) => partyMove(rec, uid, m, 9);

function room(names: string[], joker = false) {
  let rec = createGameRecord({ id: 'DVNC22', uid: names[0], name: names[0], settings: normalizeSettings({ mode: 'davinci', joker }), now: 1 });
  for (const n of names.slice(1)) rec = joinGame(rec, n, n, 2);
  return startGame(rec, names[0], 3, () => 0.3);
}

/** 指定每個人的牌，pile 是牌堆（由先到後），第一位先 */
function deal(hands: Record<string, number[]>, pile: number[], joker = false): GameRecord {
  const rec = room(Object.keys(hands), joker);
  let k = 0;
  for (const [id, cards] of Object.entries(hands)) {
    rec.priv[id] = { planes: null, secret: null, cards, drawn: null };
    rec.pub.davinci!.rows[id] = cards.map((t) => ({ k: k++, c: (t % 2) as 0 | 1, v: null }));
    rec.pub.players[id].ready = true;
  }
  rec.priv[HOUSE_ID].cards = pile;
  Object.assign(rec.pub.davinci!, { pile: { b: pile.filter((t) => t % 2 === 0).length, w: pile.filter((t) => t % 2).length }, phase: pile.length ? 'draw' : 'guess' });
  rec.pub.status = 'playing';
  rec.pub.turn = rec.pub.firstTurn = Object.keys(hands)[0];
  return rec;
}

test('davinci: tiles stand in order, black before white, dash anywhere', () => {
  assert.ok(B(3) < W(3) && W(3) < B(4));
  assert.deepEqual(dvSlots([B(1), W(3), B(7)], B(3)), [1]);
  assert.deepEqual(dvSlots([B(1), B(DASH), B(7)], W(4)), [1, 2], '「－」旁邊有兩個位置可以放');
  assert.deepEqual(dvSlots([B(1), W(3)], W(DASH)), [0, 1, 2]);
  assert.ok(dvInOrder([W(DASH), B(1), W(1), B(DASH), B(5)]));
  assert.ok(!dvInOrder([W(1), B(1)]));
});

test('davinci: everyone picks colours first, then the game begins', () => {
  let rec = room(['a', 'b']);
  assert.equal(rec.pub.status, 'placing');
  rec = move(rec, 'a', { do: 'take', black: 3 });
  assert.throws(() => move(rec, 'a', { do: 'take', black: 0 }), /已經拿過/);
  assert.throws(() => move(rec, 'b', { do: 'take', black: 5 }), /0 到 4/);
  assert.equal(rec.pub.davinci!.rows.a.filter((x) => x.c === 0).length, 3);
  assert.equal(rec.pub.status, 'placing');
  rec = move(rec, 'b', { do: 'take', black: 0 });
  assert.equal(rec.pub.status, 'playing');
  assert.deepEqual(rec.pub.davinci!.pile, { b: 9, w: 7 });
  assert.equal(room(['a', 'b', 'c', 'd']).pub.davinci!.rows.a.length, 0);
  const four = move(room(['a', 'b', 'c', 'd']), 'a', { do: 'take', black: 1 });
  assert.equal(four.pub.davinci!.rows.a.length, 3, '四個人每人 3 張');
  // 公開資料裡沒有任何蓋著的數字
  assert.ok(viewFor(rec, 'b').game.davinci!.rows.a.every((x) => x.v === null));
  assert.equal(JSON.stringify(rec.pub).includes('cards'), false);
});

test('davinci: a dash in the opening hand must be placed before the game begins', () => {
  let rec = room(['a', 'b'], true);
  rec.priv[HOUSE_ID].cards = [B(DASH), B(5), W(5), W(2), ...Array.from({ length: 22 }, (_, i) => i)];
  rec = move(rec, 'a', { do: 'take', black: 2 });
  assert.equal(rec.pub.players.a.ready, false);
  assert.equal(rec.pub.davinci!.rows.a.length, 0, '排好之前別人看不到順序');
  assert.throws(() => move(rec, 'a', { do: 'arrange', row: [W(5), B(5), B(DASH), W(2)] }), /由小到大/);
  assert.throws(() => move(rec, 'a', { do: 'arrange', row: [B(0), B(1), B(2), B(3)] }), /由小到大/);
  rec = move(rec, 'a', { do: 'arrange', row: [W(2), B(DASH), B(5), W(5)] });
  assert.equal(rec.pub.players.a.ready, true);
  assert.deepEqual(rec.pub.davinci!.rows.a.map((x) => x.c), [1, 0, 0, 1]);
});

test('davinci: right guess keeps the turn, stopping hides the new tile', () => {
  let rec = deal({ a: [B(1), W(4)], b: [B(2), W(9)] }, [B(6), W(7), W(8)]);
  assert.throws(() => move(rec, 'a', { do: 'guess', to: 'b', k: 2, v: 2 }), /先拿一張/);
  rec = move(rec, 'a', { do: 'draw', c: 1 });
  assert.equal(rec.priv.a.drawn, W(7));
  assert.deepEqual(rec.pub.davinci!.drawn, { k: 4, c: 1 }, '別人只看得到顏色');
  assert.throws(() => move(rec, 'a', { do: 'stop' }), /至少要猜中一次/);
  rec = move(rec, 'a', { do: 'guess', to: 'b', k: 2, v: 2 });
  assert.equal(rec.pub.davinci!.rows.b[0].v, 2);
  assert.equal(rec.pub.turn, 'a');
  assert.throws(() => move(rec, 'a', { do: 'guess', to: 'b', k: 2, v: 2 }), /已經攤開/);
  rec = move(rec, 'a', { do: 'stop' });
  assert.equal(rec.pub.turn, 'b');
  assert.deepEqual(rec.priv.a.cards, [B(1), W(4), W(7)]);
  assert.deepEqual(rec.pub.davinci!.rows.a.map((x) => x.v), [null, null, null]);
});

test('davinci: wrong guess opens the new tile; an empty pile makes you open one of yours', () => {
  let rec = deal({ a: [B(1), W(4)], b: [B(2), W(9)] }, [B(6)]);
  rec = move(rec, 'a', { do: 'draw', c: 0 });
  rec = move(rec, 'a', { do: 'guess', to: 'b', k: 3, v: 5 });
  assert.deepEqual(rec.pub.davinci!.rows.a.map((x) => x.v), [null, null, 6]);
  assert.equal(rec.pub.turn, 'b');
  assert.equal(rec.pub.davinci!.phase, 'guess', '牌堆空了就直接猜');
  rec = move(rec, 'b', { do: 'guess', to: 'a', k: 0, v: 3 });
  assert.equal(rec.pub.davinci!.phase, 'open');
  assert.throws(() => move(rec, 'b', { do: 'open', k: 0 }), /自己還蓋著/);
  rec = move(rec, 'b', { do: 'open', k: 3 });
  assert.equal(rec.pub.davinci!.rows.b[1].v, 9);
  rec = move(rec, 'a', { do: 'guess', to: 'b', k: 2, v: 2 });
  assert.equal(rec.pub.winner, 'a');
  assert.deepEqual(rec.pub.davinci!.rows.a.map((x) => x.v), [1, 4, 6], '結束後全部攤開');
  const e = historyEntryFor(rec, 'a', { vs: 'friend' })!;
  assert.deepEqual([e.moves, e.hits, e.bestRun, e.players], [2, 1, 1, 2]);
  assert.deepEqual(e.detail!.davinci!.players[0], { name: 'a', me: true, ks: [0, 1, 4], ts: [B(1), W(4), B(6)] });
  assert.deepEqual(normalizePracticeEntry(JSON.parse(JSON.stringify(e)), 1).detail, e.detail);
});

test('davinci: a dash beside the slot asks where to put the tile', () => {
  let rec = deal({ a: [B(1), B(DASH), W(9)], b: [B(2), W(8)] }, [W(5)], true);
  rec = move(rec, 'a', { do: 'draw', c: 1 });
  const hit = move(rec, 'a', { do: 'guess', to: 'b', k: 3, v: 2 });
  assert.throws(() => move(hit, 'a', { do: 'stop' }), /先選/);
  assert.throws(() => move(hit, 'a', { do: 'stop', at: 0 }), /不能放/);
  assert.deepEqual(move(hit, 'a', { do: 'stop', at: 2 }).priv.a.cards, [B(1), B(DASH), W(5), W(9)]);
  const miss = move(rec, 'a', { do: 'guess', to: 'b', k: 3, v: DASH });
  assert.equal(miss.pub.davinci!.phase, 'place');
  assert.equal(miss.pub.turn, 'a');
  const put = move(miss, 'a', { do: 'place', at: 1 });
  assert.deepEqual(put.pub.davinci!.rows.a.map((x) => x.v), [null, 5, null, null]);
});

test('davinci: out when every tile is open; leaving opens the whole row', () => {
  let rec = deal({ a: [B(1), W(4)], b: [B(2)], c: [W(9), W(10)] }, [B(6), B(7), W(0), W(1)]);
  rec = move(rec, 'a', { do: 'draw', c: 0 });
  rec = move(rec, 'a', { do: 'guess', to: 'b', k: 2, v: 2 });
  rec = move(rec, 'a', { do: 'stop' });
  assert.equal(rec.pub.turn, 'c', 'b 出局了，跳過');
  rec = move(rec, 'c', { do: 'draw', c: 1 });
  const alone = leaveGame(rec, 'c', 10);
  assert.equal(alone.pub.winner, 'a');
  assert.deepEqual(alone.pub.davinci!.rows.c.map((x) => x.v), [0, 9, 10]);
  // 開局選牌時離開：牌還回去，其他人照常開始
  let start = room(['a', 'b', 'c']);
  start = move(start, 'a', { do: 'take', black: 4 });
  start = move(start, 'b', { do: 'take', black: 4 });
  start = leaveGame(start, 'a', 11);
  assert.deepEqual(start.pub.davinci!.pile, { b: 8, w: 12 });
  start = move(start, 'c', { do: 'take', black: 4 });
  assert.equal(start.pub.status, 'playing');
  const ks = Object.values(start.pub.davinci!.rows).flatMap((r) => r.map((x) => x.k));
  assert.equal(new Set(ks).size, ks.length, '代號不能重複');
});

test('davinci: odds count every possible row exactly', () => {
  // 兩張黑的、只剩 1、3、5 沒出現：第一張是 1 有 2/3、是 3 有 1/3
  const row = [
    { k: 0, c: 0 as const, v: null },
    { k: 1, c: 0 as const, v: null },
  ];
  const odds = dvRowOdds(row, new Set([B(1), B(3), B(5)]), new Map());
  assert.ok(Math.abs(odds.get(0)![1] - 2 / 3) < 1e-9 && Math.abs(odds.get(0)![3] - 1 / 3) < 1e-9);
  const known = dvRowOdds(row, new Set([B(1), B(3), B(5)]), new Map([[0, new Set([1])]]));
  assert.equal(known.get(0)![3], 1);
  assert.equal(known.get(1)![5], 1);
});

test('davinci: a room with computers plays to the end by itself', () => {
  for (const joker of [false, true]) {
    let rec = createGameRecord({ id: 'DVNC33', uid: 'a', name: 'A', settings: normalizeSettings({ mode: 'davinci', joker }), now: 1 });
    for (const lv of ['easy', 'normal', 'hard']) rec = addBot(rec, 'a', lv, 2);
    assert.throws(() => addBot(rec, 'a', 'easy', 2), /滿了/);
    rec = startGame(rec, 'a', 3);
    rec = move(rec, 'a', { do: 'take', black: 2 });
    if (!rec.pub.players.a.ready) rec = move(rec, 'a', { do: 'arrange', row: rec.priv.a.cards as number[] });
    for (let guard = 0; rec.pub.status === 'playing' && guard < 2000; guard++) {
      if (rec.pub.turn !== 'a') {
        rec = runBotTurn(rec, 'a', rec.pub.seq, 5);
        continue;
      }
      const { phase, rows, pile } = rec.pub.davinci!;
      if (phase === 'draw') rec = move(rec, 'a', { do: 'draw', c: pile.b ? 0 : 1 });
      else if (phase === 'place') rec = move(rec, 'a', { do: 'place', at: dvSlots(rec.priv.a.cards as number[], rec.priv.a.drawn!)[0] });
      else if (phase === 'open') rec = move(rec, 'a', { do: 'open', k: rows.a.find((x) => x.v === null)!.k });
      else {
        const [to, tile] = rec.pub.playerIds.filter((id) => id !== 'a').flatMap((id) => rows[id].filter((x) => x.v === null).map((x) => [id, x] as const))[0];
        rec = move(rec, 'a', { do: 'guess', to, k: tile.k, v: guard % 12 });
      }
      for (const id of rec.pub.playerIds) assert.ok(dvInOrder(rec.priv[id].cards as number[]));
    }
    assert.equal(rec.pub.status, 'finished');
  }
});
