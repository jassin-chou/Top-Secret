import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  checkerColorOf,
  isParty,
  isRoomExpired,
  maxPlayers,
  opponentOf,
  isTwin,
  pairsRule,
  pairsSummary,
  type GameDoc,
  type GameView,
  type PrivateDoc,
  type Settings,
} from '@planehunt/shared';
import { ShapePreview } from '../components/ShapePreview';
import { ChatWidget } from '../components/chat';
import { RoomSlots } from '../components/room/slots';
import { FleetPreview } from '../components/Fleet';
import type { Backend, ConnectionState } from '../net/backend';
import { copyText, inviteLink, prettyCode, useCoarsePointer } from '../lib/util';
import { NicknameChip, useNickname } from '../components/Nickname';
import { useToast } from '../components/Toasts';
import { ConfirmButton } from '../components/ConfirmButton';
import { Placement } from './Placement';
import { Battle } from './Battle';
import { CodeBattle, CodeSetup } from './CodeGame';
import { ColorBattle, ColorSetup } from './ColorGame';
import { RangeBattle } from './RangeGame';
import { CheckersBattle } from './CheckersGame';
import { GomokuBattle } from './GomokuGame';
import { PairsGame } from './PairsGame';
import { TrioGame, trioGoal } from './TrioGame';
import { DavinciGame, DavinciSetup } from './DavinciGame';
import { MiniPair } from '../components/pairs/PairCard';
import { samplePairs } from '../components/pairs/PairsSetup';
import { TrioCard } from '../components/trio/TrioCard';
import { DvTile } from '../components/davinci/Tile';
import { SeatList } from '../components/room/SeatList';
import { GomokuMini } from '../components/ModeArt';
import { PegRow } from '../components/Pegs';
import { MODE_NAME } from '../lib/modes';
import { startEditRoom } from '../lib/editRoom';
import { InviteFriends } from '../components/Invites';
import { PegColorPicker, preferredPegColor, savePegColor } from '../components/PegColorPicker';

/** 跳棋：別的真人在用的顏色（key → 名字）。電腦用的不算，選了會跟電腦交換。 */
function takenPegColors(game: GameDoc, me: string | null): Record<string, string> {
  const taken: Record<string, string> = {};
  if (game.settings.mode !== 'checkers') return taken;
  for (const id of game.playerIds) {
    if (id === me || game.players[id]?.bot) continue;
    taken[checkerColorOf(game, id).key] = game.players[id]?.name ?? '對手';
  }
  return taken;
}

/** 等人的時候換棋子顏色；開始之後就固定了 */
function WaitingPegColor({ game, uid, act }: { game: GameDoc; uid: string; act: Act }) {
  const mine = checkerColorOf(game, uid);
  const [busy, setBusy] = useState(false);
  return (
    <fieldset className="setting waiting-color">
      <legend>你的棋子顏色</legend>
      <PegColorPicker
        value={mine.key}
        taken={takenPegColors(game, uid)}
        disabled={busy}
        label="你的棋子顏色"
        onPick={async (key) => {
          savePegColor(key);
          if (key === mine.key) return;
          setBusy(true);
          await act('pegColor', { color: key });
          setBusy(false);
        }}
      />
    </fieldset>
  );
}

export type Act = (action: string, body?: object) => Promise<boolean>;

interface RoomProps {
  backend: Backend;
  uid: string;
  code: string;
  navigate(p: string): void;
}

export function Room({ backend, uid, code, navigate }: RoomProps) {
  const toast = useToast();
  const [game, setGame] = useState<GameDoc | null>(null);
  const [me, setMe] = useState<PrivateDoc | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [conn, setConn] = useState<ConnectionState>('online');
  // 斷線超過 2 秒才提示：剛進房間時先顯示快取、馬上又跟伺服器對上，不用嚇人
  const [showOffline, setShowOffline] = useState(false);
  useEffect(() => {
    if (conn !== 'reconnecting') {
      setShowOffline(false);
      return;
    }
    const t = setTimeout(() => setShowOffline(true), 2000);
    return () => clearTimeout(t);
  }, [conn]);

  const applyGame = useCallback((next: GameDoc) => {
    // 動作的回應與即時推播可能先後抵達，只接受較新的狀態
    setGame((prev) => (prev && prev.updatedAt > next.updatedAt ? prev : next));
  }, []);

  // 重新訂閱用：數字一變，下面的 watch 就會整個重來
  const [subKey, setSubKey] = useState(0);
  // 最後一次收到房間更新的時間（給下面的「太久沒消息」檢查用）
  const lastUpdate = useRef(Date.now());

  useEffect(() => {
    lastUpdate.current = Date.now();
    return backend.watch(code, {
      onView: (p) => {
        lastUpdate.current = Date.now();
        if (p.game) applyGame(p.game);
        if (p.me !== undefined) setMe(p.me);
      },
      onFatal: setFatal,
      onConnection: setConn,
    });
  }, [backend, code, applyGame, subKey]);

  // 擺好、開戰、分出勝負時畫面整個換掉：回到最上面，不要停在剛剛捲到的地方
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [game?.status, game?.round]);

  const gameRef = useRef<GameDoc | null>(null);
  gameRef.current = game;

  /**
   * 直接跟伺服器要一次最新狀態。
   * always：一定把即時連線重接（切回前景時）；不然只有發現漏掉更新時才重接。
   */
  const resync = useCallback(
    async (always: boolean) => {
      lastUpdate.current = Date.now();
      let missed = always;
      try {
        const v = await backend.call<GameView>('state', { gameId: code });
        const before = gameRef.current?.updatedAt ?? 0;
        if (v?.game && v.game.updatedAt > before) missed = true;
        if (v?.game) applyGame(v.game);
        if (v?.me !== undefined) setMe(v.me);
      } catch {
        // 拿不到就算了，重接之後會再推
      }
      if (!missed) return;
      await backend.reconnect?.().catch(() => {});
      setSubKey((k) => k + 1);
    },
    [backend, code, applyGame],
  );

  // iOS 切回前景、從上一頁回來、網路恢復時：即時連線常常卡住不更新，主動補一次
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 1500) void resync(true);
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) void resync(true);
    };
    const onOnline = () => void resync(true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('online', onOnline);
    // 保險：畫面開著但太久沒收到任何更新（連線默默卡死），就自己問一次伺服器
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - lastUpdate.current > 25_000) void resync(false);
    }, 5_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('online', onOnline);
      clearInterval(timer);
    };
  }, [resync]);

  // 一直顯示「重新連線中」超過 8 秒：多半是連線卡住了，重接一次
  useEffect(() => {
    if (conn !== 'reconnecting') return;
    const t = setTimeout(() => void resync(true), 8_000);
    return () => clearTimeout(t);
  }, [conn, resync]);

  const act: Act = useCallback(
    async (action, body = {}) => {
      try {
        const v = await backend.call<GameView>(action, { gameId: code, ...body });
        if (v?.game) applyGame(v.game);
        if (v?.me !== undefined) setMe(v.me);
        return true;
      } catch (e) {
        toast((e as Error).message);
        return false;
      }
    },
    [backend, code, applyGame, toast],
  );

  /** 安靜版的 act：失敗不跳提示（例如另一位玩家已經先提醒電腦走了） */
  const quietAct = useCallback(
    async (action: string, body: object = {}) => {
      try {
        const v = await backend.call<GameView>(action, { gameId: code, ...body });
        if (v?.game) applyGame(v.game);
      } catch {
        // ignore
      }
    },
    [backend, code, applyGame],
  );

  const leave = async () => {
    if (game && game.playerIds.includes(uid) && game.status !== 'closed') await act('leave');
    navigate('/');
  };

  const roomLabel = backend.mode === 'practice' ? '跟電腦練習' : `房號 ${code}`;

  if (fatal) {
    return (
      <section className="notice">
        <h1 className="notice-title">{backend.mode === 'practice' ? '找不到這場練習' : `進不了房間 ${prettyCode(code)}`}</h1>
        <p>{fatal}</p>
        <button type="button" className="btn" onClick={() => navigate('/')}>
          回首頁
        </button>
      </section>
    );
  }
  if (!game) return <p className="loading">讀取房間 {prettyCode(code)}…</p>;

  const isPlayer = game.playerIds.includes(uid);
  const reconnecting = showOffline && <p className="conn-warning">連線中斷，正在重新連線…</p>;

  if (!isPlayer) {
    if (game.status === 'waiting') return <JoinPrompt game={game} act={act} />;
    return (
      <section className="notice">
        <h1 className="notice-title">
          {game.status === 'closed' ? '這個房間已經關閉了' : `這個房間已經滿了（${maxPlayers(game.settings)} 位玩家）`}
        </h1>
        <p>請朋友重新開一個房間，再把新的連結傳給你。</p>
        <button type="button" className="btn" onClick={() => navigate('/')}>
          回首頁
        </button>
      </section>
    );
  }

  if (game.status === 'closed') {
    return (
      <section className="notice">
        <h1 className="notice-title">房間已經關閉</h1>
        <p>{game.playerIds.length > 2 ? '大家都離開了' : '雙方都離開了'}，開一個新房間再玩一局吧。</p>
        <button type="button" className="btn" onClick={() => navigate('/')}>
          回首頁
        </button>
      </section>
    );
  }

  if (game.status === 'waiting') {
    return (
      <>
        {reconnecting}
        <Waiting game={game} uid={uid} backend={backend} act={act} navigate={navigate} onLeave={leave} />
      </>
    );
  }

  const chatOn = game.playerIds.length >= 2;
  return (
    <RoomSlots>
      {reconnecting}
      {game.settings.mode === 'trio' ? (
        <TrioGame game={game} me={me} uid={uid} act={act} botAct={quietAct} onLeave={leave} roomLabel={roomLabel} />
      ) : game.settings.mode === 'pairs' ? (
        <PairsGame game={game} me={me} uid={uid} act={act} botAct={quietAct} onLeave={leave} roomLabel={roomLabel} />
      ) : game.settings.mode === 'davinci' ? (
        game.status === 'placing' ? (
          <DavinciSetup game={game} me={me} uid={uid} act={act} botAct={quietAct} onLeave={leave} roomLabel={roomLabel} />
        ) : (
          <DavinciGame game={game} me={me} uid={uid} act={act} botAct={quietAct} onLeave={leave} roomLabel={roomLabel} />
        )
      ) : game.settings.mode === 'gomoku' ? (
        // 五子棋沒有準備階段：兩個人到齊就開始
        <GomokuBattle game={game} me={me} uid={uid} act={act} onLeave={leave} roomLabel={roomLabel} />
      ) : game.settings.mode === 'checkers' ? (
        // 跳棋也沒有準備階段：人到齊就開始
        <CheckersBattle game={game} me={me} uid={uid} act={act} botAct={quietAct} onLeave={leave} roomLabel={roomLabel} />
      ) : game.settings.mode === 'range' ? (
        // 終極密碼沒有準備階段：兩個人到齊就開始
        <RangeBattle game={game} me={me} uid={uid} act={act} onLeave={leave} roomLabel={roomLabel} />
      ) : game.settings.mode === 'color' ? (
        game.status === 'placing' ? (
          <ColorSetup game={game} me={me} uid={uid} act={act} onLeave={leave} roomLabel={roomLabel} />
        ) : (
          <ColorBattle game={game} me={me} uid={uid} act={act} onLeave={leave} roomLabel={roomLabel} />
        )
      ) : game.settings.mode === 'ab' ? (
        game.status === 'placing' ? (
          <CodeSetup game={game} me={me} uid={uid} act={act} onLeave={leave} roomLabel={roomLabel} />
        ) : (
          <CodeBattle game={game} me={me} uid={uid} act={act} onLeave={leave} roomLabel={roomLabel} />
        )
      ) : game.status === 'placing' ? (
        <Placement game={game} me={me} uid={uid} act={act} onLeave={leave} roomLabel={roomLabel} />
      ) : (
        <Battle game={game} me={me} uid={uid} act={act} onLeave={leave} roomLabel={roomLabel} />
      )}
      {chatOn && <ChatWidget game={game} uid={uid} act={act} />}
    </RoomSlots>
  );
}

function Waiting({
  game,
  uid,
  backend,
  act,
  navigate,
  onLeave,
}: {
  game: GameDoc;
  uid: string;
  backend: Backend;
  act: Act;
  navigate(p: string): void;
  onLeave(): void;
}) {
  const toast = useToast();
  const link = inviteLink(game.id);
  const coarse = useCoarsePointer();
  const cap = maxPlayers(game.settings);
  const isHost = game.hostId === uid;

  /** 換遊戲：回到選玩法；調整細項：直接到目前玩法的設定頁 */
  const editSettings = (what: 'game' | 'details') => {
    startEditRoom(game.id);
    navigate(what === 'game' ? '/new' : `/new/${game.settings.mode}`);
  };
  const [lanLink, setLanLink] = useState<string | null>(null);

  // 用 localhost 開的連結，手機點了會連到手機自己；改給一個用區網 IP 的連結
  useEffect(() => {
    const onLocalhost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    if (!onLocalhost || !backend.lanHosts) return;
    backend.lanHosts().then((ips) => {
      if (ips[0]) setLanLink(`${location.protocol}//${ips[0]}:${location.port}${location.pathname}#/r/${game.id}`);
    });
  }, [backend, game.id]);

  const copy = async (text: string, what = '邀請連結') => {
    const ok = await copyText(text);
    toast(ok ? `已複製${what}，貼給朋友就可以了` : `無法自動複製，請手動選取${what}`, ok ? 'info' : 'error');
  };
  // 手機有系統的分享選單：直接選 LINE 的聊天室傳出去，不用複製再貼
  const canShare = coarse && typeof navigator.share === 'function';
  const share = async () => {
    try {
      await navigator.share({ text: `來玩「${MODE_NAME[game.settings.mode]}」！房號 ${prettyCode(game.id)}`, url: link });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') void copy(link);
    }
  };
  const invite = (
    <>
      <div className={`invite${canShare ? ' invite--share' : ''}`}>
        {canShare ? (
          <button type="button" className="btn" onClick={() => void share()}>
            傳給朋友
          </button>
        ) : (
          <input className="invite-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="邀請連結" />
        )}
        <button type="button" className={`btn${canShare ? ' btn--outline' : ''}`} onClick={() => copy(link)}>
          {canShare ? '複製連結' : '複製邀請連結'}
        </button>
      </div>
      {lanLink && (
        <div className="lan-invite">
          <p className="hint">
            上面的連結只有這台電腦能開。同一個 Wi-Fi 的手機或其他電腦，請用這個：
          </p>
          <div className="invite">
            <input className="invite-link" readOnly value={lanLink} onFocus={(e) => e.currentTarget.select()} aria-label="區網邀請連結" />
            <button type="button" className="btn btn--outline" onClick={() => copy(lanLink)}>
              複製手機用連結
            </button>
          </div>
        </div>
      )}
    </>
  );
  return (
    <section className="waiting">
      <p className="waiting-label">房號</p>
      <div className="room-code-row">
        <p className="room-code" aria-label={`房號 ${game.id.split('').join(' ')}`}>
          {prettyCode(game.id)}
        </p>
        <button type="button" className="btn btn--outline btn--small" onClick={() => copy(game.id, '房號')}>
          複製房號
        </button>
      </div>
      {/* 多人房：邀請連結、誰來了、開始，都放在最上面 */}
      {cap > 2 && (
        <>
          {invite}
          <SeatList game={game} uid={uid} act={act} />
        </>
      )}
      {/* 目前玩的遊戲：開房的人在朋友進來前可以直接換 */}
      <section className={`room-rules${isHost ? ' is-editable' : ''}`} aria-label="這間房間的玩法">
        <p className="room-rules-label">這間房間玩的是 {MODE_NAME[game.settings.mode]}</p>
        <RuleSummary settings={game.settings} />
        {isHost && (
          <>
            <div className="room-rules-actions">
              <button type="button" className="btn btn--outline" onClick={() => editSettings('game')}>
                換遊戲
              </button>
              <button type="button" className="btn btn--outline" onClick={() => editSettings('details')}>
                調整細項
              </button>
            </div>
            <p className="hint">開始之前都可以換，房號和邀請連結不變，不用重傳。</p>
          </>
        )}
      </section>
      {cap === 2 && invite}
      {/* 用 Google 登入的人：直接邀請好友，不用傳連結 */}
      <InviteFriends gameId={game.id} inRoom={game.playerIds} navigate={navigate} />
      {game.settings.mode === 'checkers' && <WaitingPegColor game={game} uid={uid} act={act} />}
      {!isParty(game.settings) && (
        <p className="waiting-status">
          <span className="pulse" aria-hidden="true" />
          {cap > 2
            ? `還差 ${cap - game.playerIds.length} 位。把連結傳給朋友，人到齊就會自動開始。`
            : '等朋友加入中。對方打開連結、輸入暱稱就會進來，你不用重新整理。'}
        </p>
      )}
      <ConfirmButton
        className="btn btn--danger"
        label={game.hostId === uid && game.playerIds.length === 1 ? '取消房間' : '離開房間'}
        confirmLabel={game.hostId === uid && game.playerIds.length === 1 ? '確定取消？' : '確定離開？'}
        onConfirm={onLeave}
      />
    </section>
  );
}

function JoinPrompt({ game, act }: { game: GameDoc; act: Act }) {
  const { name: saved, set: saveNickname } = useNickname();
  const [name, setName] = useState(saved);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const host = game.players[game.hostId]?.name ?? '朋友';
  const checkers = game.settings.mode === 'checkers';
  const taken = takenPegColors(game, null);
  const [color, setColor] = useState(() => {
    const pref = preferredPegColor();
    if (pref && !taken[pref]) return pref;
    // 沒選過或撞色：用加入後預設會拿到的那個顏色
    return checkerColorOf({ ...game, playerIds: [...game.playerIds, '_joining'] }, '_joining').key;
  });
  if (isRoomExpired(game, Date.now())) {
    return (
      <div className="join-prompt">
        <h1 className="notice-title">這個邀請已經過期了</h1>
        <p className="muted">房間超過 24 小時沒有動靜就會關閉。請{host}重新開一間房間，再傳新的連結給你。</p>
        <a className="btn" href="#/">
          回首頁
        </a>
      </div>
    );
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = (saved || name).trim();
    if (!n) return toast('先取個暱稱，對手才知道你是誰');
    if (!saved) saveNickname(n);
    setBusy(true);
    if (checkers) savePegColor(color);
    await act('join', checkers ? { name: n, color } : { name: n });
    setBusy(false);
  };
  return (
    <form className="join-prompt" onSubmit={submit}>
      <h1 className="notice-title">
        {host}找你來玩{game.settings.mode === 'plane' ? '尋機頭' : MODE_NAME[game.settings.mode]}
      </h1>
      <RuleSummary settings={game.settings} />
      {checkers && (
        <fieldset className="setting join-color">
          <legend>選你的棋子顏色</legend>
          <PegColorPicker value={color} taken={taken} onPick={setColor} label="選你的棋子顏色" />
        </fieldset>
      )}
      {saved ? (
        <p className="join-as">
          你會用這個暱稱加入 <NicknameChip />
        </p>
      ) : (
        <div className="field">
          <label htmlFor="join-name">先取個暱稱</label>
          <input id="join-name" value={name} maxLength={12} autoFocus onChange={(e) => setName(e.target.value)} />
        </div>
      )}
      <button type="submit" className="btn" disabled={busy}>
        {busy ? '加入中…' : '加入房間'}
      </button>
    </form>
  );
}

export function opponentName(game: GameDoc, uid: string): string {
  const opp = opponentOf(game, uid);
  return (opp && game.players[opp]?.name) || '對手';
}

/** 這個房間的規則：飛機形狀圖或艦隊 + 棋盤大小 */
export function RuleSummary({ settings }: { settings: Settings }) {
  if (settings.mode === 'range') {
    return (
      <div className="rule-summary">
        <span className="range-mini" aria-hidden="true">
          1～{settings.max}
        </span>
        <p>
          <span className="rule-line">終極密碼：系統在 1～{settings.max} 藏一個數字</span>
          <span className="rule-line muted">輪流喊數字、範圍越縮越小，喊中密碼的人輸</span>
        </p>
      </div>
    );
  }
  if (settings.mode === 'trio') {
    return (
      <div className="rule-summary">
        <span className="mini-cards" aria-hidden="true">
          {[7, 7, 7].map((v, i) => (
            <TrioCard key={i} v={v} />
          ))}
        </span>
        <p>
          <span className="rule-line">三重奏：2～6 人，湊三張一樣的</span>
          <span className="rule-line muted">{trioGoal(settings.rule)}，就贏了</span>
        </p>
      </div>
    );
  }
  if (settings.mode === 'pairs') {
    return (
      <div className="rule-summary">
        <span className="mini-cards" aria-hidden="true">
          <MiniPair v={samplePairs(settings, 2)[0]} look={settings} />
          <MiniPair look={settings} />
          <MiniPair v={isTwin(settings) ? samplePairs(settings, 2)[0] + 1 : samplePairs(settings, 2)[1]} look={settings} />
        </span>
        <p>
          <span className="rule-line">對對碰：{pairsSummary(settings)}</span>
          <span className="rule-line muted">{isTwin(settings) ? '2～6 人，翻到一樣的就收下，收最多對的人贏' : `${pairsRule(settings)}，收最多對的人贏`}</span>
        </p>
      </div>
    );
  }
  if (settings.mode === 'davinci') {
    return (
      <div className="rule-summary">
        <span className="mini-cards" aria-hidden="true">
          <DvTile c={0} v={3} />
          <DvTile c={1} v={null} />
          <DvTile c={0} v={settings.joker ? 12 : 9} />
        </span>
        <p>
          <span className="rule-line">達文西密碼：2～4 人，猜別人蓋著的數字</span>
          <span className="rule-line muted">{settings.joker ? '有黑白各一張「－」，' : ''}最後還沒被猜光的人贏</span>
        </p>
      </div>
    );
  }
  if (settings.mode === 'gomoku') {
    return (
      <div className="rule-summary">
        <GomokuMini />
        <p>
          <span className="rule-line">五子棋：{settings.size} 路棋盤</span>
          <span className="rule-line muted">
            {settings.rule === 'exact' ? '標準規則：剛好五顆連成一線才算贏' : '自由規則：五顆以上連成一線就贏'}，先下的人拿黑子
          </span>
        </p>
      </div>
    );
  }
  if (settings.mode === 'checkers') {
    return (
      <div className="rule-summary">
        <span className="range-mini" aria-hidden="true">
          {settings.players} 人
        </span>
        <p>
          <span className="rule-line">
            跳棋：{settings.players} 人對戰，每人 {settings.pieces} 顆棋子
          </span>
          <span className="rule-line muted">
            {settings.superJump ? '可以超級跳（隔著空位跳）' : '一般跳法'}
            {settings.assist === false ? '、自己找跳法（不標落點）' : ''}，先把棋子全部移到對面角落的人贏
          </span>
        </p>
      </div>
    );
  }
  if (settings.mode === 'color') {
    return (
      <div className="rule-summary">
        <PegRow code={null} length={settings.pegs} size="sm" hidden />
        <p>
          <span className="rule-line">
            珠璣妙算：猜 {settings.pegs} 顆珠子的顏色
          </span>
          <span className="rule-line muted">
            {settings.colors} 種顏色，{settings.repeat ? '顏色可以重複' : '顏色不重複'}
          </span>
        </p>
      </div>
    );
  }
  if (settings.mode === 'ab') {
    return (
      <div className="rule-summary">
        <span className="code-tiles code-tiles--sm" aria-hidden="true">
          {Array.from({ length: settings.digits }, (_, i) => (
            <span key={i} className="code-tile is-empty">
              ?
            </span>
          ))}
        </span>
        <p>
          <span className="rule-line">幾A幾B：猜 {settings.digits} 位數密碼</span>
          <span className="rule-line muted">{settings.repeat ? '數字可以重複' : '數字不重複'}，0 可以放第一位</span>
        </p>
      </div>
    );
  }
  if (settings.mode === 'ship') {
    const { size, fleet } = settings;
    return (
      <div className="rule-summary rule-summary--ship">
        <FleetPreview fleet={fleet} />
        <p>
          <span className="rule-line">
            海戰棋：{size}×{size} 方格，每人 {fleet.length} 艘船
          </span>
          <span className="rule-line muted">
            船長 {fleet.join('、')} 格{fleet.length > 1 ? '，船之間要完全分開' : ''}
          </span>
        </p>
      </div>
    );
  }
  const { size, planes, shape } = settings;
  return (
    <div className="rule-summary">
      <ShapePreview shape={shape} className="shape-preview--md" />
      <p>
        <span className="rule-line">
          飛機版：{size}×{size} 方格，每人 {planes} 架「{shape.name}」
        </span>
        <span className="rule-line muted">
          每架 {shape.cells.length} 格{planes > 1 ? '，飛機之間要完全分開' : ''}
        </span>
      </p>
    </div>
  );
}
