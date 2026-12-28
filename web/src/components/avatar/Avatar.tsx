/** 玩家頭像（只有新版外觀有）：有上傳頭貼就用照片，沒有就是小動物，電腦是機器人 */
import { useState } from 'react';
import { isBot, type GameDoc } from '@planehunt/shared';
import { avatarUrl } from '../../lib/avatar';
import { themed } from '../../theme/theme';
import { ROBOT, animalOf, tableAnimal, type Drawing } from './animals';

/** 照片疊在小動物上面；讀不到就拿掉，露出小動物 */
function Photo({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? null : <img src={src} alt="" loading="lazy" draggable={false} onError={() => setFailed(true)} />;
}

function Face({ drawing, photo, className = '' }: { drawing: Drawing; photo?: string | null; className?: string }) {
  return (
    <span className={`avatar ${className}`} style={{ background: drawing.color }} aria-hidden="true">
      <svg viewBox="0 0 58 58" fill="none" stroke="#ffffff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        {drawing.art}
      </svg>
      {photo && <Photo key={photo} src={avatarUrl(photo)} />}
    </span>
  );
}

interface AvatarProps {
  id: string;
  /** 頭貼的代號 */
  photo: string | null;
  className?: string;
}

/** 某個人的頭像（不在對局裡的時候用） */
export function Avatar({ id, photo, className }: AvatarProps) {
  return <Face drawing={animalOf(id)} photo={photo} className={className} />;
}

/** 排行榜、好友這種兩種外觀共用的頁面用：經典版沒有頭像 */
export const ListAvatar = themed<AvatarProps>({ classic: () => null, fresh: Avatar });

/** 對局裡的頭像：電腦是機器人；同一桌不會有兩隻一樣的動物 */
export function PlayerAvatar({ game, id }: { game: GameDoc; id: string }) {
  if (isBot(game, id)) return <Face drawing={ROBOT} />;
  const people = game.playerIds.filter((p) => !isBot(game, p));
  return <Face drawing={tableAnimal(people, id)} photo={game.players[id]?.avatar} />;
}

/** 兩種外觀共用的對戰畫面用：經典版沒有頭像 */
export const SeatAvatar = themed<{ game: GameDoc; id: string }>({ classic: () => null, fresh: PlayerAvatar });
