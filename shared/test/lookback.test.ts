import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addBot,
  createGameRecord,
  dvAt,
  dvTurns,
  leaveGame,
  normalizeSettings,
  partyBotStep,
  roundsOf,
  startGame,
  trioAt,
  type BotLevel,
  type GameRecord,
} from '../src/index.js';

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function room(settings: object, bots: BotLevel[]): GameRecord {
  let rec = createGameRecord({ id: 'LOOK22', uid: 'a', name: 'A', settings: normalizeSettings(settings), now: 1 });
  for (const lv of bots) rec = addBot(rec, 'a', lv, 2);
  rec.pub.players.a.bot = 'normal'; // 這位真人也讓電腦代打
  return startGame(rec, 'a', 3);
}
const step = (rec: GameRecord, n: number) => partyBotStep(rec, rec.pub.turn!, rec.pub.players[rec.pub.turn!].bot!, 4 + n);

test('looking back at a trio turn shows the table, hands and my cards exactly as they were', () => {
  for (const bots of [['hard'], ['easy', 'hard', 'normal']] as BotLevel[][]) {
    for (let game = 0; game < 6; game++) {
      let rec = room({ mode: 'trio' }, bots);
      const before: Array<{ table: boolean[]; hands: Record<string, number>; cards: unknown }> = [];
      for (let n = 0; rec.pub.status === 'playing' && n < 3000; n++) {
        const turns = rec.pub.trio!.turns.length;
        const snap = plain({ table: rec.pub.trio!.table, hands: rec.pub.trio!.hands, cards: rec.priv.a.cards });
        rec = step(rec, n);
        if (rec.pub.trio!.turns.length > turns) before.push(snap);
        // 玩到一半往回看、結束後往回看都要對
        if (n % 17 === 0 || rec.pub.status === 'finished') {
          before.forEach((want, i) => {
            const { state, cards } = trioAt(rec.pub.trio!, i, 'a', (rec.priv.a.cards ?? []) as number[]);
            assert.deepEqual({ table: state.table, hands: state.hands, cards }, want);
          });
        }
      }
      const last = trioAt(rec.pub.trio!, before.length - 1, 'a', []).state;
      assert.deepEqual(last.won, rec.pub.trio!.won);
      assert.equal(last.final, null);
    }
  }
});

test('looking back at a davinci turn hides what was still face down then, even after someone left or the game ended', () => {
  for (let game = 0; game < 12; game++) {
    let rec = room({ mode: 'davinci', joker: game % 2 === 1 }, ['hard', 'easy', 'normal']);
    const quit = game % 3 === 0 ? 25 : -1;
    const snaps = new Map<number, unknown>();
    for (let n = 0; rec.pub.status === 'playing' && n < 3000; n++) {
      if (n === quit) {
        rec = leaveGame(rec, rec.pub.playerIds.find((id) => id !== 'a')!, 4 + n);
        continue;
      }
      const by = rec.pub.turn;
      rec = step(rec, n);
      const { log, rows, pile } = rec.pub.davinci!;
      if (rec.pub.status === 'playing' && rec.pub.turn !== by) snaps.set(log.length, plain({ rows, pile }));
    }
    const state = rec.pub.davinci!;
    assert.ok(snaps.size > 3);
    for (const [end, want] of snaps) {
      const past = dvAt(state, end);
      assert.deepEqual({ rows: past.rows, pile: past.pile }, want);
    }
    const turns = dvTurns(state.log);
    assert.equal(turns.at(-1)!.end, state.log.length);
    assert.equal(turns.flatMap((t) => t.events).length, state.log.length);
    for (const t of turns) assert.ok(t.events.every((e) => e.by === t.by || e.t === 'leave'));
  }
});

test('a new round starts when play comes back to someone earlier in the order', () => {
  const g = { playerIds: ['a', 'b', 'c'], firstTurn: 'b' };
  assert.deepEqual(roundsOf(['b', 'c', 'a', 'b', 'a', 'b'], g), [1, 1, 1, 2, 2, 3]);
  assert.deepEqual(roundsOf([], g), []);
});
