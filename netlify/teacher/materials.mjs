import { randomUUID } from 'node:crypto';
import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { maxMaterialBytes, validMaterialName } from '../../src/features/materials/contract.ts';

export function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export function connectMaterials(get) {
  const raw = get('TEACHER_R2_STORAGE');
  if (!raw) return null;
  const { account, bucket, accessKeyId, secretAccessKey } = JSON.parse(raw);
  if (!/^[a-f0-9]{32}$/.test(account) || !bucket || !accessKeyId || !secretAccessKey) return null;
  const client = new S3Client({ region: 'auto', endpoint: `https://${account}.r2.cloudflarestorage.com`,
    forcePathStyle: true, credentials: { accessKeyId, secretAccessKey }, requestChecksumCalculation: 'WHEN_REQUIRED' });
  return { bucket, send: (command, options) => client.send(command, options) };
}

const catalogKey = 'catalog.json';
const conflict = () => json({ message: '素材已被其他操作更新，請重新整理後再試。' }, 409);

export async function handleMaterials(request, store, publicRead = false) {
  if (!store) return json({ message: '素材儲存服務尚未設定。' }, 503);
  const send = (Command, args) => store.send(new Command({ Bucket: store.bucket, ...args }), {
    abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
  });
  let entries = [], etag;
  try {
    const result = await send(GetObjectCommand, { Key: catalogKey });
    entries = JSON.parse(await result.Body.transformToString());
    etag = result.ETag;
    if (!Array.isArray(entries) || !etag) throw new Error('Invalid R2 catalog');
  } catch (error) {
    if (error.name !== 'NoSuchKey') throw error;
  }

  if (request.method === 'GET') {
    const name = new URL(request.url).searchParams.get('name');
    if (!publicRead || name === null) return json(entries.map(({ name, size, version }) => ({ type: 'file', name, size, version })));
    const entry = entries.find(item => item.name === name);
    if (!entry || !validMaterialName(name)) return json({ message: '找不到素材。' }, 404);
    const result = await send(GetObjectCommand, { Key: entry.key });
    const encodedName = encodeURIComponent(name).replace(/['()*]/g, ch => '%' + ch.charCodeAt(0).toString(16));
    return new Response(result.Body.transformToWebStream(), { headers: {
      'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodedName}`,
      'Content-Length': String(entry.size), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    } });
  }

  if (publicRead) return json({ message: '不支援此操作。' }, 405);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return json({ message: '資料格式有誤。' }, 415);
  const input = await request.json().catch(() => null);
  if (!validMaterialName(input?.name)) return json({ message: '檔名不合法。' }, 400);
  const existing = entries.find(item => item.name === input.name);
  const next = entries.filter(item => item !== existing);
  let uploadedKey;
  if (request.method === 'DELETE') {
    if (!existing || existing.version !== input.version) return conflict();
  } else {
    if (typeof input.content !== 'string') return json({ message: '無法讀取檔案。' }, 400);
    if (input.content.length > 4 * Math.ceil(maxMaterialBytes / 3)) return json({ message: '每個檔案上限為 4 MB。' }, 413);
    const bytes = Buffer.from(input.content, 'base64');
    if (bytes.length > maxMaterialBytes) return json({ message: '每個檔案上限為 4 MB。' }, 413);
    if (bytes.toString('base64') !== input.content) return json({ message: '無法讀取檔案。' }, 400);
    const version = randomUUID();
    uploadedKey = 'files/' + version;
    await send(PutObjectCommand, { Key: uploadedKey, Body: bytes, ContentType: 'application/octet-stream', IfNoneMatch: '*' });
    next.push({ name: input.name, size: bytes.length, version, key: uploadedKey });
  }
  try {
    await send(PutObjectCommand, { Key: catalogKey, Body: JSON.stringify(next), ContentType: 'application/json',
      ...(etag ? { IfMatch: etag } : { IfNoneMatch: '*' }) });
  } catch (error) {
    if (![409, 412].includes(error.$metadata?.httpStatusCode)) throw error;
    if (uploadedKey) await send(DeleteObjectCommand, { Key: uploadedKey });
    return conflict();
  }
  if (existing) {
    // The catalog change is committed. A failed cleanup must not report the mutation as failed.
    try { await send(DeleteObjectCommand, { Key: existing.key }); }
    catch { console.error('R2 material cleanup failed', existing.key); }
  }
  return json({ message: request.method === 'DELETE' ? '已刪除' : existing ? '已更新' : '完成' });
}
