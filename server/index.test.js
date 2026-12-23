const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
// Evidence uploads land in a throwaway folder (createApp reads UPLOAD_DIR when it starts).
const UPLOAD_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'pms-evidence-'));
process.env.UPLOAD_DIR = UPLOAD_ROOT;
test.after(() => fs.rmSync(UPLOAD_ROOT, { recursive: true, force: true }));
const { createApp } = require('./index.js');
const { createSignedSession } = require('./auth.js');
const SECRET = 'test-secret-that-is-long-enough-for-hmac';
const signedCookie = nip => `pms_session=${createSignedSession(nip, SECRET)}`;
// Smallest bytes the server accepts as a PNG (it checks the signature, not the whole image).
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const uploadEvidence = (url, base, taskId, nip, { body = PNG, name = 'bukti.png', type = 'image/png' } = {}) => fetch(`${url}${base}/${taskId}/evidence`, { method: 'POST', headers: { cookie: signedCookie(nip), 'content-type': type, 'x-file-name': encodeURIComponent(name) }, body });

function memoryStore() {
  const workspaces = [];
  const projects = [];
  const members = new Map();
  const tasks = [];
  const activities = [];
  const evidence = [];
  return {
    workspaces, projects, members, tasks, activities, evidence,
    async listTaskEvidence({ taskId }) { return evidence.filter(row => row.taskId === taskId); },
    async getTaskBasics({ workspaceId, projectId, taskId }) { if (!projects.some(p => p.workspaceId === workspaceId && p.projectId === projectId)) return null; const task = tasks.find(t => t.taskId === taskId && t.projectId === projectId); return task ? { taskId, status: task.status === 'done' ? 'completed' : task.status, picNip: task.picNip ?? null } : null; },
    async addTaskEvidence({ taskId, originalName, storedName, contentType, sizeBytes, uploadedBy, maxFiles }) { if (evidence.filter(row => row.taskId === taskId).length >= maxFiles) return null; const row = { id: evidence.length + 1, taskId, name: originalName, storedName, type: contentType, size: sizeBytes, uploadedBy, uploadedAt: new Date() }; evidence.push(row); return row; },
    async getTaskEvidence({ taskId, evidenceId }) { return evidence.find(row => row.id === evidenceId && row.taskId === taskId) || null; },
    async deleteTaskEvidence({ taskId, evidenceId }) { const index = evidence.findIndex(row => row.id === evidenceId && row.taskId === taskId); return index < 0 ? null : evidence.splice(index, 1)[0]; },
    async listWorkspaces(nip, { all = false } = {}) { if (all) return workspaces.map(w => ({ ...w, role: 'owner' })); return workspaces.filter(w => members.get(w.workspaceId)?.has(nip)).map(w => ({ ...w, role: members.get(w.workspaceId).get(nip) })); },
    async createWorkspace({ name, description, ownerNip }) { const w = { workspaceId: workspaces.length + 1, name, description }; workspaces.push(w); members.set(w.workspaceId, new Map([[ownerNip, 'owner']])); return w; },
    async getWorkspaceMembers({ workspaceId }) { return [...(members.get(workspaceId) || [])].map(([nip, role]) => ({ nip, role })); },
    async getWorkspace({ workspaceId, nip, all = false }) { const w = workspaces.find(x => x.workspaceId === workspaceId), role = members.get(workspaceId)?.get(nip); if (all) return w ? { ...w, role: 'owner' } : null; return w && role ? { ...w, role } : null; },
    async updateWorkspaceName({ workspaceId, name }) { const w = workspaces.find(x => x.workspaceId === workspaceId); if (!w) return null; w.name = name; return { workspaceId, name }; },
    async addMember({ workspaceId, nip, role }) { if (members.get(workspaceId).has(nip)) { const e = Error(); e.number = 2627; throw e; } members.get(workspaceId).set(nip, role); return { nip, role }; },
    async removeMember({ workspaceId, nip }) { if (members.get(workspaceId).get(nip) === 'owner' && [...members.get(workspaceId).values()].filter(x => x === 'owner').length === 1) return false; return members.get(workspaceId).delete(nip); },
    async createProject({ workspaceId, name, description, ownerNip, memberNips = [], priority, planStartDate, planEndDate }) { if (projects.some(p => p.workspaceId === workspaceId && p.name === name)) { const e = Error(); e.number = 2627; throw e; } for (const memberNip of memberNips) { if (members.get(workspaceId).has(memberNip)) { const e = Error(); e.number = 2627; throw e; } members.get(workspaceId).set(memberNip, 'member'); } const p = { projectId: projects.length + 1, workspaceId, name, description, ownerNip, priority, planStartDate, planEndDate, status: 'planning' }; projects.push(p); return p; },
    async listProjects({ workspaceId }) { return projects.filter(p => p.workspaceId === workspaceId); },
    async listProjectTasks({ workspaceId, projectId }) { return projects.some(p => p.workspaceId === workspaceId && p.projectId === projectId) ? tasks.filter(t => t.projectId === projectId).map(t => ({ ...t, activities: activities.filter(a => a.taskId === t.taskId) })) : null; },
    async createProjectTask({ workspaceId, projectId, title, description, planStartDate, planEndDate, picNip = null }) { if (!projects.some(p => p.workspaceId === workspaceId && p.projectId === projectId)) return null; const task = { taskId: tasks.length + 1, projectId, title, description, status: 'planning', planStartDate, planEndDate, actualEndDate: null, picNip }; tasks.push(task); return task; },
    async updateProjectTask({ workspaceId, projectId, taskId, ...values }) { if (!projects.some(p => p.workspaceId === workspaceId && p.projectId === projectId)) return null; const task = tasks.find(t => t.taskId === taskId && t.projectId === projectId); if (!task) return null; Object.assign(task, values); return task; },
    async deleteProjectTask({ workspaceId, projectId, taskId }) { if (!projects.some(p => p.workspaceId === workspaceId && p.projectId === projectId)) return false; const index = tasks.findIndex(t => t.taskId === taskId && t.projectId === projectId); if (index < 0) return false; tasks.splice(index, 1); return true; },
    async updateTaskCompletion({ workspaceId, projectId, taskId, actorNip, status, actualStartDate = null, actualEndDate, actualStartReason = null, actualEndReason = null }) { if (!projects.some(p => p.workspaceId === workspaceId && p.projectId === projectId)) return null; const task = tasks.find(t => t.taskId === taskId && t.projectId === projectId); if (!task) return null; const before = { status: task.status, actualStartDate: task.actualStartDate ?? null, actualEndDate: task.actualEndDate }; if (before.status !== status || before.actualStartDate !== actualStartDate || before.actualEndDate !== actualEndDate) activities.push({ taskId, actorNip, eventType: 'completion_updated', beforeJson: JSON.stringify(before), afterJson: JSON.stringify({ status, actualStartDate, actualEndDate }) }); Object.assign(task, { status, actualStartDate, actualEndDate, actualStartReason, actualEndReason }); return task; }
  };
}

async function withServer(app, run) {
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test('rejects invalid login with one generic message', async () => {
  const app = createApp({ secret: 'test-secret-that-is-long-enough-for-hmac', queryEmployee: async () => null });
  await withServer(app, async url => {
    const response = await fetch(`${url}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nip: '123', password: '010101' }) });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'NIP atau kata sandi tidak sesuai.' });
  });
});

test('sets cookie only after matching HRIS birth date', async () => {
  const app = createApp({ secret: 'test-secret-that-is-long-enough-for-hmac', queryEmployee: async nip => nip === '00123' ? { NIP: nip, Name: 'Dewi Anggraini', BirthDate: new Date('2001-02-03T00:00:00Z') } : null });
  await withServer(app, async url => {
    const response = await fetch(`${url}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nip: '00123', password: '030201' }) });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('set-cookie'), /HttpOnly/);
    assert.deepEqual(await response.json(), { ok: true });
  });
});

test('session exposes workspace-creation permission only for authorized departments', async () => {
  const app = createApp({ secret: SECRET, queryEmployee: async nip => ({ NIP: nip, Name: 'Employee', DepartID: nip === '0800' ? '0800 ' : nip, BirthDate: new Date('2001-02-03T00:00:00Z') }) });
  await withServer(app, async url => {
    for (const [nip, expected] of [['0800', false], ['0700', true], ['0900', false]]) {
      const login = await fetch(`${url}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nip, password: '030201' }) });
      const cookie = login.headers.get('set-cookie').split(';')[0];
      const response = await fetch(`${url}/api/auth/me`, { headers: { cookie } });
      assert.deepEqual(await response.json(), { authenticated: true, nip, name: 'Employee', canCreateWorkspace: expected });
    }
  });
});

test('workspace creation logs the failing stage without exposing details to the client', async () => {
  const errors = [];
  const app = createApp({ secret: SECRET, logger: { error: (...args) => errors.push(args) }, pmsStore: { async createWorkspace() { throw Object.assign(new Error('workspace_id must be supplied'), { number: 515 }); } }, queryEmployee: async nip => ({ NIP: nip, DepartID: '0700' }) });
  await withServer(app, async url => {
    const response = await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Team' }) });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'Service unavailable.' });
    assert.equal(errors[0][1].message, 'workspace_id must be supplied');
    assert.equal(errors[0][1].stage, 'workspace insert');
    assert.doesNotMatch(JSON.stringify(errors[0][1]), /Team|123/);
  });
});

test('workspace insert does not fail when SQL result has no recordset', async () => {
  const app = createApp({ secret: SECRET, pmsStore: {
    async createWorkspace() { return { workspaceId: 17, name: 'Team' }; },
    async getWorkspace() { return { workspaceId: 17, name: 'Team', role: 'owner' }; },
    async listProjects() { return []; },
    async getWorkspaceMembers() { return [{ nip: '123', role: 'owner' }]; }
  }, queryEmployee: async nip => ({ NIP: nip, DepartID: '0700' }) });
  await withServer(app, async url => {
    const response = await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Team' }) });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).id, 17);
  });
});

test('only department 0700 may create workspaces', async () => {
  const store = memoryStore();
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: nip }) });
  await withServer(app, async url => {
    for (const nip of ['0900', '0800', '0700']) {
      const response = await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie(nip), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Team' }) });
      assert.equal(response.status, nip === '0700' ? 201 : 403);
    }
    assert.equal(store.workspaces.length, 1);
  });
});

test('limits repeated login attempts from the same client', async () => {
  const app = createApp({ secret: 'test-secret-that-is-long-enough-for-hmac', queryEmployee: async () => null });
  await withServer(app, async url => {
    let response;
    for (let i = 0; i < 5; i++) response = await fetch(`${url}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nip: '123', password: '010101' }) });
    response = await fetch(`${url}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nip: '123', password: '010101' }) });
    assert.equal(response.status, 429);
  });
});

test('serves the SPA entry point for direct workspace navigation in production', async () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const app = createApp({ secret: 'test-secret-that-is-long-enough-for-hmac', queryEmployee: async () => null });
    await withServer(app, async url => {
      const response = await fetch(`${url}/workspace`);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /text\/html/);
      assert.match(await response.text(), /<div id="root"><\/div>/);
    });
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

test('creates workspace with owner membership and scopes listing to signed session', async () => {
  const store = memoryStore();
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: nip === 'other' ? '0200' : '0700' }) });
  await withServer(app, async url => {
    const response = await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('00123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: '  Team  ', description: 'D', ownerNip: '999' }) });
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { id: 1, name: 'Team', description: 'D', role: 'owner', members: [{ nip: '00123', role: 'owner' }], projects: [] });
    const listed = await fetch(`${url}/api/workspaces`, { headers: { cookie: signedCookie('other') } });
    assert.deepEqual(await listed.json(), []);
  });
});

test('rejects unauthenticated workspace API and ignores forged actor NIP', async () => {
  const store = memoryStore();
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: '0700' }) });
  await withServer(app, async url => {
    assert.equal((await fetch(`${url}/api/workspaces`)).status, 401);
    await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'A', actorNip: '456' }) });
    assert.equal(store.members.get(1).has('123'), true);
    assert.equal(store.members.get(1).has('456'), false);
  });
});

test('requires member route NIP to match body NIP', async () => {
  const store = memoryStore();
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: '0700' }) });
  await withServer(app, async url => {
    const created = await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Team' }) });
    assert.equal(created.status, 201);
    const response = await fetch(`${url}/api/workspaces/1/members/456`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ nip: '789' }) });
    assert.equal(response.status, 400);
    assert.equal(store.members.get(1).has('789'), false);
  });
});

test('requires member listing method instead of returning a fabricated incomplete list', async () => {
  const store = memoryStore(); delete store.getWorkspaceMembers;
  store.getWorkspaceMembers = undefined;
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: '0700' }) });
  await withServer(app, async url => {
    await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Team' }) });
    const response = await fetch(`${url}/api/workspaces/1`, { headers: { cookie: signedCookie('123') } });
    assert.equal(response.status, 503);
  });
});

test('member can read workspace and projects but cannot mutate membership or projects', async () => {
  const store = memoryStore();
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: nip === '456' ? '0200' : '0700' }) });
  await withServer(app, async url => {
    await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Team' }) });
    store.members.get(1).set('456', 'member');
    const read = await fetch(`${url}/api/workspaces/1`, { headers: { cookie: signedCookie('456') } });
    assert.equal(read.status, 200);
    assert.equal((await read.json()).members.length, 2);
    for (const [path, method, body] of [
      ['/api/workspaces/1/members/789', 'POST', { nip: '789' }],
      ['/api/workspaces/1/members/123', 'DELETE'],
      ['/api/workspaces/1/projects', 'POST', { name: 'Project', priority: 'medium', planStartDate: '2026-12-01', planEndDate: '2026-12-31' }]
    ]) {
      const response = await fetch(`${url}${path}`, { method, headers: { cookie: signedCookie('456'), ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      assert.equal(response.status, 403);
    }
  });
});

test('owner adds and removes members, cannot remove last owner, and creates projects', async () => {
  const store = memoryStore();
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => nip === '999' ? null : ({ NIP: nip, DepartID: '0700', secret: 'hidden' }) });
  await withServer(app, async url => {
    await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Team' }) });
    assert.equal((await fetch(`${url}/api/workspaces/1/members/999`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ nip: '999' }) })).status, 404);
    assert.equal((await fetch(`${url}/api/workspaces/1/members/123`, { method: 'DELETE', headers: { cookie: signedCookie('123') } })).status, 409);
    assert.deepEqual(await (await fetch(`${url}/api/workspaces/1/members/456`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ nip: '456' }) })).json(), { nip: '456', role: 'member' });
    const created = await fetch(`${url}/api/workspaces/1/projects`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: '  P  ', priority: 'medium', planStartDate: '2026-12-01', planEndDate: '2026-12-31' }) });
    assert.equal(created.status, 201);
    assert.deepEqual(await created.json(), { id: 1, workspaceId: 1, name: 'P', description: '', ownerNip: '123', status: 'planning' });
    assert.equal((await fetch(`${url}/api/workspaces/1/members/456`, { method: 'DELETE', headers: { cookie: signedCookie('123') } })).status, 200);
  });
});

test('project member candidate search requires owner and a two-character query', async () => {
  const store = memoryStore();
  let searches = 0;
  store.searchProjectMemberCandidates = async ({ workspaceId, projectId, term, limit }) => { searches++; return [{ nip: '456', name: `${term} Example` }]; };
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, Name: 'Employee', DepartID: nip === '789' ? '0200' : '0700' }) });
  await withServer(app, async url => {
    assert.equal((await fetch(`${url}/api/workspaces/1/projects/1/member-candidates?q=An`)).status, 401);
    await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Team' }) });
    await fetch(`${url}/api/workspaces/1/projects`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Project', priority: 'medium', planStartDate: '2026-12-01', planEndDate: '2026-12-31' }) });
    assert.equal((await fetch(`${url}/api/workspaces/1/projects/1/member-candidates?q=A`, { headers: { cookie: signedCookie('123') } })).status, 200);
    assert.deepEqual(await (await fetch(`${url}/api/workspaces/1/projects/1/member-candidates?q=A`, { headers: { cookie: signedCookie('123') } })).json(), []);
    assert.equal(searches, 0);
    const response = await fetch(`${url}/api/workspaces/1/projects/1/member-candidates?q=An`, { headers: { cookie: signedCookie('123') } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [{ nip: '456', name: 'An Example' }]);
    assert.equal(searches, 1);
    store.members.get(1).set('789', 'member');
    const denied = await fetch(`${url}/api/workspaces/1/projects/1/member-candidates?q=An`, { headers: { cookie: signedCookie('789') } });
    assert.equal(denied.status, 403);
    assert.equal(searches, 1);
  });
});

test('owner can add project members and search filters existing members', async () => {
  const store = memoryStore();
  const projectMembers = new Map();
  store.listProjectMembers = async ({ projectId }) => projectMembers.get(projectId) || [];
  store.addProjectMembers = async ({ workspaceId, projectId, memberNips }) => {
    if (!store.projects.some(project => project.projectId === projectId && project.workspaceId === workspaceId)) return null;
    const current = projectMembers.get(projectId) || [];
    for (const nip of new Set(memberNips)) if (!current.some(member => member.nip === nip)) current.push({ nip, name: `Employee ${nip}` });
    projectMembers.set(projectId, current);
    return current;
  };
  store.searchProjectMemberCandidates = async ({ projectId }) => [{ nip: '456', name: 'A' }, { nip: '789', name: 'B' }].filter(member => !projectMembers.get(projectId)?.some(existing => existing.nip === member.nip));
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, Name: `Employee ${nip}`, DepartID: '0700' }) });
  await withServer(app, async url => {
    await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Team' }) });
    await fetch(`${url}/api/workspaces/1/projects`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Project', priority: 'medium', planStartDate: '2026-12-01', planEndDate: '2026-12-31' }) });
    const invalid = await fetch(`${url}/api/workspaces/1/projects/999/members`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ memberNips: ['456'] }) });
    assert.equal(invalid.status, 404);
    const added = await fetch(`${url}/api/workspaces/1/projects/1/members`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ memberNips: ['456'] }) });
    assert.deepEqual(await added.json(), [{ nip: '456', name: 'Employee 456' }]);
    const candidates = await fetch(`${url}/api/workspaces/1/projects/1/member-candidates?q=Em`, { headers: { cookie: signedCookie('123') } });
    assert.deepEqual(await candidates.json(), [{ nip: '789', name: 'B' }]);
  });
});

test('creates a project and adds selected workspace members through one request', async () => {
  const store = memoryStore();
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: '0700' }) });
  await withServer(app, async url => {
    await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Team' }) });
    const response = await fetch(`${url}/api/workspaces/1/projects`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Project', priority: 'medium', planStartDate: '2026-12-01', planEndDate: '2026-12-31', memberNips: ['456'] }) });
    assert.equal(response.status, 201);
    assert.equal(store.members.get(1).get('456'), 'member');
    assert.equal(store.projects.length, 1);
  });
});

test('project task API scopes reads and enforces owner task management and member completion updates', async () => {
  const store = memoryStore();
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: ['456', '789'].includes(nip) ? '0200' : '0700' }) });
  await withServer(app, async url => {
    const post = (path, nip, value) => fetch(`${url}${path}`, { method: 'POST', headers: { cookie: signedCookie(nip), 'content-type': 'application/json' }, body: JSON.stringify(value) });
    await post('/api/workspaces', '123', { name: 'Team' });
    await post('/api/workspaces/1/members/456', '123', { nip: '456' });
    await post('/api/workspaces/1/projects', '123', { name: 'Project', priority: 'medium', planStartDate: '2026-12-01', planEndDate: '2026-12-31' });
    const base = '/api/workspaces/1/projects/1/tasks';
    const task = { title: 'Review', description: '', planStartDate: '2026-12-02', planEndDate: '2026-12-10' };
    assert.equal((await fetch(`${url}${base}`, { headers: { cookie: signedCookie('789') } })).status, 404);
    assert.equal((await post(base, '456', task)).status, 403);
    assert.equal((await fetch(`${url}${base}`)).status, 401);
    assert.equal((await post(base, '123', { ...task, planStartDate: '2026-12-11' })).status, 400);
    const created = await post(base, '123', { ...task, picNip: '456' });
    assert.equal(created.status, 201);
    const taskId = (await created.json()).id;
    const patch = (nip, value) => fetch(`${url}${base}/${taskId}`, { method: 'PATCH', headers: { cookie: signedCookie(nip), 'content-type': 'application/json' }, body: JSON.stringify(value) });
    assert.equal((await patch('456', { title: 'Changed', planStartDate: '2026-12-02', planEndDate: '2026-12-10' })).status, 403);
    assert.equal((await patch('456', { status: 'done' })).status, 400);
    assert.equal((await patch('456', { status: 'done', actualEndDate: '2026-12-05' })).status, 400, 'finishing needs the actual start date too');
    assert.equal((await patch('456', { status: 'done', actualStartDate: '2026-12-06', actualEndDate: '2026-12-05' })).status, 400, 'start after end');
    assert.equal((await patch('456', { status: 'planning', actualStartDate: '2026-12-01' })).status, 400, 'only a finished task carries dates');
    // Proof comes first: without evidence the task cannot be finished, even with valid dates.
    const noProof = await patch('456', { status: 'done', actualStartDate: '2026-12-03', actualEndDate: '2026-12-05' });
    assert.equal(noProof.status, 400);
    assert.match((await noProof.json()).error, /Evidence wajib/);
    assert.equal((await uploadEvidence(url, base, taskId, '456')).status, 201);
    const finished = await patch('456', { status: 'done', actualStartDate: '2026-12-03', actualEndDate: '2026-12-05' });
    assert.equal(finished.status, 200);
    assert.equal((await finished.json()).actualStartDate, '2026-12-03');
    assert.equal(store.activities.length, 1);
    assert.equal((await patch('456', { status: 'planning', actualStartDate: null, actualEndDate: null })).status, 200);
    assert.equal(store.activities.length, 2);
    assert.equal((await fetch(`${url}${base}/${taskId}`, { method: 'DELETE', headers: { cookie: signedCookie('456') } })).status, 403);
    assert.equal((await fetch(`${url}${base}/${taskId}`, { method: 'DELETE', headers: { cookie: signedCookie('123') } })).status, 200);
  });
});

test('validates API fields, reports conflicts and hides dependency errors', async () => {
  const store = memoryStore();
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: '0700' }) });
  await withServer(app, async url => {
    const post = (path, value) => fetch(`${url}${path}`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify(value) });
    assert.equal((await post('/api/workspaces', { name: '  ' })).status, 400);
    assert.equal((await post('/api/workspaces', { name: 'x'.repeat(121) })).status, 400);
    assert.equal((await post('/api/workspaces', { name: 'OK', description: 'x'.repeat(2001) })).status, 400);
    await post('/api/workspaces', { name: 'Team' });
    assert.equal((await post('/api/workspaces/1/members/12x', { nip: '12x' })).status, 400);
    assert.equal((await post('/api/workspaces/1/members/456', { nip: '456' })).status, 201);
    assert.equal((await post('/api/workspaces/1/members/456', { nip: '456' })).status, 409);
    assert.equal((await post('/api/workspaces/1/projects', { name: 'A' })).status, 400);
    const project = { name: 'A', priority: 'medium', planStartDate: '2026-12-01', planEndDate: '2026-12-31' };
    assert.equal((await post('/api/workspaces/1/projects', project)).status, 201);
    assert.equal((await post('/api/workspaces/1/projects', project)).status, 409);
    assert.equal((await post('/api/workspaces/1/projects', { ...project, planStartDate: '2026-13-01' })).status, 400);
    assert.equal((await post('/api/workspaces/1/projects', { ...project, planStartDate: '2026-12-30', planEndDate: '2026-12-01' })).status, 400);
    assert.equal((await fetch(`${url}/api/workspaces/999`, { headers: { cookie: signedCookie('123') } })).status, 404);
    const broken = memoryStore(); broken.listWorkspaces = async () => { throw Error('private db detail'); };
    const brokenApp = createApp({ secret: SECRET, pmsStore: broken });
    await withServer(brokenApp, async other => {
      const response = await fetch(`${other}/api/workspaces`, { headers: { cookie: signedCookie('123') } });
      assert.equal(response.status, 503);
      assert.doesNotMatch(await response.text(), /private db detail/);
    });
  });
});

test('returns 413 for oversized JSON payloads', async () => {
  const app = createApp({ secret: SECRET, pmsStore: memoryStore() });
  await withServer(app, async url => {
    const response = await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'x', extra: 'x'.repeat(11000) }) });
    assert.equal(response.status, 413);
  });
});

test('fails closed when HRIS query throws', async () => {
  const app = createApp({ secret: 'test-secret-that-is-long-enough-for-hmac', queryEmployee: async () => { throw new Error('sensitive database detail'); } });
  await withServer(app, async url => {
    const response = await fetch(`${url}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nip: '123', password: '010101' }) });
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /sensitive database detail/);
  });
});

test('dashboard maps workspace counts, upcoming tasks and activity for the signed-in employee only', async () => {
  const seen = [];
  const app = createApp({ secret: SECRET, pmsStore: { async getDashboard(args) { seen.push(args); return {
    workspaces: [{ id: 1, name: 'Tim', role: 'owner', projectCount: '2', memberCount: '3', taskCount: '5', doneCount: '2', lateCount: '1' }],
    upcoming: [{ id: 9, title: 'Review', dueDate: new Date('2026-12-20T00:00:00Z'), status: 'pending', projectId: 3, projectName: 'Web', workspaceId: 1, workspaceName: 'Tim' }],
    activity: [{ id: 4, actorNip: '123', actorName: 'Dewi', eventType: 'completion_updated', occurredAt: new Date('2026-12-16T01:00:00Z'), taskTitle: 'Review', workspaceId: 1, workspaceName: 'Tim' }],
  }; } } });
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/dashboard`, { headers: { cookie: signedCookie('123') } });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(seen[0].nip, '123');
    assert.match(seen[0].today, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(body.workspaces[0].taskCount, 5);
    assert.equal(body.workspaces[0].lateCount, 1);
    assert.equal(body.upcoming[0].dueDate, '2026-12-20');
    assert.equal(body.upcoming[0].status, 'planning');
    assert.equal(body.activity[0].actorName, 'Dewi');
    const anonymous = await fetch(`http://127.0.0.1:${port}/api/dashboard`);
    assert.equal(anonymous.status, 401);
  } finally {
    server.close();
  }
});

test('my-projects lists only projects the signed-in employee is a member of', async () => {
  const seen = [];
  const app = createApp({ secret: SECRET, pmsStore: { async listMyProjects(args) { seen.push(args); return [
    { id: 3, name: 'Web', status: 'active', priority: 'high', planStartDate: new Date('2026-12-01T00:00:00Z'), planEndDate: new Date('2026-12-31T00:00:00Z'), taskCount: 4, doneCount: 1, workspaceId: 1, workspaceName: 'Tim' },
  ]; } } });
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/my-projects`, { headers: { cookie: signedCookie('123') } });
    assert.equal(response.status, 200);
    assert.deepEqual(seen[0], { nip: '123', all: false });
    const body = await response.json();
    assert.deepEqual(body, [{ id: 3, name: 'Web', status: 'active', priority: 'high', planStartDate: '2026-12-01', planEndDate: '2026-12-31', taskCount: 4, doneCount: 1, workspaceId: 1, workspaceName: 'Tim' }]);
    const anonymous = await fetch(`http://127.0.0.1:${port}/api/my-projects`);
    assert.equal(anonymous.status, 401);
  } finally {
    server.close();
  }
});

test('my-tasks maps status, lateness and PIC for the signed-in employee only', async () => {
  const seen = [];
  const app = createApp({ secret: SECRET, pmsStore: { async listMyTasks(args) { seen.push(args); return [
    { id: 5, title: 'Riset', status: 'pending', dueDate: new Date('2020-01-01T00:00:00Z'), picNip: '123', projectId: 3, projectName: 'Web', workspaceId: 1, workspaceName: 'Tim' },
    { id: 6, title: 'Rilis', status: 'completed', dueDate: new Date('2030-01-01T00:00:00Z'), picNip: '999', projectId: 3, projectName: 'Web', workspaceId: 1, workspaceName: 'Tim' },
  ]; } } });
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/my-tasks`, { headers: { cookie: signedCookie('123') } });
    assert.equal(response.status, 200);
    assert.deepEqual(seen[0], { nip: '123', all: false, everywhere: false });
    const body = await response.json();
    assert.equal(body[0].late, true);
    assert.equal(body[0].isPic, true);
    assert.equal(body[0].dueDate, '2020-01-01');
    assert.equal(body[1].status, 'done');
    assert.equal(body[1].late, false);
    assert.equal(body[1].isPic, false);
    const anonymous = await fetch(`http://127.0.0.1:${port}/api/my-tasks`);
    assert.equal(anonymous.status, 401);
  } finally {
    server.close();
  }
});

test('my-members returns members of the signed-in employee workspaces with roles', async () => {
  const seen = [];
  const app = createApp({ secret: SECRET, pmsStore: { async listMyMembers(args) { seen.push(args); return [
    { workspaceId: 1, workspaceName: 'Tim', nip: '123', name: 'Dewi  ', role: 'owner' },
    { workspaceId: 1, workspaceName: 'Tim', nip: '456', name: null, role: 'member' },
  ]; } } });
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/my-members`, { headers: { cookie: signedCookie('123') } });
    assert.equal(response.status, 200);
    assert.deepEqual(seen[0], { nip: '123', all: false });
    const body = await response.json();
    assert.deepEqual(body[0], { workspaceId: 1, workspaceName: 'Tim', nip: '123', name: 'Dewi', role: 'owner' });
    assert.equal(body[1].role, 'member');
    assert.equal(body[1].name, null);
    const anonymous = await fetch(`http://127.0.0.1:${port}/api/my-members`);
    assert.equal(anonymous.status, 401);
  } finally {
    server.close();
  }
});

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  try { await fn(`http://127.0.0.1:${server.address().port}`); } finally { server.close(); }
}

test('task status accepts in_progress and priority is validated', async () => {
  const calls = [];
  const app = createApp({ secret: SECRET, pmsStore: {
    async getWorkspace() { return { workspaceId: 1, role: 'member' }; },
    async updateTaskCompletion(args) { calls.push(args); return { taskId: 5, status: 'in_progress', actualEndDate: null, priority: 'high' }; },
    async listProjectTasks() { return [{ taskId: 5, picNip: '123' }]; },
  } });
  await withServer(app, async url => {
    const ok = await fetch(`${url}/api/workspaces/1/projects/1/tasks/5`, { method: 'PATCH', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ status: 'in_progress', actualEndDate: null }) });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.status, 'in_progress');
    assert.equal(body.priority, 'high');
    assert.equal(calls[0].status, 'in_progress');
    const withDate = await fetch(`${url}/api/workspaces/1/projects/1/tasks/5`, { method: 'PATCH', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ status: 'in_progress', actualEndDate: '2026-12-01' }) });
    assert.equal(withDate.status, 400);
  });
});

test('task create rejects unknown priority and defaults to medium', async () => {
  const created = [];
  const app = createApp({ secret: SECRET, queryEmployee: async nip => ({ NIP: nip, DepartID: '0700' }), pmsStore: {
    async getWorkspace() { return { workspaceId: 1, role: 'owner' }; },
    async createProjectTask(args) { created.push(args); return { taskId: 9, title: args.title, status: 'pending', priority: args.priority, planStartDate: args.planStartDate, planEndDate: args.planEndDate }; },
  } });
  await withServer(app, async url => {
    const base = { title: 'Riset', planStartDate: '2026-12-01', planEndDate: '2026-12-02' };
    const bad = await fetch(`${url}/api/workspaces/1/projects/1/tasks`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify({ ...base, priority: 'urgent' }) });
    assert.equal(bad.status, 400);
    const ok = await fetch(`${url}/api/workspaces/1/projects/1/tasks`, { method: 'POST', headers: { cookie: signedCookie('123'), 'content-type': 'application/json' }, body: JSON.stringify(base) });
    assert.equal(ok.status, 201);
    assert.equal(created[0].priority, 'medium');
    assert.equal(created[0].actorNip, '123');
  });
});

test('project status can only be changed by the workspace owner', async () => {
  const app = createApp({ secret: SECRET, pmsStore: {
    async getWorkspace({ nip }) { return { workspaceId: 1, role: nip === '123' ? 'owner' : 'member' }; },
    async updateProjectStatus({ projectId, status }) { return { projectId, name: 'Web', status }; },
  } });
  await withServer(app, async url => {
    const patch = (nip, body) => fetch(`${url}/api/workspaces/1/projects/3/status`, { method: 'PATCH', headers: { cookie: signedCookie(nip), 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await patch('456', { status: 'done' })).status, 403);
    assert.equal((await patch('123', { status: 'archived' })).status, 400);
    const ok = await patch('123', { status: 'done' });
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { id: 3, status: 'done' });
  });
});

test('workspace activity is returned newest first with parsed before and after values', async () => {
  const app = createApp({ secret: SECRET, pmsStore: {
    async getWorkspace() { return { workspaceId: 1, role: 'member' }; },
    async listWorkspaceActivity({ workspaceId }) { assert.equal(workspaceId, 1); return [
      { id: 2, projectId: 3, projectName: 'Web ', actorNip: '123', actorName: 'Dewi ', eventType: 'project_status_updated', beforeJson: '{"status":"planning"}', afterJson: '{"status":"done"}', occurredAt: new Date('2026-12-16T01:00:00Z') },
      { id: 1, projectId: null, projectName: null, actorNip: '123', actorName: null, eventType: 'member_added', beforeJson: null, afterJson: 'not json', occurredAt: new Date('2026-12-15T01:00:00Z') },
    ]; },
  } });
  await withServer(app, async url => {
    const response = await fetch(`${url}/api/workspaces/1/activity`, { headers: { cookie: signedCookie('123') } });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body[0].projectName, 'Web');
    assert.equal(body[0].actorName, 'Dewi');
    assert.deepEqual(body[0].before, { status: 'planning' });
    assert.deepEqual(body[0].after, { status: 'done' });
    assert.equal(body[1].after, null);
    assert.equal((await fetch(`${url}/api/workspaces/1/activity`)).status, 401);
  });
});

test('only the workspace owner from department 0700 may rename a workspace', async () => {
  const store = memoryStore();
  const depart = { '0700': '0700', '0800': '0800', '2002': '0300' };
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: depart[nip] || nip }) });
  await withServer(app, async url => {
    const patch = (nip, body) => fetch(`${url}/api/workspaces/1`, { method: 'PATCH', headers: { cookie: signedCookie(nip), 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const created = await fetch(`${url}/api/workspaces`, { method: 'POST', headers: { cookie: signedCookie('0700'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Lama' }) });
    assert.equal(created.status, 201);
    store.members.get(1).set('2002', 'member');
    store.members.get(1).set('0800', 'owner');
    assert.equal((await patch('2002', { name: 'Baru' })).status, 403, 'plain member');
    assert.equal((await patch('0800', { name: 'Baru' })).status, 403, 'owner outside 0700');
    assert.equal((await patch('0700', { name: '   ' })).status, 400, 'blank name');
    assert.equal((await patch('0700', { name: 'x'.repeat(121) })).status, 400, 'too long');
    const ok = await patch('0700', { name: '  Baru  ' });
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { id: 1, name: 'Baru' });
    assert.equal(store.workspaces[0].name, 'Baru');
    const outsider = await fetch(`${url}/api/workspaces/1`, { method: 'PATCH', headers: { cookie: signedCookie('9999'), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Hack' }) });
    assert.ok([403, 404].includes(outsider.status), 'non-member');
    assert.equal(store.workspaces[0].name, 'Baru');
  });
});

test('finishing a task early or late needs a reason, and reasons are kept only for the deviation they explain', async () => {
  const store = memoryStore();
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: '0700' }) });
  await withServer(app, async url => {
    const post = (path, nip, value) => fetch(`${url}${path}`, { method: 'POST', headers: { cookie: signedCookie(nip), 'content-type': 'application/json' }, body: JSON.stringify(value) });
    await post('/api/workspaces', '123', { name: 'Team' });
    await post('/api/workspaces/1/members/456', '123', { nip: '456' });
    await post('/api/workspaces/1/projects', '123', { name: 'Project', priority: 'medium', planStartDate: '2026-12-01', planEndDate: '2026-12-31' });
    const base = '/api/workspaces/1/projects/1/tasks';
    const created = await post(base, '123', { title: 'Review', description: '', planStartDate: '2026-12-02', planEndDate: '2026-12-10', picNip: '456' });
    const taskId = (await created.json()).id;
    const patch = (nip, value) => fetch(`${url}${base}/${taskId}`, { method: 'PATCH', headers: { cookie: signedCookie(nip), 'content-type': 'application/json' }, body: JSON.stringify(value) });
    assert.equal((await uploadEvidence(url, base, taskId, '456')).status, 201);
    const done = (extra) => ({ status: 'done', actualStartDate: '2026-12-03', actualEndDate: '2026-12-05', ...extra });

    // Inside the plan: no reason needed, and a stray reason is dropped.
    const inside = await patch('456', done({ actualStartReason: 'tidak relevan', actualEndReason: 'tidak relevan' }));
    assert.equal(inside.status, 200);
    const insideBody = await inside.json();
    assert.equal(insideBody.actualStartReason, null);
    assert.equal(insideBody.actualEndReason, null);

    // Started before the plan start (2026-12-02).
    const early = await patch('456', done({ actualStartDate: '2026-12-01' }));
    assert.equal(early.status, 400);
    assert.match((await early.json()).error, /sebelum rencana/);
    assert.equal((await patch('456', done({ actualStartDate: '2026-12-01', actualStartReason: '   ' }))).status, 400, 'blank reason');
    assert.equal((await patch('456', done({ actualStartDate: '2026-12-01', actualStartReason: 'x'.repeat(501) }))).status, 400, 'too long');
    const earlyOk = await patch('456', done({ actualStartDate: '2026-12-01', actualStartReason: '  Bahan sudah siap  ' }));
    assert.equal(earlyOk.status, 200);
    assert.deepEqual([(await earlyOk.json()).actualStartReason], ['Bahan sudah siap']);

    // Finished after the plan end (2026-12-10).
    const late = await patch('456', done({ actualEndDate: '2026-12-12' }));
    assert.equal(late.status, 400);
    assert.match((await late.json()).error, /melewati rencana/);
    const lateOk = await patch('456', done({ actualEndDate: '2026-12-12', actualEndReason: 'Menunggu data dari vendor' }));
    assert.equal(lateOk.status, 200);
    const lateBody = await lateOk.json();
    assert.equal(lateBody.actualEndReason, 'Menunggu data dari vendor');
    assert.equal(lateBody.actualStartReason, null, 'start was on time, so its reason is cleared');

    // Both deviations at once need both reasons.
    assert.equal((await patch('456', done({ actualStartDate: '2026-12-01', actualEndDate: '2026-12-12', actualStartReason: 'a' }))).status, 400);
    assert.equal((await patch('456', done({ actualStartDate: '2026-12-01', actualEndDate: '2026-12-12', actualStartReason: 'a', actualEndReason: 'b' }))).status, 200);

    // Reopening clears everything, and a reason without a finished task is rejected.
    assert.equal((await patch('456', { status: 'planning', actualEndReason: 'x' })).status, 400);
    const reopened = await patch('456', { status: 'planning', actualStartDate: null, actualEndDate: null });
    assert.equal(reopened.status, 200);
    const reopenedBody = await reopened.json();
    assert.deepEqual([reopenedBody.actualStartReason, reopenedBody.actualEndReason], [null, null]);
  });
});

test('department 0700 sees and manages every workspace without being a member; other departments need membership', async () => {
  const store = memoryStore();
  const depart = { '1111': '0700', '2222': '0700', '3333': '0200', '4444': '0200' };
  const app = createApp({ secret: SECRET, pmsStore: store, queryEmployee: async nip => ({ NIP: nip, DepartID: depart[nip] || '0200' }) });
  await withServer(app, async url => {
    const call = (method, path, nip, body) => fetch(`${url}${path}`, { method, headers: { cookie: signedCookie(nip), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    // 1111 (0700) creates a workspace and a project; 3333 (0200) is made a member.
    assert.equal((await call('POST', '/api/workspaces', '1111', { name: 'Tim A' })).status, 201);
    assert.equal((await call('POST', '/api/workspaces/1/projects', '1111', { name: 'Proyek A', priority: 'medium', planStartDate: '2026-12-01', planEndDate: '2026-12-31' })).status, 201);
    store.members.get(1).set('3333', 'member');

    // 2222 (0700) is not a member but sees the workspace in the list and can open it as owner.
    const list = await (await call('GET', '/api/workspaces', '2222')).json();
    assert.deepEqual(list.map(w => [w.id, w.role]), [[1, 'owner']]);
    const opened = await call('GET', '/api/workspaces/1', '2222');
    assert.equal(opened.status, 200);
    assert.equal((await opened.json()).role, 'owner');

    // ...and manage it: rename, add a member, create a project and a task.
    assert.equal((await call('PATCH', '/api/workspaces/1', '2222', { name: 'Tim A baru' })).status, 200);
    assert.equal((await call('POST', '/api/workspaces/1/members/4444', '2222', { nip: '4444' })).status, 201);
    assert.equal((await call('POST', '/api/workspaces/1/projects', '2222', { name: 'Proyek B', priority: 'low', planStartDate: '2026-12-01', planEndDate: '2026-12-31' })).status, 201);
    assert.equal((await call('POST', '/api/workspaces/1/projects/1/tasks', '2222', { title: 'Tugas', description: '', planStartDate: '2026-12-02', planEndDate: '2026-12-10', picNip: '3333' })).status, 201);

    // A department 0200 employee outside the workspace sees nothing and is refused everywhere.
    assert.deepEqual(await (await call('GET', '/api/workspaces', '9999')).json(), []);
    assert.equal((await call('GET', '/api/workspaces/1', '9999')).status, 404);
    assert.equal((await call('PATCH', '/api/workspaces/1', '9999', { name: 'x' })).status, 404);
    assert.equal((await call('POST', '/api/workspaces/1/projects', '9999', { name: 'x', priority: 'low', planStartDate: '2026-12-01', planEndDate: '2026-12-31' })).status, 404);

    // A 0200 member keeps ordinary access: sees the workspace but cannot rename or manage it.
    assert.equal((await call('GET', '/api/workspaces/1', '3333')).status, 200);
    assert.equal((await call('PATCH', '/api/workspaces/1', '3333', { name: 'x' })).status, 403);
    assert.equal((await call('POST', '/api/workspaces/1/members/5555', '3333', { nip: '5555' })).status, 403);
  });
});

test('task evidence: only images and PDFs up to 5 MB, five per task, managed by owner or PIC, viewed by members', async () => {
  const store = memoryStore();
  const depart = { '123': '0700', '456': '0200', '789': '0200', '321': '0200' };
  const ownDir = fs.mkdtempSync(path.join(UPLOAD_ROOT, 'case-'));
  const app = createApp({ secret: SECRET, pmsStore: store, uploadDir: ownDir, queryEmployee: async nip => ({ NIP: nip, DepartID: depart[nip] || '0200' }) });
  await withServer(app, async url => {
    const post = (path, nip, value) => fetch(`${url}${path}`, { method: 'POST', headers: { cookie: signedCookie(nip), 'content-type': 'application/json' }, body: JSON.stringify(value) });
    await post('/api/workspaces', '123', { name: 'Team' });
    await post('/api/workspaces/1/members/456', '123', { nip: '456' });
    await post('/api/workspaces/1/members/321', '123', { nip: '321' });
    await post('/api/workspaces/1/projects', '123', { name: 'Project', priority: 'medium', planStartDate: '2026-12-01', planEndDate: '2026-12-31' });
    const base = '/api/workspaces/1/projects/1/tasks';
    const created = await post(base, '123', { title: 'Review', description: '', planStartDate: '2026-12-02', planEndDate: '2026-12-10', picNip: '456' });
    const taskId = (await created.json()).id;
    const evidenceUrl = `${base}/${taskId}/evidence`;
    const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(40, 32)]);

    // Must be signed in, and only the owner or the PIC may upload.
    assert.equal((await fetch(`${url}${evidenceUrl}`, { method: 'POST', body: PNG })).status, 401);
    assert.equal((await uploadEvidence(url, base, taskId, '321')).status, 403, 'a member who is not the PIC');
    assert.equal((await uploadEvidence(url, base, taskId, '789')).status, 404, 'not a member');

    // Content is checked, not the declared type or the file name.
    const text = await uploadEvidence(url, base, taskId, '456', { body: Buffer.from('<script>alert(1)</script>'), name: 'x.png', type: 'image/png' });
    assert.equal(text.status, 400);
    assert.match((await text.json()).error, /tidak didukung/);
    assert.equal((await uploadEvidence(url, base, taskId, '456', { body: Buffer.alloc(0) })).status, 400, 'empty file');
    assert.equal((await uploadEvidence(url, base, taskId, '456', { body: Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]) })).status, 413, 'over 5 MB');

    // A PNG and a PDF are accepted; the display name is cleaned and the disk name is random.
    const png = await uploadEvidence(url, base, taskId, '456', { name: '../../etc/bukti kerja.png' });
    assert.equal(png.status, 201);
    const pngBody = await png.json();
    assert.equal(pngBody.type, 'image/png');
    assert.equal(pngBody.name, '.._.._etc_bukti kerja.png'.replace(/^\.+/, ''));
    assert.equal(pngBody.storedName, undefined, 'the disk name is never sent to the client');
    const pdfRes = await uploadEvidence(url, base, taskId, '456', { body: pdf, name: 'laporan.pdf', type: 'application/pdf' });
    assert.equal(pdfRes.status, 201);
    assert.equal((await pdfRes.json()).type, 'application/pdf');
    const onDisk = fs.readdirSync(path.join(ownDir, String(taskId)));
    assert.equal(onDisk.length, 2);
    assert.ok(onDisk.every(name => /^[0-9a-f-]{36}\.(png|pdf)$/.test(name)));

    // Members can list and open the files; outsiders cannot.
    const listed = await (await fetch(`${url}${evidenceUrl}`, { headers: { cookie: signedCookie('321') } })).json();
    assert.deepEqual(listed.map(item => item.name), [pngBody.name, 'laporan.pdf']);
    const file = await fetch(`${url}${evidenceUrl}/${pngBody.id}/file`, { headers: { cookie: signedCookie('321') } });
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'image/png');
    assert.equal(file.headers.get('x-content-type-options'), 'nosniff');
    assert.match(file.headers.get('content-security-policy'), /sandbox/);
    assert.ok(Buffer.from(await file.arrayBuffer()).equals(PNG));
    assert.equal((await fetch(`${url}${evidenceUrl}/${pngBody.id}/file`, { headers: { cookie: signedCookie('789') } })).status, 404);
    assert.equal((await fetch(`${url}${evidenceUrl}/${pngBody.id}/file`)).status, 401);

    // The limit is five files per task.
    for (let i = 0; i < 3; i++) assert.equal((await uploadEvidence(url, base, taskId, '456')).status, 201);
    const sixth = await uploadEvidence(url, base, taskId, '456');
    assert.equal(sixth.status, 409);
    assert.match((await sixth.json()).error, /Maksimal 5/);

    // Remove one, then finish; afterwards the proof is locked until the task is reopened.
    const del = (nip, id) => fetch(`${url}${evidenceUrl}/${id}`, { method: 'DELETE', headers: { cookie: signedCookie(nip) } });
    assert.equal((await del('321', pngBody.id)).status, 403);
    assert.equal((await del('456', pngBody.id)).status, 200);
    assert.equal(fs.readdirSync(path.join(ownDir, String(taskId))).length, 4, 'the file is deleted from disk too');
    const patch = (nip, value) => fetch(`${url}${base}/${taskId}`, { method: 'PATCH', headers: { cookie: signedCookie(nip), 'content-type': 'application/json' }, body: JSON.stringify(value) });
    assert.equal((await patch('456', { status: 'done', actualStartDate: '2026-12-03', actualEndDate: '2026-12-05' })).status, 200);
    assert.equal((await uploadEvidence(url, base, taskId, '456')).status, 409, 'no upload to a finished task');
    assert.equal((await del('456', 3)).status, 409, 'no delete from a finished task');
    assert.equal((await patch('456', { status: 'planning', actualStartDate: null, actualEndDate: null })).status, 200);
    assert.equal((await del('456', 3)).status, 200, 'allowed again after reopening');
  });
});