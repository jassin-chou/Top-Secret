import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLASSIC_SHAPE, DIRS, deduceFoundPlanes, planeCells, validatePlacement, type Plane, type ShotResult } from '../src/index.js';

test('9×9 deduction agrees with every legal three-plane board for a head plus any other shot', () => {
  const board = { mode: 'plane' as const, size: 9, planes: 3, shape: CLASSIC_SHAPE };
  const cell = (i: number) => ({ x: i % 9, y: Math.floor(i / 9) });
  const index = (c: { x: number; y: number }) => 9 * c.y + c.x;

  // 用正式擺放規則獨立列出所有合法棋盤，不使用推理器的候選或剪枝。
  const positions = DIRS.flatMap((dir) => Array.from({ length: 81 }, (_, i) => ({ ...cell(i), dir })))
    .filter((p) => !validatePlacement([p], { ...board, planes: 1 }));
  const boards: { fleet: Plane[]; result: ShotResult[] }[] = [];
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const pair = [positions[i], positions[j]];
      if (validatePlacement(pair, { ...board, planes: 2 })) continue;
      for (let k = j + 1; k < positions.length; k++) {
        const fleet = [...pair, positions[k]];
        if (validatePlacement(fleet, board)) continue;
        const result = Array<ShotResult>(81).fill('miss');
        for (const p of fleet) for (const c of planeCells(p, board.shape)) result[index(c)] = c.part;
        boards.push({ fleet, result });
      }
    }
  }
  assert.equal(boards.length, 44);

  for (const { fleet, result } of boards) {
    for (const p of fleet) {
      for (let i = 0; i < 81; i++) {
        if (index(p) === i) continue;
        const shots = [{ x: p.x, y: p.y, r: 'head' as const }, { ...cell(i), r: result[i] }];
        const possible = boards.filter((b) => shots.every((s) => b.result[index(s)] === s.r));
        const found = deduceFoundPlanes(board, shots);
        assert.equal(found.length, result[i] === 'head' ? 2 : 1);
        for (const { head, options, known, empty } of found) {
          const dirs = new Set(possible.map((b) => b.fleet.find((q) => index(q) === index(head))!.dir));
          assert.deepEqual(new Set(options.map((o) => o.plane.dir)), dirs);
          assert.equal(known?.plane.dir, dirs.size === 1 ? [...dirs][0] : undefined);
          for (const c of empty) assert.ok(possible.every((b) => b.result[index(c)] === 'miss'));
        }
      }
    }
  }
});
