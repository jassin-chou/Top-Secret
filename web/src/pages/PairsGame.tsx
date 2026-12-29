/**
 * 對對碰：2～6 個人輪流翻兩張牌，是一對就收下、再翻一次；不是就蓋回去、換人。
 * 沒中的兩張會留在桌上給大家看，等下一個人開始翻才蓋回去。考的是記性，所以不能往回看。
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { PAIRS_FACES, canPick, isTwin, othersOf, pairsCardName, pairsPairName, pairsRule, type GameDoc, type PairsFlip, type PairsSettings, type PrivateDoc } from '@planehunt/shared';
import { SeatAvatar } from '../components/avatar/Avatar';
import { PokeButton } from '../components/chat';
import { MiniPair, PairCard } from '../components/pairs/PairCard';
import { useBoardFit } from '../components/pairs/useBoardFit';
import { RematchActions, ResultModal, useResultModal } from '../components/ResultModal';
import { RoomHead } from '../components/room/RoomHead';
import { TurnBanner, inlineName, shortName, type TurnEvent, type TurnKind } from '../components/TurnBanner';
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

export function PairsGame({ game, uid, act, botAct, onLeave, roomLabel }: Props) {
  const look = game.settings as PairsSettings; // Room 只會在對對碰時用這個畫面
  const state = game.pairs!;
  const finished = game.status === 'finished';
  const myTurn = game.status === 'playing' && game.turn === uid;
  const nameOf = (id: string) => (id === uid ? '你' : inlineName(game.players[id]?.name ?? '對手'));
  useBotDriver(game, uid, botAct);

  // 上一次剛翻完：停一下再讓你點，大家才看得清楚，也不會誤點
  const prev = state.turns.at(-1) ?? null;
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (!state.turns.length) return;
    setSettling(true);
    const t = setTimeout(() => setSettling(false), prev?.ok ? 500 : 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.turns.length]);

  /** 剛點的那張：伺服器回覆之前先浮起來 */
  const [waiting, setWaiting] = useState<number | null>(null);
  const canFlip = myTurn && waiting === null && !settling;
  const flip = async (i: number) => {
    if (!canFlip || !canPick(state, i)) return;
    setWaiting(i);
    await act('play', { move: { do: 'pick', i } });
    setWaiting(null);
  };

  // 桌上攤開的牌：這次翻的；還沒開始翻就是上一次的
  const fresh = state.open.length > 0;
  const shown: PairsFlip[] = fresh ? state.open : (prev?.open ?? []);
  const { ref, cols, w, gap } = useBoardFit(state.table.length, `${game.id}.${game.createdAt}.${game.round}`);

  const { kind, status, detail, event } = describe(game, uid, nameOf);
  const result = useResultModal(game);

  const card = (on: boolean, i: number) => {
    const up = shown.find((x) => x.i === i);
    const won = !on && !!up; // 剛收下的那一對：亮一下再消失
    if (!on && !won) return <span key={i} className="pr-gone" />;
    const name = up ? pairsCardName(look, up.v) : '';
    return (
      <PairCard
        key={i}
        look={look}
        v={up?.v}
        className={won ? 'is-won' : up ? (fresh ? 'is-open' : 'is-miss') : waiting === i ? 'is-waiting' : ''}
        disabled={!canFlip || !canPick(state, i)}
        onClick={() => void flip(i)}
        label={`第 ${i + 1} 張${name ? `：${name}` : ''}`}
      />
    );
  };

  return (
    <section className="battle pr-battle">
      <RoomHead game={game} ids={game.playerIds} title="對對碰" leaveWarning="確定離開？這局會判你輸" roomLabel={roomLabel} onLeave={onLeave} />
      <TurnBanner
        kind={kind}
        status={status}
        detail={detail}
        event={event}
        eventKey={state.turns.length}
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
        closeLabel="看大家收的牌"
        open={result.open}
        onClose={result.close}
      />

      {finished ? (
        <Collections game={game} uid={uid} look={look} />
      ) : (
        <>
          <ul className={`pr-seats pr-seats--${game.playerIds.length}`}>
            {[uid, ...othersOf(game, uid)].map((id) => {
              const scored = !fresh && !!prev?.ok && prev.by === id;
              return (
                <li key={id} className={`pr-seat${game.turn === id ? ' is-turn' : ''}${game.players[id]?.left ? ' is-left' : ''}`}>
                  <SeatAvatar game={game} id={id} />
                  <span className="pr-seat-name">{id === uid ? '你' : shortName(game.players[id]?.name ?? '對手')}</span>
                  <b key={state.won[id]?.length} className={scored ? 'is-scored' : ''}>
                    {state.won[id]?.length ?? 0}
                  </b>
                  <small>對</small>
                </li>
              );
            })}
          </ul>
          <div ref={ref} className={`pr-table${canFlip ? ' is-my-turn' : ''}`} style={{ '--cols': cols, '--pw': `${w}px`, gap } as CSSProperties} role="group" aria-label="桌上的牌">
            {state.table.map(card)}
          </div>
        </>
      )}
    </section>
  );
}

/** 結束後：每個人收了哪些牌，多的在上面 */
function Collections({ game, uid, look }: { game: GameDoc; uid: string; look: PairsSettings }) {
  const { won } = game.pairs!;
  const ids = [...game.playerIds].sort((a, b) => Number(b === game.winner) - Number(a === game.winner) || won[b].length - won[a].length);
  return (
    <ul className="pr-collections">
      {ids.map((id) => (
        <li key={id} className={id === game.winner ? 'is-winner' : ''}>
          <p>
            <SeatAvatar game={game} id={id} />
            <span className="pr-seat-name">{id === uid ? '你' : (game.players[id]?.name ?? '')}</span>
            <b>{won[id].length}</b> 對{game.players[id]?.left && <small>已離開</small>}
          </p>
          <span className="pr-won">
            {won[id].map((k) =>
              isTwin(look) ? (
                <MiniPair key={k} v={k * 2} look={look} />
              ) : (
                <span key={k} className="pr-answer-pair">
                  {!PAIRS_FACES[look.face].text && <MiniPair v={k * 2} look={look} />}
                  {pairsPairName(look, k)}
                </span>
              ),
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function describe(game: GameDoc, uid: string, nameOf: (id: string) => string) {
  const look = game.settings as PairsSettings;
  const twin = isTwin(look);
  const state = game.pairs!;
  const prev = state.turns.at(-1);
  const open = state.open[0];
  let kind: TurnKind;
  let status: string;
  if (game.status === 'finished') {
    const won = game.winner === uid;
    kind = won ? 'win' : 'lose';
    status = won ? '你贏了！' : `${nameOf(game.winner ?? '')}贏了`;
  } else if (game.turn === uid) {
    kind = 'mine';
    status = open ? (twin ? '再翻一張一樣的' : '再翻它的另一半') : prev?.ok && prev.by === uid ? '再翻一次！' : '輪到你翻牌';
  } else {
    kind = 'theirs';
    status = `輪到${nameOf(game.turn ?? '')}`;
  }
  let detail = '';
  let event: TurnEvent = null;
  const cardName = (v: number) => pairsCardName(look, v);
  if (open) detail = `翻到${inlineName(cardName(open.v))}`;
  else if (prev?.ok) {
    detail = `${nameOf(prev.by)}收下一對：${pairsPairName(look, Math.floor(prev.open[0].v / 2))}`;
    event = prev.by === uid ? 'good' : null;
  } else if (prev) {
    const [x, y] = prev.open.map((o) => cardName(o.v));
    // 詩句太長：牌還攤在桌上，不用再唸一次
    const both = x.length + y.length > 10 ? '翻的兩張' : `翻到${inlineName(x)}和${inlineName(y)}，`;
    detail = `${nameOf(prev.by)}${both}${twin ? '不一樣' : '不是一對'}`;
  } else if (!twin) detail = `找${pairsRule(look).replace('配', '和')}`;
  // 英文、數字後面的空格，碰到逗號就不用了
  return { kind, status, detail: detail.replaceAll(' ，', '，').trim(), event };
}

function resultReason(game: GameDoc, uid: string): string {
  const iWon = game.winner === uid;
  const who = iWon ? '你' : (game.players[game.winner ?? '']?.name ?? '對手');
  if (game.endReason === 'forfeit') return iWon ? '其他人都離開了，這局算你贏。' : '你離開了這局。';
  const { won } = game.pairs!;
  const most = won[game.winner ?? '']?.length ?? 0;
  const tied = game.playerIds.some((id) => id !== game.winner && !game.players[id].left && won[id].length === most);
  return tied ? `一樣是 ${most} 對，${who}先收到。` : `${who}收下 ${most} 對，最多。`;
}
