import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyStats, playDay, popularGames, stalePlayDays, type GameMode, type PlayLog } from '../src/index.js';

const NOW = Date.parse('2026-12-28T10:00:00+08:00');
const DAY = 86_400_000;
const player = (games: Partial<Record<GameMode, number>>) => {
  const s = emptyStats();
  for (const [m, n] of Object.entries(games)) s.modes[m as GameMode].games = n;
  return s;
};

test('a day starts at midnight in Taiwan', () => {
  assert.equal(playDay(Date.parse('2026-12-27T15:59:59Z')), '2026-12-27');
  assert.equal(playDay(Date.parse('2026-12-27T16:00:00Z')), '2026-12-28');
});

test('the last seven days are added up, most played first', () => {
  const log: PlayLog = {
    [playDay(NOW)]: { pairs: 6, plane: 2 },
    [playDay(NOW - 6 * DAY)]: { plane: 9, trio: 6 },
    [playDay(NOW - 7 * DAY)]: { ship: 99 },
  };
  assert.deepEqual(popularGames(log, [player({ ab: 500 })], NOW), {
    recent: true,
    games: [
      { mode: 'plane', plays: 11 },
      { mode: 'trio', plays: 6 }, // 跟對對碰一樣多：照選單上的順序
      { mode: 'pairs', plays: 6 },
    ],
  });
});

test('too little recent data: rank by past games instead; nothing at all is an empty list', () => {
  const quiet: PlayLog = { [playDay(NOW)]: { pairs: 1 } };
  assert.deepEqual(popularGames(quiet, [player({ ab: 3, ship: 1 }), player({ ship: 4 })], NOW), {
    recent: false,
    games: [
      { mode: 'ship', plays: 5 },
      { mode: 'ab', plays: 3 },
    ],
  });
  assert.deepEqual(popularGames(quiet, [], NOW).games, [{ mode: 'pairs', plays: 1 }], '沒有以前的紀錄，就算少也用最近的');
  assert.deepEqual(popularGames({}, [], NOW), { recent: true, games: [] });
});

test('days that are cleaned up are never ones still being counted', () => {
  const stale = stalePlayDays(NOW);
  for (let i = 0; i < 8; i++) assert.ok(!stale.includes(playDay(NOW - i * DAY)));
  assert.ok(stale.includes(playDay(NOW - 8 * DAY)) && stale.includes(playDay(NOW - 37 * DAY)));
});
