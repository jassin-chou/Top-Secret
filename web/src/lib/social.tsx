/**
 * 好友資料（好友清單、線上狀態、好友申請、遊戲邀請）放在一個 context 裡，整個網站共用。
 *   - 用 Google 登入時才有；訪客是 null
 *   - Firebase：即時監聽自己的好友文件，有變動就重新讀一次
 *   - 本機模式：每幾秒重新讀一次
 *   - 線上狀態要定時重新讀：好友頁、等待頁的邀請清單開著的時候才讀（省額度）
 *   - 開著網頁而且在看的時候，每 90 秒送一次心跳，好友才看得到你在線上
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { HEARTBEAT_MS, type FriendView, type SocialView } from '@planehunt/shared';
import { AccountNicknameDialog } from '../components/AccountNicknameDialog';
import type { Account, Backend } from '../net/backend';

interface SocialCtx {
  view: SocialView | null;
  editNickname(): void;
  refresh(): Promise<void>;
  /** 換成 API 回來的最新資料（加好友、回覆申請之後） */
  apply(v: SocialView): void;
  /** 需要即時線上狀態的畫面掛上去時呼叫；回傳取消的函式 */
  wantLive(): () => void;
}

const Ctx = createContext<SocialCtx>({
  view: null,
  editNickname: () => {},
  refresh: async () => {},
  apply: () => {},
  wantLive: () => () => {},
});

export function useSocial(opts: { live?: boolean } = {}): SocialCtx {
  const ctx = useContext(Ctx);
  const { wantLive } = ctx;
  useEffect(() => (opts.live ? wantLive() : undefined), [opts.live, wantLive]);
  return ctx;
}

/** 好友頁的「有新東西」數字：好友申請 + 遊戲邀請 */
export function socialBadge(v: SocialView | null): number {
  return v ? v.incoming.length + v.invites.length : 0;
}

export function SocialProvider({
  backend,
  account,
  playing,
  children,
}: {
  backend: Backend | null;
  account: Account | null;
  /** 現在是不是在房間裡（好友會看到「在房間裡」） */
  playing: boolean;
  children: ReactNode;
}) {
  const [view, setView] = useState<SocialView | null>(null);
  const [liveCount, setLiveCount] = useState(0);
  const signedIn = !!backend && !!account && !account.guest && backend.mode !== 'practice';
  const uid = account?.uid;

  const [editing, setEditing] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const generation = useRef(0);
  const apply = useCallback((next: SocialView) => {
    generation.current++;
    setView(next);
  }, []);

  const refresh = useCallback(async () => {
    if (!signedIn || !backend) return;
    try {
      const version = generation.current;
      const next = await backend.call<SocialView>('social');
      if (version === generation.current && next.me?.uid === uid) setView(next);
    } catch {
      // 暫時讀不到就維持原本的畫面
    }
  }, [signedIn, backend, uid]);

  // 登入、換帳號：重新讀；訪客清空
  useEffect(() => {
    generation.current++;
    setView(null);
    setSkipped(false);
    setEditing(false);
    if (signedIn) void refresh();
  }, [signedIn, uid, refresh]);

  // 即時更新：Firebase 監聽文件；本機模式（或監聽失敗時）定時讀
  const [polling, setPolling] = useState(false);
  useEffect(() => {
    if (!signedIn || !backend || !uid) return;
    if (backend.watchSocial && !polling) return backend.watchSocial(uid, () => void refresh(), () => setPolling(true));
    const t = setInterval(
      () => {
        if (document.visibilityState === 'visible') void refresh();
      },
      backend.mode === 'local' ? 2500 : 20_000,
    );
    return () => clearInterval(t);
  }, [signedIn, backend, uid, refresh, polling]);

  // 線上狀態：有畫面需要時每 30 秒重新讀
  useEffect(() => {
    if (!signedIn || liveCount === 0) return;
    void refresh();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 30_000);
    return () => clearInterval(t);
  }, [signedIn, liveCount, refresh]);

  // 心跳：開著而且在看的時候才送
  const playingRef = useRef(playing);
  playingRef.current = playing;
  useEffect(() => {
    if (!signedIn || !backend) return;
    const beat = () => {
      if (document.visibilityState === 'visible') void backend.call('heartbeat', { playing: playingRef.current }).catch(() => {});
    };
    beat();
    const t = setInterval(beat, HEARTBEAT_MS);
    document.addEventListener('visibilitychange', beat);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', beat);
    };
  }, [signedIn, backend, uid]);

  // 進出房間時馬上更新一次狀態
  useEffect(() => {
    if (signedIn && backend) void backend.call('heartbeat', { playing }).catch(() => {});
  }, [playing, signedIn, backend]);

  const wantLive = useCallback(() => {
    setLiveCount((n) => n + 1);
    return () => setLiveCount((n) => n - 1);
  }, []);

  const current = signedIn && view?.me?.uid === uid ? view : null;
  const close = () => {
    setEditing(false);
    setSkipped(true);
  };
  return (
    <Ctx.Provider value={{ view: current, refresh, apply, wantLive, editNickname: () => setEditing(true) }}>
      {children}
      {backend && current?.me && (editing || (!current.me.hasNickname && !skipped)) && (
        <AccountNicknameDialog
          key={current.me.uid}
          me={current.me}
          backend={backend}
          onClose={close}
          onSave={(me) => {
            generation.current++;
            setView((prev) => prev?.me?.uid === me.uid ? { ...prev, me } : prev);
            close();
          }}
        />
      )}
    </Ctx.Provider>
  );
}

// ---------------------------------------------------------------------------
// 「挑戰好友」：從好友頁選好玩法開房，開好就自動邀請他
// ---------------------------------------------------------------------------

const CHALLENGE_KEY = 'ph-challenge-v2';

export function startChallenge(friend: { uid: string; name: string }) {
  try {
    sessionStorage.setItem(CHALLENGE_KEY, JSON.stringify({ ...friend, at: Date.now() }));
  } catch {
    // 存不了就當作一般開房
  }
}

export function challengeTarget(): { uid: string; name: string } | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(CHALLENGE_KEY) ?? 'null') as { uid?: unknown; name?: unknown; at?: unknown } | null;
    if (!raw || typeof raw.uid !== 'string' || typeof raw.name !== 'string' || typeof raw.at !== 'number') return null;
    if (Date.now() - raw.at > 30 * 60 * 1000) return null;
    return { uid: raw.uid, name: raw.name };
  } catch {
    return null;
  }
}

export function stopChallenge() {
  try {
    sessionStorage.removeItem(CHALLENGE_KEY);
  } catch {
    // ignore
  }
}

/** 「3 分鐘前」這種說法 */
export function agoText(ts: number | null, now = Date.now()): string {
  if (!ts) return '還沒上線過';
  const m = Math.floor((now - ts) / 60000);
  if (m < 1) return '剛剛';
  if (m < 60) return `${m} 分鐘前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小時前`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d} 天前` : '很久以前';
}

export function stateText(f: Pick<FriendView, 'state' | 'lastSeen'>): string {
  if (f.state === 'online') return '在線上';
  if (f.state === 'playing') return '在房間裡';
  return f.lastSeen ? `離線・${agoText(f.lastSeen)}上線` : agoText(null);
}

