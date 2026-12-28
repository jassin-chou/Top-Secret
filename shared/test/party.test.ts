import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addBot, createGameRecord, historyEntryFor, normalizeSettings, partyBotStep, startGame, type BotLevel, type GameRecord } from '../src/index.js';

/** Firestore 不收 undefined，也不收「陣列裡直接放陣列」 */
function storable(v: unknown, path: string) {
  assert.notEqual(v, undefined, `${path} 是 undefined`);
  if (Array.isArray(v)) {
    v.forEach((x, i) => {
      assert.ok(!Array.isArray(x), `${path}[${i}] 是陣列裡的陣列`);
      storable(x, `${path}[${i}]`);
    });
  } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) storable(x, `${path}.${k}`);
}

test('whole games of every party mode only ever hold data that Firestore accepts, and always end', () => {
  const rooms: Array<[object, BotLevel[]]> = [
    [{ mode: 'trio' }, ['easy', 'normal', 'hard', 'hard', 'easy']],
    [{ mode: 'trio', rule: 'spicy' }, ['hard']],
    [{ mode: 'davinci' }, ['easy', 'hard']],
    [{ mode: 'davinci', joker: true }, ['normal', 'hard', 'easy']],
    [{ mode: 'pairs', face: 'poker', cards: 24 }, ['normal', 'hard', 'easy']],
  ];
  for (const [settings, bots] of rooms) {
    for (let round = 0; round < 8; round++) {
      let rec: GameRecord = createGameRecord({ id: 'PARTY2', uid: 'a', name: 'A', settings: normalizeSettings(settings), now: 1 });
      for (const lv of bots) rec = addBot(rec, 'a', lv, 2);
      rec.pub.players.a.bot = 'normal'; // 這位真人也讓電腦代打
      rec = startGame(rec, 'a', 3);
      for (let guard = 0; rec.pub.status === 'playing'; guard++) {
        assert.ok(guard < 3000, '一直沒有結束');
        const id = rec.pub.turn!;
        rec = partyBotStep(rec, id, rec.pub.players[id].bot!, 4 + guard);
        storable(rec.pub, 'pub');
        storable(rec.priv, 'priv');
      }
      storable(historyEntryFor(rec, 'a', { vs: 'friend' }), 'entry');
    }
  }
});
