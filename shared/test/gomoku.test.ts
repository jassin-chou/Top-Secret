import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyResult,
  chooseGomokuMove,
  createGameRecord,
  emptyStats,
  fiveFrom,
  gomokuBoard,
  historyEntryFor,
  joinGame,
  normalizePracticeEntry,
  normalizeSettings,
  placeStone,
  pointLabel,
  runBotTurn,
  seededRng,
  voteRematch,
  type GameRecord,
} from '../src/index.js';

const at = (x: number, y: number, size = 15) => y * size + x;

function newGame(settings: Record<string, unknown> = { mode: 'gomoku' }): GameRecord {
  let rec = createGameRecord({ id: 'GOMO23', uid: 'a', name: '小黑', settings: normalizeSettings(settings), now: 1 });
  rec = joinGame(rec, 'b', '小白', 2, () => 0); // rng 0：第一位（a）先下、拿黑子
  return rec;
}

/** 照順序下：黑、白、黑、白…（cells 依序輪流） */
function playAll(rec: GameRecord, cells: number[]): GameRecord {
  for (const c of cells) rec = placeStone(rec, rec.pub.turn!, c, 10);
  return rec;
}

test('gomoku settings: defaults, sizes and rules', () => {
  assert.deepEqual(normalizeSettings({ mode: 'gomoku' }), { mode: 'gomoku', size: 15, rule: 'free' });
  assert.deepEqual(normalizeSettings({ mode: 'gomoku', size: 19, rule: 'exact' }), { mode: 'gomoku', size: 19, rule: 'exact' });
  assert.throws(() => normalizeSettings({ mode: 'gomoku', size: 13 }), /15 路或 19 路/);
  assert.throws(() => normalizeSettings({ mode: 'gomoku', rule: 'renju' }), /規則/);
});

test('gomoku: starts when two players join; black moves first and turns alternate', () => {
  const rec = newGame();
  assert.equal(rec.pub.status, 'playing');
  assert.equal(rec.pub.firstTurn, 'a');
  assert.equal(rec.pub.turn, 'a');
  assert.deepEqual(rec.pub.stones, []);

  const r1 = placeStone(rec, 'a', at(7, 7), 3);
  assert.equal(r1.pub.turn, 'b');
  assert.throws(() => placeStone(r1, 'a', at(8, 8), 4), /還沒輪到你/);
  assert.throws(() => placeStone(r1, 'b', at(7, 7), 4), /已經有棋子/);
  assert.throws(() => placeStone(r1, 'b', 999, 4), /棋盤上/);
  const r2 = placeStone(r1, 'b', at(8, 8), 4);
  assert.equal(r2.pub.turn, 'a');
  const board = gomokuBoard(r2.pub);
  assert.equal(board[at(7, 7)], 1, '先下的人是黑子');
  assert.equal(board[at(8, 8)], 2);
});

test('gomoku: five in a row wins (horizontal, vertical, both diagonals) and marks the line', () => {
  const lines: Array<[number, number]> = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
  ];
  for (const [dx, dy] of lines) {
    const black = [0, 1, 2, 3, 4].map((k) => at(5 + dx * k, 7 + dy * k));
    const white = [0, 1, 2, 3].map((k) => at(k, 0));
    // 黑下在中間那顆最後才補上，也要算到
    const order = [black[0], white[0], black[1], white[1], black[3], white[2], black[4], white[3], black[2]];
    const done = playAll(newGame(), order);
    assert.equal(done.pub.status, 'finished', `方向 ${dx},${dy}`);
    assert.equal(done.pub.winner, 'a');
    assert.deepEqual(done.pub.winLine, [...black].sort((p, q) => p - q));
  }
});

test('gomoku: free rule counts six in a row, standard rule does not', () => {
  // 黑：A8 B8 C8 _ E8 F8，最後下 D8 → 六連
  const black = [0, 1, 2, 4, 5].map((x) => at(x, 7));
  const white = [0, 2, 4, 6, 8].map((x) => at(x, 0)); // 白子分散，不會自己連五
  const order: number[] = [];
  black.forEach((b, i) => order.push(b, white[i]));
  const six = at(3, 7);

  const free = placeStone(playAll(newGame(), order), 'a', six, 20);
  assert.equal(free.pub.winner, 'a');
  assert.equal(free.pub.winLine?.length, 6);

  const exact = placeStone(playAll(newGame({ mode: 'gomoku', rule: 'exact' }), order), 'a', six, 20);
  assert.equal(exact.pub.status, 'playing', '標準規則：長連不算贏');
  assert.equal(exact.pub.turn, 'b');
  assert.equal(fiveFrom(gomokuBoard(exact.pub), 15, six, 'exact'), null);
});

test('gomoku: a full board with no five is a draw and starts over with colours swapped', () => {
  let rec = newGame();
  const size = 15;
  const blacks: number[] = [];
  const whites: number[] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) (((x + 2 * y) >> 1) & 1 ? whites : blacks).push(at(x, y));
  assert.equal(blacks.length, 113);
  const order: number[] = [];
  for (let i = 0; i < blacks.length; i++) {
    order.push(blacks[i]);
    if (whites[i] !== undefined) order.push(whites[i]);
  }
  rec = playAll(rec, order);
  assert.equal(rec.pub.status, 'playing');
  assert.equal(rec.pub.draws, 1);
  assert.equal(rec.pub.round, 2);
  assert.deepEqual(rec.pub.stones, []);
  assert.equal(rec.pub.firstTurn, 'b', '平手重下：換另一個人拿黑子');
  assert.equal(rec.pub.turn, 'b');
});

test('gomoku: rematch swaps who plays black; history records the game for both players', () => {
  const black = [0, 1, 2, 3, 4].map((x) => at(x + 3, 3));
  const white = [0, 1, 2, 3].map((x) => at(x + 3, 9));
  const order: number[] = [];
  black.forEach((b, i) => {
    order.push(b);
    if (white[i] !== undefined) order.push(white[i]);
  });
  const done = playAll(newGame(), order);
  assert.equal(done.pub.winner, 'a');

  const ea = historyEntryFor(done, 'a', { vs: 'friend' })!;
  const eb = historyEntryFor(done, 'b', { vs: 'friend' })!;
  assert.equal(ea.result, 'win');
  assert.equal(ea.moves, 5);
  assert.equal(ea.second, undefined);
  assert.equal(eb.second, true);
  assert.equal(ea.summary, '15 路，自由規則');
  assert.equal(ea.detail?.gomoku?.stones.length, 9);
  assert.equal(ea.detail?.gomoku?.stones[0].me, true);
  assert.equal(eb.detail?.gomoku?.stones[0].me, false);
  assert.deepEqual(ea.detail?.gomoku?.winLine, [...black].sort((p, q) => p - q));

  // 速戰速決：5 手就連五
  assert.ok(applyResult(emptyStats(), ea, { now: 1 }).earned.includes('gomoku_quick'));

  let again = voteRematch(done, 'a', 30);
  again = voteRematch(again, 'b', 31);
  assert.equal(again.pub.status, 'playing');
  assert.equal(again.pub.firstTurn, 'b', '再來一局：換人拿黑子');
  assert.deepEqual(again.pub.stones, []);
  assert.equal(again.pub.winLine, null);
});

test('gomoku: practice records keep only valid replays', () => {
  const base = {
    mode: 'gomoku', result: 'win', myName: '我', oppName: '電腦（普通）', gameId: 'GOMOK1', round: 1, summary: '15 路，自由規則', moves: 9, second: true,
  };
  const ok = normalizePracticeEntry(
    { ...base, detail: { settings: { mode: 'gomoku', size: 15, rule: 'free' }, meFirst: false, gomoku: { stones: [{ me: false, c: 112 }, { me: true, c: 113 }] } } },
    5,
  );
  assert.equal(ok.second, true);
  assert.equal(ok.detail?.gomoku?.stones.length, 2);
  const dup = normalizePracticeEntry(
    { ...base, detail: { settings: { mode: 'gomoku', size: 15, rule: 'free' }, meFirst: true, gomoku: { stones: [{ me: true, c: 5 }, { me: false, c: 5 }] } } },
    5,
  );
  assert.equal(dup.detail, undefined, '同一點下兩次的紀錄不收');
});

test('gomoku computer: takes a win, blocks a four, and the hard level beats the easy level', () => {
  const size = 15;
  // 電腦（2）有四顆連著：一定直接連五
  const b1 = new Uint8Array(size * size);
  for (let x = 3; x < 7; x++) b1[at(x, 5)] = 2;
  b1[at(0, 0)] = 1;
  const win = chooseGomokuMove(b1, size, 2, 1, 'easy', 'free', seededRng(1));
  assert.ok([at(2, 5), at(7, 5)].includes(win));

  // 對手（1）有四顆：一定要擋
  const b2 = new Uint8Array(size * size);
  for (let y = 3; y < 7; y++) b2[at(9, y)] = 1;
  b2[at(9, 2)] = 2;
  assert.equal(chooseGomokuMove(b2, size, 2, 1, 'easy', 'free', seededRng(2)), at(9, 7));

  // 困難 vs 簡單：困難幾乎都贏
  let hardWins = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const rng = seededRng(seed);
    const board = new Uint8Array(size * size);
    let who = seed % 2 ? 1 : 2;
    for (let t = 0; t < 225; t++) {
      const i = chooseGomokuMove(board, size, who, 3 - who, who === 1 ? 'hard' : 'easy', 'free', rng);
      board[i] = who;
      if (fiveFrom(board, size, i, 'free')) {
        if (who === 1) hardWins++;
        break;
      }
      who = 3 - who;
    }
  }
  assert.ok(hardWins >= 9, `困難贏了 ${hardWins} / 10`);
});

test('gomoku: an online computer seat can move through runBotTurn', () => {
  let rec = newGame();
  // 假裝 b 是電腦：輪到它時由真人的瀏覽器提醒伺服器
  rec.pub.players.b.bot = 'normal';
  rec = placeStone(rec, 'a', at(7, 7), 3);
  const moved = runBotTurn(rec, 'a', rec.pub.seq, 4, seededRng(3));
  assert.equal(moved.pub.stones?.length, 2);
  assert.equal(moved.pub.turn, 'a');
  assert.equal(pointLabel(at(7, 7), 15), 'H8');
});
