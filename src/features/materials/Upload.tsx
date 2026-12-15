import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteMaterial, errorMessage, formatSize, listManagedMaterials, TeacherSessionExpired, uploadMaterial, type Material } from './api';
import { useMaterials } from './useMaterials';
import { materialLimitMessage } from './contract';
import './materials.css';

interface Result { name: string; state: 'pending' | 'ok' | 'error'; message: string }
export function Upload({ onExpired }: { onExpired: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const operation = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback(async (signal?: AbortSignal) => {
    try { return await listManagedMaterials(signal); }
    catch (error) {
      if (!signal?.aborted && error instanceof TeacherSessionExpired) onExpired();
      throw error;
    }
  }, [onExpired]);
  const list = useMaterials(true, load);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (operation.current) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => { operation.current?.abort(); window.removeEventListener('beforeunload', warn); };
  }, []);
  function begin() {
    if (operation.current) return null;
    const controller = new AbortController(); operation.current = controller;
    setBusy(true); setError(''); setMessage('');
    return controller;
  }
  function finish(controller: AbortController) {
    if (operation.current === controller) operation.current = null;
    if (!controller.signal.aborted) setBusy(false);
  }
  async function upload() {
    if (!files.length) return;
    const controller = begin(); if (!controller) return;
    const batch = [...files];
    setResults(batch.map(file => ({ name: file.name, state: 'pending', message: '等待上傳' })));
    try {
      for (let i = 0; i < batch.length; i++) {
        if (controller.signal.aborted) break;
        setResults(rows => rows.map((row, index) => index === i ? { ...row, message: '上傳中…' } : row));
        try {
          const response = await uploadMaterial(batch[i], controller.signal);
          if (!controller.signal.aborted) setResults(rows => rows.map((row, index) => index === i ? { ...row, state: 'ok', message: response } : row));
        } catch (reason) {
          if (!controller.signal.aborted && reason instanceof TeacherSessionExpired) { onExpired(); return; }
          if (!controller.signal.aborted) setResults(rows => rows.map((row, index) => index === i ? { ...row, state: 'error', message: errorMessage(reason) } : row));
        }
      }
      if (!controller.signal.aborted) await list.reload();
    } finally { finish(controller); }
  }
  async function remove(file: Material) {
    if (operation.current) return;
    if (!window.confirm(`確定要刪除「${file.name}」嗎？`)) return;
    const controller = begin(); if (!controller) return;
    try {
      await deleteMaterial(file, controller.signal);
      if (!controller.signal.aborted) { setMessage(`已刪除「${file.name}」。`); await list.reload(); }
    } catch (reason) {
      if (controller.signal.aborted) return;
      if (reason instanceof TeacherSessionExpired) onExpired();
      else setError(errorMessage(reason));
    }
    finally { finish(controller); }
  }
  return <div className="materials teacher-materials">
    <p>上傳後會公開在素材下載。{materialLimitMessage}</p>
    <div className="material-field"><label htmlFor="material-files">選擇檔案</label>
      <button className={`material-drop ${dragging ? 'dragging' : ''}`} disabled={busy} onClick={() => input.current?.click()}
        onDragOver={e => { e.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); if (!operation.current) setFiles(Array.from(e.dataTransfer.files)); }}>選擇檔案，或將檔案拖到這裡</button>
      <input ref={input} id="material-files" type="file" multiple disabled={busy} onChange={e => { if (!operation.current) setFiles(Array.from(e.target.files || [])); }} />
      {files.length > 0 && <p className="material-selection">已選擇 {files.length} 個檔案：{files.map(file => file.name).join('、')}</p>}
    </div>
    <button className="material-primary" disabled={busy || !files.length} onClick={() => void upload()}>{busy ? '處理中…' : '上傳'}</button>
    <div aria-live="polite">{results.map((row, i) => <p key={`${i}-${row.name}`} className={`material-result ${row.state}`}><strong>{row.name}</strong><span>{row.message}</span></p>)}</div>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    <section className="material-manage" aria-labelledby="manage-title"><div className="material-toolbar"><h3 id="manage-title">已上傳的素材</h3><button disabled={busy} onClick={() => void list.reload()}>重新整理</button></div>
      {list.loading ? <p role="status">正在載入素材清單…</p> : list.error ? <p role="alert">{list.error}</p> : !list.files.length ? <p role="status">尚未上傳素材，可從上方選擇檔案。</p> :
        <ul className="material-list">{list.files.map(file => <li key={file.name} className="material-row"><div><strong>{file.name}</strong><small>{formatSize(file.size)}</small></div><button disabled={busy} aria-label={`刪除 ${file.name}`} onClick={() => void remove(file)}>刪除</button></li>)}</ul>}
    </section>
  </div>;
}
