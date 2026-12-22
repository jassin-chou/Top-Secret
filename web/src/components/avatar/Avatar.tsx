/** 新版的玩家頭像：有上傳頭貼就用照片，沒有就是小動物，電腦是機器人 */
import { useState } from 'react';
import { isPracticeBot, type GameDoc } from '@planehunt/shared';
import { avatarUrl } from '../../lib/avatar';
import { ROBOT, animalOf, tableAnimal, type Drawing } from './animals';

/** 照片疊在小動物上面；讀不到就拿掉，露出小動物 */
function Photo({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? null : <img src={src} alt="" draggable={false} onError={() => setFailed(true)} />;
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

/** 某個人的頭像（不在對局裡的時候用）；photo 是頭貼的代號 */
export function Avatar({ id, photo, className }: { id: string; photo: string | null; className?: string }) {
  return <Face drawing={animalOf(id)} photo={photo} className={className} />;
}

/** 對局裡的頭像：電腦是機器人；同一桌不會有兩隻一樣的動物 */
export function PlayerAvatar({ game, id }: { game: GameDoc; id: string }) {
  const isBot = (p: string) => !!game.players[p]?.bot || isPracticeBot(p);
  if (isBot(id)) return <Face drawing={ROBOT} />;
  const people = game.playerIds.filter((p) => !isBot(p));
  return <Face drawing={tableAnimal(people, id)} photo={game.players[id]?.avatar} />;
}
