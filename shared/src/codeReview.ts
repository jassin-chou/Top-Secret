/**
 * 幾A幾B 的賽後覆盤：每一次猜之前還剩幾種可能、這一猜平均能刪掉多少、
 * 當時最好的猜法能刪掉多少，再算出推理分數。
 *
 * 一猜的好壞看「猜完平均還剩幾種」：把還可能的密碼照「會得到幾A幾B」分組，
 * 每組大小的平方加起來除以總數，就是平均還剩幾種（猜中的那組算 0，因為已經解出來了）。
 * 推理分數 = 這一猜刪掉的量 ÷ 最好的猜法刪掉的量，全部平均 × 100。
 */
import { allCodes, codeLength, codeSymbols } from './code.js';
import type { CodeSettings, Guess } from './types.js';

export interface GuessReview {
  n: number;
  g: string;
  a: number;
  b: number;
  /** 猜之前還剩幾種可能 */
  before: number;
  /** 猜完、看到幾A幾B 之後剩幾種 */
  after: number;
  /** 這一猜平均會剩幾種（還沒看到結果前的期望值） */
  expected: number;
  /** 當時最好的猜法平均剩幾種 */
  bestExpected: number;
  /** 當時最好的猜法之一 */
  bestGuess: string;
  /** 這一猜本身有沒有可能是答案（符合之前所有線索） */
  consistent: boolean;
  isBest: boolean;
  /** 0～1：這一猜刪掉的量跟最好的猜法比 */
  q: number;
}

export interface GuessReviewSummary {
  score: number;
  guesses: number;
  bestPicks: number;
  /** 猜中的那一次，猜之前還剩幾種（越多越幸運）；沒猜中就 null */
  solvedFrom: number | null;
}

/** 每一猜找「最好的猜法」時，最多算幾次比對（太多就只抽一部分來比，速度才不會變慢） */
const WORK_BUDGET = 1_000_000;

/** 把密碼轉成數字陣列，比對比較快 */
function toDigits(codes: string[], len: number): Uint8Array {
  const out = new Uint8Array(codes.length * len);
  codes.forEach((c, i) => {
    for (let k = 0; k < len; k++) out[i * len + k] = c.charCodeAt(k) - 48;
  });
  return out;
}

/**
 * 依「會得到幾A幾B」把 cand 分組，回傳平均還剩幾種。
 * guessIdx 是 guess 在 digitsAll 裡的位置。
 */
function expectedLeft(
  len: number,
  base: number,
  all: Uint8Array,
  guessIdx: number,
  cand: Uint8Array,
  candCount: number,
  buckets: Int32Array,
  cs: Int32Array,
  cg: Int32Array,
): number {
  buckets.fill(0);
  const g0 = guessIdx * len;
  for (let i = 0; i < candCount; i++) {
    const s0 = i * len;
    let a = 0;
    cs.fill(0, 0, base);
    cg.fill(0, 0, base);
    for (let k = 0; k < len; k++) {
      const sd = cand[s0 + k];
      const gd = all[g0 + k];
      if (sd === gd) a++;
      else {
        cs[sd]++;
        cg[gd]++;
      }
    }
    let b = 0;
    for (let d = 0; d < base; d++) b += cs[d] < cg[d] ? cs[d] : cg[d];
    buckets[a * (len + 1) + b]++;
  }
  let sum = 0;
  const win = len * (len + 1);
  for (let k = 0; k < buckets.length; k++) if (k !== win) sum += buckets[k] * buckets[k];
  return candCount ? sum / candCount : 0;
}

export function reviewGuesses(settings: CodeSettings, guesses: Guess[]): GuessReview[] {
  const len = codeLength(settings);
  const base = codeSymbols(settings);
  const codes = allCodes(settings);
  const index = new Map(codes.map((c, i) => [c, i]));
  const all = toDigits(codes, len);
  const buckets = new Int32Array((len + 1) * (len + 1));
  const cs = new Int32Array(base);
  const cg = new Int32Array(base);

  let cand: number[] = codes.map((_, i) => i);
  const sorted = [...guesses].sort((a, b) => a.n - b.n);
  const out: GuessReview[] = [];

  for (const gs of sorted) {
    const before = cand.length;
    const candDigits = new Uint8Array(before * len);
    cand.forEach((ci, i) => candDigits.set(all.subarray(ci * len, ci * len + len), i * len));
    const gIdx = index.get(gs.g);
    const candSet = new Set(cand);

    let expected = before;
    if (gIdx !== undefined) expected = expectedLeft(len, base, all, gIdx, candDigits, before, buckets, cs, cg);

    // 找當時最好的猜法：候選太多時，抽一部分來比（固定的抽法，每次結果一樣）
    const poolSize = Math.max(1, Math.floor(WORK_BUDGET / Math.max(1, before)));
    let pool: number[];
    if (codes.length <= poolSize) pool = codes.map((_, i) => i);
    else {
      pool = [];
      // 先放還可能是答案的，再平均抽其他的
      const fromCand = Math.min(cand.length, Math.ceil(poolSize / 2));
      const step1 = cand.length / fromCand;
      for (let k = 0; k < fromCand; k++) pool.push(cand[Math.floor(k * step1)]);
      const rest = poolSize - pool.length;
      const step2 = codes.length / Math.max(1, rest);
      for (let k = 0; k < rest; k++) pool.push(Math.floor(k * step2));
    }
    if (gIdx !== undefined) pool.push(gIdx);

    let bestExpected = Infinity;
    let bestGuess = gs.g;
    for (const p of pool) {
      const e = expectedLeft(len, base, all, p, candDigits, before, buckets, cs, cg);
      // 同樣好時，優先挑「本身可能是答案」的（有機會直接猜中）
      if (e < bestExpected - 1e-9 || (Math.abs(e - bestExpected) <= 1e-9 && candSet.has(p) && !candSet.has(index.get(bestGuess) ?? -1))) {
        bestExpected = e;
        bestGuess = codes[p];
      }
    }

    const gain = before - expected;
    const bestGain = before - bestExpected;
    const q = bestGain <= 1e-9 ? 1 : Math.max(0, Math.min(1, gain / bestGain));

    // 看到結果之後還剩哪些
    const next: number[] = [];
    if (gIdx !== undefined) {
      for (const ci of cand) {
        let a = 0;
        cs.fill(0);
        cg.fill(0);
        for (let k = 0; k < len; k++) {
          const sd = all[ci * len + k];
          const gd = all[gIdx * len + k];
          if (sd === gd) a++;
          else {
            cs[sd]++;
            cg[gd]++;
          }
        }
        let b = 0;
        for (let d = 0; d < base; d++) b += Math.min(cs[d], cg[d]);
        if (a === gs.a && b === gs.b) next.push(ci);
      }
    }
    const solved = gs.a === len;
    out.push({
      n: gs.n,
      g: gs.g,
      a: gs.a,
      b: gs.b,
      before,
      after: solved ? 0 : next.length,
      expected,
      bestExpected,
      bestGuess,
      consistent: gIdx !== undefined && candSet.has(gIdx),
      isBest: q >= 0.98,
      q,
    });
    if (next.length) cand = next;
  }
  return out;
}

export function summarizeGuessReview(reviews: GuessReview[], len: number): GuessReviewSummary {
  const sum = reviews.reduce((s, r) => s + r.q, 0);
  const solved = reviews.find((r) => r.a === len);
  return {
    score: reviews.length ? Math.round((sum / reviews.length) * 100) : 0,
    guesses: reviews.length,
    bestPicks: reviews.filter((r) => r.isBest).length,
    solvedFrom: solved ? solved.before : null,
  };
}
