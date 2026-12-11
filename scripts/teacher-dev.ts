import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

type TeacherHandler = (request: Request, env: (name: string) => string | undefined) => Promise<Response>;
const handlerUrl = new URL('../netlify/functions/teacher.mjs', import.meta.url).href;
const maxRequestBytes = 6 * 1024 * 1024;

async function forward(req: IncomingMessage, res: ServerResponse, get: (name: string) => string | undefined) {
  const method = req.method || 'GET';
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  const signal = new AbortController();
  res.once('close', () => signal.abort());

  const chunks: Buffer[] = [];
  if (method !== 'GET' && method !== 'HEAD') {
    let length = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      length += chunk.length;
      if (length > maxRequestBytes) {
        req.resume();
        res.writeHead(413, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ message: '每個檔案上限為 4 MB。' }));
        return;
      }
      chunks.push(chunk);
    }
  }
  const { handleTeacher } = await import(handlerUrl) as { handleTeacher: TeacherHandler };
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const response = await handleTeacher(new Request(url, {
    method, headers, signal: signal.signal, body: chunks.length ? new Uint8Array(Buffer.concat(chunks)) : undefined,
  }), get);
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
