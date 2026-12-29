/**
 * 對對碰的桌面：n 張牌要排幾欄、每張多寬，才能在這個畫面裡放到最大、又不用往下滑。
 * 桌面下方要留多少（工具列、聊天列）寫在 CSS 的 scroll-margin-bottom。
 */
import { useLayoutEffect, useRef, useState } from 'react';

/** 高 ÷ 寬 */
export const CARD_RATIO = 1.3;
const GAP = 6;
const MAX_WIDTH = 104;

function cardWidth(n: number, cols: number, width: number, height: number, gap: number) {
  const rows = Math.ceil(n / cols);
  const w = Math.min((width - (cols - 1) * gap) / cols, (height - (rows - 1) * gap) / rows / CARD_RATIO, MAX_WIDTH);
  return Math.max(1, Math.floor(w * 10) / 10);
}

export function bestGrid(n: number, width: number, height: number): { cols: number; w: number } {
  let best = { cols: 4, w: 0, score: 0 };
  for (let cols = 3; cols <= Math.min(n, 13); cols++) {
    const w = cardWidth(n, cols, width, height, GAP);
    // 最後一排排不滿的話，除非牌明顯比較大，不然不選
    const score = w * (n % cols ? 0.9 : 1);
    if (score > best.score) best = { cols, w, score };
  }
  return { cols: best.cols, w: best.w };
}

// 同一分頁重整、離開再回房都沿用開局時的欄數。瀏覽器禁用儲存時依牌數固定。
function roundColumns(key: string, n: number, width: number, height: number) {
  try {
    const stored = Number(sessionStorage.getItem(key));
    if (Number.isInteger(stored) && stored >= 3 && stored <= Math.min(n, 13)) return stored;
    const { cols } = bestGrid(n, width, height);
    sessionStorage.setItem(key, String(cols));
    return cols;
  } catch {
    return bestGrid(n, 390, 460).cols;
  }
}

export function useBoardFit(n: number, round: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ cols: 4, w: 60, gap: GAP });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cols: number | undefined;
    const measure = () => {
      const css = getComputedStyle(el);
      const px = (v: string) => parseFloat(v) || 0;
      const width = el.clientWidth - px(css.paddingLeft) - px(css.paddingRight);
      const top = el.getBoundingClientRect().top + window.scrollY;
      const height = window.innerHeight - top - px(css.scrollMarginBottom) - px(css.paddingTop) - px(css.paddingBottom)
        - px(css.borderTopWidth) - px(css.borderBottomWidth);
      if (width <= 0 || height <= 0) return;
      cols ??= roundColumns(`planehunt.pairs.cols.${round}.${n}`, n, width, height);
      const gap = Math.min(GAP, Math.max(2, Math.floor(Math.min(width / cols, height / Math.ceil(n / cols)) / 8)));
      const next = { cols, w: cardWidth(n, cols, width, height, gap), gap };
      setFit((old) => (old.cols === next.cols && old.w === next.w && old.gap === gap ? old : next));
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
  }, [n, round]);
  return { ref, ...fit };
}
