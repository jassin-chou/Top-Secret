/** 首頁共用的邏輯：清掉「改房間」「挑戰好友」的狀態，第一次來先取暱稱 */
import { useEffect } from 'react';
import { useNickname } from '../../components/Nickname';
import { stopEditRoom } from '../../lib/editRoom';
import { stopChallenge } from '../../lib/social';

export function useStart(navigate: (path: string) => void) {
  // 回到首頁就不算在改房間、挑戰好友了
  useEffect(() => {
    stopEditRoom();
    stopChallenge();
  }, []);
  const { name, ask } = useNickname();

  // 第一次來：先跳出彈窗取暱稱
  useEffect(() => {
    if (!name) ask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 換頁；還沒取暱稱的話先問 */
  const go = (path: string) => (name ? navigate(path) : ask(() => navigate(path)));
  return { name, go };
}
