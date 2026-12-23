import { createPortal } from 'react-dom';

// Printable project report. It is rendered into <body> and only shown by the print stylesheet,
// so "Ekspor PDF" prints a designed report instead of the on-screen timeline.
const DAY_MS = 86400000;
const longDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const STATUS_LABEL = { done: 'Selesai', late: 'Melewati tenggat', progress: 'Sedang dikerjakan', planning: 'Rencana' };

function statusOf(task, end, today) {
  if (task.status === 'done') return 'done';
  if (end < today) return 'late';
  return task.status === 'in_progress' ? 'progress' : 'planning';
}

export function GanttReport({ title, workspaceName, items, today, team = [] }) {
  if (!items.length) return null;

  // Monday-based weeks that cover every task and today. Bars use exact day offsets as percentages,
  // so the report scales to the page width without any zoom or measuring.
  const dates = items.flatMap(item => [item.start, item.end]);
  const rangeMin = Math.min(...dates, today);
  const rangeMax = Math.max(...dates, today);
  // The grid also covers actual dates, so work that started early or finished late still fits on the page.
  const actualDays = items.flatMap(item => [item.actualStart, item.actual]).filter(value => value !== null && value !== undefined);
  const gridMin = Math.min(rangeMin, ...actualDays);
  const gridMax = Math.max(rangeMax, ...actualDays);
  const weekday = new Date(gridMin).getUTCDay(); // 0 = Sunday
  const gridStart = gridMin - ((weekday + 6) % 7) * DAY_MS;
  const weeks = Math.floor((gridMax - gridStart) / (7 * DAY_MS)) + 1;
  const span = weeks * 7;
  const offset = time => Math.round((time - gridStart) / DAY_MS);
  const pct = days => (days / span) * 100;
  const weekTimes = Array.from({ length: weeks }, (_, index) => gridStart + index * 7 * DAY_MS);
  const monthGroups = [];
  weekTimes.forEach((time, index) => {
    const label = monthLabel.format(time);
    const last = monthGroups[monthGroups.length - 1];
    if (last && last.label === label) last.span += 1;
    else monthGroups.push({ label, start: index, span: 1 });
  });
  const todayInGrid = today >= gridStart && today < gridStart + span * DAY_MS;
  const gridLines = { gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))`, backgroundSize: `${100 / weeks}% 100%` };

  const rows = items.map(item => ({ ...item, status: statusOf(item.task, item.end, today) }));
  const done = rows.filter(row => row.status === 'done').length;
  const late = rows.filter(row => row.status === 'late').length;
  const inProgressCount = rows.filter(row => row.status === 'progress').length;
  const planning = rows.length - done - late - inProgressCount;
  const progress = Math.round((done / rows.length) * 100);

  return createPortal(<section className="print-report" aria-hidden="true">
    <header className="pr-head">
      <div>
        <p className="pr-kicker">{workspaceName || 'Workspace'}</p>
        <h1>{title}</h1>
        <p className="pr-period">Periode {longDate.format(rangeMin)} sampai {longDate.format(rangeMax)}</p>
      </div>
      <div className="pr-side">
        <img className="pr-logo" src="/assets/logo.png" alt="BMC Gantt" />
      </div>
    </header>

    <div className="pr-stats">
      <div><span>Total task</span><strong>{rows.length}</strong></div>
      <div className="is-done"><span>Selesai</span><strong>{done}</strong></div>
      <div className="is-progress"><span>Sedang dikerjakan</span><strong>{inProgressCount}</strong></div>
      <div><span>Rencana</span><strong>{planning}</strong></div>
      <div className="is-late"><span>Melewati tenggat</span><strong>{late}</strong></div>
      <div className="pr-progress">
        <span>Progres {progress}%</span>
        <div className="pr-bar" role="img" aria-label={`Progres ${progress} persen`}><i style={{ width: `${progress}%` }} /></div>
      </div>
    </div>

    <section className="pr-section">
      <h2>Timeline</h2>
      <div className="pr-gantt">
        <div className="pr-row pr-row-head">
          <div className="pr-label">Task</div>
          <div className="pr-track pr-months" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}>
            {monthGroups.map(month => <span key={`${month.label}-${month.start}`} style={{ gridColumn: `${month.start + 1} / span ${month.span}` }}>{month.label}</span>)}
          </div>
        </div>
        <div className="pr-row pr-row-head">
          <div className="pr-label">Minggu mulai</div>
          <div className="pr-track pr-weeks" style={gridLines}>
            {weekTimes.map(time => <span key={time}>{shortDate.format(time)}</span>)}
          </div>
        </div>
        {rows.map(row => {
          const startOffset = offset(row.start);
          const endOffset = offset(row.end);
          const actualOffset = row.actual === null ? null : offset(row.actual);
          const actualStartOffset = row.actualStart === null || row.actualStart === undefined ? startOffset : offset(row.actualStart);
          const actualLate = actualOffset !== null && row.actual > row.end;
          return <div className="pr-row" key={row.task.id}>
            <div className="pr-label">
              <strong>{row.task.title}</strong>
              <small>{row.task.picName ? `PIC ${row.task.picName}` : 'PIC belum diatur'} · {shortDate.format(row.start)} sampai {shortDate.format(row.end)}</small>
            </div>
            <div className="pr-tracks">
              <div className="pr-track" style={gridLines}>
                <span className={`pr-chip is-${row.status}`} style={{ left: `${pct(startOffset)}%`, width: `${pct(endOffset - startOffset + 1)}%` }} />
                {todayInGrid && <span className="pr-today" style={{ left: `${pct(offset(today) + 0.5)}%` }} />}
              </div>
              <div className="pr-track pr-track-actual" style={gridLines}>
                {actualOffset !== null && <span className={`pr-chip is-actual${actualLate ? ' is-actual-late' : ''}`} style={{ left: `${pct(Math.min(actualStartOffset, actualOffset))}%`, width: `${pct(actualOffset - Math.min(actualStartOffset, actualOffset) + 1)}%` }} />}
                {todayInGrid && <span className="pr-today" style={{ left: `${pct(offset(today) + 0.5)}%` }} />}
              </div>
            </div>
          </div>;
        })}
      </div>
    </section>

    <section className="pr-section">
      <h2>Detail task</h2>
      <table className="pr-table">
        <thead>
          <tr><th>No</th><th>Task</th><th>PIC</th><th>Mulai</th><th>Selesai</th><th>Durasi</th><th>Status</th><th>Mulai aktual</th><th>Selesai aktual</th></tr>
        </thead>
        <tbody>
          {rows.map((row, index) => <tr key={row.task.id}>
            <td>{index + 1}</td>
            <td>{row.task.title}</td>
            <td>{row.task.picName || '-'}</td>
            <td>{shortDate.format(row.start)}</td>
            <td>{shortDate.format(row.end)}</td>
            <td>{(row.end - row.start) / DAY_MS + 1} hari</td>
            <td><span className={`pr-status is-${row.status}`}>{STATUS_LABEL[row.status]}</span></td>
            <td>{row.actualStart === null || row.actualStart === undefined ? '-' : longDate.format(row.actualStart)}</td>
            <td>{row.actual === null ? '-' : longDate.format(row.actual)}</td>
          </tr>)}
        </tbody>
      </table>
    </section>

    <section className="pr-section pr-sign-page">
      <h2>Tanda tangan peserta</h2>
      <p className="pr-sign-note">Peserta yang terlibat dalam proyek {title}.</p>
      {team.length ? <table className="pr-table pr-sign-table">
        <thead><tr><th>No</th><th>Nama</th><th>NIP</th><th>Tanda tangan</th></tr></thead>
        <tbody>
          {team.map((member, index) => <tr key={member.nip}>
            <td>{index + 1}</td>
            <td>{member.name || '-'}</td>
            <td>{member.nip}</td>
            <td className="pr-sign-cell" />
          </tr>)}
        </tbody>
      </table> : <p className="pr-sign-note">Belum ada anggota di proyek ini.</p>}
    </section>

    <footer className="pr-foot"><span>{workspaceName || 'Workspace'}</span><div className="pr-meta"><span>Dicetak pada</span><strong>{longDate.format(today)}</strong></div></footer>
  </section>, document.body);
}
