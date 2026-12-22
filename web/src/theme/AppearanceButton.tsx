/** 經典版首頁下方的「外觀」按鈕：打開彈窗換風格（新版是從玩家卡片進去） */
import { useState } from 'react';
import { Modal } from '../components/Modal';
import { ThemePicker } from './ThemePicker';

export function AppearanceButton() {
  const [open, setOpen] = useState(false);
  return (
    <div className="appearance-row">
      <button type="button" className="btn btn--quiet btn--small" onClick={() => setOpen(true)}>
        換外觀
      </button>
      <Modal open={open} title="換外觀" onClose={() => setOpen(false)}>
        <ThemePicker />
      </Modal>
    </div>
  );
}
