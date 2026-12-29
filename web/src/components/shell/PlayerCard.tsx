/**
 * 新版首頁左上角的玩家卡片：頭像、暱稱、獎牌進度。
 * 點了打開「我的」：換頭貼、改暱稱、Google 帳號、換外觀（風格和主色），最下面是版本紀錄。
 */
import { useState } from 'react';
import { medalBook } from '@planehunt/shared';
import type { MyStats } from '../../lib/api';
import type { LobbyProps } from '../../pages/Lobby';
import { useMyAvatar } from '../../lib/avatar';
import { THEMES, useTheme } from '../../theme/theme';
import { APP_NAME } from '../../lib/util';
import { GoogleButton, useSignOut } from '../Account';
import { Avatar } from '../avatar/Avatar';
import { AvatarRow } from '../avatar/AvatarRow';
import { Icon } from '../Icon';
import { Logo } from '../Logo';
import { Modal } from '../Modal';
import { useSocial } from '../../lib/social';
import { useNickname } from '../Nickname';
import { VersionLink } from '../version/VersionLink';

type Props = Pick<LobbyProps, 'account' | 'onSignIn' | 'onSignOut'> & { stats: MyStats | null };

export function PlayerCard({ account, onSignIn, onSignOut, stats }: Props) {
  const { view, editNickname } = useSocial();
  const { name, ask } = useNickname();
  const { theme, setPicking } = useTheme();
  const [avatar, setAvatar] = useMyAvatar(account?.uid, stats);
  const [open, setOpen] = useState(false);
  const earned = stats ? Object.keys(stats.medals).length : 0;
  const total = medalBook(stats?.medals).length;

  return (
    <div className="player">
      <button type="button" className="player-card" aria-haspopup="dialog" aria-label={name ? `${name}，打開我的設定` : '打開我的設定'} onClick={() => setOpen(true)}>
        {name && account ? (
          <Avatar id={account.uid} photo={avatar} className="player-face" />
        ) : (
          <span className="player-face player-logo">
            <Logo />
          </span>
        )}
        <span className="player-who">
          <span className="player-name">{name || APP_NAME}</span>
          <span className="player-medals">
            <span className="meter" aria-hidden="true">
              <span style={{ width: `${(earned / total) * 100}%` }} />
            </span>
            獎牌 {earned}/{total}
          </span>
        </span>
      </button>

      <div className="player-pills">
        {account?.guest ? (
          <GoogleButton onSignIn={onSignIn} className="pill pill--button" label="登入" />
        ) : (
          stats && (
            <>
              {stats.streak > 1 && (
                <span className="pill">
                  <Icon name="streak" className="icon icon--streak" />
                  {stats.streak} 連勝
                </span>
              )}
              <span className="pill">
                <Icon name="rank" className="icon icon--wins" />
                {stats.wins} 勝
              </span>
            </>
          )
        )}
      </div>

      <Modal open={open} title="我的" className="me-modal" onClose={() => setOpen(false)}>
        {account && <AvatarRow account={account} avatar={avatar} onChange={setAvatar} />}
        <div className="me-row">
          <span className="me-label">房間暱稱</span>
          <span className="me-value">{name || '還沒取'}</span>
          <button
            type="button"
            className="btn btn--outline btn--small"
            onClick={() => {
              setOpen(false);
              ask();
            }}
          >
            {name ? '改暱稱' : '取暱稱'}
          </button>
        </div>
        {view?.me && (
          <div className="me-row">
            <span className="me-label">帳號暱稱</span>
            <span className="me-value">{view.me.name}</span>
            <button type="button" className="btn btn--outline btn--small" onClick={editNickname}>修改</button>
          </div>
        )}
        {account && <AccountRow account={account} onSignIn={onSignIn} onSignOut={onSignOut} />}
        <div className="me-row">
          <span className="me-label">外觀</span>
          <span className="me-value">{THEMES[theme].name}</span>
          <button
            type="button"
            className="btn btn--outline btn--small"
            onClick={() => {
              setOpen(false);
              setPicking(true);
            }}
          >
            換外觀
          </button>
        </div>
        <VersionLink />
      </Modal>
    </div>
  );
}

function AccountRow({ account, onSignIn, onSignOut }: Omit<Props, 'stats' | 'account'> & { account: NonNullable<Props['account']> }) {
  const { busy, signOut } = useSignOut(onSignOut);
  return (
    <div className="me-row">
      <span className="me-label">帳號</span>
      <span className="me-value">{account.guest ? '訪客' : (account.email ?? account.name ?? 'Google 帳號')}</span>
      {account.guest ? (
        <GoogleButton onSignIn={onSignIn} className="btn btn--outline btn--small btn--google" label="登入" />
      ) : (
        <button type="button" className="btn btn--outline btn--small" disabled={busy} onClick={signOut}>
          登出
        </button>
      )}
    </div>
  );
}
