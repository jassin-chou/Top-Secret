/** 圖解教學共用的零件：示意圖下面的一句話、按鈕列、二選一的切換 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export type Tone = 'info' | 'good' | 'bad';

/** 操作之後的回應：發生了什麼、代表什麼 */
export function Say({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <p className={`lesson-say is-${tone}`} role="status">
      <span>{children}</span>
    </p>
  );
}

export function Tools({ children }: { children: ReactNode }) {
  return <div className="lesson-tools">{children}</div>;
}

export function Tool({ onClick, disabled, main, children }: { onClick(): void; disabled?: boolean; main?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={`btn btn--small${main ? '' : ' btn--outline'}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

/** 兩種規則切換看差別 */
export function Switch<T extends string>({ label, options, value, onChange }: { label: string; options: Array<[NoInfer<T>, string]>; value: T; onChange(v: NoInfer<T>): void }) {
  return (
    <div className="lesson-switch" role="group" aria-label={label}>
      {options.map(([v, name]) => (
        <button key={v} type="button" className={v === value ? 'is-on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** 過一下子再做一件事（換了步驟、關掉視窗就取消） */
export function useLater() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (fn: () => void, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  };
}

/** 按「再來一次」就整個重新開始 */
export function useRestart(): [key: number, restart: () => void] {
  const [key, setKey] = useState(0);
  return [key, () => setKey((k) => k + 1)];
}

export const pickOne = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];
