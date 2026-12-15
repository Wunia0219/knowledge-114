import { createElement, useEffect, useRef, useState } from 'react';
import { GalleryBack, Mascot, musicSrc, prepareGallery } from './GalleryArt';
import { levels, preloadLevels, type Level } from './levels';
import { SpotTheDifference } from './SpotTheDifference';

type LoadingEffects = {
  registerWords(words: Record<string, null>): void;
  P: { fill: string; shade: string; shadeDeep: string; line: string; accent: string; ink: string };
};

async function prepareMusic(cache: Map<string, string>, signal: AbortSignal) {
  if (cache.has(musicSrc)) return;
  try {
    const response = await fetch(musicSrc, { signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]) });
    if (!response.ok) return;
    const blob = await response.blob();
    if (!signal.aborted && blob.size && blob.type.startsWith('audio/')) cache.set(musicSrc, URL.createObjectURL(blob));
  } catch {
    // 音樂無法預載時仍可入場，播放器會直接嘗試原網址。
  }
}

export function GalleryEntrance() {
  const [cache] = useState(() => new Map<string, string>());
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [fraction, setFraction] = useState(0);
  const [catalog, setCatalog] = useState<Level[]>();
  const [finished, setFinished] = useState(false);

  useEffect(() => () => {
    for (const url of cache.values()) URL.revokeObjectURL(url);
    cache.clear();
  }, [cache]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // 進度依通過驗證的題庫位元組計算。大廳尚未備妥前最多顯示 99%。
    const report = (value: number) => setFraction(Math.min(99, Math.floor(value * 100)) / 100);
    void Promise.all([
      preloadLevels(cache, signal, report, attempt > 0),
      prepareGallery(signal),
      prepareMusic(cache, signal),
    ]).then(([result]) => {
      if (!signal.aborted) setCatalog(result);
    }).catch(() => {
      if (signal.aborted) return;
      controller.abort();
      setFailed(true);
    });
    return () => controller.abort();
  }, [attempt, cache]);

  if (catalog && finished) return <SpotTheDifference levels={catalog} music={cache.get(musicSrc)} />;
  return <LoadingScreen failed={failed} fraction={catalog ? 1 : fraction} onFinish={setFinished} retry={() => {
    setFailed(false);
    setAttempt(value => value + 1);
  }} />;
}

function LoadingScreen({ failed, fraction, onFinish, retry }: {
  failed: boolean; fraction: number; onFinish(done: boolean): void; retry(): void;
}) {
  const [animated, setAnimated] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const ready = fraction === 1;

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
        // 文字由頁面呈現，僅使用雲朵和完成動畫。
        fx.registerWords({ gogo: null, don: null });
        Object.assign(fx.P, {
          fill: '#f5fcff', shade: '#c3e5f6', shadeDeep: '#8dbfdb',
          line: '#39759d', accent: '#6eb4dd', ink: '#193d5b',
        });
        setAnimated(true);
      } catch {
        // 動畫載入失敗時保留原生進度條。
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
    const progress = bar.current;
    if (!ready) {
      progress?.setAttribute('value', String(fraction));
      return;
    }
    if (!progress) {
      onFinish(true);
      return;
    }
    // 即使背景分頁暫停了動畫，仍能在時限內進入大廳。
    let timeout = window.setTimeout(() => onFinish(true), 4500);
    function complete() {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => onFinish(true), 1050);
    }
    progress.addEventListener('sakuga:done', complete);
    progress.setAttribute('value', '1');
    return () => {
      progress.removeEventListener('sakuga:done', complete);
      window.clearTimeout(timeout);
    };
  }, [ready, animated, fraction, onFinish]);

  const label = `正在載入 ${levels.length} 幅名畫`;
  return <main className="spot-game-shell spot-loading" aria-label="大耳狗來找碴">
    <GalleryBack />
    <div className="spot-loading-content">
      <Mascot loading />
      <div className="spot-loading-meter">
        <span className="spot-loading-lettering" lang="en" aria-hidden="true">
          {failed ? 'PAUSED' : ready ? 'READY!' : 'LOADING…'}
        </span>
        {animated ? createElement('sakuga-progress', {
          ref: bar, label, 'done-label': '100%', 'check-placement': 'end',
        }) :
          <div className="spot-loading-basic">
            <progress value={fraction} max={1} aria-label={label} />
            <span className="spot-loading-percent" aria-hidden="true">{Math.round(fraction * 100)}%</span>
          </div>}
      </div>
      {failed ? <div className="spot-loading-retry">
        <p role="alert">圖片載入不完整，請確認網路連線。</p>
        <button className="spot-paper-button" type="button" onClick={retry}>繼續載入</button>
      </div> : <p role="status">{ready ? '畫作已就緒' : label}</p>}
    </div>
  </main>;
}
