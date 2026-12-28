import { useEffect, useMemo, useState } from 'react';
import {
  BOT_LEVELS,
  BOT_LEVEL_NAME,
  DEFAULT_AB,
  DEFAULT_COLOR,
  DEFAULT_CHECKERS,
  CHECKERS_PIECES,
  DEFAULT_GOMOKU,
  GOMOKU_SIZES,
  type GomokuRule,
  DEFAULT_DAVINCI,
  DEFAULT_TRIO,
  ALL_MODES,
  isParty,
  normalizePairsSettings,
  maxPlayers,
  type TrioSettings,
  DEFAULT_RANGE_MAX,
  MAX_COLORS,
  MAX_DIGITS,
  MAX_PEGS,
  MIN_COLORS,
  MIN_DIGITS,
  MIN_PEGS,
  RANGE_MAX_CHOICES,
  codeCombos,
  FLEET_PRESETS,
  MAX_PLANES,
  MAX_SHIPS,
  MAX_SHIP_LEN,
  MAX_SIZE,
  MIN_PLANES,
  MIN_SHIP_LEN,
  MIN_SIZE,
  SHAPE_PRESETS,
  checkFleet,
  checkShape,
  isFeasible,
  maxFeasiblePlanes,
  shapeBounds,
  shapeTooBig,
  shipName,
  type BotLevel,
  type GameMode,
  type Settings,
  type ShapeDef,
} from '@planehunt/shared';
import { ShapePreview } from '../components/ShapePreview';
import { ShapeEditor } from '../components/ShapeEditor';
import { FleetPreview, ShipIcon } from '../components/Fleet';
import { Peg } from '../components/Pegs';
import { SuperJumpHelp } from '../components/SuperJumpHelp';
import { PairsSetup, type PairsChoice } from '../components/pairs/PairsSetup';
import { PegColorPicker, preferredPegColor, savePegColor } from '../components/PegColorPicker';

const SETTINGS_KEY = 'planehunt.lastSettings';

interface Saved {
  mode: GameMode;
  choice: string;
  custom: ShapeDef | null;
  size: number;
  planes: number;
  level: BotLevel;
  fleetChoice: string;
  /** 自訂艦隊：每種長度幾艘（索引 = 長度） */
  counts: number[];
  digits: number;
  repeat: boolean;
  /** 終極密碼：範圍 1～max */
  rangeMax: number;
  /** 珠璣妙算 */
  pegs: number;
  colors: number;
  colorRepeat: boolean;
  /** 跳棋 */
  ckPlayers: number;
  ckPieces: number;
  ckSuper: boolean;
  ckAssist: boolean;
  gmSize: number;
  gmRule: GomokuRule;
  trioRule: TrioSettings['rule'];
  dvJoker: boolean;
  pairs: PairsChoice;
  /** 人數不固定的玩法，練習時幾台電腦 */
  bots: number;
}

const DEFAULT_COUNTS = [0, 0, 1, 2, 1, 1, 0]; // 經典艦隊：2、3、3、4、5

function loadSaved(): Saved {
  const fallback: Saved = {
    mode: 'plane',
    choice: 'classic',
    custom: null,
    size: 10,
    planes: 3,
    level: 'normal',
    fleetChoice: 'classic',
    counts: DEFAULT_COUNTS,
    digits: DEFAULT_AB.digits,
    repeat: DEFAULT_AB.repeat,
    rangeMax: DEFAULT_RANGE_MAX,
    pegs: DEFAULT_COLOR.pegs,
    colors: DEFAULT_COLOR.colors,
    colorRepeat: DEFAULT_COLOR.repeat,
    ckPlayers: DEFAULT_CHECKERS.players,
    ckPieces: DEFAULT_CHECKERS.pieces,
    ckSuper: DEFAULT_CHECKERS.superJump,
    ckAssist: DEFAULT_CHECKERS.assist,
    gmSize: DEFAULT_GOMOKU.size,
    gmRule: DEFAULT_GOMOKU.rule,
    trioRule: DEFAULT_TRIO.rule,
    dvJoker: DEFAULT_DAVINCI.joker,
    pairs: normalizePairsSettings({}),
    bots: 2,
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fallback;
    const s = JSON.parse(raw) as Partial<Saved>;
    const okInt = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
    return {
      mode: ALL_MODES.includes(s.mode as GameMode) ? s.mode! : 'plane',
      choice: s.choice === 'custom' || SHAPE_PRESETS.some((p) => p.id === s.choice) ? s.choice! : 'classic',
      custom: s.custom ? checkShape(s.custom)[0] : null,
      size: okInt(s.size, MIN_SIZE, MAX_SIZE) ? s.size! : 10,
      planes: okInt(s.planes, MIN_PLANES, MAX_PLANES) ? s.planes! : 3,
      level: BOT_LEVELS.includes(s.level as BotLevel) ? s.level! : 'normal',
      fleetChoice: s.fleetChoice === 'custom' || FLEET_PRESETS.some((f) => f.id === s.fleetChoice) ? s.fleetChoice! : 'classic',
      counts:
        Array.isArray(s.counts) && s.counts.length === MAX_SHIP_LEN + 1 && s.counts.every((c) => okInt(c, 0, MAX_SHIPS))
          ? s.counts
          : DEFAULT_COUNTS,
      digits: okInt(s.digits, MIN_DIGITS, MAX_DIGITS) ? s.digits! : DEFAULT_AB.digits,
      repeat: typeof s.repeat === 'boolean' ? s.repeat : DEFAULT_AB.repeat,
      rangeMax: RANGE_MAX_CHOICES.includes(s.rangeMax as number) ? s.rangeMax! : DEFAULT_RANGE_MAX,
      pegs: okInt(s.pegs, MIN_PEGS, MAX_PEGS) ? s.pegs! : DEFAULT_COLOR.pegs,
      colors: okInt(s.colors, MIN_COLORS, MAX_COLORS) ? s.colors! : DEFAULT_COLOR.colors,
      colorRepeat: typeof s.colorRepeat === 'boolean' ? s.colorRepeat : DEFAULT_COLOR.repeat,
      ckPlayers: s.ckPlayers === 3 ? 3 : 2,
      ckPieces: (CHECKERS_PIECES as readonly number[]).includes(s.ckPieces as number) ? s.ckPieces! : DEFAULT_CHECKERS.pieces,
      ckSuper: typeof s.ckSuper === 'boolean' ? s.ckSuper : DEFAULT_CHECKERS.superJump,
      ckAssist: typeof s.ckAssist === 'boolean' ? s.ckAssist : DEFAULT_CHECKERS.assist,
      gmSize: (GOMOKU_SIZES as readonly number[]).includes(s.gmSize as number) ? s.gmSize! : DEFAULT_GOMOKU.size,
      gmRule: s.gmRule === 'exact' ? 'exact' : 'free',
      trioRule: s.trioRule === 'spicy' ? 'spicy' : 'simple',
      dvJoker: s.dvJoker === true,
      pairs: savedPairs(s.pairs),
      bots: okInt(s.bots, 1, 5) ? s.bots! : 2,
    };
  } catch {
    return fallback;
  }
}

/** 上次的對對碰設定；存的東西不認得就用預設 */
function savedPairs(raw: unknown): PairsChoice {
  try {
    return normalizePairsSettings((raw ?? {}) as Record<string, unknown>);
  } catch {
    return normalizePairsSettings({});
  }
}

function countsToFleet(counts: number[]): number[] {
  const fleet: number[] = [];
  for (let len = MAX_SHIP_LEN; len >= MIN_SHIP_LEN; len--) for (let i = 0; i < counts[len]; i++) fleet.push(len);
  return fleet;
}

interface Props {
  mode: GameMode;
  busy: boolean;
  onCreate(settings: Settings): void;
  onPractice(settings: Settings, level: BotLevel, bots: number): void;
  /** 正在幫已經開好的房間改玩法：按鈕改成「套用到房間」，不顯示跟電腦練習 */
  applyTo?: string | null;
}

/**
 * 開房設定細項：飛機形狀或艦隊、格子數量、飛機數量；幾A幾B 是位數與可否重複；
 * 終極密碼是範圍；珠璣妙算是珠子數、顏色數與可否重複
 */
export function CreateRoom({ mode, busy, onCreate, onPractice, applyTo = null }: Props) {
  const saved = useMemo(loadSaved, []);
  const [size, setSize] = useState(saved.size);
  const [level, setLevel] = useState<BotLevel>(saved.level);
  // 飛機版
  const [choice, setChoice] = useState(saved.choice);
  const [custom, setCustom] = useState<ShapeDef | null>(saved.custom);
  const [customError, setCustomError] = useState<string | null>(null);
  const [planes, setPlanes] = useState(saved.planes);
  // 海戰棋
  const [fleetChoice, setFleetChoice] = useState(saved.fleetChoice);
  const [counts, setCounts] = useState<number[]>(saved.counts);
  // 幾A幾B
  const [digits, setDigits] = useState(saved.digits);
  const [repeat, setRepeat] = useState(saved.repeat);
  // 終極密碼
  const [rangeMax, setRangeMax] = useState(saved.rangeMax);
  const [ckPlayers, setCkPlayers] = useState(saved.ckPlayers);
  const [ckPieces, setCkPieces] = useState(saved.ckPieces);
  const [ckSuper, setCkSuper] = useState(saved.ckSuper);
  const [ckAssist, setCkAssist] = useState(saved.ckAssist);
  const [superHelp, setSuperHelp] = useState(false);
  // 五子棋
  const [gmSize, setGmSize] = useState(saved.gmSize);
  const [gmRule, setGmRule] = useState<GomokuRule>(saved.gmRule);
  // 三重奏、達文西密碼、對對碰
  const [trioRule, setTrioRule] = useState(saved.trioRule);
  const [dvJoker, setDvJoker] = useState(saved.dvJoker);
  const [pairs, setPairs] = useState(saved.pairs);
  const [bots, setBots] = useState(saved.bots);
  // 自己的棋子顏色：記在這台裝置上，進房間後自動換成它
  const [pegPref, setPegPref] = useState(() => preferredPegColor() ?? 'ink');
  // 珠璣妙算
  const [pegs, setPegs] = useState(saved.pegs);
  const [colors, setColors] = useState(saved.colors);
  const [colorRepeat, setColorRepeat] = useState(saved.colorRepeat);
  const isBoard = mode === 'plane' || mode === 'ship';

  // ----- 飛機版的計算 -----
  const preset = SHAPE_PRESETS.find((p) => p.id === choice);
  const shape: ShapeDef | null = preset ?? (customError ? null : custom);
  const planeTooBig = shape ? shapeTooBig(shape, size) : false;
  const maxPlanes = useMemo(
    () => (mode === 'plane' && shape && !planeTooBig ? maxFeasiblePlanes(size, shape) : 0),
    [mode, shape, size, planeTooBig],
  );
  const effectivePlanes = Math.min(planes, Math.max(maxPlanes, MIN_PLANES));

  // 換了形狀或棋盤後，如果原本的飛機數放不下，就自動調到放得下的最大值
  useEffect(() => {
    if (mode === 'plane' && maxPlanes >= MIN_PLANES && planes > maxPlanes) setPlanes(maxPlanes);
  }, [mode, maxPlanes, planes]);

  // ----- 海戰棋的計算 -----
  const fleetPreset = FLEET_PRESETS.find((f) => f.id === fleetChoice);
  const fleet = fleetPreset ? fleetPreset.fleet : countsToFleet(counts);
  const fleetError = checkFleet(fleet)[1];
  const fleetKey = fleet.join(',');
  const fleetFits = useMemo(
    () => mode === 'ship' && !fleetError && fleet[0] <= size && isFeasible({ mode: 'ship', size, fleet }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, fleetKey, size, fleetError],
  );
  const fleetCells = fleet.reduce((a, b) => a + b, 0);

  // ----- 狀態文字 -----
  let status: { text: string; error: boolean };
  let settings: Settings | null = null;
  if (mode === 'trio') {
    status = { text: '', error: false };
    settings = { mode: 'trio', rule: trioRule };
  } else if (mode === 'davinci') {
    status = { text: '', error: false };
    settings = { mode: 'davinci', joker: dvJoker };
  } else if (mode === 'pairs') {
    status = { text: '', error: false };
    settings = normalizePairsSettings({ ...pairs });
  } else if (mode === 'gomoku') {
    status = { text: '', error: false };
    settings = { mode: 'gomoku', size: gmSize, rule: gmRule };
  } else if (mode === 'checkers') {
    status = {
      text: `${ckPlayers} 人對戰，每人 ${ckPieces} 顆棋子${ckSuper ? '，可以超級跳' : ''}${ckAssist ? '' : '，自己找跳法'}。${
        ckPlayers === 3 ? '開房後要等兩位朋友都進來才會開始；跟電腦練習會有兩台電腦。' : ''
      }`,
      error: false,
    };
    settings = { mode: 'checkers', players: ckPlayers, pieces: ckPieces, superJump: ckSuper, assist: ckAssist };
  } else if (mode === 'range') {
    status = { text: `系統會在 1～${rangeMax} 之間藏一個數字，雙方輪流喊，喊中的人輸。`, error: false };
    settings = { mode: 'range', max: rangeMax };
  } else if (mode === 'color') {
    if (!colorRepeat && colors < pegs) {
      status = { text: `顏色不能重複時，${pegs} 顆珠子至少要有 ${pegs} 種顏色`, error: true };
    } else {
      const combos = codeCombos({ mode: 'color', pegs, colors, repeat: colorRepeat });
      status = {
        text: `${pegs} 顆珠子、${colors} 種顏色，${colorRepeat ? '顏色可以重複' : '顏色不重複'}，總共有 ${combos.toLocaleString()} 種可能的排法。`,
        error: false,
      };
      settings = { mode: 'color', pegs, colors, repeat: colorRepeat };
    }
  } else if (mode === 'ab') {
    let combos = 1;
    for (let i = 0; i < digits; i++) combos *= repeat ? 10 : 10 - i;
    status = {
      text: `猜 ${digits} 位數，${repeat ? '數字可以重複' : '數字不重複'}，總共有 ${combos.toLocaleString()} 種可能的密碼。`,
      error: false,
    };
    settings = { mode: 'ab', digits, repeat };
  } else if (mode === 'plane') {
    const minSize = shape ? Math.max(MIN_SIZE, shapeBounds(shape.cells).w, shapeBounds(shape.cells).h) : 0;
    if (!shape) status = { text: '自己畫的飛機還沒完成，請照畫布下方的提示修改', error: true };
    else if (planeTooBig) status = { text: `「${shape.name}」至少要 ${minSize}×${minSize} 的棋盤`, error: true };
    else if (maxPlanes < MIN_PLANES) status = { text: '這個棋盤放不下這種飛機，請把格子調大', error: true };
    else {
      status = {
        text: `${size}×${size} 方格，每人 ${effectivePlanes} 架「${shape.name}」（每架 ${shape.cells.length} 格）。這個大小最多放得下 ${maxPlanes} 架。`,
        error: false,
      };
      settings = { mode: 'plane', size, planes: effectivePlanes, shape };
    }
  } else if (fleetError) status = { text: fleetError, error: true };
  else if (fleet[0] > size) status = { text: `${shipName(fleet[0])}（${fleet[0]} 格）放不進 ${size}×${size} 的棋盤`, error: true };
  else if (!fleetFits) status = { text: `${size}×${size} 放不下這支艦隊（船之間要完全分開），請把格子調大或減少船隻`, error: true };
  else {
    status = { text: `${size}×${size} 方格，每人 ${fleet.length} 艘船，共 ${fleetCells} 格。`, error: false };
    settings = { mode: 'ship', size, fleet };
  }

  const canCreate = !!settings && !busy;
  const maxBots = settings && isParty(settings) ? maxPlayers(settings) - 1 : 1;
  const botCount = Math.min(bots, maxBots);

  const remember = () => {
    try {
      const data: Saved = {
        mode,
        choice,
        custom,
        size,
        planes: effectivePlanes,
        level,
        fleetChoice,
        counts,
        digits,
        repeat,
        rangeMax,
        pegs,
        colors,
        colorRepeat,
        ckPlayers,
        ckPieces,
        ckSuper,
        ckAssist,
        gmSize,
        gmRule,
        trioRule,
        dvJoker,
        pairs,
        bots,
      };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  };

  const create = () => {
    if (!settings || busy) return;
    remember();
    onCreate(settings);
  };

  const practice = () => {
    if (!settings || busy) return;
    remember();
    onPractice(settings, level, botCount);
  };

  const setCount = (len: number, delta: number) => {
    const next = [...counts];
    const total = next.reduce((a, b) => a + b, 0);
    if (delta > 0 && total >= MAX_SHIPS) return;
    next[len] = Math.max(0, next[len] + delta);
    setCounts(next);
  };

  const sizes = [];
  for (let s = MIN_SIZE; s <= MAX_SIZE; s++) sizes.push(s);
  const counts1to5 = [];
  for (let n = MIN_PLANES; n <= MAX_PLANES; n++) counts1to5.push(n);
  const sizeDim = (s: number) =>
    mode === 'plane' ? !!shape && shapeTooBig(shape, s) : fleet.length > 0 && (fleet[0] > s || fleetCells > s * s);

  return (
    <div className="create">
      {mode === 'checkers' && (
        <>
          <fieldset className="setting">
            <legend>幾個人玩</legend>
            <div className="chips">
              {[2, 3].map((n) => (
                <label key={n} className={`chip-option${ckPlayers === n ? ' is-on' : ''}`}>
                  <input type="radio" name="ck-players" value={n} checked={ckPlayers === n} onChange={() => setCkPlayers(n)} />
                  {n} 人{n === 2 ? '（面對面）' : '（三個角落）'}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="setting">
            <legend>每人幾顆棋子</legend>
            <div className="chips">
              {[...CHECKERS_PIECES].reverse().map((n) => (
                <label key={n} className={`chip-option${ckPieces === n ? ' is-on' : ''}`}>
                  <input type="radio" name="ck-pieces" value={n} checked={ckPieces === n} onChange={() => setCkPieces(n)} />
                  {n} 顆{n === 10 ? '（經典）' : '（快速，約一半時間）'}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="setting">
            <legend className="setting-legend-row">
              跳法
              <button type="button" className="info-link" onClick={() => setSuperHelp(true)}>
                超級跳是什麼？
              </button>
            </legend>
            <SuperJumpHelp open={superHelp} onClose={() => setSuperHelp(false)} />
            <div className="chips">
              <label className={`chip-option${!ckSuper ? ' is-on' : ''}`}>
                <input type="radio" name="ck-super" checked={!ckSuper} onChange={() => setCkSuper(false)} />
                一般跳（經典）：只能跳過旁邊那顆
              </label>
              <label className={`chip-option${ckSuper ? ' is-on' : ''}`}>
                <input type="radio" name="ck-super" checked={ckSuper} onChange={() => setCkSuper(true)} />
                超級跳：隔著空位也能跳
              </label>
            </div>
          </fieldset>
          <fieldset className="setting">
            <legend>你的棋子顏色</legend>
            <PegColorPicker
              value={pegPref}
              onPick={(k) => {
                setPegPref(k);
                savePegColor(k);
              }}
              label="你的棋子顏色"
            />
          </fieldset>
          <fieldset className="setting">
            <legend>落點提示</legend>
            <div className="chips">
              <label className={`chip-option${ckAssist ? ' is-on' : ''}`}>
                <input type="radio" name="ck-assist" checked={ckAssist} onChange={() => setCkAssist(true)} />
                顯示可以走的位置（輕鬆）
              </label>
              <label className={`chip-option${!ckAssist ? ' is-on' : ''}`}>
                <input type="radio" name="ck-assist" checked={!ckAssist} onChange={() => setCkAssist(false)} />
                自己找跳法（動腦）：一跳一跳自己點
              </label>
            </div>
          </fieldset>
        </>
      )}

      {mode === 'gomoku' && (
        <>
          <fieldset className="setting">
            <legend>棋盤大小</legend>
            <div className="chips">
              {GOMOKU_SIZES.map((n) => (
                <label key={n} className={`chip-option${gmSize === n ? ' is-on' : ''}`}>
                  <input type="radio" name="gm-size" value={n} checked={gmSize === n} onChange={() => setGmSize(n)} />
                  {n} 路{n === 15 ? '（標準）' : '（圍棋棋盤，比較大）'}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="setting">
            <legend>規則</legend>
            <div className="chips">
              <label className={`chip-option${gmRule === 'free' ? ' is-on' : ''}`}>
                <input type="radio" name="gm-rule" checked={gmRule === 'free'} onChange={() => setGmRule('free')} />
                自由：五顆以上連成一線就贏
              </label>
              <label className={`chip-option${gmRule === 'exact' ? ' is-on' : ''}`}>
                <input type="radio" name="gm-rule" checked={gmRule === 'exact'} onChange={() => setGmRule('exact')} />
                標準：剛好五顆才算，六顆以上不算
              </label>
            </div>
          </fieldset>
        </>
      )}

      {mode === 'trio' && (
        <fieldset className="setting">
          <legend>怎樣算贏</legend>
          <div className="chips">
            <label className={`chip-option${trioRule === 'simple' ? ' is-on' : ''}`}>
              <input type="radio" name="trio-rule" checked={trioRule === 'simple'} onChange={() => setTrioRule('simple')} />
              簡單：收下三組，或一組 7
            </label>
            <label className={`chip-option${trioRule === 'spicy' ? ' is-on' : ''}`}>
              <input type="radio" name="trio-rule" checked={trioRule === 'spicy'} onChange={() => setTrioRule('spicy')} />
              進階：收下兩組有關聯的，或一組 7
            </label>
          </div>
        </fieldset>
      )}

      {mode === 'pairs' && <PairsSetup value={pairs} onChange={setPairs} />}

      {mode === 'davinci' && (
        <fieldset className="setting">
          <legend>「－」牌</legend>
          <div className="chips">
            <label className={`chip-option${!dvJoker ? ' is-on' : ''}`}>
              <input type="radio" name="dv-joker" checked={!dvJoker} onChange={() => setDvJoker(false)} />
              不加：只有 0～11
            </label>
            <label className={`chip-option${dvJoker ? ' is-on' : ''}`}>
              <input type="radio" name="dv-joker" checked={dvJoker} onChange={() => setDvJoker(true)} />
              加黑白各一張，可以放在任何位置（比較難）
            </label>
          </div>
        </fieldset>
      )}

      {mode === 'range' && (
        <fieldset className="setting">
          <legend>密碼的範圍</legend>
          <div className="chips">
            {RANGE_MAX_CHOICES.map((m) => (
              <label key={m} className={`chip-option${rangeMax === m ? ' is-on' : ''}`}>
                <input type="radio" name="range-max" value={m} checked={rangeMax === m} onChange={() => setRangeMax(m)} />
                1～{m}
                {m === DEFAULT_RANGE_MAX ? '（經典）' : ''}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {mode === 'color' && (
        <>
          <fieldset className="setting">
            <legend>幾顆珠子</legend>
            <div className="chips">
              {Array.from({ length: MAX_PEGS - MIN_PEGS + 1 }, (_, i) => MIN_PEGS + i).map((n) => (
                <label key={n} className={`chip-option${pegs === n ? ' is-on' : ''}`}>
                  <input type="radio" name="pegs" value={n} checked={pegs === n} onChange={() => setPegs(n)} />
                  {n} 顆{n === DEFAULT_COLOR.pegs ? '（經典）' : ''}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="setting">
            <legend>幾種顏色</legend>
            <div className="chips">
              {Array.from({ length: MAX_COLORS - MIN_COLORS + 1 }, (_, i) => MIN_COLORS + i).map((n) => (
                <label key={n} className={`chip-option chip-option--colors${colors === n ? ' is-on' : ''}`}>
                  <input type="radio" name="colors" value={n} checked={colors === n} onChange={() => setColors(n)} />
                  <span className="chip-pegs" aria-hidden="true">
                    {Array.from({ length: n }, (_, c) => (
                      <Peg key={c} color={c} size="sm" />
                    ))}
                  </span>
                  {n} 色{n === DEFAULT_COLOR.colors ? '（經典）' : ''}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="setting">
            <legend>顏色可以重複嗎</legend>
            <div className="chips">
              <label className={`chip-option${colorRepeat ? ' is-on' : ''}`}>
                <input type="radio" name="color-repeat" checked={colorRepeat} onChange={() => setColorRepeat(true)} />
                可以（經典），例如紅紅藍藍
              </label>
              <label className={`chip-option${!colorRepeat ? ' is-on' : ''}`}>
                <input type="radio" name="color-repeat" checked={!colorRepeat} onChange={() => setColorRepeat(false)} />
                不可以
              </label>
            </div>
          </fieldset>
        </>
      )}

      {mode === 'ab' && (
        <>
          <fieldset className="setting">
            <legend>密碼幾位數</legend>
            <div className="chips">
              {Array.from({ length: MAX_DIGITS - MIN_DIGITS + 1 }, (_, i) => MIN_DIGITS + i).map((d) => (
                <label key={d} className={`chip-option${digits === d ? ' is-on' : ''}`}>
                  <input type="radio" name="digits" value={d} checked={digits === d} onChange={() => setDigits(d)} />
                  {d} 位{d === 4 ? '（經典）' : ''}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="setting">
            <legend>數字可以重複嗎</legend>
            <div className="chips">
              <label className={`chip-option${!repeat ? ' is-on' : ''}`}>
                <input type="radio" name="repeat" checked={!repeat} onChange={() => setRepeat(false)} />
                不可以（經典）
              </label>
              <label className={`chip-option${repeat ? ' is-on' : ''}`}>
                <input type="radio" name="repeat" checked={repeat} onChange={() => setRepeat(true)} />
                可以，例如 1123
              </label>
            </div>
          </fieldset>
        </>
      )}

      {!isBoard ? null : mode === 'plane' ? (
        <fieldset className="setting">
          <legend>飛機形狀</legend>
          <div className="shape-cards">
            {SHAPE_PRESETS.map((p) => (
              <label key={p.id} className={`shape-card${choice === p.id ? ' is-on' : ''}`}>
                <input type="radio" name="shape" value={p.id} checked={choice === p.id} onChange={() => setChoice(p.id)} />
                <ShapePreview shape={p} decorative />
                <span className="shape-name">{p.name}</span>
                <span className="shape-cells">{p.cells.length} 格</span>
              </label>
            ))}
            <label className={`shape-card shape-card--draw${choice === 'custom' ? ' is-on' : ''}`}>
              <input type="radio" name="shape" value="custom" checked={choice === 'custom'} onChange={() => setChoice('custom')} />
              {custom && !customError ? (
                <ShapePreview shape={custom} decorative />
              ) : (
                <svg viewBox="0 0 10 10" className="shape-preview" aria-hidden="true">
                  <path d="M2.5 7.5 L7 3 M6 2 L8 4 M2 8.2 L2.6 6.8 L3.2 7.4 Z" className="pencil-icon" />
                </svg>
              )}
              <span className="shape-name">自己畫</span>
              <span className="shape-cells">{custom && !customError ? `${custom.cells.length} 格` : '畫畫看'}</span>
            </label>
          </div>
          {choice === 'custom' && (
            <ShapeEditor
              initial={custom}
              onChange={(s, err) => {
                setCustom(s);
                setCustomError(err);
              }}
            />
          )}
        </fieldset>
      ) : (
        <fieldset className="setting">
          <legend>艦隊</legend>
          <div className="fleet-cards">
            {FLEET_PRESETS.map((f) => (
              <label key={f.id} className={`fleet-card${fleetChoice === f.id ? ' is-on' : ''}`}>
                <input type="radio" name="fleet" value={f.id} checked={fleetChoice === f.id} onChange={() => setFleetChoice(f.id)} />
                <span className="fleet-card-name">{f.name}</span>
                <FleetPreview fleet={f.fleet} />
                <span className="shape-cells">
                  {f.fleet.length} 艘，{f.note}
                </span>
              </label>
            ))}
            <label className={`fleet-card${fleetChoice === 'custom' ? ' is-on' : ''}`}>
              <input type="radio" name="fleet" value="custom" checked={fleetChoice === 'custom'} onChange={() => setFleetChoice('custom')} />
              <span className="fleet-card-name">自訂艦隊</span>
              {countsToFleet(counts).length ? <FleetPreview fleet={countsToFleet(counts)} /> : <span className="muted">還沒有船</span>}
              <span className="shape-cells">自己決定每種船幾艘</span>
            </label>
          </div>
          {fleetChoice === 'custom' && (
            <div className="fleet-editor">
              {Array.from({ length: MAX_SHIP_LEN }, (_, i) => MAX_SHIP_LEN - i).map((len) => (
                <div key={len} className="fleet-row">
                  <ShipIcon len={len} />
                  <span className="fleet-row-name">
                    {shipName(len)}
                    <span className="muted"> {len} 格</span>
                  </span>
                  <span className="stepper">
                    <button type="button" aria-label={`減少一艘${shipName(len)}`} onClick={() => setCount(len, -1)} disabled={counts[len] === 0}>
                      −
                    </button>
                    <span className="stepper-value" aria-live="polite">
                      {counts[len]}
                    </span>
                    <button type="button" aria-label={`增加一艘${shipName(len)}`} onClick={() => setCount(len, 1)}>
                      +
                    </button>
                  </span>
                </div>
              ))}
              <p className="hint">最多 {MAX_SHIPS} 艘船。</p>
            </div>
          )}
        </fieldset>
      )}

      {isBoard && (
      <fieldset className="setting">
        <legend>格子數量</legend>
        <div className="chips">
          {sizes.map((s) => (
            <label key={s} className={`chip-option${size === s ? ' is-on' : ''}${sizeDim(s) ? ' is-dim' : ''}`}>
              <input type="radio" name="size" value={s} checked={size === s} onChange={() => setSize(s)} />
              {s}×{s}
            </label>
          ))}
        </div>
      </fieldset>
      )}

      {mode === 'plane' && (
        <fieldset className="setting">
          <legend>每人幾架飛機</legend>
          <div className="chips">
            {counts1to5.map((n) => {
              const disabled = n > maxPlanes;
              return (
                <label key={n} className={`chip-option${effectivePlanes === n && !disabled ? ' is-on' : ''}${disabled ? ' is-disabled' : ''}`}>
                  <input
                    type="radio"
                    name="planes"
                    value={n}
                    disabled={disabled}
                    checked={effectivePlanes === n}
                    onChange={() => setPlanes(n)}
                  />
                  {n} 架
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {maxBots > 1 && !applyTo && (
        <fieldset className="setting">
          <legend>跟電腦練習的話，要幾台電腦</legend>
          <div className="chips">
            {Array.from({ length: maxBots }, (_, i) => i + 1).map((n) => (
              <label key={n} className={`chip-option${botCount === n ? ' is-on' : ''}`}>
                <input type="radio" name="bot-count" checked={botCount === n} onChange={() => setBots(n)} />
                {n} 台
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {/* 設定有問題才說明原因；沒問題就不多話，想看規則的人會按「怎麼玩」 */}
      <p className={`create-status${status.error ? ' is-error' : ''}`} role="status">
        {status.error ? status.text : ''}
      </p>
      <div className="create-actions">
        <button type="button" className="btn" onClick={create} disabled={!canCreate}>
          {applyTo ? (busy ? '套用中…' : '套用到房間') : busy ? '開房間中…' : '開房間'}
        </button>
        {!applyTo && (
        <div className="practice">
          <p className="practice-label">還沒有對手？用同樣的設定跟電腦練習</p>
          <div className="practice-row">
            <fieldset className="segmented segmented--small">
              <legend className="sr-only">電腦難度</legend>
              {BOT_LEVELS.map((l) => (
                <label key={l} className={level === l ? 'is-on' : ''}>
                  <input type="radio" name="bot-level" checked={level === l} onChange={() => setLevel(l)} />
                  {BOT_LEVEL_NAME[l]}
                </label>
              ))}
            </fieldset>
            <button type="button" className="btn btn--outline" onClick={practice} disabled={!canCreate}>
              跟電腦練習
            </button>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
