/** 對對碰的設定：牌面、幾張、顏色；上面直接看得到選出來的樣子 */
import { PAIRS_BACKS, PAIRS_CARDS, PAIRS_FACES, PAIRS_FACE_LIST, maxPairsCards, type PairsFace, type PairsSettings } from '@planehunt/shared';
import { MiniPair } from './PairCard';

export type PairsChoice = Omit<PairsSettings, 'mode'>;

/** 每種牌面拿哪幾張當樣本 */
const SAMPLE: Record<PairsFace, number[]> = { fruit: [0, 8, 24], animal: [6, 18, 22], shape: [6, 8, 2], poker: [0, 38, 25], number: [0, 2, 4] };

/** 張數跟著牌面走：換到種類比較少的牌面時，自動減到放得下 */
export const fitCards = (face: PairsFace, cards: number) => Math.min(cards, maxPairsCards(face));

export function PairsSetup({ value, onChange }: { value: PairsChoice; onChange(next: PairsChoice): void }) {
  const { face, cards, mono, back } = value;
  const set = (part: Partial<PairsChoice>) => {
    const next = { ...value, ...part };
    onChange({ ...next, cards: fitCards(next.face, next.cards) });
  };
  const sizes = PAIRS_CARDS.filter((n) => n <= maxPairsCards(face));
  return (
    <>
      <fieldset className="setting">
        <legend>牌面</legend>
        <div className="chips pr-faces">
          {PAIRS_FACE_LIST.map((f) => (
            <label key={f} className={`chip-option${face === f ? ' is-on' : ''}`}>
              <input type="radio" name="pairs-face" checked={face === f} onChange={() => set({ face: f })} />
              <span className="pr-sample">
                {SAMPLE[f].map((v) => (
                  <MiniPair key={v} v={v} look={{ face: f, mono: f === 'poker' ? false : mono, back }} />
                ))}
              </span>
              {PAIRS_FACES[f].name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="setting">
        <legend>幾張牌</legend>
        <div className="chips">
          {sizes.map((n) => (
            <label key={n} className={`chip-option${cards === n ? ' is-on' : ''}`}>
              <input type="radio" name="pairs-cards" checked={cards === n} onChange={() => set({ cards: n })} />
              {n} 張{n === 52 ? '（整副）' : ''}
            </label>
          ))}
        </div>
      </fieldset>
      {face !== 'poker' && (
        <fieldset className="setting">
          <legend>圖案的顏色</legend>
          <div className="chips">
            <label className={`chip-option${mono ? '' : ' is-on'}`}>
              <input type="radio" name="pairs-mono" checked={!mono} onChange={() => set({ mono: false })} />
              彩色
            </label>
            <label className={`chip-option${mono ? ' is-on' : ''}`}>
              <input type="radio" name="pairs-mono" checked={mono} onChange={() => set({ mono: true })} />
              單色（比較難記）
            </label>
          </div>
        </fieldset>
      )}
      <fieldset className="setting">
        <legend>牌背的顏色{mono && face !== 'poker' ? '（圖案也用這個顏色）' : ''}</legend>
        <div className="pr-backs">
          {PAIRS_BACKS.map((b) => (
            <label key={b.key} className={`pr-back-option${back === b.key ? ' is-on' : ''}`}>
              <input type="radio" name="pairs-back" checked={back === b.key} onChange={() => set({ back: b.key })} aria-label={b.name} />
              <MiniPair look={{ face, mono, back: b.key }} />
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
