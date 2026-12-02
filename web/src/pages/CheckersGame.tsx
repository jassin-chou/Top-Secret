/**
 * 跳棋：2～3 個人輪流走，先把棋子全部移到對面角落的人贏。
 * 沒有準備階段：人到齊就擺好開始（再來一局也一樣）。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  canStopAt,
  checkerColorOf,
  hopCount,
  legalMoves,
  singleHops,
  stepCells,
  pegOccupancy,
  targetCells,
  type CheckersSettings,
  type GameDoc,
  type PrivateDoc,
} from '@planehunt/shared';
import { ConfirmButton } from '../components/ConfirmButton';
import { useToast } from '../components/Toasts';
import { TurnBanner, shortName, type TurnEvent, type TurnKind } from '../components/TurnBanner';
import { RematchActions, ResultModal, useResultModal } from '../components/ResultModal';
import { PokeButton } from '../components/Chat';
import { CheckersBoard, type BoardPlayer } from '../components/CheckersBoard';
import type { Act } from './Room';

interface Props {
  game: GameDoc;
  me: PrivateDoc | null;
  uid: string;
  act: Act;
  /** 不跳錯誤提示的動作（提醒伺服器讓電腦走） */
  botAct(action: string, body?: object): Promise<unknown>;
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

export function CheckersBattle({ game, uid, act, botAct, onLeave, roomLabel }: Props) {
  const settings = game.settings as CheckersSettings; // Room 只會在跳棋時用這個畫面
  const ids = game.playerIds;
  const playing = game.status === 'playing';
  const finished = game.status === 'finished';
  const myTurn = playing && game.turn === uid;
  const mySeat = game.seats?.[uid] ?? 0;
  const pegs = game.pegs ?? {};
  const nameOf = (id: string) => (id === uid ? '你' : shortName(game.players[id]?.name ?? '對手'));

  const toast = useToast();
  const occ = useMemo(() => pegOccupancy(ids.map((id) => pegs[id] ?? [])), [ids, pegs]);
  const assist = settings.assist !== false; // 舊的房間沒有這個欄位：當作有提示

  // ---- 選棋子、走棋 ----
  const [selected, setSelected] = useState<number | null>(null);
  /** 「自己跳」模式：正在點的路線（起點、每一跳的落點） */
  const [chain, setChain] = useState<number[] | null>(null);
  const [busy, setBusy] = useState(false);
  const moveOpts = { superJump: settings.superJump, seat: mySeat };
  const mine = pegs[uid] ?? [];
  const movable = !myTurn ? [] : assist ? mine.filter((c) => legalMoves(occ, c, moveOpts).size > 0) : mine;
  const targets = assist && selected !== null && myTurn ? [...legalMoves(occ, selected, moveOpts).keys()] : [];
  // ---- 棋子顏色 ----
  const colorOf = (id: string) => checkerColorOf(game, id);
  const myColor = colorOf(uid);

  // 輪到房裡的電腦：等一下再請伺服器讓電腦走（兩位真人都會送，伺服器用 seq 擋掉重複的）
  const botTurn = playing && !!game.turn && !!game.players[game.turn]?.bot;
  useEffect(() => {
    if (!botTurn) return;
    const seq = game.seq;
    const t = setTimeout(() => void botAct('botMove', { seq }), 800 + Math.random() * 500);
    // 萬一第一次沒成功（網路不穩），過一陣子再提醒一次
    const retry = setTimeout(() => void botAct('botMove', { seq }), 6000);
    return () => {
      clearTimeout(t);
      clearTimeout(retry);
    };
  }, [botTurn, game.seq, botAct]);

  // 換人或局面變了就取消選取
  useEffect(() => {
    setSelected(null);
    setChain(null);
  }, [game.seq, game.turn]);

  const send = async (path: number[]) => {
    setBusy(true);
    const ok = await act('move', assist ? { from: path[0], to: path[path.length - 1] } : { from: path[0], to: path[path.length - 1], path });
    setBusy(false);
    if (ok) {
      setSelected(null);
      setChain(null);
    }
  };

  /** 「自己跳」：照玩家點的一格一格檢查，不先告訴他哪裡能走 */
  const onManual = (c: number) => {
    if (!chain) {
      if (mine.includes(c)) setChain([c]);
      else toast('先點一顆你的棋子');
      return;
    }
    const from = chain[0];
    const end = chain[chain.length - 1];
    if (chain.length === 1) {
      if (c === from) return setChain(null);
      if (mine.includes(c)) return setChain([c]);
      if (stepCells(occ, from).includes(c)) {
        if (!canStopAt(c, mySeat)) return toast('不能停在別人的角落');
        return void send([from, c]);
      }
    } else if (c === end) {
      return finishChain();
    }
    if (singleHops(occ, from, end, settings.superJump).includes(c)) {
      if (chain.includes(c)) return toast('連跳不能回到走過的洞');
      return setChain([...chain, c]);
    }
    toast(
      chain.length > 1
        ? '從這裡跳不到那個洞'
        : settings.superJump
          ? '走不到那裡：走一步只能到旁邊的空洞；跳要越過一顆棋子，前後空的格數要一樣'
          : '走不到那裡：走一步只能到旁邊的空洞；跳要越過旁邊的一顆棋子',
    );
  };

  const finishChain = () => {
    if (!chain || chain.length < 2) return;
    const end = chain[chain.length - 1];
    if (!canStopAt(end, mySeat)) return toast('這裡是別人的角落，不能停，要再跳出去');
    void send(chain);
  };

  const onCell = async (c: number) => {
    if (!myTurn || busy) return;
    if (!assist) return onManual(c);
    if (mine.includes(c)) {
      setSelected(selected === c ? null : c);
      return;
    }
    if (selected === null || !targets.includes(c)) return;
    await send([selected, c]);
  };

  // 自己跳到一半：棋子畫在目前跳到的位置
  const jumping = chain && chain.length > 1 ? chain : null;
  const players: BoardPlayer[] = ids.map((id, i) => ({
    seat: game.seats?.[id] ?? 0,
    cells:
      id === uid && jumping
        ? (pegs[id] ?? []).map((c) => (c === jumping[0] ? jumping[jumping.length - 1] : c))
        : (pegs[id] ?? []),
    color: checkerColorOf(game, id).hex,
    left: !!game.players[id]?.left,
  }));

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

  const lastColor = last ? colorOf(last.by).hex : myColor.hex;
  const hint = !playing
    ? ''
    : !myTurn
      ? '等其他人走。虛線是剛剛那一步的路線。'
      : assist
        ? selected === null
          ? '點一顆你的棋子（有外框的那些），再點亮起來的洞。'
          : '點亮起來的洞走過去；點別顆可以換棋子，再點一次取消。'
        : !chain
          ? '點一顆你的棋子，再自己點要去的洞：旁邊的空洞就是走一步，越過一顆棋子就是跳。'
          : chain.length === 1
            ? '點旁邊的空洞走一步，或點要跳到的洞。再點一次這顆棋子可以取消。'
            : `已經跳了 ${chain.length - 1} 次。可以繼續點下一個落點，或按「停在這裡」。`;

  return (
    <section className="battle ck-battle">
      <header className="room-head">
        <div>
          <p className="scoreline ck-scoreline">
            {ids.map((id, i) => (
              <span key={id} className={`ck-score${game.players[id]?.left ? ' is-left' : ''}`}>
                <span className="ck-dot" style={{ background: colorOf(id).hex }} aria-hidden="true" />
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
            selectable={jumping ? movable.map((c) => (c === jumping[0] ? jumping[jumping.length - 1] : c)) : movable}
            targets={targets}
            selected={assist ? selected : jumping ? jumping[jumping.length - 1] : (chain?.[0] ?? null)}
            lastPath={jumping ?? last?.path ?? null}
            lastColor={jumping ? myColor.hex : lastColor}
            onCell={onCell}
            pieces={settings.pieces}
            openClick={!assist && myTurn && !!chain}
            label={`跳棋棋盤，你是${myColor.name}色，從下方出發`}
          />
        </div>
        <aside className="ck-side">
          <div className="ck-my-color">
            <span className="ck-dot ck-dot--big" style={{ background: myColor.hex }} aria-hidden="true" />
            <span>
              你的棋子：<b>{myColor.name}色</b>
            </span>
          </div>
          <ol className="ck-players">
            {ids.map((id, i) => {
              const seat = game.seats?.[id] ?? 0;
              const left = !!game.players[id]?.left;
              const n = homeCount(pegs[id] ?? [], seat, settings.pieces);
              return (
                <li key={id} className={`${game.turn === id ? 'is-turn' : ''}${left ? ' is-left' : ''}`}>
                  <span className="ck-dot" style={{ background: colorOf(id).hex }} aria-hidden="true" />
                  <span className="ck-player-name">
                    {game.players[id]?.name}
                    {id === uid && <span className="lb-you">你</span>}
                  </span>
                  <span className="ck-player-home">{left ? '已離開' : `${n} / ${settings.pieces} 到終點`}</span>
                </li>
              );
            })}
          </ol>
          {jumping && (
            <div className="ck-chain-actions">
              <button type="button" className="btn btn--small" disabled={busy} onClick={finishChain}>
                停在這裡
              </button>
              <button type="button" className="btn btn--outline btn--small" disabled={busy} onClick={() => setChain(chain!.slice(0, -1))}>
                退一跳
              </button>
              <button type="button" className="btn btn--quiet btn--small" disabled={busy} onClick={() => setChain(null)}>
                重來
              </button>
            </div>
          )}
          {hint && <p className="hint ck-hint">{hint}</p>}
          <p className="hint ck-rule">
            {settings.superJump ? '超級跳：隔著空位也能跳，跳過的那顆前後空的格數要一樣。' : '可以跳過旁邊任何一顆棋子，能跳就一路連跳。'}
            不能停在別人的角落。{assist ? '' : '這局不會標出能走的位置，要自己找。'}
          </p>
        </aside>
      </div>
    </section>
  );
}
