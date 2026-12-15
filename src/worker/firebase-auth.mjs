import { createHmac, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const sessionName = 'teacher_firebase_session';
const sessionSeconds = 3600;
const firebaseKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

export function readConfig(get) {
  const address = get('TEACHER_ORIGIN');
  const secret = get('TEACHER_SESSION_SECRET');
  const projectId = get('TEACHER_FIREBASE_PROJECT_ID');
  const apiKey = get('TEACHER_FIREBASE_API_KEY');
  const appId = get('TEACHER_FIREBASE_APP_ID');
  const admins = new Set((get('TEACHER_ADMIN_EMAILS') || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean));
  let url;
  try { url = new URL(address); } catch { return null; }
  const loopback = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((!loopback && url.protocol !== 'https:') || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      !/^[a-z][a-z0-9-]+[a-z0-9]$/.test(projectId || '') || !apiKey || !appId || !secret || Buffer.byteLength(secret) < 32 || !admins.size) return null;
  return { origin: url.origin, secure: !loopback, secret, admins,
    firebase: { projectId, apiKey, appId, authDomain: `${projectId}.firebaseapp.com` } };
}

function sessionCookie(config, value, seconds) {
  return `${sessionName}=${value}; Path=/api/teacher; HttpOnly; SameSite=Lax; Max-Age=${seconds}${config.secure ? '; Secure' : ''}`;
}

function signature(config, value) {
  return createHmac('sha256', config.secret).update(value).digest();
}

export function verifiedTeacher(request, config) {
  const cookie = request.headers.get('cookie')?.split(';').map(value => value.trim()).find(value => value.startsWith(`${sessionName}=`));
  const [payload, signed, extra] = cookie?.slice(sessionName.length + 1).split('.') || [];
  if (!payload || !signed || extra !== undefined) return null;
  const actual = Buffer.from(signed, 'base64url');
  const expected = signature(config, payload);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.sub && data.projectId === config.firebase.projectId && data.expires > Date.now() && config.admins.has(data.email) ? data : null;
  } catch { return null; }
}

export function clearSession(config) {
  return sessionCookie(config, '', 0);
}

export async function firebaseSession(request, config, keys = firebaseKeys) {
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S{1,8000})$/i)?.[1];
  return sessionForToken(token, config, keys);
}

export async function sessionForToken(token, config, keys = firebaseKeys) {
  if (!token) return null;
  const { projectId } = config.firebase;
  try {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ['RS256'], issuer: `https://securetoken.google.com/${projectId}`, audience: projectId,
      requiredClaims: ['exp', 'iat', 'sub', 'auth_time'],
    });
    const now = Math.floor(Date.now() / 1000);
    const email = typeof payload.email === 'string' && payload.email.toLowerCase();
    if (!email || !config.admins.has(email) || payload.email_verified !== true || payload.firebase?.sign_in_provider !== 'google.com' ||
        payload.aud !== projectId || !payload.sub || payload.sub.length > 128 || !Number.isInteger(payload.iat) || payload.iat > now ||
        !Number.isInteger(payload.auth_time) || payload.auth_time > now) return null;
    const seconds = Math.min(sessionSeconds, Math.floor(payload.exp - now));
    if (seconds <= 0) return null;
    const data = Buffer.from(JSON.stringify({ email, sub: payload.sub, projectId, expires: (now + seconds) * 1000 })).toString('base64url');
    return sessionCookie(config, `${data}.${signature(config, data).toString('base64url')}`, seconds);
  } catch { return null; }
}

const flowName = 'teacher_google_flow';
function flowCookie(config, value, seconds) {
  return `${flowName}=${value}; Path=/api/teacher/callback; HttpOnly; SameSite=Lax; Max-Age=${seconds}${config.secure ? '; Secure' : ''}`;
}

function redirect(location, cookies = []) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}

async function identityRequest(config, action, body, fetcher) {
  const endpoint = 'https://identitytoolkit.googleapis.com/v1/accounts:' + action + '?key=' + encodeURIComponent(config.firebase.apiKey);
  const response = await fetcher(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(12000), redirect: 'error' });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const reason = result?.error?.message?.match(/^([A-Z_]+)(?:\s*:|$)/)?.[1] || 'UNKNOWN';
    console.warn('Teacher login:', action, response.status, reason);
    throw new Error('Firebase identity request failed');
  }
  return response.json();
}

export async function startGoogle(config, fetcher) {
  try {
    const result = await identityRequest(config, 'createAuthUri', { providerId: 'google.com', authFlowType: 'CODE_FLOW',
      continueUri: config.origin + '/api/teacher/callback', customParameter: { prompt: 'select_account' } }, fetcher);
    const url = new URL(result.authUri);
    const state = url.searchParams.get('state');
    if (url.origin !== 'https://accounts.google.com' || !state || !result.sessionId) throw new Error('Invalid Google authorization URL');
    const payload = Buffer.from(JSON.stringify({ state, sessionId: result.sessionId, expires: Date.now() + 600000 })).toString('base64url');
    return redirect(url.href, [flowCookie(config, payload + '.' + signature(config, 'flow:' + payload).toString('base64url'), 600)]);
  } catch { return redirect('/?teacherError=service#teacher-tools'); }
}

export async function finishGoogle(request, config, fetcher, keys) {
  const clear = flowCookie(config, '', 0);
  const failed = reason => redirect('/?teacherError=' + reason + '#teacher-tools', [clear]);
  const url = new URL(request.url);
  const value = request.headers.get('cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith(flowName + '='))?.slice(flowName.length + 1);
  try {
    const [payload, tag, extra] = (value || '').split('.');
    if (!payload || !tag || extra !== undefined) return failed('expired');
    const expected = signature(config, 'flow:' + payload);
    const actual = Buffer.from(tag || '', 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return failed('expired');
    const flow = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (flow.expires < Date.now() || flow.state !== url.searchParams.get('state')) return failed('expired');
    if (url.searchParams.get('error') === 'access_denied') return failed('cancelled');
    if (!url.searchParams.get('code')) return failed('service');
    const result = await identityRequest(config, 'signInWithIdp', { sessionId: flow.sessionId,
      requestUri: url.href, returnSecureToken: true }, fetcher);
    const session = await sessionForToken(result.idToken, config, keys);
    return session ? redirect('/#teacher-tools', [clear, session]) : failed('denied');
  } catch { return failed('service'); }
}
