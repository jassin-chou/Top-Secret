/** 新版首頁：玩家卡片、每種遊戲直接點、房號也直接在這裡輸入 */
import type { GameMode } from '@planehunt/shared';
import { GameArt, PlaneArt } from '../../components/GameArt';
import { PlayerCard } from '../../components/shell/PlayerCard';
import { ALL_MODES, MODE_NAME } from '../../lib/modes';
import { useMyStats } from '../../lib/useMyStats';
import { APP_NAME, useMedia } from '../../lib/util';
import type { LobbyProps } from '../Lobby';
import { useJoinRoom } from './useJoinRoom';
import { useStart } from './useStart';

const GOAL: Record<GameMode, string> = {
  plane: '先找到機頭就贏',
  ship: '先擊沉所有船',
  ab: '先猜中對方的密碼',
  range: '喊中密碼的人輸',
  color: '猜顏色和位置',
  checkers: '先走到對面的家',
  gomoku: '先連成五顆',
  trio: '靠記憶湊三張一樣的',
  davinci: '猜出別人的數字',
};

export function FreshStart(props: LobbyProps) {
  const { backend, account, navigate, onSignIn, onSignOut } = props;
  const { go } = useStart(navigate);
  const stats = useMyStats(backend, account?.uid);
  const { code, setCode, busy, join } = useJoinRoom(props);
  const wide = useMedia('(min-width: 900px)');
  const open = (m: GameMode) => go(`/new/${m}`);

  return (
    <section className="fstart">
      <h1 className="sr-only">{APP_NAME}</h1>
      <PlayerCard account={account} stats={stats} onSignIn={onSignIn} onSignOut={onSignOut} />

      <button type="button" className="hero" onClick={() => open('plane')}>
        {wide ? <HeroArt w={480} h={546} cell={74} x={96} y={142} /> : <HeroArt w={358} h={174} cell={40} x={168} y={12} />}
        <span className="hero-text">
          <span className="hero-name">{MODE_NAME.plane}</span>
          <span className="hero-goal">{GOAL.plane}</span>
        </span>
        <span className="hero-go">開始玩</span>
      </button>

      <div className="games">
        {ALL_MODES.filter((m) => m !== 'plane').map((m) => (
          <button key={m} type="button" className="game-tile" onClick={() => open(m)}>
            <span>
              <span className="game-tile-name">{MODE_NAME[m]}</span>
              <span className="game-tile-goal">{GOAL[m]}</span>
            </span>
            <GameArt mode={m} />
          </button>
        ))}
      </div>

      <form className="join-bar" onSubmit={join}>
        <label htmlFor="home-code">房號</label>
        <input
          id="home-code"
          value={code}
          maxLength={7}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="朋友給你的 6 碼"
          onChange={(e) => setCode(e.target.value)}
        />
        <button type="submit" className="btn btn--dark" disabled={busy}>
          {busy ? '加入中…' : '加入'}
        </button>
      </form>
    </section>
  );
}

/**
 * 首頁大卡片的圖：一片格子，飛機停在上面。
 * w × h 是畫框，cell 是一格的大小，(x, y) 是飛機左上角；左上角留空給文字
 */
function HeroArt({ w, h, cell, x, y }: { w: number; h: number; cell: number; x: number; y: number }) {
  const pad = cell * 0.05;
  const size = cell - pad * 2;
  const tile = (cx: number, cy: number, cls: string) => (
    <rect key={`${cx},${cy}`} x={x + cx * cell + pad} y={y + cy * cell + pad} width={size} height={size} rx={cell * 0.26} className={cls} />
  );
  const field = [];
  for (let cy = -Math.ceil(y / cell); y + cy * cell < h; cy++) {
    for (let cx = -Math.ceil(x / cell); x + cx * cell < w; cx++) {
      const underText = w < h ? cy < 0 && cx < 2 : cx < 0;
      if (!underText) field.push(tile(cx, cy, 'hero-tile'));
    }
  }
  // 打過但沒中的兩格
  const misses = w < h ? [[-1, 0], [4, 2]] : [[0, 3], [4, 2]];
  return (
    <svg className="hero-art" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
      {field}
      {misses.map(([cx, cy]) => (
        <g key={`m${cx},${cy}`}>
          {tile(cx, cy, 'hero-miss')}
          <path d={`M${x + (cx + 0.35) * cell} ${y + (cy + 0.35) * cell}l${cell * 0.3} ${cell * 0.3}m0 ${-cell * 0.3}l${-cell * 0.3} ${cell * 0.3}`} className="hero-cross" style={{ strokeWidth: cell * 0.1 }} />
        </g>
      ))}
      <g transform={`translate(${x} ${y}) scale(${cell})`}>
        <PlaneArt body="#ffffff" window="var(--brand)" />
      </g>
    </svg>
  );
}
