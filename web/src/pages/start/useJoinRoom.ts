/** 輸入 6 碼房號加入朋友的房間（加入頁、新版首頁共用） */
import { useState, type FormEvent } from 'react';
import { CODE_RE } from '@planehunt/shared';
import { preferredPegColor } from '../../components/PegColorPicker';
import { useNickname } from '../../components/Nickname';
import { useToast } from '../../components/Toasts';
import type { LobbyProps } from '../Lobby';

export function useJoinRoom({ backend, bootError, navigate }: Pick<LobbyProps, 'backend' | 'bootError' | 'navigate'>) {
  const toast = useToast();
  const { name, ask } = useNickname();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const join = async (e: FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase().replace(/[\s-]/g, '');
    if (!CODE_RE.test(c)) {
      toast('房號是 6 碼英數字，請再確認一次');
      return;
    }
    if (!backend) {
      toast(bootError ? '連不上遊戲伺服器，暫時不能加入房間' : '正在連線伺服器，請稍等一下再試');
      return;
    }
    if (!name) {
      ask();
      return;
    }
    setBusy(true);
    try {
      // 不知道房間玩什麼：先帶著這台裝置記得的棋子顏色，不是跳棋就不會用到
      await backend.call('join', { gameId: c, name, color: preferredPegColor() });
      navigate(`/r/${c}`);
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return { code, setCode, busy, join };
}
