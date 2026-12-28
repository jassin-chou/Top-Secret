/** 三重奏的牌：每個數字一個顏色，比較好記；背面是三條線，或寫著「最小」「最大」 */
import type { CSSProperties } from 'react';
import { TRIO_LUCKY, trioLinks, type TrioSettings } from '@planehunt/shared';

const COLORS = ['#d9464b', '#d8650f', '#a87900', '#4f8f1d', '#0b8a7b', '#1f86bd', '#8a5200', '#3b6bc4', '#6550c7', '#9a41b8', '#c43a80', '#55647a'];

export const trioColor = (v: number) => COLORS[v - 1] ?? COLORS[0];

interface Props {
  v?: number | null;
  rule?: TrioSettings['rule'];
  /** 蓋著的時候寫在牌背上的字 */
  back?: string;
  className?: string;
}

export function TrioCard({ v, rule, back, className = '' }: Props) {
  if (!v) {
    return (
      <span className={`tr-card is-back ${className}`} aria-hidden="true">
        {back ?? (
          <svg viewBox="0 0 24 24">
            <path d="M6 7h12M6 12h12M6 17h12" />
          </svg>
        )}
      </span>
    );
  }
  return (
    <span className={`tr-card${v === TRIO_LUCKY ? ' is-lucky' : ''} ${className}`} style={{ '--tc': trioColor(v) } as CSSProperties}>
      <b>{v}</b>
      {/* 進階規則：下面的小字是有關聯的數字 */}
      {rule === 'spicy' && <small>{v === TRIO_LUCKY ? '★' : trioLinks(v).join('・')}</small>}
    </span>
  );
}

/** 小小一個數字，顏色跟牌一樣 */
export function TrioNum({ v }: { v: number }) {
  return (
    <span className="tr-num" style={{ '--tc': trioColor(v) } as CSSProperties}>
      {v}
    </span>
  );
}

/** 收下的三條：一個數字代表一組 */
export function TrioWon({ won }: { won: number[] }) {
  if (!won.length) return null;
  return (
    <span className="tr-won" aria-label={`收下 ${won.join('、')}`}>
      {won.map((v) => (
        <span key={v} className="tr-won-chip" style={{ '--tc': trioColor(v) } as CSSProperties}>
          {v}
        </span>
      ))}
    </span>
  );
}
