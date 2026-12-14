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
  Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async () => undefined });
});
afterEach(() => {
  cleanup();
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
  expect(container.querySelector('.spot-clock')).toBeNull();
  expect(screen.getByRole('button', { name: '遊戲首頁' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: '放大看' })).toBeNull();
  expect(screen.queryByText(/^(單人模式|左圖|右圖)$/)).toBeNull();
  expect(screen.getByText('已找 0／5')).toBeTruthy();
  pick('左圖', 10);
  expect(screen.getByText('已找 1／5')).toBeTruthy();
  expect(container.querySelectorAll('.spot-match')).toHaveLength(2);
  pick('右圖', 10);
  expect(screen.getByText('這一處已經找到了。')).toBeTruthy();
  expect(container.querySelectorAll('.spot-match')).toHaveLength(2);
  for (const x of [30, 50, 70, 90]) pick('右圖', x);
  expect(screen.getByText('五處都找到了！')).toBeTruthy();
  expect(container.querySelectorAll('.spot-match')).toHaveLength(10);
  for (const artwork of screen.getAllByRole('button', { name: /在[左右]圖找差異/ })) {
    expect(Array.from(artwork.querySelectorAll<HTMLElement>('.spot-match'), marker => marker.dataset.order))
      .toEqual(['1', '2', '3', '4', '5']);
  }
  await act(async () => { await vi.advanceTimersByTimeAsync(ROUND_FEEDBACK_MS); });
  expect(screen.getByRole('heading').textContent).not.toBe(title);
  expect(container.querySelectorAll('.spot-match')).toHaveLength(0);
});

it('音樂按鈕預留，全螢幕跟隨瀏覽器狀態且換關時維持', async () => {
  const { container } = render(<SpotTheDifference />);
  await click('單人模式');
  expect((screen.getByRole('button', { name: '音樂' }) as HTMLButtonElement).disabled).toBe(true);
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
  expect(container.querySelector('.spot-clock')).toBeNull();
  await click('第 1 組開始');
  const levelTitle = screen.getByRole('heading').textContent;
  expect(screen.getByText('第 1 組・第 1／1 關')).toBeTruthy();
  expect(screen.getByRole('button', { name: '放大看' })).toBeTruthy();
  expect(container.querySelector('.spot-clock')?.textContent).toBe('3:00');
  await act(async () => { await vi.advanceTimersByTimeAsync(COMPETITION_ROUND_MS); });
  expect(screen.getByText('時間到！')).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(ROUND_FEEDBACK_MS); });
  expect(screen.getByRole('heading', { name: '第 2 組準備' })).toBeTruthy();
  expect(container.querySelector('.spot-clock')).toBeNull();
  await click('第 2 組開始');
  expect(screen.getByRole('heading').textContent).toBe(levelTitle);
  expect(screen.getByText('第 2 組・第 1／2 關')).toBeTruthy();
  for (const x of [10, 30, 50, 70, 90]) pick('左圖', x);
  await act(async () => { await vi.advanceTimersByTimeAsync(ROUND_FEEDBACK_MS); });
  expect(screen.getByText('第 2 組・第 2／2 關')).toBeTruthy();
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
