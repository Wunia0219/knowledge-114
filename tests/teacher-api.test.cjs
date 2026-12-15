const assert = require('node:assert/strict');
const { test } = require('node:test');

const origin = 'https://guild.example.test';
const admin = 'teacher-one@example.test';
const second = 'teacher-two@example.test';
const projectId = 'teacher-test-project';
const names = {
  TEACHER_ORIGIN: origin,
  TEACHER_SESSION_SECRET: 'local-test-session-signing-material-only',
  TEACHER_FIREBASE_PROJECT_ID: projectId,
  TEACHER_FIREBASE_API_KEY: 'test-browser-api-key',
  TEACHER_ADMIN_EMAILS: `${admin},${second}`,
};
const get = name => names[name];
const future = import('../src/worker/teacher.mjs');
const target = action => `${origin}/api/teacher/${action}`;
const upstreamNever = () => assert.fail('The request must not reach upstream services');
const cookieValue = (response, key) => response.headers.getSetCookie().find(cookie => cookie.startsWith(`${key}=`))?.split(';')[0];
test('登入與回呼共用限流，教材讀寫另計，拒絕時不存取 R2', async () => {
  const { default: worker } = await future;
  const env = {
    ...names,
    LOGIN_LIMIT: { limit: async ({ key }) => {
      assert.equal(key, '192.0.2.1');
      return { success: false };
    } },
    LIBRARY_LIMIT: { limit: async () => ({ success: true }) },
    MATERIALS: { get: async () => null },
    ASSETS: { fetch: async () => new Response('static') },
  };
  const headers = { Origin: origin, 'CF-Connecting-IP': '192.0.2.1' };
  for (const action of ['start', 'login/', 'callback']) {
    const blocked = await worker.fetch(new Request(target(action), { method: action === 'callback' ? 'GET' : 'POST', headers }), env);
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.has('Retry-After'));
  }
  const library = await worker.fetch(new Request(target('library'), { headers }), env);
  assert.deepEqual(await library.json(), []);
  env.MATERIALS.get = upstreamNever;
  env.LIBRARY_LIMIT.limit = async ({ key }) => ({ success: key !== '192.0.2.1' });
  for (const action of ['library', 'library?name=test.txt']) {
    const response = await worker.fetch(new Request(target(action), { headers }), env);
    assert.equal(response.status, 429);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
  const { session } = await login(admin, true);
  env.WRITE_LIMIT = { limit: async ({ key }) => ({ success: key !== 'firebase-user-id' }) };
  for (const method of ['POST', 'DELETE']) {
    const response = await worker.fetch(new Request(target('materials'), { method, headers: { ...headers, Cookie: session } }), env);
    assert.equal(response.status, 429);
    assert.equal(response.headers.has('Access-Control-Allow-Origin'), false);
  }
  assert.equal((await worker.fetch(new Request(origin + '/api/unknown'), env)).status, 404);
  assert.equal((await worker.fetch(new Request(target('materials'), { headers }), env)).status, 401);
  assert.equal(await (await worker.fetch(new Request(origin + '/owl/'), env)).text(), 'static');
});

const jwtFixture = import('jose').then(async jose => {
  const { privateKey, publicKey } = await jose.generateKeyPair('RS256', { extractable: true });
  const jwk = await jose.exportJWK(publicKey);
  return { privateKey, SignJWT: jose.SignJWT, keys: jose.createLocalJWKSet({ keys: [{ ...jwk, kid: 'firebase-fixture' }] }) };
});

async function login(email, verified, { project = projectId, provider = 'google.com', expires = '5m', age = 0 } = {}) {
  const { handleTeacher } = await future;
  const { privateKey, SignJWT, keys } = await jwtFixture;
  const token = await new SignJWT({ email, email_verified: verified, firebase: { sign_in_provider: provider }, auth_time: Math.floor(Date.now() / 1000) - age })
    .setProtectedHeader({ alg: 'RS256', kid: 'firebase-fixture' })
    .setIssuer(`https://securetoken.google.com/${project}`).setAudience(project).setSubject('firebase-user-id')
    .setIssuedAt().setExpirationTime(expires).sign(privateKey);
  const request = new Request(target('login'), { method: 'POST', headers: { Origin: origin, Authorization: `Bearer ${token}` } });
  const result = await handleTeacher(request, get, upstreamNever, keys);
  return { token, session: cookieValue(result, 'teacher_firebase_session'), response: result };
}

test('同分頁回呼核對瀏覽器、state 和管理員身分，再建立老師工作階段', async () => {
  const { handleTeacher } = await future;
  const { keys } = await jwtFixture;
  const { token } = await login(admin, true);
  const start = new Request(target('start'), { method: 'POST', headers: { Origin: origin } });
  const started = await handleTeacher(start, get, async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.continueUri, target('callback'));
    assert.equal(body.authFlowType, 'CODE_FLOW');
    return Response.json({ authUri: 'https://accounts.google.com/o/oauth2/auth?state=expected', sessionId: 'fixture-session' });
  });
  assert.equal(started.status, 303);
  const flow = cookieValue(started, 'teacher_google_flow');
  const callback = (state, cookie) => new Request(target('callback') + '?code=fixture&state=' + state, { headers: { Cookie: cookie } });
  assert.equal(started.headers.get('Referrer-Policy'), 'no-referrer');
  for (const req of [callback('wrong', flow), callback('expected&state=extra', flow), callback('expected', ''), callback('expected', flow + 'x')]) {
    const rejected = await handleTeacher(req, get, upstreamNever, keys);
    assert.equal(rejected.headers.get('Location'), '/?teacherError=expired#teacher-tools');
    assert.equal(cookieValue(rejected, 'teacher_firebase_session'), undefined);
  }
  const cancelled = new Request(target('callback') + '?error=access_denied&state=expected', { headers: { Cookie: flow } });
  const cancelResponse = await handleTeacher(cancelled, get, upstreamNever, keys);
  assert.equal(cancelResponse.headers.get('Location'), '/?teacherError=cancelled#teacher-tools');
  assert.match(cancelResponse.headers.getSetCookie()[0], /Max-Age=0/);
  const accepted = await handleTeacher(callback('expected', flow), get, async (_url, options) => {
    assert.equal(JSON.parse(options.body).sessionId, 'fixture-session');
    assert.equal(JSON.parse(options.body).requestUri, target('callback') + '?code=fixture&state=expected');
    return Response.json({ idToken: token });
  }, keys);
  assert.equal(accepted.headers.get('Location'), '/#teacher-tools');
  const cookie = cookieValue(accepted, 'teacher_firebase_session');
  assert.ok(cookie);
  const session = await handleTeacher(new Request(target('session'), { headers: { Cookie: cookie } }), get);
  assert.equal((await session.json()).signedIn, true);
});

test('Firebase 驗證正確專案、Google 提供者、期限與兩位管理員', async () => {
  const { handleTeacher } = await future;
  for (const email of [admin, second]) {
    const { session, response } = await login(email, true);
    assert.equal(response.status, 200);
    assert.match(response.headers.getSetCookie()[0], /HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/);
    const request = new Request(target('session'), { headers: { Cookie: session } });
    assert.equal((await (await handleTeacher(request, get, upstreamNever)).json()).signedIn, true);
    const revoked = name => name === 'TEACHER_ADMIN_EMAILS' ? 'someone-else@example.test' : get(name);
    assert.equal((await (await handleTeacher(request, revoked, upstreamNever)).json()).signedIn, false);
  }
  for (const [email, verified, options] of [[admin, false], ['unlisted@example.test', true], [admin, true, { provider: 'password' }],
    [admin, true, { project: 'another-test-project' }], [admin, true, { age: 301 }], [admin, true, { expires: '1s ago' }]]) {
    const { session, response } = await login(email, verified, options);
    assert.equal(response.status, 403);
    assert.equal(session, undefined);
  }
});

test('只回傳登入狀態，未登入、偽造或重複 Cookie 與跨來源寫入皆遭拒絕', async () => {
  const { handleTeacher } = await future;
  const sessionStatus = await handleTeacher(new Request(target('session')), get, upstreamNever);
  assert.deepEqual(await sessionStatus.json(), { signedIn: false });
  assert.equal(sessionStatus.headers.get('X-Frame-Options'), 'DENY');
  for (const method of ['GET', 'POST', 'DELETE']) {
    const bad = new Request(target('materials'), { method, headers: { Cookie: 'teacher_firebase_session=bogus.signature', Origin: origin } });
    assert.equal((await handleTeacher(bad, get, upstreamNever)).status, 401);
  }
  const { session } = await login(admin, true);
  const duplicate = new Request(target('materials'), { headers: { Cookie: session + '; ' + session } });
  assert.equal((await handleTeacher(duplicate, get, upstreamNever)).status, 401);
  const otherOrigin = new Request(target('materials'), { method: 'POST', headers: { Cookie: session, Origin: 'https://other.example.test' } });
  assert.equal((await handleTeacher(otherOrigin, get, upstreamNever)).status, 403);
  const logout = new Request(target('logout'), { method: 'POST', headers: { Cookie: session, Origin: origin } });
  assert.match((await handleTeacher(logout, get, upstreamNever)).headers.getSetCookie()[0], /teacher_firebase_session=;.*Max-Age=0/);
});

test('限制宣告與串流大小，異常檔名及格式在讀取目錄前拒絕', async () => {
  const { handleTeacher } = await future;
  const { session } = await login(admin, true);
  let reads = 0;
  const store = { get() { reads++; return null; } };
  const send = (body, headers = {}, method = 'POST') => handleTeacher(new Request(target('materials'), {
    method, body, duplex: 'half', headers: { Origin: origin, Cookie: session, 'Content-Type': 'application/json', ...headers },
  }), key => key === 'MATERIALS' ? store : get(key));
  assert.equal((await send('{}', { 'Content-Length': '9000000' })).status, 413);
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(2049)); },
    cancel() { cancelled = true; },
  });
  assert.equal((await send(stream, {}, 'DELETE')).status, 413);
  assert.ok(cancelled);
  assert.equal((await send('{}', { 'Content-Type': 'text/plain' })).status, 415);
  for (const name of [' ', 'a'.repeat(256), '\ud800', '教材\u202e.txt', '../test']) {
    assert.equal((await send(JSON.stringify({ name }))).status, 400);
  }
  assert.equal(reads, 0);
});

test('R2 教材可公開下載，管理操作核對版本並條件更新目錄', async () => {
  const { handleTeacher } = await future;
  const { session } = await login(admin, true);
  const objects = new Map();
  let rev = 0;
  const store = {
    async get(key) {
      const old = objects.get(key);
      return old ? { httpEtag: old.tag, json: () => JSON.parse(old.body), body: new Response(old.body).body } : null;
    },
    async put(key, body, { onlyIf }) {
      const old = objects.get(key);
      if (old ? onlyIf.get('If-Match') !== old.tag : onlyIf.get('If-None-Match') !== '*') return null;
      objects.set(key, { body, tag: '"' + ++rev + '"' });
      return {};
    },
    async delete(key) { objects.delete(key); },
  };
  const call = (action, options) => handleTeacher(new Request(target(action), options), key => key === 'MATERIALS' ? store : get(key), upstreamNever);
  const write = (method, body) => call('materials', { method, headers: { Origin: origin, Cookie: session, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const name = '教材 #1.sb3';
  assert.deepEqual(await (await call('library')).json(), []);
  assert.equal((await write('POST', { name: '../index.html', content: 'YQ==' })).status, 400);
  assert.equal((await write('POST', { name, content: 'AP8=' })).status, 200);
  const [first] = await (await call('library')).json();
  const stale = store.put;
  store.put = (key, ...args) => key === 'catalog.json' ? null : stale(key, ...args);
  assert.equal((await write('POST', { name, content: 'YQ==' })).status, 409);
  assert.equal(objects.size, 2);
  store.put = stale;
  const download = () => call('library?name=' + encodeURIComponent(name));
  const result = await download();
  assert.deepEqual([...new Uint8Array(await result.arrayBuffer())], [0,255]);
  assert.match(result.headers.get('Content-Disposition'), /attachment/);
  assert.match(result.headers.get('Content-Security-Policy'), /sandbox/);
  assert.equal(result.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal((await write('POST', { name, content: 'YQ==' })).status, 200);
  assert.equal((await write('DELETE', first)).status, 409);
  const [current] = await (await call('library')).json();
  assert.equal((await write('DELETE', current)).status, 200);
  assert.equal((await download()).status, 404);
  assert.deepEqual([...objects.keys()], ['catalog.json']);
});
