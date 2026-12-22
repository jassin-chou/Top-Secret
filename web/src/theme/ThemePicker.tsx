/** 外觀選擇：兩張小縮圖，點了馬上換 */
import { useId, useState } from 'react';
import { THEMES, useTheme, type UiTheme } from './theme';

/** 手機畫面的小縮圖：看得出選單在上還是在下 */
function Thumb({ theme }: { theme: UiTheme }) {
  return theme === 'fresh' ? (
    <svg viewBox="0 0 96 72" className="theme-thumb" aria-hidden="true">
      <rect width="96" height="72" fill="#dff0ec" />
      <rect x="8" y="7" width="34" height="11" rx="5.5" fill="#ffffff" />
      <circle cx="13.5" cy="12.5" r="4" fill="#8a5a35" />
      <rect x="8" y="22" width="80" height="17" rx="6" fill="#12a594" />
      <rect x="8" y="43" width="38" height="12" rx="5" fill="#ffffff" />
      <rect x="50" y="43" width="38" height="12" rx="5" fill="#ffffff" />
      <rect x="18" y="59" width="60" height="9" rx="4.5" fill="#ffffff" />
      <rect x="42" y="55" width="12" height="11" rx="4" fill="#12a594" />
    </svg>
  ) : (
    <svg viewBox="0 0 96 72" className="theme-thumb" aria-hidden="true">
      <rect width="96" height="72" fill="#ffffff" />
      <rect width="96" height="12" fill="#223f94" />
      <rect x="8" y="3" width="6" height="6" rx="1.5" fill="#ffffff" />
      <rect x="8" y="19" width="40" height="8" rx="2" fill="#223f94" />
      <rect x="38" y="25" width="16" height="6" rx="1.5" fill="#ffffff" stroke="#cf2338" transform="rotate(-7 46 28)" />
      <path d="M66 18h22v18H66zM71.5 18v18M77 18v18M82.5 18v18M66 24h22M66 30h22" fill="#f6f9f4" stroke="#b3cedc" />
      <rect x="8" y="43" width="38" height="20" rx="4" fill="#ffffff" stroke="#b3cedc" strokeWidth="1.5" />
      <rect x="50" y="43" width="38" height="20" rx="4" fill="#ffffff" stroke="#b3cedc" strokeWidth="1.5" />
    </svg>
  );
}

export function ThemePicker() {
  const { theme, setTheme } = useTheme();
  // 樣式要先下載才換，選項先標起來，按了才有反應
  const [picked, setPicked] = useState(theme);
  const pick = (t: UiTheme) => {
    setPicked(t);
    setTheme(t);
  };
  const name = useId();
  return (
    <fieldset className="theme-picker">
      <legend>外觀</legend>
      {(Object.keys(THEMES) as UiTheme[]).map((t) => (
        <label key={t} className={`theme-option${t === picked ? ' is-on' : ''}`}>
          <input type="radio" name={name} checked={t === picked} onChange={() => pick(t)} />
          <Thumb theme={t} />
          <span className="theme-option-name">{THEMES[t].name}</span>
          <span className="theme-option-desc">{THEMES[t].desc}</span>
        </label>
      ))}
    </fieldset>
  );
}
