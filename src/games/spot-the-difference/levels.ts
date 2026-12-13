import index from '../../../assets/images/spot-the-difference/levels/index.json';

export const art = `${import.meta.env.BASE_URL}assets/images/spot-the-difference/`;
export const levels = index;
export type Level = typeof levels[number];

export interface Point { x: number; y: number }
export interface Match extends Point { id: number }
export interface DifferenceMask {
  width: number;
  height: number;
  labels: Uint8Array;
}

export async function loadMask(level: Level, signal: AbortSignal): Promise<DifferenceMask> {
  const image = new Image();
  const response = await fetch(art + level.mask, { signal });
  if (!response.ok) throw new Error('無法載入答案遮罩');
  const url = URL.createObjectURL(await response.blob());
  try {
    signal.throwIfAborted();
    image.src = url;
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
    const ids = new Set<number>();
    for (let i = 0; i < labels.length; i++) {
      labels[i] = data[i * 4];
      ids.add(labels[i]);
    }
    if (ids.size !== 6 || [...ids].some(id => id > 5)) throw new Error('答案遮罩內容錯誤');
    return { width, height, labels };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Match an exact mask pixel first, then the closest changed pixel within the touch tolerance. */
export function matchPoint(mask: DifferenceMask, point: Point, radius: number): Match | undefined {
  const { width, height, labels } = mask;
  const x = Math.floor(point.x * width), y = Math.floor(point.y * height);
  if (x < 0 || x >= width || y < 0 || y >= height) return;
  let nearest = radius * radius;
  let result: Match | undefined;
  for (let row = Math.max(0, y - radius); row <= Math.min(height - 1, y + radius); row++) {
    for (let col = Math.max(0, x - radius); col <= Math.min(width - 1, x + radius); col++) {
      const id = labels[row * width + col];
      const distance = (row - y) ** 2 + (col - x) ** 2;
      if (!id || distance > nearest || (result && distance === nearest)) continue;
      nearest = distance;
      result = { id, x: (col + .5) / width, y: (row + .5) / height };
    }
  }
  return result;
}
