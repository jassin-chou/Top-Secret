/**
 * 排行榜與獎牌：#/leaderboard
 * - 只計算跟真人的對戰；用 Google 登入、打滿 MIN_RANKED_GAMES 場才會上榜
 * - 名字是 Gmail 的 @ 前面那段，後面接著獎牌：
 *   登入的人可以自己挑最多 4 面展示；沒挑過就自動顯示最稀有的 3 面
 */
import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SHOWN,
  MEDALS,
  MIN_RANKED_GAMES,
  medalById,
  shownMedals,
  SHOWCASE_MAX,
  TIER_NAME,
  type BoardScope,
  type MedalId,
} from '@planehunt/shared';
import type { Account, Backend } from '../net/backend';
import { GoogleButton } from '../components/Account';
import { Medal } from '../components/Medal';
import { useToast } from '../components/Toasts';
import type { LeaderRowView, MyStats } from '../lib/api';
import { MODE_NAME } from './Lobby';

interface Props {
  backend: Backend;
  account: Account | null;
  onSignIn(): Promise<Account | null>;
}

interface Data {
  boards: Record<BoardScope, LeaderRowView[]>;
  me: MyStats;
}

const SCOPES: BoardScope[] = ['all', 'plane', 'ship', 'ab', 'range', 'color'];

/** 名字後面的獎牌（伺服器已經決定好要顯示哪幾面），點一下看名稱和條件 */
function MedalStrip({ ids, more = 0 }: { ids: MedalId[]; more?: number }) {
  const toast = useToast();
  if (!ids.length && !more) return null;
  return (
    <span className="lb-medals">
      {ids.map((id) => {
        const m = medalById(id)!;
        return (
          <button key={id} type="button" className="medal-btn" onClick={() => toast(`${m.name}（${TIER_NAME[m.tier]}）：${m.desc}`, 'info')}>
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

export function LeaderboardPage({ backend, account, onSignIn }: Props) {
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
  const myRank = data?.boards.all.find((r) => r.me)?.rank;
  const earned = useMemo(() => new Set(Object.keys(me?.medals ?? {})), [me]);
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
      <header className="history-head">
        <h1 className="room-title">排行榜</h1>
        <p className="hint">只算跟真人的對戰，跟電腦練習不算。用 Google 登入、跟真人打滿 {MIN_RANKED_GAMES} 場（所有玩法合計）就會上榜，玩過的玩法也會出現在那個玩法的榜上。</p>
      </header>

      {guest ? (
        <div className="account-card account-card--guest">
          <div>
            <h2>登入 Google 才會上榜</h2>
            <p>排行榜上的名字會用你 Gmail 的 @ 前面那段。訪客打的局，登入後也會一起算進去。</p>
          </div>
          <GoogleButton onSignIn={onSignIn} />
        </div>
      ) : (
        me && (
          <div className="lb-me">
            <p>
              你在排行榜上叫 <strong>{me.name ?? '（讀取中）'}</strong>
            </p>
            <p className="lb-me-record">
              跟真人 {me.games} 場、贏 {me.wins} 場
              {me.games > 0 && `，勝率 ${Math.round((me.wins / me.games) * 100)}%`}
              {me.games >= MIN_RANKED_GAMES
                ? myRank
                  ? `，目前第 ${myRank} 名`
                  : ''
                : `。再打 ${MIN_RANKED_GAMES - me.games} 場就會上榜`}
            </p>
          </div>
        )
      )}

      <div className="history-filters" role="group" aria-label="依玩法看排行">
        {SCOPES.map((s) => (
          <button
            key={s}
            type="button"
            className={`filter-chip${scope === s ? ' is-on' : ''}`}
            aria-pressed={scope === s}
            onClick={() => setScope(s)}
          >
            {s === 'all' ? '全部' : MODE_NAME[s]}
          </button>
        ))}
      </div>

      {error ? (
        <div className="history-empty">
          <p>{error}</p>
          <button type="button" className="btn btn--outline" onClick={load}>
            再試一次
          </button>
        </div>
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
          {rows.map((r, i) => (
            // 不同信箱可能有一樣的前綴（例如 amy@gmail.com、amy@公司網域），用順序當 key
            <li key={i} className={`lb-row${r.me ? ' is-me' : ''}`}>
              <span className={`lb-rank${r.rank <= 3 ? ` lb-rank--${r.rank}` : ''}`} aria-label={`第 ${r.rank} 名`}>
                {r.rank}
              </span>
              <span className="lb-who">
                <span className="lb-name">
                  {r.name}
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

      <section className="medal-book" aria-labelledby="medal-book-title">
        <header className="medal-book-head">
          <h2 id="medal-book-title">獎牌</h2>
          <span className="muted">
            已獲得 {earned.size} / {MEDALS.length}
          </span>
        </header>

        {guest ? (
          <p className="hint">登入 Google 後，可以自己挑最多 {SHOWCASE_MAX} 面獎牌，顯示在排行榜的名字後面。</p>
        ) : (
          me &&
          (picking ? (
            <ShowcaseEditor
              name={me.name ?? '你'}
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
                <span className="lb-name">{me.name}</span>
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
          {MEDALS.map((m) => {
            const got = me?.medals[m.id];
            const order = picked.indexOf(m.id);
            const body = (
              <>
                {picking && order >= 0 && <span className="medal-card-pick">{order + 1}</span>}
                <Medal id={m.id} size={56} locked={!got} label={false} />
                <span className="medal-card-name">{m.name}</span>
                <span className="medal-card-tier">{TIER_NAME[m.tier]}</span>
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
    </section>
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
