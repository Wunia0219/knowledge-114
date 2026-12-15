import hit from './audio/case-dialogue-blip.mp3?inline';
import clear from './audio/case-confirm.mp3?inline';

const cues = {
  hit: { src: hit, volume: .62 },
  clear: { src: clear, volume: .45 },
};

export type SoundCue = keyof typeof cues;

export function createSoundEffects(host: () => HTMLElement | null, onDuckMusic: (duck: boolean) => void) {
  const clips = new Map<SoundCue, HTMLAudioElement>();
  let active: HTMLAudioElement | undefined;
  let playbackId = 0;
  let duckingMusic = false;

  function duckMusic(duck: boolean) {
    if (duckingMusic === duck) return;
    duckingMusic = duck;
    onDuckMusic(duck);
  }

  function clipFor(cue: SoundCue) {
    let clip = clips.get(cue);
    if (!clip) {
      const { src, volume } = cues[cue];
      clip = new Audio(src);
      clip.preload = 'auto';
      clip.volume = volume;
      clip.dataset.spotSound = cue;
      host()?.append(clip);
      clips.set(cue, clip);
    }
    return clip;
  }

  function stop() {
    playbackId++;
    if (!active) return;
    const clip = active;
    active = undefined;
    clip.pause();
    duckMusic(false);
  }

  return {
    preload() {
      for (const cue of Object.keys(cues) as SoundCue[]) clipFor(cue);
    },
    play(cue: SoundCue) {
      const clip = clipFor(cue);
      const id = ++playbackId;
      if (active && active !== clip) active.pause();
      active = clip;
      clip.currentTime = 0;
      duckMusic(cue === 'clear');
      const finish = () => { if (id === playbackId) stop(); };
      clip.onended = finish;
      clip.onerror = finish;
      void clip.play().catch(finish);
    },
    stop,
  };
}
