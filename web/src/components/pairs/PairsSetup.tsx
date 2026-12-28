/** 對對碰的設定：牌庫、怎樣算一對、幾張、顏色；上面直接看得到選出來的樣子 */
import { useState } from 'react';
import {
  PAIRS_BACKS,
  PAIRS_CARDS,
  PAIRS_FACES,
  PAIRS_FACE_LIST,
  PAIRS_GROUPS,
  PAIRS_MATCHES,
  isTwin,
  maxPairsCards,
  pairsMatches,
  pairsRule,
  type PairsFace,
  type PairsSettings,
} from '@planehunt/shared';
import { Modal } from '../Modal';
import { MiniPair, type PairLook } from './PairCard';

export type PairsChoice = Omit<PairsSettings, 'mode'>;

/** 樣本要拿哪幾種：挑比較好認的；沒寫就平均挑 */
const NICE: Partial<Record<PairsFace, number[]>> = {
  fruit: [0, 4, 12],
  animal: [3, 9, 11],
  shape: [3, 4, 1],
  mix: [21, 57, 90, 126],
  poker: [0, 19, 12],
  number: [0, 1, 2],
  mahjong: [0, 9, 31],
  flag: [1, 0, 12],
  poem: [0, 20],
  times: [26, 16],
  kaleido: [0, 8, 26],
  clock: [2, 21],
  stroop: [0, 5],
};
const samples = (face: PairsFace, n: number) => {
  const total = PAIRS_FACES[face].kinds.length;
  const nice = NICE[face] ?? [];
  return Array.from({ length: n }, (_, i) => nice[i] ?? Math.floor(((i + 0.5) * total) / n));
};
/** 樣本的牌：兩張不一樣的牌庫，就放一整對 */
export const samplePairs = (look: PairLook, n: number) => (isTwin(look) ? samples(look.face, n).map((k) => k * 2) : samples(look.face, Math.floor(n / 2)).flatMap((k) => [k * 2, k * 2 + 1]));

function Sample({ look, n }: { look: PairLook; n: number }) {
  return (
    <span className={`pr-sample${isTwin(look) ? '' : ' pr-sample--pairs'}`}>
      {samplePairs(look, n).map((v) => (
        <MiniPair key={v} v={v} look={look} />
      ))}
    </span>
  );
}

/** 選牌庫的彈窗：分三頁，點了就選好 */
function DeckPicker({ value, onPick, open, onClose }: { value: PairsChoice; onPick(face: PairsFace): void; open: boolean; onClose(): void }) {
  const [group, setGroup] = useState(PAIRS_FACES[value.face].group);
  return (
    <Modal open={open} title="選牌庫" onClose={onClose} className="modal--decks">
      <fieldset className="segmented pr-groups">
        <legend className="sr-only">哪一類</legend>
        {PAIRS_GROUPS.map((g) => (
          <label key={g.key} className={group === g.key ? 'is-on' : ''}>
            <input type="radio" name="pairs-group" checked={group === g.key} onChange={() => setGroup(g.key)} />
            {g.name}
          </label>
        ))}
      </fieldset>
      <div className="pr-decks">
        {PAIRS_FACE_LIST.filter((f) => PAIRS_FACES[f].group === group).map((f) => (
          <button key={f} type="button" className={`pr-deck${value.face === f ? ' is-on' : ''}`} aria-pressed={value.face === f} onClick={() => onPick(f)}>
            <Sample look={{ face: f, mono: false, back: value.back }} n={PAIRS_FACES[f].answers ? 2 : 3} />
            {PAIRS_FACES[f].name}
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function PairsSetup({ value, onChange }: { value: PairsChoice; onChange(next: PairsChoice): void }) {
  const { face, cards, mono, back } = value;
  const match = value.match ?? 'same';
  const deck = PAIRS_FACES[face];
  const [picking, setPicking] = useState(false);
  const set = (part: Partial<PairsChoice>) => {
    const next = { ...value, ...part };
    // 換到不能這樣配的牌庫：改回一樣的圖。種類比較少時，張數自動減到放得下
    if (!pairsMatches(next.face).includes(next.match ?? 'same')) next.match = 'same';
    onChange({ ...next, mono: next.mono && !PAIRS_FACES[next.face].color, cards: Math.min(next.cards, maxPairsCards(next.face, next.match)) });
  };
  const surprise = () => {
    const others = PAIRS_FACE_LIST.filter((f) => f !== face);
    set({ face: others[Math.floor(Math.random() * others.length)] });
  };
  const sizes = PAIRS_CARDS.filter((n) => n <= maxPairsCards(face, match));
  const look = { face, match, mono, back };
  const matches = pairsMatches(face);
  return (
    <>
      <fieldset className="setting">
        <legend>牌庫</legend>
        <div className="pr-now">
          <button type="button" className="pr-now-deck" onClick={() => setPicking(true)} aria-label={`現在是${deck.name}，點這裡換牌庫`}>
            <Sample look={look} n={4} />
            <span>
              <b>{deck.name}</b>
              <small>{isTwin(look) ? `${deck.kinds.length} 種` : pairsRule(look)}</small>
            </span>
          </button>
          <div className="pr-now-actions">
            <button type="button" className="btn btn--small" onClick={() => setPicking(true)}>
              選牌庫
            </button>
            <button type="button" className="btn btn--outline btn--small" onClick={surprise}>
              隨機挑
            </button>
          </div>
        </div>
      </fieldset>
      <DeckPicker
        // 換過牌庫再打開時，停在那一類
        key={deck.group}
        value={value}
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(f) => {
          setPicking(false);
          set({ face: f });
        }}
      />
      {matches.length > 1 && (
        <fieldset className="setting">
          <legend>怎樣算一對</legend>
          <div className="chips pr-matches">
            {matches.map((m) => (
              <label key={m} className={`chip-option${match === m ? ' is-on' : ''}`}>
                <input type="radio" name="pairs-match" checked={match === m} onChange={() => set({ match: m })} />
                <span className="pr-sample">
                  {[0, 1].map((side) => (
                    <MiniPair key={side} v={samples(face, 1)[0] * 2 + side} look={{ ...look, match: m }} />
                  ))}
                </span>
                {face === 'flag' ? { same: '一樣的國旗', shadow: '', name: '配國名', en: '配英文' }[m] : PAIRS_MATCHES[m]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className="setting">
        <legend>幾張牌</legend>
        <div className="chips">
          {sizes.map((n) => (
            <label key={n} className={`chip-option${cards === n ? ' is-on' : ''}`}>
              <input type="radio" name="pairs-cards" checked={cards === n} onChange={() => set({ cards: n })} />
              {n} 張
            </label>
          ))}
        </div>
      </fieldset>
      {!deck.color && (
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
        <legend>牌背的顏色{mono ? '（圖案也用這個顏色）' : ''}</legend>
        <div className="pr-backs">
          {PAIRS_BACKS.map((b) => (
            <label key={b.key} className={`pr-back-option${back === b.key ? ' is-on' : ''}`}>
              <input type="radio" name="pairs-back" checked={back === b.key} onChange={() => set({ back: b.key })} aria-label={b.name} />
              <MiniPair look={{ ...look, back: b.key }} />
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
