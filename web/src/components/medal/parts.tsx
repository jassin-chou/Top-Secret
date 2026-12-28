/** 獎牌的外形（40×40）和中間的圖案（16×16）：兩種風格共用，只有上色的方式不同 */
import type { ReactNode } from 'react';
import type { MedalIcon, MedalShape } from '@planehunt/shared';

/** 一面獎牌怎麼上色 */
export interface Paint {
  /** 主體 */
  fill: string;
  /** 緞帶尾巴、皇冠底座 */
  dark: string;
  /** 外框 */
  edge: string;
  /** 內圈（不畫就是 null） */
  ring: string | null;
  /** 外框粗細：不給就用每種形狀原本的粗細；畫多一圈外框時會用粗線再描一次 */
  width?: number;
}

/** 外形。body 是主體，back 是畫在主體後面的裝飾（例如緞帶尾巴） */
function shapeParts(shape: MedalShape, { fill, dark, edge, ring, width }: Paint): { body: ReactNode; back?: ReactNode } {
  const w = (base: number) => width ?? base;
  const common = { fill, stroke: edge, strokeWidth: w(1.6), strokeLinejoin: 'round' as const };
  const inner = ring ? { fill: 'none', stroke: ring, strokeWidth: 1, strokeOpacity: 0.7 } : null;
  switch (shape) {
    case 'round':
      return {
        body: (
          <>
            <circle cx="20" cy="20" r="17" {...common} />
            {inner && <circle cx="20" cy="20" r="13.2" {...inner} />}
          </>
        ),
      };
    case 'shield':
      return {
        body: (
          <>
            <path d="M20 2.5 34.5 8v11c0 9.5-6.2 15.6-14.5 18.5C11.7 34.6 5.5 28.5 5.5 19V8z" {...common} />
            {inner && <path d="M20 6.5 31 10.6V19c0 7.3-4.7 12.1-11 14.6-6.3-2.5-11-7.3-11-14.6v-8.4z" {...inner} />}
          </>
        ),
      };
    case 'star':
      return {
        body: (
          <path
            d="M20 2.2l4.9 10.6 11.6 1.3-8.6 7.9 2.4 11.4L20 27.6 9.7 33.4l2.4-11.4-8.6-7.9 11.6-1.3z"
            {...common}
          />
        ),
      };
    case 'hex':
      return {
        body: (
          <>
            <path d="M20 2.5 35.2 11.2v17.6L20 37.5 4.8 28.8V11.2z" {...common} />
            {inner && <path d="M20 6.6 31.6 13.3v13.4L20 33.4 8.4 26.7V13.3z" {...inner} />}
          </>
        ),
      };
    case 'diamond':
      return {
        body: (
          <>
            <path d="M20 1.8 38.2 20 20 38.2 1.8 20z" {...common} />
            {inner && <path d="M20 6.5 33.5 20 20 33.5 6.5 20z" {...inner} />}
          </>
        ),
      };
    case 'ribbon': {
      // 玫瑰花結：鋸齒圓 + 兩條緞帶尾巴
      const pts: string[] = [];
      for (let i = 0; i < 24; i++) {
        const r = i % 2 ? 13.2 : 15.6;
        const a = (Math.PI * 2 * i) / 24 - Math.PI / 2;
        pts.push(`${(20 + r * Math.cos(a)).toFixed(2)},${(16.5 + r * Math.sin(a)).toFixed(2)}`);
      }
      return {
        back: (
          <>
            <path d="M12.5 24 8 38.5l5.2-2.6 3.3 3.4L19.5 27z" fill={dark} stroke={edge} strokeWidth={w(1.2)} strokeLinejoin="round" />
            <path d="M27.5 24 32 38.5l-5.2-2.6-3.3 3.4L20.5 27z" fill={dark} stroke={edge} strokeWidth={w(1.2)} strokeLinejoin="round" />
          </>
        ),
        body: (
          <>
            <polygon points={pts.join(' ')} {...common} />
            {inner && <circle cx="20" cy="16.5" r="10" {...inner} />}
          </>
        ),
      };
    }
    case 'heart': {
      const heart = 'M20 36.2C9.2 28.6 3 22.2 3 14.4 3 8.9 7.1 5 12 5c3.3 0 6.3 1.8 8 4.7C21.7 6.8 24.7 5 28 5c4.9 0 9 3.9 9 9.4 0 7.8-6.2 14.2-17 21.8z';
      return {
        body: (
          <>
            <path d={heart} {...common} />
            {inner && <path d={heart} transform="translate(4.2 3.9) scale(.79)" {...inner} />}
          </>
        ),
      };
    }
    case 'crown':
      return {
        body: (
          <>
            <path d="M4.5 31.5 6.2 11.5l7.6 7.8L20 6.2l6.2 13.1 7.6-7.8 1.7 20z" {...common} />
            <rect x="4.5" y="31" width="31" height="5.5" rx="1.6" fill={dark} stroke={edge} strokeWidth={w(1.2)} />
            <circle cx="6.2" cy="10.5" r="2" fill={fill} stroke={edge} strokeWidth={w(1.1)} />
            <circle cx="20" cy="5.2" r="2.2" fill={fill} stroke={edge} strokeWidth={w(1.1)} />
            <circle cx="33.8" cy="10.5" r="2" fill={fill} stroke={edge} strokeWidth={w(1.1)} />
          </>
        ),
      };
  }
}

/** 整個外形：先畫後面的裝飾，再畫主體 */
export function MedalBody({ shape, paint }: { shape: MedalShape; paint: Paint }) {
  const { back, body } = shapeParts(shape, paint);
  return (
    <>
      {back}
      {body}
    </>
  );
}

/** 圖案放在外形裡的位置：星形中間比較窄，縮小一點、往下一點；皇冠和緞帶也各有自己的中心 */
const ICON_BOX: Partial<Record<MedalShape, string>> = {
  star: 'translate(14 14.4) scale(.75)',
  crown: 'translate(13 18) scale(.875)',
  ribbon: 'translate(13 9.5) scale(.875)',
  heart: 'translate(13 11.2) scale(.875)',
};

/** 中間的圖案。color 是圖案的顏色，bg 是挖空的地方要露出的底色 */
export function MedalGlyph({ shape, icon, color, bg }: { shape: MedalShape; icon: MedalIcon; color: string; bg: string }) {
  return <g transform={ICON_BOX[shape] ?? 'translate(12 12)'}>{iconPaths(icon, color, bg)}</g>;
}

/** 中間的圖案（畫在 16×16 的格子裡） */
function iconPaths(icon: MedalIcon, c: string, bg: string): ReactNode {
  const stroke = { fill: 'none', stroke: c, strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (icon) {
    case 'star':
      return <path d="M8 1.5l1.9 4 4.4.5-3.3 3 .9 4.3L8 11.1l-3.9 2.2.9-4.3-3.3-3 4.4-.5z" fill={c} />;
    case 'swords':
      return (
        <>
          <path d="M2.5 2.5l11 11M13.5 2.5l-11 11" {...stroke} />
          <path d="M2.5 10.2l3.3 3.3M13.5 10.2l-3.3 3.3" {...stroke} />
        </>
      );
    case 'trophy':
      return (
        <>
          <path d="M4 1.5h8v3.6a4 4 0 0 1-8 0z" fill={c} />
          <path d="M4 3H1.8v1A2.6 2.6 0 0 0 4.4 6.6M12 3h2.2v1a2.6 2.6 0 0 1-2.6 2.6" {...stroke} strokeWidth={1.3} />
          <rect x="6.8" y="9" width="2.4" height="3" fill={c} />
          <rect x="4.5" y="12.3" width="7" height="2.2" rx=".6" fill={c} />
        </>
      );
    case 'flame':
      return <path d="M8 .8c1 3 4.3 4.6 4.3 8.6A4.3 4.3 0 0 1 8 15.2a4.3 4.3 0 0 1-4.3-4.3c0-2.2 1.1-3.4 2.2-4.4 0 1.7.7 2.6 1.6 2.8C6.8 7 7 3.9 8 .8z" fill={c} />;
    case 'plane':
      // 跟網站 logo 一樣的飛機
      return <path d="M6.2 1.5h3.6v3.3h5.4v3H9.8v3.1h2.6v3.6H3.6v-3.6h2.6V7.8H.8v-3h5.4z" fill={c} />;
    case 'ship':
      return (
        <>
          <path d="M.8 9.3h14.4l-2.6 4.6H3.4z" fill={c} />
          <rect x="4.6" y="5.6" width="6.8" height="3" rx=".6" fill={c} />
          <path d="M8 1.2v4.2M8 1.6l3 1.2-3 1.1" {...stroke} strokeWidth={1.2} />
        </>
      );
    case 'digits':
      return (
        <text x="8" y="12.2" textAnchor="middle" fontSize="10.5" fontWeight="700" fill={c} fontFamily="inherit" letterSpacing="-0.3">
          AB
        </text>
      );
    case 'triad':
      return (
        <>
          <circle cx="8" cy="3.6" r="2.6" fill={c} />
          <circle cx="3.4" cy="11.6" r="2.6" fill={c} />
          <circle cx="12.6" cy="11.6" r="2.6" fill={c} />
          <path d="M8 3.6 3.4 11.6h9.2z" fill="none" stroke={c} strokeWidth="1" strokeOpacity=".7" />
        </>
      );
    case 'target':
      return (
        <>
          <circle cx="8" cy="8" r="6.4" {...stroke} strokeWidth={1.5} />
          <circle cx="8" cy="8" r="3.4" {...stroke} strokeWidth={1.5} />
          <circle cx="8" cy="8" r="1.3" fill={c} />
        </>
      );
    case 'code':
      return <path d="M4.9 4 1.2 8l3.7 4M11.1 4l3.7 4-3.7 4M9.4 2.8 6.6 13.2" {...stroke} />;
    case 'stones':
      // 一黑一白兩顆棋子：五子棋
      return (
        <>
          <circle cx="5.8" cy="9.2" r="4.2" fill={c} />
          <circle cx="10.6" cy="6.4" r="4" fill={bg} stroke={c} strokeWidth={1.6} />
        </>
      );
    case 'trio':
      // 三張牌：三重奏
      return (
        <>
          <rect x=".9" y="4" width="6" height="9" rx="1.4" transform="rotate(-14 3.9 8.5)" fill={c} />
          <rect x="9.1" y="4" width="6" height="9" rx="1.4" transform="rotate(14 12.1 8.5)" fill={c} />
          <rect x="4.4" y="2" width="7.2" height="11" rx="1.6" fill={c} stroke={bg} strokeWidth={1.1} />
        </>
      );
    case 'tiles':
      // 一黑一白兩張牌：達文西密碼
      return (
        <>
          <rect x="1.4" y="2.4" width="6" height="11.2" rx="1.5" fill={c} />
          <rect x="9" y="2.8" width="5.2" height="10.4" rx="1.3" fill={bg} stroke={c} strokeWidth={1.3} />
          <path d="M10.6 6.4a1 1 0 1 1 1.4 1l-.4.7M11.6 10.2v.1" {...stroke} strokeWidth={1.1} />
        </>
      );
    case 'pairs':
      // 兩張一樣的牌：對對碰
      return (
        <>
          <rect x="1.2" y="2.6" width="7.4" height="10.8" rx="1.7" transform="rotate(-7 4.900 8)" fill={c} />
          <rect x="7.600" y="2.600" width="7.400" height="10.800" rx="1.700" transform="rotate(7 11.300 8)" fill={c} stroke={bg} strokeWidth={1} />
          <circle cx="4.300" cy="8" r="1.700" fill={bg} />
          <circle cx="11.400" cy="8" r="1.700" fill={bg} />
        </>
      );
    case 'fiveRow':
      // 五顆連成一線
      return (
        <>
          {[2.4, 5.2, 8, 10.8, 13.6].map((v) => (
            <circle key={v} cx={v} cy={16 - v} r={1.75} fill={c} />
          ))}
        </>
      );
    case 'lens':
      // 放大鏡：覆盤、推理
      return (
        <>
          <circle cx="6.6" cy="6.6" r="4.6" {...stroke} strokeWidth={1.9} />
          <path d="M10 10l4.4 4.4" {...stroke} strokeWidth={2.4} />
          <path d="M4.4 7.6l1.6-2 1.4 1.3 1.5-2.2" {...stroke} strokeWidth={1.2} />
        </>
      );
    case 'dice':
      // 骰子：運氣
      return (
        <>
          <rect x="1.8" y="1.8" width="12.4" height="12.4" rx="2.6" fill={c} />
          <circle cx="5" cy="5" r="1.25" fill={bg} />
          <circle cx="8" cy="8" r="1.25" fill={bg} />
          <circle cx="11" cy="11" r="1.25" fill={bg} />
        </>
      );
    case 'bolt':
      return <path d="M9.6.8 3 9.2h4.3L6.2 15.2l6.8-8.6H8.6z" fill={c} />;
    case 'shield':
      return (
        <>
          <path d="M8 1.2l5.8 2v4.6c0 3.6-2.5 5.9-5.8 7.2-3.3-1.3-5.8-3.6-5.8-7.2V3.2z" fill={c} />
          <path d="M5.3 8l2 2 3.6-3.8" fill="none" stroke={bg} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'arrow':
      return <path d="M8 1.2l5.6 6.4h-3.4v7.2H5.8V7.6H2.4z" fill={c} />;
    case 'eye':
      return (
        <>
          <path d="M.8 8c2-3.6 4.5-5.2 7.2-5.2S13.2 4.4 15.2 8c-2 3.6-4.5 5.2-7.2 5.2S2.8 11.6.8 8z" fill={c} />
          <circle cx="8" cy="8" r="2.6" fill={bg} />
          <circle cx="8" cy="8" r="1.1" fill={c} />
        </>
      );
    case 'people':
      return (
        <>
          <circle cx="5.4" cy="4.6" r="2.4" fill={c} />
          <circle cx="11" cy="5.4" r="2" fill={c} opacity=".85" />
          <path d="M1.2 14c0-3 1.9-5 4.2-5s4.2 2 4.2 5z" fill={c} />
          <path d="M9.4 14c.1-1.4-.2-2.9-1-3.9a3.2 3.2 0 0 1 2.6-1.1c2 0 3.8 1.7 3.8 5z" fill={c} opacity=".85" />
        </>
      );
    case 'repeat':
      return (
        <>
          <path d="M2.6 7.2A5.4 5.4 0 0 1 12.4 4.3M13.4 8.8a5.4 5.4 0 0 1-9.8 2.9" {...stroke} />
          <path d="M12.8 1.2v3.4H9.4M3.2 14.8v-3.4h3.4" {...stroke} />
        </>
      );
    case 'moon':
      return (
        <>
          <path d="M10.6 1.4A6.6 6.6 0 1 0 14.8 11a5.6 5.6 0 0 1-4.2-9.6z" fill={c} />
          <circle cx="13.2" cy="3.4" r=".9" fill={c} />
        </>
      );
    case 'chip':
      return (
        <>
          <rect x="3.6" y="3.6" width="8.8" height="8.8" rx="1.4" fill={c} />
          <path d="M6 1v2.6M10 1v2.6M6 12.4V15M10 12.4V15M1 6h2.6M1 10h2.6M12.4 6H15M12.4 10H15" {...stroke} strokeWidth={1.3} />
          <rect x="6.2" y="6.2" width="3.6" height="3.6" rx=".5" fill={bg} />
        </>
      );
    case 'bomb':
      // 終極密碼：踩到就爆的炸彈
      return (
        <>
          <circle cx="7" cy="9.4" r="5.4" fill={c} />
          <path d="M10.4 5.2l1.8-1.8" {...stroke} strokeWidth={1.6} />
          <path d="M12.6 1.2v1.4M14.6 3.4h-1.4M14.2 1.6l-1 1" {...stroke} strokeWidth={1.1} />
          <circle cx="5.2" cy="7.6" r="1.3" fill={bg} opacity=".55" />
        </>
      );
    case 'palette':
      // 珠璣妙算：四顆珠子
      return (
        <>
          <circle cx="4.4" cy="4.4" r="2.9" fill={c} />
          <circle cx="11.6" cy="4.4" r="2.9" fill={c} opacity=".75" />
          <circle cx="4.4" cy="11.6" r="2.9" fill={c} opacity=".75" />
          <circle cx="11.6" cy="11.6" r="2.9" fill={c} />
        </>
      );
    case 'leap':
      // 連環跳：三個落點，用虛線弧線連起來
      return (
        <>
          <path d="M2.5 12.5Q5 5 8 9.5Q11 4 13.5 7" fill="none" stroke={c} strokeWidth="1.4" strokeDasharray="1.6 1.4" strokeLinecap="round" />
          <circle cx="2.5" cy="12.5" r="1.9" fill={c} />
          <circle cx="8" cy="9.5" r="1.6" fill={c} opacity=".75" />
          <circle cx="13.5" cy="7" r="2.3" fill={c} />
        </>
      );
    case 'hexstar':
      // 跳棋國手：六角星棋盤的輪廓，中間一顆棋子
      return (
        <>
          <path
            d="M8 1.2L10 4.6H14L12 8.2L14 11.8H10L8 15.2L6 11.8H2L4 8.2L2 4.6H6Z"
            fill="none"
            stroke={c}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="8.2" r="2.1" fill={c} />
        </>
      );
    case 'pentad':
      // 五項全能：五顆星點排成五邊形
      return (
        <>
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (-90 + i * 72) * (Math.PI / 180);
            return <circle key={i} cx={8 + 5.6 * Math.cos(a)} cy={8.4 + 5.6 * Math.sin(a)} r="2.1" fill={c} />;
          })}
          <circle cx="8" cy="8.4" r="1.4" fill={c} opacity=".7" />
        </>
      );
  }
}
