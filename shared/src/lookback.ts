/**
 * 往回看：把三重奏、達文西密碼現在的局面，倒回「某一回合剛做完」的樣子。
 * 只用公開紀錄和自己本來就看得到的牌，不會多看到別人的牌。
 */
import { TABLE, shownFrom } from './trio.js';
import type { DavinciState, DvEvent, DvTile, GameDoc, TrioState } from './types.js';

/** 每一回合是第幾輪（從 1 開始）：又輪回前面的人，就是新的一輪 */
export function roundsOf(bys: string[], g: Pick<GameDoc, 'playerIds' | 'firstTurn'>): number[] {
  const start = Math.max(0, g.playerIds.indexOf(g.firstTurn ?? ''));
  const seat = (id: string) => (g.playerIds.indexOf(id) - start + g.playerIds.length) % g.playerIds.length;
  let round = 0;
  let last = Infinity;
  return bys.map((id) => {
    if (seat(id) <= last) round += 1;
    last = seat(id);
    return round;
  });
}

// ---- 三重奏 ----

/** 第 n 回合剛翻完：這回合收下的牌還留在原位，才看得出是從哪裡翻的。cards：自己現在的手牌 */
export function trioAt(state: TrioState, n: number, uid: string, cards: number[]): { state: TrioState; cards: number[] } {
  const table = state.table.map(() => true);
  const won: Record<string, number[]> = Object.fromEntries(Object.keys(state.won).map((id) => [id, []]));
  const hands = { ...state.hands };
  const mine = [...cards];
  state.turns.forEach((turn, i) => {
    if (!turn.ok) return;
    if (i <= n) won[turn.by] = [...(won[turn.by] ?? []), turn.open[0].v];
    if (i < n) {
      for (const r of turn.open) if (r.from === TABLE) table[r.i] = false;
      return;
    }
    // 之後才收走的牌，那時候還在手上
    for (const id of Object.keys(hands)) {
      const [low, high] = shownFrom(turn.open, id);
      hands[id] += low + high;
      if (id === uid) mine.push(...Array<number>(low + high).fill(turn.open[0].v));
    }
  });
  return { state: { ...state, table, hands, won, open: [], final: null }, cards: mine.sort((a, b) => a - b) };
}

// ---- 達文西密碼 ----

export interface DvTurn {
  by: string;
  events: DvEvent[];
  /** 這回合的最後一件事在紀錄裡的下一個位置 */
  end: number;
}

/** 把一件一件的紀錄分成一回合一回合；別人中途離開，算在當時那一回合裡 */
export function dvTurns(log: DvEvent[]): DvTurn[] {
  const turns: DvTurn[] = [];
  log.forEach((e, i) => {
    const now = turns.at(-1);
    if (now && (e.t === 'leave' || (e.t !== 'draw' && e.by === now.by))) {
      now.events.push(e);
      now.end = i + 1;
    } else turns.push({ by: e.by, events: [e], end: i + 1 });
  });
  return turns;
}

/** 紀錄走到第 end 件事時的樣子：之後才上桌的牌拿掉、之後才攤開的牌蓋回去 */
export function dvAt(state: DavinciState, end: number): DavinciState {
  const { log } = state;
  const later = log.slice(end);
  const drawn = new Set(log.flatMap((e) => (e.t === 'draw' ? [e.k] : [])));
  const placed = new Set<number>();
  const open = new Set<number>();
  for (const e of log.slice(0, end)) {
    if (e.t === 'place') placed.add(e.k);
    if ((e.t === 'guess' && e.ok) || e.t === 'open' || (e.t === 'place' && e.open)) open.add(e.k);
    if (e.t === 'leave') for (const x of state.rows[e.by] ?? []) open.add(x.k);
  }
  const rows: Record<string, DvTile[]> = {};
  for (const [id, row] of Object.entries(state.rows)) {
    rows[id] = row.filter((x) => !drawn.has(x.k) || placed.has(x.k)).map((x) => ({ ...x, v: open.has(x.k) ? x.v : null }));
  }
  const back = (c: 0 | 1) => later.filter((e) => e.t === 'draw' && e.c === c).length;
  return { ...state, rows, pile: { b: state.pile.b + back(0), w: state.pile.w + back(1) }, drawn: null, hits: 0, log: log.slice(0, end) };
}
