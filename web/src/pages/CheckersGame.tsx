/**
 * 跳棋：2～3 個人輪流走，先把棋子全部移到對面角落的人贏。
 * 沒有準備階段：人到齊就擺好開始（再來一局也一樣）。
 */
import { useEffect, useMemo, useState } from 'react';
import {
  hopCount,
  legalMoves,
  pegOccupancy,
  targetCells,
  type CheckersSettings,
  type GameDoc,
  type PrivateDoc,
} from '@planehunt/shared';
import { ConfirmButton } from '../components/ConfirmButton';
import { TurnBanner, shortName, type TurnEvent, type TurnKind } from '../components/TurnBanner';
import { RematchActions, ResultModal, useResultModal } from '../components/ResultModal';
import { PokeButton } from '../components/Chat';
import { CHECKER_COLORS, CheckersBoard, type BoardPlayer } from '../components/CheckersBoard';
import type { Act } from './Room';

interface Props {
  game: GameDoc;
  me: PrivateDoc | null;
  uid: string;
  act: Act;
  onLeave(): void;
  roomLabel: string;
}

/** 某位玩家已經有幾顆棋子進終點 */
export function homeCount(cells: number[], seat: number, pieces: number): number {
  const goal = new Set(targetCells(seat, pieces));
  return cells.filter((c) => goal.has(c)).length;
}

/** 一步的說法：「走一步」或「連跳 3 次」 */
export function moveWords(path: number[]): string {
  const hops = hopCount(path);
  return hops === 0 ? '走了一步' : hops === 1 ? '跳了一次' : `連跳 ${hops} 次`;
}

export function CheckersBattle({ game, uid, act, onLeave, roomLabel }: Props) {
  const settings = game.settings as CheckersSettings; // Room 只會在跳棋時用這個畫面
  const ids = game.playerIds;
  const playing = game.status === 'playing';
  const finished = game.status === 'finished';
  const myTurn = playing && game.turn === uid;
  const mySeat = game.seats?.[uid] ?? 0;
  const pegs = game.pegs ?? {};
  const nameOf = (id: string) => (id === uid ? '你' : shortName(game.players[id]?.name ?? '對手'));

  const players: BoardPlayer[] = ids.map((id, i) => ({
    seat: game.seats?.[id] ?? 0,
    cells: pegs[id] ?? [],
    color: i,
    left: !!game.players[id]?.left,
  }));
  const occ = useMemo(() => pegOccupancy(ids.map((id) => pegs[id] ?? [])), [ids, pegs]);

  // ---- 選棋子、走棋 ----
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const moveOpts = { superJump: settings.superJump, seat: mySeat };
  const mine = pegs[uid] ?? [];
  const movable = myTurn ? mine.filter((c) => legalMoves(occ, c, moveOpts).size > 0) : [];
  const targets = selected !== null && myTurn ? [...legalMoves(occ, selected, moveOpts).keys()] : [];
  // 換人或局面變了就取消選取
  useEffect(() => setSelected(null), [game.seq, game.turn]);

  const onCell = async (c: number) => {
    if (!myTurn || busy) return;
    if (mine.includes(c)) {
      setSelected(selected === c ? null : c);
      return;
    }
    if (selected === null || !targets.includes(c)) return;
    setBusy(true);
    await act('move', { from: selected, to: c });
    setBusy(false);
    setSelected(null);
  };

  // ---- 回合色帶 ----
  const last = game.moves?.[game.moves.length - 1] ?? null;
  const won = finished && game.winner === uid;
  let kind: TurnKind;
  let status: string;
  if (finished) {
    kind = won ? 'win' : 'lose';
    status = won ? '你贏了！' : `${game.winner ? nameOf(game.winner) : '對手'}贏了`;
  } else if (myTurn) {
    kind = 'mine';
    status = '輪到你走';
  } else {
    kind = 'theirs';
    status = `${game.turn ? nameOf(game.turn) : '對手'}想一想…`;
  }
  let detail = '';
  let event: TurnEvent = null;
  if (last) {
    const hops = hopCount(last.path);
    detail = `${nameOf(last.by)}${moveWords(last.path)}`;
    if (hops >= 3) event = last.by === uid ? 'good' : 'bad';
  } else if (playing) {
    detail = `這局${game.turn === uid ? '你' : game.turn ? nameOf(game.turn) : ''}先走`;
  }

  // ---- 勝負彈窗 ----
  const result = useResultModal(game);
  let reason = '';
  if (finished) {
    if (game.endReason === 'forfeit') reason = won ? '其他人都離開了，這局算你贏。' : '你離開了這局。';
    else if (won) reason = `你最先把棋子全部送到對面角落！`;
    else reason = `${game.winner ? (game.players[game.winner]?.name ?? '對手') : '對手'}先把棋子全部送到對面角落了。`;
  }

  const lastColor = last ? Math.max(0, ids.indexOf(last.by)) : 0;
  const hint = !playing
    ? ''
    : myTurn
      ? selected === null
        ? '點一顆你的棋子（有外框的那些），再點亮起來的洞。'
        : '點亮起來的洞走過去；點別顆可以換棋子，再點一次取消。'
      : '等其他人走。虛線是剛剛那一步的路線。';

  return (
    <section className="battle ck-battle">
      <header className="room-head">
        <div>
          <p className="scoreline ck-scoreline">
            {ids.map((id, i) => (
              <span key={id} className={`ck-score${game.players[id]?.left ? ' is-left' : ''}`}>
                <span className="ck-dot" style={{ background: CHECKER_COLORS[i] }} aria-hidden="true" />
                <span className="score-name">{id === uid ? (game.players[id]?.name ?? '你') : game.players[id]?.name}</span>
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
        event={event}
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

      <div className="ck-stage">
        <div className={`ck-board-wrap${myTurn ? ' is-my-turn' : ''}`}>
          <CheckersBoard
            players={players}
            viewSeat={mySeat}
            selectable={movable}
            selected={selected}
            targets={targets}
            lastPath={last?.path ?? null}
            lastColor={lastColor}
            onCell={onCell}
            pieces={settings.pieces}
            label={`跳棋棋盤，你是${['藍', '紅', '綠'][ids.indexOf(uid)] ?? ''}色，從下方出發`}
          />
        </div>
        <aside className="ck-side">
          <ol className="ck-players">
            {ids.map((id, i) => {
              const seat = game.seats?.[id] ?? 0;
              const left = !!game.players[id]?.left;
              const n = homeCount(pegs[id] ?? [], seat, settings.pieces);
              return (
                <li key={id} className={`${game.turn === id ? 'is-turn' : ''}${left ? ' is-left' : ''}`}>
                  <span className="ck-dot" style={{ background: CHECKER_COLORS[i] }} aria-hidden="true" />
                  <span className="ck-player-name">
                    {game.players[id]?.name}
                    {id === uid && <span className="lb-you">你</span>}
                  </span>
                  <span className="ck-player-home">{left ? '已離開' : `${n} / ${settings.pieces} 到終點`}</span>
                </li>
              );
            })}
          </ol>
          {hint && <p className="hint ck-hint">{hint}</p>}
          <p className="hint ck-rule">
            {settings.superJump ? '超級跳：隔著空位也能跳，跳過的那顆前後空的格數要一樣。' : '可以跳過旁邊任何一顆棋子，能跳就一路連跳。'}
            不能停在別人的角落。
          </p>
        </aside>
      </div>
    </section>
  );
}
