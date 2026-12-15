import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { Competition, CompetitionSetup, type CompetitionPlan } from './Competition';
import { ExhibitBoard } from './ExhibitBoard';
import { createExhibitDeck, type ExhibitDeck } from './exhibit-deck';
import type { Level } from './levels';
import { GalleryBack, GalleryTitle, musicSrc } from './GalleryArt';
import { createSoundEffects, type SoundCue } from './sound-effects';
import './home.css';

const musicVolume = .20;
const musicDuringClear = .155;

function setMusicVolume(track: HTMLAudioElement, target: number, duration: number) {
  const start = performance.now();
  const initial = track.volume;
  let frame = 0;
  function tick(now: number) {
    const fraction = Math.min(1, Math.max(0, now - start) / duration);
    track.volume = initial + (target - initial) * fraction;
    if (fraction < 1) frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

function Solo({ deck, onReturn, ...controls }: {
  deck: ExhibitDeck;
  fullscreenControl: ReactNode; musicControl: ReactNode; playSound(cue: SoundCue): void; onReturn(): void;
}) {
  const [round, setRound] = useState(0);
  const next = useCallback(() => setRound(current => current + 1), []);
  return <ExhibitBoard key={round} deck={deck} {...controls} onReturn={onReturn} onComplete={next} />;
}

type Screen = { kind: 'home' | 'solo' | 'setup' } | { kind: 'competition'; plan: CompetitionPlan };

export function SpotTheDifference({ levels, music = musicSrc }: { levels: Level[]; music?: string }) {
  const deck = useMemo(() => createExhibitDeck(levels), [levels]);
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const [fullscreenMode, setFullscreenMode] = useState<'off' | 'native' | 'expanded'>('off');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const shell = useRef<HTMLDivElement>(null);
  const fullscreenPending = useRef(false);
  const track = useRef<HTMLAudioElement>(null);
  const effectsHost = useRef<HTMLDivElement>(null);
  const stopVolumeChange = useRef<() => void>(undefined);
  const soundWanted = useRef(true);
  const [effects] = useState(() => createSoundEffects(() => effectsHost.current, duck => {
    const audio = track.current;
    if (!audio) return;
    stopVolumeChange.current?.();
    const target = duck ? musicDuringClear : musicVolume;
    if (soundWanted.current) {
      stopVolumeChange.current = setMusicVolume(audio, target, duck ? 65 : 150);
    } else {
      audio.volume = target;
    }
  }));

  const playSound = useCallback((cue: SoundCue) => {
    if (soundWanted.current && !document.hidden) effects.play(cue);
  }, [effects]);

  const resumeMusic = useCallback(() => {
    const audio = track.current;
    if (soundWanted.current && audio?.paused) {
      void audio.play().catch(() => { /* 瀏覽器限制自動播放時，等下一次操作再試。 */ });
    }
  }, []);

  useEffect(() => {
    const audio = track.current;
    if (!audio) return;
    function resumeAfterInteraction(event: Event) {
      if (event.target instanceof Element && event.target.closest('[data-spot-music-control]')) return;
      resumeMusic();
    }
    audio.volume = musicVolume;
    effects.preload();
    resumeMusic();
    document.addEventListener('click', resumeAfterInteraction);
    document.addEventListener('keydown', resumeAfterInteraction);
    return () => {
      document.removeEventListener('click', resumeAfterInteraction);
      document.removeEventListener('keydown', resumeAfterInteraction);
      audio.pause();
      effects.stop();
      stopVolumeChange.current?.();
      stopVolumeChange.current = undefined;
    };
  }, [effects, resumeMusic]);

  function toggleSound() {
    const enabled = !soundWanted.current;
    soundWanted.current = enabled;
    setSoundEnabled(enabled);
    if (enabled) resumeMusic();
    else {
      track.current?.pause();
      effects.stop();
      stopVolumeChange.current?.();
      stopVolumeChange.current = undefined;
      if (track.current) track.current.volume = musicVolume;
    }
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
  const musicControl = <button type="button" className="spot-paper-button" data-spot-music-control aria-label="音樂" aria-pressed={soundEnabled}
    title={soundEnabled ? '關閉音樂和音效' : '開啟音樂和音效'} onClick={toggleSound}>
    <Icon name={soundEnabled ? 'music' : 'musicMuted'} /><span className="spot-toolbar-label">音樂</span>
  </button>;

  const controls = { fullscreenControl, musicControl, onReturn: home };
  return <>
    <audio ref={track} src={music} loop preload="auto" hidden />
    <div ref={effectsHost} hidden />
    <div className="spot-game-shell" ref={shell} data-expanded={fullscreenMode === 'expanded' || undefined}>
      {screen.kind === 'home' && <main className="spot-home" aria-labelledby="spot-title">
        <GalleryBack />
        {fullscreen && <div className="spot-home-fullscreen">{fullscreenControl}</div>}
        <div className="spot-home-menu">
          <GalleryTitle />
          <div className="spot-home-modes">
            <button type="button" className="spot-paper-button spot-mode" onClick={() => setScreen({ kind: 'solo' })}>單人模式</button>
            <button type="button" className="spot-paper-button spot-mode spot-paper-accent" onClick={() => setScreen({ kind: 'setup' })}>競賽模式</button>
          </div>
        </div>
      </main>}
      {screen.kind === 'solo' && <Solo {...controls} deck={deck} playSound={playSound} />}
      {screen.kind === 'setup' && <CompetitionSetup {...controls} onStart={plan => setScreen({ kind: 'competition', plan })} />}
      {screen.kind === 'competition' && <Competition {...controls} deck={deck} plan={screen.plan} playSound={playSound} />}
    </div>
  </>;
}
