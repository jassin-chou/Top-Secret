/**
 * 飛機版的賽後覆盤：每一砲打下去之前，每一格「是還沒找到的機頭」的機率。
 *
 * 做法：把「跟已經打過的結果都對得上」的所有擺法（N 架飛機一起擺）全部列出來，
 * 每種擺法當作一樣可能，數一數每一格當機頭的比例，就是機率。
 * - 沒打中的格子：不能有飛機
 * - 打中機身：一定是某架飛機的機身（不能是機頭）
 * - 打中機頭：一定是某架飛機的機頭
 * - 多架飛機：彼此不能重疊、不能貼在一起（斜角也不行）
 *
 * 開局線索很少時擺法多到數不完，超過預算就改用估算（exact = false），
 * 所以不管盤面多大都不會算太久。伺服器和瀏覽器用同一份程式、同一個預算，結果一模一樣。
 */
import { DIRS, TOUCH, planeCells } from './plane.js';
import type { Cell, PlaneSettings, Shot } from './types.js';

export interface HeadOdds {
  /** 每一格（index = y * size + x）是「還沒找到的機頭」的機率，0～1 */
  p: Float64Array;
  /** true：完整列舉算出來的；false：擺法太多，用估算的 */
  exact: boolean;
}

/** 列舉時最多走幾步（大約 0.1～0.3 秒），超過就改用估算 */
const DEFAULT_BUDGET = 250_000;

const MISS = 1;
const BODY = 2;
const HEAD = 3;

interface Layout {
  size: number;
  words: number;
  /** 每個擺法的機頭格 */
  head: Int32Array;
  /** 每個擺法佔的格子（bitmask，words 個 32 位元） */
  occ: Uint32Array;
  /** 佔的格子加上旁邊一圈（多架飛機時不能碰到的範圍） */
  halo: Uint32Array;
  count: number;
}

/** 這個設定下所有擺得進棋盤的擺法（跟打了哪幾砲無關，可以重複用） */
const layoutCache = new Map<string, Layout>();

function layoutFor(settings: PlaneSettings): Layout {
  const key = `${settings.size}|${settings.planes}|${JSON.stringify(settings.shape.cells)}`;
  const hit = layoutCache.get(key);
  if (hit) return hit;
  const { size } = settings;
  const words = Math.ceil((size * size) / 32);
  const heads: number[] = [];
  const occs: number[][] = [];
  for (const dir of DIRS) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cells = planeCells({ x, y, dir }, settings.shape);
        if (!cells.every((c) => c.x >= 0 && c.y >= 0 && c.x < size && c.y < size)) continue;
        heads.push(cells[0].y * size + cells[0].x);
        occs.push(cells.map((c) => c.y * size + c.x));
      }
    }
  }
  const count = heads.length;
  const occ = new Uint32Array(count * words);
  const halo = new Uint32Array(count * words);
  const set = (arr: Uint32Array, i: number, idx: number) => {
    arr[i * words + (idx >>> 5)] |= 1 << (idx & 31);
  };
  occs.forEach((cells, i) => {
    for (const idx of cells) {
      set(occ, i, idx);
      set(halo, i, idx);
      if (settings.planes > 1) {
        const x = idx % size;
        const y = (idx - x) / size;
        for (const [dx, dy] of TOUCH) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < size && ny < size) set(halo, i, ny * size + nx);
        }
      }
    }
  });
  const layout: Layout = { size, words, head: Int32Array.from(heads), occ, halo, count };
  if (layoutCache.size > 20) layoutCache.clear();
  layoutCache.set(key, layout);
  return layout;
}

/**
 * 打了 shots 這些砲之後，下一砲每一格是「還沒找到的機頭」的機率。
 * shots 只放同一個人打在同一張棋盤上的砲。
 */
export function headOdds(settings: PlaneSettings, shots: Shot[], budget = DEFAULT_BUDGET): HeadOdds {
  const L = layoutFor(settings);
  const { size, words: W } = L;
  const n = size * size;
  const N = settings.planes;

  const shotAt = new Uint8Array(n);
  const bodyReq = new Uint32Array(W);
  const headShots: number[] = [];
  for (const s of shots) {
    const idx = s.y * size + s.x;
    if (s.r === 'miss') shotAt[idx] = MISS;
    else if (s.r === 'body') {
      shotAt[idx] = BODY;
      bodyReq[idx >>> 5] |= 1 << (idx & 31);
    } else if (s.r === 'head') {
      shotAt[idx] = HEAD;
      headShots.push(idx);
    }
  }

  // 每個擺法有沒有跟打過的結果矛盾
  const ok = new Uint8Array(L.count);
  for (let i = 0; i < L.count; i++) {
    let good = true;
    for (let w = 0; w < W && good; w++) {
      let bits = L.occ[i * W + w];
      while (bits && good) {
        const b = 31 - Math.clz32(bits);
        bits &= ~(1 << b);
        const idx = w * 32 + b;
        const s = shotAt[idx];
        if (s === MISS) good = false;
        else if (idx === L.head[i]) good = s !== BODY;
        else good = s !== HEAD;
      }
    }
    ok[i] = good ? 1 : 0;
  }

  // 已經找到的機頭：每個只有幾種方向可選
  const foundOptions = headShots.map((h) => {
    const list: number[] = [];
    for (let i = 0; i < L.count; i++) if (ok[i] && L.head[i] === h) list.push(i);
    return list;
  });
  // 還沒找到的飛機：機頭那格還沒打過
  const unfound: number[] = [];
  for (let i = 0; i < L.count; i++) if (ok[i] && shotAt[L.head[i]] === 0) unfound.push(i);

  const compat = (a: number, b: number) => {
    for (let w = 0; w < W; w++) if (L.occ[a * W + w] & L.halo[b * W + w]) return false;
    return true;
  };

  const headCount = new Float64Array(n);
  let total = 0;
  let steps = 0;
  let aborted = false;
  const m = N - headShots.length;

  // 先選好每個已找到機頭的方向，再從剩下的擺法選出 m 架還沒找到的
  const chosenFound: number[] = [];
  const covered = new Uint32Array(W);

  const countUnfound = () => {
    // 這組「已找到」的選法下，還要被沒找到的飛機蓋住的機身格
    const need = new Uint32Array(W);
    let needAny = false;
    for (let w = 0; w < W; w++) {
      need[w] = bodyReq[w] & ~covered[w];
      if (need[w]) needAny = true;
    }
    const cand = unfound.filter((u) => chosenFound.every((f) => compat(u, f)));
    if (m === 0) {
      if (!needAny) total++;
      return;
    }
    // 先粗估一下組合有多少：明顯數不完就不要浪費時間，直接改用估算
    if (m >= 2) {
      let est = roughCombos(cand, m, compat);
      if (needAny) {
        // 還要蓋住打中的機身：大概只有「有一架蓋到它」的那部分組合算數
        let w = 0;
        while (!need[w]) w++;
        const bit = need[w] & -need[w];
        const covering = cand.filter((c) => L.occ[c * W + w] & bit).length;
        est *= Math.min(1, (m * covering) / Math.max(1, cand.length));
      }
      if (est > budget) {
        aborted = true;
        return;
      }
    }
    // suffix[i]：cand[i..] 全部加起來蓋得到的格子；蓋不到還需要的格子就不用往下找
    const suffix = new Uint32Array((cand.length + 1) * W);
    for (let i = cand.length - 1; i >= 0; i--) {
      for (let w = 0; w < W; w++) suffix[i * W + w] = suffix[(i + 1) * W + w] | L.occ[cand[i] * W + w];
    }
    const pick: number[] = [];
    const cover = new Uint32Array(W * (m + 1));
    const dfs = (start: number, depth: number) => {
      if (aborted) return;
      if (++steps > budget) {
        aborted = true;
        return;
      }
      const base = depth * W;
      if (depth === m) {
        for (let w = 0; w < W; w++) if (need[w] & ~cover[base + w]) return;
        total++;
        for (const pi of pick) headCount[L.head[pi]]++;
        return;
      }
      if (needAny) {
        for (let w = 0; w < W; w++) if (need[w] & ~cover[base + w] & ~suffix[start * W + w]) return;
      }
      for (let i = start; i <= cand.length - (m - depth); i++) {
        const c = cand[i];
        let fits = true;
        for (const q of pick) {
          if (!compat(c, q)) {
            fits = false;
            break;
          }
        }
        if (!fits) continue;
        const next = base + W;
        for (let w = 0; w < W; w++) cover[next + w] = cover[base + w] | L.occ[c * W + w];
        pick.push(c);
        dfs(i + 1, depth + 1);
        pick.pop();
        if (aborted) return;
      }
    };
    dfs(0, 0);
  };

  const chooseFound = (k: number) => {
    if (aborted) return;
    if (k === foundOptions.length) {
      countUnfound();
      return;
    }
    for (const opt of foundOptions[k]) {
      if (!chosenFound.every((f) => compat(opt, f))) continue;
      const saved = covered.slice();
      for (let w = 0; w < W; w++) covered[w] |= L.occ[opt * W + w];
      chosenFound.push(opt);
      chooseFound(k + 1);
      chosenFound.pop();
      covered.set(saved);
      if (aborted) return;
    }
  };
  if (m >= 0) chooseFound(0);

  const p = new Float64Array(n);
  if (!aborted && total > 0) {
    for (let i = 0; i < n; i++) p[i] = headCount[i] / total;
    return { p, exact: true };
  }
  return { p: estimateOdds(L, unfound, bodyReq, Math.max(0, m)), exact: false };
}

/** 粗估 cand 裡選 m 個「彼此相容」的組合大約有幾種（抽一些配對看相容的比例） */
function roughCombos(cand: number[], m: number, compat: (a: number, b: number) => boolean): number {
  const len = cand.length;
  if (len < m) return 0;
  let tried = 0;
  let good = 0;
  // 固定步長抽樣：結果每次都一樣（伺服器和瀏覽器算的要相同）
  for (let i = 0; i < len && tried < 1500; i += 7) {
    for (let j = (i * 13 + 5) % len, t = 0; t < 3 && tried < 1500; t++, j = (j + 97) % len) {
      if (j === i) continue;
      tried++;
      if (compat(cand[i], cand[j])) good++;
    }
  }
  const d = tried ? good / tried : 1;
  let comb = 1;
  for (let k = 0; k < m; k++) comb = (comb * (len - k)) / (k + 1);
  return comb * Math.pow(d, (m * (m - 1)) / 2);
}

/**
 * 擺法太多時的估算：每架還沒找到的飛機分開看，
 * 蓋到「打中機身」的擺法加重計算（跟電腦對手的想法一樣），
 * 再把總和調成「還剩幾架沒找到」。
 */
function estimateOdds(L: Layout, unfound: number[], bodyReq: Uint32Array, remaining: number): Float64Array {
  const n = L.size * L.size;
  const W = L.words;
  const weight = new Float64Array(n);
  let sum = 0;
  for (const i of unfound) {
    let hits = 0;
    for (let w = 0; w < W; w++) {
      let bits = L.occ[i * W + w] & bodyReq[w];
      while (bits) {
        bits &= bits - 1;
        hits++;
      }
    }
    const wt = 1 + 25 * hits * hits;
    weight[L.head[i]] += wt;
    sum += wt;
  }
  const p = new Float64Array(n);
  if (sum <= 0) return p;
  for (let i = 0; i < n; i++) p[i] = Math.min(1, (weight[i] / sum) * remaining);
  return p;
}

// ---------------------------------------------------------------------------
// 一整局的覆盤
// ---------------------------------------------------------------------------

export interface ShotReview {
  n: number;
  x: number;
  y: number;
  r: Shot['r'];
  /** 打下去之前，這格是機頭的機率 */
  p: number;
  /** 打下去之前，機率最高的那格是多少 */
  best: number;
  /** 機率最高的格子（同分最多列 3 格） */
  bestAt: Cell[];
  /** 這一砲是不是當時最好（或幾乎一樣好）的選擇 */
  isBest: boolean;
  exact: boolean;
}

export interface ReviewSummary {
  /** 推理分數 0～100：每一砲的機率跟當時最好的格子比，平均起來 */
  score: number;
  /** 一共幾砲 */
  shots: number;
  /** 幾砲打在當時最好的格子 */
  bestPicks: number;
  /** 打中機頭的砲裡，當時機率最低的是多少（第一砲不算）；沒有就 null */
  luckiest: number | null;
  luckiestAt: Cell | null;
  /** 有幾砲是「推得出 100% 一定是機頭」而且真的打中 */
  sureHeads: number;
}

/** 差不多一樣好就算最佳（估算有誤差，同分的格子也都算） */
const BEST_RATIO = 0.98;

/** shots：同一個人在這局打的所有砲（會照 n 排好） */
export function reviewShots(settings: PlaneSettings, shots: Shot[]): ShotReview[] {
  const sorted = [...shots].sort((a, b) => a.n - b.n);
  const { size } = settings;
  const out: ShotReview[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    const before = sorted.slice(0, i);
    const { p, exact } = headOdds(settings, before);
    const shot = new Uint8Array(size * size);
    for (const b of before) shot[b.y * size + b.x] = 1;
    let best = 0;
    for (let k = 0; k < p.length; k++) if (!shot[k] && p[k] > best) best = p[k];
    const bestAt: Cell[] = [];
    if (best > 0) {
      for (let k = 0; k < p.length && bestAt.length < 3; k++) {
        if (!shot[k] && p[k] >= best * 0.9999) bestAt.push({ x: k % size, y: Math.floor(k / size) });
      }
    }
    const mine = p[s.y * size + s.x] ?? 0;
    out.push({
      n: s.n,
      x: s.x,
      y: s.y,
      r: s.r,
      p: mine,
      best,
      bestAt,
      isBest: best > 0 && mine >= best * BEST_RATIO,
      exact,
    });
  }
  return out;
}

export function summarizeReview(reviews: ShotReview[]): ReviewSummary {
  let sum = 0;
  let counted = 0;
  let bestPicks = 0;
  let luckiest: number | null = null;
  let luckiestAt: Cell | null = null;
  let sureHeads = 0;
  reviews.forEach((r, i) => {
    if (r.best > 0) {
      sum += Math.min(1, r.p / r.best);
      counted++;
    }
    if (r.isBest) bestPicks++;
    if (r.r === 'head') {
      if (i > 0 && (luckiest === null || r.p < luckiest)) {
        luckiest = r.p;
        luckiestAt = { x: r.x, y: r.y };
      }
      if (r.exact && r.p >= 0.9999) sureHeads++;
    }
  });
  return {
    score: counted ? Math.round((sum / counted) * 100) : 0,
    shots: reviews.length,
    bestPicks,
    luckiest,
    luckiestAt,
    sureHeads,
  };
}
