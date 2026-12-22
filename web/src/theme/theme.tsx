/**
 * 介面風格（外觀）：新版與經典版可以隨時切換，記在這台裝置上。
 *
 * 分工：
 *   - 只差顏色、字體、圓角、陰影的地方：共用同一份元件，由 theme/fresh/*.css 換樣式
 *     （全部包在 :root[data-ui='fresh'] 底下，碰不到經典版）
 *   - 版面真的不一樣的地方：各寫一個元件，用 themed({ classic, fresh }) 合成一個來用
 *
 * 每種風格的字體與樣式只在選用時才下載。
 */
import { createContext, useCallback, useContext, useMemo, useState, type ComponentType, type ReactNode } from 'react';

export type UiTheme = 'fresh' | 'classic';

interface ThemeInfo {
  name: string;
  desc: string;
  /** 手機瀏覽器網址列的顏色 */
  chrome: string;
  load(): Promise<unknown>;
}

export const THEMES: Record<UiTheme, ThemeInfo> = {
  fresh: { name: '新版', desc: '圓圓的卡片，選單在下方', chrome: '#dff0ec', load: () => import('./fresh') },
  classic: { name: '經典', desc: '方格紙和原子筆，選單在上方', chrome: '#223f94', load: () => import('./classic') },
};

const KEY = 'planehunt.ui';
const DEFAULT_THEME: UiTheme = 'fresh';

export function savedTheme(): UiTheme {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'classic' || v === 'fresh' ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/** 下載這個風格的字體與樣式，再套到整個網頁。下載失敗也照樣套用，頂多字體不對 */
export async function applyTheme(theme: UiTheme) {
  await THEMES[theme].load().catch(() => {});
  document.documentElement.dataset.ui = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES[theme].chrome);
}

interface ThemeApi {
  theme: UiTheme;
  setTheme(t: UiTheme): void;
}

const Ctx = createContext<ThemeApi>({ theme: DEFAULT_THEME, setTheme: () => {} });

export function useTheme() {
  return useContext(Ctx);
}

export function ThemeProvider({ initial, children }: { initial: UiTheme; children: ReactNode }) {
  const [theme, set] = useState(initial);
  const setTheme = useCallback((t: UiTheme) => {
    try {
      localStorage.setItem(KEY, t);
    } catch {
      // 不能存的話，重新整理後會回到預設
    }
    void applyTheme(t).then(() => set(t));
  }, []);
  const api = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

/** 把同一個元件的兩種畫法合成一個：用的人不用管現在是哪種風格 */
export function themed<P extends object>(views: Record<UiTheme, ComponentType<P>>): ComponentType<P> {
  return function Themed(props: P) {
    const View = views[useTheme().theme];
    return <View {...props} />;
  };
}
