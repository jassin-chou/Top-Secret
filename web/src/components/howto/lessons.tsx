/** 每種遊戲的圖解教學：一步講一件事，示意圖都可以動手操作 */
import { useState, type ComponentType } from 'react';
import type { GameMode } from '@planehunt/shared';
import { FirePlane, FireShips, PlacePlane, PlaceShip, PlaneOdds } from './board';
import { CheckersGoal, CheckersHops, CheckersSuper } from './checkers';
import { AbCompare, AbCrack, ColorCompare, ColorCrack } from './code';
import { DavinciGuess, DavinciSort, DavinciTurn } from './davinci';
import { GomokuFive, GomokuRules } from './gomoku';
import { PairsFlipping, PairsLead, PairsMatch } from './pairs';
import { RangeCall, RangeMiddle } from './range';
import { HINTS, RULES } from './rules';
import { TrioAsk, TrioFlip, TrioGoal } from './trio';

const LESSONS: Record<GameMode, Array<[title: string, Demo: ComponentType]>> = {
  plane: [
    ['把飛機藏進格子裡', PlacePlane],
    ['輪流開火，先找到機頭就贏', FirePlane],
    ['打中機身是線索', PlaneOdds],
  ],
  ship: [
    ['擺好艦隊，船之間要空開', PlaceShip],
    ['輪流開火，先擊沉全部就贏', FireShips],
  ],
  ab: [
    ['A 和 B 是什麼意思', AbCompare],
    ['輪流猜，先全對的人贏', AbCrack],
  ],
  range: [
    ['輪流喊數字，喊中的人輸', RangeCall],
    ['喊中間，對手最危險', RangeMiddle],
  ],
  color: [
    ['黑釘和白釘是什麼意思', ColorCompare],
    ['輪流猜，先全對的人贏', ColorCrack],
  ],
  checkers: [
    ['走一步，或一路跳過棋子', CheckersHops],
    ['超級跳：隔著空位也能跳', CheckersSuper],
    ['先全部走到對面就贏', CheckersGoal],
  ],
  gomoku: [
    ['輪流下，先連成五顆就贏', GomokuFive],
    ['連成六顆算不算贏', GomokuRules],
  ],
  trio: [
    ['翻到三張一樣就收下', TrioFlip],
    ['可以請人亮出最小或最大', TrioAsk],
    ['收下哪些才算贏', TrioGoal],
  ],
  davinci: [
    ['由小到大排，黑的在左邊', DavinciSort],
    ['看顏色和位置，猜是幾', DavinciGuess],
    ['一回合怎麼走', DavinciTurn],
  ],
  pairs: [
    ['翻兩張，一樣就收下', PairsFlipping],
    ['怎樣算一對', PairsMatch],
    ['收最多對的人贏', PairsLead],
  ],
};

export default function Lessons({ mode, onClose }: { mode: GameMode; onClose(): void }) {
  const [step, setStep] = useState(0);
  const list = LESSONS[mode];
  const [title, Demo] = list[step];
  const last = step === list.length - 1;
  return (
    <>
      <ol className="lesson-steps">
        {list.map(([name], i) => (
          <li key={name}>
            <button type="button" className={i === step ? 'is-now' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined} aria-label={`第 ${i + 1} 步：${name}`} onClick={() => setStep(i)} />
          </li>
        ))}
      </ol>
      <div className="lesson-scroll" key={step}>
        <h3 className="lesson-title">{title}</h3>
        <div className={`lesson lesson--${mode}`}>
          <Demo />
        </div>
        <details className="lesson-rules">
          <summary>看完整的文字規則</summary>
          <ol className="howto-steps">
            {RULES[mode].map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {HINTS[mode] && <p className="hint howto-hint">{HINTS[mode]}</p>}
        </details>
      </div>
      <footer className="lesson-foot">
        <button type="button" className="btn btn--quiet" disabled={!step} onClick={() => setStep(step - 1)}>
          上一步
        </button>
        <button type="button" className="btn" onClick={() => (last ? onClose() : setStep(step + 1))}>
          {last ? '知道了' : '下一步'}
        </button>
      </footer>
    </>
  );
}
