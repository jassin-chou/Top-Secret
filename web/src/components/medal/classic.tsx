/**
 * 經典版的獎牌：平塗的原子筆風格。普通是描邊，稀有多一圈內框，
 * 史詩整面蓋滿像印章，傳說再多一圈雙線外框。
 */
import type { MedalColor } from '@planehunt/shared';
import { MedalBody, MedalGlyph } from './parts';
import type { MedalArtProps } from './index';

/**
 * 每個顏色只有一個「墨水色」，跟網站的原子筆、紅印章同一套：
 * 平塗、單色描邊，不用漸層和反光。
 */
const INK: Record<MedalColor, string> = {
  bronze: '#a8612f',
  silver: '#5d626a',
  gold: '#b7860b',
  ruby: '#cf2338',
  sapphire: '#223f94',
  teal: '#1c7a80',
  amethyst: '#6f52a8',
  emerald: '#1d8a4e',
  rose: '#c2507a',
  obsidian: '#1d2431',
  midnight: '#182e70',
};

/** 把墨水色調淡成紙上的淡色（混白） */
function tint(hex: string, amount = 0.88): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

export function ClassicMedalArt({ medal: m }: MedalArtProps) {
  const ink = INK[m.color];
  // 普通、稀有：淡色底＋墨水描邊（稀有多一圈內框）；史詩、傳說：整個蓋滿，像紅印章
  const solid = m.tier >= 3;
  const fill = solid ? ink : tint(ink);
  const ring = m.tier === 1 ? null : solid ? '#ffffff' : ink;
  // 傳說：外面再多一圈墨水線（中間留一條白縫），像雙線框的印章
  const legend = m.tier === 4;
  const flat = (color: string, width: number) => ({ fill: color, dark: color, edge: color, ring: null, width });
  return (
    <g transform={legend ? 'translate(2.4 2.4) scale(.88)' : undefined}>
      {legend && (
        <>
          <MedalBody shape={m.shape} paint={flat(ink, 6.4)} />
          <MedalBody shape={m.shape} paint={flat('#ffffff', 3.6)} />
        </>
      )}
      <MedalBody shape={m.shape} paint={{ fill, dark: solid ? ink : tint(ink, 0.6), edge: ink, ring }} />
      <MedalGlyph shape={m.shape} icon={m.icon} color={solid ? '#ffffff' : ink} bg={fill} />
    </g>
  );
}
