/** 「換外觀」：彈窗放在最外層，按鈕放在各自的首頁（經典版在下方，新版在玩家卡片的「我的」裡） */
import { Modal } from '../components/Modal';
import { ThemePicker } from './ThemePicker';
import { useTheme } from './theme';

export function AppearanceDialog() {
  const { picking, setPicking } = useTheme();
  return (
    <Modal open={picking} title="換外觀" className="appearance-modal" onClose={() => setPicking(false)}>
      <ThemePicker />
    </Modal>
  );
}
