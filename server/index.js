'use strict';

const express = require('express');
const sql = require('mssql');
const path = require('node:path');
const fsp = require('node:fs/promises');
const { createSignedSession, verifySignedSession, createLoginLimiter, formatBirthDate } = require('./auth');
const { createPmsStore } = require('./pms-store');
const { MAX_BYTES, MAX_FILES, detectType, cleanName, storedNameFor, validStoredName } = require('./evidence');

const COOKIE = 'pms_session';
const GENERIC_ERROR = 'NIP atau kata sandi tidak sesuai.';
const BAD_REQUEST = 'Permintaan tidak valid.';

function createApp({ secret = process.env.SESSION_SECRET, queryEmployee, pmsStore, logger = console, uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads') } = {}) {
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters');
  const app = express();
  // Behind a reverse proxy (nginx in docker compose) req.ip is the proxy unless TRUST_PROXY sets how many hops to trust.
  // Without it every user shares one login-limiter bucket. TRUST_PROXY: a hop count such as 1, "true", or an address list.
  const trustProxy = process.env.TRUST_PROXY;
  if (trustProxy) app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy === 'true' ? true : trustProxy);
  // Session cookies are Secure in production; COOKIE_SECURE=false allows plain-http testing (e.g. http://host:3027).
  const cookieSecure = () => process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production';
  const allowLogin = createLoginLimiter({ limit: 5, windowMs: 15 * 60 * 1000 });
  let poolPromise;
  let store = pmsStore;

  async function getPool() {
    if (!poolPromise) {
      const server = process.env.DB_SERVER, database = process.env.DB_NAME;
      if (!server || !database) throw new Error('SQL Server is not configured');
      poolPromise = sql.connect({ server, port: Number(process.env.DB_PORT || 1433), database, user: process.env.DB_USER, password: process.env.DB_PASSWORD, options: { encrypt: process.env.DB_ENCRYPT === 'true', trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE === 'true' } });
    }
    return poolPromise;
  }
  async function getEmployee(nip) {
    if (queryEmployee) return queryEmployee(nip);
    const pool = await getPool();
    const result = await pool.request().input('nip', sql.VarChar(30), nip).query('SELECT TOP (1) NIP, Name, BirthDate, DepartID FROM dbo.hris_Employee WHERE NIP = @nip');
    return result.recordset[0] ?? null;
  }
  // Only department 0700 may create workspaces and tasks; every other employee is a regular user.
  const canCreateWorkspace = employee => employee?.DepartID?.trim() === '0700';
  // Department 0700 also sees and manages every workspace, member or not. If the HRIS lookup fails, fall back to ordinary access.
  const isPrivileged = async nip => canCreateWorkspace(await getEmployee(nip).catch(() => null));
  async function getStore() { if (!store) store = createPmsStore({ pool: await getPool(), sql }); return store; }
  const sessionNip = req => {
    const token = (req.headers.cookie || '').split('; ').find(part => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    return verifySignedSession(token, secret)?.nip || null;
  };
  const authenticated = (req, res) => {
    const nip = sessionNip(req);
    if (!nip) { res.status(401).json({ error: 'Unauthenticated.' }); return null; }
    return nip;
  };
  const validName = value => typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= 120;
  const validDescription = value => value === undefined || (typeof value === 'string' && value.length <= 2000);
  const validNip = value => typeof value === 'string' && /^\d{1,10}$/.test(value);
  const validPic = value => value === undefined || value === null || value === '' || validNip(value);
  const picOf = value => (value ? value : null);
  // mssql returns SQL `date` columns as UTC-midnight Date objects; format them as YYYY-MM-DD.
  const dayOf = value => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10));
  const validTaskTitle = value => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 250;
  const validTaskDescription = value => value === undefined || typeof value === 'string' && value.length <= 2000;
  // Database status (completed | in_progress | pending) to the UI status (done | in_progress | planning).
  const taskStatusOf = dbStatus => (dbStatus === 'completed' ? 'done' : dbStatus === 'in_progress' ? 'in_progress' : 'planning');
  const PRIORITIES = ['high', 'medium', 'low'];
  const PROJECT_STATUSES = ['planning', 'active', 'done'];
  const validPriority = value => value === undefined || PRIORITIES.includes(value);
  const taskShape = task => ({ id: task.taskId ?? task.id, title: task.title, description: task.description ?? '', status: taskStatusOf(task.status), priority: task.priority ?? 'medium', planStartDate: task.planStartDate, planEndDate: task.planEndDate, actualStartDate: task.actualStartDate ?? null, actualEndDate: task.actualEndDate ?? null, actualStartReason: task.actualStartReason ?? null, actualEndReason: task.actualEndReason ?? null, activities: task.activities ?? [], evidence: (task.evidence ?? []).map(row => evidenceShape(row)), picNip: task.picNip ?? null, picName: task.picName ?? null, picDepartment: task.picDepartment ?? null });
  // Client-facing evidence record. The stored (on-disk) name never leaves the server.
  const evidenceShape = row => ({ id: Number(row.id), name: row.name, type: row.type, size: Number(row.size), uploadedBy: row.uploadedBy, uploadedAt: row.uploadedAt });
  const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  const workspaceId = value => /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
  const projectShape = p => ({ id: p.projectId ?? p.id, workspaceId: p.workspaceId, name: p.name, description: p.description, ownerNip: p.ownerNip, status: p.status });
  async function workspaceShape(db, w) {
    const [projects, members] = await Promise.all([db.listProjects({ workspaceId: w.workspaceId }), db.getWorkspaceMembers({ workspaceId: w.workspaceId })]);
    return { id: w.workspaceId ?? w.id, name: w.name, description: w.description ?? '', role: w.role, members: members.map(({ nip, name, role }) => ({ nip, name, role })), projects: projects.map(projectShape) };
  }
  async function workspace(req, res, db, nip, id) {
    const privileged = await isPrivileged(nip);
    const w = await db.getWorkspace({ workspaceId: id, nip, all: privileged });
    if (!w) { res.status(404).json({ error: 'Not found.' }); return null; }
    // Department 0700 acts as owner of any workspace, so every owner-only action is open to them.
    return privileged ? { ...w, role: 'owner', privileged: true } : w;
  }
  async function handle(res, fn, getStage) {
    try { await fn(); } catch (error) {
      if (error?.number === 2601 || error?.number === 2627) return res.status(409).json({ error: 'Conflict.' });
      logger.error?.('[pms] request failed', { path: res.req?.originalUrl, ...(getStage ? { stage: getStage() } : {}), code: error?.code, number: error?.number, message: error?.message, lineNumber: error?.lineNumber, state: error?.state });
      return res.status(503).json({ error: 'Service unavailable.' });
    }
  }

  app.use(express.json({ limit: '10kb' }));
  app.post('/api/auth/login', async (req, res) => {
    if (!allowLogin(req.ip)) return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi beberapa saat.' });
    const { nip, password, remember } = req.body || {};
    if (typeof nip !== 'string' || !/^\d{1,30}$/.test(nip) || typeof password !== 'string' || !/^\d{6}$/.test(password)) return res.status(401).json({ error: GENERIC_ERROR });
    try {
      const employee = await getEmployee(nip);
      if (!employee || employee.NIP !== nip || formatBirthDate(employee.BirthDate) !== password) return res.status(401).json({ error: GENERIC_ERROR });
      const maxAge = remember === true ? 7 * 24 * 60 * 60 * 1000 : undefined;
      res.cookie(COOKIE, createSignedSession(nip, secret, Date.now(), remember === true), { httpOnly: true, secure: cookieSecure(), sameSite: 'strict', path: '/', ...(maxAge ? { maxAge } : {}) });
      return res.json({ ok: true });
    } catch { return res.status(503).json({ error: 'Layanan login sementara tidak tersedia.' }); }
  });
  app.get('/api/auth/me', async (req, res) => {
    const nip = sessionNip(req);
    if (!nip) return res.status(401).json({ authenticated: false });
    try { const employee = await getEmployee(nip); return res.json({ authenticated: true, nip, name: employee?.Name?.trim() || '', canCreateWorkspace: canCreateWorkspace(employee) }); }
    catch { return res.status(503).json({ authenticated: false }); }
  });
  app.post('/api/auth/logout', (_req, res) => res.clearCookie(COOKIE, { httpOnly: true, secure: cookieSecure(), sameSite: 'strict', path: '/' }).json({ ok: true }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.get('/api/dashboard', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    return handle(res, async () => {
      const db = await getStore();
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const data = await db.getDashboard({ nip, today, all: await isPrivileged(nip) });
      res.json({
        workspaces: data.workspaces.map(w => ({ id: w.id, name: w.name, role: w.role, projectCount: Number(w.projectCount) || 0, memberCount: Number(w.memberCount) || 0, taskCount: Number(w.taskCount) || 0, doneCount: Number(w.doneCount) || 0, lateCount: Number(w.lateCount) || 0 })),
        upcoming: data.upcoming.map(t => { const dueDate = dayOf(t.dueDate); return { id: t.id, title: t.title, dueDate, status: taskStatusOf(t.status), projectId: t.projectId, projectName: t.projectName, workspaceId: t.workspaceId, workspaceName: t.workspaceName, late: dueDate < today }; }),
        activity: data.activity.map(a => ({ id: a.id, actorNip: a.actorNip, actorName: a.actorName || null, eventType: a.eventType, occurredAt: a.occurredAt, taskTitle: a.taskTitle, workspaceId: a.workspaceId, workspaceName: a.workspaceName })),
      });
    });
  });
  app.get('/api/my-members', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    return handle(res, async () => {
      const db = await getStore();
      const rows = await db.listMyMembers({ nip, all: await isPrivileged(nip) });
      res.json(rows.map(m => ({ workspaceId: m.workspaceId, workspaceName: m.workspaceName, nip: m.nip, name: m.name ? String(m.name).trim() : null, role: m.role === 'owner' ? 'owner' : 'member' })));
    });
  });
  app.get('/api/my-tasks', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    return handle(res, async () => {
      const db = await getStore();
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      // Department 0700 sees every task in every workspace; everyone else only sees the tasks they are PIC of.
      const privileged = await isPrivileged(nip);
      const rows = await db.listMyTasks({ nip, all: privileged, everywhere: privileged });
      res.json(rows.map(t => {
        const dueDate = dayOf(t.dueDate);
        const done = t.status === 'completed';
        return { id: t.id, title: t.title, status: taskStatusOf(t.status), priority: t.priority ?? 'medium', dueDate, late: !done && dueDate < today, isPic: t.picNip === nip, projectId: t.projectId, projectName: t.projectName, workspaceId: t.workspaceId, workspaceName: t.workspaceName };
      }));
    });
  });
  app.get('/api/my-projects', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    return handle(res, async () => {
      const db = await getStore();
      const rows = await db.listMyProjects({ nip, all: await isPrivileged(nip) });
      res.json(rows.map(p => ({ id: p.id, name: p.name, status: p.status, priority: p.priority ?? 'medium', planStartDate: p.planStartDate ? dayOf(p.planStartDate) : null, planEndDate: p.planEndDate ? dayOf(p.planEndDate) : null, taskCount: Number(p.taskCount) || 0, doneCount: Number(p.doneCount) || 0, workspaceId: p.workspaceId, workspaceName: p.workspaceName })));
    });
  });
  app.get('/api/workspaces', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    return handle(res, async () => { const db = await getStore(); const items = await db.listWorkspaces(nip, { all: await isPrivileged(nip) }); res.json(await Promise.all(items.map(w => workspaceShape(db, w)))); });
  });
  app.post('/api/workspaces', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const { name, description } = req.body || {};
    if (!validName(name) || !validDescription(description)) return res.status(400).json({ error: BAD_REQUEST });
    let stage = 'employee lookup';
    return handle(res, async () => {
      const employee = await getEmployee(nip);
      if (!employee) return res.status(404).json({ error: 'Not found.' });
      if (!canCreateWorkspace(employee)) return res.status(403).json({ error: 'Forbidden.' });
      stage = 'store initialization';
      const db = await getStore();
      stage = 'workspace insert';
      const created = await db.createWorkspace({ name: name.trim(), description: description ?? '', ownerNip: nip });
      stage = 'post-insert read/shape';
      const w = await db.getWorkspace({ workspaceId: created.workspaceId, nip });
      res.status(201).json(await workspaceShape(db, { ...created, ...w, ownerNip: nip }));
    }, () => stage);
  });
  app.get('/api/workspaces/:workspaceId', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId); if (!id) return res.status(404).json({ error: 'Not found.' });
    return handle(res, async () => { const db = await getStore(); const w = await workspace(req, res, db, nip, id); if (w) res.json(await workspaceShape(db, w)); });
  });
  // Rename a workspace: owner of the workspace in department 0700 only (same rule as managing members).
  app.patch('/api/workspaces/:workspaceId', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId); if (!id) return res.status(404).json({ error: 'Not found.' });
    const name = req.body?.name;
    if (!validName(name)) return res.status(400).json({ error: BAD_REQUEST });
    return handle(res, async () => {
      const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return;
      if (w.role !== 'owner' || !canCreateWorkspace(await getEmployee(nip))) return res.status(403).json({ error: 'Forbidden.' });
      const updated = await db.updateWorkspaceName({ workspaceId: id, name: name.trim(), actorNip: nip });
      return updated ? res.json({ id: updated.workspaceId, name: updated.name }) : res.status(404).json({ error: 'Not found.' });
    });
  });
  app.post('/api/workspaces/:workspaceId/members/:nip', (req, res) => {
    const actor = authenticated(req, res); if (!actor) return;
    const id = workspaceId(req.params.workspaceId), memberNip = req.body?.nip;
    if (!id) return res.status(404).json({ error: 'Not found.' });
    if (!validNip(memberNip) || !validNip(req.params.nip) || memberNip !== req.params.nip) return res.status(400).json({ error: BAD_REQUEST });
    return handle(res, async () => { const db = await getStore(), w = await workspace(req, res, db, actor, id); if (!w) return; if (w.role !== 'owner') return res.status(403).json({ error: 'Forbidden.' }); if (!await getEmployee(memberNip)) return res.status(404).json({ error: 'Not found.' }); if (!canCreateWorkspace(await getEmployee(actor))) return res.status(403).json({ error: 'Forbidden.' }); const member = await db.addMember({ workspaceId: id, nip: memberNip, role: 'member', actorNip: actor }); res.status(201).json({ nip: member.nip, role: member.role }); });
  });
  app.delete('/api/workspaces/:workspaceId/members/:nip', (req, res) => {
    const actor = authenticated(req, res); if (!actor) return;
    const id = workspaceId(req.params.workspaceId), memberNip = req.params.nip;
    if (!id) return res.status(404).json({ error: 'Not found.' });
    if (!validNip(memberNip)) return res.status(400).json({ error: BAD_REQUEST });
    return handle(res, async () => { const db = await getStore(), w = await workspace(req, res, db, actor, id); if (!w) return; if (w.role !== 'owner') return res.status(403).json({ error: 'Forbidden.' }); if (!canCreateWorkspace(await getEmployee(actor))) return res.status(403).json({ error: 'Forbidden.' }); const removed = await db.removeMember({ workspaceId: id, nip: memberNip, actorNip: actor }); if (!removed) return res.status(409).json({ error: 'Conflict.' }); res.json({ ok: true }); });
  });
  app.get('/api/workspaces/:workspaceId/projects/:projectId/member-candidates', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId), projectId = workspaceId(req.params.projectId), term = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!id || !projectId) return res.status(404).json({ error: 'Not found.' });
    if (term.length > 100) return res.status(400).json({ error: BAD_REQUEST });
    return handle(res, async () => {
      const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return;
      if (w.role !== 'owner') return res.status(403).json({ error: 'Forbidden.' });
      if (term.length < 2) return res.json([]);
      if (!canCreateWorkspace(await getEmployee(nip))) return res.status(403).json({ error: 'Forbidden.' }); res.json(await db.searchProjectMemberCandidates({ workspaceId: id, projectId, term, limit: 20 }));
    });
  });
  app.get('/api/workspaces/:workspaceId/member-candidates', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId), projectId = req.query.projectId ? workspaceId(req.query.projectId) : null, term = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!id || req.query.projectId && !projectId) return res.status(404).json({ error: 'Not found.' });
    if (term.length > 100) return res.status(400).json({ error: BAD_REQUEST });
    return handle(res, async () => {
      const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return;
      if (w.role !== 'owner') return res.status(403).json({ error: 'Forbidden.' });
      if (term.length < 2) return res.json([]);
      if (!canCreateWorkspace(await getEmployee(nip))) return res.status(403).json({ error: 'Forbidden.' }); res.json(await db.searchProjectMemberCandidates({ workspaceId: id, projectId, term, limit: 20 }));
    });
  });
  app.get('/api/workspaces/:workspaceId/projects/:projectId/members', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId), projectId = workspaceId(req.params.projectId);
    if (!id || !projectId) return res.status(404).json({ error: 'Not found.' });
    return handle(res, async () => {
      // Any workspace member can read a project's team; only the owner can change it.
      const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return;
      const members = await db.listProjectMembers({ workspaceId: id, projectId });
      if (!members) return res.status(404).json({ error: 'Not found.' });
      res.json(members);
    });
  });
  app.post('/api/workspaces/:workspaceId/projects/:projectId/members', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId), projectId = workspaceId(req.params.projectId), memberNips = req.body?.memberNips;
    if (!id || !projectId) return res.status(404).json({ error: 'Not found.' });
    if (!Array.isArray(memberNips) || memberNips.length > 100 || memberNips.some(memberNip => !validNip(memberNip))) return res.status(400).json({ error: BAD_REQUEST });
    return handle(res, async () => {
      const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return;
      if (w.role !== 'owner') return res.status(403).json({ error: 'Forbidden.' });
      for (const memberNip of new Set(memberNips)) if (!await getEmployee(memberNip)) return res.status(404).json({ error: 'Not found.' });
      if (!canCreateWorkspace(await getEmployee(nip))) return res.status(403).json({ error: 'Forbidden.' }); const members = await db.addProjectMembers({ workspaceId: id, projectId, memberNips: memberNips.filter(memberNip => memberNip !== nip), actorNip: nip });
      if (!members) return res.status(404).json({ error: 'Not found.' });
      res.json(members);
    });
  });
  app.get('/api/workspaces/:workspaceId/projects', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId); if (!id) return res.status(404).json({ error: 'Not found.' });
    return handle(res, async () => { const db = await getStore(), w = await workspace(req, res, db, nip, id); if (w) res.json((await db.listProjects({ workspaceId: id })).map(projectShape)); });
  });
  app.get('/api/workspaces/:workspaceId/projects/:projectId/tasks', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId), projectId = workspaceId(req.params.projectId);
    if (!id || !projectId) return res.status(404).json({ error: 'Not found.' });
    return handle(res, async () => { const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return; const tasks = await db.listProjectTasks({ workspaceId: id, projectId }); if (!tasks) return res.status(404).json({ error: 'Not found.' });       // Every member can see all tasks (Gantt). Only the owner and the PIC can change a task; the client shows the PIC's own list.
      res.json(tasks.map(taskShape)); });
  });
  app.post('/api/workspaces/:workspaceId/projects/:projectId/tasks', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId), projectId = workspaceId(req.params.projectId), { title, description, planStartDate, planEndDate, picNip, priority } = req.body || {};
    if (!id || !projectId) return res.status(404).json({ error: 'Not found.' });
    if (!validTaskTitle(title) || !validTaskDescription(description) || !validDate(planStartDate) || !validDate(planEndDate) || planEndDate < planStartDate || !validPic(picNip) || !validPriority(priority)) return res.status(400).json({ error: BAD_REQUEST });
    return handle(res, async () => { const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return; if (w.role !== 'owner') return res.status(403).json({ error: 'Forbidden.' }); if (!canCreateWorkspace(await getEmployee(nip))) return res.status(403).json({ error: 'Forbidden.' }); const task = (picOf(picNip) && !(await getEmployee(picNip))) ? null : await db.createProjectTask({ workspaceId: id, projectId, title: title.trim(), description: description ?? '', planStartDate, planEndDate, picNip: picOf(picNip), priority: priority ?? 'medium', actorNip: nip }); if (!task) return res.status(404).json({ error: 'Not found.' }); res.status(201).json(taskShape(task)); });
  });
  app.patch('/api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId), projectId = workspaceId(req.params.projectId), taskId = workspaceId(req.params.taskId), body = req.body || {};
    if (!id || !projectId || !taskId) return res.status(404).json({ error: 'Not found.' });
    return handle(res, async () => {
      const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return;
      if ('title' in body || 'description' in body || 'planStartDate' in body || 'planEndDate' in body) {
        if (w.role !== 'owner') return res.status(403).json({ error: 'Forbidden.' });
        // Editing task details, including the plan range, is limited to department 0700.
        if (!canCreateWorkspace(await getEmployee(nip))) return res.status(403).json({ error: 'Forbidden.' });
        const { title, description, planStartDate, planEndDate, picNip, priority } = body;
        if (!validTaskTitle(title) || !validTaskDescription(description) || !validDate(planStartDate) || !validDate(planEndDate) || planEndDate < planStartDate || !validPic(picNip) || !validPriority(priority)) return res.status(400).json({ error: BAD_REQUEST });
        const task = (picOf(picNip) && !(await getEmployee(picNip))) ? null : await db.updateProjectTask({ workspaceId: id, projectId, taskId, title: title.trim(), description: description ?? '', planStartDate, planEndDate, picNip: picOf(picNip), keepPic: !('picNip' in body), priority: priority ?? null, actorNip: nip });
        return task ? res.json(taskShape(task)) : res.status(404).json({ error: 'Not found.' });
      }
      const status = body.status;
      const actualStartDate = body.actualStartDate ?? null;
      const actualEndDate = body.actualEndDate ?? null;
      // Only a finished task carries its actual dates, and finishing requires both (start not after end).
      const finishing = status === 'done';
      // A reason is free text (max 500 characters); blank counts as missing.
      const reasonOf = value => (value === undefined || value === null ? null : typeof value === 'string' && value.trim().length <= 500 ? value.trim() || null : false);
      const startReason = reasonOf(body.actualStartReason), endReason = reasonOf(body.actualEndReason);
      if (!['done', 'in_progress', 'planning'].includes(status)
        || (finishing && (!validDate(actualStartDate) || !validDate(actualEndDate) || actualEndDate < actualStartDate))
        || (!finishing && (actualStartDate !== null || actualEndDate !== null || startReason || endReason))
        || startReason === false || endReason === false) return res.status(400).json({ error: BAD_REQUEST });
      // Other members can only change the status of a task they are PIC of; finishing also needs the plan dates to judge deviations.
      let target = null;
      if (w.role !== 'owner' || finishing) {
        const projectTasks = await db.listProjectTasks({ workspaceId: id, projectId });
        target = (projectTasks || []).find(item => Number(item.taskId) === taskId) || null;
      }
      if (w.role !== 'owner' && (!target || target.picNip !== nip)) return res.status(403).json({ error: 'Forbidden.' });
      let storedStartReason = null, storedEndReason = null;
      if (finishing && target) {
        const day = value => (value instanceof Date ? value.toISOString() : String(value)).slice(0, 10);
        const early = actualStartDate < day(target.planStartDate), late = actualEndDate > day(target.planEndDate);
        if (early && !startReason) return res.status(400).json({ error: 'Alasan wajib diisi karena task dimulai sebelum rencana.' });
        if (late && !endReason) return res.status(400).json({ error: 'Alasan wajib diisi karena task selesai melewati rencana.' });
        // Reasons are kept only for the deviation they explain.
        storedStartReason = early ? startReason : null;
        storedEndReason = late ? endReason : null;
      }
      // A task is only finished with proof: at least one evidence file must already be attached.
      if (finishing && !(await db.listTaskEvidence({ taskId })).length) return res.status(400).json({ error: 'Evidence wajib diunggah sebelum task ditandai selesai.' });
      const task = await db.updateTaskCompletion({ workspaceId: id, projectId, taskId, actorNip: nip, status, actualStartDate, actualEndDate, actualStartReason: storedStartReason, actualEndReason: storedEndReason });
      return task ? res.json(taskShape(task)) : res.status(404).json({ error: 'Not found.' });
    });
  });
  app.delete('/api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId), projectId = workspaceId(req.params.projectId), taskId = workspaceId(req.params.taskId);
    if (!id || !projectId || !taskId) return res.status(404).json({ error: 'Not found.' });
    return handle(res, async () => { const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return; if (w.role !== 'owner') return res.status(403).json({ error: 'Forbidden.' }); const deleted = await db.deleteProjectTask({ workspaceId: id, projectId, taskId, actorNip: nip }); if (!deleted) return res.status(404).json({ error: 'Not found.' }); res.json({ ok: true }); });
  });
  app.patch('/api/workspaces/:workspaceId/projects/:projectId/status', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId), projectId = workspaceId(req.params.projectId);
    if (!id || !projectId) return res.status(404).json({ error: 'Not found.' });
    const status = req.body?.status;
    if (!PROJECT_STATUSES.includes(status)) return res.status(400).json({ error: BAD_REQUEST });
    return handle(res, async () => {
      const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return;
      if (w.role !== 'owner') return res.status(403).json({ error: 'Forbidden.' });
      const project = await db.updateProjectStatus({ workspaceId: id, projectId, status, actorNip: nip });
      return project ? res.json({ id: project.projectId, status: project.status }) : res.status(404).json({ error: 'Not found.' });
    });
  });
  // ---- Task evidence: JPG, PNG, WebP or PDF up to 5 MB, at most 5 per task. Files live on disk, metadata in the database. ----
  const EVIDENCE_PATH = '/api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId/evidence';
  const requireSession = (req, res, next) => { if (authenticated(req, res)) next(); };
  const evidenceFile = (taskId, storedName) => path.join(uploadDir, String(taskId), storedName);
  // Resolves ids, workspace access and the task. With manage, the caller must also be an owner or the PIC (who may finish the task).
  async function evidenceTask(req, res, nip, { manage }) {
    const id = workspaceId(req.params.workspaceId), projectId = workspaceId(req.params.projectId), taskId = workspaceId(req.params.taskId);
    if (!id || !projectId || !taskId) { res.status(404).json({ error: 'Not found.' }); return null; }
    const db = await getStore();
    const w = await workspace(req, res, db, nip, id); if (!w) return null;
    const task = await db.getTaskBasics({ workspaceId: id, projectId, taskId });
    if (!task) { res.status(404).json({ error: 'Not found.' }); return null; }
    if (manage && w.role !== 'owner' && task.picNip !== nip) { res.status(403).json({ error: 'Forbidden.' }); return null; }
    return { db, id, projectId, taskId, task };
  }
  app.get(EVIDENCE_PATH, (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    return handle(res, async () => {
      const ctx = await evidenceTask(req, res, nip, { manage: false }); if (!ctx) return;
      res.json((await ctx.db.listTaskEvidence({ taskId: ctx.taskId })).map(evidenceShape));
    });
  });
  // The session is checked before the body is read so anonymous requests cannot make the server buffer 5 MB.
  app.post(EVIDENCE_PATH, requireSession, express.raw({ type: () => true, limit: MAX_BYTES }), (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const body = req.body;
    if (!Buffer.isBuffer(body) || !body.length) return res.status(400).json({ error: 'File kosong.' });
    const kind = detectType(body);
    if (!kind) return res.status(400).json({ error: 'Jenis file tidak didukung. Gunakan JPG, PNG, WebP, atau PDF.' });
    return handle(res, async () => {
      const ctx = await evidenceTask(req, res, nip, { manage: true }); if (!ctx) return;
      if (taskStatusOf(ctx.task.status) === 'done') return res.status(409).json({ error: 'Task sudah selesai. Buka kembali task untuk mengubah evidence.' });
      if ((await ctx.db.listTaskEvidence({ taskId: ctx.taskId })).length >= MAX_FILES) return res.status(409).json({ error: `Maksimal ${MAX_FILES} file evidence per task.` });
      const storedName = storedNameFor(kind.ext), file = evidenceFile(ctx.taskId, storedName);
      await fsp.mkdir(path.dirname(file), { recursive: true });
      await fsp.writeFile(file, body, { flag: 'wx' });
      let row;
      try {
        row = await ctx.db.addTaskEvidence({ workspaceId: ctx.id, projectId: ctx.projectId, taskId: ctx.taskId, originalName: cleanName(req.headers['x-file-name']), storedName, contentType: kind.type, sizeBytes: body.length, uploadedBy: nip, maxFiles: MAX_FILES });
      } catch (error) { await fsp.unlink(file).catch(() => {}); throw error; }
      if (!row) { await fsp.unlink(file).catch(() => {}); return res.status(409).json({ error: `Maksimal ${MAX_FILES} file evidence per task.` }); }
      res.status(201).json(evidenceShape(row));
    });
  });
  app.delete(`${EVIDENCE_PATH}/:evidenceId`, (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const evidenceId = workspaceId(req.params.evidenceId); if (!evidenceId) return res.status(404).json({ error: 'Not found.' });
    return handle(res, async () => {
      const ctx = await evidenceTask(req, res, nip, { manage: true }); if (!ctx) return;
      // A finished task keeps its proof; reopen it first to change the files.
      if (taskStatusOf(ctx.task.status) === 'done') return res.status(409).json({ error: 'Task sudah selesai. Buka kembali task untuk mengubah evidence.' });
      const removed = await ctx.db.deleteTaskEvidence({ taskId: ctx.taskId, evidenceId });
      if (!removed) return res.status(404).json({ error: 'Not found.' });
      if (validStoredName(removed.storedName)) await fsp.unlink(evidenceFile(ctx.taskId, removed.storedName)).catch(() => {});
      res.json({ ok: true });
    });
  });
  app.get(`${EVIDENCE_PATH}/:evidenceId/file`, (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const evidenceId = workspaceId(req.params.evidenceId); if (!evidenceId) return res.status(404).json({ error: 'Not found.' });
    return handle(res, async () => {
      const ctx = await evidenceTask(req, res, nip, { manage: false }); if (!ctx) return;
      const row = await ctx.db.getTaskEvidence({ taskId: ctx.taskId, evidenceId });
      if (!row || !validStoredName(row.storedName)) return res.status(404).json({ error: 'Not found.' });
      // Served with the type detected at upload, never sniffed. Images also get a locked-down CSP.
      const headers = { 'Content-Type': row.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600', 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(row.name)}`, ...(row.type.startsWith('image/') ? { 'Content-Security-Policy': "default-src 'none'; sandbox" } : {}) };
      res.sendFile(evidenceFile(ctx.taskId, row.storedName), { headers, dotfiles: 'deny' }, error => { if (error && !res.headersSent) res.status(404).json({ error: 'Not found.' }); });
    });
  });
  app.get('/api/workspaces/:workspaceId/activity', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId);
    if (!id) return res.status(404).json({ error: 'Not found.' });
    return handle(res, async () => {
      const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return;
      const rows = await db.listWorkspaceActivity({ workspaceId: id });
      const parse = value => { if (!value) return null; try { return JSON.parse(value); } catch { return null; } };
      res.json(rows.map(row => ({ id: row.id, projectId: row.projectId ?? null, projectName: row.projectName ? String(row.projectName).trim() : null, actorNip: row.actorNip, actorName: row.actorName ? String(row.actorName).trim() : null, eventType: row.eventType, before: parse(row.beforeJson), after: parse(row.afterJson), occurredAt: row.occurredAt })));
    });
  });
  app.post('/api/workspaces/:workspaceId/projects', (req, res) => {
    const nip = authenticated(req, res); if (!nip) return;
    const id = workspaceId(req.params.workspaceId); if (!id) return res.status(404).json({ error: 'Not found.' });
    const { name, description, priority, planStartDate, planEndDate, memberNips = [] } = req.body || {}; if (!validName(name) || !validDescription(description) || !['low', 'medium', 'high'].includes(priority) || !validDate(planStartDate) || !validDate(planEndDate) || planEndDate < planStartDate || !Array.isArray(memberNips) || memberNips.length > 100 || memberNips.some(memberNip => !validNip(memberNip))) return res.status(400).json({ error: BAD_REQUEST });
    return handle(res, async () => { const db = await getStore(), w = await workspace(req, res, db, nip, id); if (!w) return; if (w.role !== 'owner') return res.status(403).json({ error: 'Forbidden.' }); for (const memberNip of memberNips) if (!await getEmployee(memberNip)) return res.status(404).json({ error: 'Not found.' }); const project = await db.createProject({ workspaceId: id, name: name.trim(), description: description ?? '', ownerNip: nip, memberNips: memberNips.filter(memberNip => memberNip !== nip), priority, planStartDate, planEndDate, allowNonMember: Boolean(w.privileged) }); res.status(201).json(projectShape(project)); });
  });

  app.use((err, _req, res, _next) => res.status(err?.type === 'entity.too.large' ? 413 : 400).json({ error: 'Permintaan tidak valid.' }));
  if (process.env.NODE_ENV === 'production') { app.use(express.static(path.join(__dirname, '..', 'dist'))); app.get('/{*splat}', (_req, res) => res.sendFile(path.join(__dirname, '..', 'dist', 'index.html'))); }
  return app;
}

if (require.main === module) { const app = createApp(); app.listen(Number(process.env.PORT || 3000), () => console.log(`PMS server listening on ${process.env.PORT || 3000}`)); }
module.exports = { createApp };
