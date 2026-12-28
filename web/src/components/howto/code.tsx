/** 幾A幾B、珠璣妙算：拿自己的猜測跟密碼比，連線畫出哪一個對到哪一個 */
import { useMemo, useState, type ReactNode } from 'react';
import { PEG_COLORS, abScore } from '@planehunt/shared';
import { KeyPegs, Peg, PegRow } from '../Pegs';
import { Say, Tool, Tools, useRestart, type Tone } from './kit';

interface Kind {
  /** 一共有幾種符號（數字從 0 起算） */
  symbols: number;
  draw(symbol: number): ReactNode;
  name(symbol: number): string;
  score(a: number, b: number, length: number): ReactNode;
  row(code: string): ReactNode;
  /** A（黑釘）、B（白釘）各代表什麼 */
  legend: [string, string];
}

const DIGITS: Kind = {
  symbols: 10,
  draw: (d) => <span className="code-tile">{d}</span>,
  name: String,
  score: (a, b) => (
    <b className="lesson-score">
      {a}A{b}B
    </b>
  ),
  row: (code) => <b className="guess-code">{code}</b>,
  legend: ['A：數字和位置都對', 'B：有這個數字，位置不對'],
};

const PEGS: Kind = {
  symbols: 6,
  draw: (c) => <Peg color={c} size="lg" />,
  name: (c) => PEG_COLORS[c].name,
  score: (a, b, length) => <KeyPegs black={a} white={b} length={length} />,
  row: (code) => <PegRow code={code} length={code.length} size="sm" />,
  legend: ['黑釘：顏色和位置都對', '白釘：有這個顏色，位置不對'],
};

/** 猜的第 i 個對到密碼的第幾個；先配位置對的，剩下的再配 */
function links(secret: string, guess: string): Array<{ from: number; to: number }> {
  const out = [...guess].flatMap((g, i) => (secret[i] === g ? [{ from: i, to: i }] : []));
  const used = new Set(out.map((l) => l.to));
  [...guess].forEach((g, i) => {
    if (secret[i] === g) return;
    const to = [...secret].findIndex((s, j) => s === g && !used.has(j) && secret[j] !== guess[j]);
    if (to < 0) return;
    used.add(to);
    out.push({ from: i, to });
  });
  return out;
}

const COL = 64;

function Compare({ kind, secret, start }: { kind: Kind; secret: string; start: string }) {
  const [guess, setGuess] = useState(start);
  const n = secret.length;
  const { a, b } = abScore(secret, guess);
  /** 換下一個符號；數字不重複，跳過已經用掉的 */
  const next = (i: number) => {
    let v = Number(guess[i]);
    do v = (v + 1) % kind.symbols;
    while (guess.includes(String(v)));
    setGuess(guess.slice(0, i) + v + guess.slice(i + 1));
  };
  const pairs = links(secret, guess);
  return (
    <>
      <div className="lesson-compare">
        <span className="lesson-tag">對方的密碼</span>
        <span className="lesson-cells">{[...secret].map((s, i) => <span key={i}>{kind.draw(Number(s))}</span>)}</span>
        <svg className="lesson-links" viewBox={`0 0 ${n * COL} 44`} aria-hidden="true">
          {pairs.map(({ from, to }) => (
            <g key={from} className={from === to ? 'is-a' : 'is-b'}>
              <line x1={(to + 0.5) * COL} y1={4} x2={(from + 0.5) * COL} y2={40} />
              <circle cx={(to + 0.5) * COL} cy={4} r={3.5} />
              <circle cx={(from + 0.5) * COL} cy={40} r={3.5} />
            </g>
          ))}
        </svg>
        <span className="lesson-tag">你猜的（點一下就換）</span>
        <span className="lesson-cells">
          {[...guess].map((g, i) => {
            const link = pairs.find((l) => l.from === i);
            return (
              <button key={i} type="button" className={`lesson-cell ${link ? (link.to === i ? 'is-a' : 'is-b') : 'is-none'}`} onClick={() => next(i)} aria-label={`第 ${i + 1} 個是 ${kind.name(Number(g))}，點一下換`}>
                {kind.draw(Number(g))}
              </button>
            );
          })}
        </span>
      </div>
      <Say tone={a === n ? 'good' : 'info'}>
        {kind.score(a, b, n)}
        {a === n && '　全對，猜中了！'}
      </Say>
      <ul className="lesson-legend">
        <li className="is-a">{kind.legend[0]}</li>
        <li className="is-b">{kind.legend[1]}</li>
      </ul>
    </>
  );
}

/** 小謎題：密碼藏起來，真的猜猜看 */
function Crack({ kind, length, symbols, onRestart }: { kind: Kind; length: number; symbols: number; onRestart(): void }) {
  const secret = useMemo(() => {
    const pool = Array.from({ length: symbols }, (_, i) => i);
    return Array.from({ length }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]).join('');
  }, [length, symbols]);
  const [guess, setGuess] = useState(() => Array.from({ length }, (_, i) => i).join(''));
  const [tries, setTries] = useState<string[]>([]);
  const done = tries.at(-1) === secret;
  const next = (i: number) => {
    let v = Number(guess[i]);
    do v = (v + 1) % symbols;
    while (guess.includes(String(v)));
    setGuess(guess.slice(0, i) + v + guess.slice(i + 1));
  };
  const say: [Tone, string] = done
    ? ['good', `猜中了！用了 ${tries.length} 次`]
    : tries.includes(guess)
      ? ['info', '點一點，換一組再猜']
      : ['info', `${length} 個都不一樣。點一點換掉，再按「猜」`];
  return (
    <>
      <div className="lesson-crack">
        <span className="lesson-cells">
          {[...guess].map((g, i) => (
            <button key={i} type="button" className="lesson-cell" disabled={done} onClick={() => next(i)} aria-label={`第 ${i + 1} 個是 ${kind.name(Number(g))}，點一下換`}>
              {kind.draw(Number(g))}
            </button>
          ))}
        </span>
        <button type="button" className="btn" disabled={done || tries.includes(guess)} onClick={() => setTries([...tries, guess])}>
          猜
        </button>
      </div>
      <Say tone={say[0]}>{say[1]}</Say>
      <ol className="lesson-tries">
        {tries.slice(-4).map((t) => {
          const { a, b } = abScore(secret, t);
          return (
            <li key={t}>
              {kind.row(t)}
              {kind.score(a, b, length)}
            </li>
          );
        })}
      </ol>
      <Tools>
        <Tool onClick={onRestart} disabled={!tries.length}>
          換一題
        </Tool>
      </Tools>
    </>
  );
}

export const AbCompare = () => <Compare kind={DIGITS} secret="4817" start="4273" />;
export const ColorCompare = () => <Compare kind={PEGS} secret="4205" start="4013" />;

export function AbCrack() {
  const [key, restart] = useRestart();
  return <Crack key={key} kind={DIGITS} length={3} symbols={6} onRestart={restart} />;
}

export function ColorCrack() {
  const [key, restart] = useRestart();
  return <Crack key={key} kind={PEGS} length={3} symbols={5} onRestart={restart} />;
}
