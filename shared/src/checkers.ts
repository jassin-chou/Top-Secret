/**
 * 跳棋（中國跳棋，六角星棋盤）的棋盤與走法。
 *
 * 棋盤：121 個洞，用六角座標 (q, r)（s = -q - r）表示，中間是半徑 4 的六角形，
 * 外面六個角各 10 個洞。每個洞有一個編號 0～120（依 r、q 排序），棋子位置只存編號。
 *
 * 走法（每回合走一顆）：
 *   - 走一步：移到相鄰的空洞
 *   - 跳：越過相鄰的一顆棋子（自己或別人的都可以）跳到正後方的空洞，可以一路連跳
 *   - 超級跳（選項）：中間那顆不一定要相鄰，只要它前後空出來的距離一樣，就能跳過去
 *   - 走一步跟跳不能混在同一回合；棋子不會被吃掉
 *   - 可以路過別人的角落，但不能停在那裡（只能停在中間、自己的起點或自己的終點）
 *   - 落點提示（選項）：點棋子就標出能走到哪；關掉的話要自己一跳一跳點出來
 *
 * 勝利：先把全部棋子移進正對面的角落。如果終點已經被塞滿（有對手的棋子賴著不走），
 *       只要裡面至少有一顆是你的，也算你贏，避免有人故意佔位。
 */
import type { CheckersSettings } from './types.js';

export interface Hex {
  q: number;
  r: number;
}

/** 六個方向（相鄰的六個洞） */
export const HEX_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

const key = (q: number, r: number) => `${q},${r}`;

function onStar(q: number, r: number): boolean {
  const s = -q - r;
  const up = q >= -4 && r >= -4 && s >= -4; // 朝一邊的大三角形
  const down = q <= 4 && r <= 4 && s <= 4; // 朝另一邊的大三角形
  return up || down;
}

/** 全部 121 個洞（依 r、q 排序） */
export const CELLS: Hex[] = (() => {
  const out: Hex[] = [];
  for (let r = -8; r <= 8; r++) for (let q = -8; q <= 8; q++) if (onStar(q, r)) out.push({ q, r });
  return out;
})();

const INDEX = new Map(CELLS.map((c, i) => [key(c.q, c.r), i]));

export function cellIndex(q: number, r: number): number {
  return INDEX.get(key(q, r)) ?? -1;
}

/** NEIGHBOR[cell][dir]：那個方向相鄰的洞，沒有就是 -1 */
const NEIGHBOR: number[][] = CELLS.map((c) => HEX_DIRS.map(([dq, dr]) => cellIndex(c.q + dq, c.r + dr)));

/**
 * 六個角落，依順時針排列；對面的角落是 (k + 3) % 6。
 * 每個角落用「哪個座標、正或負」表示：例如 q > 4 的那 10 個洞。
 */
const CORNER_AXIS: ReadonlyArray<readonly ['q' | 'r' | 's', 1 | -1]> = [
  ['r', 1],
  ['q', -1],
  ['s', 1],
  ['r', -1],
  ['q', 1],
  ['s', -1],
];

function coord(c: Hex, axis: 'q' | 'r' | 's'): number {
  return axis === 'q' ? c.q : axis === 'r' ? c.r : -c.q - c.r;
}

/** 這個洞往角落 k 的「深度」：中間區域 ≤ 4，角落裡 5～8（8 是尖端） */
function depth(c: Hex, k: number): number {
  const [axis, sign] = CORNER_AXIS[k];
  return sign * coord(c, axis);
}

/** 每個洞在哪個角落（中間區域是 -1） */
const CORNER_OF: number[] = CELLS.map((c) => {
  for (let k = 0; k < 6; k++) if (depth(c, k) > 4) return k;
  return -1;
});

export function cornerOf(cell: number): number {
  return CORNER_OF[cell] ?? -1;
}

/** 角落 k 的起點區：10 顆是整個角落（4 排）；6 顆只用靠尖端的 3 排 */
export function homeCells(k: number, pieces: number): number[] {
  const minDepth = pieces === 6 ? 6 : 5;
  const out: number[] = [];
  CELLS.forEach((c, i) => {
    if (depth(c, k) >= minDepth) out.push(i);
  });
  return out;
}

/** 幾個人玩，坐哪些角落：兩人對面、三人隔一個 */
export function seatsFor(players: number): number[] {
  return players === 3 ? [0, 2, 4] : [0, 3];
}

export const targetCorner = (seat: number) => (seat + 3) % 6;

/** 往終點前進了多少：越大越接近對面的尖端（給電腦和提示用） */
export function progress(cell: number, seat: number): number {
  return depth(CELLS[cell], targetCorner(seat));
}

/** 兩個洞之間的步數 */
export function hexDistance(a: number, b: number): number {
  const A = CELLS[a];
  const B = CELLS[b];
  const dq = A.q - B.q;
  const dr = A.r - B.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export const CHECKERS_PIECES = [6, 10] as const;
export const DEFAULT_CHECKERS: CheckersSettings = { mode: 'checkers', players: 2, pieces: 10, superJump: false, assist: true };

/** 棋盤上目前的佔用情況：occ[cell] = 第幾位玩家 + 1，空的是 0 */
export type Occupancy = Uint8Array;

export function pegOccupancy(pegs: number[][]): Occupancy {
  const occ = new Uint8Array(CELLS.length);
  pegs.forEach((list, p) => list.forEach((c) => (occ[c] = p + 1)));
  return occ;
}

/** 從 from 往方向 d 跳一次可以落在哪些洞（一般跳最多一個；超級跳可能更遠） */
function hopsFrom(occ: Occupancy, from: number, d: number, superJump: boolean): number[] {
  const out: number[] = [];
  // 一路往前找第一顆棋子；一般跳只看緊鄰的那一格
  let cur = from;
  let gap = 0;
  for (;;) {
    cur = NEIGHBOR[cur][d];
    if (cur < 0) return out;
    if (occ[cur]) break;
    gap += 1;
    if (!superJump) return out;
  }
  // 越過它之後，要剛好再空 gap 格，落在第 gap + 1 格
  let land = cur;
  for (let i = 0; i <= gap; i++) {
    land = NEIGHBOR[land][d];
    if (land < 0 || occ[land]) return out;
  }
  out.push(land);
  return out;
}

/**
 * 某顆棋子這回合可以走到哪裡，以及怎麼走過去（路徑包含起點和終點）。
 * 不能停在別人的角落；連跳時路過可以。
 */
export function legalMoves(
  occ: Occupancy,
  from: number,
  opts: { superJump: boolean; seat: number },
): Map<number, number[]> {
  const res = new Map<number, number[]>();
  const board = occ.slice();
  board[from] = 0; // 正在走的這顆不擋自己的路
  const canStop = (cell: number) => canStopAt(cell, opts.seat);

  for (let d = 0; d < 6; d++) {
    const n = NEIGHBOR[from][d];
    if (n >= 0 && !board[n] && canStop(n)) res.set(n, [from, n]);
  }

  // 連跳：用 BFS 找每個落點最短的跳法
  const seen = new Map<number, number[]>([[from, [from]]]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift()!;
    for (let d = 0; d < 6; d++) {
      for (const land of hopsFrom(board, at, d, opts.superJump)) {
        if (seen.has(land)) continue;
        const path = [...seen.get(at)!, land];
        seen.set(land, path);
        queue.push(land);
        if (canStop(land) && !res.has(land)) res.set(land, path);
      }
    }
  }
  return res;
}

/** 這位玩家有沒有任何一步可以走 */
export function hasAnyMove(occ: Occupancy, mine: number[], opts: { superJump: boolean; seat: number }): boolean {
  return mine.some((c) => legalMoves(occ, c, opts).size > 0);
}

/** 終點的洞（棋子數不同，終點大小也不同） */
export function targetCells(seat: number, pieces: number): number[] {
  return homeCells(targetCorner(seat), pieces);
}

/** 到終點了嗎：全部進去；或終點塞滿了而且裡面至少有一顆自己的 */
export function reachedTarget(occ: Occupancy, mine: number[], seat: number, pieces: number): boolean {
  const target = targetCells(seat, pieces);
  const set = new Set(target);
  if (mine.every((c) => set.has(c))) return true;
  return target.every((c) => occ[c] !== 0) && mine.some((c) => set.has(c));
}

/** 一條路徑跳了幾次（走一步是 0） */
export function hopCount(path: number[]): number {
  if (path.length < 2) return 0;
  return path.length === 2 && hexDistance(path[0], path[1]) === 1 ? 0 : path.length - 1;
}

/** 畫圖用的座標：寬 1 格、列高 √3/2（尖朝上的三角形網格） */
export function cellXY(cell: number): { x: number; y: number } {
  const c = CELLS[cell];
  return { x: c.q + c.r / 2, y: (c.r * Math.sqrt(3)) / 2 };
}

/** 要讓某個座位轉到畫面正下方，棋盤要轉幾度 */
export function seatRotation(seat: number): number {
  return -seat * 60;
}

// ---------------------------------------------------------------------------
// 電腦
// ---------------------------------------------------------------------------

export interface CheckersChoice {
  from: number;
  to: number;
  path: number[];
}

/**
 * 電腦要走哪一步。三種難度差在「看得多遠」和「會不會失誤」：
 *   - 簡單：像剛學的人，只看得到走一步或跳一次，看不出連跳；常常隨便走一步（不會往回走）
 *   - 普通：看得到最多 3 次的連跳；大多走不錯的步，但有時會走普通的步、漏看好機會
 *   - 困難：看得到所有連跳，還會想「走完這步之後下一步能跳多遠」
 * 共同：優先帶動落後的棋子、不要把上一步原路走回去、已經進終點的棋子不亂動；
 *       快到終點時（大部分棋子都進去了）會專心收尾，不會一直在附近晃。
 */
const BOT_SIGHT = { easy: 1, normal: 3, hard: Infinity } as const;

export function chooseCheckersMove(
  occ: Occupancy,
  mine: number[],
  opts: { superJump: boolean; seat: number; pieces: number; level: 'easy' | 'normal' | 'hard'; last?: number[] | null },
  rng: () => number = Math.random,
): CheckersChoice | null {
  const target = new Set(targetCells(opts.seat, opts.pieces));
  const sight = BOT_SIGHT[opts.level];
  const all: CheckersChoice[] = [];
  const seen: CheckersChoice[] = [];
  for (const from of mine) {
    for (const [to, path] of legalMoves(occ, from, opts)) {
      const m = { from, to, path };
      all.push(m);
      if (hopCount(path) <= sight) seen.push(m);
    }
  }
  if (!all.length) return null;
  // 看得到的步都不能走時（很少見），就從全部裡挑
  const pool = seen.length ? seen : all;

  const lastFrom = opts.last?.[0];
  const lastTo = opts.last?.[opts.last.length - 1];

  const base = (m: CheckersChoice, pegs: number[] = mine) => {
    let v = progress(m.to, opts.seat) - progress(m.from, opts.seat);
    if (target.has(m.to)) v += 0.4;
    if (target.has(m.from) && !target.has(m.to)) v -= 3;
    const rear = pegs.reduce((sum, c) => sum + progress(c, opts.seat), 0) / pegs.length - progress(m.from, opts.seat);
    v += 0.12 * rear;
    return v;
  };

  const scored = pool.map((m) => {
    let v = base(m);
    if (m.from === lastTo && m.to === lastFrom) v -= 5;
    if (opts.level === 'hard') {
      // 走完這步之後，自己下一步最多能再前進多少
      const next = occ.slice();
      const me = next[m.from];
      next[m.from] = 0;
      next[m.to] = me;
      const pegs = mine.map((c) => (c === m.from ? m.to : c));
      let best = 0;
      for (const from of pegs) {
        for (const [to] of legalMoves(next, from, opts)) best = Math.max(best, base({ from, to, path: [] }, pegs));
      }
      v += 0.5 * best;
    }
    return { m, v };
  });
  scored.sort((a, b) => b.v - a.v);
  const pick = (list: typeof scored) => list[Math.floor(rng() * list.length)].m;
  const gain = (m: CheckersChoice) => progress(m.to, opts.seat) - progress(m.from, opts.seat);

  // 收尾：大部分棋子都進終點了，就專心把剩下的帶進去
  const home = mine.filter((c) => target.has(c)).length;
  const closing = home >= Math.ceil(mine.length * 0.7);

  if (!closing && opts.level === 'easy') {
    // 簡單：快一半的時候隨便挑一步往前的（不一定是好步），其他時候從還不錯的步裡挑。
    // 隨便走也一定往前，才不會一直在原地橫著晃、下不完
    if (rng() < 0.45) {
      const casual = scored.filter((s) => gain(s.m) > 0 && !(target.has(s.m.from) && !target.has(s.m.to)));
      if (casual.length) return pick(casual);
    }
    return pick(scored.filter((s) => s.v >= scored[0].v - 1.5).slice(0, 6));
  }
  if (!closing && opts.level === 'normal') {
    // 普通：兩成的時候走一步普通的往前步，其他時候從比較好的幾步裡挑
    if (rng() < 0.2) {
      const fwd = scored.filter((s) => gain(s.m) > 0);
      if (fwd.length) return pick(fwd);
    }
    return pick(scored.filter((s) => s.v >= scored[0].v - 1).slice(0, 4));
  }
  // 困難（或收尾時）：選最好的；一樣好的隨便挑一個，免得每局都一模一樣
  return pick(scored.filter((s) => s.v >= scored[0].v - 1e-9));
}

/** 起點／終點區的三角形三個頂點（畫棋盤底色用）：尖端、底邊兩端 */
export function cornerTriangle(k: number, pieces = 10): [number, number, number] {
  const cells = homeCells(k, pieces);
  const tip = cells.find((c) => depth(CELLS[c], k) === 8)!;
  const baseDepth = pieces === 6 ? 6 : 5;
  const base = cells.filter((c) => depth(CELLS[c], k) === baseDepth);
  let best: [number, number] = [base[0], base[1]];
  for (const a of base) for (const b of base) if (hexDistance(a, b) > hexDistance(best[0], best[1])) best = [a, b];
  return [tip, best[0], best[1]];
}

// ---------------------------------------------------------------------------
// 「自己跳」模式：玩家一格一格點落點，伺服器逐跳檢查
// ---------------------------------------------------------------------------

/** 從 at 往外跳一次可以落在哪些洞（正在走的棋子原本的位置 from 算空的） */
export function singleHops(occ: Occupancy, from: number, at: number, superJump: boolean): number[] {
  const board = occ.slice();
  board[from] = 0;
  const out: number[] = [];
  for (let d = 0; d < 6; d++) out.push(...hopsFrom(board, at, d, superJump));
  return out;
}

/** 旁邊的空洞（走一步） */
export function stepCells(occ: Occupancy, from: number): number[] {
  return NEIGHBOR[from].filter((n) => n >= 0 && !occ[n]);
}

/** 這個洞能不能當作這一步的終點（不能停在別人的角落） */
export function canStopAt(cell: number, seat: number): boolean {
  const k = CORNER_OF[cell];
  return k === -1 || k === seat || k === targetCorner(seat);
}

/**
 * 檢查玩家自己點出來的路線：走一步，或一連串的跳（不能回到走過的洞），
 * 最後要停在可以停的地方。沒問題回傳 null，否則回傳原因。
 */
export function checkPath(occ: Occupancy, path: number[], opts: { superJump: boolean; seat: number }): string | null {
  if (path.length < 2 || path.some((c) => !Number.isInteger(c) || c < 0 || c >= CELLS.length)) return '走法格式不正確';
  const from = path[0];
  if (new Set(path).size !== path.length) return '連跳不能回到走過的洞';
  if (path.length === 2 && stepCells(occ, from).includes(path[1])) {
    return canStopAt(path[1], opts.seat) ? null : '不能停在別人的角落';
  }
  for (let i = 1; i < path.length; i++) {
    if (!singleHops(occ, from, path[i - 1], opts.superJump).includes(path[i])) {
      return path.length === 2 ? '這顆棋子不能走到那裡' : `第 ${i} 跳跳不過去`;
    }
  }
  return canStopAt(path[path.length - 1], opts.seat) ? null : '不能停在別人的角落';
}

// ---------------------------------------------------------------------------
// 棋子顏色：每個人自己選（同一間房間不能撞色）
// ---------------------------------------------------------------------------

export interface PegColor {
  key: string;
  name: string;
  hex: string;
}

/** 可以選的顏色（平塗、彼此分得出來；前三個是沒選時的預設） */
export const PEG_PALETTE: readonly PegColor[] = [
  { key: 'ink', name: '藍', hex: '#223f94' },
  { key: 'red', name: '紅', hex: '#cf2338' },
  { key: 'green', name: '綠', hex: '#1d8a4e' },
  { key: 'orange', name: '橙', hex: '#e07a2c' },
  { key: 'purple', name: '紫', hex: '#6f52a8' },
  { key: 'pink', name: '粉紅', hex: '#e48aa9' },
  { key: 'yellow', name: '黃', hex: '#e2b21f' },
  { key: 'teal', name: '青', hex: '#138a91' },
  { key: 'brown', name: '棕', hex: '#8c6446' },
  { key: 'black', name: '黑', hex: '#1d2431' },
  { key: 'gray', name: '灰', hex: '#858b95' },
  { key: 'sky', name: '天藍', hex: '#4aa3df' },
  { key: 'lime', name: '草綠', hex: '#86b83a' },
  { key: 'wine', name: '酒紅', hex: '#8e1f3f' },
  { key: 'magenta', name: '桃紅', hex: '#d03a8c' },
  { key: 'lavender', name: '薰衣草', hex: '#a48fdc' },
  { key: 'mint', name: '薄荷', hex: '#4fc2a3' },
  { key: 'coral', name: '珊瑚', hex: '#f07c64' },
  { key: 'olive', name: '橄欖', hex: '#7a7d2a' },
  { key: 'peach', name: '杏', hex: '#f2b07a' },
  { key: 'plum', name: '梅子', hex: '#6b2d6b' },
  { key: 'forest', name: '墨綠', hex: '#1f5e3a' },
  { key: 'sand', name: '沙', hex: '#c8a978' },
  { key: 'indigo', name: '靛', hex: '#4b4fc4' },
];

const PALETTE_BY_KEY = new Map(PEG_PALETTE.map((c) => [c.key, c]));

export function pegColor(key: string | null | undefined): PegColor | null {
  return (key && PALETTE_BY_KEY.get(key)) || null;
}

/** 這位玩家的棋子顏色：選過就用選的，沒選過照加入順序給預設色（避開別人已經選的） */
export function checkerColorOf(g: { playerIds: string[]; colors?: Record<string, string> | null }, uid: string): PegColor {
  const chosen = pegColor(g.colors?.[uid]);
  if (chosen) return chosen;
  const taken = new Set(Object.values(g.colors ?? {}));
  const free = PEG_PALETTE.filter((c) => !taken.has(c.key));
  const unset = g.playerIds.filter((id) => !pegColor(g.colors?.[id]));
  return free[Math.max(0, unset.indexOf(uid))] ?? PEG_PALETTE[0];
}
