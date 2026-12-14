import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type KeyboardEvent, type ReactNode } from 'react';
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
  competition?: { group: number; player: number; players: number };
  fullscreen: ExhibitFullscreen;
  musicControl: ReactNode;
  onReturn(): void;
  onComplete(): void;
}

export function ExhibitBoard({ level, competition, fullscreen, musicControl, onReturn, onComplete }: ExhibitBoardProps) {
  const stage = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const maskRef = useRef<DifferenceMask | null>(null);
  const [round, setRound] = useState<Round>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [canvasReady, setCanvasReady] = useState(false);
  const timed = Boolean(competition);
  const resolved = round.phase === 'cleared' || round.phase === 'timeout';
  const playable = round.phase === 'playing';
  const found = 'found' in round ? round.found : [];
  const message = 'message' in round ? round.message : '';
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
  return <main className="spot-gallery spot-gallery-room" data-competition={timed || undefined} aria-labelledby="spot-round-title"
    style={{ '--spot-painting-ratio': level.width / level.height } as CSSProperties}>
    <header className="spot-toolbar spot-play-toolbar">
      <div className="spot-toolbar-start">
        <button type="button" className="spot-paper-button spot-toolbar-home" aria-label="遊戲首頁" title="遊戲首頁" onClick={onReturn}>
          <Icon name="back" /><span className="spot-toolbar-label">遊戲首頁</span>
        </button>
        {timed && <output className="spot-round-score" aria-label="累積分數" title="累積分數">0</output>}
      </div>
      <div className="spot-title-row">
        <h1 ref={heading} tabIndex={-1} id="spot-round-title">{level.title}</h1>
      </div>
      <div className="spot-toolbar-end">
        {timed && <time className="spot-round-timer" dateTime={`PT${clock}S`} title="剩餘時間"
          aria-label={playable || resolved ? `剩餘 ${clock} 秒` : '準備計時'}>{timeLabel}</time>}
        <div className="spot-toolbar-actions">
          {musicControl}
          <button type="button" className="spot-paper-button" aria-label={fullscreenLabel} title={fullscreenLabel} onClick={fullscreen.toggle}>
            <Icon name={fullscreen.active ? 'exitFullscreen' : 'fullscreen'} /><span className="spot-toolbar-label">{fullscreenLabel}</span>
          </button>
        </div>
      </div>
    </header>
    {!timed && <p className="spot-visually-hidden">已找到 {found.length}／{DIFFERENCES} 處差異</p>}
    <p id="spot-keyboard" className="spot-visually-hidden">可點選圖上的差異。鍵盤使用方向鍵移動準星，Shift 加方向鍵微調，按 Enter 或空白鍵確認。</p>

    <div className="spot-wall" ref={stage} data-renderer={canvasReady ? 'pixi' : 'image'}>
      {competition && <div className="spot-round-side spot-round-group" role="group" aria-label={`第 ${competition.group} 組`}>
        <span aria-hidden="true">第</span><strong aria-hidden="true">{competition.group}</strong><span aria-hidden="true">組</span>
      </div>}
      <div key={attempt} className="spot-pair" role="group" aria-label={`《${level.title}》左右比對`}>
        {sides.map((label, side) => <figure key={label}>
          <div className="spot-frame"><Painting {...painting} side={side} /></div>
        </figure>)}
      </div>
      {competition && <div className="spot-round-side spot-round-player" role="group"
        aria-label={`第 ${competition.player} 位，共 ${competition.players} 位`}>
        <span aria-hidden="true">第</span><strong aria-hidden="true">{competition.player}/{competition.players}</strong><span aria-hidden="true">位</span>
      </div>}
      <div className="spot-exhibit-canvas" aria-hidden="true" />
      {round.phase === 'loading' && <div className="spot-art-error" role="status">畫作載入中…</div>}
      {round.phase === 'error' && <div className="spot-art-error">
        <p role="alert">這幅畫暫時無法載入。</p>
        <button type="button" className="spot-paper-button" onClick={retry}>重新載入</button>
      </div>}
      <div className={timed && resolved ? 'spot-round-result' : 'spot-visually-hidden'} role="status">{message}</div>
    </div>
  </main>;
}
