import { lazy, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { pageHref } from '../page-routes';
import { gameEntrances } from '../content/gameEntrances';
import { scienceEntrances } from '../content/scienceEntrances';
import { downloadMaterial, downloadURL, fileFormat, formatSize, type Material } from '../features/materials/api';
import { useMaterials } from '../features/materials/useMaterials';
import { NoticeInk } from './NoticeInk';
import { ShelfHeader } from './ShelfHeader';
import '../styles/lobby-games.css';

const base = import.meta.env.BASE_URL;
const art = base + 'assets/images/site/lobby-';
const tolerance = 2;
const shelves = {
  games: { title: '學習小遊戲', cardLabel: '張遊戲卡', entries: gameEntrances },
  science: { title: '科學小實驗', cardLabel: '張實驗卡', entries: scienceEntrances },
  downloads: { title: '素材下載', cardLabel: '份素材', entries: [] },
};

type CardShelf = keyof typeof shelves;
export type ShelfCategory = CardShelf | 'teacher-tools';
const TeacherTools = lazy(() => import('./TeacherTools'));

function stops(rail: HTMLUListElement) {
  const maximum = rail.scrollWidth - rail.clientWidth;
  const left = rail.firstElementChild?.getBoundingClientRect().left ?? 0;
  const scale = rail.getBoundingClientRect().width / rail.offsetWidth || 1;
  return Array.from(rail.children, card => Math.min(maximum, (card.getBoundingClientRect().left - left) / scale));
}

function DownloadCard({ file }: { file: Material }) {
  const request = useRef<AbortController | null>(null);
  const [status, setStatus] = useState('');
  useEffect(() => () => request.current?.abort(), []);

  async function download(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus('正在下載…');
    try {
      await downloadMaterial(file, controller.signal);
      if (!controller.signal.aborted) setStatus('');
    } catch {
      if (!controller.signal.aborted) setStatus('下載失敗，請再試一次。');
    } finally {
      request.current = null;
    }
  }

  return <li>
    <a className="lobby-game-card lobby-material-card" aria-label={`下載 ${file.name}`} title={file.name} href={downloadURL(file.name)}
      download={file.name} target="_blank" rel="noopener" onClick={event => void download(event)}
      style={{ '--game-paper': `url("${art}magic-ink-paper-v1.webp")` } as CSSProperties}>
      <span className="lobby-material-art"><NoticeInk notice="downloads" /></span>
      <span className="lobby-material-copy">
        <strong>{file.name}</strong>
        <small aria-live="polite">{status || [fileFormat(file.name), formatSize(file.size), '下載'].filter(Boolean).join(' · ')}</small>
      </span>
    </a>
  </li>;
}

export default function LobbyShelf({ category }: { category: ShelfCategory }) {
  if (category === 'teacher-tools') return <TeacherTools />;
  return <CardShelfContent category={category} />;
}

function CardShelfContent({ category }: { category: CardShelf }) {
  const shelf = shelves[category];
  const showingDownloads = category === 'downloads';
  const materials = useMaterials(showingDownloads);
  const title = useRef<HTMLHeadingElement>(null);
  const rail = useRef<HTMLUListElement>(null);
  const drag = useRef<{ pointer: number; startX: number; left: number; zoom: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const [position, setPosition] = useState({ previous: false, next: false });

  function updatePosition() {
    const list = rail.current;
    if (!list) return;
    const previous = list.scrollLeft > tolerance;
    const next = list.scrollLeft + list.clientWidth < list.scrollWidth - tolerance;
    setPosition(current => current.previous === previous && current.next === next ? current : { previous, next });
  }

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    if (!rail.current) return;
    updatePosition();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(updatePosition);
    observer?.observe(rail.current);
    return () => observer?.disconnect();
  }, []);

  useEffect(updatePosition, [materials.files]);

  function move(direction: -1 | 1) {
    const list = rail.current;
    if (!list) return;
    const positions = stops(list);
    if (direction < 0) positions.reverse();
    const left = positions.find(stop => direction * (stop - list.scrollLeft) > tolerance);
    if (left !== undefined) list.scrollTo({ left });
  }

  function startDrag(event: PointerEvent<HTMLUListElement>) {
    skipClick.current = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const list = event.currentTarget;
    drag.current = {
      pointer: event.pointerId, startX: event.clientX, left: list.scrollLeft,
      zoom: list.getBoundingClientRect().width / list.offsetWidth || 1, moved: false,
    };
  }

  function updateDrag(event: PointerEvent<HTMLUListElement>) {
    const state = drag.current;
    if (!state || state.pointer !== event.pointerId) return;
    const delta = event.clientX - state.startX;
    const list = event.currentTarget;
    if (!state.moved && Math.abs(delta) < 7) return;
    if (!state.moved) {
      state.moved = true;
      list.dataset.dragging = '';
      list.setPointerCapture(event.pointerId);
    }
    list.scrollLeft = state.left - delta / state.zoom;
  }

  function endDrag(event: PointerEvent<HTMLUListElement>) {
    const state = drag.current;
    if (!state || state.pointer !== event.pointerId) return;
    drag.current = null;
    if (!state.moved) return;
    skipClick.current = true;
    const list = event.currentTarget;
    const position = list.scrollLeft;
    const nearest = stops(list).reduce((best, stop) =>
      Math.abs(stop - position) < Math.abs(best - position) ? stop : best, 0);
    delete list.dataset.dragging;
    list.scrollTo({ left: nearest });
  }

  return <section className="lobby-games" data-category={category} aria-labelledby={category}
    style={{ '--game-button-art': `url("${art}game-button-v1.webp")` } as CSSProperties}>
    <ShelfHeader id={category} title={shelf.title} heading={title}>
        <button className="lobby-game-button" type="button" disabled={!position.previous} onClick={() => move(-1)} aria-label={'上一' + shelf.cardLabel}>
          <span className="lobby-game-button-arrow" aria-hidden="true" />
        </button>
        <button className="lobby-game-button" type="button" disabled={!position.next} onClick={() => move(1)} aria-label={'下一' + shelf.cardLabel}>
          <span className="lobby-game-button-arrow" data-right aria-hidden="true" />
        </button>
    </ShelfHeader>
    {showingDownloads && materials.loading && <p className="lobby-material-message" role="status">正在載入素材…</p>}
    {showingDownloads && materials.error && <div className="lobby-material-message">
      <p role="alert">{materials.error}</p>
      <button className="lobby-game-button lobby-material-retry" type="button" onClick={() => void materials.reload()}>重新載入</button>
    </div>}
    {showingDownloads && !materials.loading && !materials.error && !materials.files.length &&
      <p className="lobby-material-message" role="status">目前沒有可下載的素材。</p>}
    <ul className="lobby-games-list" ref={rail} onScroll={updatePosition}
      onPointerDown={startDrag} onPointerMove={updateDrag} onPointerUp={endDrag}
      onPointerCancel={endDrag} onLostPointerCapture={endDrag}
      onPointerLeave={event => { if (!drag.current?.moved) endDrag(event); }}
      onDragStart={event => event.preventDefault()}
      onClickCapture={event => { if (skipClick.current && event.detail !== 0) event.preventDefault(); }}>
      {showingDownloads ? materials.files.map(file => <DownloadCard key={file.name} file={file} />) : shelf.entries.map(({ title, path, lobbyPreview, cover }) => {
        const preview = lobbyPreview ? art + lobbyPreview : cover && base + 'assets/images/' + cover.path;
        return <li key={path}>
          <a className={preview ? 'lobby-game-card' : 'lobby-game-card lobby-game-card-text'} href={pageHref(path)}
            style={{ '--game-paper': `url("${art}${lobbyPreview ? path : 'magic-workshop'}-paper-v1.webp")` } as CSSProperties}>
            {preview && <img src={preview} alt="" width="432" height="270" decoding="async" draggable={false} />}
            <strong>{title}</strong>
          </a>
        </li>;
      })}
    </ul>
  </section>;
}
