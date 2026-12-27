/**
 * 新版的獎牌：圓角的彩色徽章，下緣有一道深色，跟首頁的插圖、棋盤的格子同一套。
 *   普通：淡色底、彩色圖案      稀有：整面填色、白色圖案
 *   史詩：再加一圈白色內框      傳說：外面再鑲一圈金邊
 */
import type { MedalColor } from '@planehunt/shared';
import { MedalBody, MedalGlyph, type Paint } from './parts';
import type { MedalArtProps } from './index';

interface Tone {
  /** 主要顏色 */
  main: string;
  /** 下緣和緞帶的深色 */
  deep: string;
  /** 普通獎牌的淡底 */
  pale: string;
}

const TONE: Record<MedalColor, Tone> = {
  bronze: { main: '#c87a3f', deep: '#99572a', pale: '#f8e4d3' },
  silver: { main: '#7f90a6', deep: '#5c6c82', pale: '#e6ecf2' },
  gold: { main: '#ec9612', deep: '#b87005', pale: '#ffeec9' },
  ruby: { main: '#e2555a', deep: '#b0353c', pale: '#fde0df' },
  sapphire: { main: '#4377d1', deep: '#2c569f', pale: '#dfe9fb' },
  teal: { main: '#12a594', deep: '#0b7568', pale: '#d5f1ec' },
  amethyst: { main: '#8a63c9', deep: '#64429d', pale: '#ebe2f9' },
  emerald: { main: '#43a45c', deep: '#2b7a40', pale: '#dcf2e0' },
  rose: { main: '#e0709a', deep: '#b04a72', pale: '#fce3ec' },
  obsidian: { main: '#3d4b63', deep: '#232e40', pale: '#e2e6ec' },
  midnight: { main: '#34508f', deep: '#203668', pale: '#dde4f4' },
};
const LOCKED: Tone = { main: '#b9c7ca', deep: '#ccd8da', pale: '#e4ecec' };
/** 傳說的金邊：比金色獎牌再亮一點 */
const RIM = { main: '#ffd566', deep: '#dba021' };

/** 單色的外形；線條跟主體同色又粗一點，尖角就會變圓 */
const plain = (color: string, width: number, extra?: Partial<Paint>): Paint => ({ fill: color, dark: color, edge: color, ring: null, width, ...extra });

export function FreshMedalArt({ medal: m, locked }: MedalArtProps) {
  const tone = locked ? LOCKED : TONE[m.color];
  const filled = m.tier >= 2 && !locked;
  const fill = filled ? tone.main : tone.pale;
  const under = filled ? tone.deep : locked ? tone.deep : tone.main;
  // 專屬獎牌靠形狀認，不鑲金邊
  const legend = m.tier === 4 && !m.exclusive && !locked;
  const { shape } = m;
  return (
    <g transform={legend ? 'translate(3.4 2.8) scale(.83)' : 'translate(1.2 .6) scale(.94)'}>
      {legend && (
        <>
          <g transform="translate(0 2)">
            <MedalBody shape={shape} paint={plain(RIM.deep, 8.5)} />
          </g>
          <MedalBody shape={shape} paint={plain(RIM.main, 8.5)} />
        </>
      )}
      <g transform="translate(0 1.9)">
        <MedalBody shape={shape} paint={plain(under, 2.6)} />
      </g>
      <MedalBody shape={shape} paint={plain(fill, 2.6, { dark: under, ring: m.tier >= 3 && !locked ? '#ffffff' : null })} />
      <MedalGlyph shape={shape} icon={m.icon} color={filled ? '#ffffff' : locked ? LOCKED.main : tone.deep} bg={fill} />
    </g>
  );
}
