/**
 * 排行榜與獎牌：#/leaderboard、#/medals
 * - 排行榜分成「玩家」和「熱門遊戲」（#/leaderboard/games）兩頁，一次只看一種
 * - 只計算跟真人的對戰；用 Google 登入、打滿 MIN_RANKED_GAMES 場才會上榜
 * - 顯示帳號暱稱，後面接著獎牌：
 *   固定最多顯示 4 面：登入的人可以自己挑，沒挑過就自動顯示最稀有的 4 面；
 *   沒顯示出來的獎牌用 +N 表示
 */
import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SHOWN,
  MIN_RANKED_GAMES,
  medalBook,
  medalById,
  shownMedals,
  SHOWCASE_MAX,
  tierName,
  type BoardScope,
  type MedalId,
  type Popular,
} from '@planehunt/shared';
import type { Account, Backend } from '../net/backend';
import { GoogleButton } from '../components/Account';
import { ListAvatar } from '../components/avatar/Avatar';
import { Medal } from '../components/medal';
import { useToast } from '../components/Toasts';
import { GameFilter } from '../components/GameFilter';
import { PopularGames } from '../components/popular/PopularGames';
import type { LeaderRowView, MyStats } from '../lib/api';
import { ALL_MODES, MODE_NAME } from '../lib/modes';
import { useSocial } from '../lib/social';
import { useTheme } from '../theme/theme';

interface Props {
  /** 新版把排行榜和獎牌分成兩頁；經典版一頁全部顯示 */
  page: 'leaderboard' | 'medals';
  /** 看的是「熱門遊戲」那一頁 */
  games: boolean;
  backend: Backend;
  account: Account | null;
  onSignIn(): Promise<Account | null>;
}

interface Data {
  boards: Record<BoardScope, LeaderRowView[]>;
  me: MyStats;
  popular: Popular;
}

const SCOPES: BoardScope[] = ['all', ...ALL_MODES];

/** 名字後面的獎牌（伺服器已經決定好要顯示哪幾面），點一下看名稱和條件 */
function MedalStrip({ ids, more = 0 }: { ids: MedalId[]; more?: number }) {
  const toast = useToast();
  if (!ids.length && !more) return null;
  return (
    <span className="lb-medals">
      {ids.map((id) => {
        const m = medalById(id)!;
        return (
          <button key={id} type="button" className="medal-btn" onClick={() => toast(`${m.name}（${tierName(m)}）：${m.desc}`, 'info')}>
            <Medal id={id} size={24} />
          </button>
        );
      })}
      {more > 0 && <span className="lb-more">+{more}</span>}
    </span>
  );
}

function when(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

export function LeaderboardPage({ page, games, backend, account, onSignIn }: Props) {
  const { view, editNickname } = useSocial();
  const onePage = useTheme().theme === 'classic';
  const showRank = onePage || page === 'leaderboard';
  const showMedals = page === 'medals' || (onePage && !games);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<BoardScope>('all');

  const load = async () => {
    setError(null);
    try {
      setData(await backend.call<Data>('leaderboard'));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    setData(null);
    setPicking(false);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.uid, account?.guest]);

  const rows = data?.boards[scope] ?? [];
  const me = data?.me;
  const earned = useMemo(() => new Set(Object.keys(me?.medals ?? {})), [me]);
  const book = medalBook(me?.medals);
  const guest = !account || account.guest;

  // ---- 挑選展示的獎牌 ----
  const toast = useToast();
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<MedalId[]>([]);
  const [saving, setSaving] = useState(false);

  const startPicking = () => {
    if (!me) return;
    setPicked(me.showcase ?? shownMedals(me).medals);
    setPicking(true);
  };
  const togglePick = (id: MedalId) => {
    if (picked.includes(id)) setPicked(picked.filter((p) => p !== id));
    else if (picked.length >= SHOWCASE_MAX) toast(`最多展示 ${SHOWCASE_MAX} 面，先點一面已選的取消`, 'info');
    else setPicked([...picked, id]);
  };
  const saveShowcase = async (medals: MedalId[] | null) => {
    setSaving(true);
    try {
      await backend.call('showcase', { medals });
      setPicking(false);
      toast(medals ? '展示的獎牌更新好了' : '改回自動顯示最稀有的獎牌', 'info');
      await load();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="leaderboard">
      {showRank && (
        <>
          <header className="history-head">
            <h1 className="room-title">排行榜</h1>
          </header>
          <nav className="lb-tabs" aria-label="排行榜分頁">
            <a href="#/leaderboard" aria-current={games ? undefined : 'page'}>
              玩家
            </a>
            <a href="#/leaderboard/games" aria-current={games ? 'page' : undefined}>
              熱門遊戲
            </a>
          </nav>
        </>
      )}

      {showRank && games && (error ? <Retry error={error} onRetry={load} /> : data ? <PopularGames popular={data.popular} /> : <p className="loading">讀取熱門遊戲中…</p>)}

      {showRank && !games && (
        <>
          <p className="hint lb-intro">只算跟真人的對戰，跟電腦練習不算。用 Google 登入、跟真人打滿 {MIN_RANKED_GAMES} 場（各玩法合計）就會上榜。</p>

          {guest && (
            <div className="account-card account-card--guest">
              <div>
                <h2>登入 Google 才會上榜</h2>
                <p>排行榜會顯示你自訂的帳號暱稱。訪客打的局，登入後也會一起算進去。</p>
              </div>
              <GoogleButton onSignIn={onSignIn} />
            </div>
          )}

          {!guest && view?.me && (
            <div className="account-name-row">
              <span>帳號暱稱　<strong>{view.me.name}</strong></span>
              <button type="button" className="btn btn--outline btn--small" onClick={editNickname}>修改帳號暱稱</button>
            </div>
          )}

          <GameFilter value={scope} options={SCOPES} onChange={setScope} />

          {error ? (
            <Retry error={error} onRetry={load} />
          ) : !data ? (
            <p className="loading">讀取排行榜中…</p>
          ) : rows.length === 0 ? (
            <p className="history-empty">
              {scope === 'all'
                ? `還沒有人上榜。找朋友打滿 ${MIN_RANKED_GAMES} 場，你就是第一名！`
                : `上榜的人裡還沒有人跟真人玩過${MODE_NAME[scope]}。`}
            </p>
          ) : (
            <ol className="lb-list">
              {rows.map((r) => (
                <li key={r.uid} className={`lb-row${r.me ? ' is-me' : ''}`}>
                  <span className={`lb-rank${r.rank <= 3 ? ` lb-rank--${r.rank}` : ''}`} aria-label={`第 ${r.rank} 名`}>
                    {r.rank}
                  </span>
                  <ListAvatar id={r.uid} photo={r.avatar} />
                  <span className="lb-who">
                    <span className="lb-name">
                      {r.me && view?.me ? view.me.name : r.name}
                      {r.me && <span className="lb-you">你</span>}
                    </span>
                    <MedalStrip ids={r.medals} more={r.more} />
                  </span>
                  <span className="lb-record">
                    {r.wins} 勝 {r.games - r.wins} 敗
                  </span>
                  <span className="lb-rate">
                    {r.rate}
                    <small>%</small>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}

      {showMedals && (
        <section className="medal-book" aria-labelledby="medal-book-title">
          <header className="medal-book-head">
            <h2 id="medal-book-title">獎牌</h2>
            <span className="muted">
              已獲得 {earned.size} / {book.length}
            </span>
          </header>

          {guest ? (
            <p className="hint">登入 Google 後，可以自己挑最多 {SHOWCASE_MAX} 面獎牌，顯示在排行榜的名字後面。</p>
          ) : (
            me &&
            (picking ? (
              <ShowcaseEditor
                name={view?.me?.name ?? me.name ?? '你'}
                picked={picked}
                busy={saving}
                onRemove={(id) => setPicked(picked.filter((p) => p !== id))}
                onSave={() => saveShowcase(picked)}
                onAuto={() => saveShowcase(null)}
                onCancel={() => setPicking(false)}
              />
            ) : (
              <div className="showcase-now">
                <span className="showcase-now-label">排行榜上顯示</span>
                <span className="showcase-now-medals">
                  <span className="lb-name">{view?.me?.name ?? me.name}</span>
                  <MedalStrip ids={shownMedals(me).medals} more={shownMedals(me).more} />
                </span>
                <span className="muted">
                  {me.showcase ? `（自己挑的 ${me.showcase.length} 面）` : `（自動顯示最稀有的 ${DEFAULT_SHOWN} 面）`}
                </span>
                {earned.size > 0 && (
                  <button type="button" className="btn btn--outline btn--small" onClick={startPicking}>
                    選擇展示的獎牌
                  </button>
                )}
              </div>
            ))
          )}

          <ul className="medal-grid">
            {book.map((m) => {
              const got = me?.medals[m.id];
              const order = picked.indexOf(m.id);
              const body = (
                <>
                  {picking && order >= 0 && <span className="medal-card-pick">{order + 1}</span>}
                  <Medal id={m.id} size={56} locked={!got} label={false} />
                  <span className="medal-card-name">{m.name}</span>
                  <span className="medal-card-tier">{tierName(m)}</span>
                  <span className="medal-card-desc">{m.desc}</span>
                  {got && <span className="medal-card-date">{when(got.at)} 獲得</span>}
                </>
              );
              const cls = `medal-card medal-card--t${m.tier}${got ? ' is-earned' : ''}${picking && order >= 0 ? ' is-picked' : ''}`;
              return (
                <li key={m.id}>
                  {picking && got ? (
                    <button type="button" className={cls} aria-pressed={order >= 0} onClick={() => togglePick(m.id)}>
                      {body}
                    </button>
                  ) : (
                    <div className={cls}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </section>
  );
}

function Retry({ error, onRetry }: { error: string; onRetry(): void }) {
  return (
    <div className="history-empty">
      <p>{error}</p>
      <button type="button" className="btn btn--outline" onClick={onRetry}>
        再試一次
      </button>
    </div>
  );
}

/** 挑選展示獎牌時，上方的預覽與按鈕 */
function ShowcaseEditor({
  name,
  picked,
  busy,
  onRemove,
  onSave,
  onAuto,
  onCancel,
}: {
  name: string;
  picked: MedalId[];
  busy: boolean;
  onRemove(id: MedalId): void;
  onSave(): void;
  onAuto(): void;
  onCancel(): void;
}) {
  return (
    <div className="showcase-editor" role="group" aria-label="選擇展示的獎牌">
      <p className="showcase-editor-help">
        點下面拿到的獎牌來加入或取消，最多 {SHOWCASE_MAX} 面，會照你點的順序排在名字後面。也可以一面都不選。
      </p>
      <div className="showcase-preview">
        <span className="lb-name">{name}</span>
        <span className="showcase-slots">
          {Array.from({ length: SHOWCASE_MAX }, (_, i) => {
            const id = picked[i];
            return id ? (
              <button
                key={i}
                type="button"
                className="showcase-slot is-filled"
                aria-label={`取消展示「${medalById(id)!.name}」`}
                onClick={() => onRemove(id)}
              >
                <Medal id={id} size={32} label={false} />
              </button>
            ) : (
              <span key={i} className="showcase-slot" aria-hidden="true" />
            );
          })}
        </span>
        <span className="muted">
          {picked.length} / {SHOWCASE_MAX}
        </span>
      </div>
      <div className="showcase-actions">
        <button type="button" className="btn btn--small" disabled={busy} onClick={onSave}>
          儲存
        </button>
        <button type="button" className="btn btn--outline btn--small" disabled={busy} onClick={onCancel}>
          取消
        </button>
        <button type="button" className="btn btn--quiet btn--small" disabled={busy} onClick={onAuto}>
          改回自動（最稀有的 {DEFAULT_SHOWN} 面）
        </button>
      </div>
    </div>
  );
}
