/** 牌面的圖一整包有好幾百張，用到對對碰時才下載 */
import { useEffect, useSyncExternalStore } from 'react';

type Art = typeof import('./decks');

let art: Art | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loading ??= import('./decks').then(
    (m) => {
      art = m;
      listeners.forEach((tell) => tell());
    },
    () => {
      loading = null; // 沒抓到：下次用到再試（index.html 也會重抓）
    },
  );
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** 還沒下載好時是 null，好了會自動重畫 */
export function useArt(): Art | null {
  useEffect(load, []);
  return useSyncExternalStore(subscribe, () => art);
}
