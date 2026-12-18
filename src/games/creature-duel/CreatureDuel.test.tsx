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

it('每隻精靈的配招獨立保存，重開後用更換過的技能結算勝負', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.useFakeTimers();
  const first = render(<CreatureDuel />);
  const bag = within(screen.getByRole('complementary', { name: '戰前背包' }));
  fireEvent.click(bag.getByRole('button', { name: /溪流飛羽/ }));
  fireEvent.click(screen.getByRole('button', { name: /^2，/ }));
  fireEvent.click(bag.getByRole('button', { name: /喘息/ }));
  fireEvent.click(bag.getByRole('button', { name: /芽甲獸/ }));
  expect(screen.getByRole('button', { name: /^1，嫩芽抽擊/ })).toBeTruthy();
  first.unmount();

  render(<CreatureDuel />);
  fireEvent.click(screen.getByRole('button', { name: '戰前背包', expanded: false }));
  expect(screen.getByRole('button', { name: '回戰場', expanded: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: /^2，喘息/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /^3，波紋拍擊/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '開始練習戰' }));
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: '出招指令' }));
  expect(screen.getByRole('button', { name: '戰鬥紀錄', expanded: false })).toBeTruthy();
  const hp = screen.getByRole('progressbar', { name: '炭咩咩體力' });
  fireEvent.keyDown(window, { key: '1' });
  expect(Number(hp.getAttribute('aria-valuenow'))).toBeLessThan(101);
  expect(screen.getByRole('button', { name: '1，溪流飛羽，PP 2/3' }).getAttribute('aria-disabled')).toBe('true');
  act(() => vi.advanceTimersByTime(170));
  fireEvent.keyDown(window, { key: '1' });
  act(() => vi.advanceTimersByTime(170));
  fireEvent.keyDown(window, { key: '1' });
  expect(hp.getAttribute('aria-valuenow')).toBe('0');
  fireEvent.click(screen.getByRole('button', { name: '較早的戰鬥紀錄' }));
  expect(within(screen.getByRole('list', { name: '回合行動' })).getByText(/登場了/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '較新的戰鬥紀錄' }));
  expect(within(screen.getByRole('list', { name: '回合行動' })).queryByText(/登場了/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '回戰前背包' }));
  expect(screen.getByRole('button', { name: '回戰場', expanded: true })).toBeTruthy();
  expect(hp.getAttribute('aria-valuenow')).toBe('101');
  expect(screen.getByRole('button', { name: '1，溪流飛羽' })).toBeTruthy();
});

it('對手出招前退出並重開，上一場計時器不會結算新的一場', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.useFakeTimers();
  render(<CreatureDuel />);
  fireEvent.click(screen.getByRole('button', { name: '開始練習戰' }));
  fireEvent.keyDown(window, { key: '1' });
  fireEvent.click(screen.getByRole('button', { name: '結束練習・回背包' }));
  fireEvent.click(screen.getByRole('button', { name: '開始練習戰' }));
  act(() => vi.advanceTimersByTime(600));
  expect(screen.getByRole('progressbar', { name: '滴羽鳥體力' }).getAttribute('aria-valuenow')).toBe('96');
  expect(within(screen.getByRole('list', { name: '回合行動' })).getAllByRole('listitem')).toHaveLength(1);
});
