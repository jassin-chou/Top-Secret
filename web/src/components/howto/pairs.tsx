/** 對對碰：翻兩張、怎樣算一對、誰會贏 */
import { useMemo, useState } from 'react';
import { pairKind, pairsLeader, type GameDoc } from '@planehunt/shared';
import { MiniPair, PairCard, type PairLook } from '../pairs/PairCard';
import { Say, Switch, Tool, Tools, useLater, useRestart, type Tone } from './kit';

const FRUIT_LOOK: PairLook = { face: 'fruit', mono: false, back: 'teal' };
/** 四對：蘋果、櫻桃、葡萄、檸檬 */
const DECK = [0, 1, 4, 5, 6, 7, 16, 17];

function Flip({ onRestart }: { onRestart(): void }) {
  const deck = useMemo(() => [...DECK].sort(() => Math.random() - 0.5), []);
  const [open, setOpen] = useState<number[]>([]);
  const [won, setWon] = useState<number[]>([]);
  const [last, setLast] = useState<'hit' | 'miss' | null>(null);
  const later = useLater();
  const done = won.length === deck.length;
  const flip = (i: number) => {
    if (open.length > 1) return;
    if (!open.length) {
      setOpen([i]);
      setLast(null);
      return;
    }
    const pair = [open[0], i];
    setOpen(pair);
    const ok = pairKind(deck[open[0]]) === pairKind(deck[i]);
    setLast(ok ? 'hit' : 'miss');
    later(
      () => {
        if (ok) setWon((w) => [...w, ...pair]);
        setOpen([]);
      },
      ok ? 700 : 1400,
    );
  };
  const say: [Tone, string] = done
    ? ['good', '全部收完了！']
    : last === 'hit'
      ? ['good', '一樣，收下！可以再翻一次']
      : last === 'miss'
        ? ['bad', '不一樣，蓋回去換下一位。記住位置！']
        : open.length
          ? ['info', '再翻一張，找一樣的']
          : ['info', '點兩張牌翻開'];
  return (
    <>
      <div className="lesson-pairs">
        {deck.map((v, i) =>
          won.includes(i) ? (
            <span key={i} className="pr-gone" />
          ) : (
            <PairCard
              key={i}
              look={FRUIT_LOOK}
              v={open.includes(i) ? v : undefined}
              className={open.includes(i) ? (last === 'miss' ? 'is-miss' : 'is-open') : ''}
              disabled={open.length > 1 || open.includes(i)}
              onClick={() => flip(i)}
              label={`第 ${i + 1} 張牌`}
            />
          ),
        )}
      </div>
      <Say tone={say[0]}>{say[1]}</Say>
      <Tools>
        <Tool onClick={onRestart} disabled={!done}>
          再玩一次
        </Tool>
      </Tools>
    </>
  );
}

export function PairsFlipping() {
  const [key, restart] = useRestart();
  return <Flip key={key} onRestart={restart} />;
}

type Kind = 'fruit' | 'shadow' | 'poker' | 'idiom';
const ROWS: Record<Kind, { look: PairLook; cards: number[]; ok: string; bad: string }> = {
  fruit: { look: FRUIT_LOOK, cards: [0, 8, 1, 4], ok: '圖案一樣，就是一對', bad: '圖案不一樣' },
  // 蘋果和鳳梨，影子和圖案各一張
  shadow: { look: { ...FRUIT_LOOK, match: 'shadow' }, cards: [0, 19, 1, 18], ok: '圖案和影子是同一個，就是一對', bad: '不是同一個的影子' },
  // 紅心 7、黑桃 7、方塊 7、紅心 8
  poker: { look: { ...FRUIT_LOOK, face: 'poker' }, cards: [12, 38, 13, 14], ok: '同數字、同顏色，就是一對', bad: '要同數字，而且同樣是紅色或黑色' },
  // 畫蛇、守株、添足、待兔
  idiom: { look: { ...FRUIT_LOOK, face: 'idiom' }, cards: [0, 2, 1, 3], ok: '湊成一句，就是一對', bad: '湊不起來' },
};

/** 點兩張，看算不算一對 */
export function PairsMatch() {
  const [kind, setKind] = useState<Kind>('fruit');
  const [pick, setPick] = useState<number[]>([]);
  const { look, cards, ok, bad } = ROWS[kind];
  const pair = pick.length === 2 ? pairKind(cards[pick[0]]) === pairKind(cards[pick[1]]) : null;
  return (
    <>
      <Switch
        label="牌面"
        options={[
          ['fruit', '圖案'],
          ['shadow', '影子'],
          ['poker', '撲克牌'],
          ['idiom', '題庫'],
        ]}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setPick([]);
        }}
      />
      <div className="lesson-pairs lesson-pairs--row">
        {cards.map((v, i) => (
          <button
            key={v}
            type="button"
            className={`lesson-pick${pick.includes(i) ? (pair === false ? ' is-bad' : ' is-on') : ''}`}
            aria-pressed={pick.includes(i)}
            aria-label={`第 ${i + 1} 張牌`}
            onClick={() => setPick(pick.length === 2 ? [i] : pick.includes(i) ? [] : [...pick, i])}
          >
            <MiniPair v={v} look={look} />
          </button>
        ))}
      </div>
      <Say tone={pair === null ? 'info' : pair ? 'good' : 'bad'}>{pair === null ? '點你覺得是一對的兩張' : pair ? ok : bad}</Say>
    </>
  );
}

const WHO = ['你', '小明', '小華'];

/** 一開始每人一對（照輪流的順序收的），一樣多就看誰先收到 */
const EVEN = [0, 1, 2];

/** 點誰，誰就收下一對；看現在誰領先 */
export function PairsLead() {
  const [log, setLog] = useState<number[]>(EVEN);
  const won: Record<string, number[]> = { 0: [], 1: [], 2: [] };
  log.forEach((p, n) => won[p].push(n));
  const game = {
    playerIds: ['0', '1', '2'],
    players: { 0: { left: false }, 1: { left: false }, 2: { left: false } },
    pairs: { won, turns: log.map((p) => ({ by: String(p), ok: true, open: [] })) },
  } as unknown as GameDoc;
  const lead = Number(pairsLeader(game));
  const most = won[lead].length;
  const tied = [0, 1, 2].filter((p) => won[p].length === most).length > 1;
  return (
    <>
      <span className="lesson-tag">點一個人，讓他再收下一對</span>
      <div className="lesson-lead">
        {WHO.map((name, p) => (
          <button key={name} type="button" className={lead === p ? 'is-on' : ''} disabled={won[p].length >= 6} onClick={() => setLog([...log, p])} aria-label={`${name}收下一對，現在 ${won[p].length} 對`}>
            <span className="lesson-stack">
              {won[p].map((n) => (
                <MiniPair key={n} v={(n % 18) * 2} look={FRUIT_LOOK} />
              ))}
            </span>
            <b>{won[p].length} 對</b>
            <span>{name}</span>
          </button>
        ))}
      </div>
      <Say tone={tied ? 'info' : 'good'}>
        {tied ? `一樣是 ${most} 對，先收到的${WHO[lead]}領先` : `${WHO[lead]}收最多，領先`}
      </Say>
      <Tools>
        <Tool onClick={() => setLog(EVEN)} disabled={log.length === EVEN.length}>
          重來
        </Tool>
      </Tools>
    </>
  );
}
