// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SpotTheDifference } from './SpotTheDifference';
import { matchPoint, type DifferenceMask } from './levels';
import { COMPETITION_ROUND_MS, ROUND_FEEDBACK_MS, shuffleDeck } from './rules';

const { mask } = vi.hoisted(() => ({
  mask: {
    width: 100, height: 100, labels: Uint8Array.from({ length: 10_000 }, (_, index) =>
      index >= 5010 && index <= 5090 && index % 20 === 10 ? (index - 5010) / 20 + 1 : 0),
  },
}));
vi.mock('./levels', async importOriginal => ({
  ...await importOriginal<typeof import('./levels')>(),
  loadMask: async () => mask,
}));
vi.mock('./scene', () => ({ mountExhibit: async () => undefined }));

beforeEach(() => {
  vi.useFakeTimers();
  const playing = new WeakSet<HTMLMediaElement>();
  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(function (this: HTMLMediaElement) {
    return !playing.has(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (this: HTMLMediaElement) {
    playing.add(this);
    this.dispatchEvent(new Event('play'));
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    if (playing.delete(this)) this.dispatchEvent(new Event('pause'));
  });
  Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async () => undefined });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(document, 'exitFullscreen');
});

async function click(name: string) {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
}

function pick(panel: '左圖' | '右圖', x: number) {
  const area = screen.getByRole('button', { name: `在${panel}找差異` });
  area.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, toJSON() {} });
  fireEvent.click(area, { detail: 1, clientX: x, clientY: 50 });
}

it('單人模式忽略重複答案，對照圖同步標記，五處找齊後換一幅畫', async () => {
  const { container } = render(<SpotTheDifference />);
  await click('單人模式');
  const title = screen.getByRole('heading').textContent;
  expect(container.querySelector('.spot-round-timer')).toBeNull();
  expect(screen.getByRole('button', { name: '遊戲首頁' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: '放大看' })).toBeNull();
  expect(screen.queryByText(/^(單人模式|左圖|右圖)$/)).toBeNull();
  const progress = screen.getByText('已找到 0／5 處差異');
  expect(progress.classList.contains('spot-visually-hidden')).toBe(true);
  expect(container.querySelector('.spot-title-row')?.children).toHaveLength(1);
  pick('左圖', 10);
  expect(progress.textContent).toBe('已找到 1／5 處差異');
  expect(container.querySelectorAll('.spot-match')).toHaveLength(2);
  pick('右圖', 10);
  expect(screen.getByText('這一處已經找到了。')).toBeTruthy();
  expect(progress.textContent).toBe('已找到 1／5 處差異');
  expect(container.querySelectorAll('.spot-match')).toHaveLength(2);
  for (const [index, x] of [30, 50, 70, 90].entries()) {
    pick('右圖', x);
    expect(progress.textContent).toBe(`已找到 ${index + 2}／5 處差異`);
  }
  expect(screen.getByText('五處都找到了！')).toBeTruthy();
  expect(container.querySelectorAll('.spot-match')).toHaveLength(10);
  for (const artwork of screen.getAllByRole('button', { name: /在[左右]圖找差異/ })) {
    expect(Array.from(artwork.querySelectorAll<HTMLElement>('.spot-match'), marker => marker.dataset.order))
      .toEqual(['1', '2', '3', '4', '5']);
  }
  await act(async () => { await vi.advanceTimersByTimeAsync(ROUND_FEEDBACK_MS); });
  expect(screen.getByRole('heading').textContent).not.toBe(title);
  expect(screen.getByText('已找到 0／5 處差異')).toBeTruthy();
  expect(container.querySelectorAll('.spot-match')).toHaveLength(0);
});

it('大廳嘗試播放音樂，模式切換保留播放進度與暫停狀態', async () => {
  const play = vi.mocked(HTMLMediaElement.prototype.play);
  play.mockRejectedValueOnce(new DOMException('Autoplay blocked', 'NotAllowedError'));
  const { container } = render(<SpotTheDifference />);
  const track = container.querySelector('audio')!;
  expect(track.loop).toBe(true);
  expect(track.src).toMatch(/\/joyride\.mp3$/);
  expect(play).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: '音樂' })).toBeNull();
  fireEvent.click(screen.getByRole('heading'));
  expect(track.paused).toBe(false);
  expect(play).toHaveBeenCalledTimes(2);
  track.currentTime = 42;

  await click('單人模式');
  expect(container.querySelector('audio')).toBe(track);
  const musicButton = screen.getByRole('button', { name: '音樂' });
  expect(musicButton.getAttribute('aria-pressed')).toBe('true');
  const playingIcon = musicButton.querySelector('path')?.getAttribute('d');
  expect(playingIcon).toBeTruthy();
  expect(track.currentTime).toBe(42);
  expect(play).toHaveBeenCalledTimes(2);
  await click('音樂');
  expect(musicButton.getAttribute('aria-pressed')).toBe('false');
  expect(musicButton.querySelector('path')?.getAttribute('d')).not.toBe(playingIcon);
  await click('遊戲首頁');
  await click('競賽模式');
  expect(track.paused).toBe(true);
  expect(track.currentTime).toBe(42);
  expect(play).toHaveBeenCalledTimes(2);

  await click('音樂');
  await click('確認設定');
  await click('第 1 組開始');
  expect(container.querySelector('audio')).toBe(track);
  expect(track.paused).toBe(false);
  expect(track.currentTime).toBe(42);
  expect(play).toHaveBeenCalledTimes(3);
});

it('全螢幕跟隨瀏覽器狀態且換關時維持', async () => {
  const { container } = render(<SpotTheDifference />);
  await click('單人模式');
  const shell = container.querySelector('.spot-game-shell')!;
  let active: Element | null = null;
  const change = (element: Element | null) => {
    active = element;
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  Object.defineProperties(document, {
    fullscreenElement: { configurable: true, get: () => active },
    exitFullscreen: { configurable: true, value: async () => change(null) },
  });
  shell.requestFullscreen = vi.fn(async () => change(shell));

  await click('全螢幕');
  expect(screen.getByRole('button', { name: '退出全螢幕' })).toBeTruthy();
  for (const x of [10, 30, 50, 70, 90]) pick('左圖', x);
  await act(async () => { await vi.advanceTimersByTimeAsync(ROUND_FEEDBACK_MS); });
  await click('退出全螢幕');
  expect(screen.getByRole('button', { name: '全螢幕' })).toBeTruthy();
  expect(active).toBeNull();

  shell.requestFullscreen = vi.fn().mockRejectedValue(new Error('fullscreen denied'));
  await click('全螢幕');
  expect(shell.hasAttribute('data-expanded')).toBe(true);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(shell.hasAttribute('data-expanded')).toBe(false);
  expect(screen.getByRole('button', { name: '全螢幕' })).toBeTruthy();
});

it('競賽按各組人數進行，限時到後換關，下一組確認才開賽', async () => {
  const { container } = render(<SpotTheDifference />);
  await click('競賽模式');
  fireEvent.change(screen.getByRole('spinbutton', { name: '第 1 組人數' }), { target: { value: '1' } });
  await click('設定下一組');
  fireEvent.change(screen.getByRole('spinbutton', { name: '第 2 組人數' }), { target: { value: '2' } });
  await click('確認設定');
  expect(screen.getByRole('heading', { name: '第 1 組準備' })).toBeTruthy();
  expect(container.querySelector('.spot-round-timer')).toBeNull();
  await click('第 1 組開始');
  const levelTitle = screen.getByRole('heading').textContent;
  expect(screen.getByRole('group', { name: '第 1 組' })).toBeTruthy();
  expect(screen.getByRole('group', { name: '第 1 位，共 1 位' }).textContent).toBe('第1/1位');
  expect(screen.getByRole('status', { name: '累積分數' }).textContent).toBe('0');
  expect(screen.queryByRole('button', { name: '放大看' })).toBeNull();
  expect(container.querySelector('.spot-round-timer')?.textContent).toBe('3:00');
  expect(screen.queryByText('剩餘時間')).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_ROUND_MS); });
  expect(screen.getByText('時間到！')).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(ROUND_FEEDBACK_MS); });
  expect(screen.getByRole('heading', { name: '第 2 組準備' })).toBeTruthy();
  expect(container.querySelector('.spot-round-timer')).toBeNull();
  await click('第 2 組開始');
  expect(screen.getByRole('heading').textContent).toBe(levelTitle);
  expect(screen.getByRole('group', { name: '第 2 組' })).toBeTruthy();
  expect(screen.getByRole('group', { name: '第 1 位，共 2 位' }).textContent).toBe('第1/2位');
  for (const x of [10, 30, 50, 70, 90]) pick('左圖', x);
  await act(async () => { await vi.advanceTimersByTimeAsync(ROUND_FEEDBACK_MS); });
  expect(screen.getByRole('group', { name: '第 2 組' })).toBeTruthy();
  expect(screen.getByRole('group', { name: '第 2 位，共 2 位' }).textContent).toBe('第2/2位');
  for (const x of [10, 30, 50, 70, 90]) pick('左圖', x);
  await act(async () => { await vi.advanceTimersByTimeAsync(ROUND_FEEDBACK_MS); });
  expect(screen.getByRole('heading', { name: '競賽結束' })).toBeTruthy();
  await click('回到遊戲首頁');
  expect(screen.getByRole('button', { name: '單人模式' })).toBeTruthy();
});

it('分離相鄰答案，點在空白時只命中最近的像素', () => {
  const shape: DifferenceMask = { width: 5, height: 1, labels: Uint8Array.of(0, 1, 0, 2, 0) };
  expect(matchPoint(shape, { x: .5, y: .5 }, 0)).toBeUndefined();
  expect(matchPoint(shape, { x: .7, y: .5 }, 3)?.id).toBe(2);
  expect(matchPoint(shape, { x: .9, y: .5 }, 1)?.id).toBe(2);
  expect(shuffleDeck(['A', 'B'], 'B', () => 0)).toEqual(['A', 'B']);
});
