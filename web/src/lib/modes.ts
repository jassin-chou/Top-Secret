import { ALL_MODES, type GameMode } from '@planehunt/shared';

export { ALL_MODES };

export const MODE_NAME: Record<GameMode, string> = {
  plane: '飛機版',
  ship: '海戰棋',
  ab: '幾A幾B',
  range: '終極密碼',
  color: '珠璣妙算',
  checkers: '跳棋',
  gomoku: '五子棋',
  trio: '三重奏',
  davinci: '達文西密碼',
};
