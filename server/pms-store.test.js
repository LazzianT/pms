'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createPmsStore } = require('./pms-store');

function fakePool({ failOwner = false, emptyOwnerRecordset = false, lockMembers = [], hasProjectOwner = false, failTaskActivity = false } = {}) {
  const calls = [];
  const pool = {
    request() { return request(calls, null); },
    transaction() {
      return {
        async begin() { calls.push(['begin']); },
        request() { return request(calls, 'tx'); },
        async commit() { calls.push(['commit']); },
        async rollback() { calls.push(['rollback']); }
      };
    }
  };
  function request(log, tx) {
    const inputs = {};
    const req = {
      input(name, _type, value) { inputs[name] = value; return req; },
      async query(text) {
        log.push([tx, text, { ...inputs }]);
        if (failTaskActivity && text.includes('INSERT INTO dbo.pms_task_activity')) throw new Error('activity insert failed');
        if (text.includes('UPDATE dbo.pms_task SET status')) return { recordset: [{ taskId: inputs.taskId, status: inputs.status, actualEndDate: inputs.actualEndDate }] };
        if (text.includes('SELECT t.task_id AS taskId, t.title') && text.includes('FROM dbo.pms_task t')) return { recordset: [{ taskId: 7, title: 'Review', status: 'planning', planStartDate: '2026-01-01', planEndDate: '2026-01-02', actualEndDate: null, createdAt: null, updatedAt: null }] };
        if (text.includes('SELECT task_activity_id AS activityId')) return { recordset: [{ activityId: 1, actorNip: '000123', eventType: 'completion_updated', beforeJson: '{}', afterJson: '{}', occurredAt: '2026-01-02' }] };
        if (text.includes('INSERT INTO dbo.pms_task_activity')) return { recordset: [] };
        if (text.includes('SELECT t.task_id AS taskId, t.status, t.actual_end_at AS actualEndDate') && text.includes('WITH (UPDLOCK')) return { recordset: [{ taskId: inputs.taskId, status: 'pending', actualEndDate: null }] };
        if (text.includes('FROM dbo.pms_task_activity') && text.includes('WHERE task_id')) return { recordset: [] };
        if (text.includes('OUTPUT INSERTED.task_id AS taskId')) return { recordset: [{ taskId: 8, title: inputs.title, status: 'planning', planStartDate: inputs.planStartDate, planEndDate: inputs.planEndDate }] };
        if (text.includes('UPDATE dbo.pms_task') && text.includes('OUTPUT INSERTED.task_id AS taskId')) return { recordset: [{ taskId: inputs.taskId, title: inputs.title, status: inputs.status || 'planning', actualEndDate: inputs.actualEndDate }] };
        if (failOwner && text.includes('INSERT INTO dbo.pms_workspace_member (workspace_id, employee_nip, role)')) throw new Error('owner insert failed');
        if (emptyOwnerRecordset && text.includes('INSERT INTO dbo.pms_workspace_member (workspace_id, employee_nip, role)')) return { rowsAffected: [1] };
        if (text.includes('INSERT INTO dbo.pms_workspace (')) return { recordset: [{ workspaceId: 7, name: 'Team' }] };
        if (text.includes('pms_workspace_member') && text.includes('SELECT') && text.includes('WITH (UPDLOCK')) return { recordset: lockMembers.map((member, index) => ({ ...member, nip: member.nip || (index === 0 ? '000123' : `other-${index}`) })) };
        if (text.includes('SELECT 1') && text.includes('pms_workspace_member')) return { recordset: hasProjectOwner && inputs.employeeNip === '000123' ? [{ isMember: 1 }] : [] };
        if (text.includes('SELECT') && text.includes('pms_workspace w')) return { recordset: [] };
        if (text.includes('INSERT INTO dbo.pms_project')) return { recordset: [{ projectId: 3 }] };
        if (text.includes('OUTPUT INSERTED')) return { recordset: [{ workspaceId: inputs.workspaceId, nip: inputs.employeeNip, role: inputs.role }] };
        if (text.includes('pms_project')) return { recordset: [] };
        return { recordset: [] };
      }
    };
    return req;
  }
  return { pool, calls };
}

const sql = { Int: 'Int', BigInt: 'BigInt', VarChar: length => `VarChar(${length})`, NVarChar: length => `NVarChar(${length})`, Date: 'Date' };

test('creates workspace and explicit owner membership transactionally in the existing schema', async () => {
  const { pool, calls } = fakePool();
  const row = await createPmsStore({ pool, sql }).createWorkspace({ name: 'Team', description: 'Desc', ownerNip: '000123' });
  assert.deepEqual(row, { workspaceId: 7, name: 'Team', ownerNip: '000123' });
  assert.deepEqual(calls.map(x => x[0]), ['begin', 'tx', 'tx', 'commit']);
  assert.match(calls[1][1], /INSERT INTO dbo\.pms_workspace \(name, description, owner_nip, visibility\)/);
  assert.match(calls[1][1], /'restricted'/);
  assert.equal(calls[1][2].ownerNip, '000123');
  assert.match(calls[2][1], /INSERT INTO dbo\.pms_workspace_member \(workspace_id, employee_nip, role\)/);
  assert.equal(calls[2][2].employeeNip, '000123');
});

test('creates owner membership when SQL omits the INSERT result recordset', async () => {
  const { pool, calls } = fakePool({ emptyOwnerRecordset: true });
  const row = await createPmsStore({ pool, sql }).createWorkspace({ name: 'Team', ownerNip: '000123' });
  assert.equal(row.workspaceId, 7);
  assert.deepEqual(calls.map(call => call[0]), ['begin', 'tx', 'tx', 'commit']);
});

test('lists active memberships through the existing employee NIP column', async () => {
  const { pool, calls } = fakePool();
  await createPmsStore({ pool, sql }).listWorkspaces('000123');
  assert.match(calls[0][1], /dbo\.pms_workspace_member/);
  assert.match(calls[0][1], /m\.employee_nip = @employeeNip/);
  assert.match(calls[0][1], /archived_at IS NULL/);
  assert.equal(calls[0][2].employeeNip, '000123');
});

test('returns null for non-member workspace access', async () => {
  const { pool } = fakePool();
  assert.equal(await createPmsStore({ pool, sql }).getWorkspace({ workspaceId: 9, nip: '000123' }), null);
});

test('lists non-archived projects from the existing singular project table', async () => {
  const { pool, calls } = fakePool();
  await createPmsStore({ pool, sql }).listProjects({ workspaceId: 9 });
  assert.match(calls[0][1], /FROM dbo\.pms_project\b/);
  assert.match(calls[0][1], /archived_at IS NULL/);
  assert.match(calls[0][1], /WHERE workspace_id = @workspaceId/);
  assert.equal(calls[0][2].workspaceId, 9);
});

test('propagates database constraint errors', async () => {
  const { pool } = fakePool();
  pool.request = () => ({ input() { return this; }, async query() { throw Object.assign(new Error('duplicate'), { number: 2627 }); } });
  await assert.rejects(createPmsStore({ pool, sql }).addMember({ workspaceId: 1, nip: '000123', role: 'member' }), e => e.number === 2627);
});

test('rejects unsupported member roles before SQL', async () => {
  const { pool, calls } = fakePool();
  await assert.rejects(createPmsStore({ pool, sql }).addMember({ workspaceId: 1, nip: '000123', role: 'admin' }), /role must be owner or member/);
  assert.equal(calls.length, 0);
});

test('rolls back workspace when owner membership insert fails', async () => {
  const { pool, calls } = fakePool({ failOwner: true });
  await assert.rejects(createPmsStore({ pool, sql }).createWorkspace({ name: 'Team', description: '', ownerNip: '000123' }), /owner insert failed/);
  assert.equal(calls.at(-1)[0], 'rollback');
  assert.ok(!calls.some(x => x[0] === 'commit'));
});

test('serializes owner removal and archives membership in the existing schema', async () => {
  const { pool, calls } = fakePool({ lockMembers: [{ role: 'owner' }, { role: 'owner' }] });
  const removed = await createPmsStore({ pool, sql }).removeMember({ workspaceId: 4, nip: '000123' });
  assert.equal(removed, true);
  assert.deepEqual(calls.map(call => call[0]), ['begin', 'tx', 'tx', 'commit']);
  assert.match(calls[1][1], /SELECT m\.employee_nip AS nip, m\.role/);
  assert.match(calls[1][1], /dbo\.pms_workspace w WITH \(UPDLOCK, HOLDLOCK\)/);
  assert.match(calls[2][1], /UPDATE dbo\.pms_workspace_member/);
  assert.match(calls[2][1], /archived_at = SYSUTCDATETIME\(\)/);
});

test('refuses removal of the last owner under the workspace lock', async () => {
  const { pool, calls } = fakePool({ lockMembers: [{ role: 'owner' }] });
  const removed = await createPmsStore({ pool, sql }).removeMember({ workspaceId: 4, nip: '000123' });
  assert.equal(removed, false);
  assert.deepEqual(calls.map(call => call[0]), ['begin', 'tx', 'rollback']);
  assert.ok(!calls.some(call => call[1]?.includes('UPDATE dbo.pms_workspace_member')));
});

test('creates project in the existing schema with caller-supplied required fields', async () => {
  const { pool, calls } = fakePool({ hasProjectOwner: true });
  const project = await createPmsStore({ pool, sql }).createProject({ workspaceId: 9, name: 'Project', description: '', ownerNip: '000123', priority: 'high', planStartDate: '2026-01-01', planEndDate: '2026-01-02' });
  const insert = calls.find(call => /INSERT INTO dbo\.pms_project\b/.test(call[1] || ''));
  assert.ok(insert, 'inserts into the singular project table');
  assert.match(insert[1], /priority, status, plan_start_date, plan_end_date/);
  assert.equal(insert[2].priority, 'high');
  assert.equal(insert[2].planStartDate, '2026-01-01');
  assert.equal(insert[2].planEndDate, '2026-01-02');
  assert.deepEqual(project, { projectId: 3 });
});

test('creates a project and persists selected project members transactionally', async () => {
  const { pool, calls } = fakePool({ hasProjectOwner: true });
  await createPmsStore({ pool, sql }).createProject({ workspaceId: 9, name: 'Project', description: '', ownerNip: '000123', memberNips: ['000456'], priority: 'medium', planStartDate: '2026-01-01', planEndDate: '2026-01-02' });
  assert.ok(calls.find(call => /INSERT INTO dbo\.pms_workspace_member/.test(call[1] || '')));
  assert.ok(calls.find(call => /INSERT INTO dbo\.pms_project\b/.test(call[1] || '')));
  assert.ok(calls.find(call => /INSERT INTO dbo\.pms_project_member/.test(call[1] || '')));
  const memberInsert = calls.find(call => /INSERT INTO dbo\.pms_project_member/.test(call[1] || '') && call[2].employeeNip === '000456');
  assert.ok(memberInsert);
  assert.match(memberInsert[1], /\(project_id, employee_nip, role\).*VALUES \(@projectId, @employeeNip, N'member'\)/);
  assert.equal(calls[0][0], 'begin');
  assert.equal(calls.at(-1)[0], 'commit');
});

test('project member persistence and search SQL enforce project and workspace constraints', async () => {
  const migration = require('node:fs').readFileSync(require('node:path').join(__dirname, 'migrations/002_project_members.sql'), 'utf8');
  assert.match(migration, /PRIMARY KEY \(project_id, employee_nip\)/);
  assert.match(migration, /FOREIGN KEY \(project_id\) REFERENCES dbo\.pms_project\(project_id\)/);
  assert.match(migration, /TYPE_NAME\(user_type_id\)/);
  assert.match(migration, /THROW/);
});

test('project member search is parameterized and excludes assigned members', async () => {
  const { pool, calls } = fakePool();
  await createPmsStore({ pool, sql }).searchProjectMemberCandidates({ workspaceId: 9, projectId: 3, term: 'Ana', limit: 20 });
  assert.match(calls[0][1], /hris_Employee/);
  assert.match(calls[0][1], /LIKE @name/);
  assert.match(calls[0][1], /pms_project_member/);
  assert.match(calls[0][1], /NOT EXISTS/);
  assert.match(calls[0][1], /\(\@projectId IS NULL OR/);
  assert.equal(calls[0][2].name, '%Ana%');
  assert.equal(calls[0][2].workspaceId, 9);
  assert.equal(calls[0][2].projectId, 3);
  assert.match(calls[0][1], /TOP \(20\)/);
});

test('lists project tasks and attached activity from existing tables', async () => {
  const { pool, calls } = fakePool();
  const tasks = await createPmsStore({ pool, sql }).listProjectTasks({ workspaceId: 9, projectId: 3 });
  assert.equal(tasks[0].taskId, 7);
  assert.match(calls[0][1], /dbo\.pms_task/);
  assert.ok(calls.some(call => /dbo\.pms_task_activity/.test(call[1] || '')));
  assert.equal(calls[0][2].workspaceId, 9);
  assert.equal(calls[0][2].projectId, 3);
});

test('creates project task scoped to project with planned dates', async () => {
  const { pool, calls } = fakePool();
  const task = await createPmsStore({ pool, sql }).createProjectTask({ workspaceId: 9, projectId: 3, title: 'Review', description: '', planStartDate: '2026-01-01', planEndDate: '2026-01-02' });
  assert.equal(task.taskId, 8);
  const insert = calls.find(call => /INSERT INTO dbo\.pms_task/.test(call[1] || ''));
  assert.ok(insert);
  assert.equal(insert[2].workspaceId, 9);
  assert.equal(insert[2].projectId, 3);
  assert.equal(insert[2].title, 'Review');
  assert.equal(calls.at(-1)[0], 'commit');
});

test('updates completion with before and after snapshots and no event for no-op', async () => {
  const { pool, calls } = fakePool();
  const result = await createPmsStore({ pool, sql }).updateTaskCompletion({ workspaceId: 9, projectId: 3, taskId: 7, actorNip: '000123', status: 'done', actualStartDate: '2026-01-01', actualEndDate: '2026-01-02' });
  assert.equal(result.taskId, 7);
  assert.ok(calls.some(call => /INSERT INTO dbo\.pms_task_activity/.test(call[1] || '') && call[2].actorNip === '000123'));
  assert.deepEqual(calls.map(call => call[0]).filter(Boolean), ['begin', 'tx', 'tx', 'tx', 'commit']);
  const { pool: noOpPool, calls: noOpCalls } = fakePool();
  await createPmsStore({ pool: noOpPool, sql }).updateTaskCompletion({ workspaceId: 9, projectId: 3, taskId: 7, actorNip: '000123', status: 'planning', actualEndDate: null });
  assert.ok(!noOpCalls.some(call => /INSERT INTO dbo\.pms_task_activity/.test(call[1] || '')));
});

test('rolls back completion when activity history insert fails', async () => {
  const { pool, calls } = fakePool({ failTaskActivity: true });
  await assert.rejects(createPmsStore({ pool, sql }).updateTaskCompletion({ workspaceId: 9, projectId: 3, taskId: 7, actorNip: '000123', status: 'done', actualStartDate: '2026-01-01', actualEndDate: '2026-01-02' }), /activity insert failed/);
  assert.equal(calls.at(-1)[0], 'rollback');
});

test('requires project owner to belong to the workspace', async () => {
  const { pool, calls } = fakePool();
  await assert.rejects(createPmsStore({ pool, sql }).createProject({ workspaceId: 9, name: 'Project', ownerNip: '000123', planStartDate: '2026-01-01', planEndDate: '2026-01-02', priority: 'medium' }), /project owner must be a workspace member/);
  assert.ok(calls.some(call => /pms_workspace_member/.test(call[1] || '') && /@employeeNip/.test(call[1])));
  assert.ok(!calls.some(call => /INSERT INTO dbo\.pms_project\b/.test(call[1] || '')));
});
