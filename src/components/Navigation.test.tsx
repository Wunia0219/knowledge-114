// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { PageLayout } from './PageLayout';

afterEach(cleanup);

test('直接開啟教材仍有固定的活動上層，網站名稱另連首頁', () => {
  render(<PageLayout activityTitle="魔法工坊" activityCategory="games"><h1>魔法工坊</h1></PageLayout>);
  const trail = screen.getByRole('navigation', { name: '目前位置' });
  expect(within(trail).getByRole('link', { name: '← 回冒險座' }).getAttribute('href')).toBe('/activities/#games');
  expect(within(trail).getByText('魔法工坊').getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('link', { name: /暮光森林/ }).getAttribute('href')).toBe('/');
  expect(screen.queryByRole('switch', { name: '深色模式' })).toBeNull();
  expect(within(screen.getByRole('navigation', { name: '主要導覽' })).getByRole('link', { name: '學習活動' }).getAttribute('aria-current')).toBe('page');
});

test('頁尾的老師工具連到公會布告欄', () => {
  render(<PageLayout><h1>教材</h1></PageLayout>);
  expect(screen.getByRole('link', { name: '老師工具' }).getAttribute('href')).toBe('/#teacher-tools');
});
