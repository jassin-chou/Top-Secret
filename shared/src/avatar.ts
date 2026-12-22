/**
 * 玩家自己上傳的頭貼。
 * 圖片在瀏覽器裡先裁成小小的正方形 JPEG 才上傳（順便去掉照片裡的拍攝地點等資訊）。
 * 「代號」是 `<uid>.<版本>`：換一張圖就換版本，舊圖才不會卡在瀏覽器的快取裡。
 */

/** 圖片的邊長（像素）：最大顯示 56px，手機螢幕 3 倍密度也夠清楚 */
export const AVATAR_SIZE = 168;
/** 圖片最多幾 bytes */
export const AVATAR_MAX_BYTES = 20 * 1024;

const KEY = /^([A-Za-z0-9_-]{6,128})\.([a-z0-9]{4,20})$/;

export function avatarKey(uid: string, version: string): string {
  return `${uid}.${version}`;
}

/** 拆開代號；格式不對回傳 null */
export function parseAvatarKey(key: unknown): { uid: string; version: string } | null {
  const m = typeof key === 'string' ? KEY.exec(key) : null;
  return m && { uid: m[1], version: m[2] };
}

/**
 * 讀出 JPEG 的寬高；不是完整的 JPEG 就回傳 null。
 * 只看開頭的標頭，不解壓縮：檔案很小、寬高卻大得誇張的圖會讓別人的瀏覽器卡死，要先擋掉。
 */
export function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  const n = b.length;
  if (n < 20 || b[0] !== 0xff || b[1] !== 0xd8 || b[n - 2] !== 0xff || b[n - 1] !== 0xd9) return null;
  let i = 2;
  while (i + 9 < n) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    // SOF0～SOF15（扣掉 DHT、JPG、DAC）：寬高寫在這一段
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8] };
    }
    const length = (b[i + 2] << 8) | b[i + 3];
    if (length < 2) return null;
    i += 2 + length;
  }
  return null;
}
