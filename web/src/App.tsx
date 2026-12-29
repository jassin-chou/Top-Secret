import { useEffect, useState } from 'react';
import { createBackend, withTimeout, type Account, type Backend } from './net/backend';
import { useRoute } from './lib/util';
import { ToastProvider } from './components/Toasts';
import { InAppNotice } from './components/InAppNotice';
import { Shell } from './components/shell/Shell';
import { StartStep } from './pages/start/StartStep';
import { JoinStep, ModeStep, SetupStep } from './pages/Lobby';
import { Room } from './pages/Room';
import { HistoryPage } from './pages/History';
import { LeaderboardPage } from './pages/Leaderboard';
import { GameRecordPage } from './pages/GameRecord';
import { MainBackend } from './lib/api';
import { NicknameProvider } from './components/Nickname';
import { PRACTICE_ME, practiceBackend, setPracticeRecorder } from './net/practiceBackend';
import { FriendsPage } from './pages/Friends';
import { InviteToasts } from './components/Invites';
import { SocialProvider } from './lib/social';
import { AppearanceDialog } from './theme/AppearanceDialog';

export default function App() {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [route, navigate] = useRoute();

  useEffect(() => {
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout>;
    let client: Backend | undefined;
    const boot = async () => {
      try {
        client ??= await createBackend();
        // StrictMode 會先清理再重跑 effect，避免同時登入兩個匿名帳號。
        if (cancelled) return;
        const id = await withTimeout(client.init(), 12000);
        if (!cancelled) {
          setBootError(null);
          setBackend(client);
          setUid(id);
          setAccount(client.account?.() ?? null);
        }
      } catch (e) {
        if (cancelled) return;
        setBootError((e as Error).message);
        retry = setTimeout(boot, 5000);
      }
    };
    void boot();
    return () => {
      clearTimeout(retry);
      cancelled = true;
    };
  }, []);

  // 跟電腦練習在瀏覽器裡跑；打完一局就把結果送到後端存進對戰紀錄
  useEffect(() => {
    if (!backend) return;
    setPracticeRecorder((entry) => void backend.call('record', { entry }).catch(() => {}));
    return () => setPracticeRecorder(null);
  }, [backend]);

  /** 登入或登出後更新身分；換了 uid 時房間畫面會用新身分重新載入（座位已經由後端搬過去） */
  const applyAccount = (acc: Account) => {
    setAccount(acc);
    if (acc.uid !== uid) setUid(acc.uid);
  };
  const signIn = async () => {
    if (!backend?.signInWithGoogle) return null;
    const acc = await backend.signInWithGoogle({ gameId: route.page === 'room' ? route.code : undefined });
    applyAccount(acc);
    return acc;
  };

  // 用 Google 登入的人：讓後端記下排行榜名字（Gmail 的 @ 前面那段）
  useEffect(() => {
    if (backend && account && !account.guest) void backend.call('profile').catch(() => {});
  }, [backend, account?.uid, account?.guest]);
  const signOut = async () => {
    if (!backend?.signOut) return;
    applyAccount(await backend.signOut());
  };

  const lobby = { backend, bootError, navigate, account, onSignIn: signIn, onSignOut: signOut };
  let body;
  if (route.page === 'practice') {
    // 練習模式完全在瀏覽器裡跑，不需要等伺服器
    body = <Room key={`p-${route.code}`} backend={practiceBackend()} uid={PRACTICE_ME} code={route.code} navigate={navigate} />;
  } else if (route.page === 'start') {
    body = <StartStep {...lobby} />;
  } else if (route.page === 'new') {
    body = <ModeStep {...lobby} />;
  } else if (route.page === 'setup') {
    body = <SetupStep {...lobby} mode={route.mode} />;
  } else if (route.page === 'join') {
    body = <JoinStep {...lobby} />;
  } else if (bootError) {
    body = (
      <section className="notice">
        <h1 className="notice-title">連不上遊戲伺服器</h1>
        <p>{bootError}</p>
        <p className="muted">網路恢復後會自動重試。</p>
        <button type="button" className="btn" onClick={() => location.reload()}>
          重新連線
        </button>
      </section>
    );
  } else if (!backend || !uid) {
    body = <p className="loading">連線中…</p>;
  } else if (route.page === 'leaderboard' || route.page === 'medals') {
    body = <LeaderboardPage page={route.page} games={route.page === 'leaderboard' && !!route.games} backend={backend} account={account} onSignIn={signIn} />;
  } else if (route.page === 'record') {
    body = <GameRecordPage key={route.id} backend={backend} id={route.id} navigate={navigate} />;
  } else if (route.page === 'history') {
    body = (
      <HistoryPage
        key={route.vs ?? 'all'}
        backend={backend}
        account={account}
        onSignIn={signIn}
        onSignOut={signOut}
        navigate={navigate}
        vs={route.vs}
      />
    );
  } else if (route.page === 'friends') {
    body = <FriendsPage backend={backend} account={account} onSignIn={signIn} navigate={navigate} />;
  } else {
    body = <Room key={`${route.code}:${uid}`} backend={backend} uid={uid} code={route.code} navigate={navigate} />;
  }

  return (
    <ToastProvider>
      <MainBackend.Provider value={backend}>
        <NicknameProvider>
          <SocialProvider backend={backend} account={account} playing={route.page === 'room'}>
            <Shell
              route={route}
              backend={backend}
              account={account}
              onSignIn={signIn}
              notice={<InAppNotice />}
              invites={<InviteToasts currentRoom={route.page === 'room' ? route.code : null} navigate={navigate} />}
            >
              {body}
            </Shell>
            <AppearanceDialog />
          </SocialProvider>
        </NicknameProvider>
      </MainBackend.Provider>
    </ToastProvider>
  );
}
