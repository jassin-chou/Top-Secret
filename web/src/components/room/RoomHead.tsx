/** 房間最上面那一排：準備階段是標題，對戰時是兩邊（或三個人）的比數，右邊是離開按鈕 */
import type { ReactNode } from 'react';
import type { GameDoc } from '@planehunt/shared';
import { themed } from '../../theme/theme';
import { ConfirmButton } from '../ConfirmButton';
import { PlayerAvatar } from '../avatar/Avatar';
import { Icon } from '../Icon';
import { shortName } from '../TurnBanner';

interface Props {
  game: GameDoc;
  /** 由左到右的玩家（自己在最左邊） */
  ids: string[];
  /** 「房號 ABC234」或「跟電腦練習」 */
  roomLabel: string;
  onLeave(): void;
  /** 準備階段的標題；有標題就不顯示比數 */
  title?: string;
  /** 按離開時要確認的話 */
  leaveWarning?: string;
  /** 名字旁邊的棋子（五子棋的黑白子、跳棋的顏色） */
  piece?: { kind: 'gm' | 'ck'; of(id: string): ReactNode };
}

function useHead({ game, title, leaveWarning }: Props) {
  return {
    canLeave: game.status !== 'finished',
    confirmLabel: leaveWarning ?? (title ? '確定離開？對手會直接獲勝' : '確定離開？這局會判你輸'),
    winsOf: (id: string) => game.players[id]?.wins ?? 0,
    nameOf: (id: string, i: number) => game.players[id]?.name ?? (i === 0 ? '你' : '對手'),
  };
}

function ClassicRoomHead(props: Props) {
  const { game, ids, roomLabel, onLeave, title, piece } = props;
  const { canLeave, confirmLabel, winsOf, nameOf } = useHead(props);
  return (
    <header className="room-head">
      <div>
        {title ? (
          <h1 className="room-title">{title}</h1>
        ) : piece ? (
          <p className={`scoreline ${piece.kind}-scoreline`}>
            {ids.map((id, i) => (
              <span key={id} className={`${piece.kind}-score${game.players[id]?.left ? ' is-left' : ''}`}>
                {piece.of(id)}
                <span className="score-name">{nameOf(id, i)}</span>
                <span className="score-num">{winsOf(id)}</span>
              </span>
            ))}
          </p>
        ) : (
          <p className="scoreline">
            <span className="score-name">{nameOf(ids[0], 0)}</span>
            <span className="score-num">{winsOf(ids[0])}</span>
            <span className="score-sep">:</span>
            <span className="score-num">{winsOf(ids[1])}</span>
            <span className="score-name">{nameOf(ids[1], 1)}</span>
          </p>
        )}
        <p className="room-sub">
          <span>第 {game.round} 局</span>
          <span>{roomLabel}</span>
        </p>
      </div>
      {canLeave && <ConfirmButton label="離開房間" confirmLabel={confirmLabel} onConfirm={onLeave} />}
    </header>
  );
}

/** 新版：每個人是一張頭像，輪到誰，誰的頭像外面就有一圈 */
function FreshRoomHead(props: Props) {
  const { game, ids, roomLabel, onLeave, title, piece } = props;
  const { canLeave, confirmLabel, winsOf, nameOf } = useHead(props);
  const seat = (id: string, i: number) => (
    <span key={id} className={`seat${game.turn === id ? ' is-turn' : ''}${game.players[id]?.left ? ' is-left' : ''}`}>
      <span className="seat-face">
        <PlayerAvatar game={game} id={id} />
        {piece?.of(id)}
      </span>
      <span className="seat-name">{shortName(nameOf(id, i))}</span>
      {ids.length > 2 && <span className="seat-wins">{winsOf(id)}</span>}
    </span>
  );
  return (
    <header className="room-head">
      <div className="room-head-main">
        {title ? (
          <h1 className="room-title">{title}</h1>
        ) : ids.length > 2 ? (
          <p className="scoreboard scoreboard--many">{ids.map(seat)}</p>
        ) : (
          <p className="scoreboard">
            {seat(ids[0], 0)}
            <span className="scoreboard-num">
              {winsOf(ids[0])} : {winsOf(ids[1])}
            </span>
            {seat(ids[1], 1)}
          </p>
        )}
        <p className="room-sub">
          <span>第 {game.round} 局</span>
          <span>{roomLabel}</span>
        </p>
      </div>
      {canLeave && (
        <ConfirmButton className="btn btn--leave" label="離開" icon={<Icon name="exit" />} confirmLabel={confirmLabel} onConfirm={onLeave} />
      )}
    </header>
  );
}

export const RoomHead = themed({ classic: ClassicRoomHead, fresh: FreshRoomHead });
