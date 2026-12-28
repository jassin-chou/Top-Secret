/**
 * 達文西密碼：2～4 個人。開局先決定要拿幾張黑的、幾張白的；
 * 輪到你就從牌堆拿一張，再點別人蓋著的牌猜數字。猜中可以繼續或停手，猜錯就把新牌攤開。
 * 要按的按鈕都在下面那一塊，手機上固定在畫面底部。
 */
import { useEffect, useState } from 'react';
import {
  DASH,
  dvAlive,
  dvHandSize,
  dvLabel,
  dvSlots,
  dvValues,
  isDash,
  othersOf,
  tileColor,
  tileValue,
  type DavinciSettings,
  type DavinciState,
  type DvEvent,
  type GameDoc,
  type PartyMove,
  type PrivateDoc,
} from '@planehunt/shared';
import { SeatAvatar } from '../components/avatar/Avatar';
import { DvTile, SlotPicker, tileName } from '../components/davinci/Tile';
import { RoomHead } from '../components/room/RoomHead';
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

const LEAVE = '確定離開？你的牌會全部攤開';

/** 送出一個動作；送出中不能再按 */
function usePlay(act: Act) {
  const [busy, setBusy] = useState(false);
  const play = async (move: PartyMove) => {
    setBusy(true);
    const ok = await act('play', { move });
    setBusy(false);
    return ok;
  };
  return { busy, play };
}

// ---- 開局：選顏色、放「－」 ----

export function DavinciSetup({ game, me, uid, act, onLeave, roomLabel }: Props) {
  const n = dvHandSize(game.playerIds.length);
  const [black, setBlack] = useState(Math.ceil(n / 2));
  const { busy, play } = usePlay(act);
  const cards = (me?.cards ?? []) as number[];
  const ready = !!game.players[uid]?.ready;
  const waiting = othersOf(game, uid).filter((id) => !game.players[id].ready && !game.players[id].left);

  // 拿到「－」：一張一張決定放哪裡
  const dashes = cards.filter(isDash);
  const [placed, setPlaced] = useState<number[] | null>(null);
  const row = placed ?? cards.filter((t) => !isDash(t));
  const todo = dashes.filter((t) => !row.includes(t));

  return (
    <section className="placement dv-setup">
      <RoomHead game={game} ids={game.playerIds} title="達文西密碼" leaveWarning="確定離開？" roomLabel={roomLabel} onLeave={onLeave} />
      <div className="code-form">
        {ready ? (
          <>
            <p className="dv-setup-title">你的牌</p>
            <Row tiles={cards.map((t) => ({ c: tileColor(t), v: tileValue(t) }))} />
            <p className="waiting-status">
              <span className="pulse" aria-hidden="true" />等{waiting.map((id) => shortName(game.players[id].name)).join('、')}選牌
            </p>
          </>
        ) : !cards.length ? (
          <>
            <p className="dv-setup-title">先拿 {n} 張牌，黑的要幾張？</p>
            <div className="chips dv-counts">
              {Array.from({ length: n + 1 }, (_, i) => (
                <label key={i} className={`chip-option${black === i ? ' is-on' : ''}`}>
                  <input type="radio" name="dv-black" checked={black === i} onChange={() => setBlack(i)} />
                  {i}
                </label>
              ))}
            </div>
            <Row tiles={Array.from({ length: n }, (_, i) => ({ c: i < black ? 0 : 1, v: null }))} />
            <button type="button" className="btn btn--big" disabled={busy} onClick={() => void play({ do: 'take', black })}>
              拿 {black} 黑 {n - black} 白
            </button>
          </>
        ) : todo.length ? (
          <>
            <p className="dv-setup-title">拿到「－」了！要放在哪裡？</p>
            <SlotPicker row={row} tile={todo[0]} onPick={(at) => setPlaced([...row.slice(0, at), todo[0], ...row.slice(at)])} />
            <p className="hint">點 + 選位置。放好之後不能再換，別人也不知道哪張是「－」。</p>
          </>
        ) : (
          <>
            <p className="dv-setup-title">這樣放可以嗎？</p>
            <Row tiles={row.map((t) => ({ c: tileColor(t), v: tileValue(t) }))} />
            <div className="btn-row">
              <button type="button" className="btn" disabled={busy} onClick={() => void play({ do: 'arrange', row })}>
                就這樣
              </button>
              <button type="button" className="btn btn--quiet" onClick={() => setPlaced(null)}>
                重放
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function Row({ tiles }: { tiles: Array<{ c: 0 | 1; v: number | null }> }) {
  return (
    <div className="dv-row">
      {tiles.map((x, i) => (
        <DvTile key={i} c={x.c} v={x.v} />
      ))}
    </div>
  );
}

// ---- 對戰 ----

export function DavinciGame({ game, me, uid, act, botAct, onLeave, roomLabel }: Props) {
  const settings = game.settings as DavinciSettings; // Room 只會在達文西密碼時用這個畫面
  const state = game.davinci!;
  const finished = game.status === 'finished';
  const myTurn = game.status === 'playing' && game.turn === uid;
  const { busy, play } = usePlay(act);
  useBotDriver(game, uid, botAct);

  /** 正在猜哪一張（牌的代號） */
  const [target, setTarget] = useState<number | null>(null);
  /** 按了停手，正在選新牌要放哪裡 */
  const [stopping, setStopping] = useState(false);
  useEffect(() => {
    setTarget(null);
    setStopping(false);
  }, [game.turn, state.log.length]);

  const guessing = myTurn && state.phase === 'guess' && !stopping;
  const opening = myTurn && state.phase === 'open';
  const cards = (me?.cards ?? []) as number[];
  const nameOf = (id: string) => (id === uid ? '你' : inlineName(game.players[id]?.name ?? '對手'));

  const { kind, status, detail, event } = describe(game, uid, nameOf);
  const result = useResultModal(game);
  const last = state.log.findLast((e) => e.t === 'guess') ?? null;

  return (
    <section className="battle dv-battle">
      <RoomHead game={game} ids={game.playerIds} title="達文西密碼" leaveWarning={LEAVE} roomLabel={roomLabel} onLeave={onLeave} />
      <TurnBanner
        kind={kind}
        status={status}
        detail={detail}
        event={event}
        eventKey={state.log.length}
        action={<PokeButton game={game} uid={uid} act={act} inline />}
      />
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
      <ResultModal
        game={game}
        uid={uid}
        act={act}
        onLeave={onLeave}
        reason={finished ? resultReason(game, uid) : ''}
        closeLabel="看牌"
        open={result.open}
        onClose={result.close}
      />

      <div className="dv-stage">
        <ul className="dv-others">
          {othersOf(game, uid).map((id) => (
            <li key={id} className={`dv-seat${game.turn === id ? ' is-turn' : ''}${dvAlive(game, id) || finished ? '' : ' is-out'}`}>
              <SeatHead game={game} id={id} />
              <div className="dv-row">
                {state.rows[id].map((x, i) => (
                  <button
                    key={x.k}
                    type="button"
                    className={`dv-pick${target === x.k ? ' is-target' : ''}${last?.k === x.k ? (last.ok ? ' is-hit' : ' is-miss') : ''}`}
                    disabled={!guessing || busy || x.v !== null}
                    onClick={() => setTarget(target === x.k ? null : x.k)}
                    aria-pressed={target === x.k}
                    aria-label={`${nameOf(id)}的第 ${i + 1} 張，${tileName(x.c, x.v)}${x.v === null ? '，蓋著' : ''}`}
                  >
                    <DvTile c={x.c} v={x.v} />
                  </button>
                ))}
                {game.turn === id && state.drawn && <DvTile c={state.drawn.c} v={null} className="is-new" />}
              </div>
            </li>
          ))}
        </ul>

        {/* 自己的牌和要按的按鈕在同一塊，黏在畫面底部 */}
        <div className={`dv-mine${myTurn ? ' is-turn' : ''}`}>
          <SeatHead game={game} id={uid} me />
          <div className="dv-row">
            {state.rows[uid].map((x, i) => {
              // 牌和公開資料可能差一瞬間才到，數量對不上時先當作蓋著
              const v = cards.length === state.rows[uid].length ? tileValue(cards[i]) : x.v;
              return (
                <button
                  key={x.k}
                  type="button"
                  className={`dv-pick${last?.k === x.k ? (last.ok ? ' is-hit' : ' is-miss') : ''}${opening && x.v === null ? ' is-choice' : ''}`}
                  disabled={!opening || busy || x.v !== null}
                  onClick={() => void play({ do: 'open', k: x.k })}
                  aria-label={`${tileName(x.c, v)}${x.v === null ? '' : '，已經攤開'}`}
                >
                  <DvTile c={x.c} v={v} open={x.v !== null} />
                </button>
              );
            })}
            {typeof me?.drawn === 'number' && <DvTile c={tileColor(me.drawn)} v={tileValue(me.drawn)} className="is-new" />}
          </div>
          {myTurn && (
            <ActionPanel
              game={game}
              uid={uid}
              state={state}
              settings={settings}
              cards={cards}
              drawn={me?.drawn ?? null}
              target={target}
              stopping={stopping}
              busy={busy}
              play={play}
              onCancel={() => {
                setTarget(null);
                setStopping(false);
              }}
              onStop={() => {
                const slots = typeof me?.drawn === 'number' ? dvSlots(cards, me.drawn) : [];
                if (slots.length > 1) setStopping(true);
                else void play({ do: 'stop' });
              }}
              nameOf={nameOf}
            />
          )}
        </div>
      </div>
    </section>
  );
}

function SeatHead({ game, id, me }: { game: GameDoc; id: string; me?: boolean }) {
  const row = game.davinci!.rows[id];
  const left = row.filter((x) => x.v === null).length;
  const gone = game.players[id]?.left;
  return (
    <p className="dv-seat-head">
      {!me && <SeatAvatar game={game} id={id} />}
      <span className="dv-seat-name">{me ? '你的牌' : shortName(game.players[id]?.name ?? '對手')}</span>
      {game.status === 'playing' && <span className="dv-left">{gone ? '離開了' : left ? `還蓋著 ${left} 張` : '出局'}</span>}
      {me && <Pile state={game.davinci!} />}
    </p>
  );
}

function Pile({ state: { pile } }: { state: DavinciState }) {
  return (
    <span className="dv-pile" aria-label={`牌堆剩黑 ${pile.b} 張、白 ${pile.w} 張`}>
      牌堆
      <span className="dv-pile-count is-black">{pile.b}</span>
      <span className="dv-pile-count is-white">{pile.w}</span>
    </span>
  );
}

/** 輪到自己時要按的東西 */
function ActionPanel({
  game,
  uid,
  state,
  settings,
  cards,
  drawn,
  target,
  stopping,
  busy,
  play,
  onCancel,
  onStop,
  nameOf,
}: {
  game: GameDoc;
  uid: string;
  state: DavinciState;
  settings: DavinciSettings;
  cards: number[];
  drawn: number | null;
  target: number | null;
  stopping: boolean;
  busy: boolean;
  play(move: PartyMove): Promise<boolean>;
  onCancel(): void;
  onStop(): void;
  nameOf(id: string): string;
}) {
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => setPick(null), [target]);

  if (state.phase === 'draw') {
    return (
      <div className="dv-panel">
        <p>先拿一張牌</p>
        <div className="dv-draw">
          {([0, 1] as const).map((c) => {
            const left = c ? state.pile.w : state.pile.b;
            return (
              <button key={c} type="button" className="btn btn--quiet dv-draw-btn" disabled={busy || !left} onClick={() => void play({ do: 'draw', c })}>
                <DvTile c={c} v={null} />
                拿{c ? '白' : '黑'}色
                <small>剩 {left}</small>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (drawn !== null && (state.phase === 'place' || stopping)) {
    return (
      <div className="dv-panel">
        <p>
          {stopping ? '停手' : '猜錯了'}，新拿的 {dvLabel(tileValue(drawn))} 要放在哪裡？
        </p>
        <SlotPicker row={cards} tile={drawn} disabled={busy} onPick={(at) => void play(stopping ? { do: 'stop', at } : { do: 'place', at })} />
        {stopping && (
          <button type="button" className="btn btn--quiet btn--small" onClick={onCancel}>
            先不停手
          </button>
        )}
      </div>
    );
  }

  if (state.phase === 'open') {
    return (
      <div className="dv-panel">
        <p>猜錯了，牌堆也空了：點一張自己的牌攤開</p>
      </div>
    );
  }

  const owner = target === null ? null : othersOf(game, uid).find((id) => state.rows[id].some((x) => x.k === target));
  if (!owner) {
    return (
      <div className="dv-panel">
        <p>{state.hits ? `猜中 ${state.hits} 張了！再點一張繼續猜，或是停手` : '點一張別人蓋著的牌'}</p>
        {state.hits > 0 && (
          <button type="button" className="btn" disabled={busy} onClick={onStop}>
            停手{drawn !== null ? '，新牌蓋著收起來' : ''}
          </button>
        )}
      </div>
    );
  }

  const at = state.rows[owner].findIndex((x) => x.k === target);
  const { c } = state.rows[owner][at];
  // 自己手上的、已經攤開的不可能；猜錯過的劃掉
  const seen = new Set([...cards, ...(drawn === null ? [] : [drawn])].filter((t) => tileColor(t) === c).map(tileValue));
  for (const x of Object.values(state.rows).flat()) if (x.c === c && x.v !== null) seen.add(x.v);
  const wrong = new Set(state.log.flatMap((e) => (e.t === 'guess' && e.k === target && !e.ok ? [e.v] : [])));
  return (
    <div className="dv-panel">
      <p>
        {nameOf(owner)}的第 {at + 1} 張（{tileName(c)}）是幾？
      </p>
      <div className="dv-pad">
        {dvValues(settings).map((v) => (
          <button
            key={v}
            type="button"
            className={`dv-key${pick === v ? ' is-on' : ''}${wrong.has(v) ? ' is-wrong' : ''}`}
            disabled={busy || seen.has(v) || wrong.has(v)}
            onClick={() => setPick(v)}
            aria-pressed={pick === v}
            aria-label={v === DASH ? '「－」' : String(v)}
          >
            {dvLabel(v)}
          </button>
        ))}
      </div>
      <div className="dv-panel-actions">
        <button type="button" className="btn btn--quiet" onClick={onCancel}>
          換一張
        </button>
        <button type="button" className="btn" disabled={busy || pick === null} onClick={() => void play({ do: 'guess', to: owner, k: target!, v: pick! })}>
          {pick === null ? '選一個數字' : `猜是 ${dvLabel(pick)}`}
        </button>
      </div>
    </div>
  );
}

function describe(game: GameDoc, uid: string, nameOf: (id: string) => string) {
  const state = game.davinci!;
  let kind: TurnKind;
  let status: string;
  const now = nameOf(game.turn ?? '');
  if (game.status === 'finished') {
    const won = game.winner === uid;
    kind = won ? 'win' : 'lose';
    status = won ? '你贏了！' : `${nameOf(game.winner ?? '')}贏了`;
  } else if (game.turn === uid) {
    kind = 'mine';
    status = { draw: '輪到你拿牌', guess: '輪到你猜', place: '選新牌的位置', open: '攤開自己的一張' }[state.phase];
  } else {
    kind = 'theirs';
    status = dvAlive(game, uid) ? `輪到${now}` : `你出局了，輪到${now}`;
  }
  const last = state.log.findLast((e) => e.t !== 'draw' && !(e.t === 'place' && e.open));
  return { kind, status, detail: last ? eventWords(last, nameOf) : '', event: guessEvent(last, uid) };
}

/** 自己猜中、或自己的牌被猜中，要特別標出來 */
function guessEvent(e: DvEvent | undefined, uid: string): TurnEvent {
  if (e?.t !== 'guess' || !e.ok) return null;
  return e.by === uid ? 'good' : e.to === uid ? 'bad' : null;
}

export function eventWords(e: DvEvent, nameOf: (id: string) => string): string {
  if (e.t === 'guess') return `${nameOf(e.by)}猜${nameOf(e.to)}的牌是 ${dvLabel(e.v)}，${e.ok ? '猜中了' : '沒中'}`;
  if (e.t === 'place') return `${nameOf(e.by)}${e.open ? '把新牌攤開' : '停手了'}`;
  if (e.t === 'open') return `${nameOf(e.by)}攤開自己的一張`;
  return e.t === 'leave' ? `${nameOf(e.by)}離開了` : `${nameOf(e.by)}拿了一張${e.c ? '白' : '黑'}色的牌`;
}

function resultReason(game: GameDoc, uid: string): string {
  const won = game.winner === uid;
  if (game.endReason === 'forfeit') return won ? '其他人都離開了，這局算你贏。' : '這局提早結束了。';
  return won ? '其他人的牌都被猜光了，只剩你還有秘密。' : `${game.players[game.winner ?? '']?.name ?? '對手'}的牌撐到最後。`;
}
