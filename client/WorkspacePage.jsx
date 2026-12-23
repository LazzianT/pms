import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarDays, CheckSquare, CircleCheck, ChevronsUpDown, Folder, LayoutGrid, LogOut, Menu, Paperclip, Pencil, Plus, Sunrise, Trash2, TriangleAlert, Users, UserRound, X } from 'lucide-react';
import { DateField, SelectField } from './components/FormControls';
import { GanttChart } from './components/GanttChart';
import { CompletionDialog } from './components/CompletionDialog';
import './workspace.css';

const PRIORITY_OPTIONS = [{ value: 'low', label: 'Rendah' }, { value: 'medium', label: 'Sedang' }, { value: 'high', label: 'Tinggi' }];
const STATUS_LABELS = { planning: 'Perencanaan', active: 'Berjalan', done: 'Selesai', archived: 'Diarsipkan' };
const PRIORITY_LABELS = { high: 'Tinggi', medium: 'Sedang', low: 'Rendah' };
const TASK_STATUS_OPTIONS = [['planning', 'Rencana'], ['in_progress', 'Sedang dikerjakan'], ['done', 'Selesai']];
const PROJECT_STATUS_OPTIONS = [['planning', 'Perencanaan'], ['active', 'Berjalan'], ['done', 'Selesai']];
const TASK_FIELD_LABELS = { title: 'judul', description: 'deskripsi', planStartDate: 'tanggal mulai', planEndDate: 'tanggal selesai', picNip: 'PIC', priority: 'prioritas' };
const DB_TASK_STATUS_LABELS = { completed: 'Selesai', in_progress: 'Sedang dikerjakan', pending: 'Rencana' };

function parseJson(value) {
  if (!value) return null;
  try { return JSON.parse(value); } catch { return null; }
}

// Sentence for one task history entry (dbo.pms_task_activity).
function describeTaskActivity(activity) {
  const before = parseJson(activity.beforeJson);
  const after = parseJson(activity.afterJson);
  if (activity.eventType === 'created') return 'membuat task';
  if (activity.eventType === 'schedule_changed') return 'mengubah jadwal';
  if (activity.eventType === 'assignment_changed') return 'mengubah PIC';

  if (activity.eventType === 'updated') {
    if (after?.deleted) return 'menghapus task';
    const fields = Object.keys(after || {}).map(key => TASK_FIELD_LABELS[key] || key);
    return fields.length ? `mengubah ${fields.join(', ')}` : 'mengubah task';
  }
  if (activity.eventType === 'status_changed' || activity.eventType === 'completion_updated') return `mengubah status dari ${DB_TASK_STATUS_LABELS[before?.status] || '-'} ke ${DB_TASK_STATUS_LABELS[after?.status] || '-'}`;
  return activity.eventType;
}

// Sentence for one workspace or project history entry (dbo.pms_workspace_activity).
function describeWorkspaceActivity(item) {
  const project = item.projectName ? `proyek "${item.projectName}"` : 'proyek';
  switch (item.eventType) {
    case 'project_created': return `membuat ${project}`;
    case 'project_status_updated': return `mengubah status ${project} dari ${STATUS_LABELS[item.before?.status] || '-'} ke ${STATUS_LABELS[item.after?.status] || '-'}`;
    case 'project_member_added': return `menambahkan NIP ${item.after?.nip} ke ${project}`;
    case 'workspace_renamed': return `mengubah nama workspace dari "${item.before?.name || '-'}" menjadi "${item.after?.name || '-'}"`;
    case 'member_added': return `menambahkan NIP ${item.after?.nip} ke workspace`;
    case 'member_removed': return `mengeluarkan NIP ${item.before?.nip} dari workspace`;
    default: return item.eventType;
  }
}

// Workspace name under the greeting. Owners from department 0700 get a pencil that turns it into an inline form.
function WorkspaceName({ name, canEdit, busy, onSave }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  useEffect(() => { setValue(name); setEditing(false); }, [name]);
  if (editing) {
    return <form className="ws-name-form" onSubmit={async event => {
      event.preventDefault();
      const next = value.trim();
      if (!next) return;
      if (next === name) { setEditing(false); return; }
      if (await onSave(next)) setEditing(false);
    }}>
      <input value={value} onChange={event => setValue(event.target.value)} maxLength={120} required autoFocus aria-label="Nama workspace" onKeyDown={event => { if (event.key === 'Escape') { setValue(name); setEditing(false); } }} />
      <button className="workspace-primary" disabled={busy || !value.trim()}>Simpan</button>
      <button type="button" className="workspace-secondary" disabled={busy} onClick={() => { setValue(name); setEditing(false); }}>Batal</button>
    </form>;
  }
  return <p className="ws-name-row"><span>{name}</span>{canEdit && <button type="button" className="ws-name-edit-btn" aria-label="Ubah nama workspace" title="Ubah nama workspace" onClick={() => setEditing(true)}><Pencil size={15} aria-hidden="true" /></button>}</p>;
}

// Sidebar rename-in-place: Enter saves, Escape or clicking away cancels. Stays open when the save fails.
function WorkspaceRenameInline({ name, busy, onSave, onCancel }) {
  const [value, setValue] = useState(name);
  return <form className="ws-side-rename" onSubmit={async event => {
    event.preventDefault();
    const next = value.trim();
    if (!next || next === name) { onCancel(); return; }
    if (await onSave(next)) onCancel();
  }}>
    <input value={value} onChange={event => setValue(event.target.value)} maxLength={120} required autoFocus disabled={busy} aria-label="Nama workspace" onFocus={event => event.target.select()} onBlur={() => { if (!busy) onCancel(); }} onKeyDown={event => { if (event.key === 'Escape') onCancel(); }} />
  </form>;
}

function TaskStatusControl({ task, busy, onEdit, evidenceBase }) {
  const [completing, setCompleting] = useState(false);
  const done = task.status === 'done';
  return <div className="task-status-control">
    <div className="task-status-seg" role="group" aria-label="Status task">
      {TASK_STATUS_OPTIONS.map(([value, label]) => <button key={value} type="button" className={task.status === value ? 'is-active' : ''} aria-pressed={task.status === value} disabled={busy} onClick={() => {
        if (value === 'done') { if (!done) setCompleting(true); return; }
        setCompleting(false);
        if (task.status !== value) onEdit(task.id, { status: value, actualStartDate: null, actualEndDate: null });
      }}>{label}</button>)}
    </div>
    {completing && !done && <CompletionDialog task={task} evidenceBase={evidenceBase} busy={busy} onCancel={() => setCompleting(false)} onConfirm={dates => { setCompleting(false); onEdit(task.id, { status: 'done', ...dates }); }} />}
  </div>;
}

function ProjectStatusControl({ status, owner, busy, onChange }) {
  if (!owner) return <span className={`project-status project-status-${status || 'planning'}`}><i aria-hidden="true" />{STATUS_LABELS[status] || 'Perencanaan'}</span>;
  return <div className="project-status-seg" role="group" aria-label="Status proyek">
    {PROJECT_STATUS_OPTIONS.map(([value, label]) => <button key={value} type="button" className={status === value ? 'is-active' : ''} aria-pressed={status === value} disabled={busy || status === value} onClick={() => onChange(value)}>{label}</button>)}
  </div>;
}

async function request(url, options) {
  const response = await fetch(url, { credentials: 'same-origin', ...options });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || data?.message || 'Permintaan gagal. Coba lagi.');
  return data;
}

const PROJECT_STATUS_LABEL = { planning: 'Perencanaan', active: 'Berjalan', done: 'Selesai' };

const initialsOf = name => (name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('') || '?';

function ProfileMenu({ session, placement, onLogout }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const name = session.name || 'Nama belum tersedia';

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = event => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const onKeyDown = event => { if (event.key === 'Escape') { setOpen(false); rootRef.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown); };
  }, [open]);

  return <div className={`ws-profile ws-profile-${placement}${open ? ' is-open' : ''}`} ref={rootRef}>
    <button type="button" className="ws-profile-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={`Akun ${name}, NIP ${session.nip}`} onClick={() => setOpen(current => !current)}>
      <span className="ws-avatar" aria-hidden="true">{initialsOf(session.name)}</span>
      <span className="ws-profile-text"><strong>{name}</strong><small>NIP {session.nip}</small></span>
      {placement === 'sidebar' && <ChevronsUpDown size={16} aria-hidden="true" className="ws-profile-chevron" />}
    </button>
    {open && <div className="workspace-profile-menu" role="menu">
      <div className="ws-profile-card"><span className="ws-avatar" aria-hidden="true">{initialsOf(session.name)}</span><span><strong>{name}</strong><small>NIP {session.nip}</small></span></div>
      <button type="button" role="menuitem" className="ws-menu-danger" onClick={onLogout}><LogOut size={16} aria-hidden="true" />Keluar</button>
    </div>}
  </div>;
}

const DONUT_RADIUS = 46;
const DONUT_LENGTH = 2 * Math.PI * DONUT_RADIUS;

function shortDate(value) {
  if (!value) return '';
  return new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

function DashboardView({ dashboard, onOpen, onOpenProject, myTasks, myProjects }) {
  const [hover, setHover] = useState(null);
  const workspaces = dashboard.workspaces;
  const totals = workspaces.reduce((acc, workspace) => ({
    workspaces: acc.workspaces + 1,
    projects: acc.projects + workspace.projectCount,
    tasks: acc.tasks + workspace.taskCount,
    done: acc.done + workspace.doneCount,
    late: acc.late + workspace.lateCount,
  }), { workspaces: 0, projects: 0, tasks: 0, done: 0, late: 0 });
  // Status donut follows the signed-in user's own tasks; the stat cards above keep the workspace totals.
  const status = myTasks ? { tasks: myTasks.length, done: myTasks.filter(task => task.status === 'done').length, late: myTasks.filter(task => task.status !== 'done' && task.late).length } : { tasks: totals.tasks, done: totals.done, late: totals.late };
  // Progress per project for the signed-in user: their own tasks in each project (same list as "Task saya"), most tasks first.
  const projectRanks = (() => {
    const byProject = {};
    for (const task of myTasks || []) {
      const row = (byProject[task.projectId] ||= { id: task.projectId, name: task.projectName, workspaceId: task.workspaceId, workspaceName: task.workspaceName, taskCount: 0, doneCount: 0 });
      row.taskCount += 1;
      if (task.status === 'done') row.doneCount += 1;
    }
    return Object.values(byProject).sort((a, b) => b.taskCount - a.taskCount || String(a.name).localeCompare(String(b.name))).slice(0, 6);
  })();
  const open = Math.max(0, status.tasks - status.done - status.late);
  const segments = [
    { key: 'done', label: 'Selesai', value: status.done, color: '#2f9e6a' },
    { key: 'open', label: 'Belum selesai', value: open, color: '#347edb' },
    { key: 'late', label: 'Melewati tenggat', value: status.late, color: '#d25a52' },
  ];
  let offset = 0;
  const ranked = [...workspaces].sort((a, b) => b.taskCount - a.taskCount || a.name.localeCompare(b.name)).slice(0, 6);

  return <section className="ws-dash" aria-label="Dashboard workspace">
    <dl className="workspace-stats" aria-label="Ringkasan dashboard">
      {[[Folder, 'Workspace', String(totals.workspaces)], [Folder, 'Proyek', String(totals.projects)], [CircleCheck, 'Task selesai', `${totals.done} / ${totals.tasks}`], [TriangleAlert, 'Melewati tenggat', String(totals.late)]].map(([Icon, label, value], index) => <div className={`workspace-stat tone-${index}`} style={{ '--i': index }} key={label}><dt><Icon size={16} aria-hidden="true" />{label}</dt><dd>{value}</dd></div>)}
    </dl>

    <div className="ws-dash-grid">
      <section className="ws-card" aria-labelledby="ws-status-title">
        <div className="ws-card-head"><h2 id="ws-status-title">Status task</h2></div>
        {status.tasks === 0 ? <p className="ws-empty"><CheckSquare size={20} aria-hidden="true" />Belum ada task di workspace kamu.</p> : <div className="ws-donut-wrap">
          <svg className="ws-donut" viewBox="0 0 120 120" role="img" aria-label={`${status.done} selesai, ${open} belum selesai, ${status.late} melewati tenggat dari ${status.tasks} task`}>
            <circle cx="60" cy="60" r={DONUT_RADIUS} fill="none" stroke="#eef0f2" strokeWidth="14" />
            {segments.filter(segment => segment.value > 0).map(segment => {
              const length = segment.value / status.tasks * DONUT_LENGTH;
              const dash = <circle key={segment.key} cx="60" cy="60" r={DONUT_RADIUS} fill="none" stroke={segment.color} strokeWidth="14" strokeDasharray={`${length} ${DONUT_LENGTH - length}`} strokeDashoffset={-offset} transform="rotate(-90 60 60)" opacity={hover && hover !== segment.key ? 0.35 : 1} className="ws-donut-segment" onMouseEnter={() => setHover(segment.key)} onMouseLeave={() => setHover(null)} />;
              offset += length;
              return dash;
            })}
            <text x="60" y="56" textAnchor="middle" className="ws-donut-value">{status.tasks}</text>
            <text x="60" y="72" textAnchor="middle" className="ws-donut-label">task</text>
          </svg>
          <ul className="ws-legend">
            {segments.map(segment => <li key={segment.key} className={hover === segment.key ? 'is-hover' : ''} onMouseEnter={() => setHover(segment.key)} onMouseLeave={() => setHover(null)}>
              <span className="ws-legend-dot" style={{ background: segment.color }} aria-hidden="true" />
              <span>{segment.label}</span>
              <strong>{segment.value}</strong>
            </li>)}
          </ul>
        </div>}
      </section>

      <section className="ws-card" aria-labelledby="ws-progress-title">
        <div className="ws-card-head"><h2 id="ws-progress-title">Progres per proyek</h2></div>
        {projectRanks.length === 0 ? <p className="ws-empty"><Folder size={20} aria-hidden="true" />Belum ada proyek.</p> : <ul className="ws-progress-list">
          {projectRanks.map(project => {
            const pct = project.taskCount ? Math.round((project.doneCount / project.taskCount) * 100) : 0;
            return <li key={project.id}>
              <button type="button" className="ws-progress-row" onClick={() => onOpenProject(project.workspaceId, project.id)} aria-label={`Buka ${project.name}: ${project.doneCount} dari ${project.taskCount} task selesai`}>
                <span className="ws-progress-top"><strong>{project.name}</strong><small>{project.taskCount ? `${project.doneCount} / ${project.taskCount} · ${pct}%` : 'Belum ada task'}</small></span>
                <span className="ws-bar" aria-hidden="true"><span className="ws-bar-done" style={{ width: `${pct}%` }} /></span>
                <span className="ws-progress-meta">{project.workspaceName}</span>
              </button>
            </li>;
          })}
        </ul>}
      </section>
    </div>

    <div className="ws-dash-grid">
      <section className="ws-card" aria-labelledby="ws-upcoming-title">
        <div className="ws-card-head"><h2 id="ws-upcoming-title">Tugas 14 hari ke depan</h2></div>
        {dashboard.upcoming.length === 0 ? <p className="ws-empty"><CalendarDays size={20} aria-hidden="true" />Tidak ada tugas yang jatuh tempo dalam 14 hari.</p> : <ul className="ws-feed">
          {dashboard.upcoming.map(task => <li key={task.id}>
            <Link className="ws-feed-link" to={`/workspace/${task.workspaceId}/projects/${task.projectId}`}>
              <span className="ws-feed-main"><strong>{task.title}</strong><small>{task.projectName} · {task.workspaceName}</small></span>
              <span className={`ws-due${task.late ? ' is-late' : ''}`}>{task.late ? 'Terlambat · ' : ''}{shortDate(task.dueDate)}</span>
            </Link>
          </li>)}
        </ul>}
      </section>

      <section className="ws-card" aria-labelledby="ws-activity-title">
        <div className="ws-card-head"><h2 id="ws-activity-title">Aktivitas terbaru</h2></div>
        {dashboard.activity.length === 0 ? <p className="ws-empty"><CircleCheck size={20} aria-hidden="true" />Belum ada aktivitas.</p> : <ul className="ws-feed">
          {dashboard.activity.map(item => <li key={item.id}>
            <button type="button" className="ws-feed-link" onClick={() => onOpen(item.workspaceId)}>
              <span className="ws-avatar ws-avatar-sm" aria-hidden="true">{initialsOf(item.actorName || item.actorNip)}</span>
              <span className="ws-feed-main"><strong>{item.actorName || `NIP ${item.actorNip}`}</strong><small>{item.eventType === 'created' ? 'membuat' : 'memperbarui'} “{item.taskTitle}” · {item.workspaceName}</small></span>
              <time className="ws-due" dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</time>
            </button>
          </li>)}
        </ul>}
      </section>
    </div>
  </section>;
}

// Proyek page: the signed-in employee's projects, one card per workspace, with a status summary on top.
const PROJECT_DATE = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
function ProjectsPage({ groups, loading }) {
  const all = groups.flatMap(group => group.items);
  const count = status => all.filter(project => (project.status || 'planning') === status).length;
  const summary = [['Total proyek', all.length, ''], ['Perencanaan', count('planning'), 'planning'], ['Berjalan', count('active'), 'active'], ['Selesai', count('done'), 'done']];
  const subtitle = loading ? 'Memuat proyek...' : `${all.length} proyek di ${groups.length} workspace`;
  return <section className="proyek-page" aria-labelledby="proyek-page-title">
    <header className="proyek-page-head">
      <div>
        <h1 id="proyek-page-title">Proyek saya</h1>
        <p>{subtitle}</p>
      </div>
    </header>
    {!loading && all.length > 0 && <dl className="proyek-summary" aria-label="Ringkasan status proyek">
      {summary.map(([label, value, tone]) => <div key={label} className={tone ? `is-${tone}` : ''}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>}
    {!loading && (groups.length === 0 ? <div className="proyek-empty"><Folder size={22} aria-hidden="true" /><p>Kamu belum terdaftar di proyek mana pun.</p></div> : groups.map(group => <section key={group.id} className="proyek-card" aria-labelledby={`proyek-group-${group.id}`}>
      <header className="proyek-card-head">
        <div className="proyek-card-title">
          <h2 id={`proyek-group-${group.id}`}>{group.name}</h2>
          <span className="proyek-card-count">{group.items.length} proyek</span>
        </div>
        <Link className="proyek-card-link" to={`/workspace/${encodeURIComponent(group.id)}`}>Buka workspace<ArrowRight size={14} aria-hidden="true" /></Link>
      </header>
      <ul className="proyek-list">
        {group.items.map(project => {
          const total = project.taskCount || 0;
          const done = project.doneCount || 0;
          const pct = total ? Math.round((done / total) * 100) : 0;
          const range = project.planStartDate && project.planEndDate ? `${PROJECT_DATE.format(new Date(`${project.planStartDate}T00:00:00Z`))} sampai ${PROJECT_DATE.format(new Date(`${project.planEndDate}T00:00:00Z`))}` : 'Tanggal belum diatur';
          return <li key={project.id}>
            <Link className="proyek-item" to={`/workspace/${group.id}/projects/${project.id}`}>
              <span className="proyek-item-main">
                <span className="proyek-item-name">{project.name}</span>
                <span className="proyek-item-meta">{range}</span>
              </span>
              <span className="proyek-progress" aria-label={`${done} dari ${total} task selesai`}>
                <span className="proyek-progress-bar"><i style={{ width: `${pct}%` }} /></span>
                <span className="proyek-progress-text">{done} / {total} task · {pct}%</span>
              </span>
              <span className={`proyek-chip proyek-chip-${project.status || 'planning'}`}>{PROJECT_STATUS_LABEL[project.status] || 'Perencanaan'}</span>
              <ArrowRight size={16} aria-hidden="true" className="proyek-item-arrow" />
            </Link>
          </li>;
        })}
      </ul>
    </section>))}
  </section>;
}
// Task page: the tasks where the signed-in employee is PIC, grouped by project.
const TASK_DATE = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
function TaskRow({ task, group }) {
  const chip = task.status === 'done' ? ['done', 'Selesai'] : task.late ? ['late', 'Terlambat'] : task.status === 'in_progress' ? ['active', 'Sedang dikerjakan'] : ['planning', 'Rencana'];
  const due = task.dueDate ? TASK_DATE.format(new Date(`${String(task.dueDate).slice(0, 10)}T00:00:00Z`)) : 'Tanpa tanggal';
  return <li>
    <Link className="proyek-item" to={`/workspace/${group.workspaceId}/projects/${group.id}`}>
      <span className="proyek-item-main">
        <span className="proyek-item-name">{task.title}</span>
        <span className="proyek-item-meta">Jatuh tempo {due} · {group.workspaceName}</span>
      </span>
      <span className={`task-priority task-priority-${task.priority || 'medium'}`}>Prioritas {PRIORITY_LABELS[task.priority] || 'sedang'}</span>
      <span className={`proyek-chip proyek-chip-${chip[0]}`}>{chip[1]}</span>
      <ArrowRight size={16} aria-hidden="true" className="proyek-item-arrow" />
    </Link>
  </li>;
}
function TaskGroupCard({ group }) {
  const [open, setOpen] = useState(true);
  const openTasks = group.items.filter(task => task.status !== 'done');
  const closedTasks = group.items.filter(task => task.status === 'done');
  const bodyId = `task-group-body-${group.id}`;
  return <section className="proyek-card" aria-labelledby={`task-group-${group.id}`}>
    <header className="proyek-card-head">
      <button type="button" className="task-group-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(current => !current)}>
        <span className={`task-group-caret${open ? ' is-open' : ''}`} aria-hidden="true" />
        <h2 id={`task-group-${group.id}`}>{group.name}</h2>
      </button>
      <div className="task-group-counts" aria-label={`Task open ${openTasks.length}, task closed ${closedTasks.length}`}>
        <span>Task open = <strong>{openTasks.length}</strong></span>
        <span>Task closed = <strong>{closedTasks.length}</strong></span>
        <span>Progres = <strong>{group.items.length ? Math.round((closedTasks.length / group.items.length) * 100) : 0}%</strong></span>
      </div>
      <Link className="proyek-card-link" to={`/workspace/${group.workspaceId}/projects/${group.id}`}>Buka proyek<ArrowRight size={14} aria-hidden="true" /></Link>
    </header>
    {open && <div id={bodyId} className="task-group-body">
      {openTasks.length > 0 ? <ul className="proyek-list">{openTasks.map(task => <TaskRow key={task.id} task={task} group={group} />)}</ul> : <p className="task-group-none">{closedTasks.length ? 'Semua task kamu di proyek ini sudah selesai.' : 'Belum ada task untuk kamu di proyek ini.'}</p>}
      {closedTasks.length > 0 && <>
        <div className="task-group-divider">Task closed ({closedTasks.length})</div>
        <ul className="proyek-list">{closedTasks.map(task => <TaskRow key={task.id} task={task} group={group} />)}</ul>
      </>}
    </div>}
  </section>;
}
function TasksPage({ tasks, projects, loading }) {
  const counts = {
    total: tasks.length,
    planning: tasks.filter(task => task.status !== 'done' && task.status !== 'in_progress' && !task.late).length,
    progress: tasks.filter(task => task.status === 'in_progress' && !task.late).length,
    done: tasks.filter(task => task.status === 'done').length,
    late: tasks.filter(task => task.late).length,
  };
  // Every project the employee belongs to is listed, even when none of its tasks are assigned to them.
  const groupMap = {};
  for (const project of projects) groupMap[project.id] = { id: project.id, name: project.name, workspaceId: project.workspaceId, workspaceName: project.workspaceName, items: [] };
  for (const task of tasks) (groupMap[task.projectId] ||= { id: task.projectId, name: task.projectName, workspaceId: task.workspaceId, workspaceName: task.workspaceName, items: [] }).items.push(task);
  const groups = Object.values(groupMap);
  const subtitle = loading ? 'Memuat task...' : `${counts.total} task di ${groups.length} proyek`;
  const summary = [['Total task', counts.total, ''], ['Rencana', counts.planning, 'planning'], ['Sedang dikerjakan', counts.progress, 'active'], ['Selesai', counts.done, 'done'], ['Terlambat', counts.late, 'late']];
  return <section className="proyek-page tasks-page" aria-labelledby="tasks-page-title">
    <header className="proyek-page-head">
      <div>
        <h1 id="tasks-page-title">Task saya</h1>
        <p>{subtitle}</p>
      </div>
    </header>
    {!loading && tasks.length > 0 && <dl className="proyek-summary tasks-summary" aria-label="Ringkasan task">
      {summary.map(([label, value, tone]) => <div key={label} className={tone ? `is-${tone}` : ''}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>}
    {!loading && (groups.length === 0 ? <div className="proyek-empty"><CheckSquare size={22} aria-hidden="true" /><p>Belum ada task yang ditugaskan ke kamu.</p></div> : groups.map(group => <TaskGroupCard key={group.id} group={group} />))}
  </section>;
}
function Toast({ message, onDismiss }) {

  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!message) return undefined;
    const fade = setTimeout(() => setLeaving(true), 3200);
    const done = setTimeout(onDismiss, 3500);
    return () => { clearTimeout(fade); clearTimeout(done); };
  }, [message]);
  if (!message) return null;
  const close = () => { setLeaving(true); setTimeout(onDismiss, 200); };
  return <div className={`ws-toast${leaving ? ' is-leaving' : ''}`} role="status" aria-live="polite">
    <span className="ws-toast-icon" aria-hidden="true"><CircleCheck size={16} /></span>
    <span className="ws-toast-text">{message}</span>
    <button type="button" className="ws-toast-close" aria-label="Tutup notifikasi" onClick={close}><X size={14} aria-hidden="true" /></button>
  </div>;
}

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function ProjectDetail({ workspaceId, workspaceName, team, nip, canManage, project, role, tasks, loading, busy, onCreate, onEdit, onDelete, onStatusChange, taskPanel }) {
  const today = todayIso();
  // Changing the plan range (drag or the range editor) is limited to owners in department 0700.
  const manager = role === 'owner' && Boolean(canManage);
  const [tab, setTab] = useState('timeline');
  const [completingTask, setCompletingTask] = useState(null);
  const doneTasks = tasks.filter(task => task.status === 'done').length;
  const lateTasks = tasks.filter(task => task.status !== 'done' && task.planEndDate && task.planEndDate.slice(0, 10) < today).length;
  if (!project) return <section className="project-detail"><p className="ws-empty">Proyek tidak ditemukan.</p></section>;
  const owner = role === 'owner';
  const stats = [[CheckSquare, 'Total task', loading ? '…' : String(tasks.length)], [CircleCheck, 'Selesai', loading ? '…' : String(doneTasks)], [CalendarDays, 'Belum selesai', loading ? '…' : String(tasks.length - doneTasks)], [TriangleAlert, 'Melewati tenggat', loading ? '…' : String(lateTasks)]];

  return <section className="project-detail">
    <header className="project-hero">
      <div className="project-hero-main">
        <span className="project-hero-icon" aria-hidden="true"><Folder size={24} /></span>
        <div className="project-hero-copy">
          <Link to={`/workspace/${workspaceId}`} className="project-back-link"><ArrowLeft size={14} aria-hidden="true" />Daftar proyek</Link>
          <h1>{project.name}</h1>
          <p>{project.description || 'Daftar task dan tanggal rencana proyek.'}</p>
          <ProjectStatusControl status={project.status} owner={owner} busy={busy} onChange={onStatusChange} />
        </div>
      </div>
      <img className="workspace-illustration project-hero-illustration" src="/assets/workspace.png" alt="Ilustrasi perencanaan jadwal dan tugas" />
    </header>

    <dl className="workspace-stats project-stats" aria-label="Ringkasan task proyek">
      {stats.map(([Icon, label, value], index) => <div className={`workspace-stat tone-${index}`} style={{ '--i': index }} key={label}><dt><Icon size={16} aria-hidden="true" />{label}</dt><dd>{value}</dd></div>)}
    </dl>

    <div className="project-body">
      <div className="project-body-main">
        <div className="project-tabs" role="tablist" aria-label="Tampilan proyek">
          <button type="button" role="tab" id="tab-timeline" aria-selected={tab === 'timeline'} aria-controls="panel-timeline" className={tab === 'timeline' ? 'is-active' : ''} onClick={() => setTab('timeline')}>Timeline</button>
          <button type="button" role="tab" id="tab-tasks" aria-selected={tab === 'tasks'} aria-controls="panel-tasks" className={tab === 'tasks' ? 'is-active' : ''} onClick={() => setTab('tasks')}>Daftar task</button>
        </div>
        {tab === 'tasks' ? <div key="tasks" className="project-tab-panel" id="panel-tasks" role="tabpanel" aria-labelledby="tab-tasks">{taskPanel}</div> : <div key="timeline" className="project-tab-panel" id="panel-timeline" role="tabpanel" aria-labelledby="tab-timeline">{loading ? <p aria-live="polite" className="ws-empty">Memuat task...</p> : <GanttChart tasks={tasks} editable={manager} title={project?.name || 'Timeline proyek'} workspaceName={workspaceName} team={team} onUpdateDates={(task, planStartDate, planEndDate) => onEdit(task.id, { title: task.title, description: task.description || '', planStartDate, planEndDate, picNip: task.picNip || '' })} canToggle={task => owner || task.picNip === nip} onToggleDone={task => { if (task.status === 'done') onEdit(task.id, { status: 'planning', actualStartDate: null, actualEndDate: null }); else setCompletingTask(task); }} onDelete={task => { if (window.confirm(`Hapus task ${task.title}?`)) onDelete(task.id); }} />}</div>}
        {completingTask && <CompletionDialog task={completingTask} evidenceBase={`/api/workspaces/${workspaceId}/projects/${project?.id}/tasks/${completingTask.id}/evidence`} busy={busy} onCancel={() => setCompletingTask(null)} onConfirm={dates => { const target = completingTask; setCompletingTask(null); onEdit(target.id, { status: 'done', ...dates }); }} />}
      </div>
    </div>
  </section>;
}

function PicPicker({ workspaceId, value, onChange }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const term = query.trim();
  useEffect(() => {
    if (term.length < 2) { setResults([]); return undefined; }
    let active = true;
    request(`/api/workspaces/${workspaceId}/member-candidates?q=${encodeURIComponent(term)}`).then(rows => { if (active) setResults(rows); }).catch(() => { if (active) setResults([]); });
    return () => { active = false; };
  }, [term, workspaceId]);
  return <div className="ws-pic">
    <span className="ui-field-label">PIC</span>
    {value ? <div className="ws-pic-chip">
      <span className="ws-avatar ws-avatar-sm" aria-hidden="true">{initialsOf(value.name)}</span>
      <span className="ws-pic-chip-text"><strong>{value.name || `NIP ${value.nip}`}</strong><small>NIP {value.nip}{value.department ? ` · ${value.department}` : ''}</small></span>
      <button type="button" className="ws-icon-btn-sm" aria-label="Hapus PIC" onClick={() => onChange(null)}><X size={14} aria-hidden="true" /></button>
    </div> : <div className="ws-pic-search">
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari nama karyawan (min. 2 huruf)" aria-label="Cari PIC" aria-controls="ws-pic-results" />
      {term.length >= 2 && <ul id="ws-pic-results" className="ws-pic-results" role="listbox" aria-label="Hasil pencarian PIC">
        {results.map(row => <li key={row.nip}><button type="button" role="option" aria-selected="false" onClick={() => { onChange({ nip: row.nip, name: row.name, department: null }); setQuery(''); }}><span>{row.name}</span><small>NIP {row.nip}</small></button></li>)}
        {!results.length && <li className="ws-pic-empty">Tidak ada karyawan ditemukan.</li>}
      </ul>}
    </div>}
    <input type="hidden" name="picNip" value={value?.nip ?? ''} />
  </div>;
}

function TaskForm({ workspaceId, task = null, busy, onSubmit, onCancel }) {
  const [pic, setPic] = useState(task?.picNip ? { nip: task.picNip, name: task.picName, department: task.picDepartment } : null);
  const titleRef = useRef(null);
  useEffect(() => { titleRef.current?.focus(); }, []);
  return <form className="task-composer ws-task-composer" onSubmit={onSubmit}>
    <input ref={titleRef} className="task-composer-title" name="title" required maxLength={250} placeholder="Nama task" aria-label="Nama task" defaultValue={task?.title || ''} />
    <input className="task-composer-desc" name="description" maxLength={2000} placeholder="Deskripsi singkat (opsional)" aria-label="Deskripsi" defaultValue={task?.description || ''} />
    <PicPicker workspaceId={workspaceId} value={pic} onChange={setPic} />
    <SelectField label="Prioritas" name="priority" defaultValue={task?.priority || 'medium'} options={PRIORITY_OPTIONS} />
    <div className="task-composer-dates">
      <DateField label="Mulai" name="planStartDate" required defaultValue={task?.planStartDate?.slice(0, 10)} />
      <DateField label="Selesai" name="planEndDate" required defaultValue={task?.planEndDate?.slice(0, 10)} />
    </div>
    <div className="task-composer-actions">
      {onCancel && <button type="button" className="workspace-secondary" onClick={onCancel}>Batal</button>}
      <button className="workspace-primary" disabled={busy}>{task ? 'Simpan perubahan' : 'Simpan task'}</button>
    </div>
  </form>;
}

function TaskPanel({ workspaceId, projectId, role, canCreate, tasks, loading, busy, onCreate, onEdit, onDelete }) {
  const [editing, setEditing] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const today = todayIso();
  const owner = role === 'owner';

  useEffect(() => {
    if (!editing) return undefined;
    const onKeyDown = event => { if (event.key === 'Escape') setEditing(null); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [editing]);

  const submit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const saved = await (editing ? onEdit(editing.id, data) : onCreate(data));
    if (saved) { setEditing(null); setFormKey(key => key + 1); }
  };
  const cancelEdit = () => setEditing(null);

  return <section className="ws-task-card" aria-labelledby="ws-task-list-title">
    <div className="ws-card-head"><h2 id="ws-task-list-title">Daftar task</h2><span className="ws-count">{loading ? '…' : tasks.length}</span></div>
    {owner && canCreate && <div className="ws-card-sub"><span>Task baru</span></div>}
    {owner && canCreate && <TaskForm key={`create-${formKey}`} workspaceId={workspaceId} busy={busy} onSubmit={submit} />}

    {loading ? <p aria-live="polite" className="ws-empty">Memuat task...</p> : tasks.length ? <ul className="ws-task-list">{tasks.map(task => {
      const done = task.status === 'done';
      const late = !done && task.planEndDate && task.planEndDate.slice(0, 10) < today;
      const chipClass = done ? 'done' : late ? 'late' : task.status === 'in_progress' ? 'progress' : 'planning';
      const chipText = done ? 'Selesai' : late ? 'Terlambat' : task.status === 'in_progress' ? 'Sedang dikerjakan' : 'Rencana';
      return <li key={task.id} className="ws-task-row">
        <div className="ws-task-top">
          <span className="task-chips"><span className={`task-status task-status-${chipClass}`}>{chipText}</span><span className={`task-priority task-priority-${task.priority || 'medium'}`}>{`Prioritas ${PRIORITY_LABELS[task.priority] || 'sedang'}`}</span></span>
          {owner && <div className="ws-task-icons"><button type="button" className="workspace-secondary icon" disabled={busy} aria-label={`Edit ${task.title}`} title="Edit" onClick={() => setEditing(task)}><Pencil size={14} /></button><button type="button" className="workspace-secondary icon" disabled={busy} aria-label={`Hapus ${task.title}`} title="Hapus" onClick={() => { if (window.confirm(`Hapus task ${task.title}?`)) onDelete(task.id); }}><Trash2 size={14} /></button></div>}
        </div>
        <h3 className="ws-task-title">{task.title}</h3>
        {task.description && <p className="task-desc">{task.description}</p>}
        <p className={`task-pic${task.picName ? '' : ' is-empty'}`}><UserRound size={13} aria-hidden="true" />{task.picName ? <>{task.picName}<span className="task-pic-dept"> · {task.picDepartment || 'Departemen belum tersedia'}</span></> : 'PIC belum ditentukan'}</p>
        <p className="task-meta"><CalendarDays size={13} aria-hidden="true" />{task.planStartDate?.slice(0, 10)} – {task.planEndDate?.slice(0, 10)}{task.actualEndDate && <span> · Aktual {task.actualStartDate ? `${task.actualStartDate.slice(0, 10)} – ` : 'selesai '}{task.actualEndDate.slice(0, 10)}</span>}</p>
        {task.actualStartReason && <p className="task-reason"><strong>Alasan mulai lebih awal:</strong> {task.actualStartReason}</p>}
        {task.actualEndReason && <p className="task-reason"><strong>Alasan melewati rencana:</strong> {task.actualEndReason}</p>}
        {task.evidence?.length > 0 && <p className="task-evidence"><Paperclip size={13} aria-hidden="true" /><strong>Evidence:</strong>{task.evidence.map(file => <a key={file.id} href={`/api/workspaces/${workspaceId}/projects/${projectId}/tasks/${task.id}/evidence/${file.id}/file`} target="_blank" rel="noreferrer" title={`Buka ${file.name}`}>{file.name}</a>)}</p>}
        <div className="ws-task-foot">
          <TaskStatusControl key={`${task.id}-${task.status}`} task={task} busy={busy} onEdit={onEdit} evidenceBase={`/api/workspaces/${workspaceId}/projects/${projectId}/tasks/${task.id}/evidence`} />
        </div>
        {task.activities?.length > 0 && <details className="task-history"><summary>Riwayat ({task.activities.length})</summary><ol>{task.activities.map(activity => <li key={activity.activityId}><time>{String(activity.occurredAt).slice(0, 10)}</time> · NIP {activity.actorNip} {describeTaskActivity(activity)}</li>)}</ol></details>}
      </li>;
    })}</ul> : <p className="ws-empty"><CheckSquare size={20} aria-hidden="true" />Belum ada task di proyek ini.</p>}

    {editing && <div className="workspace-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) cancelEdit(); }}>
      <section className="workspace-modal task-modal" role="dialog" aria-modal="true" aria-labelledby="edit-task-title">
        <button type="button" className="workspace-modal-close" aria-label="Tutup" onClick={cancelEdit}>×</button>
        <h2 id="edit-task-title">Edit task</h2>
        <p>{editing.title}</p>
        <TaskForm key={`edit-${editing.id}`} workspaceId={workspaceId} task={editing} busy={busy} onSubmit={submit} onCancel={cancelEdit} />
      </section>
    </div>}
  </section>;
}

export default function Workspace() {
  const navigate = useNavigate();
  const location = useLocation();
  const { workspaceId: routeWorkspaceId, projectId: routeProjectId } = useParams();
  const [session, setSession] = useState(null);
  const [failed, setFailed] = useState(false);
  const [workspaces, setWorkspaces] = useState([]);
  const [selected, setSelected] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Right-click menu on the sidebar workspace list ({ x, y, id }) and the workspace being renamed in place.
  const [wsMenu, setWsMenu] = useState(null);
  const [renamingId, setRenamingId] = useState(null);
  useEffect(() => {
    if (!wsMenu) return undefined;
    const close = () => setWsMenu(null);
    const onKeyDown = event => { if (event.key === 'Escape') close(); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', onKeyDown); window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true); };
  }, [wsMenu]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberCandidates, setMemberCandidates] = useState([]);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [managedProject, setManagedProject] = useState(null);
  const [managedMembers, setManagedMembers] = useState([]);
  const [projectTasks, setProjectTasks] = useState([]);
  const [taskLoading, setTaskLoading] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { credentials: 'same-origin' }).then(response => response.ok ? response.json() : null)
      .then(data => { if (active) data?.authenticated ? setSession(data) : setFailed(true); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = event => { if (event.key === 'Escape') setDrawerOpen(false); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);
  const [dashboard, setDashboard] = useState(null);
  const [myProjects, setMyProjects] = useState(null);
  const [myTasks, setMyTasks] = useState(null);
  const [myMembers, setMyMembers] = useState(null);
  const [activityLog, setActivityLog] = useState(null);
  const [projectTeam, setProjectTeam] = useState(null);
  useEffect(() => {
    if (!session || !selectedId || !routeProjectId) { setProjectTeam(null); return undefined; }
    let active = true;
    setProjectTeam(null);
    request(`/api/workspaces/${encodeURIComponent(selectedId)}/projects/${encodeURIComponent(routeProjectId)}/members`).then(rows => { if (active) setProjectTeam(rows); }).catch(() => { if (active) setProjectTeam([]); });
    return () => { active = false; };
  }, [session, selectedId, routeProjectId]);
  useEffect(() => {
    if (!session || !selectedId) { setActivityLog(null); return undefined; }
    let active = true;
    setActivityLog(null);
    request(`/api/workspaces/${encodeURIComponent(selectedId)}/activity`).then(rows => { if (active) setActivityLog(rows); }).catch(e => { if (active) { setActivityLog([]); setError(e.message); } });
    return () => { active = false; };
  }, [session, selectedId, selected]);
  useEffect(() => {
    if (!session) return undefined;
    let active = true;
    request('/api/my-members').then(rows => { if (active) setMyMembers(rows); }).catch(e => { if (active) setError(e.message); });
    request('/api/my-projects').then(rows => { if (active) setMyProjects(rows); }).catch(e => { if (active) setError(e.message); });
    request('/api/my-tasks').then(rows => { if (active) setMyTasks(rows); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [session, routeWorkspaceId, selectedId]);
  useEffect(() => {
    if (!session) return undefined;
    let active = true;
    request('/api/dashboard').then(data => { if (active) setDashboard(data); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [session, routeWorkspaceId, selectedId]);
  async function loadList() {
    setLoading(true); setError('');
    try {
      const items = await request('/api/workspaces');
      setWorkspaces(items);
      if (!routeWorkspaceId && !items.some(workspace => String(workspace.id) === selectedId)) { setSelected(null); setSelectedId(''); }
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }
  async function loadWorkspace(id) {
    setSelectedId(String(id)); setSelected(null); setLoading(true); setError('');
    try { setSelected(await request(`/api/workspaces/${encodeURIComponent(id)}`)); }
    catch (e) { setError(e.message); setSelectedId(''); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    if (!session) return;
    loadList().then(() => {
      if (routeWorkspaceId) loadWorkspace(routeWorkspaceId);
      else { setSelected(null); setSelectedId(''); setLoading(false); }
    });
  }, [session, routeWorkspaceId]);
  async function submit(event, url, method, success, values = null) {
    event.preventDefault();
    const form = event.currentTarget;
    values ||= Object.fromEntries(new FormData(form));
    setBusy(true); setError(''); setFeedback('');
    try {
      await request(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(values) });
      setFeedback(success); form.reset();
      if (selected) await loadWorkspace(selected.id); else await loadList();
      return true;
    } catch (e) { setError(e.message); return false; }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (!selected || !routeProjectId) { setProjectTasks([]); return; }
    let active = true;
    setTaskLoading(true);
    request(`/api/workspaces/${selected.id}/projects/${routeProjectId}/tasks`).then(rows => { if (active) setProjectTasks(rows); }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setTaskLoading(false); });
    return () => { active = false; };
  }, [selected, routeProjectId]);
  async function renameWorkspace(name, id = selected?.id) {
    setBusy(true); setError(''); setFeedback('');
    try {
      await request(`/api/workspaces/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
      setSelected(current => current && String(current.id) === String(id) ? { ...current, name } : current);
      setFeedback('Nama workspace diperbarui.');
      await loadList();
      return true;
    } catch (e) { setError(e.message); return false; }
    finally { setBusy(false); }
  }
  async function setProjectStatus(status) {
    setBusy(true); setError(''); setFeedback('');
    try {
      await request(`/api/workspaces/${selected.id}/projects/${routeProjectId}/status`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status }) });
      setFeedback('Status proyek diperbarui.');
      await loadWorkspace(selected.id);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function mutateTask(url, method, data = null) {
    setBusy(true); setError(''); setFeedback('');
    try {
      await request(url, { method, ...(data ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {}) });
      setFeedback('Task berhasil diperbarui.');
      setProjectTasks(await request(`/api/workspaces/${selected.id}/projects/${routeProjectId}/tasks`));
      return true;
    } catch (e) { setError(e.message); return false; }
    finally { setBusy(false); }
  }
  useEffect(() => {
    const term = memberQuery.trim();
    if (!selected || !projectOpen && !managedProject || term.length < 2) { setMemberCandidates([]); return; }
    const projectId = managedProject?.id;
    const url = `/api/workspaces/${selected.id}/member-candidates?${projectId ? `projectId=${projectId}&` : ''}q=${encodeURIComponent(term)}`;
    let active = true;
    request(url).then(rows => { if (active) setMemberCandidates(rows); }).catch(e => { if (active) { setMemberCandidates([]); setError(e.message); } });
    return () => { active = false; };
  }, [memberQuery, selected, projectOpen, managedProject]);
  function chooseMember(member) {
    setSelectedMembers(current => current.some(row => row.nip === member.nip) ? current : [...current, member]);
    setMemberQuery(''); setMemberCandidates([]);
  }
  async function saveManagedMembers() {
    if (!managedProject || !selectedMembers.length) return;
    setBusy(true); setError('');
    try {
      setManagedMembers(await request(`/api/workspaces/${selected.id}/projects/${managedProject.id}/members`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ memberNips: selectedMembers.map(member => member.nip) }) }));
      setSelectedMembers([]); setMemberQuery('');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function removeMember(nip) {
    setBusy(true); setError(''); setFeedback('');
    try { await request(`/api/workspaces/${selected.id}/members/${encodeURIComponent(nip)}`, { method: 'DELETE' }); setFeedback('Anggota berhasil dihapus.'); await loadWorkspace(selected.id); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function logout() {
    await request('/api/auth/logout', { method: 'POST' });
    window.location.assign('/');
  }
  // Proyek menu: open the dashboard list of every project the signed-in NIP belongs to.
  useEffect(() => {
    const intent = location.state?.intent;
    if (!['ws-section-my-projects', 'ws-section-my-tasks', 'ws-section-my-members'].includes(intent) || routeWorkspaceId) return;
    navigate(location.pathname, { replace: true, state: null });
    requestAnimationFrame(() => setTimeout(() => document.getElementById(intent)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60));
  }, [location.state, location.pathname, routeWorkspaceId]);
  const myProjectGroups = myProjects ? Object.values(myProjects.reduce((acc, p) => {
    (acc[p.workspaceId] ||= { id: p.workspaceId, name: p.workspaceName, items: [] }).items.push(p);
    return acc;
  }, {})) : [];
  // Sidebar summary: the signed-in user's own tasks (the same list as "Task saya").
  const mineSummary = (() => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 14);
    const soonIso = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`;
    const rows = myTasks || [];
    const open = rows.filter(task => task.status !== 'done');
    return {
      total: rows.length,
      done: rows.length - open.length,
      open: open.length,
      late: rows.filter(task => task.late).length,
      soon: open.filter(task => task.dueDate && String(task.dueDate).slice(0, 10) <= soonIso).length,
    };
  })();  // Workspace overview: the user's own upcoming tasks here, and the latest activity from both task and workspace history.
  const overviewSoonIso = (() => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 14);
    return `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`;
  })();
  const upcomingMine = (myTasks || [])
    .filter(task => String(task.workspaceId) === String(selectedId) && task.status !== 'done' && task.dueDate && String(task.dueDate).slice(0, 10) <= overviewSoonIso)
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    .slice(0, 6);
  const taskEventText = eventType => ({ created: 'membuat task', updated: 'memperbarui task', status_changed: 'mengubah status task', completion_updated: 'mengubah status task', schedule_changed: 'mengubah jadwal task', assignment_changed: 'mengubah PIC task' })[eventType] || 'memperbarui task';
  const recentActivity = [
    ...(activityLog || []).map(item => ({ key: `w-${item.id}`, actor: item.actorName || `NIP ${item.actorNip}`, text: describeWorkspaceActivity(item), occurredAt: item.occurredAt })),
    ...((dashboard?.activity || []).filter(item => String(item.workspaceId) === String(selectedId)).map(item => ({ key: `t-${item.id}`, actor: item.actorName || `NIP ${item.actorNip}`, text: `${taskEventText(item.eventType)} “${item.taskTitle}”`, occurredAt: item.occurredAt }))),
  ].sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt)).slice(0, 6);
  const myMemberGroups = myMembers ? Object.values(myMembers.reduce((acc, m) => {
    (acc[m.workspaceId] ||= { id: m.workspaceId, name: m.workspaceName, items: [] }).items.push(m);
    return acc;
  }, {})) : [];
  // Runs a pending menu intent (a section id to scroll to) once the target workspace has loaded.
  useEffect(() => {
    const intent = location.state?.intent;
    if (!intent || !selected || String(selected.id) !== String(routeWorkspaceId)) return;
    navigate(location.pathname, { replace: true, state: null });
    requestAnimationFrame(() => setTimeout(() => document.getElementById(intent)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60));
  }, [selected, location.state, location.pathname, routeWorkspaceId]);
  function go(path) {
    setDrawerOpen(false); setPickerOpen(false);
    navigate(path);
  }
  if (failed) return <Navigate to="/" replace />;
  if (!session) return <main className="workspace-loading" aria-live="polite">Memeriksa sesi...</main>;
  const projects = selected?.projects || [];
  const currentProject = routeProjectId ? projects.find(project => String(project.id) === routeProjectId) : null;
  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Selamat pagi!' : hour < 15 ? 'Selamat siang!' : hour < 18 ? 'Selamat sore!' : 'Selamat malam!';
  const stats = [[Folder, 'Proyek', selected && !loading ? String(projects.length) : 'Belum tersedia'], [CheckSquare, 'Tugas berjalan', 'Belum tersedia'], [CircleCheck, 'Selesai minggu ini', 'Belum tersedia'], [TriangleAlert, 'Melewati tenggat', 'Belum tersedia']];
  const currentName = workspaces.find(workspace => String(workspace.id) === selectedId)?.name;
  const currentStats = dashboard?.workspaces.find(workspace => String(workspace.id) === selectedId) || null;
  const taskTotals = dashboard ? dashboard.workspaces.reduce((acc, w) => ({ tasks: acc.tasks + w.taskCount, done: acc.done + w.doneCount, late: acc.late + w.lateCount }), { tasks: 0, done: 0, late: 0 }) : null;

  const onProjectsPage = location.pathname === '/workspace/proyek';
  const onTasksPage = location.pathname === '/workspace/task';
  const standalonePage = onProjectsPage || onTasksPage;
  return <div className={`workspace-layout${drawerOpen ? ' is-drawer-open' : ''}${standalonePage ? ' is-projects-page' : ''}`}>
    <a className="ws-skip-link" href="#ws-content">Lewati ke konten</a>
    <aside id="ws-sidebar" className="workspace-sidebar" aria-label="Sidebar workspace">
      <div className="ws-sidebar-top">
        <Link className="workspace-brand" to="/workspace" onClick={() => setDrawerOpen(false)}><img src="/assets/logo.png" alt="BMC Gantt" /></Link>
        <button type="button" className="ws-icon-btn ws-drawer-close" aria-label="Tutup menu" onClick={() => setDrawerOpen(false)}><X size={18} aria-hidden="true" /></button>
      </div>
      <nav className="workspace-nav" aria-label="Navigasi utama">
        <button type="button" className={!selected ? 'active' : ''} aria-current={!selected ? 'page' : undefined} onClick={() => go('/workspace')}><LayoutGrid size={16} aria-hidden="true" /><span className="ws-nav-label">Dashboard</span></button>
        <button type="button" className={onProjectsPage ? 'active' : ''} aria-current={onProjectsPage ? 'page' : undefined} onClick={() => { setDrawerOpen(false); setPickerOpen(false); navigate('/workspace/proyek'); }}><Folder size={16} aria-hidden="true" /><span className="ws-nav-label">Proyek</span>{myProjects && <span className="ws-nav-count">{myProjects.length}</span>}</button>
        <button type="button" className={onTasksPage ? 'active' : ''} aria-current={onTasksPage ? 'page' : undefined} onClick={() => { setDrawerOpen(false); setPickerOpen(false); navigate('/workspace/task'); }}><CheckSquare size={16} aria-hidden="true" /><span className="ws-nav-label">Task</span>{myTasks && <span className="ws-nav-count">{myTasks.filter(task => task.status !== 'done').length}</span>}</button>
        <button type="button" onClick={() => { setDrawerOpen(false); setPickerOpen(false); navigate('/workspace', { state: { intent: 'ws-section-my-members' } }); }}><Users size={16} aria-hidden="true" /><span className="ws-nav-label">Tim</span>{myMembers && <span className="ws-nav-count">{new Set(myMembers.map(member => member.nip)).size}</span>}</button>
      </nav>
      {workspaces.length > 0 && <div className="ws-side-section ws-side-group"><div className="ws-side-head"><span>BMC WorkSpace</span></div><ul className="ws-side-list" aria-label="Daftar workspace">
        {workspaces.map(workspace => {
          const canRename = workspace.role === 'owner' && Boolean(session?.canCreateWorkspace);
          return <li key={workspace.id} onContextMenu={canRename ? event => { event.preventDefault(); setWsMenu({ x: event.clientX, y: event.clientY, id: workspace.id }); } : undefined}>
            {renamingId === workspace.id
              ? <WorkspaceRenameInline name={workspace.name} busy={busy} onSave={name => renameWorkspace(name, workspace.id)} onCancel={() => setRenamingId(null)} />
              : <Link className={`ws-side-item${String(workspace.id) === selectedId ? ' is-active' : ''}`} to={`/workspace/${encodeURIComponent(workspace.id)}`} onClick={() => setDrawerOpen(false)} aria-current={String(workspace.id) === selectedId ? 'page' : undefined}>
                <span className="ws-side-name">{workspace.name}</span>
              </Link>}
          </li>;
        })}
      </ul></div>}
      {session.canCreateWorkspace && <button type="button" className="workspace-create-open" onClick={() => { setDrawerOpen(false); setCreateOpen(true); }}><Plus size={16} aria-hidden="true" />Buat workspace</button>}
      {wsMenu && <div className="ws-context-menu" role="menu" aria-label="Opsi workspace" style={{ left: Math.min(wsMenu.x, window.innerWidth - 190), top: Math.min(wsMenu.y, window.innerHeight - 60) }} onPointerDown={event => event.stopPropagation()}>
        <button type="button" role="menuitem" autoFocus onClick={() => { setRenamingId(wsMenu.id); setWsMenu(null); }}><Pencil size={15} aria-hidden="true" />Ubah nama</button>
      </div>}
      <div className="ws-sidebar-foot"><ProfileMenu session={session} placement="sidebar" onLogout={logout} /></div>
      {myTasks && <section className="ws-side-summary" aria-labelledby="ws-side-summary-title">
        <div className="ws-side-head"><span id="ws-side-summary-title">Ringkasan task</span><span className="ws-side-count">{mineSummary.done} dari {mineSummary.total} selesai</span></div>
        <div className="ws-side-bar" role="img" aria-label={`${mineSummary.done} dari ${mineSummary.total} task selesai`}><span style={{ width: mineSummary.total ? `${(mineSummary.done / mineSummary.total) * 100}%` : '0%' }} /></div>
        <dl className="ws-side-stats">
          <div><dt>Belum selesai</dt><dd>{mineSummary.open}</dd></div>
          <div className={mineSummary.late ? 'is-late' : ''}><dt>Terlambat</dt><dd>{mineSummary.late}</dd></div>
          <div><dt>14 hari ke depan</dt><dd>{mineSummary.soon}</dd></div>
        </dl>
      </section>}    </aside>
    {drawerOpen && <button type="button" className="ws-scrim" aria-label="Tutup menu" onClick={() => setDrawerOpen(false)} />}

    <section className="workspace-main">
      <header className="workspace-topbar">
        <div className="ws-topbar-left">
          <button type="button" className="ws-icon-btn ws-menu-toggle" aria-label="Buka menu" aria-controls="ws-sidebar" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}><Menu size={18} aria-hidden="true" /></button>
          <nav aria-label="Breadcrumb"><Link to="/workspace">Workspace</Link><span aria-hidden="true">/</span><strong>{currentProject?.name || (routeProjectId ? 'Detail proyek' : selected?.name || 'Overview')}</strong></nav>
        </div>
        <div className="topbar-actions">
          {selected && <button type="button" className="ws-icon-btn" aria-label={routeProjectId ? 'Kembali ke proyek' : 'Kembali ke daftar workspace'} title={routeProjectId ? 'Kembali ke proyek' : 'Kembali ke daftar workspace'} onClick={() => navigate(routeProjectId ? `/workspace/${selected.id}` : '/workspace')}><ArrowLeft size={18} aria-hidden="true" /></button>}
          <ProfileMenu session={session} placement="topbar" onLogout={logout} />
        </div>
      </header>

      <div className="workspace-content" id="ws-content">
        {error && <p className="workspace-message error" role="alert">{error}</p>}
        {onProjectsPage && <ProjectsPage groups={myProjectGroups} loading={!myProjects} />}
        {onTasksPage && <TasksPage tasks={myTasks || []} projects={myProjects || []} loading={!myTasks || !myProjects} />}
        {!routeProjectId && <section className="workspace-welcome">
          <div className="workspace-welcome-copy"><span className="welcome-icon" aria-hidden="true"><Sunrise size={30} /></span><div><h1>{greeting}</h1>{selected ? <WorkspaceName name={selected.name} canEdit={selected.role === 'owner' && Boolean(session?.canCreateWorkspace)} busy={busy} onSave={renameWorkspace} /> : <p>Pilih atau buat workspace untuk melihat proyek tim.</p>}</div></div>
          <img className="workspace-illustration" src="/assets/workspace.png" alt="Ilustrasi perencanaan jadwal dan tugas" />
        </section>}


        {!routeProjectId && selected && <dl className="workspace-stats" aria-label="Ringkasan workspace">
          {stats.map(([Icon, label, value], index) => <div className={`workspace-stat tone-${index}`} style={{ '--i': index }} key={label}><dt><Icon size={16} aria-hidden="true" />{label}</dt><dd className={value === 'Belum tersedia' ? 'unavailable' : ''}>{value}</dd></div>)}
        </dl>}

        <div className={`ws-overview${selected ? '' : ' is-single'}`}>
        <div className="ws-main-col">
        {routeProjectId && selected && <ProjectDetail key={`${selected.id}-${routeProjectId}`} workspaceId={selected.id} workspaceName={selected.name} team={projectTeam || []} nip={session?.nip} canManage={Boolean(session?.canCreateWorkspace)} onStatusChange={setProjectStatus} taskPanel={routeProjectId && selected ? <TaskPanel key={`${selected.id}-${routeProjectId}`} workspaceId={selected.id} projectId={routeProjectId} role={selected.role} canCreate={Boolean(session?.canCreateWorkspace)} tasks={selected.role === 'owner' ? projectTasks : projectTasks.filter(task => task.picNip === session?.nip)} loading={taskLoading} busy={busy} onCreate={data => mutateTask(`/api/workspaces/${selected.id}/projects/${routeProjectId}/tasks`, 'POST', data)} onEdit={(taskId, data) => mutateTask(`/api/workspaces/${selected.id}/projects/${routeProjectId}/tasks/${taskId}`, 'PATCH', data)} onDelete={taskId => mutateTask(`/api/workspaces/${selected.id}/projects/${routeProjectId}/tasks/${taskId}`, 'DELETE')} /> : null} project={currentProject} role={selected.role} tasks={projectTasks} loading={taskLoading} busy={busy} onCreate={data => mutateTask(`/api/workspaces/${selected.id}/projects/${routeProjectId}/tasks`, 'POST', data)} onEdit={(taskId, data) => mutateTask(`/api/workspaces/${selected.id}/projects/${routeProjectId}/tasks/${taskId}`, 'PATCH', data)} onDelete={taskId => mutateTask(`/api/workspaces/${selected.id}/projects/${routeProjectId}/tasks/${taskId}`, 'DELETE')} />}
        {!routeProjectId && selected && <section className="project-section" id="ws-section-projects" aria-labelledby="ws-projects-title"><div className="workspace-section-heading"><h2 id="ws-projects-title">Proyek tim</h2>{selected?.role === 'owner' && <button className="workspace-primary" type="button" onClick={() => setProjectOpen(true)}><Plus size={16} aria-hidden="true" />Tambah proyek</button>}</div>
          {loading ? <p aria-live="polite" className="ws-empty">Memuat proyek...</p> : !selected ? <p className="ws-empty"><Folder size={20} aria-hidden="true" />Pilih workspace untuk melihat proyek.</p> : projects.length ? <ul className="project-grid" aria-label="Daftar proyek">{projects.map((project, index) => <li key={project.id} className="project-card" style={{ '--i': index }}>
            <div className="project-card-top"><span className="project-card-icon" aria-hidden="true"><Folder size={20} /></span><span className={`project-status project-status-${project.status || 'planning'}`}><i aria-hidden="true" />{STATUS_LABELS[project.status] || 'Belum tersedia'}</span></div>
            <Link className="project-open-link" to={`/workspace/${selected.id}/projects/${project.id}`}>{project.name}</Link>
            <p className="project-card-desc">{project.description || 'Belum ada deskripsi.'}</p>
            <div className="project-card-foot"><span className="project-card-meta">Lihat tugas<ArrowRight size={14} aria-hidden="true" /></span>{selected?.role === 'owner' && session?.canCreateWorkspace && <button className="project-members-manage" type="button" onClick={async () => { try { setManagedMembers(await request(`/api/workspaces/${selected.id}/projects/${project.id}/members`)); setManagedProject(project); setSelectedMembers([]); setMemberQuery(''); } catch (e) { setError(e.message); } }}>Kelola anggota</button>}</div>
          </li>)}</ul> : <p className="ws-empty"><Folder size={20} aria-hidden="true" />Belum ada proyek di workspace ini.</p>}
        </section>}

        {!routeProjectId && selected && <div className="workspace-lower">
          <section className="upcoming-section" aria-labelledby="ws-upcoming-title"><h2 id="ws-upcoming-title">Tugas mendatang</h2>{upcomingMine.length ? <ul className="ws-feed">{upcomingMine.map(task => <li key={task.id}><Link className="ws-feed-link" to={`/workspace/${task.workspaceId}/projects/${task.projectId}`}><span className="ws-feed-main"><strong>{task.title}</strong><small>{task.projectName}</small></span><span className={`ws-due${task.late ? ' is-late' : ''}`}>{task.late ? 'Terlambat · ' : ''}{shortDate(task.dueDate)}</span></Link></li>)}</ul> : <p className="ws-empty"><CalendarDays size={20} aria-hidden="true" />Tidak ada task milikmu yang jatuh tempo dalam 14 hari di workspace ini.</p>}</section>
          <section className="activity-section" aria-labelledby="ws-activity-title"><h2 id="ws-activity-title">Aktivitas terbaru</h2>{!activityLog && !dashboard ? <p className="ws-note">Memuat aktivitas...</p> : recentActivity.length ? <ol className="ws-activity-log">{recentActivity.map(item => <li key={item.key}><span className="ws-avatar ws-avatar-sm" aria-hidden="true">{initialsOf(item.actor)}</span><span className="ws-activity-text"><strong>{item.actor}</strong> {item.text}<small>{new Date(item.occurredAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span></li>)}</ol> : <p className="ws-empty"><CircleCheck size={20} aria-hidden="true" />Belum ada aktivitas di workspace ini.</p>}</section>
        </div>}

        {managedProject && <div className="workspace-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setManagedProject(null); }}><section className="workspace-modal" role="dialog" aria-modal="true" aria-labelledby="manage-project-members-title"><button type="button" className="workspace-modal-close" aria-label="Tutup" onClick={() => setManagedProject(null)}>×</button><h2 id="manage-project-members-title">Anggota proyek</h2><p>{managedProject.name}</p><ul className="project-member-selected">{managedMembers.map(member => <li key={member.nip}><span className="ws-avatar ws-avatar-sm" aria-hidden="true">{initialsOf(member.name)}</span><span>{member.name || `NIP ${member.nip}`} <small>NIP {member.nip}</small></span></li>)}</ul><div className="project-member-picker"><label htmlFor="project-member-query">Cari anggota</label><span className="project-member-query-wrap"><input id="project-member-query" type="search" value={memberQuery} onChange={event => setMemberQuery(event.target.value)} placeholder="Ketik nama minimal 2 karakter" aria-controls="project-member-results" />{memberQuery.trim().length >= 2 && <div id="project-member-results" className="project-member-results" role="listbox" aria-label="Hasil pencarian anggota">{memberCandidates.map(member => <button key={member.nip} type="button" role="option" aria-selected="false" onClick={() => chooseMember(member)}><span>{member.name}</span><small>NIP {member.nip}</small></button>)}{!memberCandidates.length && <p role="status">Tidak ada anggota ditemukan.</p>}</div>}</span></div>{selectedMembers.length > 0 && <ul className="project-member-selected">{selectedMembers.map(member => <li key={member.nip}>{member.name} <small>NIP {member.nip}</small><button type="button" aria-label={`Hapus anggota proyek ${member.nip}`} onClick={() => setSelectedMembers(rows => rows.filter(row => row.nip !== member.nip))}><X size={15} aria-hidden="true" /></button></li>)}</ul>}<div className="workspace-modal-actions"><button type="button" className="workspace-secondary" onClick={() => setManagedProject(null)}>Tutup</button><button type="button" className="workspace-primary" disabled={busy || !selectedMembers.length} onClick={saveManagedMembers}>Simpan anggota</button></div></section></div>}

        </div>
        <aside className="ws-side-col">
        <div className="workspace-management">
          {!selected && dashboard && <DashboardView dashboard={dashboard} myTasks={myTasks} myProjects={myProjects} onOpen={id => go(`/workspace/${encodeURIComponent(id)}`)} onOpenProject={(workspaceId, projectId) => go(`/workspace/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}`)} />}
          {!selected && <div className="my-grid">
          <section className="my-projects" id="ws-section-my-tasks" aria-labelledby="my-tasks-title">
            <div className="my-projects-head"><h2 id="my-tasks-title">Task saya</h2>{myTasks && <span className="ws-side-count">{myTasks.filter(task => task.status !== 'done').length} belum selesai</span>}</div>
            {!myTasks ? <p className="ws-note">Memuat task...</p> : myTasks.length === 0 ? <p className="ws-empty"><CheckSquare size={20} aria-hidden="true" />Belum ada task di proyek kamu.</p> : <ul className="my-task-list">
              {myTasks.map(task => <li key={task.id}>
                <Link className="my-project-row my-task-row" to={`/workspace/${task.workspaceId}/projects/${task.projectId}`}>
                  <span className={`ws-side-dot ws-side-dot-${task.status}`} aria-hidden="true" />
                  <span className="my-task-main"><span className="my-project-name">{task.title}</span><small>{task.projectName} · {task.workspaceName}</small></span>
                  {task.isPic && <span className="my-task-pic">PIC kamu</span>}
                  <span className={`ws-due${task.late ? ' is-late' : ''}`}>{task.late ? 'Terlambat · ' : ''}{shortDate(task.dueDate)}</span>
                </Link>
              </li>)}
            </ul>}
          </section>
          <section className="my-projects" id="ws-section-my-projects" aria-labelledby="my-projects-title">
            <div className="my-projects-head"><h2 id="my-projects-title">Proyek saya</h2>{myProjects && <span className="ws-side-count">{myProjects.length} proyek</span>}</div>
            {!myProjects ? <p className="ws-note">Memuat proyek...</p> : myProjects.length === 0 ? <p className="ws-empty"><Folder size={20} aria-hidden="true" />Kamu belum terdaftar di proyek mana pun.</p> : <ul className="my-project-groups">
              {myProjectGroups.map(group => <li key={group.id} className="my-project-group">
                <button type="button" className="my-project-ws" onClick={() => go(`/workspace/${encodeURIComponent(group.id)}`)}>{group.name}<ArrowRight size={14} aria-hidden="true" /></button>
                <ul>{group.items.map(project => <li key={project.id}><Link className="my-project-row" to={`/workspace/${group.id}/projects/${project.id}`}><span className={`ws-side-dot ws-side-dot-${project.status || 'planning'}`} aria-hidden="true" /><span className="my-project-name">{project.name}</span><span className="my-project-status">{PROJECT_STATUS_LABEL[project.status] || 'Perencanaan'}</span></Link></li>)}</ul>
              </li>)}
            </ul>}
          </section>
          <section className="my-projects" id="ws-section-my-members" aria-labelledby="my-members-title">
            <div className="my-projects-head"><h2 id="my-members-title">Tim saya</h2>{myMembers && <span className="ws-side-count">{new Set(myMembers.map(member => member.nip)).size} orang</span>}</div>
            {!myMembers ? <p className="ws-note">Memuat anggota...</p> : myMembers.length === 0 ? <p className="ws-empty"><Users size={20} aria-hidden="true" />Belum ada anggota di workspace kamu.</p> : <div className="my-project-groups">
              {myMemberGroups.map(group => <div key={group.id} className="my-project-group">
                <span className="my-project-ws">{group.name}</span>
                <ul>{group.items.map(member => <li key={`${group.id}-${member.nip}`}><div className="my-member-row"><span className="ws-avatar ws-avatar-sm" aria-hidden="true">{initialsOf(member.name)}</span><span className="my-member-main"><strong>{member.name || `NIP ${member.nip}`}</strong><small>NIP {member.nip}</small></span><span className={`ws-role${member.role === 'owner' ? ' is-owner' : ''}`}>{member.role === 'owner' ? 'Pemilik' : 'Anggota'}</span></div></li>)}</ul>
              </div>)}
            </div>}
          </section>
          </div>}
          {!selected && <section className="workspace-data-section"><h2>{loading ? 'Memuat workspace...' : 'Pilih workspace'}</h2>{!loading && (workspaces.length ? <ul className="workspace-list workspace-choice-list">{workspaces.map(w => <li key={w.id}><button className="workspace-select" type="button" onClick={() => go(`/workspace/${encodeURIComponent(w.id)}`)}><span><strong>{w.name}</strong><small>{w.description || 'Tidak ada deskripsi.'}</small></span><ArrowRight size={17} aria-hidden="true" /></button></li>)}</ul> : <p>Belum ada workspace.</p>)}</section>}
          {selected && routeProjectId && <section className="workspace-data-section workspace-members-section" id="ws-section-team" aria-labelledby="ws-team-title"><h2 id="ws-team-title">Tim <span className="ws-count">{projectTeam ? projectTeam.length : 0}</span></h2>{!projectTeam ? <p className="ws-note">Memuat tim...</p> : projectTeam.length ? <ul className="workspace-list">{projectTeam.map((member, index) => <li key={member.nip} className="ws-member-row" style={{ '--i': index }}><span className="ws-member"><span className="ws-avatar ws-avatar-sm" aria-hidden="true">{initialsOf(member.name)}</span><span><strong>{member.name || `NIP ${member.nip}`}</strong><small>NIP {member.nip}</small></span></span><span className="ws-role">Anggota</span></li>)}</ul> : <p>Belum ada anggota di proyek ini.</p>}</section>}
          {selected && !routeProjectId && <section className="workspace-data-section workspace-members-section" id="ws-section-members" aria-labelledby="ws-members-title"><h2 id="ws-members-title">Anggota <span className="ws-count">{selected.members?.length || 0}</span></h2>{selected.members?.length ? <ul className="workspace-list">{selected.members.map((member, index) => <li key={member.nip} className="ws-member-row" style={{ '--i': index }}><span className="ws-member"><span className="ws-avatar ws-avatar-sm" aria-hidden="true">{initialsOf(member.name)}</span><span><strong>{member.name || `NIP ${member.nip}`}</strong><small>NIP {member.nip}</small></span></span><span className={`ws-role${member.role === 'owner' ? ' is-owner' : ''}`}>{member.role === 'owner' ? 'Pemilik' : 'Anggota'}</span>{selected.role === 'owner' && session?.canCreateWorkspace ? <button type="button" className="ws-icon-action" disabled={busy} aria-label={`Hapus anggota ${member.nip}`} title="Hapus dari workspace" onClick={() => removeMember(member.nip)}><Trash2 size={15} aria-hidden="true" /></button> : <span aria-hidden="true" />}</li>)}</ul> : <p>Belum ada anggota.</p>}{selected.role !== 'owner' && <p className="ws-note">Hanya pemilik yang dapat mengelola proyek.</p>}
          </section>}
          {selected && <section className="workspace-data-section" id="ws-section-activity" aria-labelledby="ws-activity-log-title"><h2 id="ws-activity-log-title">Riwayat workspace</h2>{!activityLog ? <p className="ws-note">Memuat riwayat...</p> : activityLog.length ? <ol className="ws-activity-log">{activityLog.map(item => <li key={item.id}><span className="ws-avatar ws-avatar-sm" aria-hidden="true">{initialsOf(item.actorName || item.actorNip)}</span><span className="ws-activity-text"><strong>{item.actorName || `NIP ${item.actorNip}`}</strong> {describeWorkspaceActivity(item)}<small>{new Date(item.occurredAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span></li>)}</ol> : <p className="ws-note">Belum ada riwayat.</p>}</section>}
        </div>
        </aside>
        </div>
      </div>
    </section>

    {projectOpen && <div className="workspace-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setProjectOpen(false); }}><section className="workspace-modal project-modal" role="dialog" aria-modal="true" aria-labelledby="create-project-title"><button type="button" className="workspace-modal-close" aria-label="Tutup" onClick={() => setProjectOpen(false)}>×</button><h2 id="create-project-title">Tambah proyek</h2><p>Detail proyek dan anggota tim workspace.</p><form className="workspace-form workspace-modal-form" onSubmit={async event => { const form = event.currentTarget; const values = Object.fromEntries(new FormData(form)); if (!values.planStartDate || !values.planEndDate) { event.preventDefault(); setError('Tanggal mulai dan tanggal selesai wajib diisi.'); return; } const memberNips = [...new Set(selectedMembers.map(member => member.nip))]; if (await submit(event, `/api/workspaces/${selected.id}/projects`, 'POST', 'Proyek dan anggota berhasil disimpan.', { ...values, memberNips })) { setProjectOpen(false); setSelectedMembers([]); setMemberQuery(''); } }}><label>Nama proyek<input name="name" required maxLength={120} /></label><SelectField label="Prioritas" name="priority" defaultValue="medium" options={PRIORITY_OPTIONS} /><DateField label="Tanggal mulai" name="planStartDate" required /><DateField label="Tanggal selesai" name="planEndDate" required /><label className="project-description-field">Deskripsi<input name="description" maxLength={2000} /></label><div className="project-description-field project-member-picker"><label htmlFor="project-member-query">Tambah anggota workspace</label><span className="project-member-query-wrap"><input id="project-member-query" type="search" value={memberQuery} onChange={event => setMemberQuery(event.target.value)} placeholder="Ketik nama minimal 2 karakter" aria-controls="project-member-results" />{memberQuery.trim().length >= 2 && <div id="project-member-results" className="project-member-results" role="listbox" aria-label="Hasil pencarian anggota">{memberCandidates.map(member => <button key={member.nip} type="button" role="option" aria-selected="false" onClick={() => chooseMember(member)}><span>{member.name}</span><small>NIP {member.nip}</small></button>)}{!memberCandidates.length && <p role="status">Tidak ada anggota ditemukan.</p>}</div>}</span></div>{selectedMembers.length > 0 && <ul className="project-member-selected">{selectedMembers.map(member => <li key={member.nip}>{member.name} <small>NIP {member.nip}</small><button type="button" aria-label={`Hapus anggota proyek ${member.nip}`} onClick={() => setSelectedMembers(rows => rows.filter(row => row.nip !== member.nip))}><X size={15} aria-hidden="true" /></button></li>)}</ul>}<div className="workspace-modal-actions"><button type="button" className="workspace-secondary" onClick={() => setProjectOpen(false)}>Batal</button><button className="workspace-primary" disabled={busy} aria-busy={busy}>{busy ? <><span className="workspace-submit-spinner" aria-hidden="true" />Menyimpan proyek...</> : <><Plus size={16} />Buat proyek</>}</button></div></form></section></div>}
    <Toast key={feedback} message={feedback} onDismiss={() => setFeedback('')} />
    {createOpen && <div className="workspace-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setCreateOpen(false); }}><section className="workspace-modal" role="dialog" aria-modal="true" aria-labelledby="create-workspace-title"><button type="button" className="workspace-modal-close" aria-label="Tutup" onClick={() => setCreateOpen(false)}>×</button><h2 id="create-workspace-title">Buat workspace</h2><p>Siapkan ruang kolaborasi baru untuk tim.</p><form className="workspace-form workspace-modal-form" onSubmit={async event => { if (await submit(event, '/api/workspaces', 'POST', 'Workspace berhasil dibuat.')) setCreateOpen(false); }}><label>Nama workspace<input name="name" required autoFocus /></label><label>Deskripsi <span>Opsional</span><input name="description" /></label><div className="workspace-modal-actions"><button type="button" className="workspace-secondary" onClick={() => setCreateOpen(false)}>Batal</button><button className="workspace-primary" disabled={busy}><Plus size={16} />Buat workspace</button></div></form></section></div>}
  </div>;
}
