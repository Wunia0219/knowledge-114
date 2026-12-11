import { clearSession, firebaseSession, finishGoogle, readConfig, startGoogle, verifiedTeacher } from '../teacher/firebase-auth.mjs';
import { connectMaterials, handleMaterials, json } from '../teacher/materials.mjs';

export const config = { path: '/api/teacher/:action' };
const methods = { library: ['GET'], start: ['POST'], callback: ['GET'], login: ['POST'], session: ['GET'], logout: ['POST'], materials: ['GET', 'POST', 'DELETE'] };

export async function handleTeacher(request, get, fetcher = fetch, firebaseKeys, connect = connectMaterials) {
  const url = new URL(request.url);
  const action = url.pathname.match(/^\/api\/teacher\/(\w+)\/?$/)?.[1];
  const allowed = Object.hasOwn(methods, action) && methods[action];
  if (!allowed) return json({ message: '找不到老師工具。' }, 404);
  if (!allowed.includes(request.method)) return json({ message: '不支援此操作。' }, 405, { Allow: allowed.join(', ') });

  async function materials(publicRead = false) {
    try {
      return await handleMaterials(request, connect(get), publicRead);
    } catch {
      return json({ message: '素材服務暫時無法連線，請稍後再試。' }, 502);
    }
  }
  if (action === 'library') {
    const response = await materials(true);
    response.headers.set('Access-Control-Allow-Origin', '*');
    return response;
  }

  const settings = readConfig(get);
  if (!settings || url.origin !== settings.origin) return json({ message: '這個預覽尚未連接 Google 登入服務。' }, 503);
  if (request.method !== 'GET' && request.headers.get('Origin') !== settings.origin) return json({ message: '請從公會的老師工具操作。' }, 403);

  if (action === 'start') return startGoogle(settings, fetcher);
  if (action === 'callback') return finishGoogle(request, settings, fetcher, firebaseKeys);
  if (action === 'login') {
    const session = await firebaseSession(request, settings, firebaseKeys);
    return session ? json({ signedIn: true }, 200, { 'Set-Cookie': session })
      : json({ message: '這個 Google 帳號沒有老師工具權限，或登入已過期。' }, 403);
  }
  const teacher = verifiedTeacher(request, settings);
  if (action === 'session') return json({ signedIn: !!teacher, firebase: settings.firebase });
  if (action === 'logout') return json({}, 200, { 'Set-Cookie': clearSession(settings) });
  if (!teacher) return json({ message: '請用有權限的 Google 帳號登入。' }, 401);
  return materials();
}

export default request => handleTeacher(request, name => globalThis.Netlify?.env.get(name) ?? process.env[name]);
