/** 獎牌圖示（SVG）：形狀 × 顏色 × 圖案。兩種風格各有自己的上色方式，會跟著外觀換 */
import { medalById, type Medal as MedalInfo } from '@planehunt/shared';
import { themed } from '../../theme/theme';
import { ClassicMedalArt } from './classic';
import { FreshMedalArt } from './fresh';

export interface MedalArtProps {
  medal: MedalInfo;
  /** 還沒拿到 */
  locked: boolean;
}

const MedalArt = themed({ classic: ClassicMedalArt, fresh: FreshMedalArt });

interface Props {
  id: string;
  size?: number;
  /** 還沒拿到：灰階顯示 */
  locked?: boolean;
  /** 不在旁邊顯示文字時，讀螢幕軟體會念出名稱 */
  label?: boolean;
}

export function Medal({ id, size = 22, locked = false, label = true }: Props) {
  const m = medalById(id);
  if (!m) return null;
  return (
    <svg
      className={`medal medal--t${m.tier}${locked ? ' is-locked' : ''}`}
      viewBox="0 0 40 40"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label ? `${m.name}：${m.desc}` : undefined}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {label && <title>{`${m.name}：${m.desc}`}</title>}
      <MedalArt medal={m} locked={locked} />
    </svg>
  );
}
