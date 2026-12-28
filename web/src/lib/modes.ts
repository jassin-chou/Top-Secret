import { ALL_MODES, type GameMode } from '@planehunt/shared';

export { ALL_MODES };

/** 一句話說怎樣算贏（首頁的遊戲卡片、手機的選玩法頁） */
export const MODE_GOAL: Record<GameMode, string> = {
  plane: '先找到機頭就贏',
  ship: '先擊沉所有船',
  ab: '先猜中對方的密碼',
  range: '喊中密碼的人輸',
  color: '猜顏色和位置',
  checkers: '先走到對面的家',
  gomoku: '先連成五顆',
  trio: '靠記憶湊三張一樣的',
  davinci: '猜出別人的數字',
  pairs: '靠記性收最多對',
};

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
  pairs: '對對碰',
};
