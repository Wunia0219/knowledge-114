// @vitest-environment jsdom
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Downloads } from './Downloads';
import { Upload } from './Upload';
import { fileToBase64, listMaterials, uploadMaterial } from './api';

const file = { type: 'file', name: '教材 #1.txt', version: 'old-sha', size: 2048 };
const response = (data: unknown, status = 200, headers = {}) => Response.json(data, { status, headers });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); });
function setupUpload(onExpired = vi.fn()) { return render(<StrictMode><Upload onExpired={onExpired} /></StrictMode>); }
function chooseFiles() {
  fireEvent.change(screen.getByLabelText('選擇檔案'), { target: { files: [new File(['內容'], '教材 #1.txt')] } });
}
it('檔名作純文字呈現並編碼下載路徑，排除資料夾及 gitkeep', async () => {
  const name = '<img src=x onerror=alert(1)> #.txt';
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response([{ ...file, name }, { type: 'dir' }, { type: 'file', name: '.gitkeep' }])));
  render(<Downloads />);
  expect(await screen.findByText(name)).toBeTruthy();
  const entrance = screen.getByRole('link', { name: `下載 ${name}` });
  expect(entrance.getAttribute('href')).toContain(encodeURIComponent(name));
  expect(entrance.getAttribute('download')).toBe(name);
  expect(within(entrance).getByText(name)).toBeTruthy();
  expect(within(entrance).getByText('2.0 KB')).toBeTruthy();
  expect(entrance.querySelector('img')?.getAttribute('src')).toBe('/assets/images/site/library.webp');
  expect(entrance.querySelector('[onerror],button,a')).toBeNull();
  expect(document.getElementById(entrance.getAttribute('aria-describedby')!)?.textContent).toContain('TXT 檔案');
  expect(screen.getByText('2.0 KB')).toBeTruthy();
});
it('格式錯誤、限流與空目錄可辨認並重新整理恢復', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(response({ wrong: true }))
    .mockResolvedValueOnce(response({}, 429))
    .mockResolvedValueOnce(response([]));
  vi.stubGlobal('fetch', fetcher);
  render(<Downloads />);
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', '素材清單格式有誤，請稍後再試。');
  fireEvent.click(screen.getByRole('button', { name: '重新整理' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('查詢次數'));
  fireEvent.click(screen.getByRole('button', { name: '重新整理' }));
  expect(await screen.findByText('目前還沒有可下載的素材，稍後再來看看。')).toBeTruthy();
});
it('舊回應較晚完成也不能覆蓋新清單', async () => {
  let finish!: (value: Response) => void;
  vi.stubGlobal('fetch', vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValue(response([{ ...file, name: '最新.txt' }])));
  render(<Downloads />);
  fireEvent.click(screen.getByRole('button', { name: '重新整理' }));
  expect(await screen.findByText('最新.txt')).toBeTruthy();
  await act(async () => finish(response([{ ...file, name: '過期.txt' }])));
  expect(screen.queryByText('過期.txt')).toBeNull();
});
it('二進位讀取維持 Base64，非法檔名不發送請求', async () => {
  const signal = new AbortController().signal;
  expect(await fileToBase64(new File([new Uint8Array([0, 128, 255])], 'binary.bin'), signal)).toBe('AID/');
  const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
  await expect(uploadMaterial(new File(['x'], '../outside.txt'), signal)).rejects.toThrow('檔名');
  expect(fetcher).not.toHaveBeenCalled();
});
it('上傳透過同源老師 API，瀏覽器不送 GitHub 憑證', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(response({ message: '已更新' }));
  vi.stubGlobal('fetch', fetcher);
  expect(await uploadMaterial(new File(['abc'], file.name), new AbortController().signal)).toBe('已更新');
  const [url, options] = fetcher.mock.calls[0];
  expect(url).toBe('/api/teacher/materials');
  expect(options).toMatchObject({ method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } });
  expect(JSON.parse(options.body)).toEqual({ name: file.name, content: 'YWJj' });
});
it('封鎖 storage 仍能上傳，重複點擊只送出一份 POST', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  const fetcher = vi.fn(async (_url: string, options?: RequestInit) => options?.method === 'POST' ? response({}) : response([]));
  vi.stubGlobal('fetch', fetcher); setupUpload(); chooseFiles();
  const button = screen.getByRole('button', { name: '上傳' });
  fireEvent.click(button); fireEvent.click(button);
  expect(await screen.findByText('完成')).toBeTruthy();
  expect(fetcher.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
});
it('上傳尚未完成就卸載，中止請求且不繼續處理下一個檔案', async () => {
  let finish!: (value: Response) => void;
  const fetcher = vi.fn((_url: string, options?: RequestInit) => options?.method === 'POST' ? new Promise<Response>(resolve => { finish = resolve; }) : Promise.resolve(response([])));
  vi.stubGlobal('fetch', fetcher); const view = setupUpload(); chooseFiles();
  fireEvent.click(screen.getByRole('button', { name: '上傳' }));
  await waitFor(() => expect(finish).toBeDefined());
  const request = fetcher.mock.calls.find(([, options]) => options?.method === 'POST');
  view.unmount(); await act(async () => finish(response({})));
  expect(request?.[1]?.signal?.aborted).toBe(true);
  expect(fetcher.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
});
it('取消刪除不寫入，確認刪除後使用原版本 並重新整理', async () => {
  const fetcher = vi.fn(async (_url: string, options?: RequestInit) => response(options?.method === 'DELETE' ? {} : [file]));
  vi.stubGlobal('fetch', fetcher);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  setupUpload(); chooseFiles();
  fireEvent.click(await screen.findByRole('button', { name: `刪除 ${file.name}` }));
  expect(fetcher.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false);
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole('button', { name: `刪除 ${file.name}` }));
  expect(await screen.findByText(`已刪除「${file.name}」。`)).toBeTruthy();
  const operation = fetcher.mock.calls.find(([, options]) => options?.method === 'DELETE')!;
  expect(JSON.parse(operation[1]!.body as string)).toEqual({ version: file.version, name: file.name });
});
it('清單內容型別不合法時顯示格式錯誤', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response([{ type: 'file', name: 123 }])));
  await expect(listMaterials()).rejects.toThrow('素材清單格式');
});

it('批次依序上傳，一檔失敗仍處理下一檔', async () => {
  let finish!: (value: Response) => void;
  const writes: string[] = [];
  vi.stubGlobal('fetch', vi.fn((url: string, options?: RequestInit) => {
    if (options?.method === 'POST') {
      writes.push(JSON.parse(options.body as string).name);
      if (writes.length === 1) return new Promise<Response>(resolve => { finish = resolve; });
      return Promise.resolve(response({}));
    }
    return Promise.resolve(response([]));
  }));
  setupUpload(); chooseFiles();
  fireEvent.change(screen.getByLabelText('選擇檔案'), { target: { files: [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')] } });
  fireEvent.click(screen.getByRole('button', { name: '上傳' }));
  await waitFor(() => expect(writes).toHaveLength(1));
  await act(async () => finish(response({ message: '上傳失敗，請稍後再試。' }, 502)));
  expect(await screen.findByText('上傳失敗，請稍後再試。')).toBeTruthy();
  expect(await screen.findByText('完成')).toBeTruthy();
  expect(writes).toEqual(['a.txt', 'b.txt']);
});

it('登入逾時停止素材管理', async () => {
  const expired = vi.fn();
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response({}, 401))));
  setupUpload(expired);
  await waitFor(() => expect(expired).toHaveBeenCalledOnce());
});

it('刪除衝突保留清單並重新啟用按鈕', async () => {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, options?: RequestInit) => options?.method === 'DELETE' ? response({ message: '素材已被其他操作更新，請重新整理後再試。' }, 409) : response([file])));
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  setupUpload(); chooseFiles();
  fireEvent.click(await screen.findByRole('button', { name: `刪除 ${file.name}` }));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', '素材已被其他操作更新，請重新整理後再試。');
  expect((screen.getByRole('button', { name: `刪除 ${file.name}` }) as HTMLButtonElement).disabled).toBe(false);
});
