import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { gamesShelfHref } from '../../components/GameReturnLink';
import { Icon } from '../../components/Icon';
import { Competition, CompetitionSetup, type CompetitionPlan } from './Competition';
import { ExhibitBoard } from './ExhibitBoard';
import { art, levels } from './levels';
import { shuffleDeck } from './rules';
import './home.css';

const backgrounds = {
  '--spot-home-landscape': `url("${art}playful-gallery-v3.webp")`,
  '--spot-home-portrait': `url("${art}playful-gallery-portrait-v2.webp")`,
} as CSSProperties;
const musicSrc = `${import.meta.env.BASE_URL}assets/audio/spot-the-difference/joyride.mp3`;

function Solo({ fullscreenControl, musicControl, onReturn }: { fullscreenControl: ReactNode; musicControl: ReactNode; onReturn(): void }) {
  const [state, setState] = useState(() => ({ deck: shuffleDeck(levels), index: 0 }));
  const next = useCallback(() => setState(current => {
    if (current.index + 1 < current.deck.length) return { ...current, index: current.index + 1 };
    return { deck: shuffleDeck(levels, current.deck[current.index]), index: 0 };
  }), []);
  const level = state.deck[state.index];
  return <ExhibitBoard key={level.id} level={level} fullscreenControl={fullscreenControl} musicControl={musicControl} onReturn={onReturn} onComplete={next} />;
}

type Screen = { kind: 'home' | 'solo' | 'setup' } | { kind: 'competition'; plan: CompetitionPlan };

export function SpotTheDifference() {
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const [fullscreenMode, setFullscreenMode] = useState<'off' | 'native' | 'expanded'>('off');
  const [musicPlaying, setMusicPlaying] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  const fullscreenPending = useRef(false);
  const track = useRef<HTMLAudioElement>(null);
  const musicWanted = useRef(true);

  const resumeMusic = useCallback(() => {
    const audio = track.current;
    if (musicWanted.current && audio?.paused) {
      void audio.play().catch(() => { /* If autoplay is blocked, retry on user interaction. */ });
    }
  }, []);

  useEffect(() => {
    const audio = track.current;
    if (!audio) return;
    function resumeAfterInteraction(event: Event) {
      if (event.target instanceof Element && event.target.closest('[data-spot-music-control]')) return;
      resumeMusic();
    }
    audio.volume = .22;
    resumeMusic();
    document.addEventListener('click', resumeAfterInteraction);
    document.addEventListener('keydown', resumeAfterInteraction);
    return () => {
      document.removeEventListener('click', resumeAfterInteraction);
      document.removeEventListener('keydown', resumeAfterInteraction);
      audio.pause();
    };
  }, [resumeMusic]);

  function toggleMusic() {
    const audio = track.current;
    if (!audio) return;
    musicWanted.current = audio.paused;
    if (audio.paused) resumeMusic();
    else audio.pause();
  }

  useEffect(() => {
    function syncFullscreen() {
      const native = shell.current && document.fullscreenElement === shell.current;
      setFullscreenMode(current => native ? 'native' : current === 'native' ? 'off' : current);
    }
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    if (fullscreenMode !== 'expanded') return;
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setFullscreenMode('off');
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [fullscreenMode]);

  async function toggleFullscreen() {
    const target = shell.current;
    if (!target || fullscreenPending.current) return;
    if (fullscreenMode === 'expanded') {
      setFullscreenMode('off');
      return;
    }
    const exiting = document.fullscreenElement === target;
    if (!exiting && !target.requestFullscreen) {
      setFullscreenMode('expanded');
      return;
    }
    fullscreenPending.current = true;
    try {
      if (exiting) await document.exitFullscreen();
      else await target.requestFullscreen();
    } catch {
      if (!exiting && shell.current === target) setFullscreenMode('expanded');
    } finally {
      fullscreenPending.current = false;
    }
  }

  function home() {
    setScreen({ kind: 'home' });
  }

  const fullscreen = fullscreenMode !== 'off';
  const fullscreenLabel = fullscreen ? '退出全螢幕' : '全螢幕';
  const fullscreenControl = <button className="spot-paper-button" type="button" aria-label={fullscreenLabel}
    title={fullscreenLabel} onClick={toggleFullscreen}>
    <Icon name={fullscreen ? 'exitFullscreen' : 'fullscreen'} /><span className="spot-toolbar-label">{fullscreenLabel}</span>
  </button>;
  const musicControl = <button type="button" className="spot-paper-button" data-spot-music-control aria-label="音樂" aria-pressed={musicPlaying}
    title={musicPlaying ? '暫停音樂' : '播放音樂'} onClick={toggleMusic}>
    <Icon name={musicPlaying ? 'music' : 'musicMuted'} /><span className="spot-toolbar-label">音樂</span>
  </button>;

  return <>
    <audio ref={track} src={musicSrc} loop preload="metadata" hidden
      onPlay={() => setMusicPlaying(true)} onPause={() => setMusicPlaying(false)} onError={() => setMusicPlaying(false)} />
    <div className="spot-game-shell" ref={shell} data-expanded={fullscreenMode === 'expanded' || undefined}>
      {screen.kind === 'home' && <main className="spot-home" aria-labelledby="spot-title" style={backgrounds}>
        <a className="spot-paper-button spot-home-back" href={gamesShelfHref} aria-label="返回遊戲選單">
          <Icon name="back" />
          <span>返回</span>
        </a>
        {fullscreen && <div className="spot-home-fullscreen">{fullscreenControl}</div>}
        <div className="spot-home-menu">
          <h1 id="spot-title" className="spot-home-lockup" aria-label="大耳狗來找碴">
            <img className="spot-home-mascot" src={art + 'cinnamoroll-title-mascot-v2.webp'} alt=""
              width="1200" height="746" draggable={false} />
            <img className="spot-home-title" src={art + 'find-differences-lettering-v1.webp'} alt=""
              width="984" height="370" draggable={false} />
          </h1>
          <div className="spot-home-modes">
            <button type="button" className="spot-paper-button spot-mode" onClick={() => setScreen({ kind: 'solo' })}>單人模式</button>
            <button type="button" className="spot-paper-button spot-mode spot-paper-accent" onClick={() => setScreen({ kind: 'setup' })}>競賽模式</button>
          </div>
        </div>
      </main>}
      {screen.kind === 'solo' && <Solo fullscreenControl={fullscreenControl} musicControl={musicControl} onReturn={home} />}
      {screen.kind === 'setup' && <CompetitionSetup fullscreenControl={fullscreenControl} musicControl={musicControl}
        onReturn={home} onStart={plan => setScreen({ kind: 'competition', plan })} />}
      {screen.kind === 'competition' && <Competition plan={screen.plan} fullscreenControl={fullscreenControl}
        musicControl={musicControl} onReturn={home} />}
    </div>
  </>;
}
