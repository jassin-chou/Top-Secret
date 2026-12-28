/** 對對碰所有的圖。整包要用到時才下載（web/src/components/pairs/useArt.ts） */
import { MIX_OF, PAIRS_FACES, PAIRS_FACE_LIST, type PairsFace } from '@planehunt/shared';
import { ANIMAL, FRUIT, SHAPE } from './basic';
import { FLAG } from './flags';
import { GARDEN } from './garden';
import type { PairIcon } from './kit';
import { MAGIC } from './magic';
import { MUSIC } from './music';
import { NEWYEAR } from './newyear';
import { KALEIDO, PATTERN } from './pattern';
import { RIDE } from './ride';
import { SEA } from './sea';
import { CLOCK, DOMINO, MAHJONG, STROOP, XIANGQI } from './signs';
import { SNACK } from './snack';
import { SPACE } from './space';
import { SPORT } from './sport';
import { SWEET } from './sweet';
import { XMAS } from './xmas';

const PICS = {
  fruit: FRUIT,
  animal: ANIMAL,
  shape: SHAPE,
  sea: SEA,
  ride: RIDE,
  snack: SNACK,
  sweet: SWEET,
  space: SPACE,
  newyear: NEWYEAR,
  xmas: XMAS,
  sport: SPORT,
  music: MUSIC,
  garden: GARDEN,
  magic: MAGIC,
};

export const ART: Partial<Record<PairsFace, PairIcon[]>> = {
  ...PICS,
  mix: MIX_OF.flatMap((face) => PICS[face]),
  mahjong: MAHJONG,
  domino: DOMINO,
  xiangqi: XIANGQI,
  flag: FLAG,
  pattern: PATTERN,
  kaleido: KALEIDO,
  clock: CLOCK,
  stroop: STROOP,
};

export { STROOP_COLORS } from './signs';

// 開發時檢查：加了名字卻忘了畫圖，或順序少一個，牌面就會對不起來
if (import.meta.env?.DEV) {
  for (const face of PAIRS_FACE_LIST) {
    const { kinds, text } = PAIRS_FACES[face];
    if (!text && face !== 'poker' && ART[face]?.length !== kinds.length) console.error(`牌庫「${face}」有 ${kinds.length} 種，圖有 ${ART[face]?.length ?? 0} 張`);
  }
}
