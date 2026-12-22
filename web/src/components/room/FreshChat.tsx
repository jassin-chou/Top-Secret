/**
 * 新版對局中的下方工具列（說明、聊天、「太慢了！」），以及從它打開的聊天。
 * 有「標記」「開火」這種工具的遊戲會把工具填進 tools 插槽；
 * 畫面夠寬、遊戲又有留 chat 插槽時，聊天固定顯示在那裡，工具列就不再放聊天。
 */
import { useState } from 'react';
import { isPracticeBot, othersOf, type GameMode } from '@planehunt/shared';
import { ChatBubbles, ChatPanel } from '../chat/ChatPanel';
import { usePoke } from '../chat/PokeButton';
import { useChat, type ChatProps } from '../chat/useChat';
import { HowToPlay } from '../HowToPlay';
import { Dock, DockButton } from '../shell/Dock';
import { Fill, Slot, useHasSlot } from './slots';

export function FreshChat(props: ChatProps) {
  const { game, uid } = props;
  const inline = useHasSlot('chat');
  const chat = useChat(props, inline);
  const poke = usePoke(props);
  const [help, setHelp] = useState<GameMode | null>(null);
  // 只有打格子的遊戲、而且正在打的時候才有工具可以切換
  const hasTools = game.status === 'playing' && (game.settings.mode === 'plane' || game.settings.mode === 'ship');

  // 跟真人玩才有得催；還沒輪到他的時候先變淡，位置不會跳來跳去
  const people = othersOf(game, uid).some((id) => !isPracticeBot(id) && !game.players[id]?.bot);

  const helpItem = <DockButton icon="help" label="說明" title="怎麼玩" onClick={() => setHelp(game.settings.mode)} />;
  return (
    <>
      <ChatBubbles bubbles={inline ? [] : chat.bubbles} />
      {inline ? (
        <Fill name="chat">
          <ChatPanel chat={chat} />
        </Fill>
      ) : (
        chat.open && <ChatPanel chat={chat} onClose={() => chat.setOpen(false)} />
      )}

      <Dock label="對局工具" className="dock--room">
        {hasTools ? (
          <Slot name="tools" className="dock-tools" />
        ) : (
          <>
            {helpItem}
            <DockButton icon="play" label="對戰" title="回到棋盤" active onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />
          </>
        )}
        {!inline && (
          <DockButton
            icon="chat"
            label="聊天"
            title={chat.unread ? `聊天（${chat.unread} 則新訊息）` : '聊天'}
            badge={chat.unread}
            on={chat.open}
            onClick={() => chat.setOpen((v) => !v)}
          />
        )}
        {people && <DockButton icon="bell" label={poke.cooling ? '催了！' : '催他'} title={poke.label} disabled={!poke.can || poke.cooling} onClick={poke.poke} />}
        {hasTools && helpItem}
      </Dock>
      <HowToPlay mode={help} onClose={() => setHelp(null)} />
    </>
  );
}
