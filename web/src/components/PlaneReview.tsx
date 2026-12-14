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

function Side({ who, sum }: { who: string; sum: ReviewSummary }) {
  return (
    <div className="review-side">
      <p className="review-who">{who}</p>
      <p className="review-score">
        <b>{sum.score}</b>
        <span> 分</span>
      </p>
      <ul className="review-facts">
        <li>
          打在最好的格子 <b>{sum.bestPicks}</b> / {sum.shots} 砲
        </li>
        {sum.luckiest !== null && sum.luckiestAt && (
          <li>
            最幸運的一砲：{coordLabel(sum.luckiestAt.x, sum.luckiestAt.y)}（當時只有 {pct(sum.luckiest)}）
          </li>
        )}
        {sum.sureHeads > 0 && <li>推到 100% 才打的機頭：{sum.sureHeads} 個</li>}
      </ul>
    </div>
  );
}

export function ReviewCard({ reviews, oppName }: { reviews: PlaneReviews | null; oppName: string }) {
  if (!reviews) {
    return (
      <section className="review-card" aria-busy="true">
        <h2>賽後覆盤</h2>
        <p className="muted">分析每一砲中…</p>
      </section>
    );
  }
  return (
    <section className="review-card">
      <h2>賽後覆盤</h2>
      <div className="review-sides">
        <Side who="你的推理分數" sum={summarizeReview(reviews.me)} />
        <Side who={`${oppName}的推理分數`} sum={summarizeReview(reviews.opp)} />
      </div>
      <p className="review-note">每一砲打的格子是機頭的機率，跟當時最有可能的格子比；每砲都打在最可能的地方就是 100 分。</p>
    </section>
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
