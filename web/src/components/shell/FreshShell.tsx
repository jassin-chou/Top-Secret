/** 新版的外框：沒有頂部選單，下方是浮動選單。對局中改由房間自己的工具列取代 */
import { socialBadge, useSocial } from '../../lib/social';
import type { Route } from '../../lib/util';
import { Dock, DockLink } from './Dock';
import type { ShellProps } from './types';

/** 目前這一頁屬於選單的哪一項 */
function section(page: Route['page']): 'friends' | 'history' | 'play' | 'rank' | 'medals' {
  switch (page) {
    case 'friends':
      return 'friends';
    case 'history':
    case 'record':
      return 'history';
    case 'leaderboard':
      return 'rank';
    case 'medals':
      return 'medals';
    default:
      return 'play';
  }
}

export function FreshShell({ route, notice, invites, children }: ShellProps) {
  const { view } = useSocial();
  const news = socialBadge(view);
  const now = section(route.page);
  return (
    <div className={`page page--${route.page}`}>
      {notice}
      <main className="content">{children}</main>
      <Dock label="主選單" className="dock--main">
        <DockLink href="#/friends" icon="friends" label="好友" title={news ? `好友（${news} 則新通知）` : undefined} badge={news} active={now === 'friends'} />
        <DockLink href="#/history" icon="history" label="紀錄" title="對戰紀錄" active={now === 'history'} />
        <DockLink href="#/" icon="play" label="玩遊戲" active={now === 'play'} />
        <DockLink href="#/leaderboard" icon="rank" label="排行" title="排行榜" active={now === 'rank'} />
        <DockLink href="#/medals" icon="medal" label="獎牌" active={now === 'medals'} />
      </Dock>
      {invites}
    </div>
  );
}
