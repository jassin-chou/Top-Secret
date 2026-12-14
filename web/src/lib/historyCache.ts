/**
 * 對戰紀錄存一份在這台裝置上：下次打開只跟伺服器要「比最新那筆更新的」，
 * 不用每次把幾百局全部重讀（Firebase 免費方案每天的讀取次數有限）。
 * 伺服器會附上總數：合起來的數量不對（例如換帳號搬了舊紀錄進來），就整份重拿一次。
 */
import type { HistoryEntry } from '@planehunt/shared';
import type { Backend } from '../net/backend';

interface HistoryResponse {
  entries: HistoryEntry[];
  count: number;
  full: boolean;
}

const key = (uid: string) => `planehunt.history.${uid}`;

function readCache(uid: string): HistoryEntry[] | null {
  try {
    const raw = localStorage.getItem(key(uid));
    const list = raw ? (JSON.parse(raw) as HistoryEntry[]) : null;
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

function writeCache(uid: string, list: HistoryEntry[]) {
  try {
    localStorage.setItem(key(uid), JSON.stringify(list));
  } catch {
    // 空間不夠就算了，下次再整份拿
  }
}

const newestFirst = (list: HistoryEntry[]) => [...list].sort((a, b) => b.finishedAt - a.finishedAt);

/** 這台裝置上存的紀錄（還沒問伺服器之前先顯示用）；沒有就 null */
export function cachedHistory(uid: string | undefined): HistoryEntry[] | null {
  return uid ? readCache(uid) : null;
}

/** 跟伺服器同步，回傳完整的對戰紀錄（最新的在前面） */
export async function syncHistory(backend: Backend, uid: string | undefined): Promise<HistoryEntry[]> {
  const cached = uid ? readCache(uid) : null;
  if (uid && cached && cached.length) {
    const since = Math.max(...cached.map((e) => e.finishedAt));
    const res = await backend.call<HistoryResponse>('history', { since });
    const byId = new Map(cached.map((e) => [e.id, e]));
    for (const e of res.entries) byId.set(e.id, e);
    if (byId.size === res.count) {
      const merged = newestFirst([...byId.values()]);
      writeCache(uid, merged);
      return merged;
    }
    // 數量對不起來：整份重拿
  }
  const res = await backend.call<HistoryResponse>('history');
  const list = newestFirst(res.entries);
  if (uid) writeCache(uid, list);
  return list;
}
