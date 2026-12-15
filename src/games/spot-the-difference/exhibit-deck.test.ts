// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createExhibitDeck, EXHIBIT_HISTORY_KEY, type ExhibitDeck } from './exhibit-deck';
import { levels } from './levels';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

async function show(deck: ExhibitDeck, seenInMatch?: ReadonlySet<string>) {
  const level = deck.preview(seenInMatch);
  await expect(deck.reveal(level.id, seenInMatch, new AbortController().signal)).resolves.toBeUndefined();
  return level.id;
}

it('每輪完整用過題庫，重開後續抽，換輪也隔開至少三十題', async () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0);
  let deck = createExhibitDeck(levels);
  const drawn: string[] = [];
  for (let i = 0; i < levels.length * 3; i++) {
    if (i % 17 === 0) deck = createExhibitDeck(levels);
    random.mockReturnValue(i < levels.length ? 0 : .9999);
    const id = await show(deck);
    expect(drawn.slice(-30)).not.toContain(id);
    drawn.push(id);
  }
  for (let i = 0; i < drawn.length; i += levels.length) {
    expect(new Set(drawn.slice(i, i + levels.length)).size).toBe(levels.length);
  }
});

it('競賽跨輪時依舊無重複，題庫全用過後接最久沒出現的一題', async () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0);
  const deck = createExhibitDeck(levels);
  for (let i = 0; i < levels.length - 7; i++) await show(deck);
  random.mockReturnValue(.9999);

  const match = new Set<string>();
  for (let i = 0; i < levels.length; i++) {
    const id = await show(deck, match);
    expect(match.has(id)).toBe(false);
    match.add(id);
  }
  expect(await show(deck, match)).toBe([...match][0]);
});

it('同時準備同一題時先顯示的分頁取得該題，另一分頁改抽', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const first = createExhibitDeck(levels);
  const second = createExhibitDeck(levels);
  const level = first.preview();
  expect(second.preview().id).toBe(level.id);
  const signal = new AbortController().signal;
  await expect(first.reveal(level.id, undefined, signal)).resolves.toBeUndefined();
  await expect(second.reveal(level.id, undefined, signal)).resolves.toBe(levels[1]);
  await expect(second.reveal(levels[1].id, undefined, signal)).resolves.toBeUndefined();
  expect(first.preview().id).toBe(levels[2].id);
});

it('忽略損毀的紀錄與退場的載入，保留新題庫中仍存在的歷史', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  localStorage.setItem(EXHIBIT_HISTORY_KEY, '{');
  const deck = createExhibitDeck(levels);
  const controller = new AbortController();
  const candidate = deck.preview();
  controller.abort();
  await expect(deck.reveal(candidate.id, undefined, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(localStorage.getItem(EXHIBIT_HISTORY_KEY)).toBe('{');
  expect(await show(deck)).toBe(levels[0].id);
  localStorage.setItem(EXHIBIT_HISTORY_KEY, JSON.stringify({
    used: ['removed', levels[0].id, levels[0].id],
    recent: ['removed', levels[0].id],
  }));
  expect(await show(createExhibitDeck(levels.slice(0, 3)))).toBe(levels[1].id);
});

it('瀏覽器拒絕寫入時，當前頁面仍繼續避重', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('storage denied'); });
  const deck = createExhibitDeck(levels);
  expect(await show(deck)).toBe(levels[0].id);
  expect(await show(deck)).toBe(levels[1].id);
});
