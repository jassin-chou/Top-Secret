import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOUSE_ID,
  PAIRS_CARDS,
  PAIRS_FACES,
  PAIRS_FACE_LIST,
  PAIRS_GROUPS,
  addBot,
  bestPairsRun,
  createGameRecord,
  dealPairs,
  historyEntries,
  historyEntryFor,
  joinGame,
  leaveGame,
  maxPairsCards,
  normalizePracticeEntry,
  normalizeSettings,
  pairKind,
  mixSource,
  pairsCardName,
  pairsCardText,
  pairsKinds,
  pairsMatches,
  pairsPairName,
  pairsRule,
  partyBotStep,
  partyMove,
  recallPairs,
  settingsSummary,
  startGame,
  viewFor,
  voteRematch,
  type BotLevel,
  type GameRecord,
  type PairsSettings,
} from '../src/index.js';

function room(names: string[], settings: object = {}, deck?: number[]) {
  let rec = createGameRecord({ id: 'PAIR22', uid: names[0], name: names[0], settings: normalizeSettings({ mode: 'pairs', cards: 12, ...settings }), now: 1 });
  for (const n of names.slice(1)) rec = joinGame(rec, n, n, 2);
  rec = startGame(rec, names[0], 3, () => 0);
  if (deck) rec.priv[HOUSE_ID].cards = deck;
  return rec;
}
const pick = (rec: GameRecord, uid: string, ...at: number[]) => at.reduce((r, i) => partyMove(r, uid, { do: 'pick', i }, 10 + r.pub.seq), rec);
/** 位置 0、1 一對，2、3 一對… */
const NEAT = Array.from({ length: 12 }, (_, i) => i);

test('settings: every face is checked against how many different pictures it has', () => {
  assert.deepEqual(normalizeSettings({ mode: 'pairs' }), { mode: 'pairs', face: 'fruit', match: 'same', cards: 20, mono: false, back: 'teal' });
  assert.equal(maxPairsCards('fruit'), 36);
  assert.equal(maxPairsCards('poker'), 52);
  assert.deepEqual([maxPairsCards('mix'), maxPairsCards('xiangqi'), maxPairsCards('stroop'), maxPairsCards('poem')], [52, 24, 24, 52]);
  assert.throws(() => normalizeSettings({ mode: 'pairs', face: 'animal', cards: 52 }), /最多 36 張/);
  assert.throws(() => normalizeSettings({ mode: 'pairs', cards: 13 }), /張數/);
  assert.throws(() => normalizeSettings({ mode: 'pairs', face: 'cars' }), /牌面/);
  assert.throws(() => normalizeSettings({ mode: 'pairs', back: 'rainbow' }), /牌背/);
  assert.throws(() => normalizeSettings({ mode: 'pairs', mono: 'yes' }), /顏色/);
  assert.equal((normalizeSettings({ mode: 'pairs', face: 'poker', cards: 52, mono: true }) as PairsSettings).mono, false, '撲克牌固定紅黑兩色');
  assert.equal(settingsSummary(normalizeSettings({ mode: 'pairs', face: 'shape', cards: 16, mono: true })), '形狀 16 張，單色');
  assert.equal(settingsSummary(normalizeSettings({ mode: 'pairs', face: 'sea', match: 'shadow', cards: 12 })), '海洋 12 張，圖配影子');
  assert.throws(() => normalizeSettings({ mode: 'pairs', face: 'idiom', match: 'shadow' }), /不能這樣配對/);
  assert.throws(() => normalizeSettings({ mode: 'pairs', face: 'flag', match: 'shadow' }), /不能這樣配對/);
});

test('every deck: nothing repeats, so each card has exactly one partner', () => {
  assert.equal(PAIRS_FACE_LIST.length, 40);
  for (const face of PAIRS_FACE_LIST) {
    const { kinds, answers, en, noShadow = [], group, rule } = PAIRS_FACES[face];
    const once = (list: string[], what: string) => {
      assert.deepEqual([...new Set(list)].length, list.length, `${face} 的${what}重複：${list.filter((x, i) => list.indexOf(x) !== i)}`);
      assert.ok(list.every(Boolean), `${face} 的${what}有空的`);
    };
    once(kinds, '名字');
    if (en) once(en, '英文');
    if (answers) once(answers, '答案');
    if (answers) assert.equal(answers.length, kinds.length, face);
    assert.equal(!!answers, group === 'quiz', face);
    assert.equal(!!rule, group === 'quiz', face);
    assert.ok(PAIRS_GROUPS.some((g) => g.key === group));
    assert.ok(noShadow.every((k) => k >= 0 && k < kinds.length), `${face} 的影子清單有打錯的名字`);
    for (const match of pairsMatches(face)) assert.ok(pairsKinds(face, match).length >= 12, `${face} ${match} 至少要能放 24 張`);
  }
  // 都是字的題庫：題目和答案不能是同一個字
  for (const face of PAIRS_FACE_LIST) {
    const { kinds, answers, text } = PAIRS_FACES[face];
    if (answers && text) assert.ok(!answers.some((a) => kinds.includes(a)), face);
  }
  const { kinds, answers } = PAIRS_FACES.times;
  kinds.forEach((k, i) => assert.equal(k.split('×').map(Number).reduce((a, b) => a * b), Number(answers![i])));
  PAIRS_FACES.hundred.kinds.forEach((k, i) => assert.equal(Number(k) + Number(PAIRS_FACES.hundred.answers![i]), 100));
  // 唐詩上下句字數一樣
  PAIRS_FACES.poem.kinds.forEach((k, i) => assert.equal(k.replaceAll('|', '').length, PAIRS_FACES.poem.answers![i].replaceAll('|', '').length, k));
  const last = PAIRS_FACES.mix.kinds.length - 1;
  assert.deepEqual([mixSource(0), mixSource(18), mixSource(last)], [{ face: 'fruit', kind: 0 }, { face: 'animal', kind: 0 }, { face: 'magic', kind: 17 }]);
});

test('question cards never give the answer away', () => {
  const idiom = { face: 'idiom' as const };
  assert.deepEqual([pairsCardName(idiom, 0), pairsCardName(idiom, 1), pairsPairName(idiom, 0)], ['畫蛇', '添足', '畫蛇添足']);
  assert.equal(pairsPairName({ face: 'poem' }, 0), '床前明月光，疑是地上霜');
  assert.equal(pairsPairName({ face: 'capital' }, 0), '日本：東京');
  assert.equal(pairsPairName({ face: 'times' }, 0), '2×2=4');
  const flag = { face: 'flag' as const, match: 'name' as const };
  assert.deepEqual([pairsCardName(flag, 0), pairsCardName(flag, 1), pairsCardText(flag, 0)], ['一面國旗', '日本', null]);
  assert.equal(pairsCardName({ face: 'flag', match: 'same' }, 0), '日本');
  assert.equal(pairsCardName({ face: 'sea', match: 'shadow' }, 1), '一個影子');
  assert.deepEqual([pairsCardName({ face: 'clock' }, 0), pairsCardName({ face: 'clock' }, 1), pairsPairName({ face: 'clock' }, 0)], ['一個時鐘', '1:00', '1:00']);
  assert.deepEqual([pairsCardText({ face: 'fruit', match: 'en' }, 9), pairsPairName({ face: 'fruit', match: 'en' }, 4)], ['straw|berry', '草莓：strawberry']);
  assert.equal(pairsRule({ face: 'fruit', match: 'shadow' }), '圖案配它的影子');
});

test('shadow decks leave out pictures whose shadows look the same', () => {
  for (let i = 0; i < 20; i++) {
    const kinds = dealPairs({ mode: 'pairs', face: 'sport', match: 'shadow', cards: 30, mono: false, back: 'teal' }, Math.random).map((v) => PAIRS_FACES.sport.kinds[pairKind(v)]);
    assert.ok(!kinds.includes('足球') && !kinds.includes('棒球'));
  }
});

test('a question and its answer are a pair; two answers are not', () => {
  let rec = room(['a', 'b'], { face: 'idiom' }, NEAT);
  rec = pick(rec, 'a', 0, 1);
  assert.deepEqual([rec.pub.pairs!.won.a, rec.pub.turn], [[0], 'a']);
  rec = pick(rec, 'a', 3, 5);
  assert.deepEqual([rec.pub.pairs!.turns.at(-1)!.ok, rec.pub.turn], [false, 'b']);
});

test('a deck always holds exactly two of each kind; numbers run from 1', () => {
  for (const face of PAIRS_FACE_LIST) {
    for (const cards of PAIRS_CARDS.filter((n) => n <= maxPairsCards(face))) {
      const deck = dealPairs({ mode: 'pairs', face, cards, mono: false, back: 'teal' }, Math.random);
      assert.equal(new Set(deck).size, cards);
      const kinds = deck.map(pairKind);
      for (const k of kinds) assert.equal(kinds.filter((x) => x === k).length, 2);
      if (face === 'number') assert.equal(Math.max(...kinds), cards / 2 - 1);
    }
  }
  assert.equal(pairsCardName({ face: 'fruit' }, 1), '蘋果');
  assert.equal(pairsCardName({ face: 'number' }, 51), '26');
  // 撲克牌：同數字、同顏色是一對
  assert.deepEqual([12, 13, 38, 39].map((v) => pairsCardName({ face: 'poker' }, v)), ['紅心 7', '方塊 7', '黑桃 7', '梅花 7']);
});

test('a match is kept and earns another turn; a miss passes the turn; hidden cards stay hidden', () => {
  let rec = room(['a', 'b', 'c'], {}, NEAT);
  assert.equal(rec.pub.turn, 'a');
  assert.ok(!JSON.stringify(viewFor(rec, 'a')).includes('"v"'), '一開始什麼都看不到');
  assert.throws(() => pick(rec, 'b', 0), /還沒輪到你/);
  rec = pick(rec, 'a', 4);
  assert.deepEqual(rec.pub.pairs!.open, [{ i: 4, v: 4 }]);
  assert.throws(() => pick(rec, 'a', 4), /不能翻/);
  rec = pick(rec, 'a', 5);
  assert.equal(rec.pub.turn, 'a', '收下一對可以再翻');
  assert.deepEqual([rec.pub.pairs!.won.a, rec.pub.pairs!.table[4], rec.pub.pairs!.table[5]], [[2], false, false]);
  assert.throws(() => pick(rec, 'a', 5), /不能翻/, '收走的位置不能再翻');
  assert.throws(() => partyMove(rec, 'a', { do: 'pick', i: 99 }, 9), /不能翻/);
  rec = pick(rec, 'a', 0, 2);
  assert.equal(rec.pub.turn, 'b');
  assert.deepEqual(rec.pub.pairs!.open, []);
  assert.deepEqual(rec.pub.pairs!.turns.at(-1), { by: 'a', open: [{ i: 0, v: 0 }, { i: 2, v: 2 }], ok: false });
  assert.equal(rec.pub.pairs!.final, null);
});

test('most pairs wins; on a tie, whoever got there first', () => {
  let rec = room(['a', 'b'], {}, NEAT);
  rec = pick(rec, 'a', 0, 2); // 沒中
  rec = pick(rec, 'b', 0, 1, 2, 3, 4, 5, 6, 8); // 收 3 對後沒中
  rec = pick(rec, 'a', 6, 7, 8, 9, 10, 11);
  assert.equal(rec.pub.status, 'finished');
  assert.deepEqual([rec.pub.pairs!.won.a.length, rec.pub.pairs!.won.b.length], [3, 3]);
  assert.equal(rec.pub.winner, 'b', '一樣多，先收到的人贏');
  assert.deepEqual(rec.pub.pairs!.final, NEAT);
  assert.equal(bestPairsRun(rec.pub.pairs!, 'b'), 3);

  const [mine] = historyEntries(rec).filter((x) => x.uid === 'a');
  assert.deepEqual([mine.entry.pairs, mine.entry.bestRun, mine.entry.moves, mine.entry.players, mine.entry.summary], [3, 3, 4, 2, '2 人，蔬果 12 張']);
  assert.deepEqual(mine.entry.detail!.pairs!.turns[0], { p: 0, ok: false, open: [0, 2] });

  rec = voteRematch(voteRematch(rec, 'a', 90, () => 0), 'b', 91, () => 0);
  assert.equal(rec.pub.status, 'playing');
  assert.equal(rec.pub.turn, 'b', '換另一個人先翻');
  assert.deepEqual([rec.pub.pairs!.turns, rec.pub.pairs!.won, rec.pub.pairs!.final], [[], { a: [], b: [] }, null]);
});

test('someone leaving mid-turn: their open card is turned back and the rest play on without them winning', () => {
  let rec = room(['a', 'b', 'c'], {}, NEAT);
  rec = pick(rec, 'a', 0, 1, 2, 3, 4, 5, 6, 7, 8);
  rec = leaveGame(rec, 'a', 50);
  assert.deepEqual([rec.pub.turn, rec.pub.pairs!.open], ['b', []]);
  rec = pick(rec, 'b', 8, 9, 10, 11);
  assert.equal(rec.pub.winner, 'b', '走掉的人收最多也不算贏');
  let two = room(['a', 'b'], {}, NEAT);
  two = leaveGame(two, 'a', 50);
  assert.deepEqual([two.pub.status, two.pub.winner, two.pub.endReason, two.pub.pairs!.final], ['finished', 'b', 'forfeit', NEAT]);
});

test('practice records from the browser are checked field by field', () => {
  let rec = createGameRecord({ id: 'PAIR22', uid: 'a', name: 'A', settings: normalizeSettings({ mode: 'pairs', cards: 16, face: 'poker' }), now: 1 });
  rec = startGame(addBot(rec, 'a', 'normal', 2), 'a', 3);
  rec.pub.players.a.bot = 'hard';
  for (let n = 0; rec.pub.status === 'playing' && n < 3000; n++) rec = partyBotStep(rec, rec.pub.turn!, rec.pub.players[rec.pub.turn!].bot!, 4 + n);
  const entry = historyEntryFor(rec, 'a', { vs: 'bot', level: 'normal', idPrefix: 'p-' })!;
  const ok = normalizePracticeEntry(JSON.parse(JSON.stringify(entry)), 99);
  assert.deepEqual(ok.detail, entry.detail);
  assert.deepEqual([ok.pairs, ok.bestRun, ok.players], [entry.pairs, entry.bestRun, 2]);
  const bad = (change: (d: any) => void) => {
    const copy = JSON.parse(JSON.stringify(entry));
    change(copy.detail.pairs);
    return normalizePracticeEntry(copy, 99).detail;
  };
  assert.equal(bad((d) => (d.cards[0] = 500)), undefined);
  assert.equal(bad((d) => (d.cards[0] = d.cards[1])), undefined);
  assert.equal(bad((d) => (d.turns[0].open = [1])), undefined);
  assert.equal(bad((d) => (d.players[1].me = true)), undefined);
});

test('computers differ by memory and never use cards nobody has seen', () => {
  const play = (levels: BotLevel[], cards = 24) => {
    let rec = createGameRecord({ id: 'PAIR22', uid: 'a', name: 'A', settings: normalizeSettings({ mode: 'pairs', cards }), now: 1 });
    for (const lv of levels.slice(1)) rec = addBot(rec, 'a', lv, 2);
    rec.pub.players.a.bot = levels[0];
    rec = startGame(rec, 'a', 3);
    for (let n = 0; rec.pub.status === 'playing'; n++) {
      assert.ok(n < 3000, '一直沒有結束');
      const state = rec.pub.pairs!;
      const known = recallPairs(state, rec.pub.turn!, 'hard');
      const seen = new Map(state.turns.flatMap((t) => t.open.map((o) => [o.i, pairKind(o.v)] as const)));
      for (const [i, k] of known) assert.equal(seen.get(i), k, '只能記得大家看過的牌');
      rec = partyBotStep(rec, rec.pub.turn!, rec.pub.players[rec.pub.turn!].bot!, 4 + n);
    }
    return rec.pub.winner === 'a';
  };
  const rate = (a: BotLevel, b: BotLevel, n = 300) => Array.from({ length: n }, () => play([a, b])).filter(Boolean).length / n;
  const [hardEasy, hardNormal, normalEasy] = [rate('hard', 'easy'), rate('hard', 'normal'), rate('normal', 'easy')];
  console.log('win rates', { hardEasy, hardNormal, normalEasy });
  assert.ok(hardEasy > 0.8 && hardNormal > 0.6 && normalEasy > 0.6);
});
