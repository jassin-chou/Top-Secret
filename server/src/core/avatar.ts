/** 頭貼：檢查上傳的圖、把圖送給瀏覽器 */
import { AVATAR_MAX_BYTES, AVATAR_SIZE, GameError, jpegSize, parseAvatarKey } from '@planehunt/shared';
import type { GameStore } from '../store/types.js';
import type { ApiResponse } from './http.js';

/** 上傳內容（base64 的 JPEG）轉成圖片；格式、大小不對就丟出錯誤 */
export function decodeAvatar(v: unknown): Buffer {
  if (typeof v !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(v)) throw new GameError('BAD_REQUEST', '圖片格式不正確');
  const image = Buffer.from(v, 'base64');
  if (image.length > AVATAR_MAX_BYTES) throw new GameError('BAD_REQUEST', '圖片太大了');
  const size = jpegSize(image);
  if (!size || size.width !== AVATAR_SIZE || size.height !== AVATAR_SIZE) throw new GameError('BAD_REQUEST', '圖片格式不正確');
  return image;
}

/** GET /api/avatar/<代號>：給 <img> 用，不用登入（代號裡的 uid 猜不到，只有同房間的人會拿到） */
export async function renderAvatar(store: GameStore, key: string): Promise<ApiResponse> {
  const want = parseAvatarKey(key);
  const found = want && (await store.getAvatar(want.uid));
  if (!found) {
    return { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=60' }, body: '沒有這張頭貼' };
  }
  // 版本對得上：內容不會變，放一天（不放更久，刪掉的頭貼才不會一直留在快取裡）。
  // 對不上：對方在這局開始後換了新圖，先給新的
  const age = found.version === want.version ? 86400 : 60;
  return {
    status: 200,
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': `public, max-age=${age}, s-maxage=${age}`,
      'X-Content-Type-Options': 'nosniff',
    },
    body: found.image,
  };
}
