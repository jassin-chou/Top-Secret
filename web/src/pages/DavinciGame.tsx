/**
 * 達文西密碼：2～4 個人。開局先決定要拿幾張黑的、幾張白的；
 * 輪到你就從牌堆拿一張，再點別人蓋著的牌猜數字。猜中可以繼續或停手，猜錯就把新牌攤開。
 * 要按的按鈕都在下面那一塊，手機上固定在畫面底部。
 * 每一回合都記在中間那一排，可以一步一步往回看。
 */
import { useEffect, useState } from 'react';
import {
  DASH,
  dvAlive,
  dvAt,
  dvHandSize,
  dvLabel,
  dvSlots,
  dvTurns,
  dvValues,
  isDash,
  othersOf,
  roundsOf,
  tileColor,
  tileValue,
  type DavinciSettings,
  type DavinciState,
  type DvEvent,
  type DvTurn,
  type GameDoc,
  type PartyMove,
  type PrivateDoc,
} from '@planehunt/shared';
import { SeatAvatar } from '../components/avatar/Avatar';
import { DvTile, SlotPicker, tileName } from '../components/davinci/Tile';
import { Trail, TrailMark, useLookback } from '../components/trail/Trail';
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

  // 一回合一回合的紀錄；還沒做完的那一回合不能往回看，畫面上就是現在
  const turns = dvTurns(state.log);
  const now = !finished && turns.at(-1)?.by === game.turn ? turns.at(-1)! : null;
  const done = now ? turns.slice(0, -1) : turns;
  const { at, go } = useLookback(done.length, finished);
  const past = at === null ? null : done[at];
  const view = past ? { ...game, turn: past.by, davinci: dvAt(state, past.end) } : game;
  const { rows } = view.davinci!;
  const colors = new Map(Object.values(state.rows).flatMap((row) => row.map((x) => [x.k, x.c] as const)));

  const guessing = !past && myTurn && state.phase === 'guess' && !stopping;
  const opening = !past && myTurn && state.phase === 'open';
  const cards = (me?.cards ?? []) as number[];
  // 牌和公開資料可能差一瞬間才到，數量對不上時先當作蓋著
  const known = new Map(cards.length === state.rows[uid].length ? state.rows[uid].map((x, i) => [x.k, tileValue(cards[i])]) : []);
  const nameOf = (id: string) => (id === uid ? '你' : inlineName(game.players[id]?.name ?? '對手'));

  const { kind, status, detail, event } = past ? describePast(game, done, at!, nameOf) : describe(game, uid, nameOf);
  const result = useResultModal(game);
  /** 要在牌上標出來的猜測：現在只標最後一次，往回看就標那一回合的每一次 */
  const guesses = new Map<number, Guess>();
  if (past) for (const e of past.events) if (e.t === 'guess') guesses.set(e.k, e);
  const last = past ? null : state.log.findLast((e): e is Guess => e.t === 'guess');
  if (last) guesses.set(last.k, last);
  const newest = past?.events.find((e) => e.t === 'draw')?.k;

  return (
    <section className="battle dv-battle">
      <RoomHead game={game} ids={game.playerIds} title="達文西密碼" leaveWarning={LEAVE} roomLabel={roomLabel} onLeave={onLeave} />
      <TurnBanner
        kind={kind}
        status={status}
        detail={detail}
        event={event}
        eventKey={at ?? state.log.length}
        action={!past && <PokeButton game={game} uid={uid} act={act} inline />}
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

      <Trail
        game={game}
        uid={uid}
        steps={done.map((t) => trailStep(t, colors, uid, nameOf))}
        now={now && trailStep(now, colors, uid, nameOf)}
        at={at}
        go={go}
      />

      <div className={`dv-stage${past ? ' is-past' : ''}`}>
        <ul className="dv-others">
          {othersOf(game, uid).map((id) => (
            <li key={id} className={`dv-seat${view.turn === id ? ' is-turn' : ''}${dvAlive(view, id) || (finished && !past) ? '' : ' is-out'}`}>
              <SeatHead game={view} id={id} />
              <div className="dv-row">
                {rows[id].map((x, i) => (
                  <button
                    key={x.k}
                    type="button"
                    className={`dv-pick${target === x.k ? ' is-target' : ''}${guessClass(guesses.get(x.k))}`}
                    disabled={!guessing || busy || x.v !== null}
                    onClick={() => setTarget(target === x.k ? null : x.k)}
                    aria-pressed={target === x.k}
                    aria-label={`${nameOf(id)}的第 ${i + 1} 張，${tileName(x.c, x.v)}${x.v === null ? '，蓋著' : ''}`}
                  >
                    <DvTile c={x.c} v={x.v} className={x.k === newest ? 'is-new' : ''} />
                    <GuessTag guess={guesses.get(x.k)} />
                  </button>
                ))}
                {!past && game.turn === id && state.drawn && <DvTile c={state.drawn.c} v={null} className="is-new" />}
              </div>
            </li>
          ))}
        </ul>

        {/* 自己的牌和要按的按鈕在同一塊，黏在畫面底部 */}
        <div className={`dv-mine${view.status === 'playing' && view.turn === uid ? ' is-turn' : ''}`}>
          <SeatHead game={view} id={uid} me />
          <div className="dv-row">
            {rows[uid].map((x) => {
              const v = known.get(x.k) ?? x.v;
              return (
                <button
                  key={x.k}
                  type="button"
                  className={`dv-pick${guessClass(guesses.get(x.k))}${opening && x.v === null ? ' is-choice' : ''}`}
                  disabled={!opening || busy || x.v !== null}
                  onClick={() => void play({ do: 'open', k: x.k })}
                  aria-label={`${tileName(x.c, v)}${x.v === null ? '' : '，已經攤開'}`}
                >
                  <DvTile c={x.c} v={v} open={x.v !== null} className={x.k === newest ? 'is-new' : ''} />
                  <GuessTag guess={guesses.get(x.k)} />
                </button>
              );
            })}
            {!past && typeof me?.drawn === 'number' && <DvTile c={tileColor(me.drawn)} v={tileValue(me.drawn)} className="is-new" />}
          </div>
          {myTurn && !past && (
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

type Guess = Extract<DvEvent, { t: 'guess' }>;

const guessClass = (e?: Guess) => (e ? (e.ok ? ' is-hit' : ' is-miss') : '');

/** 猜錯時，在牌的角落標出不是幾 */
function GuessTag({ guess }: { guess?: Guess }) {
  if (!guess || guess.ok) return null;
  return (
    <span className="dv-tag" aria-label={`剛剛猜 ${dvLabel(guess.v)}，沒中`}>
      ≠{dvLabel(guess.v)}
    </span>
  );
}

/** 那一排裡的一格：猜了誰的牌、猜幾、中不中 */
const MANY = 3;

function trailStep(turn: DvTurn, colors: Map<number, 0 | 1>, uid: string, nameOf: (id: string) => string) {
  const guesses = turn.events.filter((e): e is Guess => e.t === 'guess');
  const left = turn.events.some((e) => e.t === 'leave' && e.by === turn.by);
  const hits = guesses.filter((e) => e.ok);
  // 一口氣猜中很多張：只寫幾張，免得一格太長；點進去看每一張
  const many = guesses.length > MANY && hits.length > 1;
  const shown = many ? guesses.filter((e) => !e.ok) : guesses;
  return {
    by: turn.by,
    words: `${nameOf(turn.by)}${turnWords(turn, nameOf)}`,
    what: (
      <>
        {many && (
          <span className={`trail-guess${hits.some((e) => e.to === uid) ? ' is-mine' : ''}`}>
            猜中 {hits.length} 張{hits.some((e) => e.to === uid) && '，有你的'}
          </span>
        )}
        {shown.map((e, n) => (
          <span key={n} className={`trail-guess${e.to === uid ? ' is-mine' : ''}`}>
            {n > 0 && shown[n - 1].to === e.to ? '' : e.to === uid ? '你' : nameOf(e.to).trim()}
            <b className={colors.get(e.k) ? 'is-white' : 'is-black'}>{dvLabel(e.v)}</b>
            <TrailMark ok={e.ok} />
          </span>
        ))}
        {!guesses.length && <span className="trail-guess">{left ? '離開了' : '拿牌'}</span>}
      </>
    ),
  };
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

/** 往回看時的說明：那一回合從頭到尾做了什麼 */
function describePast(game: GameDoc, turns: DvTurn[], at: number, nameOf: (id: string) => string) {
  const turn = turns[at];
  const round = roundsOf(turns.map((t) => t.by), game)[at];
  return { kind: 'past' as TurnKind, status: `第 ${round} 輪：${nameOf(turn.by).trim()}`, detail: turnWords(turn, nameOf).trim(), event: null };
}

/** 連續猜中同一個人的牌寫成一句：「猜中電腦 A 的 3、5」 */
function turnWords(turn: DvTurn, nameOf: (id: string) => string): string {
  const parts: string[] = [];
  turn.events.forEach((e, i) => {
    const prev = turn.events[i - 1];
    if (e.t === 'draw') parts.push(`拿${e.c ? '白' : '黑'}牌`);
    else if (e.t === 'guess' && e.ok && prev?.t === 'guess' && prev.to === e.to) parts[parts.length - 1] += `、${dvLabel(e.v)}`;
    else if (e.t === 'guess') parts.push(e.ok ? `猜中${nameOf(e.to)}的 ${dvLabel(e.v)}` : `猜${nameOf(e.to)}的牌是 ${dvLabel(e.v)}，沒中`);
    else if (e.t === 'place') parts.push(e.open ? '新牌攤開' : '停手');
    else if (e.t === 'open') parts.push('攤開自己的一張');
    else parts.push(`${e.by === turn.by ? '' : nameOf(e.by)}離開了`);
  });
  return parts.join('；');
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
