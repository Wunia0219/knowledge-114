import { afterEach, expect, it, vi } from 'vitest';
import { art, catalogFiles, levels, matchPoint, preloadLevels } from './levels';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('載入全部畫作與遮罩，進度依實際位元組遞增，重試只補缺漏檔案', async () => {
  expect(levels).toHaveLength(100);
  expect(levels.at(-1)?.title).toBe('百幅名畫展');
  expect(new Set(catalogFiles.map(item => item.path)).size).toBe(300);
  const files = new Map(catalogFiles.map(file => [art + file.path + '?v=' + encodeURIComponent(file.sha256.slice(0, 16)), file]));
  const cache = new Map<string, string>();
  const progress: number[] = [];
  let serial = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:' + ++serial);
  const request = vi.fn(async (url: string, options: RequestInit) => {
    const file = files.get(url)!;
    expect(options.integrity).toBe('sha256-' + file.sha256);
    return { ok: true, blob: async () => ({ size: file.bytes, type: file.path.endsWith('.png') ? 'image/png' : 'image/webp' }) };
  });
  vi.stubGlobal('fetch', request);
  const signal = new AbortController().signal;
  const loaded = await preloadLevels(cache, signal, value => progress.push(value));
  expect(request).toHaveBeenCalledTimes(300);
  expect(cache.size).toBe(300);
  expect(progress.every((value, i) => !i || value > progress[i - 1])).toBe(true);
  expect(progress.at(-1)).toBe(1);
  expect(loaded[99].panels).toEqual(levels[99].panels.map(path => cache.get(path)));
  expect(loaded[99].mask).toBe(cache.get(levels[99].mask));

  cache.delete(levels[0].mask);
  request.mockResolvedValueOnce({ ok: true, blob: async () => ({ size: 1, type: 'image/png' }) });
  await expect(preloadLevels(cache, signal, vi.fn())).rejects.toThrow(levels[0].mask);
  expect(cache.size).toBe(299);
  await preloadLevels(cache, signal, vi.fn(), true);
  expect(request).toHaveBeenCalledTimes(302);
  expect(request).toHaveBeenLastCalledWith(expect.stringContaining(levels[0].mask), expect.objectContaining({ cache: 'reload' }));
});

it('離場後即使回應送達也不建立圖片網址或更新進度', async () => {
  const controller = new AbortController();
  const progress = vi.fn();
  const cache = new Map<string, string>();
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true, blob: async () => { controller.abort(); return {}; },
  })));
  await expect(preloadLevels(cache, controller.signal, progress)).rejects.toMatchObject({ name: 'AbortError' });
  expect(cache.size).toBe(0);
  expect(progress).not.toHaveBeenCalled();
});

it('鈕扣邊緣與草叉分開命中，不因點擊順序或容錯大小而改變', () => {
  const width = 758, height = 1024;
  const labels = new Uint8Array(width * height);
  const areas = Uint32Array.of(0, 79530, 26591, 2898, 1485, 416);
  // 《美國哥德式》相鄰遮罩的代表像素。
  labels[650 * width + 619] = 2;
  labels[698 * width + 504] = 2;
  labels[644 * width + 613] = 5;
  const button = { x: 484 / 592, y: 508 / 800 };
  const fork = { x: 394 / 592, y: 546 / 800 };
  for (const radius of [5, 8, 14, 30]) {
    const picks = [button, button, fork, fork, button];
    expect(picks.map(point => matchPoint({ width, height, labels, areas }, point, radius)?.id))
      .toEqual([5, 5, 2, 2, 5]);
  }
  expect(matchPoint({ width, height, labels, areas }, { x: 604 / width, y: 644 / height }, 5)).toBeUndefined();
});
