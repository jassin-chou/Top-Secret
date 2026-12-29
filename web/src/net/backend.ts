import type { GameDoc, PrivateDoc } from '@planehunt/shared';

export type ConnectionState = 'online' | 'reconnecting';

export interface ViewPatch {
  game?: GameDoc;
  me?: PrivateDoc | null;
}

/** 目前登入的身分：訪客（每個分頁一個）或 Google 帳號 */
export interface Account {
  uid: string;
  guest: boolean;
  name: string | null;
  email: string | null;
  photo: string | null;
}

export interface WatchHandlers {
  onView(patch: ViewPatch): void;
  /** 無法恢復的錯誤，例如房間不存在 */
  onFatal(message: string): void;
  onConnection?(state: ConnectionState): void;
}

/**
 * 前端與後端溝通的介面。
 * - local：HTTP 呼叫 + SSE 推播（npm run dev）
 * - firebase：HTTP 呼叫 Azure Functions + 直接監聽 Firestore
 */
export interface Backend {
  mode: 'local' | 'firebase' | 'practice';
  /** 登入並回傳自己的 uid */
  init(): Promise<string>;
  call<T = unknown>(action: string, body?: object): Promise<T>;
  watch(gameId: string, handlers: WatchHandlers): () => void;
  /** 本機模式：這台電腦的區網 IP（讓同 Wi-Fi 的手機加入） */
  lanHosts?(): Promise<string[]>;
  /** 目前身分（init 之後才有） */
  account?(): Account;
  /**
   * 用 Google 登入；訪客身分會直接升級成 Google 帳號，uid 不變。
   * 如果這個 Google 帳號以前就登入過，會切換過去，並把訪客在 gameId 房間的座位和對戰紀錄搬過去。
   */
  signInWithGoogle?(ctx?: { gameId?: string }): Promise<Account>;
  /** 登出後變回新的訪客 */
  signOut?(): Promise<Account>;
  /**
   * 即時監聽自己的好友資料（好友申請、遊戲邀請）；有變動就呼叫 onChange。
   * Firebase 直接監聽 Firestore；本機模式沒有這個功能，改成定時重新讀取。
   */
  watchSocial?(uid: string, onChange: () => void, onError: () => void): () => void;
  /**
   * 把即時連線整個斷開再接回來。iOS 的瀏覽器切到背景、鎖螢幕之後，
   * 連線有時會「卡住但不報錯」，畫面就停在舊狀態；回到前景時呼叫這個來救回來。
   */
  reconnect?(): Promise<void>;
}

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** 即使 SDK 不支援取消，逾時也要讓畫面解除等待。 */
export async function withTimeout<T>(task: Promise<T>, ms: number, controller?: AbortController): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new ApiError('TIMEOUT', '連線逾時，請確認網路後再試', 0));
      controller?.abort();
    }, ms);
  });
  try {
    return await Promise.race([task, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function callApi<T>(base: string, token: string, action: string, body: object = {}): Promise<T> {
  const controller = new AbortController();
  const request = async () => {
    const res = await fetch(`${base.replace(/\/$/, '')}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    // 收到標頭後，讀取內容也可能卡住或中斷。
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = data?.error;
      throw new ApiError(err?.code ?? 'HTTP_' + res.status, err?.message ?? `伺服器回應錯誤（${res.status}）`, res.status);
    }
    if (data === null) throw new ApiError('NETWORK', '沒有收到完整的回應，請稍後再試', 0);
    return data as T;
  };
  try {
    return await withTimeout(request(), action === 'state' ? 6000 : 10000, controller);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('NETWORK', '連不上伺服器，請確認網路後再試', 0);
  }
}

export async function createBackend(): Promise<Backend> {
  const env = import.meta.env;
  const apiBase = env.VITE_API_BASE || '/api';
  if (env.VITE_BACKEND === 'firebase') {
    const { createFirebaseBackend } = await import('./firebaseBackend');
    return createFirebaseBackend(apiBase);
  }
  const { createLocalBackend } = await import('./localBackend');
  return createLocalBackend(apiBase);
}
