import { createElement, useEffect, useRef, useState } from 'react';
import { gamesShelfHref } from '../../components/GameReturnLink';
import { Icon } from '../../components/Icon';
import { levels, preloadLevels, type Level } from './levels';
import { SpotTheDifference } from './SpotTheDifference';

export function GalleryEntrance() {
  const [cache] = useState(() => new Map<string, string>());
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [fraction, setFraction] = useState(0);
  const [catalog, setCatalog] = useState<Level[]>();
  const [finished, setFinished] = useState(false);
  const [fallback, setFallback] = useState(false);
  const bar = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    void import(/* @vite-ignore */ `${import.meta.env.BASE_URL}assets/vendor/sakuga-progress.js`)
      .catch(() => { if (active) setFallback(true); });
    return () => {
      active = false;
      for (const url of cache.values()) URL.revokeObjectURL(url);
      cache.clear();
    };
  }, [cache]);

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
    if (!progress || fallback || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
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
  }, [catalog, fallback, fraction]);

  if (catalog && finished) return <SpotTheDifference levels={catalog} />;

  const label = `正在載入 ${levels.length} 幅名畫`;
  return <main className="spot-game-shell spot-loading" aria-label="大耳狗來找碴">
    <a className="spot-paper-button spot-home-back" href={gamesShelfHref} aria-label="返回遊戲選單">
      <Icon name="back" /><span>返回</span>
    </a>
    {fallback ? <progress value={fraction} max={1} aria-label={label} /> :
      createElement('sakuga-progress', { ref: bar, label, 'done-label': '100%' })}
    {failed ? <div className="spot-loading-retry">
      <p role="alert">有些畫作沒載入，請確認網路連線。</p>
      <button className="spot-paper-button" type="button" onClick={() => {
        setFailed(false);
        setAttempt(value => value + 1);
      }}>繼續載入</button>
    </div> : <p>{catalog ? '畫作已就緒' : label}</p>}
  </main>;
}
