/**
 * 三重奏：2～6 個人。輪到你就一張一張翻：桌上的牌，或請某個人亮出最小、最大的一張。
 * 三張一樣就收下；翻到不一樣就換人。剛翻完的牌會留在畫面上，等下一個人開始翻才蓋回去。
 * 每一回合都記在中間那一排，可以一步一步往回看。
 */
import { useEffect, useState, type CSSProperties } from 'react';
import {
  TABLE,
  TRIO_LUCKY,
  canReveal,
  othersOf,
  roundsOf,
  shownFrom,
  trioAt,
  trioLinks,
  type GameDoc,
  type PrivateDoc,
  type TrioReveal,
  type TrioSettings,
  type TrioState,
} from '@planehunt/shared';
import { SeatAvatar } from '../components/avatar/Avatar';
import { RoomHead } from '../components/room/RoomHead';
import { Trail, TrailMark, useLookback } from '../components/trail/Trail';
import { TrioCard, TrioNum, TrioWon } from '../components/trio/TrioCard';
import { TurnBanner, inlineName, shortName, type TurnEvent, type TurnKind } from '../components/TurnBanner';
import { RematchActions, ResultModal, useResultModal } from '../components/ResultModal';
import { PokeButton } from '../components/chat';
import { useBotDriver } from '../lib/useBotDriver';
import type { Act } from './Room';

interface Props {
  game: GameDoc;
  me: PrivateDoc | null;
  uid: string;
  act: Act;
  botAct(action: string, body?: object): Promise<unknown>;
  onLeave(): void;
  roomLabel: string;
}

export const trioGoal = (rule: TrioSettings['rule']) => (rule === 'simple' ? '先收下三組，或一組 7' : '先收下兩組有關聯的，或一組 7');

export function TrioGame({ game, me, uid, act, botAct, onLeave, roomLabel }: Props) {
  const { rule } = game.settings as TrioSettings; // Room 只會在三重奏時用這個畫面
  const state = game.trio!;
  const playing = game.status === 'playing';
  const finished = game.status === 'finished';
  const myTurn = playing && game.turn === uid;
  const nameOf = (id: string) => (id === uid ? '你' : inlineName(game.players[id]?.name ?? '對手'));
  useBotDriver(game, uid, botAct);

  // 上一個人剛翻完：停一下再讓你點，免得還沒看清楚就誤點
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (!state.turns.length) return;
    setSettling(true);
    const t = setTimeout(() => setSettling(false), 700);
    return () => clearTimeout(t);
  }, [state.turns.length]);
  const [busy, setBusy] = useState(false);
  const { at, go } = useLookback(state.turns.length, finished);
  const canFlip = myTurn && !busy && !settling && at === null;
  const flip = async (from: string, i: number) => {
    if (!canFlip || !canReveal(state, from, i)) return;
    setBusy(true);
    await act('play', { move: { do: 'flip', from, i } });
    setBusy(false);
  };

  const cards = ((finished ? state.final?.hands[uid] : me?.cards) ?? []) as number[];

  // 畫面上攤開的牌：這回合翻的；還沒開始翻就是上一回合的
  const prev = state.turns.at(-1) ?? null;
  const fresh = state.open.length > 0;
  const shown = fresh ? state.open : (prev?.open ?? []);
  const taken = !fresh && !!prev?.ok;
  const live = { game, cards, tray: shown, trayState: taken ? 'ok' : fresh || !prev ? 'now' : 'miss', mark: { shown: taken ? [] : shown, old: !fresh } } as const;

  // 往回看：牌、張數都換成那一回合的樣子
  const view = at === null ? live : lookAt(game, at, uid, cards);

  const { kind, status, detail, event } = at === null ? describeTurn(game, uid, nameOf) : describePast(game, at, nameOf);
  const result = useResultModal(game);
  const reason = finished ? resultReason(game, uid) : '';

  return (
    <section className="battle tr-battle">
      <RoomHead game={game} ids={game.playerIds} title="三重奏" leaveWarning="確定離開？這局會判你輸" roomLabel={roomLabel} onLeave={onLeave} />
      <div className="tr-top">
        <TurnBanner
          kind={kind}
          status={status}
          detail={detail}
          event={event}
          eventKey={at ?? state.turns.length}
          action={at === null && <PokeButton game={game} uid={uid} act={act} inline />}
        />
        <Tray shown={view.tray} state={view.trayState} rule={rule} />
      </div>
      {finished && !result.open && (
        <RematchActions
          game={game}
          uid={uid}
          act={act}
          onLeave={onLeave}
          extra={
            <button type="button" className="btn btn--outline" onClick={result.reopen}>
              看結果
            </button>
          }
        />
      )}
      <ResultModal game={game} uid={uid} act={act} onLeave={onLeave} reason={reason} closeLabel="看牌" open={result.open} onClose={result.close} />

      <Trail
        game={game}
        uid={uid}
        steps={state.turns.map((t) => ({ by: t.by, big: t.ok, what: <Flips open={t.open} ok={t.ok} />, words: flipWords(t.by, t.open, t.ok, nameOf) }))}
        now={fresh && game.turn ? { by: game.turn, what: <Flips open={state.open} />, words: `${nameOf(game.turn)}翻出 ${state.open.map((r) => r.v).join('、')}` } : null}
        at={at}
        go={go}
      />

      <div className={`tr-stage${canFlip ? ' is-my-turn' : ''}${at === null ? '' : ' is-past'}`}>
        <ul className={`tr-others tr-others--${othersOf(game, uid).length}`}>
          {othersOf(game, uid).map((id) => (
            <Seat key={id} id={id} game={view.game} state={view.game.trio!} mark={view.mark} rule={rule} canFlip={canFlip} onFlip={(i) => void flip(id, i)} />
          ))}
        </ul>

        <TableCards state={view.game.trio!} mark={view.mark} rule={rule} canFlip={canFlip} onFlip={(i) => void flip(TABLE, i)} />

        <MyHand
          cards={view.cards}
          won={view.game.trio!.won[uid] ?? []}
          mark={view.mark}
          uid={uid}
          rule={rule}
          canFlip={canFlip}
          onFlip={(i) => void flip(uid, i)}
        />
        <p className="hint tr-goal">{trioGoal(rule)}</p>
      </div>
    </section>
  );
}

/** 往回看第 at 回合：那時候的牌、輪到誰、翻了哪三張 */
function lookAt(game: GameDoc, at: number, uid: string, mine: number[]) {
  const turn = game.trio!.turns[at];
  const { state, cards } = trioAt(game.trio!, at, uid, mine);
  return { game: { ...game, turn: turn.by, trio: state }, cards, tray: turn.open, trayState: turn.ok ? 'ok' : 'miss', mark: { shown: turn.open, old: false } } as const;
}

/** 那一排裡的一格：翻了哪幾張、有沒有湊成 */
function Flips({ open, ok }: { open: TrioReveal[]; ok?: boolean }) {
  return (
    <>
      {open.map((r, n) => (
        <TrioNum key={n} v={r.v} />
      ))}
      {ok !== undefined && <TrailMark ok={ok} />}
    </>
  );
}

interface Mark {
  shown: TrioReveal[];
  /** 上一回合留下來的，不是這回合翻的 */
  old: boolean;
}

/** 這一回合的三個位置 */
function Tray({ shown, state, rule }: { shown: TrioReveal[]; state: 'now' | 'ok' | 'miss'; rule: TrioSettings['rule'] }) {
  return (
    <ol className={`tr-tray is-${state}`} aria-label={state === 'now' ? '這回合翻開的牌' : '上一回合翻開的牌'}>
      {[0, 1, 2].map((n) => (
        <li key={n}>{shown[n] ? <TrioCard v={shown[n].v} rule={rule} /> : <span className="tr-card is-empty" />}</li>
      ))}
    </ol>
  );
}

/** 對手：左邊是最小的一張、右邊是最大的一張，都可以點 */
function Seat({
  id,
  game,
  state,
  mark,
  rule,
  canFlip,
  onFlip,
}: {
  id: string;
  game: GameDoc;
  state: TrioState;
  mark: Mark;
  rule: TrioSettings['rule'];
  canFlip: boolean;
  onFlip(i: number): void;
}) {
  const left = !!game.players[id]?.left;
  const rest = state.final?.hands[id];
  const name = shortName(game.players[id]?.name ?? '對手');
  const end = (i: 0 | 1) => {
    const mine = mark.shown.filter((r) => r.from === id && r.i === i);
    const last = mine.at(-1);
    const word = i ? '最大' : '最小';
    return (
      <button
        type="button"
        className={`tr-end${last ? (mark.old ? ' is-old' : ' is-open') : ''}`}
        disabled={!canFlip || !canReveal(state, id, i)}
        onClick={() => onFlip(i)}
        aria-label={`請${name}亮出${word}的一張${last ? `（剛剛亮出 ${last.v}）` : ''}`}
      >
        {state.hands[id] > 0 && <TrioCard v={last?.v} rule={rule} back={word} />}
      </button>
    );
  };
  return (
    <li className={`tr-seat${game.turn === id ? ' is-turn' : ''}${left ? ' is-left' : ''}`}>
      <p className="tr-seat-head">
        <SeatAvatar game={game} id={id} />
        <span className="tr-seat-name">{name}</span>
        {rest && <TrioWon won={state.won[id] ?? []} />}
      </p>
      {rest ? (
        <p className="tr-rest">
          {rest.map((v, n) => (
            <TrioCard key={n} v={v} className="tr-card--mini" />
          ))}
        </p>
      ) : (
        <div className="tr-seat-hand">
          {end(0)}
          <span className="tr-count">
            <span>
              <b>{state.hands[id]}</b> 張
            </span>
            {left && <small>已離開</small>}
            <TrioWon won={state.won[id] ?? []} />
          </span>
          {end(1)}
        </div>
      )}
    </li>
  );
}

function TableCards({
  state,
  mark,
  rule,
  canFlip,
  onFlip,
}: {
  state: TrioState;
  mark: Mark;
  rule: TrioSettings['rule'];
  canFlip: boolean;
  onFlip(i: number): void;
}) {
  // 六張以內排一列，再多就排兩列
  const n = state.table.length;
  const cols = { '--cols': n > 6 ? Math.ceil(n / 2) : n, '--all': n } as CSSProperties;
  return (
    <div className="tr-table" style={cols} role="group" aria-label="桌上的牌">
      {state.table.map((on, i) => {
        const r = mark.shown.find((x) => x.from === TABLE && x.i === i);
        const v = r?.v ?? state.final?.table[i];
        return (
          <button
            key={i}
            type="button"
            className={`tr-spot${r ? (mark.old ? ' is-old' : ' is-open') : ''}${on ? '' : ' is-gone'}`}
            disabled={!canFlip || !canReveal(state, TABLE, i)}
            onClick={() => onFlip(i)}
            aria-label={on ? `桌上第 ${i + 1} 張${r ? `：${r.v}` : ''}` : `桌上第 ${i + 1} 張已經被收走`}
          >
            {on && <TrioCard v={v} rule={rule} />}
          </button>
        );
      })}
    </div>
  );
}

/** 自己的手牌：由小到大，只有最左和最右那張可以亮 */
function MyHand({
  cards = [],
  won,
  mark,
  uid,
  rule,
  canFlip,
  onFlip,
}: {
  cards?: number[];
  won: number[];
  mark: Mark;
  uid: string;
  rule: TrioSettings['rule'];
  canFlip: boolean;
  onFlip(i: number): void;
}) {
  const [low, high] = shownFrom(mark.shown, uid);
  // 上一回合亮過的已經收回來了，可以亮的還是最邊邊那張
  const [skipLow, skipHigh] = mark.old ? [0, 0] : [low, high];
  return (
    <div className="tr-mine">
      <p className="tr-mine-head">
        你的牌
        <TrioWon won={won} />
      </p>
      <div className="tr-hand">
        {cards.map((v, n) => {
          const up = n < low || n >= cards.length - high;
          const end = n === skipLow ? 0 : n === cards.length - 1 - skipHigh ? 1 : null;
          return (
            <button
              key={n}
              type="button"
              className={`tr-mycard${up ? (mark.old ? ' is-old' : ' is-open') : ''}${end !== null && canFlip ? ' is-end' : ''}`}
              disabled={!canFlip || end === null || skipLow + skipHigh >= cards.length}
              onClick={() => end !== null && onFlip(end)}
              aria-label={`${v}${end === null ? '' : end ? '，亮出自己最大的' : '，亮出自己最小的'}`}
            >
              <TrioCard v={v} rule={rule} />
            </button>
          );
        })}
        {!cards.length && <span className="muted">手牌都收完了，還是可以翻別人的</span>}
      </div>
    </div>
  );
}

function describeTurn(game: GameDoc, uid: string, nameOf: (id: string) => string) {
  const state = game.trio!;
  const n = state.open.length;
  let kind: TurnKind;
  let status: string;
  if (game.status === 'finished') {
    const won = game.winner === uid;
    kind = won ? 'win' : 'lose';
    status = won ? '你贏了！' : `${nameOf(game.winner ?? '')}贏了`;
  } else if (game.turn === uid) {
    kind = 'mine';
    status = n ? `再找一張 ${state.open[0].v}` : '輪到你翻牌';
  } else {
    kind = 'theirs';
    status = n ? `${nameOf(game.turn ?? '')}在找 ${state.open[0].v}` : `輪到${nameOf(game.turn ?? '')}`;
  }
  const prev = state.turns.at(-1);
  let detail = '';
  let event: TurnEvent = null;
  if (n) detail = `已經翻出 ${n} 張`;
  else if (prev?.ok) {
    detail = `${nameOf(prev.by)}收下三張 ${prev.open[0].v}`;
    event = prev.by === uid ? 'good' : 'bad';
  } else if (prev) detail = `${nameOf(prev.by)}翻出 ${prev.open.map((r) => r.v).join('、')}，沒湊成`;
  return { kind, status, detail, event };
}

const flipWords = (by: string, open: TrioReveal[], ok: boolean, nameOf: (id: string) => string) =>
  `${nameOf(by)}翻出 ${open.map((r) => r.v).join('、')}，${ok ? '收下了' : '沒湊成'}`;

/** 往回看時的說明：每張牌是從哪裡翻的 */
function describePast(game: GameDoc, at: number, nameOf: (id: string) => string) {
  const { turns } = game.trio!;
  const { by, open, ok } = turns[at];
  const round = roundsOf(turns.map((t) => t.by), game)[at];
  const from = (r: TrioReveal) => (r.from === TABLE ? '桌上' : `${r.from === by ? '自己' : nameOf(r.from)}最${r.i ? '大' : '小'}`);
  const detail = `${open.map((r) => `${from(r)}的 ${r.v}`).join('、')}，${ok ? '收下了' : '沒湊成'}`.trim();
  return { kind: 'past' as TurnKind, status: `第 ${round} 輪：${nameOf(by).trim()}`, detail, event: null };
}

function resultReason(game: GameDoc, uid: string): string {
  const won = game.winner === uid;
  const who = won ? '你' : (game.players[game.winner ?? '']?.name ?? '對手');
  if (game.endReason === 'forfeit') return won ? '其他人都離開了，這局算你贏。' : '你離開了這局。';
  const got = game.trio?.won[game.winner ?? ''] ?? [];
  if (got.includes(TRIO_LUCKY)) return `${who}湊齊了三張 7，直接獲勝。`;
  if ((game.settings as TrioSettings).rule === 'simple') return `${who}先收下三組：${got.join('、')}。`;
  const pair = got.find((v) => trioLinks(v).some((w) => got.includes(w)))!;
  const mate = got.find((w) => trioLinks(pair).includes(w))!;
  return `${who}收下了有關聯的 ${pair} 和 ${mate}（${pair + mate === TRIO_LUCKY ? '加起來是 7' : '相差 7'}）。`;
}
