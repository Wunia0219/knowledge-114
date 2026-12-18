// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { Activities } from './Activities';
import { pageHref } from '../page-routes';
import { categories } from '../content/navigation';
import { version } from '../../config.json';

const firebase = { projectId: 'teacher-test', authDomain: 'teacher-test.firebaseapp.com', apiKey: 'test-web-key', appId: 'test-app-id' };

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });
it('首頁提供四個連結與虛擬世界的準備中告示', () => {
  render(<App />);
  const main = screen.getByRole('main');
  const title = within(main).getByRole('heading', { level: 1, name: 'Anita老師 冒險者公會' });
  expect(within(title).getByRole('img').getAttribute('src')).toBe('/assets/images/site/lobby-guild-inscription-v2.webp');
  const art = within(main).getByRole('img', { name: /島嶼地圖/ });
  expect(art.getAttribute('src')).toBe('/assets/images/site/rpg-island-lobby.webp');
  expect(art.closest('a')).toBeNull();
  expect(main.querySelector('source')?.getAttribute('srcset')).toBe('/assets/images/site/rpg-island-lobby-portrait.webp');
  expect(within(main).getAllByRole('link')).toHaveLength(4);
  for (const [title, path, description] of [
    ['學習小遊戲', '#games', '玩遊戲、解謎題'],
    ['科學小實驗', '#science', '動手做、找答案'],
    ['素材下載', '#downloads', '查找教材與檔案'],
    ['老師工具', '#teacher-tools', null],
  ] as const) {
    const entrance = within(main).getByRole('link', { name: title });
    expect(entrance.getAttribute('href')).toBe(path);
    expect(document.getElementById(entrance.getAttribute('aria-labelledby')!)?.textContent).toBe(title);
    if (description) {
      expect(within(entrance).getByText(description).id).toBe(entrance.getAttribute('aria-describedby'));
    } else {
      expect(entrance.getAttribute('aria-describedby')).toBeNull();
      expect(entrance.textContent).toBe(title);
    }
    expect(entrance.querySelector('button,a')).toBeNull();
  }
  const upcoming = within(main).getByRole('button', { name: '虛擬世界入口' });
  expect(within(upcoming).getByText('敬請期待')).toBeTruthy();
  expect(upcoming.closest('a,[role="link"]')).toBeNull();
  expect(within(upcoming).queryByRole('link')).toBeNull();
  expect(within(upcoming).queryByRole('button')).toBeNull();
  expect(screen.queryByText('魔法工坊')).toBeNull();
  expect(screen.queryByText('上傳素材')).toBeNull();
  expect(screen.queryByText('班級 RPG')).toBeNull();
  expect(screen.queryByText('Anita 老師的教學網站')).toBeNull();
  expect(screen.queryByLabelText('顯示主題')).toBeNull();
});
it('寬版交換入口位置時，導覽順序跟著畫面調整', () => {
  const landscape = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal('matchMedia', () => landscape);
  render(<App />);
  const nav = screen.getByRole('navigation', { name: '網站入口' });
  const labels = () => Array.from(nav.children, card => document.getElementById(card.getAttribute('aria-labelledby')!)?.textContent);
  expect(labels()).toEqual(['學習小遊戲', '科學小實驗', '素材下載', '老師工具', '虛擬世界入口']);

  act(() => {
    landscape.matches = true;
    landscape.dispatchEvent(new Event('change'));
  });
  expect(labels()).toEqual(['學習小遊戲', '科學小實驗', '虛擬世界入口', '素材下載', '老師工具']);
});
it.each([
  { category: 'games', title: '學習小遊戲', cards: [
    ['山溪精靈對戰', 'creature-duel', '/assets/images/creature-duel/creek-arena-v1.webp'],
    ['大耳狗來找碴', 'spot-the-difference', 'spot-the-difference-preview-v1.webp'],
    ['魔法工坊', 'magic-workshop', 'magic-workshop-preview-v5.webp'],
    ['魔法禁書庫', 'side-scroller', 'side-scroller-preview-v1.webp'],
    ['黃金貓頭鷹雕像失竊事件', 'detective-golden-owl', 'detective-golden-owl-preview-v4.webp'],
  ] },
  { category: 'science', title: '科學小實驗', cards: [
    ['水與酸鹼的微觀奧秘', 'water-acid-base', 'water-acid-base-preview-v1.webp'],
    ['神奇的墨水！原子筆的科學', 'magic-ink', 'magic-ink-preview-v1.webp'],
  ] },
])('$title 的懸賞翻開後才顯示正式入口，返回時恢復焦點', async ({ category, title, cards }) => {
  render(<App />);
  const animation = Object.assign(new EventTarget(), { cancel: vi.fn() });
  const notice = Object.assign(screen.getByRole('link', { name: title }), { animate: () => animation });
  fireEvent.click(notice);
  expect(notice.hasAttribute('data-taking')).toBe(true);
  expect(notice.closest('.lobby-board')?.hasAttribute('data-shelf')).toBe(false);
  expect(screen.queryByRole('region', { name: title })).toBeNull();

  act(() => { animation.dispatchEvent(new Event('finish')); });
  const shelf = await screen.findByRole('region', { name: title });
  expect(shelf.closest('.lobby-board')?.getAttribute('data-shelf')).toBe(category);
  expect(window.location.hash).toBe(`#${category}`);
  expect(within(shelf).getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([
    '/', ...cards.map(([, path]) => pageHref(path)),
  ]);
  expect(Array.from(shelf.querySelectorAll('.lobby-game-card'), card => [
    card.textContent, card.querySelector('img')?.getAttribute('src'),
  ])).toEqual(cards.map(([name, , preview]) => [name, preview.startsWith('/') ? preview : `/assets/images/site/lobby-${preview}`]));
  expect(document.activeElement).toBe(within(shelf).getByRole('heading'));
  expect(screen.queryByRole('navigation', { name: '網站入口' })).toBeNull();

  fireEvent.click(within(shelf).getByRole('link', { name: '返回' }));
  await screen.findByRole('navigation', { name: '網站入口' });
  expect(document.activeElement).toBe(notice);
  expect(notice.hasAttribute('data-taking')).toBe(false);
});
it('學習小遊戲的翻開動畫防止重複點擊並在離頁時取消', () => {
  vi.useFakeTimers();
  render(<App />);
  const animation = Object.assign(new EventTarget(), { cancel: vi.fn() });
  const animate = vi.fn(() => animation);
  const first = Object.assign(screen.getByRole('link', { name: '學習小遊戲' }), { animate });

  expect(fireEvent.click(first)).toBe(false);
  expect(first.hasAttribute('data-taking')).toBe(true);
  expect(fireEvent.click(first)).toBe(false);
  expect(animate).toHaveBeenCalledTimes(1);

  fireEvent(window, new Event('pagehide'));
  expect(animation.cancel).toHaveBeenCalledTimes(1);
  expect(first.hasAttribute('data-taking')).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
it('首頁另開分頁或減少動態時使用原生連結', () => {
  vi.useFakeTimers();
  const preference = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal('matchMedia', () => preference);
  render(<App />);
  const animate = vi.fn();
  const link = Object.assign(screen.getByRole('link', { name: '學習小遊戲' }), { animate });
  const other = Object.assign(screen.getByRole('link', { name: '科學小實驗' }), { animate });

  expect(fireEvent.click(other, { metaKey: true })).toBe(true);
  expect(fireEvent.click(link, { ctrlKey: true })).toBe(true);
  expect(fireEvent.click(link, { button: 1 })).toBe(true);
  preference.matches = true;
  expect(fireEvent.click(link)).toBe(true);
  expect(fireEvent.click(other)).toBe(true);
  expect(animate).not.toHaveBeenCalled();
});
it('五張告示共用科學小實驗的紙面比例與序列，各自接續翻開', () => {
  vi.useFakeTimers();
  vi.stubGlobal('Image', class {
    onload: (() => void) | null = null;
    set src(_value: string) { this.onload?.(); }
  });
  const makeAnimation = () => Object.assign(new EventTarget(), { currentTime: 0, cancel: vi.fn() });
  const hover = makeAnimation();
  const flip = makeAnimation();
  const lettering = makeAnimation();
  const animate = vi.fn((_frames: Keyframe[], _timing: KeyframeAnimationOptions) => hover)
    .mockReturnValueOnce(hover).mockReturnValueOnce(hover).mockReturnValueOnce(flip).mockReturnValueOnce(lettering);
  const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
  try {
    render(<App />);
    fireEvent.load(window);
    const link = screen.getByRole('link', { name: '學習小遊戲' });
    const ids = ['games', 'science', 'downloads', 'teacher-tools', 'world'];
    const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-paper-turn]'));
    expect(cards.map(card => card.dataset.paperTurn)).toEqual(ids);
    const group = screen.getByRole('navigation', { name: '網站入口' });
    expect(group.style.getPropertyValue('--paper-ratio')).toBe('240 / 168');
    expect(group.style.getPropertyValue('--parchment')).toContain('lobby-parchment-science-v3.webp');
    expect(cards.map(card => card.querySelector<HTMLElement>('.notice-atlas')?.style.backgroundImage))
      .toEqual(ids.map(() => 'url("/assets/images/site/lobby-science-paper-turn-v1.webp?v=3")'));

    fireEvent.pointerOver(link, { pointerType: 'mouse' });
    fireEvent.pointerOut(link, { pointerType: 'mouse' });
    expect(hover.cancel).toHaveBeenCalledTimes(1);
    fireEvent.pointerOver(link, { pointerType: 'mouse' });
    hover.currentTime = 100;
    expect(fireEvent.click(link)).toBe(false);
    const [flipFrames, flipTiming] = animate.mock.calls[2];
    expect(flipFrames.slice(0, 4).map(frame => frame.backgroundPosition))
      .toEqual(animate.mock.calls[1][0].slice(3).map(frame => frame.backgroundPosition));
    expect(animate.mock.calls[3][1]).toEqual(flipTiming);

    fireEvent(window, new Event('pagehide'));
    expect(hover.cancel).toHaveBeenCalledTimes(2);
    expect(flip.cancel).toHaveBeenCalledOnce();
    expect(lettering.cancel).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    if (descriptor) Object.defineProperty(Element.prototype, 'animate', descriptor);
    else Reflect.deleteProperty(Element.prototype, 'animate');
  }
});
it('虛擬世界翻開後回到原位並顯示敬請期待', () => {
  vi.useFakeTimers();
  vi.stubGlobal('Image', class {
    onload: (() => void) | null = null;
    set src(_value: string) { this.onload?.(); }
  });
  const turn = Object.assign(new EventTarget(), { cancel: vi.fn() });
  const ink = Object.assign(new EventTarget(), { cancel: vi.fn() });
  const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value: vi.fn().mockReturnValueOnce(turn).mockReturnValueOnce(ink),
  });
  try {
    render(<App />);
    fireEvent.load(window);
    const card = screen.getByRole('button', { name: '虛擬世界入口' });
    const href = window.location.href;
    expect(fireEvent.click(card)).toBe(false);
    expect(card.hasAttribute('data-taking')).toBe(true);
    turn.dispatchEvent(new Event('finish'));
    expect(card.hasAttribute('data-taking')).toBe(false);
    expect(within(card).getByText('敬請期待')).toBeTruthy();
    expect(window.location.href).toBe(href);
    expect(turn.cancel).toHaveBeenCalledOnce();
    expect(ink.cancel).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    if (descriptor) Object.defineProperty(Element.prototype, 'animate', descriptor);
    else Reflect.deleteProperty(Element.prototype, 'animate');
  }
});
it('版本只顯示版號，首頁不再發送版本或清單請求', () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  render(<App />);
  expect(screen.getByLabelText('網站版本').textContent).toBe('v' + version);
  expect(fetcher).not.toHaveBeenCalled();
});

it('素材懸賞翻開後才載入檔案清單，卡片直接下載並保持在布告欄', async () => {
  const file = { type: 'file', name: '課堂素材 #1.pdf', size: 2048, version: 'fixture' };
  const blob = new Blob(['example']);
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json([file])).mockResolvedValueOnce(new Response(blob));
  vi.stubGlobal('fetch', fetcher);
  const createObjectURL = vi.fn(() => 'blob:test-material');
  const revokeObjectURL = vi.fn();
  const OriginalURL = URL;
  vi.stubGlobal('URL', Object.assign(class extends OriginalURL {}, { createObjectURL, revokeObjectURL }));
  const nativeClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.href).toBe('blob:test-material');
    expect(this.download).toBe(file.name);
  });
  const timeout = vi.spyOn(window, 'setTimeout');

  try {
    render(<App />);
    const animation = Object.assign(new EventTarget(), { cancel: vi.fn() });
    const notice = Object.assign(screen.getByRole('link', { name: '素材下載' }), { animate: () => animation });
    fireEvent.click(notice);
    expect(fetcher).not.toHaveBeenCalled();
    act(() => { animation.dispatchEvent(new Event('finish')); });
    const shelf = await screen.findByRole('region', { name: '素材下載' });
    const card = await within(shelf).findByRole('link', { name: `下載 ${file.name}` });
    expect(card.getAttribute('href')).toContain(encodeURIComponent(file.name));
    expect(within(card).getByText('PDF · 2.0 KB · 下載')).toBeTruthy();
    await act(async () => { fireEvent.click(card); });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(nativeClick).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#downloads');
    fireEvent.click(within(shelf).getByRole('link', { name: '返回' }));
    await screen.findByRole('navigation', { name: '網站入口' });
    expect(document.activeElement).toBe(notice);
  } finally {
    timeout.mock.calls.forEach(([, delay], index) => {
      if (delay === 30_000) window.clearTimeout(timeout.mock.results[index]?.value);
    });
    vi.restoreAllMocks();
  }
});
it('活動目錄預設列出全部活動，可由名稱直接進入', () => {
  render(<Activities />);
  const main = screen.getByRole('main');
  expect(within(main).getByRole('heading', { level: 1, name: '學習活動' })).toBeTruthy();
  expect(within(main).getAllByRole('link')).toHaveLength(categories.flatMap(category => category.items).length);
  expect(within(main).getAllByRole('region')).toHaveLength(2);
  const games = within(main).getByRole('region', { name: '互動學習' });
  expect(within(games).getByRole('link', { name: '山溪精靈對戰' }).getAttribute('href')).toBe(pageHref('creature-duel'));
  expect(within(games).getByRole('link', { name: '黃金貓頭鷹雕像失竊事件' })).toBeTruthy();
  for (const category of categories) {
    const group = within(main).getByRole('region', { name: category.title });
    expect(within(group).getByText(category.starName)).toBeTruthy();
    for (const item of category.items) {
      const link = within(group).getByRole('link', { name: item.title });
      expect(link.getAttribute('href')).toBe(pageHref(item.path));
      expect(within(group).getByText(item.description).id).toBe(link.getAttribute('aria-describedby'));
      expect(readFileSync('pages/' + item.path + '.html', 'utf8')).toContain('id="root"');
    }
  }
});
it.each(categories)('從既有 #$id 網址返回時定位分類，仍可看到其他活動', category => {
  window.history.replaceState(null, '', '/pages/activities.html#' + category.id);
  render(<Activities />);
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: category.title }));
  expect(within(screen.getByRole('main')).getAllByRole('link')).toHaveLength(categories.flatMap(group => group.items).length);
});
it('切換到舊版偵探網址片段時定位互動學習', () => {
  render(<Activities />);
  window.history.replaceState(null, '', '#detective');
  fireEvent(window, new HashChangeEvent('hashchange'));
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: '互動學習' }));
});
it('舊版偵探分類連結仍能搜尋案件', () => {
  window.history.replaceState(null, '', '/pages/activities.html?category=detective&q=線索座');
  render(<Activities />);
  expect(screen.getByRole('heading', { name: '互動學習' })).toBeTruthy();
  expect(screen.getByRole('link', { name: '黃金貓頭鷹雕像失竊事件' })).toBeTruthy();
  expect(screen.getByText('找到 1 個活動')).toBeTruthy();
});
it('老師工具在布告欄中先顯示 Google 登入，後端確認身分後才顯示功能', async () => {
  const fetcher = vi.fn(async (url: string, _options?: RequestInit) => url.endsWith('/session')
    ? Response.json({ signedIn: false, firebase }) : Response.json({ signedIn: true }));
  vi.stubGlobal('fetch', fetcher);
  render(<App />);
  expect(fetcher).not.toHaveBeenCalled();
  window.location.hash = '#teacher-tools';
  const shelf = within(await screen.findByRole('region', { name: '老師工具' }));
  const googleLogin = await shelf.findByRole<HTMLButtonElement>('button', { name: '使用 Google 登入' });
  expect(shelf.queryByRole('button', { name: '上傳素材' })).toBeNull();
  expect(fetcher.mock.calls).toHaveLength(1);
  expect(googleLogin.form?.method).toBe('post');
  expect(googleLogin.form?.getAttribute('action')).toBe('/api/teacher/start');
});

it('登入後才顯示上傳卡，登出立即收起管理功能', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/session')
    ? Response.json({ signedIn: true, firebase }) : Response.json(url.endsWith('/materials') ? [] : {})));
  localStorage.setItem('gh_upload_token', 'legacy-test-value');
  window.history.replaceState(null, '', '/#teacher-tools');
  render(<App />);
  const card = await screen.findByRole('button', { name: '上傳素材' });
  expect(screen.queryByLabelText('選擇檔案')).toBeNull();
  expect(localStorage.getItem('gh_upload_token')).toBeNull();
  fireEvent.click(card);
  expect(await screen.findByLabelText('選擇檔案')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '登出' }));
  expect(await screen.findByRole('button', { name: '使用 Google 登入' })).toBeTruthy();
  expect(screen.queryByLabelText('選擇檔案')).toBeNull();
});

const largeCatalog = [
  { ...categories[0], items: Array.from({ length: 28 }, (_, i) => ({
    title: '觀察練習 ' + (i + 1), path: 'sample-' + (i + 1), description: i === 27 ? '找出紙上的足跡' : '看看樹上的葉子'
  })) }, ...categories.slice(1), { ...categories[1], id: 'reading', title: '故事屋', items: [
    { path: 'book', title: '故事接龍', description: '一起編個故事。' }
  ] }, { ...categories[1], id: 'writing', title: '寫作練習', items: [] }
];
it('大型目錄限制每一組的預覽，搜尋涵蓋尚未顯示的名稱與說明', () => {
  render(<Activities catalog={largeCatalog}/>);
  const group = screen.getByRole('region', { name: '科學小實驗' });
  expect(within(group).getAllByRole('link')).toHaveLength(4);
  expect(within(group).getByRole('link', { name: '查看科學小實驗全部 28 個活動' }).getAttribute('href')).toBe('/activities/?category=science');
  expect(screen.getByRole('combobox', { name: '選擇活動分類' })).toBeTruthy();
  const input = screen.getByRole('searchbox');
  fireEvent.change(input, {target: {value: '觀察座 足跡'}});
  expect(screen.getByRole('link', { name: '觀察練習 28' })).toBeTruthy();
  expect(screen.getByText('找到 1 個活動')).toBeTruthy();
  expect(new URLSearchParams(location.search).get('q')).toBe('觀察座 足跡');
  fireEvent.change(input, {target: {value: '找不到的詞'}});
  fireEvent.click(screen.getByRole('button', { name: '清除搜尋' }));
  expect(document.activeElement).toBe(input);
  expect(screen.getByRole('region', { name: '故事屋' })).toBeTruthy();
});
it('開啟分享的分類分頁能接續閱讀；搜尋或清除時回到第一頁', () => {
  window.history.replaceState(null, '', '/pages/activities.html?category=science&q=觀察&page=2');
  render(<Activities catalog={largeCatalog}/>);
  const main = screen.getByRole('main');
  expect(within(main).getByRole('heading', {level: 1, name: '科學小實驗'})).toBeTruthy();
  expect(within(main).getByRole('link', { name: '觀察練習 13' })).toBeTruthy();
  expect(within(main).queryByRole('link', { name: '觀察練習 25' })).toBeNull();
  expect(within(main).getByRole('link', { name: '回活動目錄' }).getAttribute('href')).toBe('/activities/#science');
  expect(new URL(within(main).getByRole('link', { name: '下一頁' }).getAttribute('href')!, location.href).searchParams.get('page')).toBe('3');
  fireEvent.change(screen.getByRole('searchbox'), {target:{value:'足跡'}});
  expect(within(main).getByRole('link', {name:'觀察練習 28'})).toBeTruthy();
  expect(location.search).not.toContain('page=');
});
