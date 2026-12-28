/** 網站的圖示跟著外觀換：瀏覽器分頁馬上變；手機桌面的圖示是「加到主畫面」那一刻的顏色 */
import { ICON_COOKIE, iconKey, iconSvg, iconUrl, type IconLook } from '@planehunt/shared';

export const iconDataUrl = (look: IconLook, small = false) => `data:image/svg+xml,${encodeURIComponent(iconSvg(look, small))}`;

export function syncSiteIcon(look: IconLook) {
  document.querySelector('link[rel="icon"]')?.setAttribute('href', iconDataUrl(look, true));
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', iconUrl(look, 180, true)); // iPhone
  // Android：瀏覽器拿 /api/manifest 時會帶上，後端就知道要給哪個顏色（其他請求不會帶）
  document.cookie = `${ICON_COOKIE}=${iconKey(look)}; path=/api/manifest; max-age=31536000; samesite=lax`;
}
