import index from '../../../assets/images/spot-the-difference/levels/index.json';
import { DIFFERENCES } from './rules';

export const art = `${import.meta.env.BASE_URL}assets/images/spot-the-difference/`;
export type Level = typeof index[number];
export const levels = index;
export const catalogFiles = levels.flatMap(level => [...level.panels, level.mask]
  .map((path, i) => ({ path, sha256: level.sha256[i], bytes: level.bytes[i] })))
  .sort((a, b) => b.bytes - a.bytes);
const totalBytes = catalogFiles.reduce((sum, file) => sum + file.bytes, 0);

/** 先傳大檔，減少最後等待單一大圖的時間。只保留壓縮檔，進關時才解碼。 */
export async function preloadLevels(cache: Map<string, string>, signal: AbortSignal, progress: (done: number) => void, retry = false) {
  const pending = catalogFiles.filter(file => !cache.has(file.path));
  let downloaded = totalBytes - pending.reduce((sum, file) => sum + file.bytes, 0);
  let next = 0;
  async function download() {
    while (next < pending.length) {
      signal.throwIfAborted();
      const { path, sha256, bytes } = pending[next++];
      const response = await fetch(art + path + '?v=' + encodeURIComponent(sha256.slice(0, 16)), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]), cache: retry ? 'reload' : 'force-cache',
        integrity: 'sha256-' + sha256, credentials: 'omit',
      });
      if (!response.ok) throw new Error(path);
      const blob = await response.blob();
      signal.throwIfAborted();
      const type = path.endsWith('.png') ? 'image/png' : 'image/webp';
      if (blob.size !== bytes || blob.type !== type) throw new Error(path);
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

/** 左右圖共用判定，已找到的順序不影響下一次命中。 */
export function matchPoint(mask: DifferenceMask, point: Point, radius: number): Match | undefined {
  const { width, height, labels, areas } = mask;
  const x = Math.floor(point.x * width), y = Math.floor(point.y * height);
  if (x < 0 || x >= width || y < 0 || y >= height) return;

  // 草叉等大面積差異可能包圍小鈕扣，沿小物件實際輪廓判定優先權。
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
  // 只有兩者同時命中才調整優先權，不擴大空白區的容錯。
  if (result && small && areas[result.id] >= 4 * areas[small.id]) return small;
  return result;
}
