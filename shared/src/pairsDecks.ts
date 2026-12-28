/**
 * 對對碰的牌庫。
 *
 * - 圖案（pic）：兩張一樣的圖。因為有名字和英文，也能改成圖配影子、圖配中文、圖配英文
 * - 牌和符號（set）：撲克牌、數字、麻將…
 * - 題庫（quiz）：兩張不一樣，但是一對（成語的前半和後半、國家和首都…）
 *
 * 寫法：「題目=答案」用空白隔開；「|」是牌上可以換行的地方，「_」是空格。
 * 每種牌庫的題目不能重複、答案也不能重複，而且一題只能有一個對得上的答案（shared/test/pairs.test.ts 會檢查前兩項）。
 * 新的圖案要在 web/src/components/pairs/decks/ 照一樣的順序畫出來。
 */
import type { PairsFace, PairsMatch } from './types.js';

export type PairsGroup = 'pic' | 'set' | 'quiz';

export interface PairsDeck {
  name: string;
  group: PairsGroup;
  /** 圖案的名字；題庫的話是題目 */
  kinds: string[];
  /** 英文名字：有的話可以選「圖配英文」 */
  en?: string[];
  /** 題庫：另一張牌上的答案 */
  answers?: string[];
  /** 牌上直接寫字，不是畫圖（題庫的答案一定是字） */
  text?: boolean;
  /** 不能選單色：沒有顏色就分不出來 */
  color?: boolean;
  /** 可以選哪幾種配法（不寫就是只有一種） */
  matches?: PairsMatch[];
  /** 影子跟別人太像的圖案：圖配影子時不用 */
  noShadow?: number[];
  /** 畫圖的那張不能直接說出是什麼，不然就等於講答案 */
  hidden?: string;
  /** 收下一對時，兩張中間接什麼 */
  join?: string;
  /** 題庫：一句話說怎樣算一對 */
  rule?: string;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const words = (s: string) => s.split(/\s+/).filter(Boolean).map((w) => w.replaceAll('_', ' '));
const split = (s: string) => {
  const both = words(s).map((w) => w.split('='));
  return [both.map((p) => p[0]), both.map((p) => p[1])] as const;
};

const PIC_MATCHES: PairsMatch[] = ['same', 'shadow', 'name', 'en'];

/** alike：影子跟別人太像的圖案，圖配影子時不用 */
function pic(name: string, list: string, alike = ''): PairsDeck {
  const [kinds, en] = split(list);
  return { name, group: 'pic', kinds, en, matches: PIC_MATCHES, noShadow: words(alike).map((w) => kinds.indexOf(w)) };
}

/** list：「題目=答案」的清單，或是算好的兩排 */
function quiz(name: string, rule: string, list: string | [string[], string[]], more: Partial<PairsDeck> = {}): PairsDeck {
  const [kinds, answers] = typeof list === 'string' ? split(list) : list;
  return { name, group: 'quiz', kinds, answers, text: true, color: true, join: '：', rule, ...more };
}

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** 一個圖案一種；順序跟畫圖的檔案一樣 */
const PICS = {
  fruit: pic(
    '蔬果',
    `蘋果=apple 香蕉=banana 櫻桃=cherry 葡萄=grapes 草莓=straw|berry 西瓜=water|melon 柳橙=orange 梨子=pear 檸檬=lemon
    鳳梨=pine|apple 水蜜桃=peach 奇異果=kiwi 藍莓=blue|berry 紅蘿蔔=carrot 玉米=corn 蘑菇=mush|room 茄子=egg|plant 酪梨=avo|cado`,
    '奇異果',
  ),
  animal: pic(
    '動物',
    `兔子=rabbit 貓咪=cat 小熊=bear 小狗=dog 小豬=pig 小雞=chick 青蛙=frog 無尾熊=koala 熊貓=panda
    狐狸=fox 獅子=lion 猴子=monkey 老鼠=mouse 大象=ele|phant 企鵝=penguin 貓頭鷹=owl 乳牛=cow 老虎=tiger`,
    '熊貓 老虎',
  ),
  shape: pic(
    '形狀',
    `圓形=circle 正方形=square 三角形=tri|angle 星星=star 愛心=heart 菱形=diamond 月亮=moon 十字=cross 六角形=hexagon
    水滴=drop 花朵=flower 閃電=bolt 雲朵=cloud 圓環=ring 箭頭=arrow 葉子=leaf 太陽=sun 雨傘=um|brella`,
  ),
  sea: pic(
    '海洋',
    `小丑魚=clown|fish 章魚=octopus 螃蟹=crab 鯨魚=whale 海龜=turtle 海星=star|fish 水母=jelly|fish 鯊魚=shark 海馬=sea|horse
    蝦子=shrimp 貝殼=shell 河豚=puffer 魟魚=sting|ray 海豚=dolphin 珊瑚=coral 海膽=urchin 烏賊=squid 海螺=conch`,
  ),
  ride: pic(
    '交通',
    `汽車=car 公車=bus 火車=train 飛機=plane 直升機=heli|copter 腳踏車=bicycle 機車=scooter 卡車=truck 帆船=sail|boat
    輪船=ship 潛水艇=sub|marine 熱氣球=bal|loon 消防車=fire_truck 救護車=ambu|lance 挖土機=digger 牽引機=tractor 纜車=cable_car 滑板=skate|board`,
  ),
  snack: pic(
    '臺灣小吃',
    `珍珠奶茶=bubble_tea 小籠包=soup_bun 刈包=gua_bao 滷肉飯=pork_rice 雞排=chicken_cutlet 臭豆腐=stinky_tofu 芒果冰=mango_ice 糖葫蘆=candied_fruit 車輪餅=wheel_cake
    豆花=tofu_pudding 粽子=zongzi 飯糰=rice_ball 香腸=sausage 茶葉蛋=tea_egg 牛肉麵=beef_noodles 蔥油餅=scal|lion_pancake 鳳梨酥=pine|apple_cake 蚵仔煎=oyster_omelet`,
    '飯糰',
  ),
  sweet: pic(
    '甜點',
    `冰淇淋=ice_cream 甜甜圈=donut 杯子蛋糕=cup|cake 馬卡龍=macaron 布丁=pudding 生日蛋糕=birth|day_cake 餅乾=cookie 棒棒糖=lolli|pop 糖果=candy
    巧克力=choco|late 鬆餅=pan|cakes 可頌=crois|sant 冰棒=pop|sicle 蛋糕捲=Swiss_roll 銅鑼燒=dora|yaki 三色丸子=dango 蘋果派=pie 泡芙=cream_puff`,
    '馬卡龍',
  ),
  space: pic(
    '太空',
    `火箭=rocket 地球=Earth 土星=Saturn 木星=Jupiter 火星=Mars 幽浮=UFO 太空人=astro|naut 人造衛星=satel|lite 望遠鏡=tele|scope
    彗星=comet 銀河=galaxy 黑洞=black_hole 太空站=space_station 月球車=rover 隕石=meteor 北斗七星=Big_Dipper 日食=eclipse 外星人=alien`,
    '木星 火星',
  ),
  newyear: pic(
    '過年',
    `紅包=red_envelope 鞭炮=fire|crackers 春聯=spring_couplet 燈籠=lantern 橘子=man|darin 年糕=rice_cake 舞獅=lion_dance 元寶=ingot 福字=lucky_sign
    煙火=fire|works 骰子=dice 發糕=steamed_cake 瓜子=melon_seeds 梅花=plum_flower 銅錢=old_coin 水餃=dump|ling 天燈=sky_lantern 中國結=lucky_knot`,
  ),
  xmas: pic(
    '聖誕節',
    `聖誕樹=Xmas_tree 聖誕襪=stock|ing 雪人=snowman 麋鹿=rein|deer 鈴鐺=bell 禮物=gift 拐杖糖=candy_cane 薑餅人=ginger|bread 雪花=snow|flake
    花圈=wreath 蠟燭=candle 聖誕帽=Santa_hat 雪橇=sleigh 熱可可=cocoa 手套=mitten 圍巾=scarf 雪花球=snow_globe 彩球=orna|ment`,
  ),
  sport: pic(
    '運動',
    `籃球=basket|ball 足球=soccer 棒球=base|ball 網球拍=racket 羽毛球=shuttle|cock 桌球拍=paddle 保齡球=bowling 高爾夫球=golf 橄欖球=rugby
    獎盃=trophy 金牌=medal 哨子=whistle 啞鈴=dumb|bell 飛鏢=darts 溜冰鞋=skates 拳擊手套=boxing_glove 蛙鏡=goggles 滑雪板=skis`,
    '足球 棒球',
  ),
  music: pic(
    '樂器',
    `吉他=guitar 鋼琴=piano 鼓=drum 小提琴=violin 小號=trumpet 薩克斯風=saxo|phone 木琴=xylo|phone 沙鈴=maracas 口琴=har|monica
    直笛=re|corder 豎琴=harp 手風琴=accor|dion 鈴鼓=tam|bourine 麥克風=micro|phone 音符=note 鑼=gong 耳機=head|phones 唱片=record`,
    '唱片',
  ),
  garden: pic(
    '花園',
    `瓢蟲=ladybug 蝴蝶=butter|fly 蜜蜂=bee 蝸牛=snail 蜻蜓=dragon|fly 毛毛蟲=cater|pillar 甲蟲=beetle 蜘蛛=spider 向日葵=sun|flower
    鬱金香=tulip 玫瑰=rose 仙人掌=cactus 幸運草=clover 楓葉=maple_leaf 松果=pine|cone 櫻花=cherry_blossom 澆水壺=water|ing_can 盆栽=potted_plant`,
  ),
  magic: pic(
    '寶物',
    `寶石=gem 皇冠=crown 鑰匙=key 寶箱=trea|sure_chest 寶劍=sword 盾牌=shield 魔杖=wand 藥水=potion 藏寶圖=map
    指南針=compass 卷軸=scroll 水晶球=crystal_ball 城堡=castle 沙漏=hour|glass 魔法書=spell_book 神燈=magic_lamp 羽毛筆=quill 巫師帽=wizard_hat`,
  ),
} satisfies Partial<Record<PairsFace, PairsDeck>>;

/** 「大雜燴」由哪些牌庫組成：編號照這個順序接下去 */
export const MIX_OF = Object.keys(PICS) as Array<keyof typeof PICS>;
const picked = Object.values(PICS) as PairsDeck[];
const mixed = picked.flatMap((d) => d.kinds);
/** 全部混在一起時，影子跟別人太像的（大多是圓的） */
const MIX_ALIKE = words('六角形 柳橙 奇異果 熊貓 企鵝 老虎 貝殼 救護車 車輪餅 飯糰 蔥油餅 馬卡龍 銅鑼燒 三色丸子 蘋果派 地球 木星 火星 紅包 舞獅 銅錢 彩球 籃球 足球 棒球 鋼琴 鼓 鈴鼓 唱片 瓢蟲 水晶球');

const SUIT_NUMBERS = [...'一二三四五六七八九'];
const HOURS = range(36).map((i) => `${(i % 12) + 1}:${['00', '30', '15'][Math.floor(i / 12)]}`);

export const PAIRS_FACES: Record<PairsFace, PairsDeck> = {
  ...PICS,
  mix: {
    name: '大雜燴',
    group: 'pic',
    kinds: mixed,
    en: picked.flatMap((d) => d.en!),
    matches: PIC_MATCHES,
    noShadow: MIX_ALIKE.map((w) => mixed.indexOf(w)),
  },

  /* ---------- 牌和符號 ---------- */

  // 撲克牌的一對是同數字、同顏色（紅心配方塊、黑桃配梅花）
  poker: { name: '撲克牌', group: 'set', kinds: range(26).map((k) => `${k < 13 ? '紅色' : '黑色'} ${RANKS[k % 13]}`), color: true },
  number: { name: '數字', group: 'set', kinds: range(26).map((k) => String(k + 1)), text: true },
  mahjong: {
    name: '麻將',
    group: 'set',
    kinds: [...SUIT_NUMBERS.map((n) => `${n}萬`), ...SUIT_NUMBERS.map((n) => `${n}筒`), ...SUIT_NUMBERS.map((n) => `${n}條`), ...words('東風 南風 西風 北風 紅中 青發 白板')],
    color: true,
  },
  domino: { name: '骨牌', group: 'set', kinds: range(7).flatMap((a) => range(7 - a).map((b) => `${a} 和 ${a + b}`)) },
  xiangqi: { name: '象棋', group: 'set', kinds: words('紅帥 紅仕 紅相 紅俥 紅傌 紅炮 紅兵 黑將 黑士 黑象 黑車 黑馬 黑包 黑卒'), color: true },
  flag: {
    name: '國旗',
    group: 'set',
    ...(([kinds, en]) => ({ kinds, en }))(
      split(`日本=Japan 臺灣=Taiwan 南韓=Korea 泰國=Thai|land 越南=Vietnam 印尼=Indo|nesia 新加坡=Singa|pore 寮國=Laos 孟加拉=Bangla|desh 帛琉=Palau
      法國=France 德國=Germany 英國=UK 義大利=Italy 荷蘭=Nether|lands 比利時=Belgium 愛爾蘭=Ireland 瑞士=Switzer|land 奧地利=Austria 希臘=Greece
      瑞典=Sweden 挪威=Norway 丹麥=Denmark 芬蘭=Finland 冰島=Iceland 波蘭=Poland 捷克=Czechia 匈牙利=Hungary 保加利亞=Bul|garia 羅馬尼亞=Romania
      愛沙尼亞=Estonia 立陶宛=Lithu|ania 烏克蘭=Ukraine 俄羅斯=Russia 土耳其=Turkey 美國=USA 加拿大=Canada 古巴=Cuba 牙買加=Jamaica 哥倫比亞=Colom|bia
      智利=Chile 祕魯=Peru 巴西=Brazil 奈及利亞=Nigeria`),
    ),
    matches: ['same', 'name', 'en'],
    hidden: '一面國旗',
    color: true,
  },
  zhuyin: { name: '注音', group: 'set', kinds: [...'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ'], text: true },
  pattern: {
    name: '花紋',
    group: 'set',
    kinds: words(`橫條 直條 斜條 方格 棋盤 圓點 波浪 人字紋 魚鱗 磚牆 菱格 三角形 星空 同心圓 同心方 加號 蜂巢 編織 放射 螺旋 大小點 階梯 半圓 蘇格蘭格`),
  },
  kaleido: { name: '萬花筒', group: 'set', kinds: range(30).map((k) => `${k + 1} 號圖樣`) },

  /* ---------- 題庫 ---------- */

  idiom: quiz(
    '成語接龍',
    '成語的前半配後半',
    `畫蛇=添足 守株=待兔 亡羊=補牢 井底=之蛙 狐假=虎威 對牛=彈琴 半途=而廢 一石=二鳥 雪中=送炭 錦上=添花
    掩耳=盜鈴 杯弓=蛇影 塞翁=失馬 愚公=移山 破釜=沉舟 臥薪=嘗膽 朝三=暮四 自相=矛盾 刻舟=求劍 水落=石出
    虎頭=蛇尾 龍飛=鳳舞 雞飛=狗跳 馬到=成功 九牛=一毛 七上=八下 五花=八門 三心=二意 四面=楚歌 十全=十美
    百發=百中 千方=百計 萬紫=千紅 青出=於藍 胸有=成竹 入木=三分 紙上=談兵 望梅=止渴 鶴立=雞群 魚目=混珠
    打草=驚蛇 引狼=入室 如魚=得水 畫龍=點睛 聞雞=起舞 風和=日麗 山明=水秀 鳥語=花香 春暖=花開 滿載=而歸
    津津=有味 目不=轉睛 恍然=大悟 名列=前茅 一鳴=驚人 後來=居上 拋磚=引玉 隔岸=觀火 過河=拆橋 亂七=八糟`,
    { join: '' },
  ),
  poem: quiz(
    '唐詩',
    '唐詩的上句配下句',
    `床前|明月光=疑是|地上霜 舉頭|望明月=低頭|思故鄉 白日|依山盡=黃河|入海流 欲窮|千里目=更上|一層樓 春眠|不覺曉=處處|聞啼鳥
    夜來|風雨聲=花落|知多少 千山|鳥飛絕=萬徑|人蹤滅 孤舟|蓑笠翁=獨釣|寒江雪 紅豆|生南國=春來|發幾枝 松下|問童子=言師|採藥去
    鋤禾|日當午=汗滴|禾下土 誰知|盤中飧=粒粒|皆辛苦 慈母|手中線=遊子|身上衣 空山|不見人=但聞|人語響 海內|存知己=天涯|若比鄰
    海上|生明月=天涯|共此時 感時|花濺淚=恨別|鳥驚心 隨風|潛入夜=潤物|細無聲 夕陽|無限好=只是|近黃昏 大漠|孤煙直=長河|落日圓
    朝辭|白帝|彩雲間=千里|江陵|一日還 兩岸|猿聲|啼不住=輕舟|已過|萬重山 故人|西辭|黃鶴樓=煙花|三月|下揚州 孤帆|遠影|碧空盡=唯見|長江|天際流
    月落|烏啼|霜滿天=江楓|漁火|對愁眠 姑蘇|城外|寒山寺=夜半|鐘聲|到客船 葡萄|美酒|夜光杯=欲飲|琵琶|馬上催 勸君|更盡|一杯酒=西出|陽關|無故人
    桃花|潭水|深千尺=不及|汪倫|送我情 獨在|異鄉|為異客=每逢|佳節|倍思親 清明|時節|雨紛紛=路上|行人|欲斷魂 借問|酒家|何處有=牧童|遙指|杏花村
    停車|坐愛|楓林晚=霜葉|紅於|二月花 少小|離家|老大回=鄉音|無改|鬢毛衰 兩個|黃鸝|鳴翠柳=一行|白鷺|上青天 飛流|直下|三千尺=疑是|銀河|落九天
    春蠶|到死|絲方盡=蠟炬|成灰|淚始乾 洛陽|親友|如相問=一片|冰心|在玉壺 商女|不知|亡國恨=隔江|猶唱|後庭花 春風|得意|馬蹄疾=一日|看盡|長安花`,
    { join: '，' },
  ),
  saying: quiz(
    '歇後語',
    '歇後語的前半配後半',
    `泥菩薩|過江=自身|難保 啞巴|吃黃連=有苦|說不出 外甥|打燈籠=照舊 孔夫子|搬家=淨是輸 狗咬|呂洞賓=不識|好人心 和尚|打傘=無法|無天
    十五個|吊桶=七上|八下 小蔥|拌豆腐=一清|二白 竹籃|打水=一場空 芝麻|開花=節節高 八仙|過海=各顯|神通 王婆|賣瓜=自賣|自誇
    姜太公|釣魚=願者|上鉤 肉包子|打狗=有去|無回 貓哭|耗子=假慈悲 過街|老鼠=人人|喊打 熱鍋上|的螞蟻=團團轉 飛蛾|撲火=自取|滅亡
    啞巴|吃湯圓=心裡|有數 騎驢|看唱本=走著瞧 張飛|穿針=粗中|有細 周瑜|打黃蓋=願打|願挨 關公前|耍大刀=不自|量力 兔子|尾巴=長不了
    鴨子|聽雷=有聽|沒有懂 擀麵棍|吹火=一竅|不通 司馬昭|之心=路人|皆知 劉備|借荊州=有借|無還 鐵公雞=一毛|不拔 丈二|金剛=摸不著|頭腦
    徐庶|進曹營=一言|不發 黃鼠狼|拜年=沒安|好心`,
    { join: '，' },
  ),
  opposite: quiz(
    '相反詞',
    '意思相反的兩個字',
    `大=小 多=少 長=短 高=低 胖=瘦 粗=細 厚=薄 深=淺 強=弱 快=慢 冷=熱 輕=重 黑=白 前=後 上=下 左=右 遠=近 新=舊 開=關 軟=硬
    真=假 買=賣 問=答 進=退 美=醜 哭=笑 攻=守 升=降 乾=溼 甜=苦 早=晚 內=外 勝=負 借=還 鬆=緊 明=暗 善=惡 得=失 直=彎 天=地`,
  ),
  english: quiz(
    '英文單字',
    '英文配中文',
    `run=跑步 jump=跳躍 eat=吃 drink=喝 sleep=睡覺 read=閱讀 write=寫字 sing=唱歌 dance=跳舞 swim=游泳 fly=飛 walk=走路 open=打開 close=關上 buy=買 sell=賣
    give=給 think=想 laugh=大笑 cry=哭 happy=開心 sad=難過 angry=生氣 tired=累 hungry=餓 big=大 small=小 hot=熱 cold=冷 fast=快 slow=慢 new=新的 old=舊的
    red=紅色 blue=藍色 green=綠色 school=學校 teacher=老師 friend=朋友 family=家人 doctor=醫生 water=水 bread=麵包 milk=牛奶 rice=米飯 egg=雞蛋 house=房子
    window=窗戶 chair=椅子 table=桌子 phone=電話 time=時間 money=錢 music=音樂 movie=電影 rain=下雨 snow=下雪 night=晚上 morning=早上 summer=夏天 winter=冬天
    island=島 river=河 bridge=橋`,
  ),
  capital: quiz(
    '世界首都',
    '國家配它的首都',
    `日本=東京 南韓=首爾 泰國=曼谷 越南=河內 菲律賓=馬尼拉 馬來|西亞=吉隆坡 柬埔寨=金邊 寮國=永珍 印度=新德里 尼泊爾=加德|滿都 蒙古=烏蘭|巴托
    法國=巴黎 英國=倫敦 德國=柏林 義大利=羅馬 西班牙=馬德里 葡萄牙=里斯本 荷蘭=阿姆斯|特丹 比利時=布魯|塞爾 瑞士=伯恩 奧地利=維也納 希臘=雅典
    瑞典=斯德哥|爾摩 挪威=奧斯陸 丹麥=哥本|哈根 芬蘭=赫爾|辛基 冰島=雷克|雅維克 愛爾蘭=都柏林 波蘭=華沙 捷克=布拉格 匈牙利=布達|佩斯 烏克蘭=基輔 俄羅斯=莫斯科
    土耳其=安卡拉 埃及=開羅 肯亞=奈洛比 摩洛哥=拉巴特 美國=華盛頓 加拿大=渥太華 古巴=哈瓦那 祕魯=利馬 智利=聖地|牙哥 澳洲=坎培拉 紐西蘭=威靈頓`,
  ),
  landmark: quiz(
    '世界地標',
    '地標配它在哪一國',
    `艾菲爾|鐵塔=法國 自由|女神像=美國 大笨鐘=英國 比薩|斜塔=義大利 金字塔=埃及 泰姬|瑪哈陵=印度 吳哥窟=柬埔寨 雪梨|歌劇院=澳洲 萬里|長城=中國 富士山=日本
    臺北|101=臺灣 魚尾獅=新加坡 帕德嫩|神廟=希臘 馬丘|比丘=祕魯 救世|基督像=巴西 聖家堂=西班牙 布蘭登|堡門=德國 小美|人魚像=丹麥 小孩堤防|風車=荷蘭 佩特拉|古城=約旦
    哈里發塔=阿聯 景福宮=南韓 雙子星塔=馬來|西亞 尿尿|小童=比利時 紅場=俄羅斯 婆羅|浮屠=印尼 復活節|島石像=智利 下龍灣=越南 鄭王廟=泰國 藍色|清真寺=土耳其
    查理|大橋=捷克 奇琴|伊察=墨西哥 美泉宮=奧地利`,
  ),
  local: quiz(
    '臺灣名產',
    '地方配它的名產',
    `基隆=鼎邊趖 淡水=阿給 深坑=臭豆腐 鶯歌=陶瓷 大溪=豆干 拉拉山=水蜜桃 關西=仙草 新竹=貢丸 大湖=草莓 三義=木雕
    臺中=太陽餅 鹿港=牛舌餅 彰化=肉圓 魚池=紅茶 古坑=咖啡 嘉義=火雞|肉飯 臺南=擔仔麵 麻豆=文旦 玉井=芒果 官田=菱角
    岡山=羊肉 旗山=香蕉 美濃=粄條 萬巒=豬腳 東港=黑鮪魚 池上=米 臺東=釋迦 花蓮=麻糬 三星=青蔥 澎湖=仙人|掌冰 金門=貢糖 馬祖=繼光餅`,
  ),
  festival: quiz(
    '節日日期',
    '節日配日期',
    `元旦=1月|1日 情人節=2月|14日 和平|紀念日=2月|28日 婦女節=3月|8日 植樹節=3月|12日 白色|情人節=3月|14日 愚人節=4月|1日 兒童節=4月|4日 地球日=4月|22日 勞動節=5月|1日
    父親節=8月|8日 教師節=9月|28日 國慶日=10月|10日 光復節=10月|25日 萬聖夜=10月|31日 平安夜=12月|24日 聖誕節=12月|25日 跨年夜=12月|31日
    春節=農曆|正月|初一 元宵節=正月|十五 端午節=五月|初五 七夕=七月|初七 中元節=七月|十五 中秋節=八月|十五 重陽節=九月|初九 尾牙=臘月|十六`,
  ),
  times: quiz(
    '九九乘法',
    '算式配答案',
    `2×2=4 2×3=6 2×4=8 3×3=9 2×5=10 3×4=12 2×7=14 3×5=15 4×4=16 3×6=18 4×5=20 3×7=21 4×6=24 5×5=25 3×9=27 4×7=28 5×6=30 4×8=32 5×7=35 6×6=36
    5×8=40 6×7=42 5×9=45 6×8=48 7×7=49 6×9=54 7×8=56 7×9=63 8×8=64 8×9=72 9×9=81`,
    { join: '=' },
  ),
  hundred: quiz('湊成一百', '兩個數字加起來是 100', [range(49).map((k) => String(k + 1)), range(49).map((k) => String(99 - k))], { join: '+' }),
  clock: quiz('看時鐘', '時鐘配時間', [HOURS.map((t) => `時鐘 ${t}`), HOURS], { text: false, hidden: '一個時鐘' }),
  stroop: quiz('顏色陷阱', '顏色配它的名字，別被字的顏色騙了', '紅=紅色 橘=橘色 黃=黃色 綠=綠色 天藍=天藍 藍=藍色 紫=紫色 粉紅=粉紅 咖啡=咖啡 黑=黑色 灰=灰色 白=白色', {
    text: false,
    hidden: '一個顏色',
  }),
  element: quiz(
    '化學元素',
    '元素符號配名字',
    `H=氫 He=氦 Li=鋰 C=碳 N=氮 O=氧 F=氟 Ne=氖 Na=鈉 Mg=鎂 Al=鋁 Si=矽 P=磷 S=硫 Cl=氯 Ar=氬 K=鉀 Ca=鈣 Ti=鈦 Cr=鉻 Mn=錳 Fe=鐵 Co=鈷 Ni=鎳 Cu=銅 Zn=鋅
    Br=溴 Ag=銀 Sn=錫 I=碘 Ba=鋇 W=鎢 Pt=鉑 Au=金 Hg=汞 Pb=鉛`,
  ),
  abc: quiz('大小寫', '大寫配小寫', [range(26).map((k) => String.fromCharCode(65 + k)), range(26).map((k) => String.fromCharCode(97 + k))], { join: ' ' }),
  kana: quiz(
    '日文假名',
    '平假名配片假名',
    [
      [...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'],
      [...'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン'],
    ],
    { join: ' ' },
  ),
};

export const PAIRS_FACE_LIST = Object.keys(PAIRS_FACES) as PairsFace[];

export const PAIRS_GROUPS: Array<{ key: PairsGroup; name: string }> = [
  { key: 'pic', name: '圖案' },
  { key: 'set', name: '牌和符號' },
  { key: 'quiz', name: '題庫' },
];

/** 圖案的配法 */
export const PAIRS_MATCHES: Record<PairsMatch, string> = { same: '一樣的圖', shadow: '圖配影子', name: '圖配中文', en: '圖配英文' };

/** 「大雜燴」的第 k 種，原本是哪個牌庫的第幾種 */
export function mixSource(k: number): { face: PairsFace; kind: number } {
  let left = k;
  for (const face of MIX_OF) {
    const n = PICS[face].kinds.length;
    if (left < n) return { face, kind: left };
    left -= n;
  }
  return { face: MIX_OF[0], kind: 0 };
}
