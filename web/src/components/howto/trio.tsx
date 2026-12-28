/** 三重奏：翻牌、問最小最大、數字的關聯圖 */
import { useState } from 'react';
import { TRIO_LUCKY, trioWins, type TrioSettings } from '@planehunt/shared';
import { TrioCard, trioColor } from '../trio/TrioCard';
import { Say, Switch, Tool, Tools, useLater, useRestart, type Tone } from './kit';

type Spot = { v: number; who: '桌上' | '小明' | '你' };
/** 小明和你的手牌只能亮最邊邊的兩張，所以這裡只放兩端 */
const SPOTS: Spot[] = [
  ...[5, 9, 2, 5, 11, 9].map((v): Spot => ({ v, who: '桌上' })),
  { v: 2, who: '小明' },
  { v: 11, who: '小明' },
  { v: 5, who: '你' },
  { v: 9, who: '你' },
];

function Flip({ onRestart }: { onRestart(): void }) {
  const [open, setOpen] = useState<number[]>([]);
  const [state, setState] = useState<'play' | 'miss' | 'won'>('play');
  const later = useLater();
  const target = open.length ? SPOTS[open[0]].v : null;
  const flip = (i: number) => {
    if (state !== 'play' || open.includes(i)) return;
    const next = [...open, i];
    setOpen(next);
    if (target !== null && SPOTS[i].v !== target) {
      setState('miss');
      later(() => {
        setOpen([]);
        setState('play');
      }, 1500);
    } else if (next.length === 3) setState('won');
  };
  const say: [Tone, string] =
    state === 'won'
      ? ['good', `三張 ${target}，收下！`]
      : state === 'miss'
        ? ['bad', '不一樣，全部蓋回去換下一位。記住剛剛看過的！']
        : target === null
          ? ['info', '翻桌上的牌，或請小明亮出最小、最大']
          : ['info', `一樣就繼續，再找一張 ${target}`];
  const card = (i: number, back?: string) => {
    const mine = SPOTS[i].who === '你';
    return (
      <button key={i} type="button" className={`lesson-card${open.includes(i) ? ' is-on' : ''}`} disabled={state !== 'play' || open.includes(i)} onClick={() => flip(i)} aria-label={`${SPOTS[i].who}${back ?? `第 ${i + 1} 張`}`}>
        <TrioCard v={mine || open.includes(i) ? SPOTS[i].v : null} back={back} />
      </button>
    );
  };
  return (
    <>
      <div className="lesson-trio">
        <div>
          <span className="lesson-tag">小明</span>
          <span className="lesson-hand">
            {card(6, '最小')}
            <small>5 張</small>
            {card(7, '最大')}
          </span>
        </div>
        <div>
          <span className="lesson-tag">你</span>
          <span className="lesson-hand">
            {card(8, '最小')}
            <TrioCard v={6} className="is-middle" />
            <TrioCard v={8} className="is-middle" />
            {card(9, '最大')}
          </span>
        </div>
        <div className="lesson-table">{[0, 1, 2, 3, 4, 5].map((i) => card(i))}</div>
      </div>
      <Say tone={say[0]}>{say[1]}</Say>
      <Tools>
        <Tool onClick={onRestart} disabled={state !== 'won'}>
          再玩一次
        </Tool>
      </Tools>
    </>
  );
}

export function TrioFlip() {
  const [key, restart] = useRestart();
  return <Flip key={key} onRestart={restart} />;
}

const HAND = [2, 4, 7, 8, 12];

export function TrioAsk() {
  const [low, setLow] = useState(0);
  const [high, setHigh] = useState(0);
  const [peek, setPeek] = useState(false);
  const [last, setLast] = useState('');
  const full = low + high >= HAND.length;
  return (
    <>
      <div className="lesson-ask">
        <span className="lesson-tag">小明的手牌</span>
        <span className="lesson-hand">
          {HAND.map((v, i) => {
            const up = i < low || i >= HAND.length - high;
            return (
              <span key={v} className={`lesson-card${up ? ' is-on' : ''}`}>
                <TrioCard v={up || peek ? v : null} />
              </span>
            );
          })}
        </span>
        <span className="lesson-order">小 → 大</span>
      </div>
      <Tools>
        <Tool
          main
          disabled={full}
          onClick={() => {
            setLast(low ? `第 ${low + 1} 小的是 ${HAND[low]}：再問一次就是下一張` : `最小的是 ${HAND[0]}`);
            setLow(low + 1);
          }}
        >
          問最小
        </Tool>
        <Tool
          main
          disabled={full}
          onClick={() => {
            const v = HAND[HAND.length - 1 - high];
            setLast(high ? `第 ${high + 1} 大的是 ${v}：再問一次就是下一張` : `最大的是 ${v}`);
            setHigh(high + 1);
          }}
        >
          問最大
        </Tool>
        <Tool onClick={() => setPeek(!peek)}>{peek ? '蓋回去' : '偷看'}</Tool>
      </Tools>
      <Say>{last || '手牌一定由小到大排好，只能請他亮最邊邊的'}</Say>
      <Tools>
        <Tool
          disabled={!low && !high}
          onClick={() => {
            setLow(0);
            setHigh(0);
            setLast('');
          }}
        >
          重來
        </Tool>
      </Tools>
    </>
  );
}

/** 有關聯的數字連在一起（加起來是 7，或相差 7），剛好排成三串；7 自己一個 */
const CHAINS = [
  [6, 1, 8],
  [9, 2, 5, 12],
  [10, 3, 4, 11],
];

export function TrioGoal() {
  const [rule, setRule] = useState<TrioSettings['rule']>('simple');
  const [won, setWon] = useState<number[]>([]);
  const win = trioWins(won, rule);
  const toggle = (v: number) => setWon(won.includes(v) ? won.filter((x) => x !== v) : win ? won : [...won, v]);
  const chip = (v: number) => (
    <button key={v} type="button" className={`lesson-chip${won.includes(v) ? ' is-on' : ''}`} style={{ '--tc': trioColor(v) } as React.CSSProperties} aria-pressed={won.includes(v)} onClick={() => toggle(v)}>
      {v}
    </button>
  );
  return (
    <>
      <Switch
        label="規則"
        options={[
          ['simple', '簡單規則'],
          ['spicy', '進階規則'],
        ]}
        value={rule}
        onChange={(r) => {
          setRule(r);
          setWon([]);
        }}
      />
      <div className={`lesson-chains is-${rule}`}>
        {CHAINS.map((chain) => (
          <div key={chain[0]} className="lesson-chain">
            {chain.map((v, i) => [
              i > 0 && <span key={`l${v}`} className={`lesson-link${won.includes(v) && won.includes(chain[i - 1]) ? ' is-on' : ''}`} />,
              chip(v),
            ])}
          </div>
        ))}
        <div className="lesson-chain">{chip(TRIO_LUCKY)}</div>
      </div>
      <Say tone={win ? 'good' : 'info'}>
        {win
          ? won.includes(TRIO_LUCKY)
            ? '一組 7 就直接贏！'
            : rule === 'simple'
              ? '三組，贏了！'
              : '這兩組有關聯，贏了！'
          : won.length
            ? rule === 'simple'
              ? `收下 ${won.length} 組，還差 ${3 - won.length} 組`
              : '再收一組用線連著的'
            : rule === 'simple'
              ? '點數字，當作你收下的。收三組看看'
              : '用線連著的才算有關聯：加起來是 7，或相差 7'}
      </Say>
    </>
  );
}
