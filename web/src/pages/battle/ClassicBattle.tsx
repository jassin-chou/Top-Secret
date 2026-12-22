/** 經典版的對戰畫面：對手的棋盤在左邊，自己的棋盤、艦隊、戰況在右邊；工具是棋盤上方的小標籤 */
import { coordLabel, type FoundPlane } from '@planehunt/shared';
import { PokeButton } from '../../components/chat';
import { FleetStatus } from '../../components/Fleet';
import { Legend } from '../../components/Legend';
import { RoomHead } from '../../components/room/RoomHead';
import { ShapePreview } from '../../components/ShapePreview';
import { TurnBanner } from '../../components/TurnBanner';
import { useCoarsePointer } from '../../lib/util';
import { BattleLog, BattleResult, EnemyBoard, HeadHitNote, MyBoard } from './parts';
import { useBattle, type BattleProps } from './useBattle';

function HeadTally({ found, total, label }: { found: number; total: number; label: string }) {
  const dots = [];
  for (let i = 0; i < total; i++) {
    dots.push(
      <svg key={i} viewBox="0 0 1 1" className={`tally-dot${i < found ? ' is-found' : ''}`} aria-hidden="true">
        <circle cx={0.5} cy={0.5} r={0.42} />
        {i < found && (
          <text x={0.5} y={0.71} textAnchor="middle">
            頭
          </text>
        )}
      </svg>,
    );
  }
  return (
    <div className="tally">
      <span className="tally-label">{label}</span>
      <span className="tally-dots" role="img" aria-label={`${found} / ${total}`}>
        {dots}
      </span>
    </div>
  );
}

export function ClassicBattle(props: BattleProps) {
  const { game, uid, act, onLeave, roomLabel } = props;
  const b = useBattle(props);
  const coarse = useCoarsePointer();
  const { opp, oppName, settings, isShip, total, area, noun, playing, finished, markMode, setMarkMode, canAutoMark, autoMark, setAutoMark } = b;

  return (
    <section className="battle">
      <RoomHead game={game} ids={[uid, opp]} roomLabel={roomLabel} onLeave={onLeave} />
      <TurnBanner {...b.turn} eventKey={game.last?.n} action={<PokeButton game={game} uid={uid} act={act} inline />} />
      <BattleResult battle={b} {...props} />
      <HeadHitNote battle={b} />

      <div className="battle-grid">
        <div className="enemy">
          <div className="board-caption">
            <h2>
              {oppName}的{area}
            </h2>
            {playing && (
              <button
                type="button"
                className={`chip${markMode ? ' is-on' : ''}`}
                aria-pressed={markMode}
                onClick={() => setMarkMode((m) => !m)}
              >
                {markMode ? '標記模式：開' : '標記模式'}
              </button>
            )}
            {playing && canAutoMark && (
              <button
                type="button"
                className={`chip${autoMark ? ' is-on' : ''}`}
                aria-pressed={autoMark}
                title="找到機頭後幫你推理：推得出位置的飛機會框起來，周圍一定是空的格子會標上淡淡的點"
                onClick={() => setAutoMark(!autoMark)}
              >
                {autoMark ? '標示邊界：開' : '標示邊界'}
              </button>
            )}
          </div>
          <EnemyBoard battle={b} />
          <p className="hint">
            {playing
              ? coarse
                ? `點一下瞄準，再點同一格開火。開「標記模式」可以記下你覺得沒有${noun}的格子。`
                : `點格子開火。右鍵可以做記號，幫自己推理。${
                    isShip && total > 1
                      ? '擊沉的船周圍會自動標上淡淡的點，那些格子一定是空的。'
                      : ''
                  }`
              : finished
                ? `紅色虛線是${oppName}藏${noun}的位置。`
                : ''}
          </p>
          {playing && canAutoMark && !b.headHit && <AutoMarkStatus on={autoMark} deduced={b.deduced} headsFound={b.headsFound} />}
        </div>

        <aside className="mine">
          <div className="board-caption">
            <h2>我的{area}</h2>
          </div>
          <MyBoard battle={b} game={game} />

          {settings.mode === 'ship' ? (
            <>
              <FleetStatus fleet={settings.fleet} sunk={new Set(b.mySunk.map((p) => p.k))} label={`${oppName}的艦隊`} />
              <FleetStatus fleet={settings.fleet} sunk={new Set(b.oppSunk.map((p) => p.k))} label="我的艦隊" />
            </>
          ) : (
            <>
              <div className="shape-ref">
                <ShapePreview shape={settings.shape} className="shape-preview--sm" />
                <p>
                  對手藏了 {total} 架「{settings.shape.name}」
                  <span className="muted">每架 {settings.shape.cells.length} 格，可以朝四個方向擺</span>
                </p>
              </div>
              <HeadTally found={game.found?.[uid] ?? 0} total={total} label="你找到的機頭" />
              <HeadTally found={game.found?.[opp] ?? 0} total={total} label={`${oppName}找到的機頭`} />
            </>
          )}

          <BattleLog battle={b} uid={uid} oppName={oppName} />
        </aside>
      </div>

      <Legend mode={b.mode} />
    </section>
  );
}

/** 飛機版「標示邊界」的說明：還推不出位置時，告訴玩家為什麼還沒框出來 */
function AutoMarkStatus({ on, deduced, headsFound }: { on: boolean; deduced: FoundPlane[]; headsFound: number }) {
  if (!headsFound) return null;
  if (!on) return <p className="hint automark-status">想讓系統幫你推理飛機位置、標出旁邊一定是空的格子，可以按上方的「標示邊界」。</p>;
  const pending = deduced.filter((d) => !d.known && d.options.length > 1);
  if (!pending.length) {
    return <p className="hint automark-status">找到的飛機位置都推出來了：紅框是飛機，淡淡的點一定是空的。</p>;
  }
  const list = pending.map((d) => `${coordLabel(d.head.x, d.head.y)} 的飛機還有 ${d.options.length} 種可能的方向`).join('、');
  return (
    <p className="hint automark-status">
      {list}，多開幾砲排除掉其他方向後就會框出來；淡淡的點是不管朝哪邊都一定空的格子。
    </p>
  );
}
