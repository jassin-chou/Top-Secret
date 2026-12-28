/** 全站熱門遊戲：第一名一張大卡片，後面幾名各一行；點了就去開那種遊戲 */
import type { Popular } from '@planehunt/shared';
import { MODE_GOAL, MODE_NAME } from '../../lib/modes';
import { ModeArt } from '../ModeArt';

/** 只推薦前幾名，不用全部列出來 */
const SHOWN = 5;

export function PopularGames({ popular }: { popular: Popular }) {
  const [top, ...rest] = popular.games.slice(0, SHOWN);
  if (!top) return <p className="history-empty">最近還沒有人玩。開一局，你就是第一個！</p>;
  return (
    <section className="pop" aria-label="熱門遊戲">
      <p className="hint lb-intro">{popular.recent ? '最近 7 天，全站最多人玩的遊戲' : '到目前為止，全站最多人玩的遊戲'}</p>
      <a href={`#/new/${top.mode}`} className="pop-top">
        <span className="pop-art" data-mode={top.mode} aria-hidden="true">
          <ModeArt mode={top.mode} />
        </span>
        <span className="pop-text">
          <span className="pop-badge">第 1 名</span>
          <span className="pop-name">{MODE_NAME[top.mode]}</span>
          <span className="pop-goal">{MODE_GOAL[top.mode]}</span>
        </span>
        <span className="pop-side">
          <span className="pop-plays">{top.plays} 人次</span>
          <span className="btn pop-go">開始玩</span>
        </span>
      </a>
      {rest.length > 0 && (
        <ol className="pop-list" start={2}>
          {rest.map((g, i) => (
            <li key={g.mode}>
              <a href={`#/new/${g.mode}`} className="pop-row">
                <span className={`lb-rank${i < 2 ? ` lb-rank--${i + 2}` : ''}`} aria-label={`第 ${i + 2} 名`}>
                  {i + 2}
                </span>
                <span className="pop-art" data-mode={g.mode} aria-hidden="true">
                  <ModeArt mode={g.mode} />
                </span>
                <span className="pop-text">
                  <span className="pop-name">{MODE_NAME[g.mode]}</span>
                  <span className="pop-goal">{MODE_GOAL[g.mode]}</span>
                </span>
                <span className="pop-plays">{g.plays} 人次</span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
