/**
 * 對對碰的桌面：n 張牌要排幾欄、每張多寬，才能在這個畫面裡放到最大、又不用往下滑。
 * 桌面下方要留多少（工具列、聊天列）寫在 CSS 的 scroll-margin-bottom。
 */
import { useLayoutEffect, useRef, useState } from 'react';

/** 高 ÷ 寬 */
export const CARD_RATIO = 1.3;
const GAP = 6;
const MAX_WIDTH = 104;
/** 再小就很難點，寧可往下滑 */
const MIN_WIDTH = 34;

export function bestGrid(n: number, width: number, height: number): { cols: number; w: number } {
  let best = { cols: 4, w: 0, score: 0 };
  for (let cols = 3; cols <= Math.min(n, 13); cols++) {
    const rows = Math.ceil(n / cols);
    const w = Math.min((width - (cols - 1) * GAP) / cols, (height - (rows - 1) * GAP) / rows / CARD_RATIO, MAX_WIDTH);
    // 最後一排排不滿的話，除非牌明顯比較大，不然不選
    const score = w * (n % cols ? 0.9 : 1);
    if (score > best.score) best = { cols, w, score };
  }
  const w = Math.max(best.w, Math.min(MIN_WIDTH, (width - (best.cols - 1) * GAP) / best.cols));
  return { cols: best.cols, w: Math.floor(w * 10) / 10 };
}

export function useBoardFit(n: number, key: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ cols: 4, w: 60 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const css = getComputedStyle(el);
      const px = (v: string) => parseFloat(v) || 0;
      const width = el.clientWidth - px(css.paddingLeft) - px(css.paddingRight);
      const top = el.getBoundingClientRect().top + window.scrollY;
      const height = window.innerHeight - top - px(css.scrollMarginBottom) - px(css.paddingTop) - px(css.paddingBottom);
      const next = bestGrid(n, width, height);
      setFit((old) => (old.cols === next.cols && Math.abs(old.w - next.w) < 0.5 ? old : next));
    };
    measure();
    window.addEventListener('resize', measure);
    // 字型載入、上面的提示換行，都會讓桌面往下移
    const watch = new ResizeObserver(measure);
    if (el.parentElement) watch.observe(el.parentElement);
    return () => {
      window.removeEventListener('resize', measure);
      watch.disconnect();
    };
  }, [n, key]);
  return { ref, ...fit };
}
