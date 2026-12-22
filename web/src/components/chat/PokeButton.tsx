/**
 * 「太慢了！」：輪到對方、或在等對方時，可以戳他一下。
 */
import { useState } from 'react';
import { POKE_GAP_MS, POKE_LINE, opponentOf, othersOf, quickLineText, type GameDoc } from '@planehunt/shared';
import type { Act } from '../../pages/Room';
import { shortName } from '../TurnBanner';

interface PokeProps {
  game: GameDoc;
  uid: string;
  act: Act;
}

/** 現在催對方合不合理：輪到對方、或我已經好了在等對方 */
export function canPoke(game: GameDoc, uid: string): boolean {
  // 電腦不用戳
  const others = othersOf(game, uid).filter((id) => !game.players[id]?.left && !game.players[id]?.bot);
  if (!others.length) return false;
  if (game.status === 'playing') return !!game.turn && others.includes(game.turn);
  if (game.status === 'placing') return !!game.players[uid]?.ready && others.some((id) => !game.players[id]?.ready);
  if (game.status === 'finished') return game.rematch.includes(uid) && others.some((id) => !game.rematch.includes(id));
  return false;
}

function PokeIcon() {
  // 小鈴鐺：催一下
  return (
    <svg className="poke-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M12 3.5a5 5 0 0 0-5 5v3c0 .9-.3 1.7-.9 2.3L5 15v1.5h14V15l-1.1-1.2a3.3 3.3 0 0 1-.9-2.3v-3a5 5 0 0 0-5-5z"
        fill="currentColor"
      />
      <path d="M10 18.5a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** 戳對方一下：能不能戳、是不是冷卻中（送出後幾秒內不能再按） */
export function usePoke({ game, uid, act }: PokeProps) {
  const [cooling, setCooling] = useState(false);
  const opp = opponentOf(game, uid);
  const oppName = shortName((opp && game.players[opp]?.name) || '對手');
  return {
    can: canPoke(game, uid),
    cooling,
    label: `戳${oppName}一下：${quickLineText(POKE_LINE)}`,
    poke: async () => {
      setCooling(true);
      await act('say', { line: POKE_LINE });
      setTimeout(() => setCooling(false), POKE_GAP_MS);
    },
  };
}

/** 「太慢了！」按鈕 */
export function PokeButton({ inline = false, ...props }: PokeProps & { inline?: boolean }) {
  const { can, cooling, label, poke } = usePoke(props);
  if (!can) return null;
  return (
    <button
      type="button"
      // inline：放在色帶或等待區旁邊的那一顆；手機上改由畫面底部的聊天列提供
      className={`poke-btn${inline ? ' poke-btn--inline' : ''}`}
      disabled={cooling}
      aria-label={label}
      onClick={poke}
    >
      <PokeIcon />
      <span>{cooling ? '催了！' : quickLineText(POKE_LINE)}</span>
    </button>
  );
}
