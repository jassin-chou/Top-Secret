import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRS,
  medalBook,
  SHAPE_PRESETS,
  applyResult,
  emptyStats,
  headOdds,
  placementConflict,
  planeCells,
  planeReviewStats,
  reviewShots,
  summarizeReview,
  type HistoryEntry,
  type Plane,
  type PlaneSettings,
  type Shot,
} from '../src/index.js';

const mini = SHAPE_PRESETS.find((s) => s.id === 'mini')!;
const classic = SHAPE_PRESETS.find((s) => s.id === 'classic')!;

/** 最笨但一定對的算法：把所有擺法一個一個試，數每格當機頭的比例 */
function bruteForce(settings: PlaneSettings, shots: Shot[]): Float64Array {
  const { size, planes: N, shape } = settings;
  const singles: Plane[] = [];
  for (const dir of DIRS) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) singles.push({ x, y, dir });
  const counts = new Float64Array(size * size);
  let total = 0;
  const pick: Plane[] = [];
  const consistent = () => {
    const at = new Map<number, 'head' | 'body'>();
    for (const p of pick) for (const c of planeCells(p, shape)) at.set(c.y * size + c.x, c.part);
    return shots.every((s) => {
      const part = at.get(s.y * size + s.x);
      return s.r === 'miss' ? !part : s.r === part;
    });
  };
  const go = (start: number) => {
    if (pick.length === N) {
      if (!consistent()) return;
      total++;
      for (const p of pick) {
        const h = planeCells(p, shape)[0];
        if (!shots.some((s) => s.x === h.x && s.y === h.y)) counts[h.y * size + h.x]++;
      }
      return;
    }
    for (let i = start; i < singles.length; i++) {
      const placed = pick.map((plane) => ({ plane, shape }));
      if (placementConflict(settings, placed, { plane: singles[i], shape })) continue;
      pick.push(singles[i]);
      go(i + 1);
      pick.pop();
    }
  };
  go(0);
  return counts.map((c) => c / total);
}

test('review: probabilities match a brute-force count on small boards', () => {
  const cases: Array<[PlaneSettings, Shot[]]> = [
    [{ mode: 'plane', size: 5, planes: 1, shape: mini }, []],
    [{ mode: 'plane', size: 6, planes: 2, shape: mini }, []],
    [
      { mode: 'plane', size: 6, planes: 2, shape: mini },
      [
        { x: 2, y: 2, r: 'body', n: 0 },
        { x: 0, y: 0, r: 'miss', n: 1 },
      ],
    ],
    [
      { mode: 'plane', size: 7, planes: 2, shape: mini },
      [
        { x: 1, y: 1, r: 'head', n: 0 },
        { x: 4, y: 4, r: 'body', n: 1 },
        { x: 5, y: 1, r: 'miss', n: 2 },
      ],
    ],
    [
      { mode: 'plane', size: 7, planes: 3, shape: mini },
      [{ x: 3, y: 3, r: 'miss', n: 0 }],
    ],
  ];
  for (const [settings, shots] of cases) {
    const fast = headOdds(settings, shots);
    assert.equal(fast.exact, true);
    const slow = bruteForce(settings, shots);
    for (let i = 0; i < slow.length; i++) assert.ok(Math.abs(fast.p[i] - slow[i]) < 1e-9, `格子 ${i}：${fast.p[i]} vs ${slow[i]}`);
  }
});

test('review: a certain head shows 100%, misses and shot cells show 0', () => {
  // 5×5、1 架迷你機：迷你機的機頭在上、身體是十字。打中正中間的機身、而且四周都沒打中…
  const settings: PlaneSettings = { mode: 'plane', size: 5, planes: 1, shape: mini };
  // 機身打中 (2,2)，再確認 (1,2)(3,2)(2,3) 也是機身：只剩機頭在 (2,1) 一種可能
  const shots: Shot[] = [
    { x: 2, y: 2, r: 'body', n: 0 },
    { x: 1, y: 2, r: 'body', n: 1 },
    { x: 3, y: 2, r: 'body', n: 2 },
    { x: 2, y: 3, r: 'body', n: 3 },
  ];
  const { p, exact } = headOdds(settings, shots);
  assert.equal(exact, true);
  assert.ok(Math.abs(p[1 * 5 + 2] - 1) < 1e-12, '機頭一定在 C2');
  for (const s of shots) assert.equal(p[s.y * 5 + s.x], 0);

  const all = [...shots, { x: 2, y: 1, r: 'head' as const, n: 4 }];
  const reviews = reviewShots(settings, all);
  assert.equal(reviews.at(-1)!.isBest, true);
  const sum = summarizeReview(reviews);
  assert.equal(sum.sureHeads, 1);
  assert.equal(sum.shots, 5);
});

test('review: summary scores a perfect game at 100 and a bad one lower', () => {
  const settings: PlaneSettings = { mode: 'plane', size: 6, planes: 1, shape: mini };
  // 跟著最高機率打（每次都挑第一個最佳格），直到打中機頭
  const target = planeCells({ x: 3, y: 2, dir: 'up' }, mini);
  const resultAt = (x: number, y: number) => target.find((c) => c.x === x && c.y === y)?.part ?? 'miss';
  const shots: Shot[] = [];
  while (!shots.some((s) => s.r === 'head')) {
    const { p } = headOdds(settings, shots);
    let bestIdx = -1;
    for (let i = 0; i < p.length; i++) if (bestIdx < 0 || p[i] > p[bestIdx]) bestIdx = i;
    const x = bestIdx % 6;
    const y = Math.floor(bestIdx / 6);
    shots.push({ x, y, r: resultAt(x, y), n: shots.length });
  }
  const perfect = summarizeReview(reviewShots(settings, shots));
  assert.equal(perfect.score, 100);
  assert.equal(perfect.bestPicks, perfect.shots);

  // 先打角落（機率是 0 的地方）再打中機頭
  const bad: Shot[] = [
    { x: 0, y: 0, r: 'miss', n: 0 },
    { x: 5, y: 0, r: 'miss', n: 1 },
    { x: 3, y: 2, r: 'head', n: 2 },
  ];
  const s = summarizeReview(reviewShots(settings, bad));
  assert.ok(s.score < 70, `分數 ${s.score}`);
  assert.equal(s.luckiest !== null && s.luckiest < 0.2, true);
});

test('review: big boards stay fast by switching to an estimate', () => {
  const settings: PlaneSettings = { mode: 'plane', size: 12, planes: 5, shape: mini };
  const t = Date.now();
  const odds = headOdds(settings, []);
  assert.ok(Date.now() - t < 1500, '開局要很快算完');
  const sum = odds.p.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 5) < 1e-6, `估算的總和也要等於 5 架：${sum}`);
});

test('review medals: lucky shot, sure heads, sharp reasoning and a perfect review', () => {
  const ids = medalBook().map((m) => m.id);
  for (const id of ['review_lucky', 'review_sure', 'review_sharp', 'review_perfect']) assert.ok(ids.includes(id as never), id);

  let seq = 0;
  const entry = (review: HistoryEntry['review'], over: Partial<HistoryEntry> = {}): HistoryEntry => ({
    id: `R${++seq}-1`,
    mode: 'plane',
    result: 'win',
    endReason: 'cleared',
    vs: 'friend',
    myName: '我',
    oppName: '對手',
    gameId: `R${seq}`,
    round: 1,
    summary: '',
    moves: review?.shots ?? 0,
    pieces: 3,
    finishedAt: Date.UTC(2026, 0, 1, 12),
    review,
    ...over,
  });
  const earned = (e: HistoryEntry) => applyResult(emptyStats(), e, { now: 1 }).earned;

  assert.ok(earned(entry({ score: 50, shots: 12, best: 3, sure: 0, lucky: 0.03 })).includes('review_lucky'));
  assert.ok(!earned(entry({ score: 50, shots: 12, best: 3, sure: 0, lucky: 0.08 })).includes('review_lucky'));
  assert.ok(earned(entry({ score: 50, shots: 12, best: 3, sure: 2 })).includes('review_sure'));
  assert.ok(earned(entry({ score: 86, shots: 9, best: 5, sure: 0 })).includes('review_sharp'));
  assert.ok(!earned(entry({ score: 86, shots: 7, best: 5, sure: 0 })).includes('review_sharp'), '至少 8 砲');
  assert.ok(!earned(entry({ score: 95, shots: 12, best: 12, sure: 0 }, { pieces: 1 })).includes('review_sharp'), '1 架不算');
  assert.ok(earned(entry({ score: 100, shots: 10, best: 10, sure: 0 })).includes('review_perfect'));
  assert.ok(!earned(entry({ score: 98, shots: 12, best: 11, sure: 0 })).includes('review_perfect'));
  // 跟電腦練習不算
  assert.deepEqual(
    earned(entry({ score: 100, shots: 12, best: 12, sure: 3, lucky: 0.01 }, { vs: 'bot' })).filter((m) => m.startsWith('review_')),
    [],
  );
});

test('review: history entries for plane games carry the review summary', () => {
  const settings: PlaneSettings = { mode: 'plane', size: 10, planes: 3, shape: classic };
  const shots: Shot[] = [
    { x: 4, y: 4, r: 'miss', n: 0 },
    { x: 2, y: 1, r: 'head', n: 2 },
  ];
  const stats = planeReviewStats(settings, shots);
  assert.equal(stats.shots, 2);
  assert.ok(stats.score >= 0 && stats.score <= 100);
  assert.ok(typeof stats.lucky === 'number' && stats.lucky < 0.2);
});

test('ab review: counts what is left, rewards good guesses and spots a lucky finish', async () => {
  const { reviewGuesses, summarizeGuessReview, abScore } = await import('../src/index.js');
  const settings = { mode: 'ab' as const, digits: 3, repeat: false };
  const secret = '345';
  const play = (list: string[]) =>
    list.map((g, n) => {
      const r = abScore(secret, g);
      return { g, a: r.a, b: r.b, n };
    });

  // 不重複的第一猜：每一種猜法都一樣好
  const first = reviewGuesses(settings, play(['012']));
  assert.equal(first[0].before, 720);
  assert.equal(first[0].isBest, true);
  assert.equal(first[0].q, 1);

  // 剩下的數量要跟真的去數的一樣
  const rv = reviewGuesses(settings, play(['012', '345']));
  const left = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
    .flatMap((a) => ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].flatMap((b) => ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((c) => a + b + c)))
    .filter((c) => new Set(c).size === 3)
    .filter((c) => {
      const r = abScore(c, '012');
      const t = abScore(secret, '012');
      return r.a === t.a && r.b === t.b;
    }).length;
  assert.equal(rv[0].after, left);
  assert.equal(rv[1].before, left);
  assert.equal(rv[1].after, 0, '猜中了就是 0');
  const sum = summarizeGuessReview(rv, 3);
  assert.equal(sum.guesses, 2);
  assert.equal(sum.solvedFrom, left, '猜中時還剩幾種');

  // 明知不可能還猜：分數比較低
  const silly = reviewGuesses(settings, play(['012', '012', '345']));
  assert.equal(silly[1].consistent, false);
  assert.ok(silly[1].q < 0.2, `重複猜同一組幾乎沒用：${silly[1].q}`);
  assert.ok(summarizeGuessReview(silly, 3).score < summarizeGuessReview(rv, 3).score);
});
