/**
 * 五子棋：在棋盤的交叉點輪流下黑白子，先連成五顆（橫、直、斜）的人贏。
 * - 自由規則：五顆以上都算贏
 * - 標準規則：剛好五顆才算，六顆以上（長連）不算
 *
 * 棋盤上的點用一個數字表示：index = y * size + x。
 */
type Rng = () => number;

export const GOMOKU_SIZES = [15, 19] as const;
export type GomokuRule = 'free' | 'exact';
export const DEFAULT_GOMOKU = { size: 15, rule: 'free' as GomokuRule };

/** 四個方向：橫、直、右下斜、左下斜 */
const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export const pointX = (i: number, size: number) => i % size;
export const pointY = (i: number, size: number) => Math.floor(i / size);

/** 棋盤上的點寫成「H8」這種座標（橫的 A～，跳過 I 免得跟 1 搞混；直的 1～ 從上往下） */
export function pointLabel(i: number, size: number): string {
  const letters = 'ABCDEFGHJKLMNOPQRST';
  return `${letters[pointX(i, size)]}${pointY(i, size) + 1}`;
}

/** 星位（棋盤上的小黑點，看位置用） */
export function starPoints(size: number): number[] {
  const mid = Math.floor(size / 2);
  const at = size === 19 ? [3, 9, 15] : size === 15 ? [3, 7, 11] : [2, mid, size - 3];
  const out: number[] = [];
  for (const y of at) for (const x of at) out.push(y * size + x);
  return out;
}

/**
 * 剛下在 at 的這顆子有沒有連成五：有的話回傳連成的那一排（每一點），沒有回傳 null。
 * board[i]：0 空、1 和 2 是兩位玩家。
 */
export function fiveFrom(board: ArrayLike<number>, size: number, at: number, rule: GomokuRule): number[] | null {
  const who = board[at];
  if (!who) return null;
  const x0 = pointX(at, size);
  const y0 = pointY(at, size);
  for (const [dx, dy] of DIRS) {
    const line = [at];
    for (const sign of [1, -1]) {
      let x = x0 + dx * sign;
      let y = y0 + dy * sign;
      while (x >= 0 && y >= 0 && x < size && y < size && board[y * size + x] === who) {
        line.push(y * size + x);
        x += dx * sign;
        y += dy * sign;
      }
    }
    if (line.length === 5 || (rule === 'free' && line.length > 5)) return line.sort((a, b) => a - b);
  }
  return null;
}

// ---------------------------------------------------------------------------
// 電腦
// ---------------------------------------------------------------------------

/** 一排棋子的價值：越接近連五越高，兩頭都空（活的）比被擋住的值錢很多 */
const SCORE = {
  five: 10_000_000,
  open4: 500_000,
  four: 40_000,
  open3: 25_000,
  three: 1_500,
  open2: 800,
  two: 120,
  one: 10,
};

/**
 * 假設 who 下在 at，這一點在某個方向上形成什麼形狀，給一個分數。
 * 往兩邊各看 4 格：數自己的子、中間允許一個空格（跳三、跳四），看兩頭有沒有被擋。
 */
function lineScore(board: ArrayLike<number>, size: number, at: number, who: number, dx: number, dy: number, rule: GomokuRule): number {
  const x0 = pointX(at, size);
  const y0 = pointY(at, size);
  // cells[-4..4]：-1 是棋盤外或對手、0 空、1 自己
  const cells: number[] = [];
  for (let k = -5; k <= 5; k++) {
    if (k === 0) {
      cells.push(1);
      continue;
    }
    const x = x0 + dx * k;
    const y = y0 + dy * k;
    if (x < 0 || y < 0 || x >= size || y >= size) cells.push(-1);
    else {
      const v = board[y * size + x];
      cells.push(v === who ? 1 : v === 0 ? 0 : -1);
    }
  }
  const mid = 5;
  // 連續的自己（不含空格）
  let l = mid;
  while (cells[l - 1] === 1) l--;
  let r = mid;
  while (cells[r + 1] === 1) r++;
  const run = r - l + 1;
  if (run >= 5) return run === 5 || rule === 'free' ? SCORE.five : 0;
  const openL = cells[l - 1] === 0;
  const openR = cells[r + 1] === 0;

  // 中間空一格、另一邊還有自己的子：跳的形狀（例如 ●●_●●）
  let best = 0;
  for (const side of [-1, 1]) {
    const gap = side < 0 ? l - 1 : r + 1;
    if (cells[gap] !== 0) continue;
    let e = gap + side;
    let extra = 0;
    while (cells[e] === 1) {
      extra++;
      e += side;
    }
    if (!extra) continue;
    const total = run + extra;
    const farOpen = cells[e] === 0;
    const nearOpen = side < 0 ? openR : openL;
    if (total >= 5) best = Math.max(best, rule === 'free' || total === 5 ? SCORE.four : 0); // 填上空格就連五
    else if (total === 4) best = Math.max(best, SCORE.four);
    else if (total === 3) best = Math.max(best, farOpen && nearOpen ? SCORE.open3 : SCORE.three);
    else if (total === 2) best = Math.max(best, farOpen && nearOpen ? SCORE.open2 : SCORE.two);
  }

  let plain = 0;
  if (run === 4) plain = openL && openR ? SCORE.open4 : openL || openR ? SCORE.four : 0;
  else if (run === 3) plain = openL && openR ? SCORE.open3 : openL || openR ? SCORE.three : 0;
  else if (run === 2) plain = openL && openR ? SCORE.open2 : openL || openR ? SCORE.two : 0;
  else plain = openL && openR ? SCORE.one : 0;
  return Math.max(plain, best);
}

/** who 下在 at 的總價值（四個方向加起來，兩個以上的大威脅再加成：雙活三、四三…） */
function pointScore(board: ArrayLike<number>, size: number, at: number, who: number, rule: GomokuRule): number {
  let sum = 0;
  let big = 0;
  for (const [dx, dy] of DIRS) {
    const s = lineScore(board, size, at, who, dx, dy, rule);
    sum += s;
    if (s >= SCORE.open3) big++;
  }
  // 同時有兩個以上的「活三／四」：對手擋不完，幾乎等於贏
  if (big >= 2 && sum < SCORE.open4) sum += SCORE.open4;
  return sum;
}

/** 可以考慮的點：已經有子的附近（2 格內）；空棋盤就下正中間 */
function candidates(board: ArrayLike<number>, size: number): number[] {
  const n = size * size;
  const near = new Uint8Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    if (!board[i]) continue;
    any = true;
    const x = pointX(i, size);
    const y = pointY(i, size);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < size && ny < size) near[ny * size + nx] = 1;
      }
    }
  }
  if (!any) return [Math.floor(size / 2) * size + Math.floor(size / 2)];
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (near[i] && !board[i]) out.push(i);
  return out;
}

export type GomokuLevel = 'easy' | 'normal' | 'hard';

/**
 * 電腦選下一手。me / opp 是棋盤上代表自己和對手的數字。
 * - 困難：攻守一起算，再往下想一步：「我下這裡之後，對手最好的回應有多可怕」
 * - 普通：攻守一起算，但偶爾會漏看對手的活三
 * - 簡單：常常只顧自己，從前幾名裡隨便挑；只會擋對手快要連五的棋
 */
export function chooseGomokuMove(
  board: ArrayLike<number>,
  size: number,
  me: number,
  opp: number,
  level: GomokuLevel,
  rule: GomokuRule,
  rng: Rng = Math.random,
): number {
  const cand = candidates(board, size);
  if (cand.length === 1) return cand[0];
  const scored = cand.map((i) => {
    const attack = pointScore(board, size, i, me, rule);
    const defend = pointScore(board, size, i, opp, rule);
    return { i, attack, defend };
  });

  // 不管什麼難度：自己能連五就下；對手下一手會連五就擋
  const win = scored.find((s) => s.attack >= SCORE.five);
  if (win) return win.i;
  const mustBlock = scored.filter((s) => s.defend >= SCORE.five);
  if (mustBlock.length) return mustBlock.sort((a, b) => b.attack - a.attack)[0].i;

  if (level === 'easy') {
    // 簡單：對手有活四才會擋（那時候其實已經來不及了）、其他時候主要顧自己
    const value = (s: (typeof scored)[number]) => s.attack + (s.defend >= SCORE.open4 ? s.defend : s.defend * 0.25) + rng() * 2_000;
    const top = scored.sort((a, b) => value(b) - value(a)).slice(0, 6);
    return top[Math.floor(rng() * top.length)].i;
  }

  if (level === 'normal') {
    // 普通：攻守都看，但 30% 的時候沒注意到對手的活三
    const careless = rng() < 0.3;
    const value = (s: (typeof scored)[number]) => {
      const d = careless && s.defend < SCORE.four ? s.defend * 0.3 : s.defend * 0.9;
      return s.attack + d + rng() * 300;
    };
    const top = scored.sort((a, b) => value(b) - value(a)).slice(0, 2);
    return top[rng() < 0.75 ? 0 : top.length - 1].i;
  }

  // 困難：先挑攻守總分前 12 名，再看對手下一手最好能得幾分
  const value = (s: (typeof scored)[number]) => s.attack + s.defend * 0.95;
  const top = scored.sort((a, b) => value(b) - value(a)).slice(0, 12);
  const work = Array.from(board) as number[];
  let bestI = top[0].i;
  let bestV = -Infinity;
  for (const s of top) {
    work[s.i] = me;
    let reply = 0;
    for (const c of candidates(work, size)) {
      const r = pointScore(work, size, c, opp, rule);
      if (r > reply) reply = r;
    }
    work[s.i] = 0;
    const v = value(s) - reply * 0.6 + rng() * 10;
    if (v > bestV) {
      bestV = v;
      bestI = s.i;
    }
  }
  return bestI;
}
