/** 棋盤上各種記號的參數：經典版和新版畫法不同，但用法完全一樣 */
import type { Cell, Plane, ShapeDef, Shot } from '@planehunt/shared';

export type PlaneVariant = 'mine' | 'ghost' | 'invalid' | 'reveal' | 'sunk';

export interface ShipShapeProps {
  plane: Plane;
  shape: ShapeDef;
  variant?: PlaneVariant;
}

export interface PlaneShapeProps extends ShipShapeProps {
  /** 機頭要不要標示（小張的形狀圖不用） */
  headLabel?: boolean;
}

export interface ShotProps {
  shot: Shot;
  /** 剛打出的那一發：播一次動畫 */
  fresh?: boolean;
  /** 這一格底下已經畫出飛機或船：新版改畫黃色圈圈，不把它蓋住 */
  onPiece?: boolean;
}

export interface CellProps {
  cell: Cell;
}

export interface HighlightProps extends CellProps {
  kind?: 'aim' | 'last' | 'blocked';
  /** 這一格底下已經畫出飛機或船 */
  onPiece?: boolean;
}
