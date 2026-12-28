/**
 * 邀請連結的預覽頁：/i/<房號>
 *
 * LINE、Messenger、Discord 等聊天 App 收到連結時，會派機器人來抓網頁的
 * <meta property="og:..."> 做成預覽卡片（標題、說明、圖片）。機器人不會執行 JavaScript，
 * 也看不到網址 # 後面的部分，所以邀請連結要指到這個由伺服器產生的頁面：
 * 卡片顯示「誰邀請你玩哪一種」，真人打開後立刻轉到 /#/r/<房號> 進房。
 */
import { PAIRS_FACES, isParty, isRoomExpired, maxPlayers, normalizeRoomCode, type GameDoc, type GameMode } from '@planehunt/shared';
import type { GameStore } from '../store/types.js';

export const MODE_TITLE: Record<GameMode, string> = {
  plane: '尋機頭（飛機版）',
  ship: '海戰棋',
  ab: '幾A幾B',
  range: '終極密碼',
  color: '珠璣妙算',
  checkers: '跳棋',
  gomoku: '五子棋',
  trio: '三重奏',
  davinci: '達文西密碼',
  pairs: '對對碰',
};

const MODE_PITCH: Record<GameMode, string> = {
  plane: '藏好飛機、輪流開砲，先找到對方所有機頭的人獲勝',
  ship: '藏好艦隊、輪流開砲，先擊沉對方整支艦隊的人獲勝',
  ab: '設一組數字密碼、輪流猜幾A幾B，先猜中對方密碼的人獲勝',
  range: '系統藏好一個數字，輪流猜、範圍越縮越小，猜中的人就輸了',
  color: '藏一排彩色珠子、輪流猜顏色和位置，先猜中對方的人獲勝',
  checkers: '六角星棋盤，輪流走一步或連跳，先把棋子全部移到對面角落的人獲勝',
  gomoku: '輪流下黑白子，先把五顆棋子連成一直線（橫、直、斜都可以）的人獲勝',
  trio: '一次翻一張牌，靠記憶湊齊三張一樣的，先收下三組的人獲勝',
  davinci: '每人一排黑白數字牌，輪流猜別人蓋著的數字，最後還沒被猜光的人獲勝',
  pairs: '輪流翻開兩張牌，一樣就收下，靠記性收到最多對的人獲勝',
};

const SITE = '絕對機密 Top Secret';

/** 這局的設定，一句話說完 */
export function inviteRules(g: GameDoc): string {
  const s = g.settings;
  if (s.mode === 'checkers') {
    const extra = [s.superJump ? '可以超級跳' : '', s.assist ? '' : '自己找跳法'].filter(Boolean).join('、');
    return `${s.players} 人跳棋，每人 ${s.pieces} 顆棋子${extra ? `（${extra}）` : ''}`;
  }
  if (s.mode === 'trio') return `2～6 人，${s.rule === 'simple' ? '簡單規則' : '進階規則（要湊兩組有關聯的）'}`;
  if (s.mode === 'davinci') return `2～4 人${s.joker ? '，有「－」牌' : ''}`;
  if (s.mode === 'pairs') return `2～6 人，${PAIRS_FACES[s.face].name} ${s.cards} 張${s.mono ? '（單色）' : ''}`;
  if (s.mode === 'gomoku') return `${s.size} 路棋盤，${s.rule === 'exact' ? '標準規則（剛好五顆才算）' : '自由規則（五顆以上都算）'}`;
  if (s.mode === 'range') return `密碼在 1～${s.max} 之間`;
  if (s.mode === 'color') return `${s.pegs} 顆珠子、${s.colors} 種顏色${s.repeat ? '（顏色可以重複）' : ''}`;
  if (s.mode === 'ab') return `${s.digits} 位數密碼${s.repeat ? '（數字可以重複）' : ''}`;
  if (s.mode === 'ship') return `${s.size}×${s.size} 海域，每人 ${s.fleet.length} 艘船`;
  return `${s.size}×${s.size} 空域，每人 ${s.planes} 架「${s.shape.name}」`;
}

export interface InviteCard {
  title: string;
  description: string;
  image: string;
  /** 真人打開後要去的地方 */
  target: string;
}

export function inviteCard(game: GameDoc | null, code: string, siteUrl: string, now: number): InviteCard {
  const target = `${siteUrl}/?openExternalBrowser=1#/r/${code}`;
  if (!game || isRoomExpired(game, now)) {
    return {
      title: `${SITE}｜這個邀請已經失效`,
      description: '房間不存在或已經過期了，請朋友再開一間新的房間給你。',
      image: `${siteUrl}/og/home.png`,
      target,
    };
  }
  const mode = game.settings.mode;
  const host = game.players[game.hostId]?.name?.trim() || '朋友';
  const cap = maxPlayers(game.settings);
  const full = game.playerIds.length >= cap;
  const waitingFor = isParty(game.settings) ? `已經有 ${game.playerIds.length} 位，還可以再加 ${cap - game.playerIds.length} 位` : `還差 ${cap - game.playerIds.length} 位`;
  const seatsLeft = cap > 2 && !full ? `${waitingFor}。` : '';
  return {
    title: `${host} 邀請你玩「${MODE_TITLE[mode]}」｜${SITE}`,
    description: full
      ? `房號 ${code}：這間已經滿了（${cap} 位玩家）。${inviteRules(game)}。`
      : `房號 ${code}：${inviteRules(game)}。${seatsLeft}${MODE_PITCH[mode]}。點開就能加入，不用註冊。`,
    image: `${siteUrl}/og/${mode}.png`,
    target,
  };
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function invitePageHtml(card: InviteCard, pageUrl: string): string {
  const t = esc(card.title);
  const d = esc(card.description);
  const img = esc(card.image);
  const to = esc(card.target);
  return `<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t}</title>
<meta name="description" content="${d}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE)}">
<meta property="og:locale" content="zh_TW">
<meta property="og:url" content="${esc(pageUrl)}">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${img}">
<meta name="theme-color" content="#223f94">
<meta http-equiv="refresh" content="0; url=${to}">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>body{font-family:system-ui,sans-serif;color:#223f94;text-align:center;padding:3rem 1rem}a{color:#cf2338}</style>
</head>
<body>
<p>正在進入房間…</p>
<p><a href="${to}">沒有自動跳轉的話，請點這裡</a></p>
<script>location.replace(${JSON.stringify(card.target).replace(/</g, '\\u003c')});</script>
</body>
</html>
`;
}

/** 處理 GET /i/<房號>（Vercel 路由轉成 /api?action=invite&code=...） */
export async function renderInvite(store: GameStore, rawCode: string, siteUrl: string, now = Date.now()): Promise<string> {
  let code = '';
  try {
    code = normalizeRoomCode(rawCode);
  } catch {
    code = '';
  }
  let game: GameDoc | null = null;
  if (code) {
    try {
      game = (await store.get(code))?.pub ?? null;
    } catch (e) {
      console.error('[invite] 讀取房間失敗', e);
    }
  }
  const card = inviteCard(game, code, siteUrl, now);
  return invitePageHtml(card, `${siteUrl}/i/${code}`);
}
