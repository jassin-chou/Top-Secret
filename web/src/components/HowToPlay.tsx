/**
 * 「怎麼玩」彈窗：一步一張可以動手操作的圖解（內容在 howto/，打開時才下載）。
 * 手機上從下面滑出來，「上一步、下一步」固定在最下面。按 Esc 或點外面都能關。
 */
import { Suspense, lazy, useEffect, useRef } from 'react';
import type { GameMode } from '@planehunt/shared';
import { MODE_NAME } from '../lib/modes';

const Lessons = lazy(() => import('./howto/lessons'));

export function HowToPlay({ mode, onClose }: { mode: GameMode | null; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (mode && !d.open) d.showModal();
    if (!mode && d.open) d.close();
  }, [mode]);

  return (
    <dialog
      ref={ref}
      className="modal modal--lessons"
      aria-labelledby="howto-title"
      onClose={onClose}
      onClick={(e) => {
        // 點到內容以外（背景）就關閉
        if (e.target === ref.current) onClose();
      }}
    >
      {mode && (
        <div className="howto">
          <header className="modal-head">
            <h2 id="howto-title">{MODE_NAME[mode]}怎麼玩</h2>
            <button type="button" className="modal-close" aria-label="關閉說明" onClick={onClose}>
              ×
            </button>
          </header>
          <Suspense fallback={<p className="loading">準備圖解…</p>}>
            <Lessons key={mode} mode={mode} onClose={onClose} />
          </Suspense>
        </div>
      )}
    </dialog>
  );
}
