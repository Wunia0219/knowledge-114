import { expect, it } from 'vitest';
import { cleanPageUrl, pageRoutes } from './page-routes';

it.each(['/', '/knowledge-114/'])('舊書籤與登入返回在 %s 下可重整及分享', base => {
  const clean = (path: string) => {
    const url = new URL(base + path, 'https://guild.example');
    cleanPageUrl(url, base);
    return url.pathname + url.search + url.hash;
  };
  for (const [id, route] of Object.entries(pageRoutes)) {
    expect(clean('pages/' + id + '.html')).toBe(base + route);
    expect(clean('pages/' + id)).toBe(base + route);
    expect(clean(route)).toBe(base + route);
  }
  expect(clean('index.html?code=fixture&state=fixture#main')).toBe(base);
  expect(clean('?code=fixture&authuser=0&scope=email#teacher-tools')).toBe(base + '#teacher-tools');
  expect(clean('?state=fixture&teacherError=expired#teacher-tools')).toBe(base + '?teacherError=expired#teacher-tools');
  expect(clean('pages/activities.html?category=games&q=owl&page=2&state=fixture#games')).toBe(base + 'activities/?category=games&q=owl&page=2#games');
  expect(clean('pages/magic-ink.html?prompt=none#experiment')).toBe(base + 'ink/#experiment');
});
