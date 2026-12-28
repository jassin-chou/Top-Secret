/** 跳棋：用真的棋盤和走法規則，點棋子看能去哪裡 */
import { useState } from 'react';
import { cellIndex, hopCount, homeCells, legalMoves, pegOccupancy, reachedTarget, targetCells } from '@planehunt/shared';
import { CHECKER_COLORS, CheckersBoard } from '../CheckersBoard';
import { Say, Switch, Tool, Tools, useRestart } from './kit';

const at = (q: number, r: number) => cellIndex(q, r);

interface Setup {
  mine: number[];
  theirs: number[];
  superJump: boolean;
  /** 一開始就選好哪一顆 */
  pick?: number;
}

/** 選棋子、走棋 */
function useMoves({ mine: start, theirs, superJump, pick = undefined }: Setup) {
  const [mine, setMine] = useState(start);
  const [selected, setSelected] = useState<number | null>(pick ?? null);
  const [path, setPath] = useState<number[] | null>(null);
  const occ = pegOccupancy([mine, theirs]);
  const moves = selected === null ? new Map<number, number[]>() : legalMoves(occ, selected, { superJump, seat: 0 });
  const onCell = (c: number) => {
    const route = moves.get(c);
    if (route) {
      setMine(mine.map((x) => (x === selected ? c : x)));
      setPath(route);
      setSelected(null);
    } else setSelected(mine.includes(c) && c !== selected ? c : null);
  };
  return { mine, occ, selected, path, targets: [...moves.keys()], onCell };
}

/** zoom：只看棋盤中間，洞比較大、比較好點 */
function Field({ m, theirs, pieces = 10, zoom = false, label }: { m: ReturnType<typeof useMoves>; theirs: number[]; pieces?: number; zoom?: boolean; label: string }) {
  return (
    <div className={`lesson-ck${zoom ? ' lesson-ck--zoom' : ''}`}>
      <CheckersBoard
        players={[
          { seat: 0, color: CHECKER_COLORS[0], cells: m.mine },
          { seat: 3, color: CHECKER_COLORS[1], cells: theirs },
        ]}
        viewSeat={0}
        pieces={pieces}
        selectable={m.mine}
        selected={m.selected}
        targets={m.targets}
        lastPath={m.path}
        lastColor={CHECKER_COLORS[0]}
        onCell={m.onCell}
        label={label}
      />
    </div>
  );
}

const HOP_MINE = [...homeCells(0, 10).slice(2), at(1, 0), at(0, 3)];
const HOP_THEIRS = [...homeCells(3, 10).slice(0, -2), at(0, 2), at(2, -2)];

function Hops({ onRestart }: { onRestart(): void }) {
  const m = useMoves({ mine: HOP_MINE, theirs: HOP_THEIRS, superJump: false, pick: at(0, 3) });
  const hops = m.path ? hopCount(m.path) : 0;
  return (
    <>
      <Field m={m} theirs={HOP_THEIRS} label="點藍色棋子，再點亮起來的洞" />
      <Say tone={hops > 1 ? 'good' : 'info'}>
        {m.path
          ? hops > 1
            ? `一步連跳 ${hops} 次！自己的、別人的棋子都能跳`
            : hops
              ? '跳過一顆。還能跳的話可以一路跳下去'
              : '往旁邊走了一步'
          : m.selected === null
            ? '點一顆藍色棋子'
            : '亮起來的洞都能去，試試最遠的'}
      </Say>
      <Tools>
        <Tool onClick={onRestart} disabled={!m.path}>
          再走一次
        </Tool>
      </Tools>
    </>
  );
}

export function CheckersHops() {
  const [key, restart] = useRestart();
  return <Hops key={key} onRestart={restart} />;
}

const SUPER = { mine: [at(-1, 2)], theirs: [at(1, -1), at(-2, 2), at(-1, 0)], pick: at(-1, 2) };

function SuperField({ superJump }: { superJump: boolean }) {
  const m = useMoves({ ...SUPER, superJump });
  const jumps = m.targets.length;
  return (
    <>
      <Field m={m} theirs={SUPER.theirs} zoom label="比較兩種跳法能去的洞" />
      <Say tone={superJump ? 'good' : 'info'}>
        {m.path ? '走過去了。切換上面的跳法再試一次' : m.selected === null ? '點藍色棋子' : superJump ? `隔著空位也能跳：能去 ${jumps} 個洞` : `只能跳過旁邊那顆：能去 ${jumps} 個洞`}
      </Say>
    </>
  );
}

export function CheckersSuper() {
  const [mode, setMode] = useState<'normal' | 'super'>('normal');
  return (
    <>
      <Switch
        label="跳法"
        options={[
          ['normal', '一般跳'],
          ['super', '超級跳'],
        ]}
        value={mode}
        onChange={setMode}
      />
      <SuperField key={mode} superJump={mode === 'super'} />
    </>
  );
}

const GOAL = targetCells(0, 6);
/** 差最後一顆：停在終點外面的一格 */
const LAST = (() => {
  const missing = GOAL[GOAL.length - 1];
  const five = GOAL.filter((c) => c !== missing);
  const free = [...legalMoves(pegOccupancy([five, []]), missing, { superJump: false, seat: 0 }).entries()].find(([c, p]) => !GOAL.includes(c) && p.length === 2);
  return { five, out: free?.[0] ?? at(0, 0) };
})();
const GOAL_THEIRS = homeCells(0, 6).slice(0, 3);

function Finish({ onRestart }: { onRestart(): void }) {
  const m = useMoves({ mine: [...LAST.five, LAST.out], theirs: GOAL_THEIRS, superJump: false, pick: LAST.out });
  const won = reachedTarget(m.occ, m.mine, 0, 6);
  return (
    <>
      <Field m={m} theirs={GOAL_THEIRS} pieces={6} label="把最後一顆送進對面角落" />
      <Say tone={won ? 'good' : 'info'}>{won ? '全部到對面角落，你贏了！' : m.path ? '還差一點，再走一步' : '你的目標是正對面的角落，剩最後一顆'}</Say>
      <Tools>
        <Tool onClick={onRestart} disabled={!m.path}>
          再試一次
        </Tool>
      </Tools>
    </>
  );
}

export function CheckersGoal() {
  const [key, restart] = useRestart();
  return <Finish key={key} onRestart={restart} />;
}
