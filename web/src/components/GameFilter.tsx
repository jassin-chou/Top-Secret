import type { GameMode } from '@planehunt/shared';
import { MODE_NAME } from '../pages/Lobby';

/**
 * 依玩法篩選：一個下拉選單。
 * 手機上會跳出系統內建的選單，比一整排按鈕好選，也不佔版面。
 */
export function GameFilter<T extends 'all' | GameMode>({
  value,
  options,
  onChange,
  label = '玩法',
}: {
  value: T;
  options: readonly T[];
  onChange(v: T): void;
  label?: string;
}) {
  return (
    <label className="game-filter">
      <span className="game-filter-label">{label}</span>
      <span className="game-filter-box">
        <select value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map((o) => (
            <option key={o} value={o}>
              {o === 'all' ? '全部玩法' : MODE_NAME[o as GameMode]}
            </option>
          ))}
        </select>
        <svg className="game-filter-chevron" viewBox="0 0 12 8" aria-hidden="true">
          <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </label>
  );
}
