/**
 * 終極密碼：系統在 1～max 藏一個數字，雙方輪流喊，範圍越縮越小，喊中的人輸。
 * 沒有準備階段：兩個人到齊就開始（再來一局也一樣）。
 */
import { useEffect, useState, type FormEvent } from 'react';
import { opponentOf, type GameDoc, type Guess, type PrivateDoc, type RangeSettings } from '@planehunt/shared';
import { ConfirmButton } from '../components/ConfirmButton';
import { useToast } from '../components/Toasts';
import { TurnBanner, shortName, type TurnEvent, type TurnKind } from '../components/TurnBanner';
import { RematchActions, ResultModal, useResultModal } from '../components/ResultModal';
import { PokeButton } from '../components/Chat';
import type { Act } from './Room';

interface Props {
  game: GameDoc;
  me: PrivateDoc | null;
  uid: string;
  act: Act;
  onLeave(): void;
  roomLabel: string;
}

/** 範圍條：整條是 1～max，深色是還可能的範圍，小刻度是喊過的數字 */
export function RangeTrack({
  max,
  lo,
  hi,
  calls,
  answer,
}: {
  max: number;
  lo: number;
  hi: number;
  calls: Array<{ n: number; mine: boolean; hit: boolean }>;
  answer?: number | null;
}) {
  const pos = (v: number) => (max <= 1 ? 0 : ((v - 1) / (max - 1)) * 100);
  return (
    <div className="range-track" aria-hidden="true">
      <div className="range-track-bar">
        <span className="range-track-live" style={{ left: `${pos(lo)}%`, width: `${Math.max(pos(hi) - pos(lo), 0.8)}%` }} />
        {calls.map((c) => (
          <span key={c.n} className={`range-track-call${c.mine ? ' is-mine' : ''}${c.hit ? ' is-hit' : ''}`} style={{ left: `${pos(c.n)}%` }} />
        ))}
        {answer != null && <span className="range-track-answer" style={{ left: `${pos(answer)}%` }} />}
      </div>
      <div className="range-track-ends">
        <span>1</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

/** 依順序列出雙方喊過的數字與範圍變化 */
export function RangeLog({
  calls,
  uid,
  oppName,
  highlight,
}: {
  calls: Array<Guess & { by: string }>;
  uid: string;
  oppName: string;
  highlight?: number;
}) {
  if (!calls.length) return null;
  return (
    <div className="guess-table range-log">
      <h3>喊過的數字</h3>
      <ol>
        {calls.map((c, i) => (
          <li key={c.n} className={`${c.n === highlight ? 'is-fresh' : ''}${c.a ? ' is-hit' : ''}`}>
            <span className="guess-no">{i + 1}</span>
            <span className="range-log-who">{c.by === uid ? '你' : shortName(oppName)}</span>
            <span className="guess-code">{c.g}</span>
            <span className="range-log-result">{c.a ? '踩到密碼！' : c.lo !== undefined ? `剩 ${c.lo}～${c.hi}` : '沒中'}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function RangeBattle({ game, uid, act, onLeave, roomLabel }: Props) {
  const toast = useToast();
  const settings = game.settings as RangeSettings; // Room 只會在終極密碼時用這個畫面
  const opp = opponentOf(game, uid)!;
  const oppName = game.players[opp]?.name ?? '對手';
  const myName = game.players[uid]?.name ?? '你';
  const playing = game.status === 'playing';
  const finished = game.status === 'finished';
  const myTurn = playing && game.turn === uid;
  const range = game.range ?? { lo: 1, hi: settings.max };
  const left = range.hi - range.lo + 1;
  const forced = playing && range.lo === range.hi;

  const calls = game.playerIds
    .flatMap((id) => (game.guesses?.[id] ?? []).map((g) => ({ ...g, by: id })))
    .sort((a, b) => a.n - b.n);
  const myCalls = calls.filter((c) => c.by === uid);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  // 範圍變了，舊的輸入可能已經不能用
  useEffect(() => setInput(''), [range.lo, range.hi]);

  const n = Number(input);
  const valid = /^\d+$/.test(input) && n >= range.lo && n <= range.hi;

  const call = async (value: number) => {
    if (!myTurn || busy) return;
    setBusy(true);
    const ok = await act('guess', { guess: String(value) });
    setBusy(false);
    if (ok) setInput('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!input) return;
    if (!valid) return toast(`要喊 ${range.lo} 到 ${range.hi} 之間的數字`);
    void call(n);
  };

  // ---- 回合色帶 ----
  const oppShort = shortName(oppName);
  const won = finished && game.winner === uid;
  let kind: TurnKind;
  let status: string;
  if (finished) {
    kind = won ? 'win' : 'lose';
    status = won ? '你贏了！' : '這局輸了';
  } else if (myTurn) {
    kind = 'mine';
    status = forced ? '沒得選了…' : '輪到你喊';
  } else {
    kind = 'theirs';
    status = `${oppShort}想一想…`;
  }
  const lg = game.lastGuess;
  let detail = '';
  let event: TurnEvent = null;
  if (lg) {
    const byMe = lg.by === uid;
    const who = byMe ? '你' : oppShort;
    if (lg.a) {
      detail = `${who}喊 ${lg.g}：踩到密碼了！`;
      event = byMe ? 'bad' : 'good';
    } else {
      detail = `${who}喊 ${lg.g}：沒中，剩 ${lg.lo}～${lg.hi}`;
      // 只剩 2 個以內：緊張時刻
      if (lg.hi !== undefined && lg.lo !== undefined && lg.hi - lg.lo <= 1) event = byMe ? 'good' : 'bad';
    }
  } else if (playing) {
    detail = `這局${game.turn === uid ? '你' : oppShort}先喊`;
  }

  // ---- 勝負彈窗 ----
  const result = useResultModal(game);
  let reason = '';
  if (finished) {
    const answer = game.answer;
    if (game.endReason === 'forfeit') reason = won ? `${oppName}離開了，這局算你贏。` : '你離開了這局。';
    else reason = won ? `${oppName}喊中了密碼 ${answer ?? ''}，你活下來了！` : `你喊中了密碼 ${answer ?? ''}……下次要躲開！`;
  }

  return (
    <section className="battle range-battle">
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
        {game.answer != null && (
          <div className="result-code">
            <span className="muted">密碼是</span>
            <span className="range-answer">{game.answer}</span>
          </div>
        )}
      </ResultModal>

      <div className="range-stage">
        <p className="range-label">{finished ? '密碼是' : '密碼在這之間'}</p>
        {finished && game.answer != null ? (
          <p className="range-big">
            <span className="range-num is-answer">{game.answer}</span>
          </p>
        ) : (
          <p className="range-big" aria-live="polite">
            <span className="range-num">{range.lo}</span>
            <span className="range-sep">～</span>
            <span className="range-num">{range.hi}</span>
          </p>
        )}
        {!finished && (
          <p className="range-left">
            還剩 <b>{left}</b> 個數字{left > 1 ? `，喊中的機率是 1／${left}` : '：只剩密碼本身了'}
          </p>
        )}
        <RangeTrack
          max={settings.max}
          lo={range.lo}
          hi={range.hi}
          calls={calls.map((c) => ({ n: Number(c.g), mine: c.by === uid, hit: !!c.a }))}
          answer={finished ? game.answer : null}
        />

        {playing &&
          (forced ? (
            myTurn ? (
              <div className="range-forced">
                <p>只剩 {range.lo} 了，你只能喊它……</p>
                <button type="button" className="btn btn--big btn--danger" disabled={busy} onClick={() => call(range.lo)}>
                  喊 {range.lo}
                </button>
              </div>
            ) : (
              <p className="range-forced">只剩 {range.lo}，{oppName}沒得選了！</p>
            )
          ) : (
            <form className="guess-form range-form" onSubmit={submit}>
              <input
                className="code-field code-field--guess range-field"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                maxLength={String(settings.max).length}
                value={input}
                placeholder={myTurn ? `${range.lo}～${range.hi}` : '等對手'}
                disabled={!myTurn}
                aria-label={`喊一個 ${range.lo} 到 ${range.hi} 之間的數字`}
                onChange={(e) => setInput(e.target.value.replace(/\D/g, '').slice(0, String(settings.max).length))}
              />
              <button type="submit" className="btn btn--big" disabled={!myTurn || !valid || busy}>
                {busy ? '…' : '喊'}
              </button>
            </form>
          ))}
        {playing && !forced && input && !valid && <p className="code-error">要喊 {range.lo} 到 {range.hi} 之間的數字</p>}
        <p className="hint range-hint">
          系統藏的數字雙方都不知道。不管喊哪個，這一次踩到的機率都一樣；喊得越靠中間，留給對手的範圍越小。
          {myCalls.length ? `你已經喊了 ${myCalls.length} 次。` : ''}
        </p>
      </div>

      <RangeLog calls={calls} uid={uid} oppName={oppName} highlight={lg?.n} />
    </section>
  );
}
