// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CreatureDuel } from './CreatureDuel';

vi.mock('./scene', () => ({ mountDuelScene: async () => () => {} }));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('大廳可進入背包，重開後以保存的精靈和配招直接挑戰 Boss', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.useFakeTimers();
  const first = render(<CreatureDuel />);
  expect(screen.getByRole('heading', { name: '對戰大廳' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '背包' }));
  const bag = within(screen.getByRole('complementary', { name: '背包' }));
  fireEvent.click(bag.getByRole('button', { name: /炭咩咩/ }));
  fireEvent.click(bag.getByRole('button', { name: /炭輪猛撞/ }));
  fireEvent.click(screen.getByRole('button', { name: /^2，/ }));
  fireEvent.click(bag.getByRole('button', { name: /喘息/ }));
  fireEvent.click(bag.getByRole('button', { name: /芽甲獸/ }));
  expect(screen.getByRole('button', { name: /^1，嫩芽抽擊/ })).toBeTruthy();
  fireEvent.click(bag.getByRole('button', { name: /炭咩咩/ }));
  fireEvent.click(bag.getByRole('button', { name: '完成配招' }));
  first.unmount();

  render(<CreatureDuel />);
  fireEvent.click(screen.getByRole('button', { name: 'Boss 戰' }));
  expect(document.activeElement).toBe(screen.getByRole('button', { name: /^1，炭輪猛撞/ }));
  expect(screen.getByRole('button', { name: /^2，喘息/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /^3，暖角火星/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: '戰鬥紀錄', expanded: false })).toBeTruthy();
  const hp = screen.getByRole('progressbar', { name: '森盾甲獸體力' });
  expect(hp.getAttribute('aria-valuenow')).toBe('136');
  fireEvent.keyDown(window, { key: '1' });
  expect(Number(hp.getAttribute('aria-valuenow'))).toBeLessThan(136);
  expect(screen.getByRole('button', { name: '1，炭輪猛撞，PP 2/3' }).getAttribute('aria-disabled')).toBe('true');
  act(() => vi.advanceTimersByTime(170));
  fireEvent.keyDown(window, { key: '1' });
  act(() => vi.advanceTimersByTime(170));
  fireEvent.keyDown(window, { key: '3' });
  act(() => vi.advanceTimersByTime(170));
  fireEvent.keyDown(window, { key: '1' });
  expect(hp.getAttribute('aria-valuenow')).toBe('0');
  expect(screen.queryByRole('complementary', { name: '戰鬥紀錄' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '戰鬥紀錄', expanded: false }));
  fireEvent.click(screen.getByRole('button', { name: '較早的戰鬥紀錄' }));
  fireEvent.click(screen.getByRole('button', { name: '較早的戰鬥紀錄' }));
  expect(within(screen.getByRole('list', { name: '回合行動' })).getByText(/登場了/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '較新的戰鬥紀錄' }));
  expect(within(screen.getByRole('list', { name: '回合行動' })).queryByText(/登場了/)).toBeNull();
  fireEvent.keyDown(screen.getByRole('button', { name: '收起' }), { key: 'Escape' });
  expect(screen.queryByRole('complementary', { name: '戰鬥紀錄' })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '戰鬥紀錄', expanded: false }));
  fireEvent.click(screen.getByRole('button', { name: '再挑戰一次' }));
  expect(hp.getAttribute('aria-valuenow')).toBe('136');
  expect(screen.getByRole('button', { name: '1，炭輪猛撞，PP 3/3' })).toBeTruthy();
});

it('對手出招前退出並重開，上一場計時器不會結算新的一場', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.useFakeTimers();
  render(<CreatureDuel />);
  fireEvent.click(screen.getByRole('button', { name: 'Boss 戰' }));
  fireEvent.keyDown(window, { key: '1' });
  fireEvent.click(screen.getByRole('button', { name: '撤退' }));
  fireEvent.click(screen.getByRole('button', { name: 'Boss 戰' }));
  act(() => vi.advanceTimersByTime(600));
  expect(screen.getByRole('progressbar', { name: '滴羽鳥體力' }).getAttribute('aria-valuenow')).toBe('96');
  fireEvent.click(screen.getByRole('button', { name: '戰鬥紀錄', expanded: false }));
  expect(within(screen.getByRole('list', { name: '回合行動' })).getAllByRole('listitem')).toHaveLength(1);
});

it('競技入口顯示共用戰鬥畫面，但預覽不受按鈕或鍵盤出招影響', () => {
  render(<CreatureDuel />);
  fireEvent.click(screen.getByRole('button', { name: '競技' }));
  expect(screen.getByRole('main', { name: '競技預覽' })).toBeTruthy();
  const target = screen.getByRole('progressbar', { name: '炭咩咩體力' });
  fireEvent.keyDown(window, { key: '1' });
  fireEvent.click(screen.getByRole('button', { name: /^1，波紋拍擊/ }));
  expect(target.getAttribute('aria-valuenow')).toBe('101');
  fireEvent.click(screen.getByRole('button', { name: '回大廳' }));
  expect(screen.getByRole('heading', { name: '對戰大廳' })).toBeTruthy();
});
