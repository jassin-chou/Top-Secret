/**
 * 好友：#/friends
 *   - 自己的 ID（朋友用它加你）、輸入朋友的 ID 送出申請
 *   - 收到的好友申請、遊戲邀請
 *   - 好友清單：線上狀態、挑戰、看跟他的對戰紀錄、刪除
 * 要用 Google 登入才能用（訪客沒有固定身分）。
 */
import { useState, type FormEvent } from 'react';
import type { SocialView } from '@planehunt/shared';
import type { Account, Backend } from '../net/backend';
import { GoogleButton } from '../components/Account';
import { ListAvatar } from '../components/avatar/Avatar';
import { ConfirmButton } from '../components/ConfirmButton';
import { useToast } from '../components/Toasts';
import { InviteList } from '../components/Invites';
import { startChallenge, stateText, useSocial } from '../lib/social';

interface Props {
  backend: Backend;
  account: Account | null;
  onSignIn(): Promise<Account | null>;
  navigate(path: string): void;
}

export function FriendsPage({ backend, account, onSignIn, navigate }: Props) {
  const toast = useToast();
  const { view, apply } = useSocial({ live: true });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const guest = !account || account.guest;

  /** 好友相關的動作：成功後換成最新的好友資料 */
  const run = async (key: string, action: string, body: object, done?: (r: { result?: string; social?: SocialView }) => void) => {
    setBusy(key);
    try {
      const r = await backend.call<{ result?: string; social?: SocialView }>(action, body);
      if (r.social) apply(r.social);
      done?.(r);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    const id = name.trim();
    if (!id) return;
    void run('add', 'friendAdd', { name: id }, (r) => {
      setName('');
      if (r.result === 'accepted') toast('對方也申請過你，你們已經是好友了', 'info');
      else if (r.result === 'already') toast('你們已經是好友了', 'info');
      else toast('已送出好友申請，等對方接受', 'info');
    });
  };

  const challenge = (f: { uid: string; name: string }) => {
    startChallenge(f);
    navigate('/new');
  };

  if (guest) {
    return (
      <section className="friends">
        <header className="history-head">
          <h1 className="room-title">好友</h1>
        </header>
        <div className="account-card account-card--guest">
          <div>
            <h2>登入 Google 才能加好友</h2>
            <p>登入後會有一個自己的 ID（Gmail 的 @ 前面那段），朋友輸入它就能加你。成為好友之後可以看到對方在不在線上、直接邀請他來玩，不用再傳連結。</p>
          </div>
          <GoogleButton onSignIn={onSignIn} />
        </div>
      </section>
    );
  }

  if (!view) return <p className="loading">讀取好友中…</p>;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(view.me?.name ?? '');
      toast('已複製你的 ID', 'info');
    } catch {
      toast('複製失敗，請自己選取文字複製');
    }
  };

  return (
    <section className="friends">
      <header className="history-head">
        <h1 className="room-title">好友</h1>
      </header>

      <div className="friends-top">
        <div className="my-id">
          <p className="my-id-label">你的 ID</p>
          <p className="my-id-value">{view.me?.name}</p>
          <button type="button" className="btn btn--outline btn--small" onClick={copyId}>
            複製 ID
          </button>
          <p className="hint">把它告訴朋友，對方在這頁輸入就能加你。</p>
        </div>

        <form className="add-friend field" onSubmit={add}>
          <label htmlFor="friend-id">加好友</label>
          <div className="add-friend-row">
            <input
              id="friend-id"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="朋友的 ID（Gmail 的 @ 前面那段）"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={60}
            />
            <button type="submit" className="btn" disabled={!name.trim() || busy === 'add'}>
              {busy === 'add' ? '送出中…' : '送出申請'}
            </button>
          </div>
          <p className="hint">對方要先用 Google 登入過這個網站一次，才找得到。</p>
        </form>
      </div>

      {view.invites.length > 0 && (
        <section className="friends-section" aria-labelledby="invites-title">
          <h2 id="invites-title">遊戲邀請</h2>
          <InviteList invites={view.invites} navigate={navigate} />
        </section>
      )}

      {view.incoming.length > 0 && (
        <section className="friends-section" aria-labelledby="incoming-title">
          <h2 id="incoming-title">好友申請</h2>
          <ul className="friend-list">
            {view.incoming.map((r) => (
              <li key={r.uid} className="friend-row">
                <ListAvatar id={r.uid} photo={r.avatar} />
                <span className="friend-name">{r.name}</span>
                <span className="friend-state muted">想加你好友</span>
                <div className="friend-actions">
                  <button
                    type="button"
                    className="btn btn--small"
                    disabled={busy === r.uid}
                    onClick={() => void run(r.uid, 'friendRespond', { uid: r.uid, accept: true }, () => toast(`你和 ${r.name} 成為好友了`, 'info'))}
                  >
                    接受
                  </button>
                  <button
                    type="button"
                    className="btn btn--outline btn--small"
                    disabled={busy === r.uid}
                    onClick={() => void run(r.uid, 'friendRespond', { uid: r.uid, accept: false })}
                  >
                    不要
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="friends-section" aria-labelledby="friends-title">
        <h2 id="friends-title">我的好友{view.friends.length ? `（${view.friends.length}）` : ''}</h2>
        {view.friends.length === 0 ? (
          <p className="muted">還沒有好友。在上面輸入朋友的 ID 送出申請，對方接受後就會出現在這裡。</p>
        ) : (
          <ul className="friend-list">
            {view.friends.map((f) => (
              <li key={f.uid} className={`friend-row is-${f.state}`}>
                <ListAvatar id={f.uid} photo={f.avatar} />
                <span className="friend-dot" aria-hidden="true" />
                <span className="friend-name">{f.name}</span>
                <span className="friend-state">{stateText(f)}</span>
                <div className="friend-actions">
                  <button type="button" className="btn btn--small" onClick={() => challenge(f)}>
                    挑戰
                  </button>
                  <button type="button" className="btn btn--outline btn--small" onClick={() => navigate(`/history/vs/${f.uid}`)}>
                    對戰紀錄
                  </button>
                  <ConfirmButton
                    label="刪除"
                    confirmLabel={`確定刪除 ${f.name}？`}
                    onConfirm={() => void run(f.uid, 'friendRemove', { uid: f.uid }, () => toast(`已刪除好友 ${f.name}`, 'info'))}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {view.outgoing.length > 0 && (
        <section className="friends-section" aria-labelledby="outgoing-title">
          <h2 id="outgoing-title">等對方回覆</h2>
          <ul className="friend-list">
            {view.outgoing.map((r) => (
              <li key={r.uid} className="friend-row">
                <ListAvatar id={r.uid} photo={r.avatar} />
                <span className="friend-name">{r.name}</span>
                <span className="friend-state muted">已送出申請</span>
                <div className="friend-actions">
                  <button
                    type="button"
                    className="btn btn--quiet btn--small"
                    disabled={busy === r.uid}
                    onClick={() => void run(r.uid, 'friendRemove', { uid: r.uid })}
                  >
                    取消申請
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
