import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Paperclip, X } from 'lucide-react';
import { DateField } from './FormControls';

const pad = value => String(value).padStart(2, '0');
const localIso = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const shortDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const show = value => {
  const iso = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? shortDate.format(new Date(`${iso}T00:00:00Z`)) : '-';
};

// Evidence rules; the server enforces the same ones.
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 5;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const sizeText = bytes => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
let localKey = 0;

// Confirmation shown before a task is marked done: the user states when work really started and finished and attaches proof.
// Starting before the plan start, or finishing after the plan end, also needs a written reason.
// evidenceBase is the task's evidence endpoint; files are uploaded as soon as they are picked and removed with the X.
// Rendered into the workspace layout root (not the card that opened it) so card animations and overflow never clip or
// offset it, while the theme variables and font defined on .workspace-layout still apply.
export function CompletionDialog({ task, evidenceBase, busy = false, onConfirm, onCancel }) {
  const today = localIso(new Date());
  const planStart = String(task.planStartDate || '').slice(0, 10);
  const planEnd = String(task.planEndDate || '').slice(0, 10);
  const [start, setStart] = useState(planStart && planStart < today ? planStart : today);
  const [end, setEnd] = useState(today);
  const [startReason, setStartReason] = useState('');
  const [endReason, setEndReason] = useState('');
  const [error, setError] = useState('');
  // { key, id?, name, size, state: 'uploading' | 'done' | 'error', message? }
  const [files, setFiles] = useState(() => (task.evidence || []).map(file => ({ key: `s${file.id}`, id: file.id, name: file.name, size: file.size, state: 'done' })));
  const inputRef = useRef(null);
  const early = Boolean(start && planStart && start < planStart);
  const late = Boolean(end && planEnd && end > planEnd);
  const uploading = files.some(file => file.state === 'uploading');
  const attached = files.filter(file => file.state === 'done');

  useEffect(() => {
    const onKeyDown = event => { if (event.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  // The task list on screen can be out of date (files added or removed in an earlier attempt), so ask the server.
  useEffect(() => {
    if (!evidenceBase) return undefined;
    let active = true;
    fetch(evidenceBase, { credentials: 'same-origin' })
      .then(response => (response.ok ? response.json() : []))
      .then(rows => { if (active) setFiles(current => [...rows.map(file => ({ key: `s${file.id}`, id: file.id, name: file.name, size: file.size, state: 'done' })), ...current.filter(file => file.state !== 'done')]); })
      .catch(() => {});
    return () => { active = false; };
  }, [evidenceBase]);

  const patchFile = (key, changes) => setFiles(current => current.map(file => (file.key === key ? { ...file, ...changes } : file)));

  async function upload(file, key) {
    try {
      const response = await fetch(evidenceBase, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': file.type, 'x-file-name': encodeURIComponent(file.name) }, body: file });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(response.status === 413 ? 'Ukuran file maksimal 5 MB.' : data.error || 'Gagal mengunggah file.');
      patchFile(key, { id: data.id, name: data.name, size: data.size, state: 'done' });
    } catch (problem) {
      patchFile(key, { state: 'error', message: problem.message });
    }
  }

  function pick(event) {
    const chosen = [...event.target.files];
    event.target.value = '';
    setError('');
    let slots = MAX_FILES - files.filter(file => file.state !== 'error').length;
    for (const file of chosen) {
      const key = `l${++localKey}`;
      let message = '';
      if (!ALLOWED_TYPES.includes(file.type)) message = 'Gunakan JPG, PNG, WebP, atau PDF.';
      else if (file.size > MAX_BYTES) message = 'Ukuran file maksimal 5 MB.';
      else if (file.size === 0) message = 'File kosong.';
      else if (slots <= 0) message = `Maksimal ${MAX_FILES} file.`;
      if (message) { setFiles(current => [...current, { key, name: file.name, size: file.size, state: 'error', message }]); continue; }
      slots -= 1;
      setFiles(current => [...current, { key, name: file.name, size: file.size, state: 'uploading' }]);
      upload(file, key);
    }
  }

  async function remove(file) {
    if (file.state !== 'done') { setFiles(current => current.filter(item => item.key !== file.key)); return; }
    patchFile(file.key, { state: 'uploading', message: '' });
    try {
      const response = await fetch(`${evidenceBase}/${file.id}`, { method: 'DELETE', credentials: 'same-origin' });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Gagal menghapus file.');
      setFiles(current => current.filter(item => item.key !== file.key));
    } catch (problem) {
      patchFile(file.key, { state: 'error', message: problem.message });
    }
  }

  function submit(event) {
    event.preventDefault();
    if (uploading) { setError('Tunggu sampai semua file selesai diunggah.'); return; }
    if (!start || !end) { setError('Tanggal mulai dan tanggal selesai aktual wajib diisi.'); return; }
    if (end < start) { setError('Tanggal selesai tidak boleh sebelum tanggal mulai.'); return; }
    if (early && !startReason.trim()) { setError('Alasan wajib diisi karena task dimulai sebelum rencana.'); return; }
    if (late && !endReason.trim()) { setError('Alasan wajib diisi karena task selesai melewati rencana.'); return; }
    if (!attached.length) { setError('Unggah minimal 1 file evidence sebagai bukti task selesai.'); return; }
    setError('');
    onConfirm({
      actualStartDate: start,
      actualEndDate: end,
      actualStartReason: early ? startReason.trim() : null,
      actualEndReason: late ? endReason.trim() : null,
    });
  }

  return createPortal(<div className="workspace-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onCancel(); }}>
    <section className="workspace-modal completion-modal" role="dialog" aria-modal="true" aria-labelledby="completion-title">
      <button type="button" className="workspace-modal-close" aria-label="Tutup" onClick={onCancel}>×</button>
      <h2 id="completion-title">Konfirmasi task selesai</h2>
      <p className="completion-task">{task.title}</p>
      <p className="completion-plan">Rencana: {show(planStart)} sampai {show(planEnd)}</p>
      <form className="workspace-form workspace-modal-form" onSubmit={submit} noValidate>
        <DateField label="Tanggal mulai aktual" name="actualStartDate" defaultValue={start} required onChange={setStart} />
        <DateField label="Tanggal selesai aktual" name="actualEndDate" defaultValue={today} required onChange={setEnd} />
        {early && <label className="completion-reason">Alasan mulai lebih awal dari rencana ({show(planStart)})
          <textarea value={startReason} onChange={event => setStartReason(event.target.value)} maxLength={500} rows={2} required placeholder="Kenapa task sudah dimulai sebelum rencana?" />
        </label>}
        {late && <label className="completion-reason">Alasan selesai melewati rencana ({show(planEnd)})
          <textarea value={endReason} onChange={event => setEndReason(event.target.value)} maxLength={500} rows={2} required placeholder="Kenapa task selesai melewati rencana?" />
        </label>}
        <div className="completion-evidence">
          <div className="completion-evidence-head">
            <span id="completion-evidence-label">Evidence <small>wajib, 1 sampai {MAX_FILES} file</small></span>
            <button type="button" className="workspace-secondary completion-pick" onClick={() => inputRef.current?.click()} disabled={files.filter(file => file.state !== 'error').length >= MAX_FILES}><Paperclip size={15} aria-hidden="true" />Pilih file</button>
            <input ref={inputRef} type="file" className="completion-file-input" multiple accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" onChange={pick} aria-labelledby="completion-evidence-label" tabIndex={-1} />
          </div>
          <p className="completion-evidence-hint">JPG, PNG, WebP, atau PDF. Maksimal 5 MB per file.</p>
          {files.length > 0 && <ul className="completion-files" aria-label="File evidence">
            {files.map(file => <li key={file.key} className={`is-${file.state}`}>
              <FileText size={16} aria-hidden="true" />
              <span className="completion-file-name"><strong>{file.name}</strong><small>{file.state === 'error' ? file.message : file.state === 'uploading' ? 'Memproses…' : sizeText(file.size)}</small></span>
              <button type="button" className="ws-icon-btn-sm" aria-label={`${file.state === 'error' ? 'Tutup pesan untuk' : 'Hapus'} ${file.name}`} disabled={file.state === 'uploading'} onClick={() => remove(file)}><X size={14} aria-hidden="true" /></button>
            </li>)}
          </ul>}
        </div>
        {error && <p className="workspace-message error" role="alert">{error}</p>}
        <div className="workspace-modal-actions">
          <button type="button" className="workspace-secondary" onClick={onCancel}>Batal</button>
          <button className="workspace-primary" disabled={busy || uploading}>Konfirmasi selesai</button>
        </div>
      </form>
    </section>
  </div>, document.querySelector('.workspace-layout') ?? document.body);
}
