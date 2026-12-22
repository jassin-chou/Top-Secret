/** 聊天的共用畫面：對話泡泡、聊天視窗（兩種風格的內容一樣，擺的位置不同） */
import { CHAT_MAX_LEN, POKE_LINE, QUICK_LINES } from '@planehunt/shared';
import type { Bubble, Chat } from './useChat';

/** 對方說話時從畫面上方跳出來的泡泡 */
export function ChatBubbles({ bubbles }: { bubbles: Bubble[] }) {
  return (
    <div className="chat-bubbles" role="status" aria-live="polite">
      {bubbles.map((b) => (
        <p key={b.key} className={`chat-bubble${b.poke ? ' chat-bubble--poke' : ''}`}>
          <span className="chat-bubble-who" aria-hidden="true">
            {b.name.charAt(0)}
          </span>
          <span>
            <span className="chat-bubble-name">{b.poke ? `${b.name}戳了你一下` : b.name}</span>
            {b.text}
          </span>
        </p>
      ))}
    </div>
  );
}

/** 聊天視窗：紀錄、快捷句、自己打字。沒有 onClose 就是固定顯示、不能關 */
export function ChatPanel({ chat: c, onClose }: { chat: Chat; onClose?(): void }) {
  return (
    <section className="chat-panel" aria-label="聊天" onKeyDown={(e) => e.key === 'Escape' && onClose?.()}>
      <header className="chat-head">
        <h2>跟{c.chatWith}聊天</h2>
        {onClose && (
          <button type="button" className="chat-close" aria-label="關閉聊天" onClick={onClose}>
            ×
          </button>
        )}
      </header>

      <ol className="chat-log" ref={c.logRef}>
        {c.chat.length === 0 && <li className="chat-empty">還沒有人說話。按下面的快捷句，或自己打字。</li>}
        {c.chat.map((m) => {
          const mine = c.isMine(m);
          return (
            <li key={m.n} className={`chat-msg${mine ? ' chat-msg--mine' : ''}${m.line === POKE_LINE ? ' chat-msg--poke' : ''}`}>
              {!mine && <span className="chat-msg-name">{c.nameOf(m.by)}</span>}
              <span className="chat-msg-text">{c.textOf(m)}</span>
            </li>
          );
        })}
      </ol>

      <div className="chat-quick" role="group" aria-label="快捷句">
        {QUICK_LINES.map((l) => {
          const poke = l.id === POKE_LINE;
          return (
            <button
              key={l.id}
              type="button"
              className={`chat-chip${poke ? ' chat-chip--poke' : ''}`}
              disabled={c.sending || (poke && !c.pokeOk)}
              title={poke && !c.pokeOk ? '輪到對方、或你在等對方時才能催' : undefined}
              onClick={() => c.send({ line: l.id })}
            >
              {l.text}
            </button>
          );
        })}
      </div>

      <form className="chat-form" onSubmit={c.submit}>
        <input
          aria-label="自己打字"
          placeholder="說點什麼…"
          value={c.text}
          maxLength={CHAT_MAX_LEN}
          autoComplete="off"
          enterKeyHint="send"
          onChange={(e) => c.setText(e.target.value)}
        />
        <button type="submit" className="btn btn--small" disabled={c.sending || !c.text.trim()}>
          送出
        </button>
      </form>
      <label className="chat-mute">
        <input type="checkbox" checked={c.muted} onChange={(e) => c.toggleMute(e.target.checked)} />
        隱藏對方打的字（快捷句還是看得到）
      </label>
    </section>
  );
}
