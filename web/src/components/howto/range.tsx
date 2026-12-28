/** 終極密碼：跟電腦輪流喊，看範圍怎麼縮 */
import { useMemo, useState } from 'react';
import { Say, Tool, Tools, pickOne, useLater, useRestart, type Tone } from './kit';

const MAX = 20;

export function RangeCall() {
  const [key, restart] = useRestart();
  return <Round key={key} onRestart={restart} />;
}

function Round({ onRestart }: { onRestart(): void }) {
  const secret = useMemo(() => 1 + Math.floor(Math.random() * MAX), []);
  const [range, setRange] = useState({ lo: 1, hi: MAX });
  const [calls, setCalls] = useState<Array<{ n: number; mine: boolean }>>([]);
  const later = useLater();
  const last = calls.at(-1);
  const boom = last?.n === secret;
  const waiting = !!last?.mine && !boom;

  const call = (n: number, mine: boolean, now: { lo: number; hi: number }) => {
    setCalls((c) => [...c, { n, mine }]);
    if (n === secret) return;
    const next = n < secret ? { lo: n + 1, hi: now.hi } : { lo: now.lo, hi: n - 1 };
    setRange(next);
    if (mine) later(() => call(pickOne(Array.from({ length: next.hi - next.lo + 1 }, (_, i) => next.lo + i)), false, next), 1100);
  };

  const left = `剩 ${range.lo}${range.lo === range.hi ? '' : `～${range.hi}`}`;
  const say: [Tone, string] = !last
    ? ['info', '點一個數字喊看看']
    : boom
      ? last.mine
        ? ['bad', `就是 ${secret}！你喊中了，你輸了`]
        : ['good', `對手喊中 ${secret}，你贏了！`]
      : ['info', `${last.mine ? '你' : '對手'}喊 ${last.n}，沒中，${left}。${last.mine ? '換對手…' : '換你'}`];
  return (
    <>
      <div className="lesson-numbers">
        {Array.from({ length: MAX }, (_, i) => i + 1).map((n) => {
          const hit = calls.find((c) => c.n === n);
          const out = n < range.lo || n > range.hi;
          return (
            <button
              key={n}
              type="button"
              className={`lesson-number${hit ? (hit.mine ? ' is-mine' : ' is-theirs') : ''}${boom && n === secret ? ' is-boom' : ''}${out ? ' is-out' : ''}`}
              disabled={out || waiting || boom}
              onClick={() => call(n, true, range)}
            >
              {n}
            </button>
          );
        })}
      </div>
      <Say tone={say[0]}>{say[1]}</Say>
      <Tools>
        <Tool onClick={onRestart} disabled={!calls.length}>
          再來一局
        </Tool>
      </Tools>
    </>
  );
}

export function RangeMiddle() {
  const [n, setN] = useState(4);
  const left = n - 1;
  const right = MAX - n;
  // 沒中的話，平均會留給對手幾個數字
  const average = Math.round((left * left + right * right) / (MAX - 1));
  return (
    <>
      <div className="lesson-split" role="img" aria-label={`喊 ${n}：左邊剩 ${left} 個，右邊剩 ${right} 個`}>
        <span style={{ flexGrow: left }}>{left > 1 && left}</span>
        <b>{n}</b>
        <span style={{ flexGrow: right }}>{right > 1 && right}</span>
      </div>
      <input className="lesson-slider" type="range" min={1} max={MAX} value={n} onChange={(e) => setN(Number(e.target.value))} aria-label="要喊的數字" />
      <Say tone={average <= 10 ? 'good' : 'info'}>
        喊 {n} 沒中的話，平均留 <b>{average}</b> 個數字給對手
        {average <= 10 ? '，最少！對手最危險' : ''}
      </Say>
      <p className="lesson-note">喊哪個數字，自己踩到的機率都一樣是 1/{MAX}。</p>
    </>
  );
}
