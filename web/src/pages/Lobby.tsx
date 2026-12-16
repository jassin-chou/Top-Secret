/**
 * 大廳（分步驟）：
 *   1. StartStep   選「開新房間」或「加入朋友的房間」（第一次來會先跳出彈窗取暱稱）
 *   2. ModeStep    選玩法（飛機版 / 海戰棋），旁邊可以看「怎麼玩？」
 *   3. SetupStep   這個玩法的細項設定，開房間或跟電腦練習
 *   2'. JoinStep   輸入房號加入
 */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { CLASSIC_SHAPE, CODE_RE, type BotLevel, type GameMode, type GameView, type Settings } from '@planehunt/shared';
import type { Backend } from '../net/backend';
import { practiceBackend } from '../net/practiceBackend';
import { APP_NAME, APP_NAME_EN } from '../lib/util';
import { NicknameChip, useNickname } from '../components/Nickname';
import { useToast } from '../components/Toasts';
import { editingRoom, stopEditRoom } from '../lib/editRoom';
import { challengeTarget, stopChallenge } from '../lib/social';
import { PlaneExample } from '../components/Examples';
import { HowToPlay } from '../components/HowToPlay';
import { ShapePreview } from '../components/ShapePreview';
import { ShipIcon } from '../components/Fleet';
import { CreateRoom } from './CreateRoom';
import { PegRow } from '../components/Pegs';
import { preferredPegColor } from '../components/PegColorPicker';

interface LobbyProps {
  backend: Backend | null;
  bootError: string | null;
  navigate(path: string): void;
}

export const MODE_NAME: Record<GameMode, string> = {
  plane: '飛機版',
  ship: '海戰棋',
  ab: '幾A幾B',
  range: '終極密碼',
  color: '珠璣妙算',
  checkers: '跳棋',
  gomoku: '五子棋',
};

/** 步驟標題：返回、目前在第幾步 */
function StepHeader({
  steps,
  current,
  back,
  title,
  aside,
  navigate,
}: {
  steps: string[];
  current: number;
  back: string;
  title: string;
  aside?: ReactNode;
  navigate(p: string): void;
}) {
  return (
    <header className="step-head">
      <div className="step-nav">
        <button type="button" className="btn btn--quiet btn--small step-back" onClick={() => navigate(back)}>
          返回
        </button>
        {steps.length > 1 && (
          <ol className="step-trail" aria-label="步驟">
            {steps.map((s, i) => (
              <li key={s} className={i === current ? 'is-current' : i < current ? 'is-done' : ''} aria-current={i === current ? 'step' : undefined}>
                {s}
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="step-title-row">
        <h1 className="step-title">{title}</h1>
        {aside}
      </div>
    </header>
  );
}

/**
 * 後面幾步需要暱稱：沒有的話（例如直接打開網址）就跳出彈窗。
 * 回傳 withName：要用到暱稱的動作包一層，還沒取好就先問。
 */
function useRequireName() {
  const { name, ask } = useNickname();
  useEffect(() => {
    if (!name) ask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const withName = (fn: (name: string) => void) => () => {
    if (name) fn(name);
    else ask();
  };
  return { name, withName };
}

// ---------------------------------------------------------------------------

export function StartStep({ navigate }: LobbyProps) {
  // 回到首頁就不算在改房間、挑戰好友了
  useEffect(() => {
    stopEditRoom();
    stopChallenge();
  }, []);
  const { name, ask } = useNickname();

  // 第一次來：先跳出彈窗取暱稱
  useEffect(() => {
    if (!name) ask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = (path: string) => (name ? navigate(path) : ask(() => navigate(path)));

  return (
    <section className="step step--start">
      <div className="start-hero">
        <div>
          <h1 className="title">
            <span className="title-zh">{APP_NAME}</span>
            <span className="title-stamp" lang="en">
              {APP_NAME_EN}
            </span>
          </h1>
          <p className="lede">藏好你的機密：幾架飛機、一支艦隊、一組數字，或一排彩色珠子。跟朋友輪流猜，看誰先破解對方。</p>
        </div>
        <div className="start-board">
          <PlaneExample />
        </div>
      </div>

      <div className="choice-grid">
        <button type="button" className="choice-card" onClick={() => go('/new')}>
          <span className="choice-art" aria-hidden="true">
            <ShapePreview shape={CLASSIC_SHAPE} decorative />
            <span className="choice-ships">
              <ShipIcon len={3} />
              <ShipIcon len={2} />
            </span>
          </span>
          <span className="choice-title">開新房間</span>
          <span className="choice-desc">選飛機版、海戰棋、幾A幾B、終極密碼或珠璣妙算，邀朋友來玩，也可以先跟電腦練習</span>
        </button>
        <button type="button" className="choice-card" onClick={() => go('/join')}>
          <span className="choice-art choice-art--code" aria-hidden="true">
            ABC
            <br />
            234
          </span>
          <span className="choice-title">加入朋友的房間</span>
          <span className="choice-desc">輸入朋友給你的 6 碼房號</span>
        </button>
      </div>
    </section>
  );
}

/** 首頁卡片上的小跳棋：一個三角形的棋子 */
function CheckersMini() {
  return (
    <svg className="mode-big-ck" viewBox="5 0 42 37" aria-hidden="true">
      {[
        [26, 6],
        [19, 18],
        [33, 18],
        [12, 30],
        [26, 30],
        [40, 30],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="5.2" fill={i === 0 ? 'var(--red)' : 'var(--ink)'} />
      ))}
      <path d="M26 30 Q33 22 40 30" fill="none" stroke="var(--red)" strokeWidth="1.6" strokeDasharray="2.5 2.5" />
    </svg>
  );
}

/** 首頁卡片上的小五子棋：一排黑子連成五顆，旁邊夾著白子 */
export function GomokuMini() {
  const black = [
    [8, 30],
    [16, 23],
    [24, 16],
    [32, 9],
    [40, 2],
  ];
  const white = [
    [16, 9],
    [24, 30],
    [32, 23],
  ];
  return (
    <svg className="mode-big-ck gm-mini" viewBox="0 -4 48 40" aria-hidden="true">
      {[2, 9, 16, 23, 30].map((v) => (
        <g key={v}>
          <line x1="2" y1={v} x2="46" y2={v} stroke="var(--grid-strong)" strokeWidth="0.8" />
          <line x1={v + 6} y1="-2" x2={v + 6} y2="34" stroke="var(--grid-strong)" strokeWidth="0.8" />
        </g>
      ))}
      {white.map(([x, y], i) => (
        <circle key={`w${i}`} cx={x} cy={y} r="3.4" fill="#ffffff" stroke="var(--ink)" strokeWidth="1.2" />
      ))}
      {black.map(([x, y], i) => (
        <circle key={`b${i}`} cx={x} cy={y} r="3.6" fill="var(--ink-deep, #1b2a5e)" />
      ))}
      <line x1="8" y1="30" x2="40" y2="2" stroke="var(--red)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

// ---------------------------------------------------------------------------

/** 從好友頁按「挑戰」來的：選玩法／設定頁上方的提示 */
function ChallengeBanner({ name, navigate }: { name: string; navigate(p: string): void }) {
  return (
    <div className="edit-banner" role="status">
      <p>
        要挑戰 <b>{name}</b>：選好玩法按「開房間」，開好就會自動邀請他。
      </p>
      <button
        type="button"
        className="btn btn--outline btn--small"
        onClick={() => {
          stopChallenge();
          navigate('/friends');
        }}
      >
        不挑戰了
      </button>
    </div>
  );
}

/** 正在幫房間換玩法時，選玩法／設定頁上方的提示 */
function EditBanner({ code, navigate }: { code: string; navigate(p: string): void }) {
  return (
    <div className="edit-banner" role="status">
      <p>
        正在幫房間 <b>{code}</b> 換遊戲或玩法。選好之後按「套用到房間」，朋友打開連結看到的就是新的玩法。
      </p>
      <button
        type="button"
        className="btn btn--outline btn--small"
        onClick={() => {
          stopEditRoom();
          navigate(`/r/${code}`);
        }}
      >
        不改了，回房間
      </button>
    </div>
  );
}

/** 改房間玩法時：設定頁上方直接切換遊戲，不用先按返回 */
const ALL_MODES: GameMode[] = ['plane', 'ship', 'ab', 'range', 'color', 'checkers', 'gomoku'];
function ModeSwitch({ current, navigate }: { current: GameMode; navigate(p: string): void }) {
  return (
    <nav className="mode-switch" aria-label="換遊戲">
      <span className="mode-switch-label">遊戲</span>
      <div className="chips">
        {ALL_MODES.map((m) => (
          <button
            key={m}
            type="button"
            className={`chip-option${m === current ? ' is-on' : ''}`}
            aria-current={m === current ? 'page' : undefined}
            onClick={() => m !== current && navigate(`/new/${m}`)}
          >
            {MODE_NAME[m]}
          </button>
        ))}
      </div>
    </nav>
  );
}

export function ModeStep({ navigate }: LobbyProps) {
  const { name } = useRequireName();
  const [help, setHelp] = useState<GameMode | null>(null);
  const editing = editingRoom();
  const challenge = challengeTarget();

  const modes: Array<{ mode: GameMode; desc: string; art: ReactNode }> = [
    {
      mode: 'plane',
      desc: '藏好飛機，先找出對方所有機頭的人獲勝。可以選飛機形狀，也能自己畫。',
      art: <ShapePreview shape={CLASSIC_SHAPE} decorative />,
    },
    {
      mode: 'ship',
      desc: '擺好艦隊，先擊沉對方所有船的人獲勝。可以選艦隊，也能自己配。',
      art: (
        <span className="mode-big-ships">
          <ShipIcon len={4} />
          <ShipIcon len={3} />
          <ShipIcon len={2} />
        </span>
      ),
    },
    {
      mode: 'ab',
      desc: '各自設一組數字密碼，輪流猜「幾A幾B」，先猜中對方密碼的人獲勝。',
      art: (
        <span className="mode-big-ab">
          <span className="code-tiles code-tiles--sm">
            {['1', 'A', '2', 'B'].map((c, i) => (
              <span key={i} className={`code-tile${i % 2 ? ' is-letter' : ''}`}>
                {c}
              </span>
            ))}
          </span>
        </span>
      ),
    },
    {
      mode: 'range',
      desc: '系統藏一個 1～100 的數字，輪流喊、範圍越縮越小，喊中密碼的人就輸了。',
      art: (
        <span className="mode-big-range">
          <span className="code-tile">35</span>
          <span className="mode-big-range-sep">～</span>
          <span className="code-tile">72</span>
        </span>
      ),
    },
    {
      mode: 'color',
      desc: '各自藏一排彩色珠子，輪流猜顏色和位置，用黑白小釘當提示，先猜中的人獲勝。',
      art: <PegRow code="0425" length={4} label="彩色珠子" />,
    },
    {
      mode: 'checkers',
      desc: '六角星棋盤，2 人或 3 人一起玩。輪流走一步或一路連跳，先把棋子全部移到對面角落的人獲勝。',
      art: <CheckersMini />,
    },
    {
      mode: 'gomoku',
      desc: '兩人輪流在棋盤上下黑白子，先把五顆連成一直線（橫、直、斜都可以）的人獲勝。',
      art: <GomokuMini />,
    },
  ];

  return (
    <section className="step">
      <StepHeader
        steps={['玩法', '設定']}
        current={0}
        back={editing ? `/r/${editing}` : '/'}
        title={editing ? '要換成哪一種？' : name ? `${name}，想玩哪一種？` : '想玩哪一種？'}
        aside={<NicknameChip />}
        navigate={navigate}
      />
      {editing && <EditBanner code={editing} navigate={navigate} />}
      {!editing && challenge && <ChallengeBanner name={challenge.name} navigate={navigate} />}
      <div className="mode-grid">
        {modes.map(({ mode, desc, art }) => (
          <div key={mode} className="mode-option">
            <button type="button" className="mode-big" onClick={() => navigate(`/new/${mode}`)}>
              <span className="mode-big-art" aria-hidden="true">
                {art}
              </span>
              <span className="mode-big-name">{MODE_NAME[mode]}</span>
              <span className="mode-big-desc">{desc}</span>
            </button>
            <button type="button" className="help-btn" onClick={() => setHelp(mode)}>
              <span aria-hidden="true">?</span>
              {MODE_NAME[mode]}怎麼玩
            </button>
          </div>
        ))}
      </div>
      <HowToPlay mode={help} onClose={() => setHelp(null)} />
    </section>
  );
}

// ---------------------------------------------------------------------------

export function SetupStep({ mode, backend, bootError, navigate }: LobbyProps & { mode: GameMode }) {
  const toast = useToast();
  const { withName } = useRequireName();
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState<GameMode | null>(null);
  const editing = editingRoom();
  const challenge = challengeTarget();

  /** 幫已經開好的房間換玩法 */
  const apply = async (settings: Settings) => {
    if (!backend || !editing) return;
    setBusy(true);
    try {
      await backend.call<GameView>('settings', { gameId: editing, settings });
      // 改成跳棋：順便套用設定頁選的棋子顏色（撞色就照預設，不擋）
      const color = preferredPegColor();
      if (settings.mode === 'checkers' && color) await backend.call('pegColor', { gameId: editing, color }).catch(() => {});
      stopEditRoom();
      toast('房間的玩法已經更新了');
      navigate(`/r/${editing}`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const create = async (settings: Settings, name: string) => {
    if (!backend) {
      toast(bootError ? `連不上遊戲伺服器，暫時不能開房間。可以先跟電腦練習。` : '正在連線伺服器，請稍等一下再試');
      return;
    }
    setBusy(true);
    try {
      const v = await backend.call<GameView>('create', { name, settings, color: preferredPegColor() });
      // 從好友頁按「挑戰」來的：開好房間就自動邀請他
      const target = challengeTarget();
      if (target) {
        stopChallenge();
        try {
          await backend.call('invite', { uid: target.uid, gameId: v.game.id });
          toast(`已邀請 ${target.name}，等他加入`, 'info');
        } catch (e) {
          toast(`房間開好了，但邀請 ${target.name} 失敗：${(e as Error).message}`);
        }
      }
      navigate(`/r/${v.game.id}`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // 跟電腦練習完全在瀏覽器裡執行，不需要伺服器
  const practice = async (settings: Settings, level: BotLevel, name: string) => {
    try {
      const v = await practiceBackend().call<GameView>('create', { name, settings, level, color: preferredPegColor() });
      navigate(`/p/${v.game.id}`);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  return (
    <section className="step step--setup">
      <StepHeader
        steps={['玩法', '設定']}
        current={1}
        back="/new"
        title={`${MODE_NAME[mode]}設定`}
        aside={
          <button type="button" className="help-btn" onClick={() => setHelp(mode)}>
            <span aria-hidden="true">?</span>
            怎麼玩
          </button>
        }
        navigate={navigate}
      />
      {editing && <EditBanner code={editing} navigate={navigate} />}
      {editing && <ModeSwitch current={mode} navigate={navigate} />}
      {!editing && challenge && <ChallengeBanner name={challenge.name} navigate={navigate} />}
      {bootError && <p className="conn-warning">連不上遊戲伺服器，暫時只能跟電腦練習。</p>}
      <CreateRoom
        key={mode}
        mode={mode}
        busy={busy}
        applyTo={editing}
        onCreate={(settings) => (editing ? void apply(settings) : withName((n) => void create(settings, n))())}
        onPractice={(settings, level) => withName((n) => void practice(settings, level, n))()}
      />
      <HowToPlay mode={help} onClose={() => setHelp(null)} />
    </section>
  );
}

// ---------------------------------------------------------------------------

export function JoinStep({ backend, bootError, navigate }: LobbyProps) {
  const toast = useToast();
  const { name, withName } = useRequireName();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const join = async (e: FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase().replace(/[\s-]/g, '');
    if (!CODE_RE.test(c)) {
      toast('房號是 6 碼英數字，請再確認一次');
      return;
    }
    if (!backend) {
      toast(bootError ? '連不上遊戲伺服器，暫時不能加入房間' : '正在連線伺服器，請稍等一下再試');
      return;
    }
    if (!name) {
      withName(() => {})();
      return;
    }
    setBusy(true);
    try {
      // 不知道房間玩什麼：先帶著這台裝置記得的棋子顏色，不是跳棋就不會用到
      await backend.call('join', { gameId: c, name, color: preferredPegColor() });
      navigate(`/r/${c}`);
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="step step--join">
      <StepHeader steps={[]} current={0} back="/" title="加入朋友的房間" aside={<NicknameChip />} navigate={navigate} />
      <form className="join-form" onSubmit={join}>
        <div className="field field--big">
          <label htmlFor="room-code">房號</label>
          <input
            id="room-code"
            className="code-input"
            value={code}
            maxLength={7}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="ABC234"
            autoFocus
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn--big" disabled={busy}>
          {busy ? '加入中…' : '加入房間'}
        </button>
      </form>
      <p className="hint">朋友傳的是邀請連結的話，直接打開連結就可以，不用輸入房號。</p>
    </section>
  );
}
