/**
 * 大廳（分步驟）：
 *   1. StartStep   首頁（在 start/ 資料夾）
 *   2. ModeStep    選玩法（飛機版 / 海戰棋），旁邊可以看「怎麼玩？」
 *   3. SetupStep   這個玩法的細項設定，開房間或跟電腦練習
 *   2'. JoinStep   輸入房號加入
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { BotLevel, GameMode, GameView, Settings } from '@planehunt/shared';
import type { Account, Backend } from '../net/backend';
import { practiceBackend } from '../net/practiceBackend';
import { HowToPlay } from '../components/HowToPlay';
import { ModeArt } from '../components/ModeArt';
import { NicknameChip, useNickname } from '../components/Nickname';
import { preferredPegColor } from '../components/PegColorPicker';
import { useToast } from '../components/Toasts';
import { editingRoom, stopEditRoom } from '../lib/editRoom';
import { ALL_MODES, MODE_GOAL, MODE_NAME } from '../lib/modes';
import { challengeTarget, stopChallenge } from '../lib/social';
import { useTheme } from '../theme/theme';
import { CreateRoom } from './CreateRoom';
import { useJoinRoom } from './start/useJoinRoom';

export interface LobbyProps {
  backend: Backend | null;
  bootError: string | null;
  navigate(path: string): void;
  account: Account | null;
  onSignIn(): Promise<Account | null>;
  onSignOut(): Promise<void>;
}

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

const MODE_DESC: Record<GameMode, string> = {
  plane: '藏好飛機，先找出對方所有機頭的人獲勝。可以選飛機形狀，也能自己畫。',
  ship: '擺好艦隊，先擊沉對方所有船的人獲勝。可以選艦隊，也能自己配。',
  ab: '各自設一組數字密碼，輪流猜「幾A幾B」，先猜中對方密碼的人獲勝。',
  range: '系統藏一個 1～100 的數字，輪流喊、範圍越縮越小，喊中密碼的人就輸了。',
  color: '各自藏一排彩色珠子，輪流猜顏色和位置，用黑白小釘當提示，先猜中的人獲勝。',
  checkers: '六角星棋盤，2 人或 3 人一起玩。輪流走一步或一路連跳，先把棋子全部移到對面角落的人獲勝。',
  gomoku: '兩人輪流在棋盤上下黑白子，先把五顆連成一直線（橫、直、斜都可以）的人獲勝。',
  trio: '2～6 人。一次翻一張牌，靠記憶湊齊三張一樣的，先收下三組的人獲勝。',
  davinci: '2～4 人。每人一排黑白數字牌，輪流猜別人蓋著的數字，最後還沒被猜光的人獲勝。',
  pairs: '2～6 人。輪流翻兩張牌，是一對就收下，靠記性收到最多對的人獲勝。有圖案、麻將、國旗、成語、唐詩等四十種牌庫。',
};

export function ModeStep({ navigate }: LobbyProps) {
  const { name } = useRequireName();
  const [help, setHelp] = useState<GameMode | null>(null);
  const editing = editingRoom();
  const challenge = challengeTarget();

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
        {ALL_MODES.map((mode) => (
          <div key={mode} className="mode-option">
            <button type="button" className="mode-big" onClick={() => navigate(`/new/${mode}`)}>
              <span className="mode-big-art" aria-hidden="true">
                <ModeArt mode={mode} />
              </span>
              <span className="mode-big-name">{MODE_NAME[mode]}</span>
              <span className="mode-big-desc">{MODE_DESC[mode]}</span>
              <span className="mode-big-goal">{MODE_GOAL[mode]}</span>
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
  const { theme } = useTheme();
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState<GameMode | null>(null);
  const editing = editingRoom();
  const challenge = challengeTarget();
  // 新版首頁直接選遊戲：返回就回首頁，不用多經過選玩法那一頁
  const fromHome = theme === 'fresh' && !editing && !challenge;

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
  const practice = async (settings: Settings, level: BotLevel, bots: number, name: string) => {
    try {
      const v = await practiceBackend().call<GameView>('create', { name, settings, level, bots, color: preferredPegColor() });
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
        back={fromHome ? '/' : '/new'}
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
        onPractice={(settings, level, bots) => withName((n) => void practice(settings, level, bots, n))()}
      />
      <HowToPlay mode={help} onClose={() => setHelp(null)} />
    </section>
  );
}

// ---------------------------------------------------------------------------

export function JoinStep({ backend, bootError, navigate }: LobbyProps) {
  const { code, setCode, busy, join } = useJoinRoom({ backend, bootError, navigate });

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
