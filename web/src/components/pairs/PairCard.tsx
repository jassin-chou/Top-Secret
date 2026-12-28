/** 對對碰的牌：牌面（圖案、撲克牌、數字）和會翻面的牌 */
import { useEffect, useState, type CSSProperties } from 'react';
import { pairKind, pairsBack, pokerCard, type PairsFace, type PairsSettings } from '@planehunt/shared';
import { ANIMAL, FRUIT, SHAPE, SUIT_PATHS, type PairIcon } from './art';

const ICONS: Partial<Record<PairsFace, PairIcon[]>> = { fruit: FRUIT, animal: ANIMAL, shape: SHAPE };

/** 牌的長相：牌面、是不是單色、牌背顏色 */
export type PairLook = Pick<PairsSettings, 'face' | 'mono' | 'back'>;

const mix = (color: string, other: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, ${other})`;

/** 數字的顏色：相鄰的數字差很多，深淺固定，都看得清楚 */
const numberColor = (n: number) => `hsl(${(n * 137) % 360} 60% 38%)`;

/** 牌面。v 是牌的編號 */
export function PairFace({ v, look }: { v: number; look: PairLook }) {
  const kind = pairKind(v);
  const one = pairsBack(look.back).hex;
  if (look.face === 'poker') {
    const { rank, suit } = pokerCard(v);
    return (
      <span className={`pr-poker${suit < 2 ? ' is-red' : ''}`}>
        <b>{rank}</b>
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path d={SUIT_PATHS[suit]} fill="currentColor" />
        </svg>
      </span>
    );
  }
  if (look.face === 'number') {
    return (
      <b className="pr-number" style={{ color: look.mono ? one : numberColor(kind) }}>
        {kind + 1}
      </b>
    );
  }
  const icon = ICONS[look.face]?.[kind];
  if (!icon) return null;
  const [a, b = a, c = b] = icon.c;
  const colors = look.mono ? { '--a': one, '--b': mix(one, '#ffffff', 40), '--c': mix(one, '#ffffff', 68), '--k': mix(one, '#000000', 45) } : { '--a': a, '--b': b, '--c': c, '--k': '#2b3446' };
  return (
    <svg className="pr-icon" viewBox="0 0 48 48" style={colors as CSSProperties} aria-hidden="true">
      {icon.art}
    </svg>
  );
}

/** 一張不會翻的小牌（說明、設定、收下的牌）；不給 v 就是牌背 */
export function MiniPair({ v, look, className = '' }: { v?: number; look: PairLook; className?: string }) {
  return (
    <span className={`pr-mini ${className}`} style={{ '--bk': pairsBack(look.back).hex } as CSSProperties} aria-hidden="true">
      {v === undefined ? (
        <span className="pr-back" />
      ) : (
        <span className="pr-front">
          <PairFace v={v} look={look} />
        </span>
      )}
    </span>
  );
}

interface CardProps {
  look: PairLook;
  /** 翻開時的牌；沒翻開就不給 */
  v?: number;
  className?: string;
  disabled?: boolean;
  label: string;
  onClick?(): void;
}

/** 桌上的牌：給了 v 就翻到正面，拿掉就翻回去 */
export function PairCard({ look, v, className = '', disabled, label, onClick }: CardProps) {
  // 翻回去的動畫播完之前，正面還要留著；播完就清掉
  const [shown, setShown] = useState(v);
  useEffect(() => {
    if (v !== undefined) {
      setShown(v);
      return;
    }
    const t = setTimeout(() => setShown(undefined), 350);
    return () => clearTimeout(t);
  }, [v]);
  const face = v ?? shown;
  return (
    <button
      type="button"
      className={`pr-card${v !== undefined ? ' is-up' : ''} ${className}`}
      style={{ '--bk': pairsBack(look.back).hex } as CSSProperties}
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
    >
      <span className="pr-turn">
        <span className="pr-back" />
        <span className="pr-front">{face !== undefined && <PairFace v={face} look={look} />}</span>
      </span>
    </button>
  );
}
