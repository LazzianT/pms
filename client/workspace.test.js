const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');

const read = file => readFileSync(path.join(__dirname, file), 'utf8');
const workspace = read('WorkspacePage.jsx');
const main = read('main.jsx');
const styles = read('styles.css') + read('workspace.css');
const controls = read('components/FormControls.jsx');

test('workspace is routed and requires the active signed-in session', () => {
  assert.match(main, /BrowserRouter/);
  assert.match(main, /path="\/workspace"/);
  assert.match(main, /path="\/workspace\/:workspaceId"/);
  assert.match(main, /path="\/workspace\/:workspaceId\/projects\/:projectId"/);
  assert.doesNotMatch(main, /Workspace\.jsx/);
  assert.match(workspace, /fetch\('\/api\/auth\/me'/);
  assert.match(workspace, /Navigate[^\n]*to="\/"/);
  assert.match(workspace, /credentials:\s*'same-origin'/);
});

test('editing a different task remounts the form so default values cannot remain stale', () => {
  assert.match(workspace, /<TaskForm key=\{`edit-\$\{editing\.id\}`\}/);
  assert.match(workspace, /<TaskForm key=\{`create-\$\{formKey\}`\}/);
  assert.match(workspace, /className="workspace-modal task-modal"/);
});

test('project detail supports the role-based task workflow', () => {
  assert.match(workspace, /className="project-detail"/);
  assert.match(workspace, /api\/workspaces\/.*\/tasks/);
  assert.match(workspace, /Task baru/);
  assert.match(workspace, /activities/);
  assert.match(styles, /\.project-detail/);
});

test('marking a task done asks to confirm the actual start and end dates', () => {
  const dialog = read('components/CompletionDialog.jsx');
  assert.match(dialog, /Tanggal mulai aktual/);
  assert.match(dialog, /Tanggal selesai aktual/);
  assert.match(dialog, /Tanggal selesai tidak boleh sebelum tanggal mulai/);
  // A reason is required when the task started before its plan or finished after it.
  assert.match(dialog, /Alasan mulai lebih awal dari rencana/);
  assert.match(dialog, /Alasan selesai melewati rencana/);
  assert.match(dialog, /Alasan wajib diisi karena task dimulai sebelum rencana/);
  assert.match(dialog, /Alasan wajib diisi karena task selesai melewati rencana/);
  // Proof is required: files are uploaded from the dialog, and confirming without one is refused.
  assert.match(dialog, /Unggah minimal 1 file evidence/);
  assert.match(dialog, /ALLOWED_TYPES/);
  assert.match(dialog, /evidenceBase/);
  assert.match(workspace, /evidenceBase=\{`\/api\/workspaces\/\$\{workspaceId\}\/projects\/\$\{projectId\}\/tasks\/\$\{task\.id\}\/evidence`\}/);
  assert.match(workspace, /Evidence:/);
  // Both entry points (Gantt checkbox and the Selesai status button) open the dialog instead of finishing at once.
  assert.match(workspace, /import \{ CompletionDialog \}/);
  assert.match(workspace, /setCompletingTask\(task\)/);
  assert.match(workspace, /<CompletionDialog task=\{task\}/);
  assert.doesNotMatch(workspace, /actualEndDate: todayIso\(\)/);
});

test('profile is available in both the topbar and the sidebar and shares one logout menu', () => {
  assert.match(workspace, /<ProfileMenu session=\{session\} placement="topbar"/);
  assert.match(workspace, /<ProfileMenu session=\{session\} placement="sidebar"/);
  assert.match(workspace, /function ProfileMenu\(/);
  assert.match(workspace, /session\.name \|\| 'Nama belum tersedia'/);
  assert.match(workspace, /NIP \{session\.nip\}/);
  assert.match(workspace, /api\/auth\/logout/);
  assert.match(workspace, /role="menu"/);
  assert.match(workspace, /Keluar/);
  assert.match(workspace, /aria-haspopup="menu"/);
  assert.match(workspace, /aria-expanded=\{open\}/);
  assert.match(workspace, /Escape/);
  assert.match(styles, /\.topbar-actions \.ws-profile/);
  assert.match(styles, /\.ws-profile-sidebar \.workspace-profile-menu/);
});

test('profile avatars show name initials rather than NIP digits', () => {
  assert.match(workspace, /const initialsOf = name =>/);
  assert.doesNotMatch(workspace, /session\.nip\.slice/);
});

test('workspace creation is modal-triggered', () => {
  assert.match(workspace, /session\.canCreateWorkspace &&/);
  assert.match(workspace, /role="dialog"/);
  assert.match(workspace, /workspace-modal-form/);
  assert.match(workspace, /workspace-modal-form[^]*name="name"/);
});

test('mobile layout turns the sidebar into a drawer with a menu toggle and scrim', () => {
  assert.match(workspace, /aria-label="Buka menu"/);
  assert.match(workspace, /aria-label="Tutup menu"/);
  assert.match(workspace, /aria-controls="ws-sidebar"/);
  assert.match(workspace, /is-drawer-open/);
  assert.match(workspace, /className="ws-scrim"/);
  assert.match(workspace, /event\.key === 'Escape'\) setDrawerOpen\(false\)/);
  assert.match(styles, /@media \(max-width: 900px\)[^]*\.workspace-sidebar \{[^}]*transform:\s*translateX\(-104%\)/);
  assert.match(styles, /\.workspace-layout\.is-drawer-open \.workspace-sidebar \{[^}]*transform:\s*none/);
  assert.match(styles, /@media \(max-width: 600px\)/);
});

test('workspace picker keeps a listbox and restores selection on route changes', () => {
  assert.match(workspace, /useNavigate, useParams/);
  assert.match(workspace, /loadWorkspace\(routeWorkspaceId\)/);
  assert.ok(/if \(routeWorkspaceId\) loadWorkspace\(routeWorkspaceId\);\s*else \{\s*setSelected\(null\);\s*setSelectedId\(''\);/.test(workspace), 'overview route must clear stale workspace selection');
  // The sidebar switcher was removed; workspaces are listed as links under the BMC WorkSpace group instead.
  assert.doesNotMatch(workspace, /aria-label="Pilih workspace"/);
  assert.match(workspace, /aria-label="Daftar workspace"/);
  assert.doesNotMatch(workspace, /<select id="workspace-picker"/);
});

test('dashboard does not infer totals or activity from unsupported data', () => {
  assert.match(workspace, /selected && !loading \? String\(projects\.length\) : 'Belum tersedia'/);
  assert.match(workspace, /Belum ada aktivitas di workspace ini/);
  assert.doesNotMatch(workspace, /Revamp Website Studio|Nadia Putri|31 Jan 2025|progress-track|activity-avatar/);
  for (const text of ['Proyek', 'Tugas berjalan', 'Selesai minggu ini', 'Melewati tenggat', 'Proyek tim', 'Tugas mendatang', 'Aktivitas terbaru', 'Belum tersedia', 'Buat workspace', 'Belum ada anggota', 'Belum ada proyek']) {
    assert.ok(workspace.includes(text), `missing ${text}`);
  }
});

test('Notion-style page header uses a handwritten greeting and keeps truthful copy', () => {
  assert.match(workspace, /const hour = new Date\(\)\.getHours\(\);/);
  assert.match(workspace, /<h1>\{greeting\}<\/h1>/);
  assert.match(workspace, /Pilih atau buat workspace untuk melihat proyek tim\./);
  assert.match(styles, /\.workspace-welcome h1\s*\{[^}]*font-family:\s*'Caveat'/);
  assert.match(workspace, /className="workspace-illustration"/);
});

test('project list renders as a gallery grid with staggered entrance', () => {
  assert.match(workspace, /className="project-grid"/);
  assert.match(workspace, /className="project-card"/);
  assert.match(workspace, /style=\{\{ '--i': index \}\}/);
  assert.match(styles, /\.project-grid\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fill/);
  assert.match(styles, /@keyframes ws-rise/);
  assert.match(styles, /animation-delay:\s*calc\(var\(--i, 0\) \* 60ms\)/);
});

test('members render with initials and keep NIP for removal actions', () => {
  assert.match(workspace, /member\.name \|\| `NIP \$\{member\.nip\}`/);
  assert.match(workspace, /aria-label=\{`Hapus anggota \$\{member\.nip\}`\}/);
  assert.match(read('../server/index.js'), /members: members\.map\(\(\{ nip, name, role \}\) => \(\{ nip, name, role \}\)\)/);
  assert.match(read('../server/pms-store.js'), /SELECT m\.employee_nip AS nip, e\.Name AS name, m\.role/);
});

test('searchable project member picker selects uniquely and sends selected NIPs', () => {
  assert.match(workspace, /member-candidates\?/);
  assert.match(workspace, /memberNips:\s*selectedMembers\.map/);
  assert.match(workspace, /Hapus anggota proyek/);
  assert.match(styles, /\.project-member-results\s*\{[^}]*z-index:\s*\d+/);
  assert.match(styles, /@keyframes ws-option-in/);
});

test('custom dropdown and calendar replace native select and date inputs', () => {
  assert.match(controls, /export function SelectField/);
  assert.match(controls, /export function DateField/);
  assert.match(controls, /role="listbox"/);
  assert.match(controls, /aria-activedescendant/);
  assert.match(controls, /<input type="hidden" name=\{name\}/);
  assert.match(controls, /role="dialog"/);
  assert.match(controls, /ArrowDown/);
  assert.match(controls, /Escape/);
  assert.match(workspace, /from '\.\/components\/FormControls'/);
  assert.match(workspace, /<SelectField label="Prioritas" name="priority"/);
  assert.match(workspace, /<DateField label="Tanggal mulai" name="planStartDate"/);
  assert.doesNotMatch(workspace, /<select[\s>]/);
  assert.doesNotMatch(workspace, /type="date"/);
  assert.match(styles, /\.ui-date-popover\s*\{[^}]*box-shadow/);
});

test('project modal validates required dates before submitting', () => {
  assert.match(workspace, /Tanggal mulai dan tanggal selesai wajib diisi\./);
});

test('handwritten and body fonts are self-hosted, never loaded from a CDN', () => {
  assert.match(styles, /@font-face \{ font-family: 'Plus Jakarta Sans'/);
  assert.match(styles, /@font-face \{ font-family: 'Caveat'[^}]*caveat-latin-700-normal\.woff2/);
  assert.ok(existsSync(path.join(__dirname, 'public/fonts/PlusJakartaSans[wght].ttf')));
  assert.ok(existsSync(path.join(__dirname, 'public/fonts/caveat-latin-700-normal.woff2')));
  assert.ok(existsSync(path.join(__dirname, 'public/fonts/Caveat-OFL.txt')));
  assert.doesNotMatch(styles + workspace, /fonts\.googleapis|fonts\.gstatic/);
});

test('workspace uses SVG icons without emoji glyphs', () => {
  assert.match(workspace, /from 'lucide-react'/);
  assert.doesNotMatch(workspace, /\p{Extended_Pictographic}/u);
});

test('project detail offers a Gantt view next to the manual task list', () => {
  const gantt = read('components/GanttChart.jsx');
  assert.match(workspace, /import \{ GanttChart \} from '\.\/components\/GanttChart'/);
  assert.match(workspace, /<TaskPanel /);
  assert.match(workspace, /<GanttChart tasks=\{tasks\} editable=\{manager\}/);
  assert.match(workspace, /<TaskPanel key=|<TaskPanel /);
  assert.match(gantt, /Date\.UTC\(/);
  assert.match(gantt, /onPointerDown=\{event => \{ hideTip\(\); onPointerDown\(event, item\); \}\}/);
  // Hovering a task shows a card with its plan, actual dates and the reasons for starting early or finishing late.
  assert.match(gantt, /function GanttTip/);
  assert.match(gantt, /Alasan mulai lebih awal/);
  assert.match(gantt, /Alasan melewati rencana/);
  assert.match(gantt, /data-mode="start"/);
  assert.match(gantt, /data-mode="end"/);
  assert.match(gantt, /onKeyDown=\{event => onBarKeyDown\(event, item\)\}/);
  assert.doesNotMatch(gantt, /gantt-add|Task baru \(mulai hari ini/);
  assert.match(workspace, /onUpdateDates=\{\(task, planStartDate, planEndDate\) => onEdit\(task\.id, \{ title: task\.title/);
  assert.match(workspace, /editable=\{manager\}/);
  assert.match(gantt, /Belum ada task\. Tambahkan task di panel kanan/);
  assert.match(styles, /\.gantt-label\s*\{[^}]*position:\s*sticky/);
  assert.match(styles, /\.gantt-bar\.is-late/);
});

test('workspace respects reduced motion for its animations', () => {
  assert.match(read('workspace.css'), /@media \(prefers-reduced-motion: reduce\)/);
});
