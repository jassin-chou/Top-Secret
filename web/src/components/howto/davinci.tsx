/** 達文西密碼：排牌、推理的機率圖、一回合的流程圖 */
import { useState } from 'react';
import { DASH, dvLabel, dvRowOdds, dvSlots, tileColor, tileValue, type DvTile as Tile } from '@planehunt/shared';
import { DvTile, SlotPicker, tileName } from '../davinci/Tile';
import { Say, Tool, Tools, pickOne, type Tone } from './kit';

const B = (v: number) => v * 2;
const W = (v: number) => v * 2 + 1;
const FIRST = [B(3), W(7)];

export function DavinciSort() {
  const [row, setRow] = useState(FIRST);
  const [fresh, setFresh] = useState<number | null>(null);
  const [dash, setDash] = useState(false);
  const put = (t: number, at: number) => {
    setRow([...row.slice(0, at), t, ...row.slice(at)]);
    setFresh(t);
    setDash(false);
  };
  const draw = () => {
    // 剛開始先拿黑白各一張一樣的數字，看得出誰在左邊
    const t = row.length === 2 ? W(3) : pickOne(Array.from({ length: 24 }, (_, i) => i).filter((x) => !row.includes(x)));
    put(t, dvSlots(row, t)[0]);
  };
  const full = row.length >= 7;
  const twin = fresh !== null && fresh !== B(DASH) && row.includes(fresh % 2 ? fresh - 1 : fresh + 1);
  return (
    <>
      {dash ? (
        <SlotPicker row={row} tile={B(DASH)} onPick={(at) => put(B(DASH), at)} />
      ) : (
        <div className="dv-row lesson-row">
          {row.map((t) => (
            <DvTile key={t} c={tileColor(t)} v={tileValue(t)} className={t === fresh ? 'is-new' : ''} />
          ))}
        </div>
      )}
      <Say>
        {dash
          ? '「－」是萬用牌，點 + 放在任何位置'
          : fresh === null
            ? '你的牌由小到大排好。再拿一張看看'
            : fresh === B(DASH)
              ? '別人看不出來哪張是「－」'
              : twin
                ? `一樣是 ${tileValue(fresh)}：黑的在左邊`
                : `${tileName(tileColor(fresh), tileValue(fresh))}，排在這裡`}
      </Say>
      <Tools>
        <Tool main onClick={draw} disabled={full || dash}>
          拿一張
        </Tool>
        <Tool onClick={() => setDash(true)} disabled={full || dash || row.includes(B(DASH))}>
          拿「－」
        </Tool>
        <Tool
          onClick={() => {
            setRow(FIRST);
            setFresh(null);
            setDash(false);
          }}
          disabled={row.length === 2}
        >
          重來
        </Tool>
      </Tools>
    </>
  );
}

/** 對手的牌：黑 3、白 5、黑 6、白 10；中間兩張蓋著 */
const RIVAL = [B(3), W(5), B(6), W(10)];
const MINE = [W(4), B(8)];

export function DavinciGuess() {
  const [open, setOpen] = useState([true, false, true, false]);
  const [target, setTarget] = useState<number | null>(1);
  const [wrong, setWrong] = useState<Map<number, Set<number>>>(new Map());
  const [last, setLast] = useState<[Tone, string] | null>(null);
  const row: Tile[] = RIVAL.map((t, k) => ({ k, c: tileColor(t), v: open[k] ? tileValue(t) : null }));
  const free = new Set(Array.from({ length: 24 }, (_, t) => t).filter((t) => !MINE.includes(t) && !RIVAL.some((x, i) => open[i] && x === t)));
  const odds = target === null ? null : (dvRowOdds(row, free, wrong).get(target) ?? null);
  const top = odds ? Math.max(...odds) : 0;
  const done = open.every(Boolean);
  const guess = (v: number) => {
    if (target === null) return;
    if (tileValue(RIVAL[target]) === v) {
      const next = open.map((x, i) => x || i === target);
      setOpen(next);
      setLast(['good', next.every(Boolean) ? '全部猜中，他出局了！' : `就是 ${v}，猜中了！再點下一張`]);
      setTarget(next.every(Boolean) ? null : next.indexOf(false));
    } else {
      setWrong(new Map(wrong).set(target, new Set([...(wrong.get(target) ?? []), v])));
      setLast(['bad', `不是 ${v}，機率又變了`]);
    }
  };
  const say: [Tone, string] = last ?? ['info', '夾在 3 和 6 中間的白牌。4 在你手上，所以是 3 或 5'];
  return (
    <>
      <div className="lesson-rows">
        <div>
          <span className="lesson-tag">對手</span>
          <span className="dv-row">
            {row.map((x) => (
              <button key={x.k} type="button" className={`dv-pick${target === x.k ? ' is-target' : ''}`} disabled={x.v !== null} onClick={() => setTarget(x.k)} aria-label={`第 ${x.k + 1} 張，${tileName(x.c, x.v)}`}>
                <DvTile c={x.c} v={x.v} />
              </button>
            ))}
          </span>
        </div>
        <div>
          <span className="lesson-tag">你</span>
          <span className="dv-row">
            {MINE.map((t) => (
              <DvTile key={t} c={tileColor(t)} v={tileValue(t)} />
            ))}
          </span>
        </div>
      </div>
      {odds && <span className="lesson-tag">每個數字的機率（%），點一個來猜</span>}
      {odds && (
        <div className="lesson-bars" role="group" aria-label="每個數字的機率，點一個來猜">
          {odds.slice(0, DASH).map((p, v) => (
            <button key={v} type="button" disabled={p === 0} onClick={() => guess(v)} aria-label={`猜 ${v}，機率 ${Math.round(p * 100)}%`}>
              <small>{p > 0 ? `${Math.round(p * 100)}` : ''}</small>
              <span className="lesson-bar" style={{ height: `${top ? (p / top) * 44 : 0}px` }} />
              <b>{dvLabel(v)}</b>
            </button>
          ))}
        </div>
      )}
      <Say tone={say[0]}>{say[1]}</Say>
      {done && (
        <Tools>
          <Tool
            onClick={() => {
              setOpen([true, false, true, false]);
              setTarget(1);
              setWrong(new Map());
              setLast(null);
            }}
          >
            再來一次
          </Tool>
        </Tools>
      )}
    </>
  );
}

type Node = 'draw' | 'guess' | 'hit' | 'stop' | 'miss';
const NODE_TEXT: Record<Node, [string, string]> = {
  draw: ['拿一張新牌', '只有你看得到數字，別人看得到顏色'],
  guess: ['猜別人一張', '點下面，看猜中和猜錯會怎樣'],
  hit: ['猜中了', '他那張攤開。你可以繼續猜，或停手'],
  stop: ['停手', '新牌蓋著放進你那排，換下一位'],
  miss: ['猜錯了', '新牌要攤開放進你那排，換下一位'],
};
const NEW_TILE = W(6);
const HAND = [B(2), W(5), B(9)];

/** 一回合的流程圖：走到哪一格，那一格就亮起來，下面的牌也跟著變 */
export function DavinciTurn() {
  const [node, setNode] = useState<Node>('draw');
  const [hits, setHits] = useState(0);
  const go = (n: Node) => {
    if (n === 'hit') setHits(hits + 1);
    if (n === 'draw') setHits(0);
    setNode(n);
  };
  const box = (n: Node, cls = '') => (
    <span className={`flow-box flow-box--${n}${node === n ? ' is-on' : ''} ${cls}`} aria-current={node === n ? 'step' : undefined}>
      {NODE_TEXT[n][0]}
      {n === 'hit' && hits > 0 && node === 'hit' && <small>第 {hits} 張</small>}
    </span>
  );
  /** 一條線加箭頭；走過的會亮起來 */
  const line = (d: string, head: string, on: boolean, cls = '') => (
    <g className={on ? `is-on ${cls}` : ''}>
      <path d={d} />
      <path d={head} className="flow-head" />
    </g>
  );
  const over = node === 'stop' || node === 'miss';
  const tiles = over ? [...HAND, NEW_TILE].sort((a, b) => a - b) : HAND;
  return (
    <>
      <div className="flow">
        <svg viewBox="0 0 300 190" preserveAspectRatio="none" aria-hidden="true">
          {line('M150 38V50', 'M150 57l-5-8h10z', node !== 'draw')}
          {line('M118 95C104 104 88 100 81 107', 'M77 114l1-10 8 5z', hits > 0)}
          {line('M182 95C196 104 212 100 219 107', 'M223 114l-9-5 8-5z', node === 'miss', 'is-bad')}
          {line('M22 114C2 84 34 76 76 76', 'M84 76l-8-5v10z', hits > 1 || (hits > 0 && node === 'guess'))}
          {line('M76 152V157', 'M76 164l-5-8h10z', node === 'stop')}
        </svg>
        <span className="flow-loop">繼續</span>
        {box('draw')}
        {box('guess')}
        {box('hit')}
        {box('miss')}
        {box('stop')}
      </div>
      <Say tone={node === 'miss' ? 'bad' : node === 'hit' ? 'good' : 'info'}>{NODE_TEXT[node][1]}</Say>
      <div className="dv-row lesson-row lesson-row--turn" aria-label="你的牌">
        {tiles.map((t) => (
          <DvTile key={t} c={tileColor(t)} v={tileValue(t)} className={over && t === NEW_TILE ? (node === 'miss' ? 'is-exposed' : 'is-new') : ''} />
        ))}
        {!over && node !== 'draw' && <DvTile c={tileColor(NEW_TILE)} v={tileValue(NEW_TILE)} className="is-new" />}
        {over && <span className="lesson-tag">{node === 'miss' ? '6 被大家看到了' : '6 還是秘密'}</span>}
      </div>
      <Tools>
        {node === 'draw' && (
          <Tool main onClick={() => go('guess')}>
            拿牌
          </Tool>
        )}
        {node === 'guess' && (
          <>
            <Tool main onClick={() => go('hit')}>
              假設猜中
            </Tool>
            <Tool main onClick={() => go('miss')}>
              假設猜錯
            </Tool>
          </>
        )}
        {node === 'hit' && (
          <>
            <Tool main onClick={() => go('guess')}>
              繼續猜
            </Tool>
            <Tool main onClick={() => go('stop')}>
              停手
            </Tool>
          </>
        )}
        {over && <Tool onClick={() => go('draw')}>再走一次</Tool>}
      </Tools>
    </>
  );
}
