import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { DateField } from './FormControls';

const pad = value => String(value).padStart(2, '0');
const localIso = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const shortDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const show = value => {
  const iso = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? shortDate.format(new Date(`${iso}T00:00:00Z`)) : '-';
};

// Confirmation shown before a task is marked done: the user states when work really started and finished.
// Starting before the plan start, or finishing after the plan end, also needs a written reason.
// Rendered into the workspace layout root (not the card that opened it) so card animations and overflow never clip or
// offset it, while the theme variables and font defined on .workspace-layout still apply.
export function CompletionDialog({ task, busy = false, onConfirm, onCancel }) {
  const today = localIso(new Date());
  const planStart = String(task.planStartDate || '').slice(0, 10);
  const planEnd = String(task.planEndDate || '').slice(0, 10);
  const [start, setStart] = useState(planStart && planStart < today ? planStart : today);
  const [end, setEnd] = useState(today);
  const [startReason, setStartReason] = useState('');
  const [endReason, setEndReason] = useState('');
  const [error, setError] = useState('');
  const early = Boolean(start && planStart && start < planStart);
  const late = Boolean(end && planEnd && end > planEnd);

  useEffect(() => {
    const onKeyDown = event => { if (event.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  function submit(event) {
    event.preventDefault();
    if (!start || !end) { setError('Tanggal mulai dan tanggal selesai aktual wajib diisi.'); return; }
    if (end < start) { setError('Tanggal selesai tidak boleh sebelum tanggal mulai.'); return; }
    if (early && !startReason.trim()) { setError('Alasan wajib diisi karena task dimulai sebelum rencana.'); return; }
    if (late && !endReason.trim()) { setError('Alasan wajib diisi karena task selesai melewati rencana.'); return; }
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
        {error && <p className="workspace-message error" role="alert">{error}</p>}
        <div className="workspace-modal-actions">
          <button type="button" className="workspace-secondary" onClick={onCancel}>Batal</button>
          <button className="workspace-primary" disabled={busy}>Konfirmasi selesai</button>
        </div>
      </form>
    </section>
  </div>, document.querySelector('.workspace-layout') ?? document.body);
}
