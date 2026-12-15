import { clearSession, firebaseSession, finishGoogle, readConfig, startGoogle, verifiedTeacher } from './firebase-auth.mjs';
import { handleMaterials, json } from './materials.mjs';

const methods = { library: ['GET'], start: ['POST'], callback: ['GET'], login: ['POST'], session: ['GET'], logout: ['POST'], materials: ['GET', 'POST', 'DELETE'] };

async function route(request, action, get, fetcher, firebaseKeys, limit) {
  const allowed = Object.hasOwn(methods, action) && methods[action];
  if (!allowed) return json({ message: '找不到老師工具。' }, 404);
  if (!allowed.includes(request.method)) return json({ message: '不支援此操作。' }, 405, { Allow: allowed.join(', ') });

  if (action === 'library') {
    const blocked = await limit('LIBRARY_LIMIT');
    return blocked ?? handleMaterials(request, get('MATERIALS'), true);
  }

  const settings = readConfig(get);
  if (!settings || new URL(request.url).origin !== settings.origin) return json({ message: '這個預覽尚未連接 Google 登入服務。' }, 503);
  if (request.method !== 'GET' && request.headers.get('Origin') !== settings.origin) return json({ message: '請從公會的老師工具操作。' }, 403);

  if (['start', 'callback', 'login'].includes(action)) {
    const blocked = await limit('LOGIN_LIMIT');
    if (blocked) return blocked;
    if (action === 'start') return startGoogle(settings, fetcher);
    if (action === 'callback') return finishGoogle(request, settings, fetcher, firebaseKeys);
    const session = await firebaseSession(request, settings, firebaseKeys);
    return session ? json({ signedIn: true }, 200, { 'Set-Cookie': session })
      : json({ message: '這個 Google 帳號沒有老師工具權限，或登入已過期。' }, 403);
  }
  const teacher = verifiedTeacher(request, settings);
  if (action === 'session') return json({ signedIn: !!teacher });
  if (action === 'logout') return json({}, 200, { 'Set-Cookie': clearSession(settings) });
  if (!teacher) return json({ message: '請用有權限的 Google 帳號登入。' }, 401);
  if (request.method !== 'GET') {
    const blocked = await limit('WRITE_LIMIT', teacher.sub);
    if (blocked) return blocked;
  }
  return handleMaterials(request, get('MATERIALS'));
}

// 靜態資源的 _headers 不涵蓋 Worker 回應，含錯誤與登入重新導向。
export async function handleTeacher(request, get, fetcher = fetch, firebaseKeys, limit = () => null) {
  const action = new URL(request.url).pathname.match(/^\/api\/teacher\/(\w+)\/?$/)?.[1];
  let response;
  try {
    response = await route(request, action, get, fetcher, firebaseKeys, limit);
  } catch {
    response = json({ message: '服務暫時無法連線，請稍後再試。' }, 502);
  }
  const headers = response.headers;
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; sandbox");
  headers.set('X-Frame-Options', 'DENY');
  if (action === 'library') headers.set('Access-Control-Allow-Origin', '*');
  return response;
}

export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    async function limit(name, key = request.headers.get('CF-Connecting-IP') || 'unknown') {
      const { success } = await env[name].limit({ key });
      if (!success) return json({ message: '操作次數過多，請稍後再試。' }, 429, { 'Retry-After': '60' });
    }
    return handleTeacher(request, name => env[name], fetch, undefined, limit);
  },
};
