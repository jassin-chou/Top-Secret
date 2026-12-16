/**
 * 五子棋：兩個人輪流下黑白子，先連成五顆（橫、直、斜）的人贏。
 * 沒有準備階段：兩個人到齊就開始，先下的人拿黑子；再來一局換人拿黑子。
 */
import { useEffect, useRef, useState } from 'react';
import { pointLabel, type GameDoc, type GomokuSettings, type PrivateDoc } from '@planehunt/shared';
import { ConfirmButton } from '../components/ConfirmButton';
import { useToast } from '../components/Toasts';
import { TurnBanner, shortName, type TurnKind } from '../components/TurnBanner';
import { RematchActions, ResultModal, useResultModal } from '../components/ResultModal';
import { PokeButton } from '../components/Chat';
import { GomokuBoard } from '../components/GomokuBoard';
import type { Act } from './Room';

interface Props {
  game: GameDoc;
  me: PrivateDoc | null;
  uid: string;
  act: Act;
  onLeave(): void;
  roomLabel: string;
}

export function GomokuBattle({ game, uid, act, onLeave, roomLabel }: Props) {
  const settings = game.settings as GomokuSettings; // Room 只會在五子棋時用這個畫面
  const { size } = settings;
  const ids = game.playerIds;
  const playing = game.status === 'playing';
  const finished = game.status === 'finished';
  const myTurn = playing && game.turn === uid;
  const blackId = game.firstTurn;
  const iAmBlack = blackId === uid;
  const nameOf = (id: string | null | undefined) => (id === uid ? '你' : shortName(game.players[id ?? '']?.name ?? '對手'));
  const toast = useToast();

  const stones = game.stones ?? [];
  const last = stones[stones.length - 1] ?? null;
  const [pending, setPending] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  // 換人或局面變了：取消預下
  useEffect(() => setPending(null), [game.seq, game.turn]);

  // 棋盤下滿、平手重來：提醒一下
  const draws = useRef(game.draws ?? 0);
  useEffect(() => {
    if ((game.draws ?? 0) > draws.current) toast('棋盤下滿了，沒人連成五顆：這局平手，換人拿黑子重下', 'info');
    draws.current = game.draws ?? 0;
  }, [game.draws, toast]);

  const place = async (c: number) => {
    if (!myTurn || busy) return;
    setBusy(true);
    setPending(null);
    await act('stone', { at: c });
    setBusy(false);
  };

  // 手指點的：先預下，再點同一點（或按按鈕）才確定；滑鼠、鍵盤直接下
  const onPick = (c: number, touch: boolean) => {
    if (touch && pending !== c) {
      setPending(c);
      return;
    }
    void place(c);
  };

  // ---- 回合色帶 ----
  const won = finished && game.winner === uid;
  let kind: TurnKind;
  let status: string;
  if (finished) {
    kind = won ? 'win' : 'lose';
    status = won ? '你贏了！' : `${nameOf(game.winner)}贏了`;
  } else if (myTurn) {
    kind = 'mine';
    status = `輪到你下${iAmBlack ? '黑' : '白'}子`;
  } else {
    kind = 'theirs';
    status = `${nameOf(game.turn)}想一想…`;
  }
  const detail = last
    ? `${nameOf(last.by)}下在 ${pointLabel(last.c, size)}`
    : playing
      ? `${iAmBlack ? '你拿黑子先下' : `${nameOf(blackId)}拿黑子先下`}`
      : '';

  // ---- 勝負彈窗 ----
  const result = useResultModal(game);
  let reason = '';
  if (finished) {
    if (game.endReason === 'forfeit') reason = won ? '對手離開了，這局算你贏。' : '你離開了這局。';
    else if (won) reason = `你連成五顆了！一共下了 ${stones.filter((s) => s.by === uid).length} 手。`;
    else reason = `${game.winner ? (game.players[game.winner]?.name ?? '對手') : '對手'}先連成五顆了。`;
  }

  const view = stones.map((s, i) => ({ c: s.c, black: s.by === blackId, no: i + 1 }));
  const count = (id: string) => stones.filter((s) => s.by === id).length;

  return (
    <section className="battle gm-battle">
      <header className="room-head">
        <div>
          <p className="scoreline gm-scoreline">
            {ids.map((id) => (
              <span key={id} className={`gm-score${game.players[id]?.left ? ' is-left' : ''}`}>
                <span className={`gm-dot ${id === blackId ? 'is-black' : 'is-white'}`} aria-label={id === blackId ? '黑子' : '白子'} />
                <span className="score-name">{game.players[id]?.name}</span>
                <span className="score-num">{game.players[id]?.wins ?? 0}</span>
              </span>
            ))}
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
        eventKey={last?.n}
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
      <ResultModal game={game} uid={uid} act={act} onLeave={onLeave} reason={reason} open={result.open} onClose={result.close} />

      <div className="gm-stage">
        <div className={`gm-board-wrap${myTurn ? ' is-my-turn' : ''}`}>
          <GomokuBoard
            size={size}
            stones={view}
            last={last?.c ?? null}
            winLine={game.winLine}
            canPlay={myTurn && !busy}
            black={iAmBlack}
            pending={pending}
            onPick={onPick}
            label={`五子棋棋盤 ${size} 路，你拿${iAmBlack ? '黑' : '白'}子，已經下了 ${stones.length} 手`}
          />
          {pending !== null && myTurn && (
            <div className="gm-confirm">
              <button type="button" className="btn" disabled={busy} onClick={() => void place(pending)}>
                下在 {pointLabel(pending, size)}
              </button>
              <button type="button" className="btn btn--quiet" onClick={() => setPending(null)}>
                取消
              </button>
            </div>
          )}
        </div>
        <aside className="gm-side">
          <ol className="gm-players">
            {ids.map((id) => (
              <li key={id} className={`${game.turn === id ? 'is-turn' : ''}${game.players[id]?.left ? ' is-left' : ''}`}>
                <span className={`gm-dot ${id === blackId ? 'is-black' : 'is-white'}`} aria-hidden="true" />
                <span className="gm-player-name">
                  {game.players[id]?.name}
                  {id === uid && <span className="lb-you">你</span>}
                </span>
                <span className="gm-player-count">
                  {game.players[id]?.left ? '已離開' : `${id === blackId ? '黑' : '白'}子・${count(id)} 手`}
                </span>
              </li>
            ))}
          </ol>
          {playing && (
            <p className="hint gm-hint">
              {myTurn ? '點一個交叉點下子。用手指點的話要點兩下：第一下先預覽，再點一次才確定。' : '等對手下。紅點是最後一手。'}
            </p>
          )}
          <p className="hint gm-rule">
            {settings.rule === 'exact' ? '標準規則：剛好五顆連成一線才算贏，六顆以上不算。' : '自由規則：五顆以上連成一線（橫、直、斜）就贏。'}
          </p>
        </aside>
      </div>
    </section>
  );
}
