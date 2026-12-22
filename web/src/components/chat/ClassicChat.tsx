/** 經典版的聊天：電腦在右下角有圓形按鈕，手機在畫面底部固定一條聊天列 */
import { useEffect } from 'react';
import { ChatBubbles, ChatPanel } from './ChatPanel';
import { PokeButton } from './PokeButton';
import { useChat, type ChatProps } from './useChat';

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ClassicChat(props: ChatProps) {
  const c = useChat(props);
  const { open, unread, setOpen } = c;
  const toggle = () => setOpen((v) => !v);

  // 有聊天按鈕時，提示訊息往上移，不要被按鈕擋住
  useEffect(() => {
    document.body.classList.add('has-chat');
    return () => document.body.classList.remove('has-chat');
  }, []);

  return (
    <>
      <ChatBubbles bubbles={c.bubbles} />
      {open && <ChatPanel chat={c} onClose={() => setOpen(false)} />}

      <button
        type="button"
        className={`chat-fab${open ? ' is-open' : ''}`}
        aria-expanded={open}
        aria-label={unread ? `聊天（${unread} 則新訊息）` : '聊天'}
        onClick={toggle}
      >
        <ChatIcon />
        {unread > 0 && <span className="chat-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {/* 手機：畫面底部固定一條聊天列，不會蓋住棋盤或按鈕 */}
      <div className="chat-dock">
        <button
          type="button"
          className={`chat-dock-open${open ? ' is-open' : ''}`}
          aria-expanded={open}
          aria-label={unread ? `聊天（${unread} 則新訊息）` : '聊天'}
          onClick={toggle}
        >
          <ChatIcon />
          <span className="chat-dock-text">{open ? '收起聊天' : c.preview}</span>
          {unread > 0 && <span className="chat-badge chat-badge--dock">{unread > 9 ? '9+' : unread}</span>}
        </button>
        <PokeButton {...props} />
      </div>
      <div className="chat-spacer" aria-hidden="true" />
    </>
  );
}
