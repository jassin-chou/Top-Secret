/**
 * 新版的玩家頭像：彩色圓形加上白線畫的小動物，電腦是機器人。
 * 動物由玩家 id 決定，所以同一個人在每支手機上看起來都一樣，不用存任何資料。
 */
import type { ReactNode } from 'react';
import { isPracticeBot, type GameDoc } from '@planehunt/shared';

const HEAD = <ellipse cx="29" cy="34.5" rx="12.8" ry="10.2" />;
const EYES = <path d="M24 33v.6M34 33v.6" strokeWidth="3" />;
const SMILE = <path d="M26.8 37.6q2.2 1.9 4.4 0" />;

const ANIMALS: Array<{ name: string; color: string; art: ReactNode }> = [
  {
    name: '兔子',
    color: '#8a5a35',
    art: (
      <>
        <path d="M23 26C19.5 19 19 12 22 11s5.5 6 6 13.500M35 26c3.5-7 4-14 1-15s-5.5 6-6 13.5" />
        {HEAD}
        {EYES}
        {SMILE}
      </>
    ),
  },
  {
    name: '貓咪',
    color: '#d9772b',
    art: (
      <>
        <path d="M18.5 29 17.5 17l8 6.500M39.5 29l1-12-8 6.5" />
        {HEAD}
        {EYES}
        {SMILE}
        <path d="M9.5 33l5 .8M9.5 39l5-1.200M48.5 33l-5 .8M48.5 39l-5-1.2" strokeWidth="1.8" />
      </>
    ),
  },
  {
    name: '小熊',
    color: '#5d6f8f',
    art: (
      <>
        <path d="M19.5 27.500a5 5 0 1 1 5.5-4.200M38.5 27.500a5 5 0 1 0-5.5-4.2" />
        {HEAD}
        {EYES}
        <ellipse cx="29" cy="38" rx="4.6" ry="3.4" />
        <path d="M29 36.800v.4" strokeWidth="3" />
      </>
    ),
  },
  {
    name: '小狗',
    color: '#b1467a',
    art: (
      <>
        <path d="M20.5 26.500c-5-3-9 0-9 6.5 0 4 3.5 5 5 2.500M37.5 26.500c5-3 9 0 9 6.5 0 4-3.5 5-5 2.5" />
        {HEAD}
        {EYES}
        <path d="M27.5 36.500h3L29 38zM29 38v1.5" />
      </>
    ),
  },
  {
    name: '小豬',
    color: '#d9596f',
    art: (
      <>
        <path d="M19.5 27.5 19 19l7.5 5M38.5 27.5 39 19l-7.5 5" />
        {HEAD}
        <path d="M22.5 32v.6M35.5 32v.6" strokeWidth="3" />
        <ellipse cx="29" cy="37" rx="5.2" ry="3.6" />
        <path d="M27.3 36.800v.5M30.7 36.800v.5" />
      </>
    ),
  },
  {
    name: '小雞',
    color: '#c58a10',
    art: (
      <>
        <path d="M29 24c-3-2.5-3-6.5 0-8M29 24c0-3 2-5.5 5-5.5" />
        {HEAD}
        {EYES}
        <path d="m26 36.5 3 3.2 3-3.200z" />
      </>
    ),
  },
  {
    name: '青蛙',
    color: '#3f8f4f',
    art: (
      <>
        <path d="M17.5 30.500a5.5 5.5 0 1 1 9.5-5.500M40.5 30.500a5.5 5.5 0 1 0-9.5-5.5" />
        <path d="M27 24.700q2-.4 4 0M17.2 30.500C15 38 20 44.5 29 44.500S43 38 40.8 30.5" />
        <path d="M22 26v.5M36 26v.5" strokeWidth="3" />
        <path d="M22.5 37q6.5 4.5 13 0" />
      </>
    ),
  },
  {
    name: '無尾熊',
    color: '#7a5bb0',
    art: (
      <>
        <path d="M17.5 30a6.5 6.5 0 1 1 5-9.500M40.5 30a6.5 6.5 0 1 0-5-9.5" />
        {HEAD}
        {EYES}
        <ellipse cx="29" cy="36.5" rx="2" ry="3" />
      </>
    ),
  },
];

const ROBOT = {
  name: '機器人',
  color: '#4377d1',
  art: (
    <>
      <path d="M29 18v-6M29 10.500v.2M10.5 28v6M47.5 28v6" />
      <rect x="15" y="18" width="28" height="24" rx="8" />
      <path d="M23.5 28v1.200M34.5 28v1.2" strokeWidth="3" />
      <path d="M25.5 35q3.5 2.6 7 0" />
    </>
  ),
};

function hash(id: string): number {
  let h = 7;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % ANIMALS.length;
}

/** 這一桌每個人的動物：後來的人撞到一樣的就換下一種 */
function tableAnimals(ids: string[]): Map<string, number> {
  const used = new Set<number>();
  const out = new Map<string, number>();
  for (const id of ids) {
    let i = hash(id);
    while (used.has(i)) i = (i + 1) % ANIMALS.length;
    used.add(i);
    out.set(id, i);
  }
  return out;
}

function Face({ animal, className = '' }: { animal: (typeof ANIMALS)[number]; className?: string }) {
  return (
    <span className={`animal ${className}`} style={{ background: animal.color }} aria-hidden="true">
      <svg viewBox="0 0 58 58" fill="none" stroke="#ffffff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        {animal.art}
      </svg>
    </span>
  );
}

/** 某個人的頭像（不在對局裡的時候用） */
export function Animal({ id, className }: { id: string; className?: string }) {
  return <Face animal={ANIMALS[hash(id)]} className={className} />;
}

/** 對局裡的頭像：電腦是機器人；同一桌不會有兩隻一樣的動物 */
export function PlayerAnimal({ game, id, className }: { game: GameDoc; id: string; className?: string }) {
  const isBot = (p: string) => !!game.players[p]?.bot || isPracticeBot(p);
  if (isBot(id)) return <Face animal={ROBOT} className={className} />;
  const people = game.playerIds.filter((p) => !isBot(p));
  return <Face animal={ANIMALS[tableAnimals(people).get(id) ?? hash(id)]} className={className} />;
}
