/** 自己上傳的頭貼：圖片網址、記住目前是哪一張、把照片裁成小張的 JPEG */
import { useCallback, useEffect, useState } from 'react';
import { AVATAR_MAX_BYTES, AVATAR_SIZE, parseAvatarKey } from '@planehunt/shared';
import type { MyStats } from './api';

const KEY = 'planehunt.avatar';

export function avatarUrl(key: string): string {
  return `${(import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '')}/avatar/${key}`;
}

/** 記在裝置上：首頁不用等後端回答就能顯示，跟電腦練習時也用得到 */
export function loadMyAvatar(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function saveMyAvatar(key: string | null) {
  try {
    if (key) localStorage.setItem(KEY, key);
    else localStorage.removeItem(KEY);
  } catch {
    // 無痕模式等情況忽略
  }
}

/** 自己的頭貼代號（沒有是 null），和換掉它的函式 */
export function useMyAvatar(uid: string | undefined, stats: MyStats | null) {
  const [key, setKey] = useState(loadMyAvatar);
  const set = useCallback((k: string | null) => {
    saveMyAvatar(k);
    setKey(k);
  }, []);
  useEffect(() => {
    if (stats) set(stats.avatar);
  }, [stats, set]);
  // 剛登入、登出的時候，記著的可能還是上一個身分的
  return [parseAvatarKey(key)?.uid === uid ? key : null, set] as const;
}

/** 照片上要留下的正方形（照片的像素） */
export interface Square {
  x: number;
  y: number;
  side: number;
}

/** 裁成小張的 JPEG，回傳 base64；太大就降低畫質再試 */
export function cropToJpeg(img: HTMLImageElement, { x, y, side }: Square): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('這個瀏覽器沒辦法處理圖片');
  // JPEG 沒有透明：透明的地方填白色
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  for (const quality of [0.88, 0.8, 0.7, 0.55, 0.4, 0.25]) {
    const base64 = canvas.toDataURL('image/jpeg', quality).split(',')[1];
    if ((base64.length * 3) / 4 <= AVATAR_MAX_BYTES) return base64;
  }
  throw new Error('這張圖壓不小，換一張試試');
}
