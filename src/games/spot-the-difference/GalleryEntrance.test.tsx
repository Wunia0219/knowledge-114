// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GalleryEntrance } from './GalleryEntrance';
import { musicSrc } from './GalleryArt';
import { art, catalogFiles } from './levels';

const files = new Map(catalogFiles.map(file => [art + file.path, file]));
const revoke = vi.fn();
const decode = vi.fn<() => Promise<void>>();
const motion = { matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() };

function imageResponse(url: string) {
  const file = files.get(url.split('?')[0])!;
  return { ok: true, blob: async () => ({ size: file.bytes, type: file.path.endsWith('.png') ? 'image/png' : 'image/webp' }) };
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => motion);
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:' + Math.random());
    static revokeObjectURL = revoke;
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: decode.mockResolvedValue(undefined) });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it('題庫載完仍等待大廳解碼，音樂失敗可入場，離場釋放圖片並解除動態偏好監聽', async () => {
  let finish!: () => void;
  decode.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }));
  vi.stubGlobal('fetch', async (url: string) => url === musicSrc ? { ok: false } : imageResponse(url));
  const view = render(<GalleryEntrance />);
  expect(await screen.findByText('99%')).toBeTruthy();
  expect(screen.queryByText('單人模式')).toBeNull();
  await act(async () => finish());
  expect(screen.getByText('單人模式')).toBeTruthy();
  expect(view.container.querySelector('audio')?.getAttribute('src')).toBe(musicSrc);
  expect(motion.removeEventListener).toHaveBeenCalledOnce();
  view.unmount();
  expect(revoke).toHaveBeenCalledTimes(files.size);
});

it('中途失敗只重試缺檔，音樂不重抓，所有暫存網址都會釋放', async () => {
  const missing = art + catalogFiles.at(-1)!.path;
  const request = vi.fn(async (url: string, options: RequestInit) => {
    if (url === musicSrc) return { ok: true, blob: async () => ({ size: 10, type: 'audio/mpeg' }) };
    if (url.startsWith(missing + '?') && options.cache !== 'reload') throw new TypeError('integrity');
    return imageResponse(url);
  });
  vi.stubGlobal('fetch', request);
  const view = render(<GalleryEntrance />);
  const retry = await screen.findByRole('button', { name: '繼續載入' });
  expect(screen.queryByText('100%')).toBeNull();
  fireEvent.click(retry);
  expect(await screen.findByText('競賽模式')).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(files.size + 2);
  expect(request).toHaveBeenLastCalledWith(expect.stringContaining(missing), expect.objectContaining({ cache: 'reload' }));
  expect(view.container.querySelector('audio')?.src).toMatch(/^blob:/);
  view.unmount();
  expect(revoke).toHaveBeenCalledTimes(files.size + 1);
});
