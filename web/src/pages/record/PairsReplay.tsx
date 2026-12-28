/** 對對碰的重播：牌都攤開來看，一次一次播，看誰翻了哪兩張 */
import { isTwin, pairKind, pairsCardName, type PairsDetail, type PairsSettings } from '@planehunt/shared';
import { MiniPair } from '../../components/pairs/PairCard';
import { bestGrid } from '../../components/pairs/useBoardFit';
import { ReplayControls, useReplay } from '../../components/Replay';
import { inlineName, shortName } from '../../components/TurnBanner';

export function PairsReplay({ detail, look }: { detail: PairsDetail; look: PairsSettings }) {
  const { players, cards, turns } = detail;
  const replay = useReplay(turns.length, 1300);
  const { step } = replay;
  const now = step ? turns[step - 1] : null;
  const won = players.map(() => 0);
  const gone = new Set<number>();
  turns.slice(0, step).forEach((t, n) => {
    if (!t.ok) return;
    won[t.p] += 1;
    // 這一步剛收下的還留著，標出來
    if (n < step - 1) t.open.forEach((i) => gone.add(i));
  });
  // 這兩張以前翻過幾次，看得出是記得的還是矇到的
  const seenBefore = now ? turns.slice(0, step - 1).some((t) => t.open.some((i) => i !== now.open[0] && pairKind(cards[i]) === pairKind(cards[now.open[0]]))) : false;
  const name = (p: number, format: (s: string) => string) => (players[p]?.me ? '你' : format(players[p]?.name ?? ''));
  const says = now
    ? `${name(now.p, inlineName)}翻到${inlineName(pairsCardName(look, cards[now.open[0]]))}和${inlineName(pairsCardName(look, cards[now.open[1]]))}${now.ok ? '，收下一對' : seenBefore ? '，沒記住' : isTwin(look) ? '，不一樣' : '，不是一對'}`
    : '開局：每張牌的位置';
  const { cols } = bestGrid(cards.length, 420, 420);
  return (
    <div className="replay">
      <ReplayControls replay={replay} unit="次" />
      <p className="replay-caption" aria-live="polite">
        {says.replaceAll(' ，', '，')}
      </p>
      <ul className="pr-seats pr-seats--replay">
        {players.map((_, p) => (
          <li key={p} className={`pr-seat${now?.p === p ? ' is-turn' : ''}`}>
            <span className="pr-seat-name">{name(p, shortName)}</span>
            <b>{won[p]}</b>
            <small>對</small>
          </li>
        ))}
      </ul>
      <div className="pr-replay" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 66px))` }}>
        {cards.map((v, i) => (gone.has(i) ? <span key={i} className="pr-gone" /> : <MiniPair key={i} v={v} look={look} className={now?.open.includes(i) ? (now.ok ? 'is-hit' : 'is-miss') : now ? 'is-dim' : ''} />))}
      </div>
    </div>
  );
}
