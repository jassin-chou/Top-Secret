/** 三重奏、達文西密碼的重播：所有牌都攤開來看，一步一步播 */
import { tileColor, tileValue, type DavinciDetail, type TrioDetail, type TrioSettings } from '@planehunt/shared';
import { DvTile } from '../../components/davinci/Tile';
import { ReplayControls, useReplay } from '../../components/Replay';
import { TrioCard, TrioWon } from '../../components/trio/TrioCard';
import { inlineName, shortName } from '../../components/TurnBanner';
import { eventWords } from '../DavinciGame';

const namesOf =
  (players: Array<{ name: string; me: boolean }>, format: (name: string) => string) =>
  (p: number) =>
    players[p]?.me ? '你' : format(players[p]?.name ?? '');

export function TrioReplay({ detail, rule }: { detail: TrioDetail; rule: TrioSettings['rule'] }) {
  const replay = useReplay(detail.turns.length, 1400);
  const { step } = replay;
  const nameOf = namesOf(detail.players, inlineName);
  const seatName = namesOf(detail.players, shortName);
  const now = step ? detail.turns[step - 1] : null;

  // 從開局的牌開始，把之前收走的拿掉（這一步剛收走的還留著，標出來）
  const hands = detail.players.map((p) => p.hand.map((v) => ({ v, on: false })));
  const table = detail.table.map((v) => ({ v, on: false, gone: false }));
  const won: number[][] = detail.players.map(() => []);
  detail.turns.slice(0, step).forEach((turn, n) => {
    const last = n === step - 1;
    const used = new Set<object>();
    for (const r of turn.open) {
      if (r.s < 0) {
        if (last) table[r.i].on = true;
        else if (turn.ok) table[r.i].gone = true;
        continue;
      }
      const cards = r.i ? [...hands[r.s]].reverse() : hands[r.s];
      const card = cards.find((x) => !used.has(x));
      if (!card) continue;
      used.add(card);
      if (last) card.on = true;
    }
    if (turn.ok) won[turn.p].push(turn.open[0].v);
    if (turn.ok && !last) hands.forEach((cards, i) => (hands[i] = cards.filter((x) => !used.has(x))));
  });

  const caption = now
    ? `${nameOf(now.p)}翻出 ${now.open.map((r) => r.v).join('、')}${now.ok ? '，收下！' : '，沒湊成'}`
    : '開局：每個人的手牌和桌上的牌';
  return (
    <div className="replay">
      <ReplayControls replay={replay} unit="回合" />
      <p className="replay-caption" aria-live="polite">
        {caption}
      </p>
      <ul className="party-replay">
        {detail.players.map((p, i) => (
          <li key={i} className={now?.p === i ? 'is-turn' : ''}>
            <p className="tr-seat-head">
              <span className="tr-seat-name">{seatName(i)}</span>
              <TrioWon won={won[i]} />
            </p>
            <p className="tr-rest">
              {hands[i].map((x, n) => (
                <TrioCard key={n} v={x.v} rule={rule} className={x.on ? 'is-on' : ''} />
              ))}
            </p>
          </li>
        ))}
        <li>
          <p className="tr-seat-head">
            <span className="tr-seat-name">桌上</span>
          </p>
          <p className="tr-rest">
            {table.map((x, n) => (x.gone ? <span key={n} className="tr-card is-empty" /> : <TrioCard key={n} v={x.v} rule={rule} className={x.on ? 'is-on' : ''} />))}
          </p>
        </li>
      </ul>
    </div>
  );
}

export function DavinciReplay({ detail }: { detail: DavinciDetail }) {
  const { players, steps } = detail;
  const replay = useReplay(steps.length, 1200);
  const { step } = replay;
  const nameOf = namesOf(players, inlineName);
  const seatName = namesOf(players, shortName);
  const tiles = new Map(players.flatMap((p) => p.ks.map((k, i) => [k, p.ts[i]] as const)));

  // 開局的牌不是從牌堆拿的；之後照順序看每張牌什麼時候上桌、什麼時候攤開
  const placed = new Set(tiles.keys());
  for (const s of steps) if (s.t === 'draw' && s.k !== undefined) placed.delete(s.k);
  const open = new Set<number>();
  for (const s of steps.slice(0, step)) {
    if (s.t === 'place' && s.k !== undefined) placed.add(s.k);
    if (s.k !== undefined && ((s.t === 'guess' && s.ok) || s.t === 'open' || (s.t === 'place' && s.open))) open.add(s.k);
    if (s.t === 'leave') players[s.p].ks.forEach((k) => open.add(k));
  }
  const now = step ? steps[step - 1] : null;
  const words = () => {
    if (!now) return '開局：亮的是蓋著的牌，淡的是已經攤開的';
    const by = String(now.p);
    const name = (id: string) => nameOf(Number(id));
    const k = now.k ?? 0;
    if (now.t === 'guess') return eventWords({ t: 'guess', by, to: String(now.to ?? 0), k, v: now.v ?? 0, ok: !!now.ok }, name);
    if (now.t === 'place') return eventWords({ t: 'place', by, k, open: !!now.open }, name);
    if (now.t === 'draw') return eventWords({ t: 'draw', by, k, c: now.c ? 1 : 0 }, name);
    return eventWords({ t: now.t, by, k }, name);
  };
  const holding = now && now.t !== 'place' ? steps.slice(0, step).findLast((s) => s.t === 'draw') : undefined;
  return (
    <div className="replay">
      <ReplayControls replay={replay} unit="步" />
      <p className="replay-caption" aria-live="polite">
        {words()}
      </p>
      <ul className="party-replay">
        {players.map((p, i) => (
          <li key={i} className={now?.p === i ? 'is-turn' : ''}>
            <p className="tr-seat-head">
              <span className="tr-seat-name">{seatName(i)}</span>
            </p>
            <div className="dv-row">
              {p.ks
                .filter((k) => placed.has(k))
                .map((k) => {
                  const t = tiles.get(k)!;
                  const hot = now?.k === k ? (now.t === 'guess' && !now.ok ? 'is-miss' : 'is-hit') : '';
                  return (
                    <span key={k} className={`dv-pick ${hot}`}>
                      <DvTile c={tileColor(t)} v={tileValue(t)} open={open.has(k)} />
                    </span>
                  );
                })}
              {holding?.p === i && holding.k !== undefined && !placed.has(holding.k) && tiles.has(holding.k) && (
                <DvTile c={tileColor(tiles.get(holding.k)!)} v={tileValue(tiles.get(holding.k)!)} className="is-new" />
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
