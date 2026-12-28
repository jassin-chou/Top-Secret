/** 線上房間輪到電腦時，由真人的瀏覽器提醒伺服器「該電腦走了」（練習模式的電腦在 practiceBackend 裡自己動） */
import { useEffect } from 'react';
import { isOnlineBot, isParty, partyBotDelay, type GameDoc } from '@planehunt/shared';

export function useBotDriver(game: GameDoc, uid: string, botAct: (action: string, body?: object) => Promise<unknown>) {
  const { seq, turn } = game;
  const active = game.status === 'playing' && isOnlineBot(game, turn);
  // 每位真人都會提醒，但一個一個輪：前面的人沒成功（斷線、關掉網頁）才換下一位
  const order = game.playerIds.filter((id) => !game.players[id].left && !isOnlineBot(game, id)).indexOf(uid);
  const delay = isParty(game.settings) ? partyBotDelay(game) : 800 + (seq % 5) * 100;
  useEffect(() => {
    if (!active || order < 0) return;
    const nudge = () => void botAct('botMove', { seq });
    const first = setTimeout(nudge, delay + order * 2500);
    // 萬一沒成功（網路不穩）就再提醒，直到局面變了為止
    const again = setInterval(nudge, 6000 + order * 1500);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [active, order, delay, seq, turn, botAct]);
}
