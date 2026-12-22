/** 飛機版、海戰棋的對戰畫面 */
import { themed } from '../theme/theme';
import { ClassicBattle } from './battle/ClassicBattle';
import { FreshBattle } from './battle/FreshBattle';

export { resultText } from './battle/useBattle';
export const Battle = themed({ classic: ClassicBattle, fresh: FreshBattle });
