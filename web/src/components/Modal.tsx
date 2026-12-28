/** 有標題和關閉按鈕的彈窗；點外面或按 Esc 也會關 */
import { useEffect, useId, useRef, type ReactNode } from 'react';

export function Modal({ open, title, onClose, className = '', children }: { open: boolean; title: string; onClose(): void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`modal modal--narrow ${className}`}
      aria-labelledby={titleId}
      // 彈窗裡再開的彈窗關掉時，不要連這個一起關
      onClose={(e) => e.target === ref.current && onClose()}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="modal-body">
          <header className="modal-head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="modal-close" aria-label="關閉" onClick={onClose}>
              ×
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
