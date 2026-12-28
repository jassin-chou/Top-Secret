/** 飛機版、海戰棋：直接在小棋盤上擺、開火 */
import { useMemo, useState } from 'react';
import {
  DIRS,
  SHAPE_PRESETS,
  headOdds,
  placementConflict,
  planeCells,
  randomPlacement,
  shipShape,
  surroundingCells,
  type Cell,
  type Plane,
  type PlaneSettings,
  type ShipSettings,
  type Shot,
} from '@planehunt/shared';
import { Board } from '../Board';
import { FleetPreview } from '../Fleet';
import { EmptyHint, PlaneShape, ShipShape, ShotMark } from '../marks';
import { OddsLayer } from '../PlaneReview';
import { Say, Tool, Tools, useRestart, type Tone } from './kit';

const SIZE = 6;
const SMALL = SHAPE_PRESETS.find((s) => s.id === 'small')!;
const PLANE: PlaneSettings = { mode: 'plane', size: SIZE, planes: 1, shape: SMALL };
const FLEET: ShipSettings = { mode: 'ship', size: SIZE, fleet: [3, 2] };
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;

// ---- 飛機版 ----

export function PlacePlane() {
  const [plane, setPlane] = useState<Plane>({ x: 2, y: 1, dir: 'up' });
  const [bad, setBad] = useState<Plane | null>(null);
  const move = (next: Plane) => {
    const ok = !placementConflict(PLANE, [], { plane: next, shape: SMALL });
    if (ok) setPlane(next);
    setBad(ok ? null : next);
  };
  /** 轉過去會超出格子的話，順便推回來 */
  const rotate = () => {
    const dir = DIRS[(DIRS.indexOf(plane.dir) + 1) % DIRS.length];
    const cells = planeCells({ ...plane, dir }, SMALL);
    const shift = (vals: number[]) => Math.max(0, -Math.min(...vals)) - Math.max(0, Math.max(...vals) - (SIZE - 1));
    move({ x: plane.x + shift(cells.map((c) => c.x)), y: plane.y + shift(cells.map((c) => c.y)), dir });
  };
  return (
    <>
      <Board size={SIZE} variant="side" interactive label="點一格把飛機移過去" onActivate={(c) => move({ ...c, dir: plane.dir })}>
        {!bad && <PlaneShape plane={plane} shape={SMALL} />}
        {bad && <PlaneShape plane={bad} shape={SMALL} variant="invalid" />}
      </Board>
      <Say tone={bad ? 'bad' : 'info'}>{bad ? '這裡會超出格子，換一格試試' : '寫著「頭」的是機頭，其他都是機身'}</Say>
      <Tools>
        <Tool onClick={rotate}>轉向</Tool>
      </Tools>
    </>
  );
}

export function FirePlane() {
  const [key, restart] = useRestart();
  return <PlaneRange key={key} onRestart={restart} />;
}

export function PlaneOdds() {
  const [key, restart] = useRestart();
  return <PlaneRange key={key} onRestart={restart} odds />;
}

/** odds：一開始就打中一格機身，並標出每一格是機頭的機率 */
function PlaneRange({ onRestart, odds = false }: { onRestart(): void; odds?: boolean }) {
  const plane = useMemo(() => randomPlacement(PLANE)!.planes[0], []);
  const cells = useMemo(() => planeCells(plane, SMALL), [plane]);
  const shotAt = (c: Cell, n: number): Shot => ({ ...c, n, r: same(c, cells[0]) ? 'head' : cells.some((x) => same(x, c)) ? 'body' : 'miss' });
  const [shots, setShots] = useState<Shot[]>(() => (odds ? [shotAt({ x: cells[2].x, y: cells[2].y }, 1)] : []));
  const last = shots.at(-1);
  const found = last?.r === 'head';
  const fire = (c: Cell) => {
    if (found || shots.some((s) => same(s, c))) return;
    setShots([...shots, shotAt(c, shots.length + 1)]);
  };
  const map = odds && !found ? headOdds(PLANE, shots) : null;
  const say: [Tone, string] = !last
    ? ['info', '點一格開火']
    : last.r === 'head'
      ? ['good', `找到機頭！這架解決了，用了 ${shots.length} 砲`]
      : odds && shots.length === 1
        ? ['info', '打中機身了。數字（%）越大，越可能是機頭']
        : last.r === 'body'
          ? ['info', '打中機身！機頭就在附近']
          : ['info', odds ? '沒打中，可能的範圍又縮小了' : '沒打中，換一格'];
  return (
    <>
      <Board size={SIZE} variant="side" interactive={!found} label="點一格開火" onActivate={fire}>
        {found && <PlaneShape plane={plane} shape={SMALL} />}
        {map && <OddsLayer size={SIZE} odds={map.p} shot={new Set(shots.map((s) => s.y * SIZE + s.x))} chosen={null} best={[]} />}
        {shots.map((s) => (
          <ShotMark key={s.n} shot={s} fresh={s === last} onPiece={found && s.r !== 'miss'} />
        ))}
      </Board>
      <Say tone={say[0]}>{say[1]}</Say>
      <Tools>
        <Tool onClick={onRestart} disabled={shots.length <= (odds ? 1 : 0)}>
          換一架再來
        </Tool>
      </Tools>
    </>
  );
}

// ---- 海戰棋 ----

const FIXED = { plane: { x: 1, y: 2, dir: 'left' as const }, shape: shipShape(3) };
const NEW_SHIP = shipShape(3);

export function PlaceShip() {
  const [ship, setShip] = useState<Plane | null>(null);
  const [dir, setDir] = useState<'left' | 'up'>('left');
  const conflict = ship && placementConflict(FLEET, [FIXED], { plane: ship, shape: NEW_SHIP });
  const say: [Tone, string] = !ship
    ? ['info', '點一格，把第二艘船放進去']
    : conflict === 'out'
      ? ['bad', '超出棋盤了']
      : conflict
        ? ['bad', conflict === 'touch' ? '太近了！船跟船之間要空一格，斜的也算' : '疊在一起了']
        : ['good', '可以！兩艘船完全分開'];
  return (
    <>
      <Board size={SIZE} variant="side" interactive label="點一格放船" onActivate={(c) => setShip({ ...c, dir })}>
        {ship && conflict === 'touch' && surroundingCells([FIXED], SIZE).map((c) => <EmptyHint key={`${c.x},${c.y}`} cell={c} />)}
        <ShipShape plane={FIXED.plane} shape={FIXED.shape} />
        {ship && <ShipShape plane={ship} shape={NEW_SHIP} variant={conflict ? 'invalid' : 'mine'} />}
      </Board>
      <Say tone={say[0]}>{say[1]}</Say>
      <Tools>
        <Tool
          onClick={() => {
            const next = dir === 'left' ? 'up' : 'left';
            setDir(next);
            if (ship) setShip({ ...ship, dir: next });
          }}
        >
          {dir === 'left' ? '改成直的' : '改成橫的'}
        </Tool>
      </Tools>
    </>
  );
}

export function FireShips() {
  const [key, restart] = useRestart();
  return <ShipRange key={key} onRestart={restart} />;
}

function ShipRange({ onRestart }: { onRestart(): void }) {
  const ships = useMemo(() => randomPlacement(FLEET)!.planes.map((plane, i) => ({ plane, shape: shipShape(FLEET.fleet[i]) })), []);
  const [shots, setShots] = useState<Shot[]>([]);
  const hitCells = (i: number, list: Shot[]) => planeCells(ships[i].plane, ships[i].shape).filter((c) => list.some((s) => same(s, c))).length;
  const sunk = ships.filter((s, i) => hitCells(i, shots) === s.shape.cells.length);
  const won = sunk.length === ships.length;
  const last = shots.at(-1);
  const fire = (c: Cell) => {
    if (won || shots.some((s) => same(s, c))) return;
    const i = ships.findIndex((s) => planeCells(s.plane, s.shape).some((x) => same(x, c)));
    const shot: Shot = { ...c, n: shots.length + 1, r: i < 0 ? 'miss' : 'hit' };
    if (i >= 0 && hitCells(i, [...shots, shot]) === ships[i].shape.cells.length) shot.r = 'sunk';
    setShots([...shots, shot]);
  };
  const say: [Tone, string] = !last
    ? ['info', '這裡藏了兩艘船，點一格開火']
    : won
      ? ['good', '兩艘都沉了，你贏了！']
      : last.r === 'sunk'
        ? ['good', '整艘打中就擊沉！旁邊一圈一定是空的，不用打']
        : last.r === 'hit'
          ? ['info', '打中了！船是直直的一條，往旁邊找']
          : ['bad', '沒打中'];
  const onSunk = (s: Shot) => sunk.some((p) => planeCells(p.plane, p.shape).some((c) => same(c, s)));
  return (
    <>
      <Board size={SIZE} variant="side" interactive={!won} label="點一格開火" onActivate={fire}>
        {sunk.map((p, i) => (
          <ShipShape key={i} plane={p.plane} shape={p.shape} variant="sunk" />
        ))}
        {surroundingCells(sunk, SIZE)
          .filter((c) => !shots.some((s) => same(s, c)))
          .map((c) => (
            <EmptyHint key={`${c.x},${c.y}`} cell={c} />
          ))}
        {shots.map((s) => (
          <ShotMark key={s.n} shot={s} fresh={s === last} onPiece={onSunk(s)} />
        ))}
      </Board>
      <Say tone={say[0]}>{say[1]}</Say>
      <Tools>
        <span className="lesson-fleet">
          要找的船 <FleetPreview fleet={FLEET.fleet} />
        </span>
        <Tool onClick={onRestart} disabled={!shots.length}>
          換位置再來
        </Tool>
      </Tools>
    </>
  );
}
