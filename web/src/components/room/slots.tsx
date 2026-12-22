/**
 * 房間畫面裡的「插槽」：下方工具列、右邊聊天欄的位置由外框決定，
 * 內容由各個遊戲或聊天元件自己填進來（用 portal，狀態留在原本的元件裡）。
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type SlotName = 'tools' | 'chat';
type Slots = Record<SlotName, HTMLElement | null>;

const Ctx = createContext<{ slots: Slots; place(name: SlotName, el: HTMLElement | null): void }>({
  slots: { tools: null, chat: null },
  place: () => {},
});

export function RoomSlots({ children }: { children: ReactNode }) {
  const [slots, setSlots] = useState<Slots>({ tools: null, chat: null });
  const place = useCallback((name: SlotName, el: HTMLElement | null) => setSlots((s) => (s[name] === el ? s : { ...s, [name]: el })), []);
  const api = useMemo(() => ({ slots, place }), [slots, place]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

/** 挖一個洞，等別人來填 */
export function Slot({ name, className }: { name: SlotName; className: string }) {
  const { place } = useContext(Ctx);
  const ref = useCallback((el: HTMLElement | null) => place(name, el), [place, name]);
  return <div className={className} ref={ref} />;
}

/** 目前畫面上有沒有這個洞 */
export function useHasSlot(name: SlotName): boolean {
  return useContext(Ctx).slots[name] !== null;
}

/** 把內容填進洞裡 */
export function Fill({ name, children }: { name: SlotName; children: ReactNode }) {
  const el = useContext(Ctx).slots[name];
  return el && createPortal(children, el);
}
