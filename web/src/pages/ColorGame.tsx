/**
 * 珠璣妙算的兩個畫面（跟幾A幾B 同一套流程，只是密碼是顏色）：
 *   ColorSetup   藏好自己的一排珠子
 *   ColorBattle  輪流猜對方的顏色，黑釘 = 顏色和位置都對、白釘 = 顏色對位置不對
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  PEG_COLORS,
  checkCode,
  colorNames,
  opponentOf,
  randomCode,
  type ColorSettings,
  type GameDoc,
  type Guess,
  type PrivateDoc,
} from '@planehunt/shared';
import { ConfirmButton } from '../components/ConfirmButton';
import { useToast } from '../components/Toasts';
import { useSessionState } from '../lib/util';
import { TurnBanner, shortName, type TurnEvent, type TurnKind } from '../components/TurnBanner';
import { RematchActions, ResultModal, useResultModal } from '../components/ResultModal';
import { PokeButton } from '../components/Chat';
import { KeyPegs, Peg, PegPicker, PegRow } from '../components/Pegs';
import type { Act } from './Room';

interface Props {
  game: GameDoc;
  me: PrivateDoc | null;
  uid: string;
  act: Act;
  onLeave(): void;
  roomLabel: string;
}

export function colorRuleText(s: ColorSettings) {
  return `${s.pegs} 顆珠子、${s.colors} 種顏色，${s.repeat ? '顏色可以重複' : '每顆顏色都不一樣'}`;
}

// ---------------------------------------------------------------------------

export function ColorSetup({ game, me, uid, act, onLeave, roomLabel }: Props) {
  const settings = game.settings as ColorSettings; // Room 只會在珠璣妙算時用這個畫面
  const { pegs } = settings;
  const ready = game.players[uid].ready;
  const opp = opponentOf(game, uid);
  const oppInfo = opp ? game.players[opp] : null;
  const [code, setCode] = useState(me?.secret ?? '');
  const touched = useRef(false);
  const [busy, setBusy] = useState(false);

  // Firebase 模式下私密文件可能晚一點才到；上一局的顏色會被帶進來當預設
  useEffect(() => {
    if (!touched.current && me?.secret) setCode(me.secret);
  }, [me]);

  const [valid, err] = checkCode(code, settings);
  const showErr = code.length === pegs && !valid;

  const update = (v: string) => {
    touched.current = true;
    setCode(v);
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!valid) return;
    setBusy(true);
    await act('secret', { secret: valid });
    setBusy(false);
  };

  const cancelReady = async () => {
    setBusy(true);
    await act('unready');
    setBusy(false);
  };

  const oppStatus = !oppInfo ? '等待對手' : oppInfo.ready ? `${oppInfo.name}已經藏好珠子了` : `${oppInfo.name}還在挑顏色`;

  return (
    <section className="placement code-setup color-setup">
      <header className="room-head">
        <div>
          <h1 className="room-title">藏好你的珠子</h1>
          <p className="room-sub">
            <span>第 {game.round} 局</span>
            <span>{roomLabel}</span>
          </p>
        </div>
        <ConfirmButton label="離開房間" confirmLabel="確定離開？對手會直接獲勝" onConfirm={onLeave} />
      </header>

      {!ready ? (
        <form className="code-form color-form" onSubmit={submit}>
          <p className="hint">點下面的顏色，排出 {colorRuleText(settings)}。對手會來猜這一排。</p>
          <PegPicker value={code} length={pegs} colors={settings.colors} onChange={update} />
          <p className={`code-error${showErr ? '' : ' is-hidden'}`} role="status">
            {showErr ? err : ' '}
          </p>
          <div className="btn-row">
            <button type="button" className="btn btn--quiet" onClick={() => update(randomCode(settings))}>
              隨機產生
            </button>
          </div>
          <button type="submit" className="btn btn--wide code-submit" disabled={!valid || busy}>
            {busy ? '送出中…' : code.length < pegs ? `還差 ${pegs - code.length} 顆` : '就用這一排'}
          </button>
        </form>
      ) : (
        <div className="code-form">
          <p className="hint">你藏的珠子</p>
          <PegRow code={me?.secret ?? code} length={pegs} size="lg" />
          <p className="ready-note">{oppInfo?.ready ? '馬上開始！' : '等對手藏好就會自動開始。'}</p>
          <PokeButton game={game} uid={uid} act={act} inline />
          <button type="button" className="btn btn--outline" disabled={busy} onClick={cancelReady}>
            我要換顏色
          </button>
        </div>
      )}

      <p className={`opp-status${oppInfo?.ready ? ' is-ready' : ''}`}>{oppStatus}</p>
    </section>
  );
}

// ---------------------------------------------------------------------------

type Note = 'no' | 'yes';
const NOTE_NEXT: Record<string, Note | undefined> = { none: 'no', no: 'yes', yes: undefined };
const NOTE_LABEL: Record<string, string> = { none: '', no: '確定沒有', yes: '確定有' };

/** 猜過的每一排與黑白釘 */
export function ColorGuessTable({
  guesses,
  pegs,
  label,
  empty,
  highlight,
}: {
  guesses: Guess[];
  pegs: number;
  label: string;
  empty: string;
  highlight?: number;
}) {
  return (
    <div className="guess-table color-guess-table">
      <h3>{label}</h3>
      {guesses.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ol>
          {guesses.map((g, i) => (
            <li key={g.n} className={g.n === highlight ? 'is-fresh' : ''}>
              <span className="guess-no">{i + 1}</span>
              <PegRow code={g.g} length={pegs} size="sm" />
              <KeyPegs black={g.a} white={g.b} length={pegs} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function ColorBattle({ game, me, uid, act, onLeave, roomLabel }: Props) {
  const toast = useToast();
  const settings = game.settings as ColorSettings;
  const { pegs } = settings;
  const opp = opponentOf(game, uid)!;
  const oppName = game.players[opp]?.name ?? '對手';
  const myName = game.players[uid]?.name ?? '你';
  const playing = game.status === 'playing';
  const finished = game.status === 'finished';
  const myTurn = playing && game.turn === uid;

  const myGuesses = game.guesses?.[uid] ?? [];
  const oppGuesses = game.guesses?.[opp] ?? [];
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  // 顏色筆記：只存在自己的分頁
  const [notes, setNotes] = useSessionState<Record<string, Note>>(`planehunt.cnotes.${game.id}.${game.round}`, {});

  const [valid, err] = checkCode(input, settings);
  const repeated = !!valid && myGuesses.some((g) => g.g === valid);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!myTurn || busy) return;
    if (!valid) return toast(err ?? '請選好顏色');
    if (repeated) return toast('這組顏色已經猜過了', 'info');
    setBusy(true);
    const ok = await act('guess', { guess: valid });
    setBusy(false);
    if (ok) setInput('');
  };

  const cycleNote = (c: string) => {
    const cur = notes[c] ?? 'none';
    const next = NOTE_NEXT[cur];
    const copy = { ...notes };
    if (next) copy[c] = next;
    else delete copy[c];
    setNotes(copy);
  };

  // ---- 回合色帶 ----
  const oppShort = shortName(oppName);
  const oppCode = game.codes?.[opp] ?? null;
  const won = finished && game.winner === uid;
  let kind: TurnKind;
  let status: string;
  if (finished) {
    kind = won ? 'win' : 'lose';
    status = won ? '你贏了！' : '這局輸了';
  } else if (myTurn) {
    kind = 'mine';
    status = '輪到你猜';
  } else {
    kind = 'theirs';
    status = `${oppShort}想一想…`;
  }
  const lg = game.lastGuess;
  let detail = '';
  let event: TurnEvent = null;
  if (lg) {
    const byMe = lg.by === uid;
    detail = `${byMe ? '你' : oppShort}猜 ${colorNames(lg.g)}：${lg.a} 黑 ${lg.b} 白`;
    if (lg.a >= pegs - 1) event = byMe ? 'good' : 'bad';
  } else if (playing) {
    detail = `這局${game.turn === uid ? '你' : oppShort}先猜`;
  }

  // ---- 勝負彈窗 ----
  const result = useResultModal(game);
  let reason = '';
  if (finished) {
    if (game.endReason === 'forfeit') reason = won ? `${oppName}離開了，這局算你贏。` : '你離開了這局。';
    else reason = won ? `你猜了 ${myGuesses.length} 次，猜中${oppName}的顏色。` : `${oppName}猜了 ${oppGuesses.length} 次，先猜中你的顏色。`;
  }

  return (
    <section className="battle code-battle color-battle">
      <header className="room-head">
        <div>
          <p className="scoreline">
            <span className="score-name">{myName}</span>
            <span className="score-num">{game.players[uid]?.wins ?? 0}</span>
            <span className="score-sep">:</span>
            <span className="score-num">{game.players[opp]?.wins ?? 0}</span>
            <span className="score-name">{oppName}</span>
          </p>
          <p className="room-sub">
            <span>第 {game.round} 局</span>
            <span>{roomLabel}</span>
          </p>
        </div>
        {!finished && <ConfirmButton label="離開房間" confirmLabel="確定離開？這局會判你輸" onConfirm={onLeave} />}
      </header>

      <TurnBanner
        kind={kind}
        status={status}
        detail={detail}
        event={event}
        eventKey={lg?.n}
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
        reason={reason}
        closeLabel="看紀錄"
        open={result.open}
        onClose={result.close}
      >
        {oppCode && (
          <div className="result-code">
            <span className="muted">{oppName}藏的是</span>
            <PegRow code={oppCode} length={pegs} />
          </div>
        )}
      </ResultModal>

      <div className="code-grid">
        <div className="code-main">
          <h2>猜{oppName}的顏色</h2>
          <p className="hint">{colorRuleText(settings)}。黑釘：顏色和位置都對；白釘：顏色對但位置不對。</p>
          {finished && oppCode ? (
            <div className="code-reveal">
              <span className="muted">{oppName}藏的是</span>
              <PegRow code={oppCode} length={pegs} size="lg" />
            </div>
          ) : (
            <form className="guess-form color-guess-form" onSubmit={submit}>
              <PegPicker value={input} length={pegs} colors={settings.colors} disabled={!myTurn} onChange={setInput} />
              <button type="submit" className="btn btn--big" disabled={!myTurn || !valid || repeated || busy}>
                {busy ? '…' : '猜'}
              </button>
            </form>
          )}
          <p className={`code-error${input.length === pegs && (!valid || repeated) ? '' : ' is-hidden'}`}>
            {repeated ? '這組顏色已經猜過了' : input.length === pegs && !valid ? err : ' '}
          </p>

          <ColorGuessTable
            guesses={myGuesses}
            pegs={pegs}
            label="你猜過的"
            empty="還沒猜過，先隨便排一組試試看。"
            highlight={lg?.by === uid ? lg.n : undefined}
          />

          <div className="digit-notes">
            <h3>顏色筆記</h3>
            <p className="hint">點顏色做記號：點一下是「確定沒有」，再點一下是「確定有」，第三下取消。只有你看得到。</p>
            <div className="digit-row color-note-row" style={{ gridTemplateColumns: `repeat(${settings.colors}, minmax(0, 52px))` }}>
              {Array.from({ length: settings.colors }, (_, i) => {
                const c = String(i);
                const state = notes[c] ?? 'none';
                return (
                  <button
                    key={c}
                    type="button"
                    className={`digit-note color-note digit-note--${state}`}
                    aria-label={`${PEG_COLORS[i].name}色${NOTE_LABEL[state] ? `：${NOTE_LABEL[state]}` : ''}`}
                    onClick={() => cycleNote(c)}
                  >
                    <Peg color={i} size="sm" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <aside className="code-side">
          <h2>我藏的珠子</h2>
          <PegRow code={me?.secret ?? null} length={pegs} />
          <ColorGuessTable
            guesses={oppGuesses}
            pegs={pegs}
            label={`${oppName}猜你的紀錄`}
            empty="對手還沒猜過。"
            highlight={lg?.by === opp ? lg.n : undefined}
          />
        </aside>
      </div>
    </section>
  );
}
