/**
 * 跳棋的棋子顏色：一格一格的色票，點一下就選。
 * 別人已經在用的顏色會打斜線、不能選（電腦用的可以，會跟電腦交換）。
 * 選過的顏色記在這台裝置上，下次開跳棋會自動換成它。
 */
import { PEG_PALETTE, pegColor } from '@planehunt/shared';

const PREF_KEY = 'ph-peg-color';

export function preferredPegColor(): string | null {
  try {
    return pegColor(localStorage.getItem(PREF_KEY))?.key ?? null;
  } catch {
    return null;
  }
}

export function savePegColor(key: string) {
  try {
    localStorage.setItem(PREF_KEY, key);
  } catch {
    // 存不了就算了，只是下次不會記得
  }
}

interface Props {
  value: string;
  onPick(key: string): void;
  /** 別人在用的顏色：key → 誰在用 */
  taken?: Record<string, string>;
  disabled?: boolean;
  label: string;
}

export function PegColorPicker({ value, onPick, taken = {}, disabled = false, label }: Props) {
  return (
    <div className="pegcolor-picker" role="radiogroup" aria-label={label}>
      {PEG_PALETTE.map((c) => {
        const by = taken[c.key];
        const on = c.key === value;
        return (
          <button
            key={c.key}
            type="button"
            role="radio"
            aria-checked={on}
            className={`pegcolor-swatch${on ? ' is-on' : ''}${by ? ' is-taken' : ''}`}
            style={{ ['--swatch' as string]: c.hex }}
            disabled={disabled || (!!by && !on)}
            title={by ? `${c.name}（${by} 在用）` : c.name}
            aria-label={by ? `${c.name}，${by} 在用` : c.name}
            onClick={() => onPick(c.key)}
          >
            <span className="pegcolor-swatch-dot" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
