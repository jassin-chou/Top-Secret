/** 對對碰的牌：牌面（圖案、字、撲克牌）和會翻面的牌 */
import { useEffect, useState, type CSSProperties } from 'react';
import { isTwin, pairKind, pairsBack, pairsCardText, pokerCard, type PairsSettings } from '@planehunt/shared';
import { layText } from './layText';
import { useArt } from './useArt';

/** 牌的長相：牌庫、怎樣算一對、是不是單色、牌背顏色 */
export type PairLook = Pick<PairsSettings, 'face' | 'match' | 'mono' | 'back'>;

/** 撲克牌花色：紅心、方塊、黑桃、梅花 */
const SUIT_PATHS = [
  'M24 42C10 32 5 26 5 18 5 7 18 5 24 14 30 5 43 7 43 18c0 8-5 14-19 24z',
  'M24 4 40 24 24 44 8 24z',
  'M24 4c13 11 19 17 19 25 0 9-11 12-16 5 .5 5 2 7.500 5 10H16c3-2.500 4.500-5 5-10-5 7-16 4-16-5C5 21 11 15 24 4z',
  'M24 4a9.500 9.500 0 0 1 8 14.600A9.500 9.500 0 1 1 27.500 34c.5 4.500 2 7.500 5 10h-17c3-2.500 4.500-5.500 5-10A9.500 9.500 0 1 1 16 18.600 9.500 9.500 0 0 1 24 4z',
];

const INK = '#2b3446';
const mix = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, #ffffff)`;

/** 數字、注音的顏色：相鄰的差很多，深淺固定，都看得清楚 */
const numberColor = (n: number) => `hsl(${(n * 137) % 360} 60% 38%)`;

/** 顏色陷阱：字的顏色一定跟意思不一樣（只用深色，看得清楚） */
const TRICKY = [0, 3, 5, 6, 8, 9];
const trickyInk = (colors: string[], kind: number) => {
  const inks = TRICKY.filter((i) => i !== kind);
  return colors[inks[(kind * 2 + 1) % inks.length]];
};

/** 答案那張牌的底色淡淡的，看得出是另一半 */
const frontClass = (v: number | undefined, look: PairLook) => `pr-front${v !== undefined && v % 2 && !isTwin(look) && look.match !== 'shadow' ? ' is-answer' : ''}`;

/** 牌面。v 是牌的編號 */
export function PairFace({ v, look }: { v: number; look: PairLook }) {
  const art = useArt();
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
  const text = pairsCardText(look, v);
  if (text !== null) {
    const { lines, size } = layText(text);
    const color = look.face === 'number' || look.face === 'zhuyin' ? (look.mono ? one : numberColor(kind)) : look.face === 'stroop' && art ? trickyInk(art.STROOP_COLORS, kind) : INK;
    return (
      <b className="pr-text" style={{ '--ts': size, color } as CSSProperties}>
        {lines.map((line, i) => (
          <span key={i}>{line}</span>
        ))}
      </b>
    );
  }
  const icon = art?.ART[look.face]?.[kind];
  if (!icon) return null;
  const [a, b = a, c = b, d = c] = icon.c;
  const colors = look.mono
    ? { '--a': one, '--b': mix(one, 40), '--c': mix(one, 68), '--d': mix(one, 22), '--k': `color-mix(in srgb, ${one} 45%, #000000)` }
    : { '--a': a, '--b': b, '--c': c, '--d': d, '--k': INK };
  const shadow = look.match === 'shadow' && v % 2;
  return (
    <svg className={`pr-icon${icon.fit ? ` pr-icon--${icon.fit}` : ''}${shadow ? ' pr-icon--shadow' : ''}`} viewBox="0 0 48 48" style={colors as CSSProperties} aria-hidden="true">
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
        <span className={frontClass(v, look)}>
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
  useArt(); // 還蓋著就先下載圖，翻開才不會空白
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
        <span className={frontClass(face, look)}>{face !== undefined && <PairFace v={face} look={look} />}</span>
      </span>
    </button>
  );
}
