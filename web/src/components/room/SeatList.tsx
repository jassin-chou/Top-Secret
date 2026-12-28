/** 等待頁（三人以上的玩法）：誰進來了、開房的人用電腦補位子、按開始 */
import { useState } from 'react';
import { BOT_LEVELS, BOT_LEVEL_NAME, canHaveBots, checkerColorOf, isParty, maxPlayers, type BotLevel, type GameDoc } from '@planehunt/shared';
import type { Act } from '../../pages/Room';

export function SeatList({ game, uid, act }: { game: GameDoc; uid: string; act: Act }) {
  const cap = maxPlayers(game.settings);
  const party = isParty(game.settings);
  const isHost = game.hostId === uid;
  const here = game.playerIds.length;
  const free = cap - here;
  const [level, setLevel] = useState<BotLevel>('normal');
  const [busy, setBusy] = useState(false);
  const run = async (action: string, body?: object) => {
    setBusy(true);
    await act(action, body);
    setBusy(false);
  };

  return (
    <section className="seats" aria-label="玩家">
      <ol className="seat-list">
        {game.playerIds.map((id) => (
          <li key={id} className="is-filled">
            {game.settings.mode === 'checkers' && <span className="ck-dot" style={{ background: checkerColorOf(game, id).hex }} aria-hidden="true" />}
            <span className="seat-list-name">{game.players[id]?.name}</span>
            {id === uid && <span className="lb-you">你</span>}
            {isHost && game.players[id]?.bot && (
              <button type="button" className="btn btn--quiet btn--small" disabled={busy} onClick={() => void run('removeBot', { bot: id })}>
                移除
              </button>
            )}
          </li>
        ))}
        {/* 人數不固定的玩法只留一格「還可以再加幾位」 */}
        {Array.from({ length: party ? Math.min(1, free) : free }, (_, i) => (
          <li key={i}>
            <span className="muted">{party ? `還可以再加 ${free} 位` : '等人加入…'}</span>
          </li>
        ))}
      </ol>
      {isHost && canHaveBots(game.settings) && free > 0 && (
        <div className="add-bot">
          <fieldset className="segmented segmented--small">
            <legend className="sr-only">電腦難度</legend>
            {BOT_LEVELS.map((l) => (
              <label key={l} className={level === l ? 'is-on' : ''}>
                <input type="radio" name="room-bot-level" checked={level === l} onChange={() => setLevel(l)} />
                {BOT_LEVEL_NAME[l]}
              </label>
            ))}
          </fieldset>
          <button type="button" className="btn btn--outline" disabled={busy} onClick={() => void run('addBot', { level })}>
            {!party && free === 1 ? '加電腦開始' : '加電腦'}
          </button>
        </div>
      )}
      {party &&
        (isHost ? (
          <button type="button" className="btn btn--big seats-start" disabled={busy || here < 2} onClick={() => void run('start')}>
            {here < 2 ? '至少要 2 位才能開始' : `${here} 個人開始玩`}
          </button>
        ) : (
          <p className="waiting-status">
            <span className="pulse" aria-hidden="true" />等{game.players[game.hostId]?.name ?? '開房的人'}按開始
          </p>
        ))}
    </section>
  );
}
