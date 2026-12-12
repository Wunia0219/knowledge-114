import { useEffect, useRef, useState } from 'react';
import { ForestArt, type ForestObject } from '../components/ForestArt';
import { Icon } from '../components/Icon';
import { VersionLabel } from '../components/VersionLabel';
import { pageHref } from '../page-routes';
import { categories, type Activity, type ActivityCategory } from '../content/navigation';

const art: Record<string, ForestObject> = { science: 'science', games: 'adventure' };
const pageSize = 12;
const scrollTolerance = 2;
const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase().trim();
const activityHref = (item: Activity) => pageHref(item.path);
const currentCategory = (id: string | null) => id === 'detective' ? 'games' : id;

function Entry({ item }: { item: Activity }) {
  return <><a className="entry-button" href={activityHref(item)} aria-describedby={'about-' + item.path}>{item.title}</a>
    <p id={'about-' + item.path}>{item.description}</p></>;
}

function ActivityShelf({ category, moreHref }: { category: ActivityCategory; moreHref: string }) {
  const previewSize = category.id === 'games' ? 4 : 3;
  const track = useRef<HTMLUListElement>(null);
  const [position, setPosition] = useState({ canGoLeft: false, canGoRight: false });
  const trackId = category.id + '-activities';

  useEffect(() => {
    const list = track.current;
    if (!list) return;
    function updatePosition() {
      if (!list) return;
      const canGoLeft = list.scrollLeft > scrollTolerance;
      const canGoRight = list.scrollWidth - list.clientWidth - list.scrollLeft > scrollTolerance;
      setPosition(previous => previous.canGoLeft === canGoLeft && previous.canGoRight === canGoRight
        ? previous : { canGoLeft, canGoRight });
    }
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(updatePosition);
    observer?.observe(list);
    list.addEventListener('scroll', updatePosition, { passive: true });
    updatePosition();
    return () => {
      observer?.disconnect();
      list.removeEventListener('scroll', updatePosition);
    };
  }, []);

  function move(direction: -1 | 1) {
    const list = track.current;
    const first = list?.firstElementChild as HTMLElement | null;
    if (!list || !first) return;
    const end = list.scrollWidth - list.clientWidth;
    const stops = Array.from(list.children, card => Math.min(end, (card as HTMLElement).offsetLeft - first.offsetLeft));
    if (direction < 0) stops.reverse();
    const next = stops.find(stop => direction * (stop - list.scrollLeft) > scrollTolerance);
    if (next !== undefined) list.scrollTo({ left: next });
  }

  return <section className="catalog-group" data-category={category.id} aria-labelledby={category.id}>
    <header className="catalog-group-head">
      <div><p>{category.starName}</p><h2 id={category.id} tabIndex={-1}>{category.title}</h2></div>
    </header>
    <ul className="catalog-track" id={trackId} ref={track}>
      {category.items.slice(0, previewSize).map(item => <li key={item.path}>
        <a className={'catalog-card' + (item.cover?.layout === 'corner' ? ' catalog-card-corner' : '')} href={activityHref(item)} aria-labelledby={'title-' + item.path} aria-describedby={'about-' + item.path}>
          <span className={'catalog-card-art' + (item.cover?.layout === 'full-bleed' ? ' catalog-card-art-bleed' : '')}>
            {item.cover ? <img src={import.meta.env.BASE_URL + 'assets/images/' + item.cover.path} alt="" loading="lazy" decoding="async" /> :
              !item.textOnly && <ForestArt name={art[category.id] ?? 'library'} />}
          </span>
          <div className="catalog-card-body">
            <h3 id={'title-' + item.path}>{item.title}</h3>
            <p id={'about-' + item.path}>{item.description}</p>
            <span className="catalog-card-arrow" aria-hidden="true"><Icon name="chevronRight" /></span>
          </div>
        </a>
      </li>)}
    </ul>
    <div className="catalog-group-actions">
      {category.items.length > previewSize && <a className="catalog-more station-action" href={moreHref} aria-label={`查看${category.title}全部 ${category.items.length} 個活動`}>查看全部 {category.items.length} 個活動</a>}
      {category.items.length > 1 && <div className="catalog-scroll-buttons">
        <button className="catalog-scroll-button station-action" type="button" aria-controls={trackId} aria-label={`${category.title}向左捲動`} aria-disabled={!position.canGoLeft} onClick={() => move(-1)}><Icon name="chevronLeft" /></button>
        <button className="catalog-scroll-button station-action" type="button" aria-controls={trackId} aria-label={`${category.title}向右捲動`} aria-disabled={!position.canGoRight} onClick={() => move(1)}><Icon name="chevronRight" /></button>
      </div>}
    </div>
  </section>;
}

export function Activities({ catalog = categories }: { catalog?: ActivityCategory[] }) {
  const base = import.meta.env.BASE_URL;
  const directory = pageHref('activities');
  const params = new URLSearchParams(window.location.search);
  const group = catalog.find(category => category.id === currentCategory(params.get('category')));
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const input = useRef<HTMLInputElement>(null);
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const entries = catalog.flatMap(category => category.items.map(item => ({ category, item })));
  const results = entries.filter(({ category, item }) => (!group || category === group) &&
    words.every(word => normalize([category.title, category.starName, item.title, item.description, item.keywords].join(' ')).includes(word)));
  const browsing = !group && !words.length;
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.get('page'))) || 1));
  function url(categoryId?: string, value = '', number = 1) {
    const search = new URLSearchParams();
    if (categoryId) search.set('category', categoryId);
    if (value.trim()) search.set('q', value);
    if (number > 1) search.set('page', String(number));
    return directory + (search.size ? '?' + search.toString() : '');
  }
  function changeQuery(value: string) {
    window.history.replaceState(window.history.state, '', url(group?.id, value));
    setQuery(value);
  }
  useEffect(() => {
    const focusCategory = () => {
      const id = currentCategory(window.location.hash.slice(1));
      if (!id || !catalog.some(category => category.id === id)) return;
      const heading = document.getElementById(id);
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'nearest' });
    };
    focusCategory();
    window.addEventListener('hashchange', focusCategory);
    return () => window.removeEventListener('hashchange', focusCategory);
  }, [catalog]);

  return <div className="station-page catalog-page">
    <a className="skip-link" href="#main">跳至主要內容</a>
    <header className="index-head">
      <a className="catalog-brand" href={base} aria-label="暮光森林學習驛站首頁">暮光森林 <small>學習驛站</small></a>
    </header>
    <main id="main" tabIndex={-1} className="catalog-main">
      <header className="catalog-intro">
        <div>{group && <a className="catalog-back station-action" href={directory + '#' + group.id}>回活動目錄</a>}
          <h1>{group?.title ?? '學習活動'}</h1>
          <p className="catalog-invite">{group?.description ?? '做個實驗、玩場遊戲，或和同學破一樁案子。'}</p>
        </div>
        <div className="catalog-tools">
          <label className="catalog-search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/></svg>
            <input ref={input} type="search" aria-label={group ? '搜尋這個分類' : '搜尋全部活動'} placeholder={group ? '在這個分類裡找活動' : '輸入活動名稱或關鍵字'} value={query} onChange={event => changeQuery(event.target.value)} />
          </label>
          {catalog.length > 3 && <select aria-label="選擇活動分類" value={group?.id ?? ''} onChange={e => window.location.assign(url(e.target.value, query))}>
            <option value="">全部分類</option>{catalog.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>}
        </div>
      </header>
      <p className="catalog-count" role="status">{browsing ? `${catalog.length} 個分類・${entries.length} 個活動` : words.length ? `找到 ${results.length} 個活動` : `共 ${results.length} 個活動`}</p>
      {browsing ? <div className="catalog-groups">{catalog.map(category =>
        <ActivityShelf key={category.id} category={category} moreHref={url(category.id)} />
      )}</div> : results.length ? <>
        <ul className="catalog-results">{results.slice((page - 1) * pageSize, page * pageSize).map(({ category, item }) =>
          <li key={item.path}>{!group && <small>{category.title}</small>}<Entry item={item}/></li>)}</ul>
        {pages > 1 && <nav className="catalog-pager" aria-label="活動分頁">
          {page > 1 && <a className="catalog-more station-action" href={url(group?.id, query, page - 1)}>上一頁</a>}
          <span>第 {page} 頁，共 {pages} 頁</span>
          {page < pages && <a className="catalog-more station-action" href={url(group?.id, query, page + 1)}>下一頁</a>}
        </nav>}
      </> : <div className="catalog-empty"><h2>還沒找到活動</h2><p>{group ? '試試別的關鍵字，或回活動目錄找找。' : '試試「魔法」或「墨水」，也可以再看一次所有活動。'}</p>
        {words.length > 0 && <button type="button" className="catalog-more station-action" onClick={() => { changeQuery(''); input.current?.focus(); }}>清除搜尋</button>}</div>}
    </main>
    <footer className="index-foot"><nav aria-label="其他入口">
      <a href={base}>回首頁</a><a href={base + '#downloads'}>素材下載</a><a href={base + '#teacher-tools'}>老師工具</a>
    </nav><VersionLabel /></footer>
  </div>;
}
