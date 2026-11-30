/**
 * 「調整遊戲和玩法」：開房的人從等待頁回到選玩法／設定頁，改完套用回同一個房間。
 * 記在 sessionStorage（只在這個分頁有效），30 分鐘沒套用就當作放棄。
 */
const KEY = 'ph-edit-room';
const TTL = 30 * 60 * 1000;

export function startEditRoom(code: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // 無痕模式等情況存不了：就當作一般開房
  }
}

export function editingRoom(): string | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { code?: unknown; at?: unknown } | null;
    if (!raw || typeof raw.code !== 'string' || typeof raw.at !== 'number') return null;
    if (Date.now() - raw.at > TTL) return null;
    return raw.code;
  } catch {
    return null;
  }
}

export function stopEditRoom() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
