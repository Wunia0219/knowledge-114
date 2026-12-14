import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type KeyboardEvent } from 'react';
import { Icon } from '../../components/Icon';
import { art, loadMask, matchPoint, type DifferenceMask, type Level, type Match, type Point } from './levels';
import { COMPETITION_ROUND_MS, DIFFERENCES, ROUND_FEEDBACK_MS, secondsLeft } from './rules';
import { mountExhibit } from './scene';
import './gallery.css';

const sides = ['左圖', '右圖'] as const;
const directions: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
};
const center = { x: .5, y: .5 };
const coordinateStyle = ({ x, y }: Point) => ({ left: `${x * 100}%`, top: `${y * 100}%` });
const unit = (n: number) => Math.max(.001, Math.min(.999, n));

interface PaintingProps {
  level: Level;
  side: number;
  found: Match[];
  playable: boolean;
  onGuess(point: Point, radius: number): void;
}

function Painting({ level, side, found, playable, onGuess }: PaintingProps) {
  const [cursor, setCursor] = useState(center);
  const pointerType = useRef('');

  function move(event: KeyboardEvent<HTMLButtonElement>) {
    const delta = directions[event.key];
    if (!delta || !playable) return;
    event.preventDefault();
    const step = event.shiftKey ? .008 : .035;
    setCursor(point => ({ x: unit(point.x + delta.x * step), y: unit(point.y + delta.y * step) }));
  }

  function guess(event: MouseEvent<HTMLButtonElement>) {
    if (!playable) return;
    const box = event.currentTarget.getBoundingClientRect();
    const point = event.detail === 0 ? cursor : {
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.height,
    };
    if (event.detail !== 0) setCursor({ x: unit(point.x), y: unit(point.y) });
    const tolerance = pointerType.current === 'touch' ? 11 : 6;
    const radius = Math.max(2, Math.min(30, Math.round(tolerance * level.width / box.width)));
    onGuess(point, radius);
  }

  return <div className="spot-artboard">
    <img src={art + level.panels[side]} width={level.width} height={level.height} alt="" draggable={false} />
    <button type="button" className="spot-hit-area" aria-label={`在${sides[side]}找差異`}
      aria-describedby="spot-keyboard" aria-disabled={!playable}
      onPointerDown={event => { pointerType.current = event.pointerType; }}
      onKeyDown={move} onClick={guess}>
      <span className="spot-crosshair" style={coordinateStyle(cursor)} aria-hidden="true" />
      {found.map((match, i) =>
        <span key={match.id} className="spot-match" data-order={i + 1} style={coordinateStyle(match)} aria-hidden="true">{i + 1}</span>)}
    </button>
  </div>;
}

type ReadyRound = {
  phase: 'playing' | 'cleared' | 'timeout';
  deadline: number | null;
  remaining: number;
  found: Match[];
  message: string;
};
type Round = { phase: 'loading' | 'error' } | ReadyRound;
export interface ExhibitFullscreen {
  active: boolean;
  toggle(): void;
}
interface ExhibitBoardProps {
  level: Level;
  competition?: { group: number; round: number; rounds: number };
  fullscreen: ExhibitFullscreen;
  onReturn(): void;
  onComplete(): void;
}

export function ExhibitBoard({ level, competition, fullscreen, onReturn, onComplete }: ExhibitBoardProps) {
  const stage = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const detail = useRef<HTMLDialogElement>(null);
  const maskRef = useRef<DifferenceMask | null>(null);
  const [round, setRound] = useState<Round>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [canvasReady, setCanvasReady] = useState(false);
  const [zoomSide, setZoomSide] = useState<number | null>(null);
  const timed = Boolean(competition);
  const resolved = round.phase === 'cleared' || round.phase === 'timeout';
  const playable = round.phase === 'playing';
  const found = 'found' in round ? round.found : [];
  const clock = 'remaining' in round ? round.remaining : COMPETITION_ROUND_MS / 1000;
  const deadline = playable ? round.deadline : null;
  const timeLabel = `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, '0')}`;
  const fullscreenLabel = fullscreen.active ? '退出全螢幕' : '全螢幕';

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  useEffect(() => {
    const host = stage.current;
    const canvas = host?.querySelector<HTMLDivElement>('.spot-exhibit-canvas');
    if (!host || !canvas) return;
    const controller = new AbortController();
    const { signal } = controller;
    const paintings = Array.from(host.querySelectorAll('img'));
    void Promise.all([loadMask(level, signal), ...paintings.map(painting => painting.decode())])
      .then(([mask]) => {
        if (signal.aborted) return;
        maskRef.current = mask;
        setRound({
          phase: 'playing', deadline: timed ? Date.now() + COMPETITION_ROUND_MS : null,
          remaining: COMPETITION_ROUND_MS / 1000, found: [], message: '',
        });
        return mountExhibit(canvas, paintings, signal, setCanvasReady)
          .catch(() => { if (!signal.aborted) setCanvasReady(false); });
      })
      .catch(() => { if (!signal.aborted) setRound({ phase: 'error' }); });
    return () => { controller.abort(); maskRef.current = null; };
  }, [attempt, level, timed]);

  useEffect(() => {
    if (deadline === null) return;
    function tick() {
      const now = Date.now();
      setRound(current => {
        if (current.phase !== 'playing' || current.deadline === null) return current;
        const remaining = secondsLeft(current.deadline, now);
        return remaining === 0 ? { ...current, remaining, phase: 'timeout', message: '時間到！' }
          : remaining === current.remaining ? current : { ...current, remaining };
      });
    }
    const timer = window.setInterval(tick, 200);
    window.addEventListener('focus', tick);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', tick); };
  }, [deadline]);

  useEffect(() => {
    if (!resolved) return;
    const next = window.setTimeout(onComplete, ROUND_FEEDBACK_MS);
    return () => window.clearTimeout(next);
  }, [resolved, onComplete]);

  function guess(point: Point, radius: number) {
    const mask = maskRef.current;
    if (!mask) return;
    const match = matchPoint(mask, point, radius);
    const now = Date.now();
    setRound(current => {
      if (current.phase !== 'playing') return current;
      if (current.deadline !== null && now >= current.deadline) {
        return { ...current, phase: 'timeout', remaining: 0, message: '時間到！' };
      }
      if (!match) return { ...current, message: '這裡一樣，再看看。' };
      if (current.found.some(hit => hit.id === match.id)) return { ...current, message: '這一處已經找到了。' };
      const next = [...current.found, match];
      const cleared = next.length === DIFFERENCES;
      return { ...current, found: next, phase: cleared ? 'cleared' : 'playing',
        message: cleared ? '五處都找到了！' : `找到第 ${next.length} 處！` };
    });
  }

  function retry() {
    setRound({ phase: 'loading' });
    setCanvasReady(false);
    setAttempt(value => value + 1);
  }

  const painting = { level, playable, found, onGuess: guess };
  return <main className="spot-gallery spot-gallery-room" data-timed={timed || undefined} aria-labelledby="spot-round-title"
    style={{ '--spot-painting-ratio': level.width / level.height } as CSSProperties}>
    <header className="spot-toolbar">
      <button type="button" className="spot-paper-button" onClick={onReturn}><Icon name="back" />遊戲首頁</button>
      {timed && <div className="spot-clock" aria-label={playable || resolved ? `剩餘 ${clock} 秒` : '準備計時'}>
        {playable || resolved ? timeLabel : '–:––'}
      </div>}
      <div className="spot-toolbar-actions">
        <button type="button" className="spot-paper-button" aria-label="音樂" title="音樂尚未開放" disabled>
          <Icon name="music" /><span className="spot-toolbar-label">音樂</span>
        </button>
        <button type="button" className="spot-paper-button" aria-label={fullscreenLabel} title={fullscreenLabel} onClick={fullscreen.toggle}>
          <Icon name={fullscreen.active ? 'exitFullscreen' : 'fullscreen'} /><span className="spot-toolbar-label">{fullscreenLabel}</span>
        </button>
      </div>
    </header>
    <div className="spot-heading">
      {competition && <div className="spot-heading-line">第 {competition.group} 組・第 {competition.round}／{competition.rounds} 關</div>}
      <h1 ref={heading} tabIndex={-1} id="spot-round-title">{level.title}</h1>
    </div>
    <p id="spot-keyboard" className="spot-visually-hidden">可點選圖上的差異。鍵盤使用方向鍵移動準星，Shift 加方向鍵微調，按 Enter 或空白鍵確認。</p>

    <div className="spot-wall" ref={stage} data-renderer={canvasReady ? 'pixi' : 'image'}>
      <div key={attempt} className="spot-pair" role="group" aria-label={`《${level.title}》左右比對`}>
        {sides.map((label, side) => <figure key={label}>
          <div className="spot-frame"><Painting {...painting} side={side} /></div>
          {timed && <figcaption>{label}</figcaption>}
        </figure>)}
      </div>
      <div className="spot-exhibit-canvas" aria-hidden="true" />
      {round.phase === 'loading' && <div className="spot-art-error" role="status">畫作載入中…</div>}
      {round.phase === 'error' && <div className="spot-art-error">
        <p role="alert">這幅畫暫時無法載入。</p>
        <button type="button" className="spot-paper-button" onClick={retry}>重新載入</button>
      </div>}
    </div>

    <footer className="spot-footer">
      <div className="spot-plaque">
        <div className="spot-target"><strong>已找 {found.length}／{DIFFERENCES}</strong>
          {timed && <span aria-hidden="true">{Array.from({ length: DIFFERENCES }, (_, i) =>
            <i key={i} data-found={i < found.length} />)}</span>}
        </div>
        <div className={timed ? 'spot-round-message' : 'spot-visually-hidden'} role="status">{'message' in round ? round.message : ''}</div>
      </div>
      {timed && <button type="button" className="spot-paper-button spot-paper-accent" disabled={!playable} onClick={() => {
        setZoomSide(0);
        detail.current?.showModal();
      }}>
        <Icon name="search" />放大看
      </button>}
    </footer>

    {timed && <dialog ref={detail} className="spot-dialog spot-detail" aria-labelledby="spot-detail-title" onClose={() => setZoomSide(null)}>
      <header>
        <h2 id="spot-detail-title">{level.title}</h2>
        <form method="dialog"><button type="submit" className="spot-paper-button">關閉</button></form>
      </header>
      <div className="spot-detail-art">
        {zoomSide !== null && <Painting {...painting} side={zoomSide} />}
      </div>
      <div className="spot-compare" role="group" aria-label="切換畫作">
        {sides.map((label, side) =>
          <button key={label} type="button" className="spot-paper-button" aria-pressed={zoomSide === side} onClick={() => setZoomSide(side)}>{label}</button>)}
        <span className="spot-clock" aria-label={`剩餘 ${clock} 秒`}>{timeLabel}</span>
        <span className="spot-visually-hidden" role="status">{zoomSide !== null && 'message' in round && round.message}</span>
      </div>
    </dialog>}
  </main>;
}
