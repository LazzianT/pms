import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, FileText, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { DateField } from './FormControls';
import { GanttReport } from './GanttReport';

const DAY_MS = 86400000;
const DAY_PX = 30;
const WEEK_PX = 64;

const dayFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayNumberFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthShortFormat = new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' });

// Dates are handled as UTC midnights so the chart does not shift with the viewer's timezone.
function toUtcDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

function isoFromUtcDay(time) {
  return new Date(time).toISOString().slice(0, 10);
}

function todayUtcDay() {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function monthSpans(columns) {
  const spans = [];
  columns.forEach((time, index) => {
    const label = monthFormat.format(time);
    const last = spans[spans.length - 1];
    if (last && last.label === label) last.span += 1;
    else spans.push({ label, time, span: 1, start: index });
  });
  // Short partial months use the abbreviated name so they don't collide with the next label.
  return spans.map(month => ({ ...month, label: month.span < 6 ? monthShortFormat.format(month.time) : month.label }));
}

function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

const fullDayFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// Hover card for one task: plan, actual dates, PIC and the reasons given when it started early or finished late.
// It follows the pointer, ignores clicks (pointer-events: none) and sits in the workspace layout so the theme applies.
function GanttTip({ item, today, x, y }) {
  const { task, start, end, actualStart, actual } = item;
  const done = task.status === 'done';
  const late = !done && end < today;
  const kind = done ? 'done' : late ? 'late' : task.status === 'in_progress' ? 'progress' : 'planning';
  const label = { done: 'Selesai', late: 'Melewati tenggat', progress: 'Sedang dikerjakan', planning: 'Rencana' }[kind];
  const days = (from, to) => Math.round((to - from) / DAY_MS) + 1;
  const gap = (a, b) => Math.round((a - b) / DAY_MS);
  const finished = done && actual !== null;
  // Older finished tasks have no recorded actual start, so only their end can be compared with the plan.
  const planDays = days(start, end);
  const actualDays = finished && actualStart !== null ? days(actualStart, actual) : null;
  const startGap = finished && actualStart !== null ? gap(actualStart, start) : null; // < 0: started early
  const endGap = finished ? gap(actual, end) : null; // > 0: finished late
  const lengthGap = actualDays === null ? null : actualDays - planDays;
  const startNote = startGap === null ? ['-', ''] : startGap === 0 ? ['Tepat waktu', 'is-ok'] : startGap < 0 ? [`${-startGap} hari lebih awal`, 'is-early'] : [`${startGap} hari lebih lambat`, 'is-slow'];
  const endNote = endGap === null ? ['-', ''] : endGap === 0 ? ['Tepat waktu', 'is-ok'] : endGap > 0 ? [`${endGap} hari terlambat`, 'is-late'] : [`${-endGap} hari lebih cepat`, 'is-fast'];
  const lengthNote = lengthGap === null ? ['-', ''] : lengthGap === 0 ? ['Sama', 'is-ok'] : lengthGap > 0 ? [`+${lengthGap} hari`, 'is-slow'] : [`${lengthGap} hari`.replace('-', '−'), 'is-fast'];
  return createPortal(<div className={`gantt-tip is-${x > window.innerWidth / 2 ? 'left' : 'right'} is-${y > window.innerHeight / 2 ? 'up' : 'down'}`} role="tooltip" style={{ left: x, top: y }}>
    <div className="gantt-tip-head"><strong>{task.title}</strong><span className={`gantt-tip-status is-${kind}`}>{label}</span></div>
    {task.picName && <p className="gantt-tip-pic">PIC: {task.picName}</p>}
    {task.evidence?.length > 0 && <p className="gantt-tip-pic">Evidence: {task.evidence.length} file</p>}
    <table className="gantt-tip-table">
      <thead><tr><th scope="col"><span className="sr-only">Jenis</span></th><th scope="col">Mulai</th><th scope="col">Selesai</th><th scope="col">Durasi</th></tr></thead>
      <tbody>
        <tr><th scope="row">Rencana</th><td>{fullDayFormat.format(start)}</td><td>{fullDayFormat.format(end)}</td><td>{planDays} hari</td></tr>
        {finished
          ? <tr><th scope="row">Aktual</th><td>{actualStart !== null ? fullDayFormat.format(actualStart) : '-'}</td><td>{fullDayFormat.format(actual)}</td><td>{actualDays !== null ? `${actualDays} hari` : '-'}</td></tr>
          : <tr><th scope="row">Aktual</th><td className="gantt-tip-pending" colSpan={3}>Belum selesai</td></tr>}
        {finished && <tr className="gantt-tip-gap"><th scope="row">Selisih</th><td className={startNote[1]}>{startNote[0]}</td><td className={endNote[1]}>{endNote[0]}</td><td className={lengthNote[1]}>{lengthNote[0]}</td></tr>}
      </tbody>
    </table>
    {task.actualStartReason && <p className="gantt-tip-reason"><strong>Alasan mulai lebih awal</strong>{task.actualStartReason}</p>}
    {task.actualEndReason && <p className="gantt-tip-reason"><strong>Alasan melewati rencana</strong>{task.actualEndReason}</p>}
  </div>, document.querySelector('.workspace-layout') ?? document.body);
}

export function GanttChart({ tasks, editable = false, title = 'Timeline proyek', workspaceName = '', team = [], canToggle, onUpdateDates, onToggleDone, onDelete }) {
  const rootRef = useRef(null);
  const [drag, setDrag] = useState(null); // { id, mode, startX, origStart, origEnd, delta }
  const [rangeEdit, setRangeEdit] = useState(null); // task id whose start/end editor is open
  const [rangeError, setRangeError] = useState('');
  const [scale, setScale] = useState('day'); // 'day' (default) or 'week', changed with the zoom buttons
  const [tip, setTip] = useState(null); // { id, x, y }: task under the pointer and where the hover card goes
  const showTip = (event, item) => { if (event.pointerType !== 'touch') setTip({ id: item.task.id, x: event.clientX, y: event.clientY }); };
  const hideTip = () => setTip(null);

  const items = tasks
    .map(task => ({ task, start: toUtcDay(task.planStartDate), end: toUtcDay(task.planEndDate), actualStart: toUtcDay(task.actualStartDate), actual: toUtcDay(task.actualEndDate) }))
    .filter(item => item.start !== null && item.end !== null && item.end >= item.start);

  const today = todayUtcDay();
  // The range always starts on the first day of a month and covers at least two full calendar months.
  // Actual dates count too, so work that started early or finished late is never cut off.
  const actualDays = items.flatMap(item => [item.actualStart, item.actual]).filter(value => value !== null);
  const minDate = new Date(Math.min(...items.map(item => item.start), ...actualDays, today));
  const maxDate = new Date(Math.max(...items.map(item => item.end), ...actualDays, today));
  const min = Date.UTC(minDate.getUTCFullYear(), minDate.getUTCMonth(), 1);
  const monthSpan = (maxDate.getUTCFullYear() - minDate.getUTCFullYear()) * 12 + maxDate.getUTCMonth() - minDate.getUTCMonth() + 1;
  const max = Date.UTC(maxDate.getUTCFullYear(), maxDate.getUTCMonth() + (monthSpan < 2 ? 2 : 1), 0);
  const total = Math.round((max - min) / DAY_MS) + 1;
  const days = Array.from({ length: total }, (_, index) => min + index * DAY_MS);

  // unit = days per column. Week view keeps every bar on whole weeks; dates stay exact.
  const unit = scale === 'week' ? 7 : 1;
  const colPx = unit === 1 ? DAY_PX : WEEK_PX;
  const columnTimes = days.filter((_, index) => index % unit === 0);
  const colOf = index => Math.floor(index / unit);
  const indexOf = time => Math.round((time - min) / DAY_MS);
  const todayIndex = indexOf(today);
  const months = monthSpans(columnTimes);
  // Tracks are absolutely positioned in px so zooming can animate left/width (grid track counts cannot interpolate).
  const trackStyle = { width: `${columnTimes.length * colPx}px` };
  const editingItem = rangeEdit ? items.find(item => item.task.id === rangeEdit) : null;

  // Preview the bar while dragging, clamped so it never leaves the timeline or inverts.
  // drag.delta counts columns; one column is `unit` days.
  function previewFor(item) {
    const startIndex = indexOf(item.start);
    const endIndex = indexOf(item.end);
    if (!drag || drag.id !== item.task.id) return { startIndex, endIndex };
    const origStart = indexOf(drag.origStart);
    const origEnd = indexOf(drag.origEnd);
    const shiftDays = drag.delta * unit;
    if (drag.mode === 'move') {
      const shift = Math.max(-origStart, Math.min(total - 1 - origEnd, shiftDays));
      return { startIndex: origStart + shift, endIndex: origEnd + shift };
    }
    if (drag.mode === 'start') return { startIndex: Math.max(0, Math.min(origEnd, origStart + shiftDays)), endIndex: origEnd };
    return { startIndex: origStart, endIndex: Math.min(total - 1, Math.max(origStart, origEnd + shiftDays)) };
  }

  function commit(item, startIndex, endIndex) {
    const startDate = isoFromUtcDay(days[startIndex]);
    const endDate = isoFromUtcDay(days[endIndex]);
    if (startDate === item.task.planStartDate?.slice(0, 10) && endDate === item.task.planEndDate?.slice(0, 10)) return;
    onUpdateDates?.(item.task, startDate, endDate);
  }

  function onPointerDown(event, item) {
    if (!editable || !onUpdateDates) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const mode = event.target.dataset.mode || 'move';
    setDrag({ id: item.task.id, mode, startX: event.clientX, origStart: item.start, origEnd: item.end, delta: 0 });
  }
  function onPointerMove(event) {
    if (!drag) return;
    const delta = Math.round((event.clientX - drag.startX) / colPx);
    if (delta !== drag.delta) setDrag({ ...drag, delta });
  }
  function onPointerUp(item) {
    if (!drag || drag.id !== item.task.id) return;
    const preview = previewFor(item);
    const moved = drag.delta !== 0;
    setDrag(null);
    if (!moved) { setRangeEdit(current => (current === item.task.id ? null : item.task.id)); setRangeError(''); return; }
    commit(item, preview.startIndex, preview.endIndex);
  }
  function onBarKeyDown(event, item) {
    if (!editable || !onUpdateDates) return;
    if (event.key === 'Enter') { event.preventDefault(); setRangeEdit(item.task.id); setRangeError(''); return; }
    const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    const step = direction * unit;
    const startIndex = indexOf(item.start);
    const endIndex = indexOf(item.end);
    if (event.shiftKey) {
      const nextEnd = Math.min(total - 1, Math.max(startIndex, endIndex + step));
      commit(item, startIndex, nextEnd);
    } else {
      const shift = Math.max(-startIndex, Math.min(total - 1 - endIndex, step));
      commit(item, startIndex + shift, endIndex + shift);
    }
  }

  function submitRange(event, item) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const startDate = String(data.get('planStartDate') || '');
    const endDate = String(data.get('planEndDate') || '');
    if (!startDate || !endDate) { setRangeError('Tanggal mulai dan selesai wajib diisi.'); return; }
    if (endDate < startDate) { setRangeError('Tanggal selesai tidak boleh sebelum tanggal mulai.'); return; }
    setRangeError('');
    setRangeEdit(null);
    onUpdateDates?.(item.task, startDate, endDate);
  }

  // Exports every task that has valid dates as a CSV file (UTF-8 with BOM so Excel reads Indonesian text correctly).
  function exportCsv() {
    const header = ['Task', 'PIC', 'Mulai', 'Selesai', 'Status', 'Mulai aktual', 'Selesai aktual', 'Alasan mulai lebih awal', 'Alasan melewati rencana'];
    const rows = items.map(({ task, start, end, actualStart, actual }) => {
      const done = task.status === 'done';
      const status = done ? 'Selesai' : end < today ? 'Melewati tenggat' : task.status === 'in_progress' ? 'Sedang dikerjakan' : 'Rencana';
      return [task.title, task.picName || '', isoFromUtcDay(start), isoFromUtcDay(end), status, actualStart === null ? '' : isoFromUtcDay(actualStart), actual === null ? '' : isoFromUtcDay(actual), task.actualStartReason || '', task.actualEndReason || ''];
    });
    const csv = [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `timeline-${isoFromUtcDay(today)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  // Opens the print dialog on the designed report (GanttReport); "Simpan sebagai PDF" produces the file.
  function exportPdf() {
    const previousTitle = document.title;
    // Browsers use the document title as the default PDF file name.
    document.title = `${title} - Laporan timeline`;
    const restore = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
  }

  return <div className="gantt" ref={rootRef} role="region" aria-label="Gantt chart task">
    <GanttReport title={title} workspaceName={workspaceName} items={items} today={today} team={team} />
    <div className="gantt-toolbar">
      <div className="gantt-legend" aria-hidden="true">
        <span><i className="legend-planning" />Rencana</span>
        <span><i className="legend-done" />Selesai</span>
        <span><i className="legend-late" />Melewati tenggat</span>
        <span><i className="legend-actual" />Aktual</span>
      </div>
      <div className="gantt-tools">
        <div className="gantt-zoom" role="group" aria-label="Zoom timeline">
          <button type="button" className="gantt-zoom-btn" onClick={() => setScale('week')} disabled={scale === 'week'} aria-label="Zoom out ke tampilan mingguan" title="Zoom out: mingguan"><ZoomOut size={16} aria-hidden="true" /></button>
          <span className="gantt-scale" aria-live="polite">{scale === 'week' ? 'Mingguan' : 'Harian'}</span>
          <button type="button" className="gantt-zoom-btn" onClick={() => setScale('day')} disabled={scale === 'day'} aria-label="Zoom in ke tampilan harian" title="Zoom in: harian"><ZoomIn size={16} aria-hidden="true" /></button>
        </div>
        <button type="button" className="workspace-secondary gantt-export" onClick={exportCsv} disabled={items.length === 0}><Download size={15} aria-hidden="true" />Ekspor CSV</button>
        <button type="button" className="workspace-secondary gantt-export" onClick={exportPdf} disabled={items.length === 0}><FileText size={15} aria-hidden="true" />Ekspor PDF</button>
      </div>
      {editable && <p className="gantt-hint">Klik bar untuk mengatur tanggal. Geser untuk memindah, tarik tepinya untuk mengubah durasi.</p>}
    </div>

    {editingItem && editable && <form key={editingItem.task.id} className="gantt-range-editor" onSubmit={event => submitRange(event, editingItem)} aria-label={`Atur range ${editingItem.task.title}`}>
      <div className="gantt-range-title"><strong>{editingItem.task.title}</strong><span>Atur range pengerjaan</span></div>
      <div className="gantt-range-fields">
        <DateField label="Tanggal mulai" name="planStartDate" required defaultValue={isoFromUtcDay(editingItem.start)} />
        <DateField label="Tanggal selesai" name="planEndDate" required defaultValue={isoFromUtcDay(editingItem.end)} />
      </div>
      {rangeError && <p className="gantt-range-error" role="alert">{rangeError}</p>}
      <div className="gantt-range-actions">
        <button type="button" className="workspace-secondary" onClick={() => { setRangeEdit(null); setRangeError(''); }}>Batal</button>
        <button type="submit" className="workspace-primary">Simpan range</button>
      </div>
    </form>}

    {items.length === 0 ? <p className="ws-empty">Belum ada task. Tambahkan task di panel kanan untuk mulai membuat timeline.</p> : null}
    <div className="gantt-scroll" tabIndex={0} aria-label="Geser ke kiri atau kanan untuk melihat timeline">
      <div className="gantt-table" style={{ '--day': `${colPx}px`, '--label': 'clamp(170px, 26vw, 250px)' }}>
        <div className="gantt-row gantt-head-months">
          <div className="gantt-label" aria-hidden="true" />
          <div className="gantt-track" style={trackStyle}>
            {months.map(month => <span key={`${month.label}-${month.start}`} className="gantt-month" style={{ left: month.start * colPx, width: month.span * colPx }}>{month.label}</span>)}
          </div>
        </div>
        <div className="gantt-row gantt-head-days">
          <div className="gantt-label gantt-label-head">Task</div>
          <div className="gantt-track" style={trackStyle}>
            {columnTimes.map((time, index) => {
              const isToday = unit === 1 ? time === today : today >= time && today < time + unit * DAY_MS;
              const title = unit === 1 ? dayFormat.format(time) : `${dayFormat.format(time)} – ${dayFormat.format(time + 6 * DAY_MS)}`;
              const label = unit === 1 ? dayNumberFormat.format(time) : dayFormat.format(time);
              const highlight = unit === 1 && isToday;
              const style = highlight
                ? { left: index * colPx + (colPx - 20) / 2, width: 20 }
                : { left: index * colPx, width: colPx };
              return <span key={time} className={`gantt-day${highlight ? ' is-today' : ''}`} style={style} title={title}>{label}</span>;
            })}
          </div>
        </div>
        {items.map(item => {
          const { task, actual } = item;
          const done = task.status === 'done';
          const { startIndex, endIndex } = previewFor(item);
          const startTime = days[startIndex];
          const endTime = days[endIndex];
          const late = !done && endTime < today;
          const isDragging = drag?.id === task.id;
          const inProgress = !done && !late && task.status === 'in_progress';
          const statusText = done ? 'selesai' : late ? 'melewati tenggat' : inProgress ? 'sedang dikerjakan' : 'rencana';
          const barLabel = `${task.title}: ${dayFormat.format(startTime)} sampai ${dayFormat.format(endTime)}, ${statusText}`;
          const durationDays = endIndex - startIndex + 1;
          const actualIndex = actual === null ? -1 : indexOf(actual);
          // The actual bar starts at the recorded actual start. Older finished tasks have none, so they fall back to the planned start.
          const actualFrom = item.actualStart ?? item.start;
          const actualStartIndex = actualIndex >= 0 ? Math.min(indexOf(actualFrom), actualIndex) : -1;
          const actualLate = actual !== null && actual > item.end;
          const startCol = colOf(startIndex);
          const endCol = colOf(endIndex);
          return <div className="gantt-row" key={task.id}>
            <div className="gantt-label">
              {onToggleDone && (!canToggle || canToggle(task)) && <button type="button" className={`gantt-check${done ? ' is-done' : ''}`} aria-pressed={done} aria-label={`${done ? 'Buka kembali' : 'Tandai selesai'} ${task.title}`} onClick={() => onToggleDone(task)}>{done && <Check size={12} aria-hidden="true" />}</button>}
              <div className="gantt-label-text" onPointerEnter={event => showTip(event, item)} onPointerMove={event => showTip(event, item)} onPointerLeave={hideTip}>
                <span className="gantt-task-title">{task.title}</span>
                <small>{dayFormat.format(item.start)} – {dayFormat.format(item.end)}</small>
              </div>
              {editable && onDelete && <button type="button" className="gantt-delete" aria-label={`Hapus ${task.title}`} onClick={() => onDelete(task)}><Trash2 size={14} aria-hidden="true" /></button>}
            </div>
            <div className="gantt-tracks">
            <div className="gantt-track gantt-track-plan" style={trackStyle}>
              {todayIndex >= 0 && todayIndex < total && <span className="gantt-today" style={{ left: (colOf(todayIndex) + 0.5) * colPx }} aria-hidden="true" />}
              <div
                className={`gantt-bar ${done ? 'is-done' : late ? 'is-late' : inProgress ? 'is-progress' : 'is-planning'}${editable ? ' is-editable' : ''}${isDragging ? ' is-dragging' : ''}${rangeEdit === task.id ? ' is-selected' : ''}`}
                style={{ left: startCol * colPx + 2, width: (endCol - startCol + 1) * colPx - 4 }}
                role={editable ? 'button' : 'img'}
                tabIndex={editable ? 0 : undefined}
                aria-label={barLabel + (editable ? '. Enter untuk mengatur tanggal, panah kiri dan kanan untuk memindah, Shift untuk mengubah tanggal selesai.' : '')}
                aria-expanded={editable ? rangeEdit === task.id : undefined}
                onPointerEnter={event => showTip(event, item)}
                onPointerLeave={hideTip}
                onPointerDown={event => { hideTip(); onPointerDown(event, item); }}
                onPointerMove={event => { onPointerMove(event); showTip(event, item); }}
                onPointerUp={() => onPointerUp(item)}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={event => onBarKeyDown(event, item)}
              >
                {editable && <span className="gantt-handle is-start" data-mode="start" aria-hidden="true"><i /></span>}
                {editable && <span className="gantt-handle is-end" data-mode="end" aria-hidden="true"><i /></span>}
                {isDragging && <span className="gantt-drag-label">{dayFormat.format(startTime)} – {dayFormat.format(endTime)} · {durationDays} hari</span>}
              </div>
              </div>
              <div className="gantt-track gantt-track-actual" style={trackStyle}>
                {todayIndex >= 0 && todayIndex < total && <span className="gantt-today" style={{ left: (colOf(todayIndex) + 0.5) * colPx }} aria-hidden="true" />}
                {actual !== null && actualStartIndex >= 0 && actualIndex < total
                  ? <span className={`gantt-bar is-actual${actualLate ? ' is-actual-late' : ''}`} style={{ left: colOf(actualStartIndex) * colPx + 2, width: (colOf(actualIndex) - colOf(actualStartIndex) + 1) * colPx - 4 }} role="img" aria-label={`Aktual: ${dayFormat.format(actualFrom)} sampai ${dayFormat.format(actual)}${actualLate ? ', melewati rencana' : ''}${task.actualStartReason ? `. Alasan mulai lebih awal: ${task.actualStartReason}` : ''}${task.actualEndReason ? `. Alasan melewati rencana: ${task.actualEndReason}` : ''}`} onPointerEnter={event => showTip(event, item)} onPointerMove={event => showTip(event, item)} onPointerLeave={hideTip} />
                  : <span className="gantt-pending">Aktual muncul setelah task selesai</span>}
              </div>
            </div>
          </div>;
        })}
      </div>
    </div>
    {tip && !drag && (() => { const hovered = items.find(candidate => candidate.task.id === tip.id); return hovered ? <GanttTip item={hovered} today={today} x={tip.x} y={tip.y} /> : null; })()}
  </div>;
}
