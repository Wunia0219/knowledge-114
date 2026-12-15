import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { materialLimitMessage, materialRequestLimit, maxEncodedBytes, maxMaterialBytes, validMaterialName } from '../features/materials/contract.ts';

export function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers });
}

const catalogKey = 'catalog.json';
const conflict = () => json({ message: '素材已被其他操作更新，請重新整理後再試。' }, 409);
const tooLarge = () => json({ message: materialLimitMessage }, 413);

async function readMutation(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return json({ message: '資料格式有誤。' }, 415);
  const limit = materialRequestLimit(request.method);
  if (Number(request.headers.get('Content-Length')) > limit) return tooLarge();
  if (!request.body) return json({ message: '缺少資料。' }, 400);
  // 即使沒有 Content-Length，也要在解析 JSON 前限制實際收到的位元組。
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) return tooLarge();
      text += decoder.decode(value, { stream: true });
    }
    const input = JSON.parse(text + decoder.decode());
    if (!validMaterialName(input?.name)) return json({ message: '檔名不合法。' }, 400);
    return input;
  } catch {
    return json({ message: '資料格式有誤。' }, 400);
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function handleMaterials(request, store, publicRead = false) {
  if (!store) return json({ message: '素材儲存服務尚未設定。' }, 503);
  const name = new URL(request.url).searchParams.get('name');
  if (publicRead && request.method !== 'GET') return json({ message: '不支援此操作。' }, 405);
  if (publicRead && name !== null && !validMaterialName(name)) return json({ message: '找不到素材。' }, 404);
  const input = request.method === 'GET' ? null : await readMutation(request);
  if (input instanceof Response) return input;
  const catalog = await store.get(catalogKey);
  const entries = catalog ? await catalog.json() : [];
  if (!Array.isArray(entries) || (catalog && !catalog.httpEtag)) throw new Error('Invalid R2 catalog');

  if (request.method === 'GET') {
    if (!publicRead || name === null) return json(entries.map(({ name, size, version }) => ({ type: 'file', name, size, version })));
    const entry = entries.find(item => item.name === name);
    if (!entry) return json({ message: '找不到素材。' }, 404);
    const result = await store.get(entry.key);
    if (!result) return json({ message: '找不到素材。' }, 404);
    const encodedName = encodeURIComponent(name).replace(/['()*]/g, ch => '%' + ch.charCodeAt(0).toString(16));
    return new Response(result.body, { headers: {
      'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodedName}`,
      'Content-Length': String(entry.size),
    } });
  }

  const existing = entries.find(item => item.name === input.name);
  const next = entries.filter(item => item !== existing);
  let uploadedKey;
  if (request.method === 'DELETE') {
    if (!existing || existing.version !== input.version) return conflict();
  } else {
    if (typeof input.content !== 'string') return json({ message: '無法讀取檔案。' }, 400);
    if (input.content.length > maxEncodedBytes) return tooLarge();
    const bytes = Buffer.from(input.content, 'base64');
    if (bytes.length > maxMaterialBytes) return tooLarge();
    if (bytes.toString('base64') !== input.content) return json({ message: '無法讀取檔案。' }, 400);
    const version = randomUUID();
    uploadedKey = 'files/' + version;
    const created = await store.put(uploadedKey, bytes, {
      httpMetadata: { contentType: 'application/octet-stream' },
      onlyIf: new Headers({ 'If-None-Match': '*' }),
    });
    if (!created) return conflict();
    next.push({ name: input.name, size: bytes.length, version, key: uploadedKey });
  }
  const updated = await store.put(catalogKey, JSON.stringify(next), {
    httpMetadata: { contentType: 'application/json' },
    onlyIf: new Headers(catalog ? { 'If-Match': catalog.httpEtag } : { 'If-None-Match': '*' }),
  });
  if (!updated) {
    if (uploadedKey) await store.delete(uploadedKey);
    return conflict();
  }
  if (existing) {
    // 目錄已更新，清理舊檔失敗時不可讓使用者誤以為寫入失敗。
    try { await store.delete(existing.key); }
    catch { console.error('R2 material cleanup failed', existing.key); }
  }
  return json({ message: request.method === 'DELETE' ? '已刪除' : existing ? '已更新' : '完成' });
}
