import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { errorMessage, teacherApi, teacherOrigin, teacherRequest } from '../features/materials/api';
import { Upload } from '../features/materials/Upload';
import { NoticeInk } from './NoticeInk';
import { ShelfHeader } from './ShelfHeader';
import '../styles/lobby-teacher-tools.css';

const art = `${import.meta.env.BASE_URL}assets/images/site/lobby-`;
const loginErrors: Record<string, string> = {
  expired: '這次登入已過期，請重新登入。',
  cancelled: '已取消 Google 登入。',
  service: '暫時無法完成 Google 驗證，請重新登入。',
  denied: '這個帳號未通過老師工具的管理員驗證。',
};

export default function TeacherTools() {
  const externalLogin = teacherOrigin && teacherOrigin + '/#teacher-tools';
  const [session, setSession] = useState<'loading' | 'signed-out' | 'signed-in' | 'unavailable'>(externalLogin ? 'signed-out' : 'loading');
  const [upload, setUpload] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [message, setMessage] = useState(() => {
    const reason = new URLSearchParams(location.search).get('teacherError');
    return reason && Object.hasOwn(loginErrors, reason) ? loginErrors[reason] : '';
  });
  const title = useRef<HTMLHeadingElement>(null);
  const logoutRequest = useRef<AbortController | null>(null);

  useEffect(() => { title.current?.focus({ preventScroll: true }); }, [upload]);
  useEffect(() => {
    try { localStorage.removeItem('gh_upload_token'); } catch { /* Storage can be disabled. */ }
    const controller = new AbortController();
    const here = new URL(window.location.href);
    if (here.searchParams.has('teacherError')) {
      here.searchParams.delete('teacherError');
      window.history.replaceState(window.history.state, '', here);
    }
    if (externalLogin) return;
    void teacherRequest('session', { signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return;
      if (typeof data?.signedIn !== 'boolean') {
        setSession('unavailable');
        return;
      }
      setSession(data.signedIn === true ? 'signed-in' : 'signed-out');
    }).catch(() => { if (!controller.signal.aborted) setSession('unavailable'); });
    return () => { controller.abort(); logoutRequest.current?.abort(); };
  }, [externalLogin]);

  const expired = useCallback(() => {
    setUpload(false);
    setSession('signed-out');
    setMessage('登入已過期，請重新登入。');
  }, []);

  async function logout() {
    if (logoutRequest.current) return;
    const controller = new AbortController();
    logoutRequest.current = controller;
    setExiting(true);
    try {
      await teacherRequest('logout', { method: 'POST', signal: controller.signal });
      if (!controller.signal.aborted) { setUpload(false); setSession('signed-out'); setMessage('已登出。'); }
    } catch (error) {
      if (!controller.signal.aborted) setMessage(errorMessage(error));
    } finally {
      logoutRequest.current = null;
      if (!controller.signal.aborted) setExiting(false);
    }
  }

  return <section className="lobby-games teacher-shelf" data-category="teacher-tools" aria-labelledby="teacher-tools"
    style={{ '--game-button-art': `url("${art}game-button-v1.webp")` } as CSSProperties}>
    <ShelfHeader id="teacher-tools" title={upload ? '上傳素材' : '老師工具'} heading={title} back={upload ? () => setUpload(false) : undefined}>
      {session === 'signed-in' && <button type="button" className="lobby-game-button teacher-logout" disabled={exiting} onClick={() => void logout()}>登出</button>}
    </ShelfHeader>
    <div className="teacher-shelf-content">
      {message && <p className="teacher-shelf-message" role="status">{message}</p>}
      <div className="teacher-shelf-body">
        {session === 'loading' && <p className="teacher-shelf-message" role="status">正在檢查登入狀態…</p>}
        {(session === 'signed-out' || session === 'unavailable') && <div className="teacher-shelf-login">
          {session === 'signed-out' ? (externalLogin ? <a className="lobby-game-button teacher-google" href={externalLogin}>使用 Google 登入</a>
            : <form action={teacherApi + '/start'} method="post"><button className="lobby-game-button teacher-google" type="submit">使用 Google 登入</button></form>)
            : <><button className="lobby-game-button teacher-google" type="button" disabled>使用 Google 登入</button>
              <p role="status">這個預覽尚未連接 Google 登入服務。</p></>}
        </div>}
        {session === 'signed-in' && (upload ? <div className="teacher-shelf-form"><Upload onExpired={expired} /></div> :
          <button className="lobby-game-card teacher-tool-card" type="button" onClick={() => { setMessage(''); setUpload(true); }}
            style={{ '--game-paper': `url("${art}magic-ink-paper-v1.webp")` } as CSSProperties}>
            <NoticeInk notice="teacher-tools" /><strong>上傳素材</strong>
          </button>)}
      </div>
    </div>
  </section>;
}
