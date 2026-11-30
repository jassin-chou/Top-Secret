/**
 * 「超級跳是什麼？」說明彈窗：用三條直線上的洞，動畫示範一般跳、超級跳、跳不過去的情況。
 * 喜歡減少動態效果的人：不播動畫，直接畫出起點、路線和落點。
 */
import { useEffect, useRef, useState } from 'react';
import { CHECKER_COLORS } from './CheckersBoard';

const GAP = 34; // 洞跟洞的距離
const R_PEG = 12;
const R_HOLE = 4;
const MOVER = CHECKER_COLORS[0];
const PIVOT = CHECKER_COLORS[1];

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

interface LaneProps {
  /** 這排有幾個洞 */
  holes: number;
  /** 被跳過的那顆在第幾個洞 */
  pivot: number;
  /** 落點在第幾個洞；null 表示跳不過去 */
  land: number | null;
  /** 跳不過去時，玩家想跳去的洞 */
  wish?: number;
  label: string;
  reduced: boolean;
}

/** 一排洞：藍色棋子從最左邊跳過紅色棋子 */
function Lane({ holes, pivot, land, wish, label, reduced }: LaneProps) {
  const w = (holes - 1) * GAP + R_PEG * 2 + 8;
  const x = (i: number) => R_PEG + 4 + i * GAP;
  const y = 52;
  const target = land ?? wish ?? pivot + 1;
  const height = 28 + Math.min(40, (target * GAP) / 4);
  const arc = `M${x(0)},${y} Q${(x(0) + x(target)) / 2},${y - height} ${x(target)},${y}`;
  const ok = land !== null;
  const before = pivot - 1;
  const after = target - pivot - 1;

  return (
    <svg className="sj-lane" width={w * 1.3} height={86 * 1.3} viewBox={`0 0 ${w} 86`} role="img" aria-label={label}>
      {Array.from({ length: holes }, (_, i) => (
        <circle key={i} cx={x(i)} cy={y} r={R_HOLE} className="sj-hole" />
      ))}

      {/* 前後各空幾格 */}
      {before > 0 && (
        <g className="sj-count">
          <path d={`M${x(1) - 6},${y + 16} v5 H${x(pivot - 1) + 6} v-5`} />
          <text x={(x(1) + x(pivot - 1)) / 2} y={y + 32}>
            空 {before} 格
          </text>
        </g>
      )}
      {after > 0 && (
        <g className={`sj-count${ok ? '' : ' is-bad'}`}>
          <path d={`M${x(pivot + 1) - 6},${y + 16} v5 H${x(target - 1) + 6} v-5`} />
          <text x={(x(pivot + 1) + x(target - 1)) / 2} y={y + 32}>
            空 {after} 格
          </text>
        </g>
      )}

      {/* 路線：虛線弧線 */}
      <path d={arc} className={`sj-trail${ok ? '' : ' is-bad'}`} />
      <circle cx={x(pivot)} cy={y} r={R_PEG} fill={PIVOT} />

      {ok ? (
        reduced ? (
          <>
            <circle cx={x(0)} cy={y} r={R_PEG - 2} className="sj-ghost" />
            <circle cx={x(target)} cy={y} r={R_PEG} fill={MOVER} />
          </>
        ) : (
          <>
            <circle cx={x(0)} cy={y} r={R_PEG - 2} className="sj-ghost" />
            {/* 停一下 → 跳過去 → 停一下，一直重播 */}
            <circle r={R_PEG} fill={MOVER}>
              <animateMotion
                dur="3s"
                repeatCount="indefinite"
                path={arc}
                keyPoints="0;0;1;1"
                keyTimes="0;0.25;0.65;1"
                calcMode="linear"
              />
            </circle>
          </>
        )
      ) : (
        <>
          <circle cx={x(0)} cy={y} r={R_PEG} fill={MOVER} />
          <g className="sj-cross" transform={`translate(${x(target)} ${y})`}>
            <path d="M-7,-7 L7,7 M7,-7 L-7,7" />
          </g>
        </>
      )}
    </svg>
  );
}

export function SuperJumpHelp({ open, onClose }: { open: boolean; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="modal modal--howto"
      aria-labelledby="sj-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="modal-body">
          <header className="modal-head">
            <h2 id="sj-title">超級跳是什麼？</h2>
            <button type="button" className="modal-close" aria-label="關閉說明" onClick={onClose}>
              ×
            </button>
          </header>
          <p className="sj-intro">
            一般跳只能越過「緊貼在旁邊」的那顆棋子。超級跳放寬了這個限制：中間那顆棋子可以離你遠一點，只要它
            <b>前面空幾格、後面就剛好空幾格</b>，就能沿著直線一口氣跳過去。
          </p>

          <div className="sj-demos">
            <figure className="sj-demo">
              <figcaption>一般跳：越過旁邊的一顆，落在正後方</figcaption>
              <Lane holes={3} pivot={1} land={2} label="一般跳：藍色棋子越過旁邊的紅色棋子，落在正後方" reduced={reduced} />
            </figure>
            <figure className="sj-demo">
              <figcaption>超級跳：前面空 2 格、後面也空 2 格，可以跳</figcaption>
              <Lane
                holes={7}
                pivot={3}
                land={6}
                label="超級跳：藍色棋子和紅色棋子之間空 2 格，紅色後面也空 2 格，藍色一口氣跳到第 7 個洞"
                reduced={reduced}
              />
            </figure>
            <figure className="sj-demo">
              <figcaption>跳不過去：前面空 2 格、後面只空 1 格，距離不一樣</figcaption>
              <Lane
                holes={6}
                pivot={3}
                land={null}
                wish={5}
                label="跳不過去：紅色前面空 2 格，後面只空 1 格，距離不一樣所以不能跳"
                reduced={reduced}
              />
            </figure>
          </div>

          <ul className="sj-notes">
            <li>只能走直線（棋盤上六個方向），一次只越過一顆棋子；中間的路上和落點都要是空的。</li>
            <li>跟一般跳一樣可以一路連跳，每一跳都要符合「前後空的格數一樣」。</li>
            <li>落點常常一下飛過大半個棋盤，節奏比經典玩法快很多。</li>
          </ul>

          <button type="button" className="btn" onClick={onClose}>
            知道了
          </button>
        </div>
      )}
    </dialog>
  );
}
