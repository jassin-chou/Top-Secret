import { useEffect, useRef } from 'react';
import { NO_DIAGONAL_TOUCH, type GameMode } from '@planehunt/shared';
import { ModeExample } from './Examples';
import { Legend } from './Legend';

const APART = NO_DIAGONAL_TOUCH ? '完全分開：不能重疊、不能貼在一起，斜角也不能碰到' : '分開，不能貼在一起';

const RULES: Record<GameMode, { title: string; steps: string[] }> = {
  plane: {
    title: '飛機版怎麼玩',
    steps: [
      '開房的人決定飛機形狀（也可以自己畫）、格子數量和每人幾架。',
      `雙方各自在方格裡藏好飛機，可以朝上下左右四個方向擺。兩架以上時，飛機之間要${APART}。`,
      '輪流挑對方的一格開火，會知道打中機頭、打中機身，還是沒打中。',
      '機身只是線索，機頭才算數。先找出對方所有機頭的人獲勝。',
    ],
  },
  ab: {
    title: '幾A幾B怎麼玩',
    steps: [
      '開房的人決定幾位數（3 到 5 位），以及數字可不可以重複。',
      '雙方各自設定一組數字密碼，對手看不到。0 也可以放在第一位。',
      '輪流猜對方的密碼。每猜一次會得到「幾A幾B」：A 是數字和位置都對，B 是數字對但位置不對。',
      '先猜中對方密碼的人獲勝（4 位數就是猜到 4A0B）。',
    ],
  },
  range: {
    title: '終極密碼怎麼玩',
    steps: [
      '開房的人決定範圍（例如 1～100）。系統會在範圍裡偷偷藏一個數字，雙方都不知道。',
      '輪流喊一個還在範圍裡的數字。沒喊中的話，範圍會縮小，例如喊 50 而密碼比較小，就變成 1～49。',
      '喊中密碼的人就輸了！範圍只剩密碼一個數字時，輪到的人沒得選，只能喊它。',
      '小技巧：不管喊哪個數字，這一次踩到的機率都一樣；喊得越靠中間，留給對手的範圍越小，對手就越危險。',
    ],
  },
  color: {
    title: '珠璣妙算怎麼玩',
    steps: [
      '開房的人決定幾顆珠子（3 到 5 顆）、幾種顏色（4 到 8 種），以及顏色可不可以重複。',
      '雙方各自藏好一排彩色珠子，對手看不到。',
      '輪流猜對方的顏色。每猜一次會得到黑釘和白釘：黑釘是顏色和位置都對，白釘是顏色對但位置不對。',
      '先猜中對方整排顏色的人獲勝（4 顆就是猜到 4 黑）。',
    ],
  },
  checkers: {
    title: '跳棋怎麼玩',
    steps: [
      '開房的人決定幾個人玩（2 人面對面、3 人各佔一個角落）、每人 10 顆或 6 顆棋子、要不要超級跳，以及要不要「落點提示」。',
      '每個人從自己的角落出發，目標是正對面的角落。輪流走，一次只能動一顆棋子。',
      '走法有兩種：往旁邊的空洞走一步；或跳過旁邊的一顆棋子（誰的都可以）落到正後方的空洞。能跳就可以一路連跳，但走一步和跳不能混在同一回合。',
      '棋子不會被吃掉。可以路過別人的角落，但不能停在那裡。',
      '有落點提示時，點棋子就會標出能走到哪裡；選「自己找跳法」的話不會標，要自己一跳一跳點出落點，跳完按「停在這裡」。',
      '先把棋子全部送進對面角落的人獲勝。如果對面角落被別人的棋子賴著不走，只要角落塞滿了、裡面有你的棋子，也算你贏。',
    ],
  },
  gomoku: {
    title: '五子棋怎麼玩',
    steps: [
      '開房的人選棋盤大小（15 路或 19 路）和規則。兩個人到齊就開始，先下的人拿黑子；再來一局會換人拿黑子。',
      '輪流在棋盤線的交叉點下一顆自己的棋子，下了就不能移動，也不會被吃掉。',
      '先把五顆自己的棋子連成一直線的人獲勝：橫的、直的、斜的都可以。',
      '自由規則：五顆以上連成一線都算贏。標準規則：剛好五顆才算，連成六顆以上（長連）不算。',
      '在手機上要點兩下：第一下先預覽，再點一次（或按「下在…」）才確定，免得手指點歪。',
      '棋盤下滿了還沒人連成五顆，這局算平手，換人拿黑子重新開始。',
    ],
  },
  trio: {
    title: '三重奏怎麼玩',
    steps: [
      '1 到 12 各有三張。每人拿到幾張手牌（自動由小到大排好），其他的蓋在桌上。2 個人玩時不用 11 和 12。',
      '輪到你就一張一張翻：可以翻桌上任何一張，也可以請一個人（包括自己）亮出「最小」或「最大」的那張。',
      '翻出來的數字都一樣才能繼續。翻到不一樣的，牌全部蓋回去、換下一位——記得剛剛看過什麼！',
      '連續翻出三張一樣的就收下這一組，然後換人。',
      '同一個人可以連問：第二次問「最小」，亮的就是第二小的那張。',
      '簡單規則：先收下三組的人贏。進階規則：要收下兩組「有關聯」的，也就是兩個數字加起來是 7 或相差 7，牌的下面有寫。',
      '不管哪種規則，湊齊三張 7 就直接獲勝。',
    ],
  },
  davinci: {
    title: '達文西密碼怎麼玩',
    steps: [
      '黑色和白色的牌各有 0 到 11。開局每人拿 4 張（4 個人玩時拿 3 張），自己決定黑的、白的各要幾張。',
      '每個人的牌由左到右、由小到大排好，別人只看得到顏色。同一個數字，黑的在白的左邊。',
      '輪到你先從牌堆拿一張新牌，再點別人蓋著的一張，猜它是幾。',
      '猜中：那張牌攤開。你可以繼續猜，也可以停手；停手的話，新牌蓋著放進你那一排。',
      '猜錯：新牌要攤開放進你那一排，換下一位。牌堆拿完之後猜錯，就要攤開自己的一張。',
      '牌全部被攤開就出局，最後還有牌蓋著的人獲勝。',
      '「－」牌（可以選要不要加）能放在任何位置，用來騙人；猜它的時候要猜「－」。',
    ],
  },
  ship: {
    title: '海戰棋怎麼玩',
    steps: [
      '開房的人決定艦隊（經典、大艦隊、小艦隊或自訂）和格子數量。',
      `雙方各自擺好艦隊，船只能橫放或直放。船之間要${APART}。`,
      '輪流挑對方的一格開火，會知道打中還是沒打中。一艘船的每一格都被打中時會宣告「擊沉」，並把整艘船標出來。',
      '擊沉的船周圍一定是空的，畫面會自動點上淡淡的小點。先擊沉對方所有船的人獲勝。',
    ],
  },
};

const BOARD_HINT = '對戰時可以在對手的棋盤按右鍵（手機用「標記模式」）點上鉛筆小點，幫自己記住推理。';
const HINTS: Record<GameMode, string | null> = {
  plane: BOARD_HINT,
  ship: BOARD_HINT,
  ab: '對戰時可以用「數字筆記」把確定沒有、確定有的數字標起來，幫自己推理。',
  color: '對戰時可以用「顏色筆記」把確定沒有、確定有的顏色標起來，幫自己推理。',
  checkers: '超級跳：跳過的那顆棋子不一定要在旁邊，只要它前後空出來的格數一樣就能跳，常常一步就飛過半個棋盤。',
  range: '數線上深色那段是密碼還可能在的範圍；範圍越短，下一個喊的人就越危險。',
  trio: '手牌是排好的，所以問「最小」多半是小數字、問「最大」多半是大數字；中間的數字最難問到，通常要靠桌上的牌。',
  davinci: '一張牌夾在 3 和 6 中間，就只可能是 3 到 6。先猜範圍最小的那張，猜錯過的數字會幫你劃掉。',
  gomoku: '紅線就是連成五顆的那一排；兩頭都沒被擋住的四顆（活四）對手擋不完，幾乎就贏了。',
};

/** 「怎麼玩」說明彈窗（原生 dialog：按 Esc 或點外面都能關） */
export function HowToPlay({ mode, onClose }: { mode: GameMode | null; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (mode && !d.open) d.showModal();
    if (!mode && d.open) d.close();
  }, [mode]);

  const rules = RULES[mode ?? 'plane'];
  return (
    <dialog
      ref={ref}
      className="modal modal--howto"
      aria-labelledby="howto-title"
      onClose={onClose}
      onClick={(e) => {
        // 點到內容以外（背景）就關閉
        if (e.target === ref.current) onClose();
      }}
    >
      {mode && (
        <div className="modal-body">
          <header className="modal-head">
            <h2 id="howto-title">{rules.title}</h2>
            <button type="button" className="modal-close" aria-label="關閉說明" onClick={onClose}>
              ×
            </button>
          </header>
          <ol className="howto-steps">
            {rules.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <figure className={`howto-figure howto-figure--${mode}`}>
            <figcaption>示意</figcaption>
            <div className="howto-figure-art">
              <ModeExample mode={mode} />
            </div>
            {(mode === 'plane' || mode === 'ship') && <Legend mode={mode} showPencil={false} />}
          </figure>
          {HINTS[mode] && <p className="hint howto-hint">{HINTS[mode]}</p>}
          <button type="button" className="btn" onClick={onClose}>
            知道了
          </button>
        </div>
      )}
    </dialog>
  );
}
