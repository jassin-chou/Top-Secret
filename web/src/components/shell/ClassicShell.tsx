/** 經典版的外框：上方一條深藍色選單 */
import { APP_NAME, APP_NAME_EN } from '../../lib/util';
import { socialBadge, useSocial } from '../../lib/social';
import { Avatar, GoogleButton } from '../Account';
import { Logo } from '../Logo';
import type { ShellProps } from './types';

/** 內容比較窄的頁面（房間裡以外的都是），頂部的字標跟著對齊 */
const isLobby = (page: ShellProps['route']['page']) => page !== 'room' && page !== 'practice';

export function ClassicShell({ route, backend, account, onSignIn, notice, invites, children }: ShellProps) {
  return (
    <div className={`page${isLobby(route.page) ? ' page--lobby' : ''}`}>
      <header className="topbar">
        <div className="topbar-inner">
          <a href="#/" className="wordmark" aria-label={`${APP_NAME} ${APP_NAME_EN}，回首頁`}>
            <span className="logo-tile">
              <Logo />
            </span>
            <span className="wordmark-zh">{APP_NAME}</span>
            <span className="wordmark-en" lang="en">
              {APP_NAME_EN}
            </span>
          </a>
          {backend?.mode === 'local' && <span className="mode-badge">本機測試模式</span>}
          {backend?.mode === 'firebase' && import.meta.env.VITE_USE_EMULATORS === 'true' && (
            <span className="mode-badge">Firebase 模擬器</span>
          )}
          {account && (
            <nav className="top-actions" aria-label="帳號">
              <a href="#/leaderboard" className="top-link" aria-label="排行榜" aria-current={route.page === 'leaderboard' ? 'page' : undefined}>
                排行<span className="top-link-long">榜</span>
              </a>
              <a href="#/history" className="top-link" aria-label="對戰紀錄" aria-current={route.page === 'history' || route.page === 'record' ? 'page' : undefined}>
                <span className="top-link-long">對戰</span>紀錄
              </a>
              <FriendsLink current={route.page === 'friends'} />
              {account.guest ? (
                <GoogleButton onSignIn={onSignIn} className="top-login" label="登入" />
              ) : (
                <a href="#/history" className="top-user" title={account.name ?? account.email ?? ''} aria-label="我的帳號">
                  <Avatar account={account} size={34} />
                </a>
              )}
            </nav>
          )}
        </div>
      </header>
      {notice}
      <main className="content">{children}</main>
      {invites}
    </div>
  );
}

/** 上方的「好友」連結：有好友申請或遊戲邀請時顯示數字 */
function FriendsLink({ current }: { current: boolean }) {
  const { view } = useSocial();
  const n = socialBadge(view);
  return (
    <a
      href="#/friends"
      className="top-link"
      aria-label={n ? `好友（${n} 則新通知）` : '好友'}
      aria-current={current ? 'page' : undefined}
    >
      好友
      {n > 0 && (
        <span className="top-badge" aria-hidden="true">
          {n}
        </span>
      )}
    </a>
  );
}
