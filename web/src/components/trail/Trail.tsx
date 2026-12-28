/**
 * 「誰做了什麼」：一回合一格，最新的在右邊，每一輪前面標第幾輪。
 * 點一格、或按上一步，畫面就回到那一回合；別人可以照樣繼續玩。
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { roundsOf, type GameDoc } from '@planehunt/shared';
import { shortName } from '../TurnBanner';

/** 正在看哪一回合；null 是現在。分出勝負時會回到現在 */
export function useLookback(total: number, finished: boolean) {
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => setAt(null), [finished]);
  // 再來一局，紀錄清空了：回到現在
  useEffect(() => {
    if (at !== null && at >= total) setAt(null);
  }, [at, total]);
  return { at: at !== null && at < total ? at : null, go: setAt };
}

export interface TrailStep {
  by: string;
  /** 用圖說明做了什麼 */
  what: ReactNode;
  /** 唸給螢幕報讀聽的一句話 */
  words: string;
  /** 重要的一回合（收下三張），底色不一樣 */
  big?: boolean;
}

interface Props {
  game: GameDoc;
  uid: string;
  /** 做完的每一回合 */
  steps: TrailStep[];
  /** 正在進行、還沒做完的這一回合 */
  now: TrailStep | null;
  at: number | null;
  go(at: number | null): void;
}

export function Trail({ game, uid, steps, now, at, go }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const rounds = roundsOf([...steps, ...(now ? [now] : [])].map((s) => s.by), game);
  const myTurn = game.status === 'playing' && game.turn === uid;
  const who = (id: string) => (id === uid ? '你' : shortName(game.players[id]?.name ?? '對手'));

  // 看現在的時候跟著最新的一格；自己往前滑去看舊的，就先不要拉回來
  const width = useRef(0);
  const seen = useRef(at);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    if (at !== null) {
      const chip = seen.current === at ? null : el.querySelector<HTMLElement>('.is-at');
      if (chip) el.scrollTo({ left: chip.offsetLeft - (el.clientWidth - chip.offsetWidth) / 2 });
    } else if (seen.current !== null || width.current - el.scrollLeft - el.clientWidth < 60) {
      el.scrollTo({ left: el.scrollWidth });
    }
    width.current = el.scrollWidth;
    seen.current = at;
  });

  const newRound = (n: number) =>
    (n === 0 || rounds[n] !== rounds[n - 1]) && (
      <li className="trail-round">
        <span>第{rounds[n]}輪</span>
      </li>
    );
  return (
    <section className={`trail${at === null ? '' : ' is-past'}`} aria-label="每個人做了什麼">
      <button type="button" className="trail-nav" aria-label="上一步" disabled={!steps.length || at === 0} onClick={() => go((at ?? steps.length) - 1)}>
        ‹
      </button>
      <ol ref={list} className="trail-list">
        {!steps.length && !now && <li className="trail-empty">每個人做了什麼，會記在這裡</li>}
        {steps.map((s, n) => (
          <Fragment key={n}>
            {newRound(n)}
            <li>
              <button
                type="button"
                className={`trail-step${at === n ? ' is-at' : ''}${s.by === uid ? ' is-me' : ''}${s.big ? ' is-big' : ''}`}
                aria-pressed={at === n}
                aria-label={`第 ${rounds[n]} 輪，${s.words}`}
                onClick={() => go(at === n ? null : n)}
              >
                <span className="trail-who">{who(s.by)}</span>
                <span className="trail-what">{s.what}</span>
              </button>
            </li>
          </Fragment>
        ))}
        {now && (
          <>
            {newRound(steps.length)}
            <li>
              <button type="button" className="trail-step is-now" aria-label={`現在，${now.words}`} onClick={() => go(null)}>
                <span className="trail-who">{who(now.by)}</span>
                <span className="trail-what">{now.what}</span>
              </button>
            </li>
          </>
        )}
      </ol>
      <button type="button" className="trail-nav" aria-label="下一步" disabled={at === null} onClick={() => go(at === null || at + 1 >= steps.length ? null : at + 1)}>
        ›
      </button>
      {at !== null && (
        <button type="button" className={`btn trail-back${myTurn ? ' is-mine' : ''}`} onClick={() => go(null)}>
          {myTurn ? '輪到你了' : '回到現在'}
        </button>
      )}
    </section>
  );
}

/** 這一格的結果：打勾或打叉 */
export function TrailMark({ ok }: { ok: boolean }) {
  return (
    <span className={`trail-mark ${ok ? 'is-ok' : 'is-no'}`} aria-hidden="true">
      {ok ? '✓' : '✕'}
    </span>
  );
}
