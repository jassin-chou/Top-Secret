import { CLASSIC_SHAPE, cellIndex, homeCells, shipShape, surroundingCells, type GameMode } from '@planehunt/shared';
import { CHECKER_COLORS, CheckersBoard } from './CheckersBoard';
import { GomokuBoard } from './GomokuBoard';
import { Board } from './Board';
import { DvTile } from './davinci/Tile';
import { TrioCard } from './trio/TrioCard';
import { EmptyHint, PencilMark, PlaneShape, ShipShape, ShotMark } from './marks';
import { KeyPegs, PegRow } from './Pegs';
import { RangeTrack } from '../pages/RangeGame';

/** 飛機版示意：一架飛機，機頭已被找到 */
export function PlaneExample() {
  return (
    <Board size={6} label="示意圖：一架藏在方格裡的飛機，機頭已被找到" variant="side">
      <PlaneShape plane={{ x: 3, y: 1, dir: 'up' }} shape={CLASSIC_SHAPE} />
      <ShotMark shot={{ x: 5, y: 0, r: 'miss', n: 1 }} />
      <ShotMark shot={{ x: 0, y: 4, r: 'miss', n: 2 }} />
      <ShotMark shot={{ x: 1, y: 2, r: 'body', n: 3 }} onPiece />
      <ShotMark shot={{ x: 3, y: 4, r: 'body', n: 4 }} onPiece />
      <ShotMark shot={{ x: 3, y: 1, r: 'head', n: 5 }} />
      <PencilMark cell={{ x: 5, y: 4 }} />
      <PencilMark cell={{ x: 0, y: 5 }} />
    </Board>
  );
}

const SUNK = { plane: { x: 0, y: 0, dir: 'left' as const }, shape: shipShape(3) };

/** 海戰棋示意：一艘被擊沉（周圍自動標成空格），另一艘打中一格還沒沉 */
export function ShipExample() {
  return (
    <Board size={6} label="示意圖：海戰棋，一艘船已被擊沉，另一艘被打中一格" variant="side">
      <ShipShape plane={SUNK.plane} shape={SUNK.shape} variant="sunk" />
      {surroundingCells([SUNK], 6).map((c) => (
        <EmptyHint key={`${c.x},${c.y}`} cell={c} />
      ))}
      <ShotMark shot={{ x: 0, y: 0, r: 'hit', n: 1 }} onPiece />
      <ShotMark shot={{ x: 1, y: 0, r: 'hit', n: 2 }} onPiece />
      <ShotMark shot={{ x: 2, y: 0, r: 'sunk', n: 3 }} onPiece />
      <ShotMark shot={{ x: 4, y: 3, r: 'hit', n: 4 }} />
      <ShotMark shot={{ x: 5, y: 1, r: 'miss', n: 5 }} />
      <ShotMark shot={{ x: 1, y: 4, r: 'miss', n: 6 }} />
      <ShotMark shot={{ x: 3, y: 5, r: 'miss', n: 7 }} />
    </Board>
  );
}

/** 幾A幾B 示意：密碼 4817 被一步步猜中 */
export function AbExample() {
  const rows: Array<[string, string, string]> = [
    ['1234', '0A2B', '有 1 和 4，但位置都不對'],
    ['4871', '2A2B', '4、8 位置對；7、1 數字對但位置不對'],
    ['4817', '4A0B', '全對，猜中了！'],
  ];
  return (
    <div className="ab-example" role="img" aria-label="示意：對手的密碼是 4817，猜 1234 得到 0A2B，猜 4871 得到 2A2B，猜 4817 得到 4A0B">
      <p className="ab-example-secret">
        對手的密碼 <span className="code-tiles code-tiles--sm">{'4817'.split('').map((d) => <span key={d} className="code-tile">{d}</span>)}</span>
      </p>
      <ol>
        {rows.map(([g, r, note]) => (
          <li key={g}>
            <span className="guess-code">{g}</span>
            <span className="guess-ab">{r}</span>
            <span className="ab-example-note">{note}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 終極密碼示意：密碼 61，喊了幾次之後範圍縮到 52～70 */
export function RangeExample() {
  const rows: Array<[string, string, string]> = [
    ['甲', '40', '沒中，範圍變成 41～100'],
    ['乙', '80', '沒中，範圍變成 41～79'],
    ['甲', '52', '沒中，範圍變成 53～79'],
    ['乙', '70', '沒中，範圍變成 53～69'],
  ];
  return (
    <div className="ab-example range-example" role="img" aria-label="示意：範圍 1～100，輪流喊 40、80、52、70 都沒中，範圍縮到 53～69">
      <p className="ab-example-secret">
        現在的範圍 <span className="range-mini">53～69</span>
      </p>
      <RangeTrack
        max={100}
        lo={53}
        hi={69}
        calls={[
          { n: 40, mine: true, hit: false },
          { n: 80, mine: false, hit: false },
          { n: 52, mine: true, hit: false },
          { n: 70, mine: false, hit: false },
        ]}
      />
      <ol>
        {rows.map(([who, n, note]) => (
          <li key={n}>
            <span className="guess-code">{who}</span>
            <span className="guess-ab">{n}</span>
            <span className="ab-example-note">{note}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 珠璣妙算示意：密碼 藍黃紅紫 被一步步猜中 */
export function ColorExample() {
  const rows: Array<[string, number, number, string]> = [
    ['0123', 0, 2, '紅、黃有，但位置都不對'],
    ['4025', 2, 2, '藍、紫位置對；紅、黃顏色對但位置不對'],
    ['4205', 4, 0, '全對，猜中了！'],
  ];
  return (
    <div className="ab-example color-example" role="img" aria-label="示意：對手藏的是藍黃紅紫；猜紅橙黃綠得到 0 黑 2 白，猜藍紅黃紫得到 2 黑 2 白，猜藍黃紅紫得到 4 黑">
      <p className="ab-example-secret">
        對手藏的 <PegRow code="4205" length={4} size="sm" />
      </p>
      <ol>
        {rows.map(([g, b, w, note]) => (
          <li key={g}>
            <PegRow code={g} length={4} size="sm" />
            <KeyPegs black={b} white={w} length={4} />
            <span className="ab-example-note">{note}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 跳棋：藍色一步連跳三次（虛線是路線），越過的棋子誰的都可以 */
export function CheckersExample() {
  const at = (q: number, r: number) => cellIndex(q, r);
  const path = [at(0, 3), at(0, 1), at(2, -1), at(2, -3)];
  const blueHome = homeCells(0, 10);
  const redHome = homeCells(3, 10);
  return (
    <div className="ck-example">
      <CheckersBoard
        small
        players={[
          { seat: 0, color: CHECKER_COLORS[0], cells: [...blueHome.slice(2), at(1, 0), at(2, -3)] },
          { seat: 3, color: CHECKER_COLORS[1], cells: [...redHome.slice(0, -2), at(0, 2), at(2, -2)] },
        ]}
        viewSeat={0}
        lastPath={path}
        lastColor={CHECKER_COLORS[0]}
        label="跳棋示意：藍色棋子從下方連跳三次，越過一顆藍色和兩顆紅色棋子"
      />
      <p className="ck-example-note">藍色一步連跳 3 次：越過的可以是自己的，也可以是別人的棋子。</p>
    </div>
  );
}

/** 五子棋：黑子斜著連成五顆（紅線），白子沒擋住 */
export function GomokuExample() {
  const size = 9;
  const at = (x: number, y: number) => y * size + x;
  const black = [at(2, 6), at(3, 5), at(4, 4), at(5, 3), at(6, 2)];
  const white = [at(3, 4), at(4, 5), at(5, 4), at(2, 5)];
  const order = [black[0], white[0], black[1], white[1], black[2], white[2], black[3], white[3], black[4]];
  return (
    <div className="gm-example">
      <GomokuBoard
        size={size}
        stones={order.map((c, i) => ({ c, black: i % 2 === 0, no: i + 1 }))}
        winLine={[...black].sort((p, q) => p - q)}
        numbers
        label="五子棋示意：黑子斜著連成五顆獲勝，數字是下的順序"
      />
      <p className="ck-example-note">黑子第 9 手斜著連成五顆（紅線）：橫、直、斜都算。數字是下的順序。</p>
    </div>
  );
}

/** 三重奏：桌上翻到兩張 5，再請別人亮出最小的，剛好也是 5 */
function TrioExample() {
  return (
    <div className="party-example">
      <div className="mini-cards">
        <TrioCard v={5} />
        <TrioCard v={5} />
        <TrioCard v={5} />
      </div>
      <p className="ck-example-note">桌上翻到兩張 5，再請小明亮出最小的一張，剛好也是 5：收下！</p>
    </div>
  );
}

/** 達文西密碼：夾在 3 和 6 中間的白牌，只可能是 3、4、5 */
function DavinciExample() {
  return (
    <div className="party-example">
      <div className="mini-cards">
        <DvTile c={0} v={3} />
        <DvTile c={1} v={null} />
        <DvTile c={0} v={6} />
        <DvTile c={1} v={null} />
      </div>
      <p className="ck-example-note">第二張是白的，夾在黑 3 和黑 6 中間，所以只可能是白 3、4、5。</p>
    </div>
  );
}

export function ModeExample({ mode }: { mode: GameMode }) {
  if (mode === 'trio') return <TrioExample />;
  if (mode === 'davinci') return <DavinciExample />;
  if (mode === 'checkers') return <CheckersExample />;
  if (mode === 'gomoku') return <GomokuExample />;
  if (mode === 'range') return <RangeExample />;
  if (mode === 'color') return <ColorExample />;
  if (mode === 'ab') return <AbExample />;
  return mode === 'ship' ? <ShipExample /> : <PlaneExample />;
}
