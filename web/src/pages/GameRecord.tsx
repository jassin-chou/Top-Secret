/**
 * 一局的詳細紀錄：#/history/<紀錄編號>
 * - 飛機版、海戰棋：雙方棋盤 + 一步一步重播（可以拖、可以自動播放），點戰況紀錄跳到那一步
 * - 幾A幾B：雙方的密碼與每一次猜測
 * - 跳棋：從開局一步一步重播
 * 加入這個功能之前打的局沒有逐步紀錄，只顯示摘要。
 */
import { useEffect, useMemo, useState } from 'react';
import {
  BOT_LEVEL_NAME,
  coordLabel,
  headOdds,
  homeCells,
  isBoardSettings,
  pieceShapes,
  type BoardSettings,
  type CheckersDetail,
  type CheckersSettings,
  type GameDetail,
  type HistoryEntry,
  reviewGuesses,
  summarizeGuessReview,
  type AbSettings,
  type GomokuDetail,
  type GomokuSettings,
  pointLabel,
  type Guess,
  type GuessReview,
  type Shot,
  type ShotReview,
} from '@planehunt/shared';
import type { Backend } from '../net/backend';
import { Board } from '../components/Board';
import { PieceShape, ShotMark } from '../components/marks';
import { Legend } from '../components/Legend';
import { shortName } from '../components/TurnBanner';
import { MODE_NAME } from '../lib/modes';
import { useTheme } from '../theme/theme';
import { resultText } from './Battle';
import { GuessTable } from './CodeGame';
import { ColorGuessTable } from './ColorGame';
import { RangeTrack } from './RangeGame';
import { PegRow } from '../components/Pegs';
import { CHECKER_COLORS, CheckersBoard } from '../components/CheckersBoard';
import { PEG_PALETTE, pegColor } from '@planehunt/shared';
import { homeCount, moveWords } from './CheckersGame';
import { GomokuBoard } from '../components/GomokuBoard';
import { OddsLayer, OddsTag, ReviewCard, ReviewScores, pct, usePlaneReviews, type ReviewSideData } from '../components/PlaneReview';

interface Props {
  backend: Backend;
  id: string;
  navigate(path: string): void;
}

function fullTime(ts: number) {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function GameRecordPage({ backend, id, navigate }: Props) {
  const [entry, setEntry] = useState<HistoryEntry | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    setEntry(null);
    setError(null);
    backend
      .call<{ entry: HistoryEntry }>('historyEntry', { id })
      .then((r) => !stop && setEntry(r.entry))
      .catch((e) => !stop && setError((e as Error).message));
    return () => {
      stop = true;
    };
  }, [backend, id]);

  const back = (
    <button type="button" className="btn btn--quiet btn--small step-back" onClick={() => navigate('/history')}>
      返回對戰紀錄
    </button>
  );

  if (error) {
    return (
      <section className="record">
        {back}
        <div className="history-empty">
          <p>{error}</p>
        </div>
      </section>
    );
  }
  if (!entry) {
    return (
      <section className="record">
        {back}
        <p className="loading">讀取這局的紀錄中…</p>
      </section>
    );
  }

  const opp = entry.vs === 'bot' ? shortName(entry.oppName) : entry.oppName;
  const won = entry.result === 'win';
  const d = entry.detail;

  return (
    <section className="record">
      {back}
      <header className={`record-head history-item--${entry.result}`}>
        <span className="history-stamp record-stamp" aria-label={won ? '贏' : '輸'}>
          {won ? '勝' : '敗'}
        </span>
        <div>
          <h1 className="room-title">
            {MODE_NAME[entry.mode]}　對 {opp}
          </h1>
          <p className="history-meta">
            {fullTime(entry.finishedAt)}・{entry.summary}
            {entry.vs === 'bot' && `・跟電腦練習${entry.level ? `（${BOT_LEVEL_NAME[entry.level]}）` : ''}`}
            {entry.endReason === 'forfeit' && (
              <span className="history-forfeit">{won ? '對手中途離開' : '你中途離開'}</span>
            )}
          </p>
        </div>
      </header>

      {!d ? (
        <p className="record-missing">這局是在「詳細紀錄」功能上線之前打的，只留下勝負和摘要，沒有逐步紀錄。</p>
      ) : isBoardSettings(d.settings) ? (
        <BoardReplay detail={d} settings={d.settings} myName={entry.myName || '你'} oppName={opp} />
      ) : d.settings.mode === 'gomoku' ? (
        d.gomoku ? (
          <GomokuReplay detail={d.gomoku} settings={d.settings} meFirst={d.meFirst} oppName={opp} />
        ) : (
          <p className="record-missing">這局沒有留下逐步紀錄。</p>
        )
      ) : d.settings.mode === 'checkers' ? (
        d.checkers ? (
          <CheckersReplay detail={d.checkers} settings={d.settings} />
        ) : (
          <p className="record-missing">這局沒有留下逐步紀錄。</p>
        )
      ) : d.settings.mode === 'range' ? (
        <RangeRecord detail={d} max={d.settings.max} oppName={opp} />
      ) : d.settings.mode === 'color' ? (
        <ColorRecord detail={d} pegs={d.settings.pegs} oppName={opp} />
      ) : (
        <AbRecord detail={d} oppName={opp} settings={d.settings as AbSettings} />
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

/** 跳棋：從開局一步一步重播，每一步的路線用虛線畫出來 */
/** 五子棋重播：照順序一手一手下；可以在棋子上標出第幾手 */
function GomokuReplay({
  detail,
  settings,
  meFirst,
  oppName,
}: {
  detail: GomokuDetail;
  settings: GomokuSettings;
  meFirst: boolean;
  oppName: string;
}) {
  const total = detail.stones.length;
  const [step, setStep] = useState(total);
  const [playing, setPlaying] = useState(false);
  const [numbers, setNumbers] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (step >= total) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setStep((s) => s + 1), 500);
    return () => clearTimeout(t);
  }, [playing, step, total]);
  const go = (n: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(total, n)));
  };
  // 先下的人拿黑子
  const isBlack = (me: boolean) => (me ? meFirst : !meFirst);
  const shown = detail.stones.slice(0, step).map((s, i) => ({ c: s.c, black: isBlack(s.me), no: i + 1 }));
  const current = step > 0 ? detail.stones[step - 1] : null;
  const caption = current
    ? `第 ${step} 手：${current.me ? '你' : shortName(oppName)}（${isBlack(current.me) ? '黑' : '白'}）下在 ${pointLabel(current.c, settings.size)}${
        step === total && detail.winLine ? '，連成五顆！' : ''
      }`
    : `開局：${meFirst ? '你拿黑子先下' : `${shortName(oppName)}拿黑子先下`}`;

  return (
    <div className="replay">
      {total > 0 && (
        <div className="replay-controls">
          <div className="replay-buttons">
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(0)} disabled={step === 0} aria-label="回到開局">
              ⏮
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(step - 1)} disabled={step === 0} aria-label="上一步">
              ◀
            </button>
            <button
              type="button"
              className="btn btn--small replay-play"
              onClick={() => {
                if (step >= total) setStep(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? '暫停' : step >= total ? '從頭播放' : '播放'}
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(step + 1)} disabled={step === total} aria-label="下一步">
              ▶
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(total)} disabled={step === total} aria-label="跳到最後">
              ⏭
            </button>
          </div>
          <label className="replay-slider">
            <span className="replay-count">
              第 <b>{step}</b> / {total} 手
            </span>
            <input type="range" min={0} max={total} value={step} onChange={(e) => go(Number(e.target.value))} aria-label="拖曳到第幾手" />
          </label>
        </div>
      )}
      <p className="replay-caption" aria-live="polite">
        {caption}
      </p>
      <label className="odds-toggle">
        <input type="checkbox" checked={numbers} onChange={(e) => setNumbers(e.target.checked)} />
        在棋子上標出第幾手
      </label>
      <div className="gm-replay">
        <GomokuBoard
          size={settings.size}
          stones={shown}
          last={current?.c ?? null}
          winLine={step === total ? (detail.winLine ?? null) : null}
          numbers={numbers}
          label={`第 ${step} 手的棋盤`}
        />
      </div>
    </div>
  );
}

function CheckersReplay({ detail, settings }: { detail: CheckersDetail; settings: CheckersSettings }) {
  const total = detail.moves.length;
  const [step, setStep] = useState(total);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (step >= total) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setStep((s) => s + 1), 600);
    return () => clearTimeout(t);
  }, [playing, step, total]);

  const go = (n: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(total, n)));
  };
  const nameOf = (p: number) => (detail.players[p]?.me ? '你' : shortName(detail.players[p]?.name ?? ''));

  // 開局擺好，再照順序走到第 step 步
  const cells = detail.players.map((p) => homeCells(p.seat, settings.pieces));
  for (const m of detail.moves.slice(0, step)) {
    const list = cells[m.p];
    const at = list?.indexOf(m.path[0]) ?? -1;
    if (at >= 0) list[at] = m.path[m.path.length - 1];
  }
  const current = step > 0 ? detail.moves[step - 1] : null;
  // 每個人選的棋子顏色；舊紀錄沒記，照順序用預設色
  const colorOf = (i: number) => pegColor(detail.players[i]?.color)?.hex ?? PEG_PALETTE[i]?.hex ?? CHECKER_COLORS[0];
  const meSeat = detail.players.find((p) => p.me)?.seat ?? 0;
  const caption = current ? `${nameOf(current.p)}${moveWords(current.path)}` : '開局：大家都在自己的角落';

  return (
    <div className="replay">
      {total > 0 && (
        <div className="replay-controls">
          <div className="replay-buttons">
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(0)} disabled={step === 0} aria-label="回到開局">
              ⏮
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(step - 1)} disabled={step === 0} aria-label="上一步">
              ◀
            </button>
            <button
              type="button"
              className="btn btn--small replay-play"
              onClick={() => {
                if (step >= total) setStep(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? '暫停' : step >= total ? '從頭播放' : '播放'}
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(step + 1)} disabled={step === total} aria-label="下一步">
              ▶
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(total)} disabled={step === total} aria-label="跳到最後">
              ⏭
            </button>
          </div>
          <label className="replay-slider">
            <span className="replay-count">
              第 <b>{step}</b> / {total} 步
            </span>
            <input type="range" min={0} max={total} value={step} onChange={(e) => go(Number(e.target.value))} aria-label="拖曳到第幾步" />
          </label>
        </div>
      )}
      <p className="replay-caption" aria-live="polite">
        {caption}
      </p>
      <div className="ck-replay">
        <CheckersBoard
          players={detail.players.map((p, i) => ({ seat: p.seat, color: colorOf(i), cells: cells[i] }))}
          viewSeat={meSeat}
          pieces={settings.pieces}
          lastPath={current?.path ?? null}
          lastColor={colorOf(current?.p ?? 0)}
          label={`第 ${step} 步的棋盤`}
        />
        <ol className="ck-players">
          {detail.players.map((p, i) => (
            <li key={i}>
              <span className="ck-dot" style={{ background: colorOf(i) }} aria-hidden="true" />
              <span className="ck-player-name">
                {p.name}
                {p.me && <span className="lb-you">你</span>}
              </span>
              <span className="ck-player-home">
                {homeCount(cells[i], p.seat, settings.pieces)} / {settings.pieces} 到終點
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

type Step = Shot & { by: 'me' | 'opp' };

function BoardReplay({
  detail,
  settings,
  myName,
  oppName,
}: {
  detail: GameDetail;
  settings: BoardSettings;
  myName: string;
  oppName: string;
}) {
  const { theme } = useTheme();
  const mode = settings.mode;
  const shapes = pieceShapes(settings);
  const area = mode === 'ship' ? '海域' : '空域';

  const steps: Step[] = useMemo(
    () =>
      [
        ...(detail.me.shots ?? []).map((s) => ({ ...s, by: 'me' as const })),
        ...(detail.opp.shots ?? []).map((s) => ({ ...s, by: 'opp' as const })),
      ].sort((a, b) => a.n - b.n),
    [detail],
  );
  const total = steps.length;
  const [step, setStep] = useState(total);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (step >= total) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setStep((s) => s + 1), 700);
    return () => clearTimeout(t);
  }, [playing, step, total]);

  const shown = steps.slice(0, step);
  const current = step > 0 ? steps[step - 1] : null;
  const myShots = shown.filter((s) => s.by === 'me');
  const oppShots = shown.filter((s) => s.by === 'opp');

  // ---- 飛機版的賽後覆盤 ----
  const planeSettings = mode === 'plane' ? settings : null;
  const allMine = useMemo(() => [...(detail.me.shots ?? [])].sort((a, b) => a.n - b.n), [detail]);
  const allOpp = useMemo(() => [...(detail.opp.shots ?? [])].sort((a, b) => a.n - b.n), [detail]);
  const reviews = usePlaneReviews(planeSettings, allMine, allOpp);
  const [showOdds, setShowOdds] = useState(true);
  // 現在要看誰的哪一砲：這一步是誰打的就看誰；開局就看我的第一砲
  const focusBy: 'me' | 'opp' = current?.by ?? 'me';
  const focusList = focusBy === 'me' ? allMine : allOpp;
  const focusIdx = current ? focusList.findIndex((s) => s.n === current.n) : 0;
  const focusReview = reviews && focusIdx >= 0 ? (focusBy === 'me' ? reviews.me : reviews.opp)[focusIdx] : undefined;
  const focusOdds = useMemo(() => {
    if (!planeSettings || !showOdds || focusIdx < 0 || focusIdx >= focusList.length) return null;
    const before = focusList.slice(0, focusIdx);
    return {
      odds: headOdds(planeSettings, before).p,
      shot: new Set(before.map((s) => s.y * settings.size + s.x)),
    };
  }, [planeSettings, showOdds, focusIdx, focusList, settings.size]);
  const reviewByN = useMemo(() => {
    const m = new Map<number, ShotReview>();
    if (reviews) for (const r of [...reviews.me, ...reviews.opp]) m.set(r.n, r);
    return m;
  }, [reviews]);
  const oddsOn = (by: 'me' | 'opp') => !!focusOdds && focusBy === by;
  const oddsFor = (by: 'me' | 'opp') =>
    focusOdds && oddsOn(by) ? (
      <OddsLayer
        size={settings.size}
        odds={focusOdds.odds}
        shot={focusOdds.shot}
        chosen={current && current.by === by ? { x: current.x, y: current.y } : null}
        best={focusReview?.bestAt ?? []}
      />
    ) : null;
  // 海戰棋：到這一步為止被擊沉的船
  const sunkBy = (shots: Step[]) => new Set(shots.filter((s) => s.r === 'sunk' && s.k !== undefined).map((s) => s.k!));
  const oppSunk = sunkBy(myShots);
  const mySunk = sunkBy(oppShots);

  const go = (n: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(total, n)));
  };
  const play = () => {
    if (step >= total) setStep(0);
    setPlaying((p) => !p);
  };

  const caption = current
    ? `${current.by === 'me' ? '你' : oppName}打 ${coordLabel(current.x, current.y)}：${resultText(current, settings, current.by === 'opp')}`
    : total
      ? '開局：雙方都藏好了，還沒有人開火'
      : '這局還沒有人開火就結束了';

  // 這一砲的機率說明
  const oddsLine =
    planeSettings && current && focusReview
      ? focusReview.isBest
        ? `★ 當時最好的選擇：這格是機頭的機率 ${pct(focusReview.p)}`
        : `這格是機頭的機率 ${pct(focusReview.p)}；當時最可能的是 ${focusReview.bestAt
            .map((c) => coordLabel(c.x, c.y))
            .join('、')}（${pct(focusReview.best)}）`
      : null;

  // 新版兩張棋盤的飛機、船都是塗滿的，看標題就知道是誰的，不用說明顏色
  const colorNote = theme === 'classic' ? `紅色虛線是${oppName}藏${mode === 'ship' ? '船' : '飛機'}的位置；藍色是你的。` : '';

  return (
    <div className="replay">
      {planeSettings && total > 0 && <ReviewCard reviews={reviews} oppName={oppName} />}
      {total > 0 && (
        <div className="replay-controls">
          <div className="replay-buttons">
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(0)} disabled={step === 0} aria-label="回到開局">
              ⏮
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(step - 1)} disabled={step === 0} aria-label="上一步">
              ◀
            </button>
            <button type="button" className="btn btn--small replay-play" onClick={play}>
              {playing ? '暫停' : step >= total ? '從頭播放' : '播放'}
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(step + 1)} disabled={step === total} aria-label="下一步">
              ▶
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => go(total)} disabled={step === total} aria-label="跳到最後">
              ⏭
            </button>
          </div>
          <label className="replay-slider">
            <span className="replay-count">
              第 <b>{step}</b> / {total} 步
            </span>
            <input type="range" min={0} max={total} value={step} onChange={(e) => go(Number(e.target.value))} aria-label="拖曳到第幾步" />
          </label>
        </div>
      )}
      <p className={`replay-caption${current ? ` replay-caption--${current.r}` : ''}`} aria-live="polite">
        {caption}
        {oddsLine && <span className="replay-odds">{oddsLine}</span>}
      </p>
      {planeSettings && total > 0 && (
        <label className="odds-toggle">
          <input type="checkbox" checked={showOdds} onChange={(e) => setShowOdds(e.target.checked)} />
          在棋盤上顯示機頭機率（越黃越可能，數字是 %）
        </label>
      )}

      <div className="replay-boards">
        <figure className="replay-board">
          <figcaption>
            {oppName}的{area}
            <span className="muted">你打的 {myShots.length} 砲</span>
          </figcaption>
          <Board size={settings.size} label={`${oppName}的${area}`}>
            {oddsFor('me')}
            {(detail.opp.pieces ?? []).map((p, i) => (
              <PieceShape key={i} mode={mode} plane={p} shape={shapes[i]} variant={oppSunk.has(i) ? 'sunk' : 'reveal'} />
            ))}
            {myShots.map((s) => (
              <ShotMark key={s.n} shot={s} fresh={s.n === current?.n} onPiece={!!detail.opp.pieces && !oddsOn('me')} />
            ))}
          </Board>
        </figure>
        <figure className="replay-board">
          <figcaption>
            {myName === '你' ? '你' : `你（${myName}）`}的{area}
            <span className="muted">
              {oppName}打的 {oppShots.length} 砲
            </span>
          </figcaption>
          <Board size={settings.size} label={`你的${area}`}>
            {oddsFor('opp')}
            {(detail.me.pieces ?? []).map((p, i) => (
              <PieceShape key={i} mode={mode} plane={p} shape={shapes[i]} variant={mySunk.has(i) ? 'sunk' : 'mine'} />
            ))}
            {oppShots.map((s) => (
              <ShotMark key={s.n} shot={s} fresh={s.n === current?.n} onPiece={!!detail.me.pieces && !oddsOn('opp')} />
            ))}
          </Board>
        </figure>
      </div>
      <p className="hint">
        {colorNote}
        {detail.meFirst ? '這局你先攻。' : `這局${oppName}先攻。`}
      </p>

      {total > 0 && (
        <div className="log replay-log">
          <h3>戰況紀錄（點一下跳到那一步）</h3>
          <ol>
            {steps.map((s, i) => (
              <li key={s.n}>
                <button
                  type="button"
                  className={`log-item log-item--${s.r}${i + 1 === step ? ' is-current' : ''}`}
                  aria-current={i + 1 === step ? 'step' : undefined}
                  onClick={() => go(i + 1)}
                >
                  <span className="log-no">{i + 1}</span>
                  <span className="log-who">{s.by === 'me' ? '你' : oppName}</span>
                  <span className="log-at">{coordLabel(s.x, s.y)}</span>
                  <span className="log-res">{resultText(s, settings, s.by === 'opp')}</span>
                  {planeSettings && <OddsTag r={reviewByN.get(s.n)} />}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <Legend mode={mode} showPencil={false} />
    </div>
  );
}

// ---------------------------------------------------------------------------

/** 幾A幾B 覆盤：雙方每一猜之前／之後剩幾種、推理分數。比較大的設定要算一下，畫面先出來再算 */
function useAbReviews(settings: AbSettings, mine: Guess[], theirs: Guess[]) {
  const [out, setOut] = useState<{ me: GuessReview[]; opp: GuessReview[] } | null>(null);
  useEffect(() => {
    setOut(null);
    const t = setTimeout(() => setOut({ me: reviewGuesses(settings, mine), opp: reviewGuesses(settings, theirs) }), 30);
    return () => clearTimeout(t);
  }, [settings, mine, theirs]);
  return out;
}

function abSide(who: string, reviews: GuessReview[], digits: number): ReviewSideData {
  const sum = summarizeGuessReview(reviews, digits);
  const chips: ReviewSideData['chips'] = [
    { text: `最佳猜法 ${sum.bestPicks}/${sum.guesses}`, title: '這一猜平均能刪掉的可能，跟當時最好的猜法一樣多', tone: sum.bestPicks > 0 ? 'good' : undefined },
  ];
  if (sum.solvedFrom === 1) chips.push({ text: '推到唯一解才猜', title: '猜之前只剩 1 種可能' });
  else if (sum.solvedFrom !== null) {
    chips.push({ text: `幸運猜中（剩 ${sum.solvedFrom} 種時）`, title: `猜中時還有 ${sum.solvedFrom} 種可能`, tone: 'lucky' });
  }
  return { who, score: sum.score, chips };
}

function AbRecord({ detail, oppName, settings }: { detail: GameDetail; oppName: string; settings: AbSettings }) {
  const mine = useMemo(() => detail.me.guesses ?? [], [detail]);
  const theirs = useMemo(() => detail.opp.guesses ?? [], [detail]);
  const reviews = useAbReviews(settings, mine, theirs);
  const byN = (list: GuessReview[] | undefined) => new Map((list ?? []).map((r) => [r.n, r]));
  return (
    <div className="ab-record">
      {(mine.length > 0 || theirs.length > 0) && (
        <ReviewScores
          sides={reviews ? [abSide('你', reviews.me, settings.digits), abSide(oppName, reviews.opp, settings.digits)] : null}
        />
      )}
      <dl className="ab-codes">
        <div>
          <dt>你的密碼</dt>
          <dd className="guess-code">{detail.me.code ?? '（還沒設定）'}</dd>
        </div>
        <div>
          <dt>{oppName}的密碼</dt>
          <dd className="guess-code">{detail.opp.code ?? '（還沒設定）'}</dd>
        </div>
      </dl>
      <p className="hint">{detail.meFirst ? '這局你先猜。' : `這局${oppName}先猜。`}</p>
      <div className="ab-record-tables">
        <GuessTable guesses={mine} label={`你猜${oppName}的密碼`} empty="你還沒猜就結束了。" reviews={byN(reviews?.me)} />
        <GuessTable
          guesses={theirs}
          label={`${oppName}猜你的密碼`}
          empty={`${oppName}還沒猜就結束了。`}
          reviews={byN(reviews?.opp)}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function ColorRecord({ detail, pegs, oppName }: { detail: GameDetail; pegs: number; oppName: string }) {
  return (
    <div className="ab-record">
      <dl className="ab-codes">
        <div>
          <dt>你藏的珠子</dt>
          <dd>{detail.me.code ? <PegRow code={detail.me.code} length={pegs} /> : '（還沒藏好）'}</dd>
        </div>
        <div>
          <dt>{oppName}藏的珠子</dt>
          <dd>{detail.opp.code ? <PegRow code={detail.opp.code} length={pegs} /> : '（還沒藏好）'}</dd>
        </div>
      </dl>
      <p className="hint">{detail.meFirst ? '這局你先猜。' : `這局${oppName}先猜。`}黑釘：顏色和位置都對；白釘：顏色對但位置不對。</p>
      <div className="ab-record-tables">
        <ColorGuessTable guesses={detail.me.guesses ?? []} pegs={pegs} label={`你猜${oppName}的顏色`} empty="你還沒猜就結束了。" />
        <ColorGuessTable guesses={detail.opp.guesses ?? []} pegs={pegs} label={`${oppName}猜你的顏色`} empty={`${oppName}還沒猜就結束了。`} />
      </div>
    </div>
  );
}

/** 終極密碼：照順序列出雙方喊的數字，可以點任一步看當時的範圍 */
function RangeRecord({ detail, max, oppName }: { detail: GameDetail; max: number; oppName: string }) {
  const calls = [
    ...(detail.me.guesses ?? []).map((g) => ({ ...g, by: 'me' })),
    ...(detail.opp.guesses ?? []).map((g) => ({ ...g, by: 'opp' })),
  ].sort((a, b) => a.n - b.n);
  const [step, setStep] = useState(calls.length);
  const shown = calls.slice(0, step);
  const last = shown[shown.length - 1];
  const lo = last?.lo ?? 1;
  const hi = last?.hi ?? max;
  return (
    <div className="ab-record range-record">
      <dl className="ab-codes">
        <div>
          <dt>這局的密碼</dt>
          <dd>{detail.answer ?? '？'}</dd>
        </div>
        <div>
          <dt>範圍</dt>
          <dd>1～{max}</dd>
        </div>
      </dl>
      <p className="hint">{detail.meFirst ? '這局你先喊。' : `這局${oppName}先喊。`}點下面任一步，看當時剩下的範圍。</p>
      <div className="range-record-now">
        <span className="range-record-step">{step ? `第 ${step} 步之後` : '開局'}</span>
        <span className="range-mini">{last?.a ? `踩到 ${last.g}` : `${lo}～${hi}`}</span>
      </div>
      <RangeTrack
        max={max}
        lo={lo}
        hi={hi}
        calls={shown.map((c) => ({ n: Number(c.g), mine: c.by === 'me', hit: !!c.a }))}
        answer={step === calls.length ? detail.answer : null}
      />
      {calls.length > 0 && (
        <div className="log replay-log">
          <h3>喊過的數字（點一下跳到那一步）</h3>
          <ol>
            {calls.map((c, i) => (
              <li key={c.n}>
                <button
                  type="button"
                  className={`log-item log-item--${c.a ? 'head' : 'miss'}${i + 1 === step ? ' is-current' : ''}`}
                  aria-current={i + 1 === step ? 'step' : undefined}
                  onClick={() => setStep(i + 1)}
                >
                  <span className="log-no">{i + 1}</span>
                  <span className="log-who">{c.by === 'me' ? '你' : oppName}</span>
                  <span className="log-at">{c.g}</span>
                  <span className="log-res">{c.a ? '踩到密碼！' : c.lo !== undefined ? `剩 ${c.lo}～${c.hi}` : '沒中'}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
