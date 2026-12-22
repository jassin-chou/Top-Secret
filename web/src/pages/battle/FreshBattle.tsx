/**
 * 新版的對戰畫面。
 *   手機：對手棋盤、自己的棋盤加戰況，一個畫面看完；工具在下方工具列
 *   電腦：對手棋盤 | 自己的棋盤 | 戰況與聊天
 */
import { PokeButton } from '../../components/chat';
import { FleetStatus } from '../../components/Fleet';
import { Legend } from '../../components/Legend';
import { RoomHead } from '../../components/room/RoomHead';
import { Fill, Slot } from '../../components/room/slots';
import { ShapePreview } from '../../components/ShapePreview';
import { DockButton } from '../../components/shell/Dock';
import { TurnBanner } from '../../components/TurnBanner';
import { useCoarsePointer, useMedia } from '../../lib/util';
import { BattleLog, BattleResult, EnemyBoard, HeadHitNote, MyBoard } from './parts';
import { useBattle, type BattleProps, type BattleState } from './useBattle';

/** 三欄都放得下的寬度（跟 battle.css 的 @media 一致） */
const WIDE = '(min-width: 1120px)';

/** 找到幾個機頭：找到的格子變紅 */
function Heads({ found, total, label }: { found: number; total: number; label: string }) {
  return (
    <span className="heads" role="img" aria-label={`${label} ${found} / ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < found ? 'is-found' : ''}>
          {i < found ? '頭' : ''}
        </span>
      ))}
    </span>
  );
}

/** 填進下方工具列：開火、標記二選一，標示邊界可以開關 */
function BattleTools({ battle: b }: { battle: BattleState }) {
  return (
    <Fill name="tools">
      {b.canAutoMark && <DockButton icon="edge" label="邊界" title="標示邊界" on={b.autoMark} onClick={() => b.setAutoMark(!b.autoMark)} />}
      <DockButton icon="pen" label="標記" active={b.markMode} on={b.markMode} onClick={() => b.setMarkMode(true)} />
      <DockButton icon="aim" label="開火" active={!b.markMode} on={!b.markMode} onClick={() => b.setMarkMode(false)} />
    </Fill>
  );
}

/** 棋盤下面的一句話：只在需要的時候出現 */
function boardHint(b: BattleState, coarse: boolean): string {
  if (b.finished) return b.enemyReveal.length ? `粉紅色的是${b.oppName}藏${b.noun}的位置。` : '';
  if (b.markMode) return `點格子做記號，標出你覺得沒有${b.noun}的地方。`;
  if (coarse && !b.myShots.length) return '點一下瞄準，再點同一格就開火。';
  const pending = b.autoMark ? b.deduced.filter((d) => !d.known && d.options.length > 1).length : 0;
  return pending ? `還有 ${pending} 架推不出方向，多打幾砲就會框出來。` : '';
}

export function FreshBattle(props: BattleProps) {
  const { game, uid, act, onLeave, roomLabel } = props;
  const b = useBattle(props);
  const coarse = useCoarsePointer();
  const wide = useMedia(WIDE);
  const { opp, settings, total } = b;
  const hint = boardHint(b, coarse);

  return (
    <section className="fbattle">
      <RoomHead game={game} ids={[uid, opp]} roomLabel={roomLabel} onLeave={onLeave} />
      <div className="fbattle-status">
        <TurnBanner {...b.turn} eventKey={game.last?.n} action={<PokeButton game={game} uid={uid} act={act} inline />} />
        {settings.mode === 'plane' && <Heads found={game.found?.[uid] ?? 0} total={total} label="你找到的機頭" />}
        <BattleResult battle={b} {...props} />
        <HeadHitNote battle={b} />
      </div>

      <div className="card fbattle-enemy">
        <h2 className="sr-only">
          {b.oppName}的{b.area}
        </h2>
        <EnemyBoard battle={b} />
        {hint && <p className="hint">{hint}</p>}
        {settings.mode === 'ship' && (
          <FleetStatus fleet={settings.fleet} sunk={new Set(b.mySunk.map((p) => p.k))} label={`${b.oppName}的艦隊`} />
        )}
      </div>

      <div className="fbattle-low">
        <div className="card fbattle-mine">
          <header className="card-head">
            <h2>我的{b.area}</h2>
            {settings.mode === 'plane' && <Heads found={game.found?.[opp] ?? 0} total={total} label={`${b.oppName}找到的機頭`} />}
          </header>
          <MyBoard battle={b} game={game} />
          {settings.mode === 'ship' && (
            <FleetStatus fleet={settings.fleet} sunk={new Set(b.oppSunk.map((p) => p.k))} label="我的艦隊" />
          )}
        </div>
        <div className="fbattle-side">
          <div className="card">
            <BattleLog battle={b} uid={uid} />
          </div>
          {wide && <Slot name="chat" className="card fbattle-chat" />}
        </div>
      </div>

      <div className="card fbattle-foot">
        {settings.mode === 'plane' && (
          <div className="shape-ref">
            <ShapePreview shape={settings.shape} className="shape-preview--sm" />
            <p>
              對手藏了 {total} 架「{settings.shape.name}」
              <span className="muted">每架 {settings.shape.cells.length} 格，可以朝四個方向擺</span>
            </p>
          </div>
        )}
        <Legend mode={b.mode} />
      </div>
      {b.playing && <BattleTools battle={b} />}
    </section>
  );
}
