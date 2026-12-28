/** 牌上的字要分幾行、多大（大小是牌寬的幾倍）：盡量大，又不會超出牌 */
const WIDE = /[\u3040-\u30ff\u3100-\u312f\u4e00-\u9fff]/;
/** 牌面可以用的寬和高（牌寬 = 1，牌高 = 1.3） */
const ROOM = { width: 0.86, height: 1.08 };
const LINE = 1.12;

function charWidth(ch: string) {
  if (WIDE.test(ch)) return 1;
  if (/[A-Z×mw]/.test(ch)) return 0.74;
  if (/[ilj1:.\-t]/.test(ch)) return 0.42;
  return 0.6;
}

function split(text: string): string[] {
  if (!WIDE.test(text)) {
    // 英文：兩個字分兩行；太長的字在「|」斷開，加上連字號
    return text.split(' ').flatMap((word) => {
      const parts = word.split('|');
      return parts.map((p, i) => (i < parts.length - 1 ? `${p}-` : p));
    });
  }
  if (text.includes('|')) return text.split('|');
  // 三個字以內一行；四個字 2＋2、五個字 2＋3
  if (text.length <= 3) return [text];
  const half = Math.floor(text.length / 2);
  return [text.slice(0, half), text.slice(half)];
}

export function layText(text: string): { lines: string[]; size: number } {
  const lines = split(text);
  const width = Math.max(...lines.map((l) => [...l].reduce((sum, ch) => sum + charWidth(ch), 0)));
  const size = Math.min(ROOM.width / Math.max(width, 1.4), ROOM.height / (lines.length * LINE));
  return { lines, size: Math.round(size * 1000) / 1000 };
}
