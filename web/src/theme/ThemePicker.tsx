/** 「換外觀」彈窗的內容：選風格（兩張小縮圖），選新版的話下面再選主色 */
import { useId, useState } from 'react';
import { CHROMA_RANGE } from '@planehunt/shared';
import { ACCENTS, accentColor, sameAccent } from './accent';
import { iconDataUrl } from './siteIcon';
import { THEMES, useTheme, type UiTheme } from './theme';

/** 手機畫面的小縮圖：看得出選單在上還是在下 */
function Thumb({ theme }: { theme: UiTheme }) {
  return theme === 'fresh' ? (
    <svg viewBox="0 0 96 72" className="theme-thumb" aria-hidden="true">
      <rect width="96" height="72" fill="var(--ground, #e4ebfb)" />
      <rect x="8" y="7" width="34" height="11" rx="5.5" fill="#ffffff" />
      <circle cx="13.5" cy="12.5" r="4" fill="#8a5a35" />
      <rect x="8" y="22" width="80" height="17" rx="6" fill="var(--brand, #698cde)" />
      <rect x="8" y="43" width="38" height="12" rx="5" fill="#ffffff" />
      <rect x="50" y="43" width="38" height="12" rx="5" fill="#ffffff" />
      <rect x="18" y="59" width="60" height="9" rx="4.5" fill="#ffffff" />
      <rect x="42" y="55" width="12" height="11" rx="4" fill="var(--brand, #698cde)" />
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

function StylePicker() {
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
      <legend>風格</legend>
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

/** 主色：配好的顏色，或自己拉色相和鮮豔度；網站的圖示會一起換 */
function AccentPicker() {
  const { accent, setAccent } = useTheme();
  const name = useId();
  return (
    <fieldset className="accent-picker">
      <legend>
        主色<b>{ACCENTS.find((a) => sameAccent(a, accent))?.name ?? '自己調的顏色'}</b>
      </legend>
      <div className="accent-swatches">
        {ACCENTS.map((a) => (
          <label key={a.name} className={`accent-swatch${sameAccent(a, accent) ? ' is-on' : ''}`} style={{ background: accentColor(a) }} title={a.name}>
            <input type="radio" name={name} aria-label={a.name} checked={sameAccent(a, accent)} onChange={() => setAccent(a)} />
          </label>
        ))}
      </div>
      <div className="accent-tune">
        <label className="accent-hue">
          顏色
          <input type="range" min={0} max={359} value={accent.hue} onChange={(e) => setAccent({ hue: Number(e.target.value), chroma: accent.chroma })} />
        </label>
        <label className="accent-hue accent-vivid">
          鮮豔
          <input type="range" min={CHROMA_RANGE.min} max={CHROMA_RANGE.max} step={0.05} value={accent.chroma} onChange={(e) => setAccent({ hue: accent.hue, chroma: Number(e.target.value) })} />
        </label>
      </div>
      <p className="accent-icon">
        <img src={iconDataUrl(accent)} alt="" width="48" height="48" />
        網站圖示會一起變色。已經放在手機桌面的，要刪掉再加一次才會換。
      </p>
    </fieldset>
  );
}

export function ThemePicker() {
  const { theme } = useTheme();
  return (
    <>
      <StylePicker />
      {theme === 'fresh' && <AccentPicker />}
    </>
  );
}
