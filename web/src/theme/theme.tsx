/**
 * 介面風格（外觀）：新版與經典版可以隨時切換，新版還可以換主色；都記在這台裝置上。
 *
 * 分工：
 *   - 只差顏色、字體、圓角、陰影的地方：共用同一份元件，由 theme/fresh/*.css 換樣式
 *     （全部包在 :root[data-ui='fresh'] 底下，碰不到經典版）
 *   - 版面真的不一樣的地方：各寫一個元件，用 themed({ classic, fresh }) 合成一個來用
 *
 * 每種風格的字體與樣式只在選用時才下載。
 */
import { createContext, useCallback, useContext, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { applyAccent, savedAccent, saveAccent, type Accent } from './accent';
import { syncSiteIcon } from './siteIcon';

export type UiTheme = 'fresh' | 'classic';

interface ThemeInfo {
  name: string;
  desc: string;
  load(): Promise<unknown>;
}

export const THEMES: Record<UiTheme, ThemeInfo> = {
  fresh: { name: '新版', desc: '圓角卡片，選單在下方，可以換主色', load: () => import('./fresh') },
  classic: { name: '經典', desc: '方格紙和原子筆，選單在上方', load: () => import('./classic') },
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

/** 手機瀏覽器網址列的顏色：經典版跟上方選單一樣深藍，新版跟背景一樣 */
function syncBrowserColor(theme: UiTheme) {
  const color = theme === 'classic' ? '#223f94' : getComputedStyle(document.body).backgroundColor;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

/** 下載這個風格的字體與樣式，再套到整個網頁。下載失敗也照樣套用，頂多字體不對 */
export async function applyTheme(theme: UiTheme) {
  await THEMES[theme].load().catch(() => {});
  document.documentElement.dataset.ui = theme;
  applyAccent(savedAccent());
  syncBrowserColor(theme);
  syncSiteIcon(theme === 'classic' ? theme : savedAccent());
}

interface ThemeApi {
  theme: UiTheme;
  setTheme(t: UiTheme): void;
  /** 新版的主色 */
  accent: Accent;
  setAccent(a: Accent): void;
  /** 「換外觀」彈窗開著嗎（彈窗在外框之外，換風格時不會跟著關掉） */
  picking: boolean;
  setPicking(open: boolean): void;
}

const Ctx = createContext<ThemeApi | null>(null);

export function useTheme(): ThemeApi {
  const api = useContext(Ctx);
  if (!api) throw new Error('useTheme 要放在 ThemeProvider 裡面');
  return api;
}

export function ThemeProvider({ initial, children }: { initial: UiTheme; children: ReactNode }) {
  const [theme, showTheme] = useState(initial);
  const [accent, showAccent] = useState(savedAccent);
  const [picking, setPicking] = useState(false);

  const setTheme = useCallback((t: UiTheme) => {
    try {
      localStorage.setItem(KEY, t);
    } catch {
      // 不能存的話，重新整理後會回到預設
    }
    void applyTheme(t).then(() => showTheme(t));
  }, []);

  const setAccent = useCallback((a: Accent) => {
    saveAccent(a);
    applyAccent(a);
    syncBrowserColor('fresh'); // 只有新版可以換主色
    syncSiteIcon(a);
    showAccent(a);
  }, []);

  const api = useMemo(() => ({ theme, setTheme, accent, setAccent, picking, setPicking }), [theme, setTheme, accent, setAccent, picking]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

/** 把同一個元件的兩種畫法合成一個：用的人不用管現在是哪種風格 */
export function themed<P extends object>(views: Record<UiTheme, ComponentType<P>>): ComponentType<P> {
  return function Themed(props: P) {
    const View = views[useTheme().theme];
    return <View {...props} />;
  };
}
