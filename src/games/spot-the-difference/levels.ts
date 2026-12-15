import index from '../../../assets/images/spot-the-difference/levels/index.json';
import { DIFFERENCES } from './rules';

export const art = `${import.meta.env.BASE_URL}assets/images/spot-the-difference/`;
export type Level = typeof index[number];
export const levels = index;
export const catalogFiles = levels.flatMap(level => [...level.panels, level.mask]
  .map((path, i) => ({ path, revision: level.revision, bytes: level.bytes[i] })));
const totalBytes = catalogFiles.reduce((sum, file) => sum + file.bytes, 0);

/** Keep compressed files until the game unmounts. Only decode the current pair. */
export async function preloadLevels(cache: Map<string, string>, signal: AbortSignal, progress: (done: number) => void, retry = false) {
  const pending = catalogFiles.filter(file => !cache.has(file.path));
  let downloaded = totalBytes - pending.reduce((sum, file) => sum + file.bytes, 0);
  let next = 0;
  async function download() {
    while (next < pending.length) {
      signal.throwIfAborted();
      const { path, revision, bytes } = pending[next++];
      const response = await fetch(art + path + '?v=' + revision, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]), cache: retry ? 'reload' : 'force-cache',
      });
      if (!response.ok) throw new Error(path);
      const blob = await response.blob();
      signal.throwIfAborted();
      if (blob.size !== bytes || !blob.type.startsWith('image/')) throw new Error(path);
      cache.set(path, URL.createObjectURL(blob));
      downloaded += bytes;
      progress(downloaded / totalBytes);
    }
  }
  await Promise.all(Array.from({ length: 6 }, download));
  signal.throwIfAborted();
  return levels.map(level => ({
    ...level, panels: level.panels.map(path => cache.get(path)!), mask: cache.get(level.mask)!,
  }));
}

export interface Point { x: number; y: number }
export interface Match extends Point { id: number }
export interface DifferenceMask {
  width: number;
  height: number;
  labels: Uint8Array;
  areas: Uint32Array;
}

export async function loadMask(level: Level, signal: AbortSignal): Promise<DifferenceMask> {
  const image = new Image();
  image.src = level.mask;
  await image.decode();
  signal.throwIfAborted();
  const { width, height } = level;
  if (image.naturalWidth !== width || image.naturalHeight !== height) throw new Error('答案尺寸錯誤');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('無法讀取答案遮罩');
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, width, height);
  const labels = new Uint8Array(width * height);
  const areas = new Uint32Array(DIFFERENCES + 1);
  for (let i = 0; i < labels.length; i++) {
    const id = data[i * 4];
    if (id > DIFFERENCES) throw new Error('答案遮罩內容錯誤');
    labels[i] = id;
    areas[id]++;
  }
  if (areas.includes(0)) throw new Error('答案遮罩內容錯誤');
  return { width, height, labels, areas };
}

/** Keep the same ownership in both paintings, independent of discovery order. */
export function matchPoint(mask: DifferenceMask, point: Point, radius: number): Match | undefined {
  const { width, height, labels, areas } = mask;
  const x = Math.floor(point.x * width), y = Math.floor(point.y * height);
  if (x < 0 || x >= width || y < 0 || y >= height) return;

  // A broad edit can wrap around a tiny clue (e.g. the fork around the button).
  // Check a narrow margin around the actual small mask, never its bounding box.
  const margin = radius > 0 ? Math.round(width * .016) : 0;
  const reach = Math.max(radius, margin);
  const smallArea = width * height * .005;
  let nearest = radius ** 2;
  let nearestSmall = margin ** 2;
  let result: Match | undefined;
  let small: Match | undefined;
  for (let row = Math.max(0, y - reach); row <= Math.min(height - 1, y + reach); row++) {
    for (let col = Math.max(0, x - reach); col <= Math.min(width - 1, x + reach); col++) {
      const id = labels[row * width + col];
      if (!id) continue;
      const distance = (row - y) ** 2 + (col - x) ** 2;
      if (distance < nearest || (!result && distance === nearest)) {
        nearest = distance;
        result = { id, x: (col + .5) / width, y: (row + .5) / height };
      }
      if (areas[id] <= smallArea && (distance < nearestSmall || (!small && distance === nearestSmall))) {
        nearestSmall = distance;
        small = { id, x: (col + .5) / width, y: (row + .5) / height };
      }
    }
  }
  // Resolve competing hits only. Keep the original miss tolerance on empty canvas.
  if (result && small && areas[result.id] >= 4 * areas[small.id]) return small;
  return result;
}
