/** 裁頭貼的彈窗：拖曳照片調整位置，滑桿或兩指縮放 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Square } from '../../lib/avatar';
import { Modal } from '../Modal';

/** 圓框在畫面上的大小 */
const VIEW = 240;
const MAX_ZOOM = 4;

interface View {
  /** 圓框中心對到照片的哪一點（照片的像素） */
  x: number;
  y: number;
  zoom: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 一個照片像素在畫面上是幾 px；zoom = 1 時照片的短邊剛好填滿圓框 */
const scaleOf = (img: HTMLImageElement, zoom: number) => (VIEW / Math.min(img.naturalWidth, img.naturalHeight)) * zoom;

/** 照片一定要蓋滿圓框，不能拖出空白 */
function fit(img: HTMLImageElement, v: View): View {
  const zoom = clamp(v.zoom, 1, MAX_ZOOM);
  const half = VIEW / 2 / scaleOf(img, zoom);
  return { zoom, x: clamp(v.x, half, img.naturalWidth - half), y: clamp(v.y, half, img.naturalHeight - half) };
}

interface Props {
  img: HTMLImageElement;
  busy: boolean;
  error: string;
  onUse(part: Square): void;
  onClose(): void;
}

export function AvatarCrop({ img, busy, error, onUse, onClose }: Props) {
  // 直的照片，臉通常在上半部
  const [view, setView] = useState(() => fit(img, { x: img.naturalWidth / 2, y: img.naturalHeight * 0.4, zoom: 1 }));
  const scale = scaleOf(img, view.zoom);
  const move = (dx: number, dy: number) => setView((v) => fit(img, { ...v, x: v.x - dx / scaleOf(img, v.zoom), y: v.y - dy / scaleOf(img, v.zoom) }));

  /** 正按在照片上的手指（或滑鼠） */
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const gap = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const onMove = (e: PointerEvent) => {
    const from = fingers.current.get(e.pointerId);
    if (!from) return;
    const before = fingers.current.size === 2 ? gap() : 0;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const n = fingers.current.size;
    move((e.clientX - from.x) / n, (e.clientY - from.y) / n);
    if (before) {
      const ratio = gap() / before;
      setView((v) => fit(img, { ...v, zoom: v.zoom * ratio }));
    }
  };
  const onUp = (e: PointerEvent) => fingers.current.delete(e.pointerId);
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.key];
    if (!step) return;
    e.preventDefault();
    move(step[0], step[1]);
  };

  // 照片直接沿用已經載好的那張，不用再讀一次
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    img.alt = '';
    img.draggable = false;
    frame.current?.replaceChildren(img);
  }, [img]);
  useEffect(() => {
    img.style.width = `${img.naturalWidth * scale}px`;
    img.style.transform = `translate(${VIEW / 2 - view.x * scale}px, ${VIEW / 2 - view.y * scale}px)`;
  }, [img, scale, view]);

  const use = () => {
    const side = VIEW / scale;
    onUse({ x: view.x - side / 2, y: view.y - side / 2, side });
  };

  return (
    <Modal open title="調整頭貼" className="crop-modal" onClose={onClose}>
      <div
        ref={frame}
        className="crop-frame"
        style={{ width: VIEW, height: VIEW }}
        role="group"
        aria-label="拖曳照片調整位置，也可以用方向鍵"
        tabIndex={0}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <label className="crop-zoom">
        放大
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={view.zoom}
          onChange={(e) => setView((v) => fit(img, { ...v, zoom: Number(e.target.value) }))}
        />
      </label>
      <button type="button" className="btn btn--wide" disabled={busy} onClick={use}>
        {busy ? '上傳中…' : '用這張'}
      </button>
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
      <p className="hint">其他玩家都看得到，也會出現在排行榜上。</p>
    </Modal>
  );
}
