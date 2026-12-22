/** 對戰畫面的零件：兩張棋盤、戰況、提醒。兩種風格都用這些，只是排的位置不同 */
import { cellKey, coordLabel } from '@planehunt/shared';
import { Board } from '../../components/Board';
import { EmptyHint, Highlight, PencilMark, PieceShape, ShotMark } from '../../components/marks';
import { RematchActions, ResultModal } from '../../components/ResultModal';
import { resultText, type BattleProps, type BattleState } from './useBattle';

/** 對手的棋盤：點格子開火 */
export function EnemyBoard({ battle: b }: { battle: BattleState }) {
  return (
    <Board
      size={b.size}
      label={`${b.oppName}的${b.area}，${b.myTurn ? '輪到你開火' : '等待對手'}`}
      interactive={b.playing}
      cursor={b.cursor}
      onCursorChange={b.setCursor}
      onHover={b.setHover}
      onActivate={b.onActivate}
      describeCell={(c) => {
        const s = b.shotAt.get(cellKey(c.x, c.y));
        return s ? `已打過，${resultText(s, b.settings)}` : b.marks.includes(`${c.x},${c.y}`) ? '有你的筆記' : '尚未開火';
      }}
    >
      {b.enemyReveal.map((p, i) =>
        b.mySunk.some((sp) => sp.k === i) ? null : (
          <PieceShape key={`r${i}`} mode={b.mode} plane={p} shape={b.shapes[i]} variant="reveal" />
        ),
      )}
      {b.sunkPlaced.map((sp, i) => (
        <PieceShape key={`s${i}`} mode={b.mode} plane={sp.plane} shape={sp.shape} variant="sunk" />
      ))}
      {b.knownPlanes.map((kp, i) => (
        <PieceShape key={`k${i}`} mode={b.mode} plane={kp.plane} shape={kp.shape} variant="sunk" headLabel={false} />
      ))}
      {b.emptyAround.map((c) => (
        <EmptyHint key={`e${c.x},${c.y}`} cell={c} />
      ))}
      {b.aim && <Highlight cell={b.aim} kind={b.aimValid ? 'aim' : 'blocked'} onPiece={b.onEnemyPiece(b.aim)} />}
      {b.marks.map((k) => {
        const [x, y] = k.split(',').map(Number);
        return b.shotAt.has(cellKey(x, y)) ? null : <PencilMark key={k} cell={{ x, y }} />;
      })}
      {b.myShots.map((s) => (
        <ShotMark key={s.n} shot={s} fresh={s.n === b.lastN} onPiece={b.onEnemyPiece(s)} />
      ))}
    </Board>
  );
}

/** 自己的棋盤：看對手打了哪裡 */
export function MyBoard({ battle: b, game }: { battle: BattleState; game: BattleProps['game'] }) {
  return (
    <Board size={b.size} label={`我的${b.area}`} variant="side">
      {b.myPieces.map((p, i) => (
        <PieceShape key={i} mode={b.mode} plane={p} shape={b.shapes[i]} variant={b.oppSunk.some((sp) => sp.k === i) ? 'sunk' : 'mine'} />
      ))}
      {game.last && game.last.by === b.opp && <Highlight cell={game.last} kind="last" onPiece={game.last.r !== 'miss'} />}
      {b.oppShots.map((s) => (
        <ShotMark key={s.n} shot={s} fresh={s.n === b.lastN} onPiece />
      ))}
    </Board>
  );
}

/** 戰況紀錄：最近幾發。oppName 是列表裡怎麼稱呼對手（位置小的時候用短的） */
export function BattleLog({ battle: b, uid, oppName }: { battle: BattleState; uid: string; oppName: string }) {
  return (
    <div className="log">
      <h3>戰況紀錄</h3>
      {b.log.length === 0 ? (
        <p className="muted">還沒有人開火。</p>
      ) : (
        <ol>
          {b.log.map((s) => (
            <li key={s.n} className={`log-item log-item--${s.r}`}>
              <span className="log-who">{s.by === uid ? '你' : oppName}</span>
              <span className="log-at">{coordLabel(s.x, s.y)}</span>
              <span className="log-res">{resultText(s, b.settings, s.by !== uid)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** 一局結束：勝負彈窗；關掉之後留「再來一局」「看結果」 */
export function BattleResult({ battle: b, game, uid, act, onLeave }: { battle: BattleState } & BattleProps) {
  const { result } = b;
  const shared = { game, uid, act, onLeave };
  return (
    <>
      {b.finished && !result.open && (
        <RematchActions
          {...shared}
          extra={
            <button type="button" className="btn btn--outline" onClick={result.reopen}>
              看結果
            </button>
          }
        />
      )}
      <ResultModal {...shared} reason={b.reason} open={result.open} onClose={result.close}>
        {b.myShots.length > 0 && (
          <p className="result-stats">
            你開了 {b.myShots.length} 砲，打中 {b.myHits} 砲
          </p>
        )}
      </ResultModal>
    </>
  );
}

/** 打中機頭後的提醒：這架已經算找到了，但整架飛機不會自動顯示 */
export function HeadHitNote({ battle: b }: { battle: BattleState }) {
  if (!b.headHit) return null;
  const options = b.headInfo ? (b.headInfo.known ? 1 : b.headInfo.options.length) : 0;
  let more: string;
  if (!b.autoMark) {
    more = '機頭只有一格，看不出飛機朝哪邊，所以整架不會自動顯示，機身也不用再打。想讓系統幫你推出位置，可以開「標示邊界」。';
  } else if (options === 1) {
    more = '整架的位置推出來了，已經標在棋盤上；旁邊淡淡的點一定是空的。';
  } else {
    more = `機頭只有一格，這架飛機還有 ${options} 種可能的方向，所以還沒標出整架。多打幾砲把其他方向排除掉，就會自動標出來。`;
  }
  return (
    <p className="headhit-note" role="status">
      <b>命中 {coordLabel(b.headHit.x, b.headHit.y)} 的機頭，這架算找到了！</b>
      {more}
    </p>
  );
}
