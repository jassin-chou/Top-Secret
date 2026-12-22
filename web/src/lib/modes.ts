import type { GameMode } from '@planehunt/shared';

/** 七種玩法，照選單上的順序 */
export const ALL_MODES: GameMode[] = ['plane', 'ship', 'ab', 'range', 'color', 'checkers', 'gomoku'];

export const MODE_NAME: Record<GameMode, string> = {
  plane: '飛機版',
  ship: '海戰棋',
  ab: '幾A幾B',
  range: '終極密碼',
  color: '珠璣妙算',
  checkers: '跳棋',
  gomoku: '五子棋',
};
