import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameDoc, GameView, PrivateDoc } from '@planehunt/shared';
import { ApiError, type Backend, type ConnectionState, type ViewPatch } from '../net/backend';

/** 推播和 HTTP 回應可能前後顛倒。舊的整份回應連同私密手牌一起捨棄。 */
function older(a: GameDoc, b: GameDoc) {
  if (a.round !== b.round) return a.round < b.round;
  if (a.seq !== b.seq) return a.seq < b.seq;
  return a.updatedAt < b.updatedAt;
}

export function useRoomView(backend: Backend, code: string) {
  const [game, setGame] = useState<GameDoc | null>(null);
  const [me, setMe] = useState<PrivateDoc | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [conn, setConn] = useState<ConnectionState>('online');
  const current = useRef<GameDoc | null>(null);
  const recover = useRef(() => {});

  const apply = useCallback(({ game: next, me }: ViewPatch) => {
    if (next) {
      if (current.current && older(next, current.current)) return;
      current.current = next;
      setGame(next);
    }
    if (me !== undefined) setMe(me);
  }, []);

  useEffect(() => {
    if (backend.mode === 'practice') return backend.watch(code, { onView: apply, onFatal: setFatal });

    let stopped = false;
    let subscription = 0;
    let unsubscribe = () => {};
    let checking = false;
    let restarting = false;
    let disconnected = false;
    let lastCheck = Date.now();
    let lastRestart = 0;
    const connection = (state: ConnectionState) => {
      disconnected = state === 'reconnecting';
      if (!disconnected) lastCheck = Date.now();
      setConn(state);
    };
    const subscribe = () => {
      const generation = ++subscription;
      unsubscribe();
      const active = () => !stopped && subscription === generation;
      unsubscribe = backend.watch(code, {
        onView(patch) {
          if (active()) apply(patch);
        },
        onConnection(state) {
          if (active()) connection(state);
        },
        onFatal(message) {
          if (active()) setFatal(message);
        },
      });
    };
    const restart = () => {
      if (restarting || Date.now() - lastRestart < 3000) return;
      lastRestart = Date.now();
      // 訂閱和 HTTP 補抓都不用等待 Firestore 的網路切換。
      if (backend.reconnect) {
        restarting = true;
        void backend.reconnect().catch(() => {}).finally(() => { restarting = false; });
      }
      subscribe();
    };
    const sync = async (force: boolean) => {
      if (stopped || document.visibilityState === 'hidden' || !navigator.onLine) return;
      if (force) restart();
      if (checking) return;
      checking = true;
      const started = Date.now();
      lastCheck = started;
      try {
        const view = await backend.call<GameView>('state', { gameId: code });
        if (stopped) return;
        const missed = !current.current || older(current.current, view.game);
        apply(view);
        if (navigator.onLine) setConn('online');
        if (missed && !force) restart();
      } catch (err) {
        if (stopped) return;
        if (err instanceof ApiError && err.code === 'NOT_FOUND') setFatal(err.message);
        else if (lastCheck === started) connection('reconnecting');
      } finally {
        checking = false;
      }
    };
    const resume = () => void sync(true);
    const offline = () => connection('reconnecting');
    const pageShow = (event: PageTransitionEvent) => {
      if (event.persisted) resume();
    };
    subscribe();
    recover.current = resume;
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', pageShow);
    window.addEventListener('online', resume);
    window.addEventListener('offline', offline);
    // 連線看似正常但漏推時也能追回進度。每次最多一個 state 請求。
    const timer = setInterval(() => {
      const interval = disconnected || !current.current || backend.mode === 'local' ? 4000 : 12000;
      if (Date.now() - lastCheck >= interval) void sync(disconnected || !current.current);
    }, 2000);
    return () => {
      stopped = true;
      recover.current = () => {};
      unsubscribe();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pageshow', pageShow);
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', offline);
    };
  }, [backend, code, apply]);

  return { game, me, fatal, conn, apply, recover, current };
}
