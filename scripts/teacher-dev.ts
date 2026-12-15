import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';

type TeacherHandler = (request: Request, env: (name: string) => unknown) => Promise<Response>;
const handlerUrl = new URL('../src/worker/teacher.mjs', import.meta.url).href;

// Keep the existing optional S3 credentials local to Vite. Production uses an R2 binding.
function localBucket(raw: string | undefined, signal: AbortSignal) {
  if (!raw) return;
  const { account, bucket, accessKeyId, secretAccessKey } = JSON.parse(raw);
  if (!/^[a-f0-9]{32}$/.test(account) || !bucket || !accessKeyId || !secretAccessKey) return;
  const client = new S3Client({ region: 'auto', endpoint: `https://${account}.r2.cloudflarestorage.com`,
    forcePathStyle: true, credentials: { accessKeyId, secretAccessKey }, requestChecksumCalculation: 'WHEN_REQUIRED' });
  const options = () => ({ abortSignal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
  return {
    async get(key: string) {
      try {
        const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }), options());
        const body = result.Body!;
        return { httpEtag: result.ETag, json: async () => JSON.parse(await body.transformToString()),
          get body() { return body.transformToWebStream(); } };
      } catch (error) {
        if (error instanceof Error && error.name === 'NoSuchKey') return null;
        throw error;
      }
    },
    async put(key: string, body: string | Uint8Array, config: { onlyIf: Headers; httpMetadata: { contentType: string } }) {
      try {
        return await client.send(new PutObjectCommand({
          Bucket: bucket, Key: key, Body: body, ContentType: config.httpMetadata.contentType,
          IfMatch: config.onlyIf.get('If-Match') ?? undefined, IfNoneMatch: config.onlyIf.get('If-None-Match') ?? undefined,
        }), options());
      } catch (error) {
        const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
        if (status === 409 || status === 412) return null;
        throw error;
      }
    },
    delete: (key: string) => client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), options()),
  };
}

async function forward(req: IncomingMessage, res: ServerResponse, get: (name: string) => string | undefined) {
  const method = req.method || 'GET';
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  const signal = new AbortController();
  res.once('close', () => signal.abort());

  // 與正式 Worker 共用驗證與串流上限。中途拒收時仍須送出 HTTP 回應。
  const body = method === 'GET' || method === 'HEAD' ? undefined
    : Readable.toWeb(Readable.from(req.iterator({ destroyOnReturn: false }), { objectMode: false }));
  const { handleTeacher } = await import(handlerUrl) as { handleTeacher: TeacherHandler };
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const init = { method, headers, signal: signal.signal, body: body as ReadableStream<Uint8Array> | undefined, duplex: 'half' };
  const response = await handleTeacher(new Request(url, init),
    name => name === 'MATERIALS' ? localBucket(get('TEACHER_R2_STORAGE'), signal.signal) : get(name));
  req.resume();
  res.statusCode = response.status;
  for (const [name, value] of response.headers) if (name !== 'set-cookie') res.setHeader(name, value);
  const cookies = response.headers.getSetCookie();
  if (cookies.length) res.setHeader('Set-Cookie', cookies);
  res.end(Buffer.from(await response.arrayBuffer()));
}

export function teacherDev(env: Record<string, string>): Plugin {
  return {
    name: 'teacher-api-local',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/teacher/')) return next();
        void forward(req, res, name => env[name]).catch(() => {
          if (res.destroyed) return;
          res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ message: '本機老師工具服務暫時無法連線。' }));
        });
      });
    },
  };
}
