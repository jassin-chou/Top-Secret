/** 對戰中的聊天。經典版是右下角按鈕或底部聊天列；新版放在下方工具列，電腦大畫面會固定在右邊 */
import { themed } from '../../theme/theme';
import { FreshChat } from '../room/FreshChat';
import { ClassicChat } from './ClassicChat';

export { PokeButton } from './PokeButton';
export const ChatWidget = themed({ classic: ClassicChat, fresh: FreshChat });
