/** 達文西密碼的牌：黑底白字、白底黑字，中間一條線；蓋著的只看得到顏色 */
import type { ReactNode } from 'react';
import { dvLabel, dvSlots, tileColor, tileValue } from '@planehunt/shared';

interface TileProps {
  c: 0 | 1;
  /** 牌上的數字；null 是蓋著 */
  v: number | null;
  /** 自己的牌被猜中、攤開了 */
  open?: boolean;
  className?: string;
  children?: ReactNode;
}

export function DvTile({ c, v, open, className = '', children }: TileProps) {
  return (
    <span className={`dv-tile ${c ? 'is-white' : 'is-black'}${v === null ? ' is-hidden' : ''}${open ? ' is-open' : ''} ${className}`}>
      {v === null ? <span className="dv-mark">?</span> : <b>{dvLabel(v)}</b>}
      {children}
    </span>
  );
}

export const tileName = (c: 0 | 1, v?: number | null) => `${c ? '白色' : '黑色'}${v === null || v === undefined ? '' : `的 ${dvLabel(v)}`}`;

/** 選新的牌要插在哪裡：可以放的空隙都有一個按鈕 */
export function SlotPicker({ row, tile, disabled, onPick }: { row: number[]; tile: number; disabled?: boolean; onPick(at: number): void }) {
  const slots = dvSlots(row, tile);
  const gap = (at: number) =>
    slots.includes(at) && (
      <button key={`s${at}`} type="button" className="dv-slot" disabled={disabled} onClick={() => onPick(at)} aria-label={`放在第 ${at + 1} 個位置`}>
        +
      </button>
    );
  return (
    <div className="dv-slots">
      {row.map((t, i) => [gap(i), <DvTile key={i} c={tileColor(t)} v={tileValue(t)} />])}
      {gap(row.length)}
    </div>
  );
}
