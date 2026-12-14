/**
 * 飛機版的賽後覆盤：
 * - ReviewCard：雙方的推理分數、最佳選擇、最幸運的一砲
 * - OddsLayer：畫在棋盤上的「每一格是機頭的機率」（越黃越可能）
 * 算法在 shared/src/review.ts，伺服器頒獎牌用的是同一份。
 */
import { useEffect, useState } from 'react';
import {
  coordLabel,
  reviewShots,
  summarizeReview,
  type Cell,
  type PlaneSettings,
  type ReviewSummary,
  type Shot,
  type ShotReview,
} from '@planehunt/shared';

export interface PlaneReviews {
  me: ShotReview[];
  opp: ShotReview[];
}

/** 機率顯示成百分比：很小的時候不要變成 0% */
export function pct(p: number): string {
  if (p >= 0.9999) return '100%';
  if (p <= 0) return '0%';
  if (p < 0.01) return '不到 1%';
  return `${Math.round(p * 100)}%`;
}

/** 算雙方每一砲的覆盤。大棋盤可能要一下子，所以畫面先出來、再慢慢算 */
export function usePlaneReviews(settings: PlaneSettings | null, me: Shot[], opp: Shot[]): PlaneReviews | null {
  const [out, setOut] = useState<PlaneReviews | null>(null);
  useEffect(() => {
    setOut(null);
    if (!settings) return;
    const t = setTimeout(() => {
      setOut({ me: reviewShots(settings, me), opp: reviewShots(settings, opp) });
    }, 30);
    return () => clearTimeout(t);
  }, [settings, me, opp]);
  return out;
}

/** 覆盤卡片的一邊：名字、大大的分數、分數條，下面幾個短標籤 */
export interface ReviewSideData {
  who: string;
  score: number;
  chips: Array<{ text: string; title?: string; tone?: 'good' | 'lucky' }>;
}

function Side({ side }: { side: ReviewSideData }) {
  return (
    <div className="review-side">
      <p className="review-who">{side.who}</p>
      <p className="review-score">
        <b>{side.score}</b> 分
      </p>
      <span className="review-bar" aria-hidden="true">
        <span style={{ width: `${side.score}%` }} />
      </span>
      {side.chips.length > 0 && (
        <ul className="review-chips">
          {side.chips.map((c) => (
            <li key={c.text} className={c.tone ? `is-${c.tone}` : undefined} title={c.title}>
              {c.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 賽後覆盤卡片（飛機版、幾A幾B 共用）；sides 還在算的時候傳 null */
export function ReviewScores({ sides }: { sides: ReviewSideData[] | null }) {
  return (
    <section className="review-card" aria-busy={!sides}>
      <h2>賽後推理分數</h2>
      {sides ? (
        <div className="review-sides">
          {sides.map((s) => (
            <Side key={s.who} side={s} />
          ))}
        </div>
      ) : (
        <p className="muted">分析中…</p>
      )}
    </section>
  );
}

/** 飛機版：一方的摘要變成短標籤 */
function planeSide(who: string, sum: ReviewSummary): ReviewSideData {
  const chips: ReviewSideData['chips'] = [
    { text: `最佳選擇 ${sum.bestPicks}/${sum.shots}`, title: '打在當時機率最高的格子', tone: sum.bestPicks > 0 ? 'good' : undefined },
  ];
  if (sum.sureHeads > 0) chips.push({ text: `必中機頭 ${sum.sureHeads}`, title: '推到 100% 一定是機頭才開火' });
  // 機率夠低才算幸運：機率本來就高的命中不用特別提
  if (sum.luckiest !== null && sum.luckiestAt && sum.luckiest < 0.2) {
    chips.push({
      text: `幸運一擊 ${coordLabel(sum.luckiestAt.x, sum.luckiestAt.y)}（${pct(sum.luckiest)}）`,
      title: '當時機率很低卻打中機頭',
      tone: 'lucky',
    });
  }
  return { who, score: sum.score, chips };
}

export function ReviewCard({ reviews, oppName }: { reviews: PlaneReviews | null; oppName: string }) {
  return (
    <ReviewScores
      sides={reviews ? [planeSide('你', summarizeReview(reviews.me)), planeSide(oppName, summarizeReview(reviews.opp))] : null}
    />
  );
}

/**
 * 棋盤上的機率：越黃越可能是機頭，數字是百分比。
 * chosen：這一砲實際打的格子；best：當時機率最高的格子。
 */
export function OddsLayer({
  size,
  odds,
  shot,
  chosen,
  best,
}: {
  size: number;
  odds: Float64Array;
  shot: Set<number>;
  chosen: Cell | null;
  best: Cell[];
}) {
  let max = 0;
  for (let i = 0; i < odds.length; i++) if (!shot.has(i) && odds[i] > max) max = odds[i];
  const cells = [];
  for (let i = 0; i < odds.length; i++) {
    const p = odds[i];
    if (shot.has(i) || p <= 0) continue;
    const x = i % size;
    const y = (i - x) / size;
    const strength = max > 0 ? p / max : 0;
    cells.push(
      <g key={i}>
        <rect x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} className="odds-cell" style={{ opacity: 0.12 + 0.7 * strength }} />
        {p >= 0.01 && (
          <text x={x + 0.5} y={y + 0.62} className="odds-text" textAnchor="middle">
            {Math.round(p * 100)}
          </text>
        )}
      </g>,
    );
  }
  return (
    <g className="odds-layer" aria-hidden="true">
      {cells}
      {best.map((c) => (
        <rect key={`b${c.x},${c.y}`} x={c.x + 0.06} y={c.y + 0.06} width={0.88} height={0.88} className="odds-best" />
      ))}
      {chosen && <rect x={chosen.x + 0.02} y={chosen.y + 0.02} width={0.96} height={0.96} className="odds-chosen" />}
    </g>
  );
}

/** 戰況紀錄裡每一砲後面的小字：「12%」，打在最好的格子加 ★ */
export function OddsTag({ r }: { r: ShotReview | undefined }) {
  if (!r) return null;
  return (
    <span className={`log-odds${r.isBest ? ' is-best' : ''}`} title={r.isBest ? '當時最好的選擇' : `當時最好的是 ${pct(r.best)}`}>
      {r.isBest ? '★ ' : ''}
      {pct(r.p)}
    </span>
  );
}
