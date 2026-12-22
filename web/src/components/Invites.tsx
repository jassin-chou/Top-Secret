/**
 * 好友的遊戲邀請：
 *   - InviteToasts：不管在哪一頁，收到邀請就在右下角跳出來（加入／略過）
 *   - InviteList：好友頁上的邀請清單
 *   - InviteFriends：等待頁「邀請好友」，列出好友和線上狀態，一鍵邀請
 */
import { useContext, useState } from 'react';
import type { GameInvite, SocialView } from '@planehunt/shared';
import { MainBackend } from '../lib/api';
import { stateText, useSocial } from '../lib/social';
import { ListAvatar } from './avatar/Avatar';
import { useToast } from './Toasts';

function useInviteActions(navigate: (p: string) => void) {
  const backend = useContext(MainBackend);
  const { view, apply, refresh } = useSocial();
  /** 先從畫面拿掉，再請後端刪掉 */
  const dismiss = (inv: GameInvite) => {
    if (view) apply({ ...view, invites: view.invites.filter((i) => i.id !== inv.id) });
    void backend
      ?.call('inviteDismiss', { id: inv.id })
      .catch(() => {})
      .then(() => refresh());
  };
  const join = (inv: GameInvite) => {
    dismiss(inv);
    navigate(`/r/${inv.gameId}`);
  };
  return { join, dismiss };
}

export function InviteList({ invites, navigate }: { invites: GameInvite[]; navigate(p: string): void }) {
  const { join, dismiss } = useInviteActions(navigate);
  const { view } = useSocial();
  return (
    <ul className="friend-list">
      {invites.map((inv) => (
        <li key={inv.id} className="friend-row">
          <ListAvatar id={inv.from} photo={view?.friends.find((f) => f.uid === inv.from)?.avatar ?? null} />
          <span className="friend-name">{inv.fromName}</span>
          <span className="friend-state">
            邀請你玩 {inv.game}（{inv.detail}）
          </span>
          <div className="friend-actions">
            <button type="button" className="btn btn--small" onClick={() => join(inv)}>
              加入
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => dismiss(inv)}>
              略過
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** 右下角跳出來的邀請（正在那間房間裡就不跳） */
export function InviteToasts({ currentRoom, navigate }: { currentRoom: string | null; navigate(p: string): void }) {
  const { view } = useSocial();
  const { join, dismiss } = useInviteActions(navigate);
  const invites = (view?.invites ?? []).filter((i) => i.gameId !== currentRoom).slice(0, 3);
  if (!invites.length) return null;
  return (
    <div className="invite-toasts" role="region" aria-label="遊戲邀請">
      {invites.map((inv) => (
        <div key={inv.id} className="invite-toast" role="alert">
          <p>
            <b>{inv.fromName}</b> 邀請你玩 {inv.game}
            <span className="invite-toast-detail">{inv.detail}</span>
          </p>
          <div className="invite-toast-actions">
            <button type="button" className="btn btn--small" onClick={() => join(inv)}>
              加入
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={() => dismiss(inv)}>
              略過
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** 等待頁：邀請好友進這間房間 */
export function InviteFriends({ gameId, inRoom, navigate }: { gameId: string; inRoom: string[]; navigate(p: string): void }) {
  const backend = useContext(MainBackend);
  const toast = useToast();
  const { view } = useSocial({ live: true });
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  if (!view?.me) return null; // 訪客：不顯示

  const friends = view.friends.filter((f) => !inRoom.includes(f.uid));
  const invite = async (f: SocialView['friends'][number]) => {
    setBusy(f.uid);
    try {
      await backend?.call('invite', { uid: f.uid, gameId });
      setSent((s) => ({ ...s, [f.uid]: true }));
      toast(`已邀請 ${f.name}`, 'info');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="invite-friends" aria-labelledby="invite-friends-title">
      <h2 id="invite-friends-title">邀請好友</h2>
      {friends.length === 0 ? (
        <p className="muted">
          {view.friends.length ? '好友都在房間裡了。' : '還沒有好友。'}
          <a href="#/friends" onClick={(e) => (e.preventDefault(), navigate('/friends'))}>
            去加好友
          </a>
        </p>
      ) : (
        <ul className="friend-list friend-list--compact">
          {friends.map((f) => (
            <li key={f.uid} className={`friend-row is-${f.state}`}>
              <ListAvatar id={f.uid} photo={f.avatar} />
              <span className="friend-dot" aria-hidden="true" />
              <span className="friend-name">{f.name}</span>
              <span className="friend-state">{stateText(f)}</span>
              <div className="friend-actions">
                <button type="button" className="btn btn--small" disabled={busy === f.uid} onClick={() => void invite(f)}>
                  {sent[f.uid] ? '再邀請一次' : '邀請'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
