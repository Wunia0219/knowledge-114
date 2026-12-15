import { createElement, useEffect, useRef, useState } from 'react';
import { gamesShelfHref } from '../../components/GameReturnLink';
import { Icon } from '../../components/Icon';
import { art, levels, preloadLevels, type Level } from './levels';
import { SpotTheDifference } from './SpotTheDifference';

type LoadingEffects = {
  registerWords(words: Record<string, null>): void;
  P: { fill: string; shade: string; shadeDeep: string; line: string; accent: string; ink: string };
};

export function GalleryEntrance() {
  const [cache] = useState(() => new Map<string, string>());
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [fraction, setFraction] = useState(0);
  const [catalog, setCatalog] = useState<Level[]>();
  const [finished, setFinished] = useState(false);
  const [animated, setAnimated] = useState(false);
  const bar = useRef<HTMLElement>(null);

  useEffect(() => () => {
    for (const url of cache.values()) URL.revokeObjectURL(url);
    cache.clear();
  }, [cache]);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = true;
    async function updateMotion() {
      if (motion.matches) {
        setAnimated(false);
        return;
      }
      try {
        await import(/* @vite-ignore */ `${import.meta.env.BASE_URL}assets/vendor/sakuga-progress.js`);
        if (!active || motion.matches) return;
        const fx = (window as Window & { SakugaFX?: LoadingEffects }).SakugaFX;
        if (!fx) return;
        // The loader renders its English lettering in the DOM. Keep the cloud and completion effects.
        fx.registerWords({ gogo: null, don: null });
        Object.assign(fx.P, {
          fill: '#f5fcff', shade: '#c3e5f6', shadeDeep: '#8dbfdb',
          line: '#39759d', accent: '#6eb4dd', ink: '#193d5b',
        });
        setAnimated(true);
      } catch {
        // Keep the native progress bar if the animation cannot be loaded.
      }
    }
    void updateMotion();
    motion.addEventListener('change', updateMotion);
    return () => {
      active = false;
      motion.removeEventListener('change', updateMotion);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void preloadLevels(cache, signal, setFraction, attempt > 0).then(result => {
      if (!signal.aborted) setCatalog(result);
    }).catch(() => {
      if (signal.aborted) return;
      controller.abort();
      setFailed(true);
    });
    return () => controller.abort();
  }, [attempt, cache]);

  useEffect(() => {
    const progress = bar.current;
    if (!catalog) {
      progress?.setAttribute('value', String(Math.min(fraction, .9999)));
      return;
    }
    if (!progress) {
      setFinished(true);
      return;
    }
    // Allow the original completion burst to play. A missing animation event must never block play.
    let timeout = window.setTimeout(() => setFinished(true), 4500);
    function complete() {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => setFinished(true), 1050);
    }
    progress.addEventListener('sakuga:done', complete);
    progress.setAttribute('value', '1');
    return () => {
      progress.removeEventListener('sakuga:done', complete);
      window.clearTimeout(timeout);
    };
  }, [catalog, animated, fraction]);

  if (catalog && finished) return <SpotTheDifference levels={catalog} />;

  const label = `正在載入 ${levels.length} 幅名畫`;
  return <main className="spot-game-shell spot-loading" aria-label="大耳狗來找碴">
    <a className="spot-paper-button spot-home-back" href={gamesShelfHref} aria-label="返回遊戲選單">
      <Icon name="back" /><span>返回</span>
    </a>
    <div className="spot-loading-content">
      <img className="spot-loading-mascot" src={art + 'cinnamoroll-title-mascot-v2.webp'}
        alt="" width="1200" height="746" draggable={false} />
      <div className="spot-loading-meter">
        <span className="spot-loading-lettering" lang="en" aria-hidden="true">
          {failed ? 'PAUSED' : catalog ? 'READY!' : 'LOADING…'}
        </span>
        {animated ? createElement('sakuga-progress', {
          ref: bar, label, 'done-label': '100%', 'check-placement': 'end',
        }) :
          <div className="spot-loading-basic">
            <progress value={fraction} max={1} aria-label={label} />
            <span className="spot-loading-percent" aria-hidden="true">{Math.floor(fraction * 100)}%</span>
          </div>}
      </div>
      {failed ? <div className="spot-loading-retry">
        <p role="alert">有些畫作沒載入，請確認網路連線。</p>
        <button className="spot-paper-button" type="button" onClick={() => {
          setFailed(false);
          setAttempt(value => value + 1);
        }}>繼續載入</button>
      </div> : <p>{catalog ? '畫作已就緒' : label}</p>}
    </div>
  </main>;
}
