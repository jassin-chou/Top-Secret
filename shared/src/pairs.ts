/**
 * 對對碰的規則。
 *
 * 牌全部蓋在桌上，每種兩張。輪到的人翻兩張：一樣就收下、再翻一次；不一樣就蓋回去、換人。
 * 桌上的牌收完時，收到最多對的人贏；一樣多就看誰先收到那麼多。
 *
 * 一張牌的編號 = 第幾種 × 2 + 第幾張（0 或 1）。蓋著的牌只放在私密文件 HOUSE_ID 那份。
 */
import { GameError } from './errors.js';
import { clone, emptyPrivate, endGame, nextPlayer, requirePlayer, shuffle, touch, type Rng } from './record.js';
import { HOUSE_ID } from './types.js';
import type { GameDoc, GameRecord, PairsFace, PairsSettings, PairsState } from './types.js';

export const PAIRS_PLAYERS = { min: 2, max: 6 } as const;
export const DEFAULT_PAIRS: PairsSettings = { mode: 'pairs', face: 'fruit', cards: 20, mono: false, back: 'teal' };
export const PAIRS_CARDS = [12, 16, 20, 24, 30, 36, 52] as const;

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** 牌面：叫什麼、有哪幾種。撲克牌的一對是同數字、同顏色（紅心配方塊、黑桃配梅花） */
export const PAIRS_FACES: Record<PairsFace, { name: string; kinds: string[] }> = {
  fruit: {
    name: '蔬果',
    kinds: ['蘋果', '香蕉', '櫻桃', '葡萄', '草莓', '西瓜', '柳橙', '梨子', '檸檬', '鳳梨', '水蜜桃', '奇異果', '藍莓', '紅蘿蔔', '玉米', '蘑菇', '茄子', '酪梨'],
  },
  animal: {
    name: '動物',
    kinds: ['兔子', '貓咪', '小熊', '小狗', '小豬', '小雞', '青蛙', '無尾熊', '熊貓', '狐狸', '獅子', '猴子', '老鼠', '大象', '企鵝', '貓頭鷹', '乳牛', '老虎'],
  },
  shape: {
    name: '形狀',
    kinds: ['圓形', '正方形', '三角形', '星星', '愛心', '菱形', '月亮', '十字', '六角形', '水滴', '花朵', '閃電', '雲朵', '圓環', '箭頭', '葉子', '太陽', '雨傘'],
  },
  poker: { name: '撲克牌', kinds: range(26).map((k) => `${k < 13 ? '紅色' : '黑色'} ${RANKS[k % 13]}`) },
  number: { name: '數字', kinds: range(26).map((k) => String(k + 1)) },
};
export const PAIRS_FACE_LIST = Object.keys(PAIRS_FACES) as PairsFace[];

/** 牌背的顏色；「單色」的牌面也用這個顏色畫 */
export const PAIRS_BACKS = [
  { key: 'teal', name: '青綠', hex: '#0f8f80' },
  { key: 'blue', name: '藍', hex: '#2f66c9' },
  { key: 'navy', name: '深藍', hex: '#33415a' },
  { key: 'purple', name: '紫', hex: '#7a4fc0' },
  { key: 'pink', name: '桃紅', hex: '#c93f84' },
  { key: 'red', name: '紅', hex: '#cf3a45' },
  { key: 'orange', name: '橘', hex: '#cc6417' },
  { key: 'green', name: '綠', hex: '#3c8a2e' },
] as const;

export const pairsBack = (key: string) => PAIRS_BACKS.find((b) => b.key === key) ?? PAIRS_BACKS[0];

/** 這種牌面最多能放幾張 */
export const maxPairsCards = (face: PairsFace) => PAIRS_FACES[face].kinds.length * 2;

export function normalizePairsSettings(s: Record<string, unknown>): PairsSettings {
  const face = (s.face ?? DEFAULT_PAIRS.face) as PairsFace;
  if (!PAIRS_FACE_LIST.includes(face)) throw new GameError('BAD_REQUEST', '沒有這種牌面');
  const cards = (s.cards ?? DEFAULT_PAIRS.cards) as number;
  if (!(PAIRS_CARDS as readonly number[]).includes(cards)) throw new GameError('BAD_REQUEST', '對對碰的張數不正確');
  if (cards > maxPairsCards(face)) throw new GameError('BAD_REQUEST', `「${PAIRS_FACES[face].name}」最多 ${maxPairsCards(face)} 張`);
  const mono = s.mono ?? DEFAULT_PAIRS.mono;
  if (typeof mono !== 'boolean') throw new GameError('BAD_REQUEST', '牌面顏色的設定不正確');
  const back = s.back ?? DEFAULT_PAIRS.back;
  if (!PAIRS_BACKS.some((b) => b.key === back)) throw new GameError('BAD_REQUEST', '沒有這種牌背顏色');
  // 撲克牌固定是紅色和黑色
  return { mode: 'pairs', face, cards, mono: face === 'poker' ? false : mono, back: back as string };
}

export const pairKind = (card: number) => Math.floor(card / 2);

const SUITS = [
  ['紅心', '方塊'],
  ['黑桃', '梅花'],
];
/** 撲克牌：數字和花色（suit：0 紅心、1 方塊、2 黑桃、3 梅花） */
export function pokerCard(card: number): { rank: string; suit: 0 | 1 | 2 | 3 } {
  const kind = pairKind(card);
  const black = kind >= 13 ? 1 : 0;
  return { rank: RANKS[kind % 13], suit: (black * 2 + (card % 2)) as 0 | 1 | 2 | 3 };
}

/** 這張牌叫什麼 */
export function pairsCardName(face: PairsFace, card: number): string {
  if (face !== 'poker') return PAIRS_FACES[face].kinds[pairKind(card)] ?? '';
  const { rank, suit } = pokerCard(card);
  return `${SUITS[suit >> 1][suit & 1]} ${rank}`;
}

/** 洗牌：數字從 1 開始連號，其他的每局隨機挑幾種 */
export function dealPairs({ face, cards }: PairsSettings, rng: Rng): number[] {
  const all = range(PAIRS_FACES[face].kinds.length);
  const kinds = face === 'number' ? all.slice(0, cards / 2) : shuffle(all, rng).slice(0, cards / 2);
  return shuffle(
    kinds.flatMap((k) => [k * 2, k * 2 + 1]),
    rng,
  );
}

export function startPairs(rec: GameRecord, rng: Rng) {
  const g = rec.pub;
  if (g.settings.mode !== 'pairs') return;
  const { max, min } = PAIRS_PLAYERS;
  if (g.playerIds.length < min || g.playerIds.length > max) throw new GameError('BAD_REQUEST', `對對碰要 ${min} 到 ${max} 個人玩`);
  const deck = dealPairs(g.settings, rng);
  rec.priv[HOUSE_ID] = { ...emptyPrivate(), cards: deck };
  g.pairs = { table: deck.map(() => true), open: [], turns: [], won: Object.fromEntries(g.playerIds.map((id) => [id, []])), final: null };
  for (const id of g.playerIds) g.players[id].ready = true;
  g.status = 'playing';
  if (!g.firstTurn) g.firstTurn = g.playerIds[Math.floor(rng() * g.playerIds.length)];
  g.turn = g.firstTurn;
}

/** 這張牌現在能不能翻 */
export const canPick = (state: PairsState, i: number) => !!state.table[i] && !state.open.some((o) => o.i === i);

/** 翻一張牌 */
export function pickPair(input: GameRecord, uid: string, i: number, now: number): GameRecord {
  const rec = clone(input);
  const g = rec.pub;
  requirePlayer(g, uid);
  const state = g.pairs;
  if (g.settings.mode !== 'pairs' || !state) throw new GameError('WRONG_PHASE', '這個玩法不是對對碰');
  if (g.status !== 'playing') throw new GameError('WRONG_PHASE', '現在不能翻牌');
  if (g.turn !== uid) throw new GameError('NOT_YOUR_TURN', '還沒輪到你');
  if (!canPick(state, i)) throw new GameError('BAD_REQUEST', '這張牌不能翻');
  const v = rec.priv[HOUSE_ID]?.cards?.[i];
  if (typeof v !== 'number') throw new GameError('INTERNAL', '找不到這張牌');

  g.seq += 1;
  state.open.push({ i, v });
  if (state.open.length === 2) {
    const [a, b] = state.open;
    const ok = pairKind(a.v) === pairKind(b.v);
    state.turns.push({ by: uid, open: state.open, ok });
    state.open = [];
    if (ok) {
      state.table[a.i] = false;
      state.table[b.i] = false;
      state.won[uid].push(pairKind(v));
      if (!state.table.some(Boolean)) {
        endGame(g, pairsLeader(g), 'cleared');
        revealPairs(rec);
      }
    } else {
      g.turn = nextPlayer(g, uid);
    }
  }
  touch(rec, now);
  return rec;
}

/** 還在房間裡的人之中收到最多對的；一樣多就看誰先收到那麼多 */
export function pairsLeader(g: Pick<GameDoc, 'playerIds' | 'players' | 'pairs'>): string {
  const { won, turns } = g.pairs!;
  const stay = g.playerIds.filter((id) => !g.players[id].left);
  const most = Math.max(...stay.map((id) => won[id]?.length ?? 0));
  const tied = stay.filter((id) => (won[id]?.length ?? 0) === most);
  // 最後一對越早收到的，就是越先收到那麼多的
  const lastWin = (id: string) => turns.findLastIndex((t) => t.ok && t.by === id);
  return tied.reduce((a, b) => (lastWin(b) < lastWin(a) ? b : a));
}

/** 結束後公開整副牌 */
export function revealPairs(rec: GameRecord) {
  if (rec.pub.pairs) rec.pub.pairs.final = [...((rec.priv[HOUSE_ID]?.cards ?? []) as number[])];
}

/** 一回合最多連續收下幾對 */
export function bestPairsRun(state: PairsState, uid: string): number {
  let best = 0;
  let run = 0;
  for (const t of state.turns) {
    run = t.by === uid && t.ok ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}
