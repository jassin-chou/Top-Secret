/** 五子棋：9 路小棋盤，直接跟電腦下完最後幾手 */
import { useState } from 'react';
import { chooseGomokuMove, fiveFrom, type GomokuRule } from '@planehunt/shared';
import { GomokuBoard } from '../GomokuBoard';
import { Say, Switch, Tool, Tools, useLater, useRestart, type Tone } from './kit';

const N = 9;
const at = (x: number, y: number) => y * N + x;
const START = [at(3, 5), at(3, 3), at(4, 4), at(6, 6), at(5, 3), at(2, 2)]; // 黑白輪流：黑子斜著三顆

function Match({ onRestart }: { onRestart(): void }) {
  const [stones, setStones] = useState(START);
  const [line, setLine] = useState<number[] | null>(null);
  const later = useLater();
  const black = (i: number) => i % 2 === 0;
  const myTurn = stones.length % 2 === 0 && !line;

  const play = (list: number[], c: number) => {
    const next = [...list, c];
    const board = new Uint8Array(N * N);
    next.forEach((s, i) => (board[s] = black(i) ? 1 : 2));
    setStones(next);
    const five = fiveFrom(board, N, c, 'free');
    if (five) return setLine(five);
    if (next.length % 2 && next.length < N * N) later(() => play(next, chooseGomokuMove(board, N, 2, 1, 'easy', 'free')), 700);
  };
  const iWon = line && black(stones.length - 1);
  const say: [Tone, string] = line
    ? iWon
      ? ['good', '五顆連成一線，你贏了！']
      : ['bad', '白子先連成五顆了，再來一次']
    : myTurn
      ? ['info', stones.length === START.length ? '你是黑子，已經斜著三顆。點一個交叉點接下去' : '換你下，兩頭都沒被擋的最厲害']
      : ['info', '換白子…'];
  return (
    <>
      <div className="lesson-gm">
        <GomokuBoard
          size={N}
          stones={stones.map((c, i) => ({ c, black: black(i) }))}
          last={stones.at(-1)}
          winLine={line}
          canPlay={myTurn}
          onPick={(c) => play(stones, c)}
          label="五子棋小棋盤，點交叉點下黑子"
        />
      </div>
      <Say tone={say[0]}>{say[1]}</Say>
      <Tools>
        <Tool onClick={onRestart} disabled={stones.length === START.length}>
          再來一次
        </Tool>
      </Tools>
    </>
  );
}

export function GomokuFive() {
  const [key, restart] = useRestart();
  return <Match key={key} onRestart={restart} />;
}

const SIX = [1, 2, 3, 5, 6].map((x) => at(x, 4));
const GAP = at(4, 4);

export function GomokuRules() {
  const [rule, setRule] = useState<GomokuRule>('free');
  const [placed, setPlaced] = useState(false);
  const black = placed ? [...SIX, GAP] : SIX;
  const board = new Uint8Array(N * N);
  for (const c of black) board[c] = 1;
  const line = placed ? fiveFrom(board, N, GAP, rule) : null;
  return (
    <>
      <Switch
        label="規則"
        options={[
          ['free', '自由規則'],
          ['exact', '標準規則'],
        ]}
        value={rule}
        onChange={setRule}
      />
      <div className="lesson-gm">
        <GomokuBoard
          size={N}
          stones={black.map((c) => ({ c, black: true }))}
          last={placed ? GAP : null}
          winLine={line}
          canPlay={!placed}
          pending={placed ? null : GAP}
          onPick={(c) => c === GAP && setPlaced(true)}
          label="中間補一顆會變成六顆連在一起"
        />
      </div>
      <Say tone={!placed ? 'info' : line ? 'good' : 'bad'}>
        {!placed ? '點中間的空位，會變成六顆' : line ? '自由規則：五顆以上都算贏' : '標準規則：要剛好五顆，六顆不算'}
      </Say>
      <Tools>
        <Tool onClick={() => setPlaced(false)} disabled={!placed}>
          拿起來
        </Tool>
      </Tools>
    </>
  );
}
