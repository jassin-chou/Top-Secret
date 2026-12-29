import { createHash, randomInt } from 'node:crypto';
import { GameError, normalizeStats, type PlayerStats } from '@planehunt/shared';
import type { GameStore } from '../store/types.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function parseFriendCode(value: unknown) {
  const code = typeof value === 'string' ? value.trim().replace(/^#/, '').toUpperCase() : '';
  if (code.length !== 6 || [...code].some((c) => !ALPHABET.includes(c))) {
    throw new GameError('BAD_REQUEST', '請輸入 6 碼好友碼，例如 #A7K9X2');
  }
  return code;
}

// 未回站的舊帳號也要有一致的代稱，不能把好友碼或信箱當作名字。
export function fallbackName(uid: string) {
  const n = createHash('sha256').update(uid).digest().readUInt32BE(0) % 10000;
  return '特務 ' + String(n).padStart(4, '0');
}

export function safeStats(uid: string, raw: PlayerStats | null): PlayerStats {
  const s = normalizeStats(raw);
  if (!s.hasNickname) s.name = s.google ? fallbackName(uid) : null;
  return s;
}

export async function ensureProfile(store: GameStore, uid: string) {
  const current = await store.getStats(uid);
  if (current?.friendCode) return safeStats(uid, current);
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    const claimed = await store.claimProfile(uid, code, fallbackName(uid));
    if (claimed) return claimed;
  }
  throw new Error('暫時無法建立好友碼，請稍後再試');
}
