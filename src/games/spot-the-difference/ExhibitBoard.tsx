import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import type { ExhibitDeck } from './exhibit-deck';
import { loadMask, matchPoint, type DifferenceMask, type Level, type Match, type Point } from './levels';
import { COMPETITION_FEEDBACK_MS, COMPETITION_ROUND_MS, DIFFERENCES, HIT_POINTS, MISS_SECONDS,
  ROUND_FEEDBACK_MS, roundScore, secondsLeft, type Score } from './rules';
import { mountExhibit } from './scene';
import type { SoundCue } from './sound-effects';
import './gallery.css';

const sides = ['左圖', '右圖'] as const;
const directions: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
};
const center = { x: .5, y: .5 };
const coordinateStyle = ({ x, y }: Point) => ({ left: `${x * 100}%`, top: `${y * 100}%` });
const unit = (n: number) => Math.max(.001, Math.min(.999, n));

type Stamp = Match & { repeats?: number };
type Feedback = { side: number; point: Point; kind: SoundCue | 'miss'; sequence: number };

function ScoreCounter({ answers, bonus }: Score) {
  const [added, setAdded] = useState(0);
  useEffect(() => {
    if (!bonus) return;
    if (!window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) {
      setAdded(bonus);
      return;
    }
    const start = performance.now() + 320;
    let frame: number;
    function count(now: number) {
      const progress = Math.min(1, Math.max(0, (now - start) / 650));
      setAdded(Math.round(bonus * (1 - (1 - progress) ** 2)));
      if (progress < 1) frame = requestAnimationFrame(count);
    }
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  }, [bonus]);
  return <output className="spot-round-score" aria-label="累積分數" aria-live="off" title="累積分數">
    <span key={answers} className={answers ? 'spot-score-pop' : undefined}>{answers + added}</span>
  </output>;
}

interface PaintingProps {
  level: Level;
  side: number;
  found: Stamp[];
  feedback?: Feedback;
  playable: boolean;
  onGuess(side: number, point: Point, radius: number, stamp?: Stamp): void;
}

function Painting({ level, side, found, feedback, playable, onGuess }: PaintingProps) {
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
    const stampSize = event.currentTarget.querySelector<HTMLElement>('.spot-match')?.offsetWidth ?? 0;
    const stamp = found.find(hit => Math.hypot((point.x - hit.x) * box.width,
      (point.y - hit.y) * box.height) <= stampSize / 2);
    onGuess(side, point, radius, stamp);
  }

  return <div className="spot-artboard">
    {side === 0
      ? <img src={level.panels[0]} width={level.width} height={level.height} alt="" draggable={false} />
      : <canvas width={level.width} height={level.height} aria-hidden="true" />}
    <button type="button" className="spot-hit-area" aria-label={`在${sides[side]}找差異`}
      aria-describedby="spot-keyboard" aria-disabled={!playable}
      onPointerDown={event => { pointerType.current = event.pointerType; }}
      onKeyDown={move} onClick={guess}>
      <span className="spot-crosshair" style={coordinateStyle(cursor)} aria-hidden="true" />
      {found.map((match, i) =>
        <span key={`${match.id}-${match.repeats ?? 0}`} className="spot-match" data-order={i + 1}
          style={coordinateStyle(match)} aria-hidden="true">{i + 1}</span>)}
      {feedback?.side === side && <span key={feedback.sequence} className="spot-float" data-kind={feedback.kind === 'miss' ? 'miss' : 'hit'}
        style={{ left: `clamp(1.5em, ${feedback.point.x * 100}%, 100% - 1.5em)`,
          top: `max(2.2em, ${feedback.point.y * 100}%)` }} aria-hidden="true">
        {feedback.kind === 'miss' ? `−${MISS_SECONDS} 秒` : `+${HIT_POINTS}`}
      </span>}
    </button>
  </div>;
}

type ReadyRound = {
  phase: 'playing' | 'cleared' | 'timeout';
  deadline: number | null;
  remaining: number;
  found: Stamp[];
  feedback?: Feedback;
  message: string;
};
type Round = { phase: 'loading' | 'error' } | ReadyRound;
interface ExhibitBoardProps {
  deck: ExhibitDeck;
  seenInMatch?: ReadonlySet<string>;
  competition?: { group: number; name?: string; player: number; players: number };
  fullscreenControl: ReactNode;
  musicControl: ReactNode;
  playSound(cue: SoundCue): void;
  onReturn(): void;
  onComplete(score: Score, id: string): void;
}

export function ExhibitBoard(props: ExhibitBoardProps) {
  const [level, setLevel] = useState(() => props.deck.preview(props.seenInMatch));
  return <RoundBoard key={level.id} {...props} level={level} onReplace={setLevel} />;
}

function RoundBoard({ level, deck, seenInMatch, competition, fullscreenControl, musicControl,
  playSound, onReturn, onComplete, onReplace }: ExhibitBoardProps & {
  level: Level;
  onReplace(next: Level): void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const maskRef = useRef<DifferenceMask | null>(null);
  const [round, setRound] = useState<Round>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [canvasReady, setCanvasReady] = useState(false);
  const timed = Boolean(competition);
  const resolved = round.phase === 'cleared' || round.phase === 'timeout';
  const playable = round.phase === 'playing';
  const ready = playable || resolved;
  const found = 'found' in round ? round.found : [];
  const message = 'message' in round ? round.message : '';
  const feedback = 'feedback' in round ? round.feedback : undefined;
  const clock = 'remaining' in round ? round.remaining : COMPETITION_ROUND_MS / 1000;
  const score = roundScore(found.length, timed ? clock : 0);
  const deadline = playable ? round.deadline : null;
  const timeLabel = `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, '0')}`;

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  useEffect(() => {
    const host = stage.current;
    const canvas = host?.querySelector<HTMLDivElement>('.spot-exhibit-canvas');
    if (!host || !canvas) return;
    const controller = new AbortController();
    const { signal } = controller;
    const left = host.querySelector<HTMLImageElement>('.spot-artboard img')!;
    const right = host.querySelector<HTMLCanvasElement>('.spot-artboard canvas')!;
    const changes = new Image();
    changes.src = level.panels[1];
    void Promise.all([loadMask(level, signal), left.decode(), changes.decode()])
      .then(async ([mask]) => {
        if (signal.aborted) return;
        const ctx = right.getContext('2d');
        if (!ctx) throw new Error('無法還原畫作');
        ctx.drawImage(left, 0, 0);
        ctx.drawImage(changes, 0, 0);
        const replacement = await deck.reveal(level.id, seenInMatch, signal);
        if (signal.aborted) return;
        if (replacement) {
          onReplace(replacement);
          return;
        }
        maskRef.current = mask;
        setRound({
          phase: 'playing', deadline: timed ? Date.now() + COMPETITION_ROUND_MS : null,
          remaining: COMPETITION_ROUND_MS / 1000, found: [], message: '',
        });
        return mountExhibit(canvas, [left, right], signal, setCanvasReady)
          .catch(() => { if (!signal.aborted) setCanvasReady(false); });
      })
      .catch(() => { if (!signal.aborted) setRound({ phase: 'error' }); });
    return () => { controller.abort(); maskRef.current = null; };
  }, [attempt, deck, level, onReplace, seenInMatch, timed]);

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
    const result = roundScore(found.length, timed ? clock : 0);
    const next = window.setTimeout(() => onComplete(result, level.id), timed ? COMPETITION_FEEDBACK_MS : ROUND_FEEDBACK_MS);
    return () => window.clearTimeout(next);
  }, [resolved, onComplete, clock, found.length, level.id, timed]);

  function guess(side: number, point: Point, radius: number, stamp?: Stamp) {
    const mask = maskRef.current;
    if (!mask || round.phase !== 'playing') return;
    const now = Date.now();
    if (round.deadline !== null && now >= round.deadline) {
      setRound({ ...round, phase: 'timeout', remaining: 0, message: '時間到！' });
      return;
    }

    // Keep media playback in the player's click or keyboard activation.
    function respond(kind: Feedback['kind']): Feedback {
      if (kind !== 'miss') playSound(kind);
      return { side, point, kind, sequence: (feedback?.sequence ?? 0) + 1 };
    }

    const match = matchPoint(mask, point, radius) ?? stamp;
    if (!match) {
      const miss = respond('miss');
      if (round.deadline === null) {
        setRound({ ...round, feedback: miss, message: '這裡一樣，再看看。' });
        return;
      }
      const deadline = round.deadline - MISS_SECONDS * 1000;
      const remaining = secondsLeft(deadline, now);
      setRound({ ...round, deadline, remaining, phase: remaining ? 'playing' : 'timeout', feedback: miss,
        message: remaining ? `這裡一樣，扣 ${MISS_SECONDS} 秒，剩下 ${remaining} 秒。` : '時間到！' });
      return;
    }
    if (round.found.some(hit => hit.id === match.id)) {
      const found = round.found.map(hit => hit.id === match.id ? { ...hit, repeats: (hit.repeats ?? 0) + 1 } : hit);
      setRound({ ...round, found, message: '這一處已經找到了。' });
      return;
    }
    const next = [...round.found, match];
    const cleared = next.length === DIFFERENCES;
    setRound({ ...round, found: next, phase: cleared ? 'cleared' : 'playing',
      remaining: round.deadline === null ? 0 : secondsLeft(round.deadline, now),
      feedback: respond(cleared ? 'clear' : 'hit'),
      message: cleared ? '五處都找到了！' : `找到第 ${next.length} 處！` + (timed ? `加 ${HIT_POINTS} 分。` : '') });
  }

  function retry() {
    setRound({ phase: 'loading' });
    setCanvasReady(false);
    setAttempt(value => value + 1);
  }

  const painting = { level, playable, found, feedback: timed ? feedback : undefined, onGuess: guess };
  return <main className="spot-gallery spot-gallery-room" data-competition={timed || undefined} aria-labelledby="spot-round-title"
    style={{ '--spot-painting-ratio': level.width / level.height } as CSSProperties}>
    <header className="spot-toolbar spot-play-toolbar">
      <div className="spot-toolbar-start">
        <button type="button" className="spot-paper-button spot-toolbar-home" aria-label="遊戲首頁" title="遊戲首頁" onClick={onReturn}>
          <Icon name="back" /><span className="spot-toolbar-label">遊戲首頁</span>
        </button>
        {timed && <ScoreCounter {...score} />}
      </div>
      <div className="spot-title-row">
        <h1 ref={heading} tabIndex={-1} id="spot-round-title">{ready ? level.title : '準備畫作'}</h1>
      </div>
      <div className="spot-toolbar-end">
        {timed && <time className="spot-round-timer" dateTime={`PT${clock}S`} title="剩餘時間"
          aria-label={ready ? `剩餘 ${clock} 秒` : '準備計時'}>
          <span key={feedback?.sequence} className={feedback?.kind === 'miss' ? 'spot-clock-shake' : undefined}>{timeLabel}</span>
        </time>}
        <div className="spot-toolbar-actions">
          {musicControl}
          {fullscreenControl}
        </div>
      </div>
    </header>
    {!timed && <p className="spot-visually-hidden">已找到 {found.length}／{DIFFERENCES} 處差異</p>}
    <p id="spot-keyboard" className="spot-visually-hidden">可點選圖上的差異。鍵盤使用方向鍵移動準星，Shift 加方向鍵微調，按 Enter 或空白鍵確認。</p>

    <div className="spot-wall" ref={stage} data-renderer={canvasReady ? 'pixi' : 'image'}>
      {competition && <div className="spot-round-side spot-round-group" role="group"
        aria-label={`第 ${competition.group} 組${competition.name ? `，${competition.name}` : ''}`}>
        {competition.name
          ? <strong className="spot-round-group-name" aria-hidden="true">{competition.name}</strong>
          : <><span aria-hidden="true">第</span><strong aria-hidden="true">{competition.group}</strong><span aria-hidden="true">組</span></>}
      </div>}
      <div key={attempt} className="spot-pair" role="group" aria-label={`《${level.title}》左右比對`}
        aria-hidden={!ready || undefined}>
        {sides.map((label, side) => <figure key={label}>
          <div className="spot-frame"><Painting {...painting} side={side} /></div>
        </figure>)}
      </div>
      {competition && <div className="spot-round-side spot-round-player" role="group"
        aria-label={`第 ${competition.player} 位，共 ${competition.players} 位`}>
        <span aria-hidden="true">第</span><strong aria-hidden="true">{competition.player}/{competition.players}</strong><span aria-hidden="true">位</span>
      </div>}
      <div className="spot-exhibit-canvas" aria-hidden="true" />
      {round.phase === 'loading' && <div className="spot-art-error" role="status">畫還在準備中…</div>}
      {round.phase === 'error' && <div className="spot-art-error">
        <p role="alert">這幅畫還沒出現，再試一次吧。</p>
        <button type="button" className="spot-paper-button" onClick={retry}>再試一次</button>
      </div>}
      <div className={timed && resolved ? 'spot-round-result' : 'spot-visually-hidden'} role="status">
        <span>{message}</span>
        {timed && resolved && <>
          {score.bonus > 0 && <span className="spot-bonus">時間加分 +{score.bonus}</span>}
          <strong>{score.total} 分</strong>
        </>}
      </div>
    </div>
  </main>;
}
