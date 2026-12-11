import { maxMaterialBytes, validMaterialName } from './contract';

export interface Material { name: string; size: number; version: string }
const libraryOrigin = import.meta.env.BASE_URL === '/' ? '' : (import.meta.env.VITE_TEACHER_PORTAL_URL || 'https://anita-learning-guild.netlify.app');
const library = libraryOrigin.replace(/\/$/, '') + '/api/teacher/library';
export const downloadURL = (name: string) => library + '?name=' + encodeURIComponent(name);
export const formatSize = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
export const fileFormat = (name: string) => name.match(/\.([a-z0-9]+)$/i)?.[1]?.toUpperCase();

function check(response: Response, action: string) {
  if (response.ok) return;
  if (response.status === 429) throw new Error('查詢次數暫時用完了，請稍後再試。');
  throw new Error(`${action}（HTTP ${response.status}）`);
}
export const errorMessage = (error: unknown) => error instanceof TypeError ? '無法連線，請稍後再試。' : error instanceof Error ? error.message : '操作失敗，請稍後再試。';

export async function downloadMaterial(file: Material, signal: AbortSignal) {
  const response = await fetch(downloadURL(file.name), { signal });
  if (!response.ok) throw new Error(`下載失敗（HTTP ${response.status}）`);
  const blob = await response.blob();
  signal.throwIfAborted();

  // A same-origin blob lets the browser save PDFs and other inline formats under the original name.
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export async function listMaterials(signal?: AbortSignal): Promise<Material[]> {
  const response = await fetch(library, { signal, credentials: 'omit' });
  check(response, '載入失敗');
  return parseMaterials(await response.json().catch(() => null));
}

function parseMaterials(data: unknown): Material[] {
  if (!Array.isArray(data)) throw new Error('素材清單格式有誤，請稍後再試。');
  const files: Material[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object' || typeof item.type !== 'string') throw new Error('素材清單格式有誤，請稍後再試。');
    if (item.type !== 'file' || item.name === '.gitkeep') continue;
    if (!validMaterialName(item.name) || typeof item.version !== 'string' || !item.version || typeof item.size !== 'number' || !Number.isFinite(item.size) || item.size < 0) throw new Error('素材清單格式有誤，請稍後再試。');
    files.push({ name: item.name, version: item.version, size: item.size });
  }
  return files.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
}

export function fileToBase64(file: File, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const cleanup = () => signal.removeEventListener('abort', abort);
    const abort = () => { reader.abort(); cleanup(); reject(new DOMException('已取消', 'AbortError')); };
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    reader.onerror = () => { cleanup(); reject(new Error('無法讀取檔案。')); };
    reader.onload = () => {
      cleanup();
      const bytes = new Uint8Array(reader.result as ArrayBuffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      resolve(btoa(binary));
    };
    reader.readAsArrayBuffer(file);
  });
}

export const teacherApi = '/api/teacher';
export class TeacherSessionExpired extends Error {}

export async function teacherRequest(action: string, options: RequestInit = {}) {
  const response = await fetch(`${teacherApi}/${action}`, { ...options, credentials: 'same-origin', cache: 'no-store' });
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('這個預覽尚未連接 Google 登入服務。');
  const data = await response.json();
  if (response.status === 401) throw new TeacherSessionExpired('登入已過期，請重新登入。');
  if (!response.ok) throw new Error(typeof data?.message === 'string' ? data.message : '操作失敗，請稍後再試。');
  return data;
}

export async function listManagedMaterials(signal?: AbortSignal) {
  return parseMaterials(await teacherRequest('materials', { signal }));
}

export async function uploadMaterial(file: File, signal: AbortSignal) {
  if (!validMaterialName(file.name)) throw new Error('檔名不合法。');
  if (file.size > maxMaterialBytes) throw new Error('每個檔案上限為 4 MB。');
  const content = await fileToBase64(file, signal);
  signal.throwIfAborted();
  const result = await teacherRequest('materials', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ name: file.name, content }) });
  return result?.message === '已更新' ? '已更新' : '完成';
}

export async function deleteMaterial(file: Material, signal: AbortSignal) {
  if (!validMaterialName(file.name)) throw new Error('檔名不合法。');
  if (!file.version) throw new Error('無法確認現有檔案，請重新整理後再試。');
  await teacherRequest('materials', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ name: file.name, version: file.version }) });
}
