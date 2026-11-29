/**
 * 珠璣妙算的珠子：密碼用顏色編號字串表示（例如 "0425" = 紅藍黃紫）。
 * 每顆珠子除了顏色，中間也寫著顏色的字，色弱的玩家也分得出來。
 */
import { PEG_COLORS } from '@planehunt/shared';

/** 一顆珠子；color 是顏色編號，null 是空位 */
export function Peg({ color, size = 'md', hidden = false }: { color: number | null; size?: 'sm' | 'md' | 'lg'; hidden?: boolean }) {
  if (hidden) {
    return (
      <span className={`peg peg--${size} is-hidden`} aria-hidden="true">
        ?
      </span>
    );
  }
  if (color === null || !PEG_COLORS[color]) return <span className={`peg peg--${size} is-empty`} aria-hidden="true" />;
  const c = PEG_COLORS[color];
  return (
    <span className={`peg peg--${size}`} style={{ background: c.hex, color: c.ink }} aria-hidden="true">
      {c.name}
    </span>
  );
}

/** 一排珠子 */
export function PegRow({
  code,
  length,
  size = 'md',
  hidden = false,
  label,
}: {
  code: string | null;
  length: number;
  size?: 'sm' | 'md' | 'lg';
  hidden?: boolean;
  label?: string;
}) {
  const names = code ? [...code].map((c) => PEG_COLORS[Number(c)]?.name ?? '?').join('、') : '';
  return (
    <span className={`peg-row peg-row--${size}`} role="img" aria-label={label ?? (hidden || !code ? '還看不到的密碼' : `顏色：${names}`)}>
      {Array.from({ length }, (_, i) => (
        <Peg key={i} color={hidden || !code?.[i] ? null : Number(code[i])} size={size} hidden={hidden} />
      ))}
    </span>
  );
}

/** 結果小釘：黑釘 = 顏色和位置都對，白釘 = 顏色對位置不對 */
export function KeyPegs({ black, white, length }: { black: number; white: number; length: number }) {
  return (
    <span className="key-pegs" role="img" aria-label={`${black} 黑 ${white} 白`}>
      <span className="key-pegs-dots" style={{ gridTemplateColumns: `repeat(${Math.ceil(length / 2)}, auto)` }} aria-hidden="true">
        {Array.from({ length }, (_, i) => (
          <span key={i} className={`key-peg${i < black ? ' is-black' : i < black + white ? ' is-white' : ''}`} />
        ))}
      </span>
      <span className="key-pegs-text" aria-hidden="true">
        <b>{black}</b>黑<b>{white}</b>白
      </span>
    </span>
  );
}

/**
 * 選顏色：點調色盤把顏色放進下一個空位，點上面的珠子把它拿掉。
 */
export function PegPicker({
  value,
  length,
  colors,
  disabled = false,
  onChange,
}: {
  value: string;
  length: number;
  colors: number;
  disabled?: boolean;
  onChange(v: string): void;
}) {
  const slots = Array.from({ length }, (_, i) => value[i] ?? '');
  const put = (c: number) => {
    if (disabled || value.length >= length) return;
    onChange(value + String(c));
  };
  const removeAt = (i: number) => {
    if (disabled || !slots[i]) return;
    onChange(value.slice(0, i) + value.slice(i + 1));
  };
  return (
    <div className={`peg-picker${disabled ? ' is-disabled' : ''}`}>
      <div className="peg-slots">
        {slots.map((c, i) =>
          c ? (
            <button
              key={i}
              type="button"
              className="peg-slot"
              disabled={disabled}
              aria-label={`第 ${i + 1} 顆：${PEG_COLORS[Number(c)].name}色，點一下拿掉`}
              onClick={() => removeAt(i)}
            >
              <Peg color={Number(c)} size="lg" />
            </button>
          ) : (
            <span key={i} className="peg-slot is-empty" aria-label={`第 ${i + 1} 顆：還沒選`}>
              <Peg color={null} size="lg" />
            </span>
          ),
        )}
      </div>
      <div className="peg-palette" role="group" aria-label="選顏色">
        {Array.from({ length: colors }, (_, c) => (
          <button
            key={c}
            type="button"
            className="peg-swatch"
            disabled={disabled || value.length >= length}
            aria-label={`放入${PEG_COLORS[c].name}色`}
            onClick={() => put(c)}
          >
            <Peg color={c} size="md" />
          </button>
        ))}
        <button type="button" className="btn btn--quiet btn--small" disabled={disabled || !value} onClick={() => onChange(value.slice(0, -1))}>
          退一格
        </button>
      </div>
    </div>
  );
}
