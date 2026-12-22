/** 首頁。兩種風格的版面不同，邏輯共用 useStart、useJoinRoom */
import { themed } from '../../theme/theme';
import { ClassicStart } from './ClassicStart';
import { FreshStart } from './FreshStart';

export const StartStep = themed({ classic: ClassicStart, fresh: FreshStart });
