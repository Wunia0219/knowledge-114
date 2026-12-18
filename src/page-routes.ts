export const pageRoutes = {
  activities: 'activities/',
  downloads: 'materials/',
  'magic-workshop': 'workshop/',
  'side-scroller': 'library/',
  'spot-the-difference': 'spot-the-difference/',
  'creature-duel': 'creature-duel/',
  'detective-golden-owl': 'owl/',
  'water-acid-base': 'acid-base/',
  'magic-ink': 'ink/',
} as const;

export function pageHref(id: string, base = import.meta.env.BASE_URL) {
  return Object.hasOwn(pageRoutes, id) ? base + pageRoutes[id as keyof typeof pageRoutes] : base + 'pages/' + encodeURIComponent(id) + '.html';
}

// Only called on public HTML pages, after the server has processed any OAuth callback.
export function cleanPageUrl(url: URL, base: string) {
  if (!url.pathname.startsWith(base)) return;
  const path = url.pathname.slice(base.length);
  for (const [id, route] of Object.entries(pageRoutes)) {
    if ([`pages/${id}.html`, `pages/${id}`, `pages/${id}/`, route.slice(0, -1), route + 'index.html'].includes(path)) {
      url.pathname = base + route;
      break;
    }
  }
  if (path === 'index.html') url.pathname = base;
  if (url.pathname === base && url.hash === '#main') url.hash = '';
  const keep = url.pathname === base + pageRoutes.activities ? ['category', 'q', 'page']
    : url.pathname === base && url.hash === '#teacher-tools' ? ['teacherError'] : [];
  for (const key of new Set(url.searchParams.keys())) {
    if (!keep.includes(key)) url.searchParams.delete(key);
  }
}

export function tidyAddressBar() {
  const url = new URL(window.location.href);
  cleanPageUrl(url, import.meta.env.BASE_URL);
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
}
