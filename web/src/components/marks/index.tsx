/**
 * 棋盤上的記號（以「格」為單位的 SVG）。
 * 飛機、船、開火結果、筆記…每一種都有經典版和新版兩種畫法，會跟著目前的風格換。
 */
import type { GameMode } from '@planehunt/shared';
import { themed } from '../../theme/theme';
import * as classic from './classic';
import * as fresh from './fresh';
import type { PlaneShapeProps } from './types';

export type { PlaneVariant } from './types';

export const BoardPaper = themed({ classic: classic.BoardPaper, fresh: fresh.BoardPaper });
export const PlaneShape = themed({ classic: classic.PlaneShape, fresh: fresh.PlaneShape });
export const ShipShape = themed({ classic: classic.ShipShape, fresh: fresh.ShipShape });
export const ShotMark = themed({ classic: classic.ShotMark, fresh: fresh.ShotMark });
export const EmptyHint = themed({ classic: classic.EmptyHint, fresh: fresh.EmptyHint });
export const PencilMark = themed({ classic: classic.PencilMark, fresh: fresh.PencilMark });
export const Highlight = themed({ classic: classic.Highlight, fresh: fresh.Highlight });

/** 依模式畫飛機或船 */
export function PieceShape({ mode, headLabel, ...piece }: PlaneShapeProps & { mode: GameMode }) {
  return mode === 'ship' ? <ShipShape {...piece} /> : <PlaneShape {...piece} headLabel={headLabel} />;
}
