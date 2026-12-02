import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CELLS,
  cellIndex,
  chooseCheckersMove,
  cornerOf,
  createGameRecord,
  historyEntryFor,
  homeCells,
  joinGame,
  leaveGame,
  legalMoves,
  moveChecker,
  normalizeDetail,
  normalizeSettings,
  pegOccupancy,
  targetCells,
  voteRematch,
  type GameRecord,
} from '../src/index.js';

/** 依序回傳給定的值，用完再從頭 */
const seq = (...vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

test('board: 121 holes, six corners of 10, the 6-piece home is the tip 3 rows', () => {
  assert.equal(CELLS.length, 121);
  for (let k = 0; k < 6; k++) {
    assert.equal(CELLS.filter((_, i) => cornerOf(i) === k).length, 10);
    assert.equal(homeCells(k, 10).length, 10);
    assert.equal(homeCells(k, 6).length, 6);
  }
  assert.equal(CELLS.filter((_, i) => cornerOf(i) === -1).length, 61);
  // 起點的對面就是終點
  assert.deepEqual(targetCells(0, 10), homeCells(3, 10));
});

test('moves: step, hop over any piece, chain hops, no stopping in other corners', () => {
  const center = cellIndex(0, 0);
  const right = cellIndex(1, 0);
  const far = cellIndex(2, 0);
  // 只有中間一顆、旁邊一顆：可以走一步，也可以跳過去
  const occ = pegOccupancy([[center], [right]]);
  const moves = legalMoves(occ, center, { superJump: false, seat: 0 });
  assert.ok(moves.has(cellIndex(0, 1)));
  assert.deepEqual(moves.get(far), [center, far]);
  assert.ok(!moves.has(cellIndex(4, 0)), '一般跳不能跳不相鄰的棋子');

  // 連跳：(1,0) 和 (3,0) 各一顆，可以一路跳到 (4,0)
  const chain = pegOccupancy([[center], [right, cellIndex(3, 0)]]);
  assert.deepEqual(legalMoves(chain, center, { superJump: false, seat: 0 }).get(cellIndex(4, 0)), [center, far, cellIndex(4, 0)]);

  // 超級跳：中間那顆前後各空一格
  const gap = pegOccupancy([[center], [far]]);
  assert.deepEqual(legalMoves(gap, center, { superJump: true, seat: 0 }).get(cellIndex(4, 0)), [center, cellIndex(4, 0)]);
  assert.ok(!legalMoves(gap, center, { superJump: false, seat: 0 }).has(cellIndex(4, 0)));

  // 停在別人的角落不行：角落 4（q > 4）不是 0 號座位的起點或終點
  const edge = cellIndex(4, -2);
  const stepIn = legalMoves(pegOccupancy([[edge]]), edge, { superJump: false, seat: 0 });
  assert.ok(![...stepIn.keys()].some((c) => cornerOf(c) === 4));
});

function play(players: 2 | 3, pieces: 6 | 10, superJump: boolean, level: 'easy' | 'normal' | 'hard') {
  const ids = ['a', 'b', 'c'].slice(0, players);
  const settings = normalizeSettings({ mode: 'checkers', players, pieces, superJump });
  let rec: GameRecord = createGameRecord({ id: 'ROOM22', uid: 'a', name: 'A', settings, now: 1 });
  for (const id of ids.slice(1)) rec = joinGame(rec, id, id.toUpperCase(), 2, () => 0);
  assert.equal(rec.pub.status, 'playing');
  let turns = 0;
  while (rec.pub.status === 'playing' && turns < 3000) {
    const uid = rec.pub.turn!;
    const occ = pegOccupancy(rec.pub.playerIds.map((id) => rec.pub.pegs![id]));
    const last = [...(rec.pub.moves ?? [])].reverse().find((m) => m.by === uid)?.path;
    const m = chooseCheckersMove(occ, rec.pub.pegs![uid], { superJump, seat: rec.pub.seats![uid], pieces, level, last }, seq(0.3, 0.7, 0.1));
    assert.ok(m, '一定有棋可以走');
    rec = moveChecker(rec, uid, m.from, m.to, 3 + turns);
    turns += 1;
  }
  return { rec, turns };
}

test('bots finish 2- and 3-player games', () => {
  for (const [players, pieces, superJump, level] of [
    [2, 10, false, 'hard'],
    [2, 6, true, 'normal'],
    [3, 10, false, 'hard'],
    [3, 6, false, 'easy'],
  ] as const) {
    const { rec, turns } = play(players, pieces, superJump, level);
    assert.equal(rec.pub.status, 'finished', `${players} 人 ${pieces} 顆 ${level} 要能下完（走了 ${turns} 步）`);
    assert.ok(rec.pub.winner);
  }
});

test('checkers room: waits for 3, seats, turns rotate, leaving and rematch', () => {
  const settings = normalizeSettings({ mode: 'checkers', players: 3 });
  let rec = createGameRecord({ id: 'ROOM33', uid: 'a', name: 'A', settings, now: 1 });
  rec = joinGame(rec, 'b', 'B', 2);
  assert.equal(rec.pub.status, 'waiting', '三人房還沒到齊要繼續等');
  // 等人時離開：讓出位子
  rec = leaveGame(rec, 'b', 3);
  assert.deepEqual(rec.pub.playerIds, ['a']);
  assert.equal(rec.pub.status, 'waiting');
  rec = joinGame(rec, 'b', 'B', 4);
  rec = joinGame(rec, 'c', 'C', 5, () => 0);
  assert.equal(rec.pub.status, 'playing');
  assert.deepEqual(rec.pub.seats, { a: 0, b: 2, c: 4 });
  assert.throws(() => joinGame(rec, 'd', 'D', 6), /滿/);
  assert.equal(rec.pub.turn, 'a');

  const step = (r: GameRecord, uid: string) => {
    const occ = pegOccupancy(r.pub.playerIds.map((id) => r.pub.pegs?.[id] ?? []));
    const m = chooseCheckersMove(occ, r.pub.pegs![uid], { superJump: false, seat: r.pub.seats![uid], pieces: 10, level: 'hard' }, () => 0)!;
    return moveChecker(r, uid, m.from, m.to, 7);
  };
  rec = step(rec, 'a');
  assert.equal(rec.pub.turn, 'b');
  assert.throws(() => step(rec, 'c'), /還沒輪到你/);
  rec = step(rec, 'b');
  rec = step(rec, 'c');
  assert.equal(rec.pub.turn, 'a');

  // 對戰中有人離開：棋子收走，剩下兩個人繼續
  rec = leaveGame(rec, 'a', 8);
  assert.equal(rec.pub.status, 'playing');
  assert.equal(rec.pub.pegs?.a, undefined);
  assert.equal(rec.pub.turn, 'b');
  rec = leaveGame(rec, 'b', 9);
  assert.equal(rec.pub.status, 'finished');
  assert.equal(rec.pub.winner, 'c');
  assert.equal(rec.pub.endReason, 'forfeit');
  assert.throws(() => voteRematch(rec, 'c', 10), /離開/);

  // 紀錄：對手兩個名字一起列；逐步紀錄可以通過檢查
  const entry = historyEntryFor(rec, 'c', { vs: 'friend' })!;
  assert.equal(entry.oppName, 'A、B');
  assert.equal(entry.players, 3);
  assert.equal(entry.detail?.checkers?.moves.length, 3);
  assert.ok(normalizeDetail(JSON.parse(JSON.stringify(entry.detail)), 'checkers'));
});

test('checkers rematch: everyone agrees, next player starts', () => {
  const { rec: done } = play(3, 6, false, 'hard');
  const first = done.pub.firstTurn;
  let rec = voteRematch(done, 'a', 1);
  rec = voteRematch(rec, 'b', 2);
  assert.equal(rec.pub.status, 'finished', '還有人沒同意');
  rec = voteRematch(rec, 'c', 3);
  assert.equal(rec.pub.status, 'playing');
  assert.equal(rec.pub.moves?.length, 0);
  const ids = rec.pub.playerIds;
  assert.equal(rec.pub.firstTurn, ids[(ids.indexOf(first!) + 1) % 3]);
  assert.deepEqual(rec.pub.pegs?.a, homeCells(0, 6));
});

test('manual mode: the server checks every hop of a path the player clicked', async () => {
  const { checkPath } = await import('../src/index.js');
  const at = cellIndex;
  const opts = { superJump: false, seat: 0 };
  // 自己兩顆、別人一顆排成可以連跳的樣子
  const occ = pegOccupancy([[at(0, 3), at(0, 2)], [at(1, 0)]]);
  assert.equal(checkPath(occ, [at(0, 3), at(0, 1)], opts), null, '跳過自己的棋子');
  assert.equal(checkPath(occ, [at(0, 3), at(0, 1), at(2, -1)], opts), null, '再跳過別人的棋子');
  assert.equal(checkPath(occ, [at(0, 3), at(-1, 3)], opts), null, '走一步');
  assert.match(checkPath(occ, [at(0, 3), at(0, 1), at(0, 0)], opts)!, /第 2 跳/);
  assert.match(checkPath(occ, [at(0, 3), at(0, 1), at(0, 3)], opts)!, /回到走過/);
  assert.ok(checkPath(occ, [at(0, 3), at(0, 0)], opts), '不能憑空跳兩格');

  // 用 moveChecker 送整條路線
  const settings = normalizeSettings({ mode: 'checkers', assist: false });
  assert.equal((settings as { assist: boolean }).assist, false);
  let rec = createGameRecord({ id: 'ROOM44', uid: 'a', name: 'A', settings, now: 1 });
  rec = joinGame(rec, 'b', 'B', 2, () => 0);
  const from = cellIndex(-1, 5);
  const bad = () => moveChecker(rec, 'a', from, cellIndex(-1, 2), 3, [from, cellIndex(-1, 2)]);
  assert.throws(bad, /不能走到那裡/);
  // 第一排的棋子往前走一步
  rec = moveChecker(rec, 'a', from, cellIndex(-1, 4), 3, [from, cellIndex(-1, 4)]);
  assert.deepEqual(rec.pub.moves?.[0].path, [from, cellIndex(-1, 4)]);
  // 送來的路線頭尾要跟 from、to 一致
  assert.throws(() => moveChecker(rec, 'b', 0, 1, 4, [5, 6]), /格式不正確|不是你的/);
});

test('host can change the game while waiting; full rooms start right away', async () => {
  const { updateSettings } = await import('../src/index.js');
  let rec = createGameRecord({ id: 'ROOM55', uid: 'a', name: 'A', settings: normalizeSettings({ mode: 'plane' }), now: 1 });
  rec = updateSettings(rec, 'a', { mode: 'ab', digits: 3 }, 2);
  assert.equal(rec.pub.settings.mode, 'ab');
  assert.equal(rec.pub.status, 'waiting');
  // 三人跳棋來了兩個人，改成兩人跳棋 → 直接開始
  rec = updateSettings(rec, 'a', { mode: 'checkers', players: 3 }, 3);
  rec = joinGame(rec, 'b', 'B', 4);
  assert.equal(rec.pub.status, 'waiting');
  assert.throws(() => updateSettings(rec, 'b', { mode: 'checkers' }, 5), /開房的人/);
  rec = updateSettings(rec, 'a', { mode: 'checkers', players: 2 }, 5, () => 0);
  assert.equal(rec.pub.status, 'playing');
  assert.throws(() => updateSettings(rec, 'a', { mode: 'ab' }, 6), /已經開始/);
});

test('two humans + one online computer: bot moves on request, no history for the bot', async () => {
  const { addBot, runBotTurn, historyEntries, voteRematch: vote } = await import('../src/index.js');
  let rec = createGameRecord({ id: 'ROOM66', uid: 'a', name: 'A', settings: normalizeSettings({ mode: 'checkers', players: 3, pieces: 6 }), now: 1 });
  assert.throws(() => addBot(rec, 'a', 'hard', 2), /兩位真人/);
  rec = joinGame(rec, 'b', 'B', 2);
  assert.throws(() => addBot(rec, 'b', 'hard', 3), /開房的人/);
  rec = addBot(rec, 'a', 'hard', 3, () => 0.99);
  assert.equal(rec.pub.status, 'playing');
  const bot = rec.pub.playerIds[2];
  assert.equal(rec.pub.players[bot].bot, 'hard');
  assert.equal(rec.pub.players[bot].name, '電腦（困難）');

  // 一直下到結束：輪到電腦時由 a 提醒；seq 不對就不動
  let guard = 0;
  while (rec.pub.status === 'playing' && guard++ < 2000) {
    const turn = rec.pub.turn!;
    if (rec.pub.players[turn].bot) {
      assert.equal(runBotTurn(rec, 'a', rec.pub.seq + 1, 9), rec, 'seq 對不上要什麼都不做');
      const before = rec.pub.seq;
      rec = runBotTurn(rec, 'a', rec.pub.seq, 9);
      assert.equal(rec.pub.seq, before + 1);
    } else {
      const occ = pegOccupancy(rec.pub.playerIds.map((id) => rec.pub.pegs![id]));
      const m = chooseCheckersMove(occ, rec.pub.pegs![turn], { superJump: false, seat: rec.pub.seats![turn], pieces: 6, level: 'normal' }, () => 0.5)!;
      rec = moveChecker(rec, turn, m.from, m.to, 9);
    }
  }
  assert.equal(rec.pub.status, 'finished');
  const entries = historyEntries(rec);
  assert.deepEqual(entries.map((e) => e.uid).sort(), ['a', 'b']);
  assert.match(entries[0].entry.oppName, /電腦（困難）/);
  // 再來一局：電腦自動同意，兩位真人都同意就開始
  rec = vote(rec, 'a', 10);
  assert.equal(rec.pub.status, 'finished');
  rec = vote(rec, 'b', 11);
  assert.equal(rec.pub.status, 'playing');
  // 兩位真人都離開：房間關閉
  rec = leaveGame(rec, 'a', 12);
  assert.equal(rec.pub.status, 'playing');
  rec = leaveGame(rec, 'b', 13);
  assert.equal(rec.pub.status, 'closed');
});

test('peg colors: pick on create / join / while waiting, locked once the game starts', async () => {
  const { setPegColor, checkerColorOf, addBot, PEG_PALETTE } = await import('../src/index.js');
  assert.ok(PEG_PALETTE.length >= 20);
  assert.equal(new Set(PEG_PALETTE.map((c) => c.hex)).size, PEG_PALETTE.length, '顏色不能重複');
  const settings = normalizeSettings({ mode: 'checkers', players: 3 });

  // 沒選：照加入順序給預設色
  let plain = createGameRecord({ id: 'ROOM76', uid: 'a', name: 'A', settings, now: 1 });
  plain = joinGame(plain, 'b', 'B', 2);
  assert.deepEqual([checkerColorOf(plain.pub, 'a').key, checkerColorOf(plain.pub, 'b').key], ['ink', 'red']);

  // 開房、加入時就帶著顏色；撞色的話晚來的拿預設色
  let rec = createGameRecord({ id: 'ROOM77', uid: 'a', name: 'A', settings, now: 1, color: 'red' });
  assert.equal(checkerColorOf(rec.pub, 'a').key, 'red');
  rec = joinGame(rec, 'b', 'B', 2, Math.random, 'red');
  assert.equal(checkerColorOf(rec.pub, 'b').key, 'ink', '撞色：拿沒人用的預設色');
  assert.equal(checkerColorOf(rec.pub, 'a').key, 'red');

  // 等人的時候可以換；別人在用的不行
  rec = setPegColor(rec, 'b', 'mint', 3);
  assert.equal(checkerColorOf(rec.pub, 'b').key, 'mint');
  assert.equal(checkerColorOf(rec.pub, 'a').key, 'red', '別人換色不會影響我');
  assert.throws(() => setPegColor(rec, 'a', 'mint', 4), /B 已經用了薄荷色/);
  assert.throws(() => setPegColor(rec, 'a', 'rainbow', 4), /沒有這個顏色/);

  // 不是跳棋：帶顏色也不理
  const ab = createGameRecord({ id: 'ROOM78', uid: 'a', name: 'A', settings: normalizeSettings({ mode: 'ab' }), now: 1, color: 'red' });
  assert.equal(ab.pub.colors, undefined);

  // 加電腦開始：電腦拿沒人用的顏色；開始之後誰都不能換
  rec = addBot(rec, 'a', 'easy', 5);
  assert.equal(rec.pub.status, 'playing');
  const bot = rec.pub.playerIds[2];
  const botColor = checkerColorOf(rec.pub, bot).key;
  assert.ok(!['red', 'mint'].includes(botColor));
  assert.throws(() => setPegColor(rec, 'a', 'lime', 6), /開始之後就不能換顏色了/);
  assert.throws(() => setPegColor(rec, 'a', botColor, 6), /開始之後就不能換顏色了/);

  // 對戰紀錄記著每個人的顏色
  const done = { ...rec, pub: { ...rec.pub, status: 'finished' as const, winner: 'a', endReason: 'cleared' as const } };
  const entry = historyEntryFor(done, 'a', { vs: 'friend' })!;
  assert.deepEqual(entry.detail?.checkers?.players.map((p) => p.color), ['red', 'mint', botColor]);
});
