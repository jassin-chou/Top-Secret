import type { QuickLineId } from './chat.js';
/** 朝向（飛機：機頭朝哪邊；船：從錨點往哪邊延伸） */
export type Dir = 'up' | 'right' | 'down' | 'left';

/**
 * 棋盤上的一個棋子（飛機或船）：錨點格 + 朝向。
 * 飛機的錨點是機頭；船的錨點是船的一端。
 * 名稱沿用 Plane 是因為最早只有飛機版。
 */
export interface Plane {
  x: number;
  y: number;
  dir: Dir;
}

export type Part = 'head' | 'body';

export interface Cell {
  x: number;
  y: number;
}

export interface PlaneCell extends Cell {
  part: Part;
}

/**
 * 開火結果
 * - 飛機版：head 機頭 / body 機身 / miss 沒打中
 * - 海戰棋：hit 打中 / sunk 打中而且整艘船沉了 / miss 沒打中
 */
export type ShotResult = 'head' | 'body' | 'miss' | 'hit' | 'sunk';

export interface Shot extends Cell {
  r: ShotResult;
  /** 全局序號，用來排序與標示「最新一發」 */
  n: number;
  /** 只有 sunk 才有：沉掉的是艦隊裡第幾艘（對應 settings.fleet 的索引） */
  k?: number;
}

export type GameStatus = 'waiting' | 'placing' | 'playing' | 'finished' | 'closed';

/**
 * 棋子形狀：以錨點為原點 (0,0) 的相對座標（y 向下），代表朝向 up 時的樣子。
 * 飛機版 cells[0] 是機頭；海戰棋的船是一直線。
 */
export interface ShapeDef {
  name: string;
  cells: Cell[];
}

export type GameMode = 'plane' | 'ship' | 'ab' | 'range' | 'color' | 'checkers' | 'gomoku' | 'trio' | 'davinci' | 'pairs';

/** 飛機版：每人 planes 架一樣形狀的飛機，找齊所有機頭獲勝 */
export interface PlaneSettings {
  mode: 'plane';
  /** 棋盤邊長（5 = 5×5） */
  size: number;
  planes: number;
  shape: ShapeDef;
}

/** 海戰棋：每人一支艦隊（fleet = 每艘船的長度），擊沉全部船隻獲勝 */
export interface ShipSettings {
  mode: 'ship';
  size: number;
  fleet: number[];
}

/** 幾A幾B：各自設一組 digits 位數的密碼，先猜中對方的人獲勝 */
export interface AbSettings {
  mode: 'ab';
  /** 密碼位數 */
  digits: number;
  /** 數字可不可以重複 */
  repeat: boolean;
}

/**
 * 珠璣妙算：各自藏一排 pegs 顆彩色珠子（從 colors 種顏色裡挑），先猜中對方的人獲勝。
 * 程式裡把顏色當成數字 0～colors-1，跟幾A幾B 共用同一套計分（A = 黑釘、B = 白釘）。
 */
export interface ColorSettings {
  mode: 'color';
  /** 珠子幾顆 */
  pegs: number;
  /** 有幾種顏色可以選 */
  colors: number;
  /** 顏色可不可以重複 */
  repeat: boolean;
}

/**
 * 終極密碼：系統在 1～max 之間藏一個數字（雙方都不知道），輪流猜，
 * 範圍越縮越小，猜中的人就輸了。
 */
export interface RangeSettings {
  mode: 'range';
  max: number;
}

/**
 * 跳棋：六角星棋盤，2 或 3 個人輪流走，先把棋子全部移到對面角落的人贏。
 */
export interface CheckersSettings {
  mode: 'checkers';
  /** 幾個人玩：2 或 3 */
  players: number;
  /** 每人幾顆棋子：10（標準）或 6（快速） */
  pieces: number;
  /** 超級跳：可以跳過不相鄰的棋子（前後空的距離要一樣） */
  superJump: boolean;
  /** 落點提示：點棋子就標出能走到哪裡；false 是「自己跳」，要一跳一跳自己點 */
  assist: boolean;
}

/**
 * 五子棋：兩人輪流在交叉點下黑白子，先連成五顆的人贏。先下的人拿黑子。
 */
export interface GomokuSettings {
  mode: 'gomoku';
  /** 棋盤幾路：15（標準）或 19（圍棋棋盤） */
  size: number;
  /** free：五顆以上都算贏；exact：剛好五顆才算（長連不算） */
  rule: 'free' | 'exact';
}

/** 五子棋的一手：c 是下在哪一點（y * size + x） */
export interface GomokuStone {
  by: string;
  c: number;
  n: number;
}

/**
 * 三重奏（Trio）：2～6 人。一次翻一張牌，翻出三張一樣的就收下；靠記憶和推理先湊到目標的人贏。
 */
export interface TrioSettings {
  mode: 'trio';
  /** simple：三組，或一組 7；spicy：兩組「有關聯」的（加起來或相差剛好 7），或一組 7 */
  rule: 'simple' | 'spicy';
}

/**
 * 達文西密碼：2～4 人。每人一排由小到大的黑白牌，輪流猜別人蓋著的數字，最後還有牌沒被猜到的人贏。
 */
export interface DavinciSettings {
  mode: 'davinci';
  /** 要不要加黑白各一張「－」（可以放在任何位置的萬用牌） */
  joker: boolean;
}

/** 對對碰的牌庫（內容在 pairsDecks.ts） */
export type PairsFace =
  // 圖案
  | 'fruit' | 'animal' | 'shape' | 'sea' | 'ride' | 'snack' | 'sweet' | 'space' | 'newyear' | 'xmas' | 'sport' | 'music' | 'garden' | 'magic' | 'mix'
  // 牌和符號
  | 'poker' | 'number' | 'mahjong' | 'domino' | 'xiangqi' | 'flag' | 'zhuyin' | 'pattern' | 'kaleido'
  // 題庫：兩張不一樣，但是一對
  | 'idiom' | 'poem' | 'saying' | 'opposite' | 'english' | 'capital' | 'landmark' | 'local' | 'festival' | 'times' | 'hundred' | 'clock' | 'stroop' | 'element' | 'abc' | 'kana';

/** 圖案怎樣算一對：一樣的圖、圖配影子、圖配中文、圖配英文 */
export type PairsMatch = 'same' | 'shadow' | 'name' | 'en';

/**
 * 對對碰：2～6 人。輪流翻兩張牌，一樣就收下再翻一次，收到最多對的人贏。
 */
export interface PairsSettings {
  mode: 'pairs';
  face: PairsFace;
  /** 怎樣算一對；2.6.0 以前的紀錄沒有這一欄，都是一樣的圖 */
  match?: PairsMatch;
  /** 桌上總共幾張 */
  cards: number;
  /** 牌面全部同一個顏色（比較難記） */
  mono: boolean;
  /** 牌背的顏色（PAIRS_BACKS 的 key） */
  back: string;
}

/** 對對碰翻開的一張牌：i 是桌上第幾個位置，v 是牌的編號（見 pairs.ts） */
export interface PairsFlip {
  i: number;
  v: number;
}

/** 對對碰的公開狀態：沒翻開過的牌不在這裡 */
export interface PairsState {
  /** 每個位置的牌還在不在 */
  table: boolean[];
  /** 這一次已經翻開的牌（最多一張，翻第二張就會有結果） */
  open: PairsFlip[];
  /** 翻過的每一次（兩張）；最後一個就是「剛剛那次」，畫面會留著給大家看 */
  turns: Array<{ by: string; open: PairsFlip[]; ok: boolean }>;
  /** 每人收下了哪幾種 */
  won: Record<string, number[]>;
  /** 結束後公開整副牌 */
  final?: number[] | null;
}

/** 三重奏翻開的一張牌 */
export interface TrioReveal {
  /** 'table' 是桌上的牌，不然就是哪位玩家的手牌 */
  from: string;
  /** 桌上的牌：第幾個位置；玩家的手牌：0 是最小、1 是最大 */
  i: number;
  v: number;
}

export interface TrioTurn {
  by: string;
  open: TrioReveal[];
  /** 三張都一樣，收下了 */
  ok: boolean;
}

/** 三重奏的公開狀態：只有張數和翻開過的牌，沒翻開的數字不在這裡 */
export interface TrioState {
  /** 每人手上還有幾張 */
  hands: Record<string, number>;
  /** 桌上每個位置的牌還在不在 */
  table: boolean[];
  /** 這一回合已經翻開的牌 */
  open: TrioReveal[];
  /** 打完的每一回合；最後一個就是「剛剛那回合」，畫面會留著給大家看 */
  turns: TrioTurn[];
  /** 每人收下的三條是哪些數字 */
  won: Record<string, number[]>;
  /** 結束後公開剩下的牌 */
  final?: { hands: Record<string, number[]>; table: Array<number | null> } | null;
}

/** 達文西密碼的一張牌：c 0 黑、1 白；v 是數字（12 代表「－」），還蓋著就是 null */
export interface DvTile {
  /** 這張牌的代號，插進新的牌之後位置會變，代號不變 */
  k: number;
  c: 0 | 1;
  v: number | null;
}

export type DvEvent =
  | { t: 'draw'; by: string; c: 0 | 1; k: number }
  | { t: 'guess'; by: string; to: string; k: number; v: number; ok: boolean }
  /** 把這回合拿的牌插進自己那一排；open：猜錯了，要攤開 */
  | { t: 'place'; by: string; k: number; open: boolean }
  /** 牌堆空了又猜錯：自己攤開一張 */
  | { t: 'open'; by: string; k: number }
  | { t: 'leave'; by: string };

export interface DavinciState {
  rows: Record<string, DvTile[]>;
  /** 牌堆還剩幾張（黑、白） */
  pile: { b: number; w: number };
  /** draw 要先拿牌；guess 猜數字；place 猜錯了、要選新牌攤開在哪；open 猜錯了、要攤開自己的一張 */
  phase: 'draw' | 'guess' | 'place' | 'open';
  /** 這一回合拿的牌（顏色大家都看得到） */
  drawn: { k: number; c: 0 | 1 } | null;
  /** 這一回合猜中幾次了；猜中過才可以停手 */
  hits: number;
  log: DvEvent[];
}

/** 跳棋的一步：path 是走過的洞（起點、每次落點…終點） */
export interface CheckersMove {
  by: string;
  path: number[];
  n: number;
}

/** 有棋盤的玩法（飛機版、海戰棋） */
export type BoardSettings = PlaneSettings | ShipSettings;

/** 各自藏密碼、互猜的玩法（幾A幾B、珠璣妙算） */
export type CodeSettings = AbSettings | ColorSettings;

/** 可以很多人玩、由開房的人按開始的玩法 */
export type PartySettings = TrioSettings | DavinciSettings | PairsSettings;

export type Settings = BoardSettings | CodeSettings | RangeSettings | CheckersSettings | GomokuSettings | PartySettings;

/**
 * 一次猜測（幾A幾B、珠璣妙算、終極密碼共用）
 * - 幾A幾B：g 猜的數字、a 位置和數字都對、b 數字對但位置不對
 * - 珠璣妙算：g 是顏色編號，a 是黑釘（顏色和位置都對）、b 是白釘（顏色對位置不對）
 * - 終極密碼：g 猜的數字；a = 1 代表踩到密碼（輸了）；lo、hi 是猜完之後剩下的範圍
 */
export interface Guess {
  g: string;
  a: number;
  b: number;
  n: number;
  lo?: number;
  hi?: number;
}

export interface PlayerInfo {
  name: string;
  ready: boolean;
  left: boolean;
  wins: number;
  /** 自己上傳的頭貼（代號，見 avatar.ts）；沒有上傳就沒有這個欄位 */
  avatar?: string;
  /** 線上房間裡的電腦玩家：電腦的難度 */
  bot?: 'easy' | 'normal' | 'hard';
}

export interface LastShot extends Cell {
  by: string;
  r: ShotResult;
  n: number;
  k?: number;
}

/** 被擊沉的船（打中的每一格都已公開，所以位置也可以公開） */
export interface SunkPiece extends Plane {
  k: number;
}

/**
 * 公開棋局狀態（Firestore: games/{id}）。雙方都看得到，絕不能放棋子位置。
 * 注意：Firestore 不接受 undefined，選填欄位要嘛不寫、要嘛用 null。
 */
export interface GameDoc {
  id: string;
  status: GameStatus;
  settings: Settings;
  hostId: string;
  playerIds: string[];
  players: Record<string, PlayerInfo>;
  /** 目前輪到誰開火 */
  turn: string | null;
  /** 本局先攻者（下一局換對方先攻） */
  firstTurn: string | null;
  /** shots[uid] = uid 打出去的每一發 */
  shots: Record<string, Shot[]>;
  /** found[uid] = uid 已經解決的目標數（飛機版：找到的機頭；海戰棋：擊沉的船） */
  found: Record<string, number>;
  /** sunk[uid] = uid 擊沉的船（只有海戰棋） */
  sunk: Record<string, SunkPiece[]>;
  winner: string | null;
  endReason: 'cleared' | 'forfeit' | null;
  /** 結束後公開雙方棋子位置 */
  reveal: Record<string, Plane[]> | null;
  /** 幾A幾B：guesses[uid] = uid 猜過的每一次 */
  guesses: Record<string, Guess[]>;
  lastGuess: (Guess & { by: string }) | null;
  /** 幾A幾B、珠璣妙算：結束後公開雙方密碼 */
  codes: Record<string, string> | null;
  /** 終極密碼：目前還可能的範圍（含兩端）；舊房間沒有這個欄位 */
  range?: { lo: number; hi: number } | null;
  /** 終極密碼：結束後公開的密碼 */
  answer?: number | null;
  /** 跳棋：每位玩家坐哪個角落（0～5，0 在畫面下方，順時針） */
  seats?: Record<string, number> | null;
  /** 跳棋：每位玩家的棋子在哪些洞 */
  pegs?: Record<string, number[]> | null;
  /** 跳棋：這局走過的每一步 */
  moves?: CheckersMove[] | null;
  /** 跳棋：每位玩家選的棋子顏色（PEG_PALETTE 的 key）；沒選過的照加入順序給預設色 */
  colors?: Record<string, string> | null;
  /** 五子棋：這局下過的每一手（先下的人＝firstTurn 拿黑子） */
  stones?: GomokuStone[] | null;
  /** 五子棋：連成五顆的那一排（結束時標出來） */
  winLine?: number[] | null;
  /** 五子棋：這間房間棋盤下滿、平手重來過幾次（畫面用來提示「平手」） */
  draws?: number;
  /** 三重奏 */
  trio?: TrioState | null;
  /** 達文西密碼 */
  davinci?: DavinciState | null;
  /** 對對碰 */
  pairs?: PairsState | null;
  rematch: string[];
  round: number;
  seq: number;
  last: LastShot | null;
  /** 聊天（最近 30 則）；舊的房間可能沒有這個欄位 */
  chat?: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

/** 一則聊天：快捷句（line）或自己打的字（text）二選一 */
export interface ChatMessage {
  /** 流水號，越後面越大 */
  n: number;
  by: string;
  line?: QuickLineId;
  text?: string;
  at: number;
}

/** 私密資料（Firestore: games/{id}/private/{uid}），只有本人與後端讀得到 */
export interface PrivateDoc {
  planes: Plane[] | null;
  /** 幾A幾B、珠璣妙算的密碼；終極密碼由系統（HOUSE_ID）保管 */
  secret: string | null;
  /** 三重奏：手牌（由小到大）；達文西密碼：自己那一排（牌的編號，見 davinci.ts）。系統那份是桌上的牌／牌堆（對對碰也在這裡） */
  cards?: Array<number | null>;
  /** 達文西密碼：這回合拿到的牌 */
  drawn?: number | null;
}

/**
 * 不屬於任何玩家、只有後端讀得到的私密資料（終極密碼的數字、三重奏和對對碰桌上的牌、達文西密碼的牌堆）。
 * Firestore 規則只讓 uid 跟文件名稱相同的人讀，這個名字不會是任何人的 uid。
 */
export const HOUSE_ID = '_house';

/** 後端在一次交易中處理的完整資料 */
export interface GameRecord {
  pub: GameDoc;
  priv: Record<string, PrivateDoc>;
}

/** 推給單一玩家看的視角 */
export interface GameView {
  game: GameDoc;
  me: PrivateDoc | null;
}
