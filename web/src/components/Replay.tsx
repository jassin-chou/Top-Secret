/** 逐步重播：記著播到第幾步，和一排播放按鈕＋拖曳條 */
import { useEffect, useState } from 'react';

export function useReplay(total: number, stepMs: number) {
  const [step, setStep] = useState(total);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (step >= total) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setStep((s) => s + 1), stepMs);
    return () => clearTimeout(t);
  }, [playing, step, total, stepMs]);
  return {
    total,
    step,
    playing,
    go(n: number) {
      setPlaying(false);
      setStep(Math.max(0, Math.min(total, n)));
    },
    toggle() {
      if (step >= total) setStep(0);
      setPlaying((p) => !p);
    },
  };
}

/** unit：手、步、回合 */
export function ReplayControls({ replay, unit }: { replay: ReturnType<typeof useReplay>; unit: string }) {
  const { total, step, playing, go, toggle } = replay;
  if (!total) return null;
  const jump = (label: string, sign: string, to: number, disabled: boolean) => (
    <button type="button" className="btn btn--outline btn--small" onClick={() => go(to)} disabled={disabled} aria-label={label}>
      {sign}
    </button>
  );
  return (
    <div className="replay-controls">
      <div className="replay-buttons">
        {jump('回到開局', '⏮', 0, step === 0)}
        {jump('上一步', '◀', step - 1, step === 0)}
        <button type="button" className="btn btn--small replay-play" onClick={toggle}>
          {playing ? '暫停' : step >= total ? '從頭播放' : '播放'}
        </button>
        {jump('下一步', '▶', step + 1, step === total)}
        {jump('跳到最後', '⏭', total, step === total)}
      </div>
      <label className="replay-slider">
        <span className="replay-count">
          第 <b>{step}</b> / {total} {unit}
        </span>
        <input type="range" min={0} max={total} value={step} onChange={(e) => go(Number(e.target.value))} aria-label={`拖曳到第幾${unit}`} />
      </label>
    </div>
  );
}
