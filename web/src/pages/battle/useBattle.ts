/**
 * 飛機版、海戰棋的對戰邏輯（沒有畫面）：開火、標記、推理筆記、回合提示、勝負說明。
 * 經典版和新版的畫面都從這裡拿資料。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  cellKey,
  coordLabel,
  deduceFoundPlanes,
  opponentOf,
  pieceShapes,
  planeCells,
  shipName,
  surroundingCells,
  type BoardSettings,
  type Cell,
  type FoundPlane,
  type GameDoc,
  type PrivateDoc,
  type Shot,
} from '@planehunt/shared';
import type { ActivateInfo } from '../../components/Board';
import { shortName, type TurnEvent, type TurnKind } from '../../components/TurnBanner';
import { useResultModal } from '../../components/ResultModal';
import { useLocalState, useSessionState } from '../../lib/util';
import type { Act } from '../Room';

export interface BattleProps {
  game: GameDoc;
  me: PrivateDoc | null;
  uid: string;
  act: Act;
  onLeave(): void;
  /** 「房號 ABC234」或「跟電腦練習」 */
  roomLabel: string;
}

export type BattleState = ReturnType<typeof useBattle>;

/** 一發的結果文字；onMe = 這一發是打在我的棋盤上 */
export function resultText(shot: Pick<Shot, 'r' | 'k'>, settings: BoardSettings, onMe = false): string {
  const your = onMe ? '你的' : '';
  switch (shot.r) {
    case 'head':
      return `命中${your}機頭！`;
    case 'body':
      return '打中機身';
    case 'hit':
      return '打中了';
    case 'sunk':
      return settings.mode === 'ship' && shot.k !== undefined
        ? `擊沉${your}${shipName(settings.fleet[shot.k])}！`
        : '擊沉！';
    default:
      return '沒打中';
  }
}

/** 找到機頭、擊沉船：要讓人一眼看出來的大事 */
const isBigHit = (r: Shot['r']) => r === 'head' || r === 'sunk';

function useFoundPlanes(settings: BoardSettings, shots: Shot[], playing: boolean) {
  const worker = useRef<Worker | null>(null);
  const [answer, setAnswer] = useState<{ id: string; found: FoundPlane[] }>();
  // 推播、聊天、補抓狀態會換掉物件，但砲擊沒變就不重算。
  const id = useMemo(
    () => playing && settings.mode === 'plane' && settings.planes > 1 && shots.some((s) => s.r === 'head')
      ? JSON.stringify([settings, shots])
      : '',
    [playing, settings, shots],
  );
  useEffect(() => () => {
    worker.current?.terminate();
    worker.current = null;
  }, []);
  useEffect(() => {
    if (!id || settings.mode !== 'plane') return;
    // 瀏覽器無法載入 worker 時，仍然使用同一套規則。
    const fallback = () => {
      worker.current?.terminate();
      worker.current = null;
      setAnswer({ id, found: deduceFoundPlanes(settings, shots) });
    };
    try {
      const w = worker.current ??= new Worker(new URL('./plane.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => {
        if (data.id === id) setAnswer(data);
      };
      w.onerror = fallback;
      w.postMessage({ id, settings, shots });
    } catch {
      fallback();
    }
  }, [id]); // id 包含設定與砲擊的完整內容
  return answer?.id === id ? answer.found : [];
}

export function useBattle({ game, me, uid, act }: BattleProps) {
  const opp = opponentOf(game, uid)!;
  const oppName = game.players[opp]?.name ?? '對手';
  const settings = game.settings as BoardSettings; // Room 只會在飛機版、海戰棋時用這個畫面
  const { size, mode } = settings;
  const isShip = mode === 'ship';
  const shapes = pieceShapes(settings);
  const total = shapes.length;
  const area = isShip ? '海域' : '空域';
  const noun = isShip ? '船' : '飛機';
  const playing = game.status === 'playing';
  const finished = game.status === 'finished';
  const myTurn = playing && game.turn === uid;

  const myShots = game.shots[uid] ?? [];
  const oppShots = game.shots[opp] ?? [];
  const shotAt = useMemo(() => new Map(myShots.map((s) => [cellKey(s.x, s.y), s])), [myShots]);

  const [hover, setHover] = useState<Cell | null>(null);
  const [cursor, setCursor] = useState<Cell | null>(null);
  const [firing, setFiring] = useState(false);
  const [markMode, setMarkMode] = useState(false);
  // 方向確定就畫出整架。「標示邊界」只控制周圍空格的小點。
  const [autoMark, setAutoMark] = useLocalState('planehunt.autoMark', false);
  const canAutoMark = settings.mode === 'plane' && total > 1;
  // 推理筆記只存在自己的瀏覽器分頁，不會傳給伺服器
  const [marks, setMarks] = useSessionState<string[]>(`planehunt.marks.${game.id}.${game.round}`, []);
  const markSet = new Set(marks);
  const markKey = (c: Cell) => `${c.x},${c.y}`;

  const toggleMark = (c: Cell) => {
    if (shotAt.has(cellKey(c.x, c.y))) return;
    const k = markKey(c);
    setMarks(markSet.has(k) ? marks.filter((m) => m !== k) : [...marks, k]);
  };

  const onActivate = async (c: Cell, info: ActivateInfo) => {
    if (!playing) return;
    if (info.secondary || markMode) {
      toggleMark(c);
      return;
    }
    if (!myTurn || firing) return;
    if (shotAt.has(cellKey(c.x, c.y))) return;
    if (info.pointer === 'touch' && (!cursor || cursor.x !== c.x || cursor.y !== c.y)) {
      setCursor(c); // 觸控：第一下瞄準，第二下開火
      return;
    }
    setFiring(true);
    const ok = await act('fire', { x: c.x, y: c.y });
    setFiring(false);
    if (ok) setCursor(null);
  };

  const aim = myTurn && !markMode ? (hover ?? cursor) : null;
  const aimValid = aim && !shotAt.has(cellKey(aim.x, aim.y));
  const lastN = game.last?.n;

  // ---- 回合色帶 ----
  const oppShort = shortName(oppName);
  const won = finished && game.winner === uid;
  let kind: TurnKind;
  let status: string;
  if (finished) {
    kind = won ? 'win' : 'lose';
    status = won ? '你贏了！' : '這局輸了';
  } else if (myTurn) {
    kind = 'mine';
    status = '輪到你開火';
  } else {
    kind = 'theirs';
    status = `${oppShort}瞄準中…`;
  }

  let detail = '';
  let event: TurnEvent = null;
  if (game.last) {
    const byMe = game.last.by === uid;
    detail = `${byMe ? '你' : oppShort}打 ${coordLabel(game.last.x, game.last.y)}：${resultText(game.last, settings, !byMe)}`;
    if (isBigHit(game.last.r)) event = byMe ? 'good' : 'bad';
  } else if (playing) {
    detail = `這局${game.turn === uid ? '你' : oppShort}先攻`;
  }

  // ---- 勝負彈窗 ----
  const result = useResultModal(game);
  let reason = '';
  if (finished) {
    if (game.endReason === 'forfeit') reason = won ? `${oppName}離開了，這局算你贏。` : '你離開了這局。';
    else if (isShip) reason = won ? `你擊沉了${oppName}全部 ${total} 艘船。` : `${oppName}先擊沉了你的整支艦隊。`;
    else reason = won ? `你找齊了${oppName}的 ${total} 個機頭。` : `${oppName}先找齊了你的 ${total} 個機頭。`;
  }
  const myHits = myShots.filter((s) => s.r !== 'miss').length;

  const log = useMemo(() => {
    const all: Array<Shot & { by: string }> = [
      ...myShots.map((s) => ({ ...s, by: uid })),
      ...oppShots.map((s) => ({ ...s, by: opp })),
    ];
    return all.sort((a, b) => b.n - a.n).slice(0, 12);
  }, [myShots, oppShots, uid, opp]);

  const enemyReveal = finished ? (game.reveal?.[opp] ?? []) : [];

  // 海戰棋：我擊沉的船（位置已公開）與它們周圍一定是空的格子
  const mySunk = isShip ? (game.sunk?.[uid] ?? []) : [];
  const oppSunk = isShip ? (game.sunk?.[opp] ?? []) : [];
  const sunkPlaced = mySunk.map((p) => ({ plane: p, shape: shapes[p.k] }));
  const deduced = useFoundPlanes(settings, myShots, playing);
  const knownPlanes = finished ? [] : deduced.flatMap((d) => (d.known ? [d.known] : []));
  // 對手棋盤上已經畫出飛機或船的格子（擊沉的、推出來的、結束後公開的）
  const drawn = new Set(
    [...sunkPlaced, ...knownPlanes, ...enemyReveal.map((plane, i) => ({ plane, shape: shapes[i] }))]
      .flatMap((p) => planeCells(p.plane, p.shape))
      .map((c) => cellKey(c.x, c.y)),
  );
  const onEnemyPiece = (c: Cell) => drawn.has(cellKey(c.x, c.y));

  // 剛打中機頭時，告訴玩家方向是否已經確定
  const lastMine = myShots.length ? myShots.reduce((a, b) => (b.n > a.n ? b : a)) : null;
  const headHit = playing && canAutoMark && lastMine?.r === 'head' ? lastMine : null;
  const headInfo = headHit ? deduced.find((d) => d.head.x === headHit.x && d.head.y === headHit.y) : undefined;
  const emptyAround =
    isShip && total > 1
      ? surroundingCells(sunkPlaced, size).filter((c) => !shotAt.has(cellKey(c.x, c.y)))
      : finished || !autoMark
        ? []
        : [...new Map(deduced.flatMap((d) => d.empty).map((c) => [cellKey(c.x, c.y), c])).values()];

  return {
    opp,
    oppName,
    oppShort,
    settings,
    size,
    mode,
    isShip,
    shapes,
    total,
    area,
    noun,
    playing,
    finished,
    myTurn,
    myPieces: me?.planes ?? [],
    myShots,
    oppShots,
    shotAt,
    lastN,
    // 操作
    cursor,
    setCursor,
    setHover,
    onActivate,
    aim,
    aimValid,
    markMode,
    setMarkMode,
    marks,
    canAutoMark,
    autoMark,
    setAutoMark,
    // 推理
    deduced,
    knownPlanes,
    emptyAround,
    enemyReveal,
    onEnemyPiece,
    mySunk,
    oppSunk,
    sunkPlaced,
    headHit,
    headInfo,
    headsFound: myShots.filter((s) => s.r === 'head').length,
    // 文字
    turn: { kind, status, detail, event },
    result,
    reason,
    myHits,
    log,
  };
}
