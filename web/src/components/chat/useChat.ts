/**
 * 對戰中的聊天（只有邏輯，沒有畫面）：
 *   - 新訊息跳對話泡泡；被「戳」的時候畫面會晃一下、手機會震動
 *   - 未讀數、隱藏對方打的字、送出訊息
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { POKE_LINE, opponentOf, quickLineText, type ChatMessage, type GameDoc } from '@planehunt/shared';
import type { Act } from '../../pages/Room';
import { shortName } from '../TurnBanner';
import { canPoke } from './PokeButton';

const MUTE_KEY = 'planehunt.chatMute';

export interface ChatProps {
  game: GameDoc;
  uid: string;
  act: Act;
}

export interface Bubble {
  key: number;
  name: string;
  text: string;
  poke: boolean;
}

export type Chat = ReturnType<typeof useChat>;

function messageText(m: ChatMessage) {
  return m.line ? quickLineText(m.line) : (m.text ?? '');
}

/** alwaysOpen：聊天固定顯示在畫面上（新版的電腦對戰畫面），收到的訊息都算已讀 */
export function useChat({ game, uid, act }: ChatProps, alwaysOpen = false) {
  const chat = game.chat ?? [];
  const lastN = chat[chat.length - 1]?.n ?? 0;
  const opp = opponentOf(game, uid);
  const oppName = shortName((opp && game.players[opp]?.name) || '對手');
  const nameOf = (id: string) => shortName(game.players[id]?.name || oppName);
  // 三人房：聊天標題寫「大家」
  const crowd = game.playerIds.length > 2;
  const chatWith = crowd ? '大家' : oppName;

  const [opened, setOpen] = useState(false);
  const open = opened || alwaysOpen;
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  });
  // 進到這個畫面之前的訊息都算已讀、也不跳泡泡
  const [readN, setReadN] = useState(lastN);
  const seenN = useRef(lastN);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const logRef = useRef<HTMLOListElement>(null);

  const hidden = (m: ChatMessage) => muted && m.by !== uid && !!m.text;

  // 新訊息：對方的跳泡泡；被戳就晃一下、震動
  useEffect(() => {
    const fresh = chat.filter((m) => m.n > seenN.current);
    if (!fresh.length) return;
    seenN.current = lastN;
    for (const m of fresh) {
      if (m.by === uid || hidden(m)) continue;
      const poke = m.line === POKE_LINE;
      // 三人房：泡泡上寫是誰說的
      const who = nameOf(m.by);
      const bubble: Bubble = { key: m.n, name: who, text: messageText(m), poke };
      setBubbles((list) => [...list.slice(-2), bubble]);
      setTimeout(() => setBubbles((list) => list.filter((b) => b.key !== bubble.key)), 4500);
      if (poke) {
        const root = document.documentElement;
        root.classList.remove('is-poked');
        void root.offsetWidth; // 重新觸發動畫
        root.classList.add('is-poked');
        setTimeout(() => root.classList.remove('is-poked'), 700);
        navigator.vibrate?.([80, 60, 140]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastN]);

  // 打開聊天時全部算已讀，並捲到最新一則
  useEffect(() => {
    if (!open) return;
    setReadN(lastN);
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [open, lastN]);

  const unread = useMemo(
    () => (open ? 0 : chat.filter((m) => m.n > readN && m.by !== uid && !hidden(m)).length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chat, readN, open, uid, muted],
  );

  const pokeOk = canPoke(game, uid);
  // 手機底部的聊天列會顯示最新一則（被隱藏的字不顯示）
  const latest = [...chat].reverse().find((m) => !hidden(m));
  const preview = latest ? `${latest.by === uid ? '你' : nameOf(latest.by)}：${messageText(latest)}` : `跟${chatWith}聊天`;
  const send = async (body: { line?: string; text?: string }) => {
    setSending(true);
    const ok = await act('say', body);
    setSending(false);
    return ok;
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (await send({ text })) setText('');
  };
  const toggleMute = (on: boolean) => {
    setMuted(on);
    try {
      localStorage.setItem(MUTE_KEY, on ? '1' : '0');
    } catch {
      // 不能存也沒關係
    }
  };

  return {
    chat,
    chatWith,
    open,
    setOpen,
    unread,
    preview,
    bubbles,
    logRef,
    pokeOk,
    sending,
    send,
    text,
    setText,
    submit,
    muted,
    toggleMute,
    isMine: (m: ChatMessage) => m.by === uid,
    nameOf,
    textOf: (m: ChatMessage) => (hidden(m) ? '（已隱藏對方打的字）' : messageText(m)),
  };
}
