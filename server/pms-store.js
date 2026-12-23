'use strict';

function createPmsStore({ pool, sql }) {
  const request = (executor = pool) => executor.request();
  const bind = (req, name, type, value) => req.input(name, type, value);
  const rows = async req => ((await req.query(req.text)).recordset || []).map(row => ({ ...row }));
  async function query(executor, text, params = []) {
    const req = request(executor);
    req.text = text;
    for (const [name, type, value] of params) bind(req, name, type, value);
    return rows(req);
  }
  const workspaceIdType = sql.BigInt;
  const nipType = sql.VarChar(10);
  const textType = sql.NVarChar(sql.MAX);
  const nameType = sql.NVarChar(200);
  const activeMembership = 'm.archived_at IS NULL';
  // dbo.pms_task only accepts completed | in_progress | pending for status (CK_pms_task_status).
  const toDbStatus = status => ({ done: 'completed', in_progress: 'in_progress' })[status] ?? 'pending';
  // Adds the employee to the workspace as a member if they are not one yet (or reactivates an archived membership).
  // Used when someone is added to a project or assigned as PIC, so they can see the work they were given.
  async function ensureWorkspaceMember(executor, { workspaceId, nip, actorNip = null }) {
    const [existing] = await query(executor, 'SELECT archived_at AS archivedAt FROM dbo.pms_workspace_member WITH (UPDLOCK, HOLDLOCK) WHERE workspace_id = @workspaceId AND employee_nip = @employeeNip', [['workspaceId', workspaceIdType, workspaceId], ['employeeNip', nipType, nip]]);
    if (existing && existing.archivedAt === null) return false;
    if (existing) {
      await query(executor, "UPDATE dbo.pms_workspace_member SET archived_at = NULL, role = N'member', updated_at = SYSUTCDATETIME() WHERE workspace_id = @workspaceId AND employee_nip = @employeeNip", [['workspaceId', workspaceIdType, workspaceId], ['employeeNip', nipType, nip]]);
    } else {
      await query(executor, "INSERT INTO dbo.pms_workspace_member (workspace_id, employee_nip, role) VALUES (@workspaceId, @employeeNip, N'member')", [['workspaceId', workspaceIdType, workspaceId], ['employeeNip', nipType, nip]]);
    }
    if (actorNip) await logWorkspaceEvent(executor, { workspaceId, actorNip, eventType: 'member_added', after: { nip, role: 'member', reason: 'auto' } });
    return true;
  }
  // A PIC is also a project member, so the project shows up in "Proyek saya" and the task in "Task saya".
  async function ensureProjectMember(executor, { projectId, nip }) {
    await query(executor, "IF NOT EXISTS (SELECT 1 FROM dbo.pms_project_member WITH (UPDLOCK, HOLDLOCK) WHERE project_id = @projectId AND employee_nip = @employeeNip) INSERT INTO dbo.pms_project_member (project_id, employee_nip, role) VALUES (@projectId, @employeeNip, N'member')", [['projectId', workspaceIdType, projectId], ['employeeNip', nipType, nip]]);
  }
  // dbo.pms_task dates come back as Date objects; compare and store them as YYYY-MM-DD.
  const dayString = value => (value instanceof Date ? value.toISOString().slice(0, 10) : value ? String(value).slice(0, 10) : null);
  // Workspace and project events (dbo.pms_workspace_activity, migration 004).
  const logWorkspaceEvent = (executor, { workspaceId, projectId = null, actorNip, eventType, before = null, after = null }) => query(executor, 'INSERT INTO dbo.pms_workspace_activity (workspace_id, project_id, actor_nip, event_type, before_json, after_json, occurred_at) VALUES (@workspaceId, @projectId, @actorNip, @eventType, @beforeJson, @afterJson, SYSUTCDATETIME())', [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId], ['actorNip', nipType, actorNip], ['eventType', sql.NVarChar(40), eventType], ['beforeJson', textType, before === null ? null : JSON.stringify(before)], ['afterJson', textType, after === null ? null : JSON.stringify(after)]]);
  // Task events go to the existing dbo.pms_task_activity table.
  const logTaskEvent = (executor, { taskId, actorNip, eventType, before = null, after = null }) => query(executor, 'INSERT INTO dbo.pms_task_activity (task_id, actor_nip, event_type, before_json, after_json, occurred_at) VALUES (@taskId, @actorNip, @eventType, @beforeJson, @afterJson, SYSUTCDATETIME())', [['taskId', workspaceIdType, taskId], ['actorNip', nipType, actorNip], ['eventType', sql.NVarChar(40), eventType], ['beforeJson', textType, before === null ? null : JSON.stringify(before)], ['afterJson', textType, after === null ? null : JSON.stringify(after)]]);

  return {
    // all = true (department 0700): every active workspace, whether or not the employee is a member. Such users act as owners.
    async listWorkspaces(nip, { all = false } = {}) {
      if (all) return query(pool, "SELECT w.workspace_id AS workspaceId, w.name, w.description, w.visibility, w.created_at AS createdAt, N'owner' AS role FROM dbo.pms_workspace w WHERE w.archived_at IS NULL ORDER BY w.workspace_id");
      return query(pool, `SELECT w.workspace_id AS workspaceId, w.name, w.description, w.visibility, w.created_at AS createdAt, m.role FROM dbo.pms_workspace w JOIN dbo.pms_workspace_member m ON m.workspace_id = w.workspace_id WHERE m.employee_nip = @employeeNip AND ${activeMembership} AND w.archived_at IS NULL ORDER BY w.workspace_id`, [['employeeNip', nipType, nip]]);
    },
    async getDashboard({ nip, today, all = false }) {
      const params = [['employeeNip', nipType, nip], ['today', sql.Date, today]];
      const taskScope = 'FROM dbo.pms_task t JOIN dbo.pms_project p ON p.project_id = t.project_id WHERE p.workspace_id = w.workspace_id AND p.archived_at IS NULL AND t.archived_at IS NULL';
      // all = true (department 0700): every workspace counts, not only those the employee belongs to.
      const memberJoin = all ? '' : 'JOIN dbo.pms_workspace_member m ON m.workspace_id = w.workspace_id AND m.employee_nip = @employeeNip AND m.archived_at IS NULL';
      const workspaces = await query(pool, `SELECT w.workspace_id AS id, w.name, ${all ? "N'owner'" : 'm.role'} AS role,
        (SELECT COUNT(*) FROM dbo.pms_project p WHERE p.workspace_id = w.workspace_id AND p.archived_at IS NULL) AS projectCount,
        (SELECT COUNT(*) FROM dbo.pms_workspace_member mm WHERE mm.workspace_id = w.workspace_id AND mm.archived_at IS NULL) AS memberCount,
        (SELECT COUNT(*) ${taskScope}) AS taskCount,
        (SELECT COUNT(*) ${taskScope} AND t.status = N'completed') AS doneCount,
        (SELECT COUNT(*) ${taskScope} AND t.status <> N'completed' AND t.plan_end_date < @today) AS lateCount
        FROM dbo.pms_workspace w ${memberJoin}
        WHERE w.archived_at IS NULL ORDER BY w.name, w.workspace_id`, params);
      const upcoming = await query(pool, `SELECT TOP (8) t.task_id AS id, t.title, t.plan_end_date AS dueDate, t.status, p.project_id AS projectId, p.name AS projectName, w.workspace_id AS workspaceId, w.name AS workspaceName
        FROM dbo.pms_task t JOIN dbo.pms_project p ON p.project_id = t.project_id JOIN dbo.pms_workspace w ON w.workspace_id = p.workspace_id ${memberJoin}
        WHERE p.archived_at IS NULL AND t.archived_at IS NULL AND w.archived_at IS NULL AND t.pic_nip = @employeeNip AND t.status <> N'completed' AND t.plan_end_date <= DATEADD(day, 14, @today)
        ORDER BY t.plan_end_date, t.task_id`, params);
      const activity = await query(pool, `SELECT TOP (8) a.task_activity_id AS id, a.actor_nip AS actorNip, e.name AS actorName, a.event_type AS eventType, a.occurred_at AS occurredAt, t.title AS taskTitle, w.workspace_id AS workspaceId, w.name AS workspaceName
        FROM dbo.pms_task_activity a JOIN dbo.pms_task t ON t.task_id = a.task_id JOIN dbo.pms_project p ON p.project_id = t.project_id JOIN dbo.pms_workspace w ON w.workspace_id = p.workspace_id ${memberJoin}
        OUTER APPLY (SELECT TOP (1) RTRIM(he.Name) AS name FROM dbo.hris_Employee he WHERE he.NIP = a.actor_nip) e
        WHERE w.archived_at IS NULL
        ORDER BY a.occurred_at DESC, a.task_activity_id DESC`, params);
      for (const row of [...upcoming, ...activity]) if (row.actorName) row.actorName = String(row.actorName).trim();
      return { workspaces, upcoming, activity };
    },
    // Projects the employee owns or is a project member of, limited to workspaces they still belong to.
    // The owner is not written to pms_project_member when a project is created, so owner_nip must count too.
    // all = true (department 0700): every project in every workspace.
    async listMyProjects({ nip, all = false }) {
      const memberJoin = all ? '' : 'JOIN dbo.pms_workspace_member m ON m.workspace_id = w.workspace_id AND m.employee_nip = @employeeNip AND m.archived_at IS NULL';
      const involved = all ? '' : 'AND (p.owner_nip = @employeeNip OR EXISTS (SELECT 1 FROM dbo.pms_project_member pm WHERE pm.project_id = p.project_id AND pm.employee_nip = @employeeNip))';
      return query(pool, `SELECT p.project_id AS id, p.name, p.status, p.priority, p.plan_start_date AS planStartDate, p.plan_end_date AS planEndDate, p.workspace_id AS workspaceId, w.name AS workspaceName,
          (SELECT COUNT(*) FROM dbo.pms_task t WHERE t.project_id = p.project_id AND t.archived_at IS NULL) AS taskCount,
          (SELECT COUNT(*) FROM dbo.pms_task t WHERE t.project_id = p.project_id AND t.archived_at IS NULL AND t.status = N'completed') AS doneCount
        FROM dbo.pms_project p
        JOIN dbo.pms_workspace w ON w.workspace_id = p.workspace_id
        ${memberJoin}
        WHERE p.archived_at IS NULL AND w.archived_at IS NULL
          ${involved}
        ORDER BY w.name, p.name, p.project_id`, [['employeeNip', nipType, nip]]);
    },
    // Tasks in projects the employee owns or is a project member of (same scope as listMyProjects).
    // Tasks where the employee is PIC. With all = true (privileged departments) every task in their workspaces is returned.
    async listMyTasks({ nip, all = false, everywhere = false }) {
      // everywhere = true (department 0700): tasks of every workspace, not just the ones the employee belongs to.
      const memberJoin = everywhere ? '' : 'JOIN dbo.pms_workspace_member m ON m.workspace_id = w.workspace_id AND m.employee_nip = @employeeNip AND m.archived_at IS NULL';
      return query(pool, `SELECT TOP (${everywhere ? 1000 : 200}) t.task_id AS id, t.title, t.status, t.priority, t.plan_end_date AS dueDate, t.pic_nip AS picNip, p.project_id AS projectId, p.name AS projectName, w.workspace_id AS workspaceId, w.name AS workspaceName
        FROM dbo.pms_task t
        JOIN dbo.pms_project p ON p.project_id = t.project_id
        JOIN dbo.pms_workspace w ON w.workspace_id = p.workspace_id
        ${memberJoin}
        WHERE t.archived_at IS NULL AND p.archived_at IS NULL AND w.archived_at IS NULL
          AND (@allTasks = 1 OR t.pic_nip = @employeeNip)
        ORDER BY CASE WHEN t.status = N'completed' THEN 1 ELSE 0 END, t.plan_end_date, t.task_id`, [['employeeNip', nipType, nip], ['allTasks', sql.Bit, all ? 1 : 0]]);
    },
    // Members of every workspace the employee still belongs to.
    async listMyMembers({ nip, all = false }) {
      // all = true (department 0700): members of every workspace.
      if (all) return query(pool, `SELECT w.workspace_id AS workspaceId, w.name AS workspaceName, mm.employee_nip AS nip, RTRIM(e.Name) AS name, mm.role
        FROM dbo.pms_workspace w
        JOIN dbo.pms_workspace_member mm ON mm.workspace_id = w.workspace_id AND mm.archived_at IS NULL
        LEFT JOIN dbo.hris_Employee e ON e.NIP = mm.employee_nip
        WHERE w.archived_at IS NULL
        ORDER BY w.name, mm.role, e.Name, mm.employee_nip`);
      return query(pool, `SELECT w.workspace_id AS workspaceId, w.name AS workspaceName, mm.employee_nip AS nip, RTRIM(e.Name) AS name, mm.role
        FROM dbo.pms_workspace_member m
        JOIN dbo.pms_workspace w ON w.workspace_id = m.workspace_id
        JOIN dbo.pms_workspace_member mm ON mm.workspace_id = m.workspace_id AND mm.archived_at IS NULL
        LEFT JOIN dbo.hris_Employee e ON e.NIP = mm.employee_nip
        WHERE m.employee_nip = @employeeNip AND m.archived_at IS NULL AND w.archived_at IS NULL
        ORDER BY w.name, mm.role, e.Name, mm.employee_nip`, [['employeeNip', nipType, nip]]);
    },
    async createWorkspace({ name, description = '', ownerNip }) {
      const tx = pool.transaction();
      await tx.begin();
      try {
        const [workspace] = await query(tx, "INSERT INTO dbo.pms_workspace (name, description, owner_nip, visibility) OUTPUT INSERTED.workspace_id AS workspaceId, INSERTED.name, INSERTED.description, INSERTED.visibility, INSERTED.created_at AS createdAt VALUES (@name, @description, @ownerNip, N'restricted')", [['name', nameType, name], ['description', textType, description], ['ownerNip', nipType, ownerNip]]);
        await query(tx, "INSERT INTO dbo.pms_workspace_member (workspace_id, employee_nip, role) VALUES (@workspaceId, @employeeNip, N'owner')", [['workspaceId', workspaceIdType, workspace.workspaceId], ['employeeNip', nipType, ownerNip]]);
        await tx.commit();
        return { ...workspace, ownerNip };
      } catch (error) {
        try { await tx.rollback(); } catch {}
        throw error;
      }
    },
    async getWorkspaceMembers({ workspaceId }) {
      return query(pool, `SELECT m.employee_nip AS nip, e.Name AS name, m.role FROM dbo.pms_workspace_member m LEFT JOIN dbo.hris_Employee e ON e.NIP = m.employee_nip WHERE m.workspace_id = @workspaceId AND m.archived_at IS NULL ORDER BY m.employee_nip`, [['workspaceId', workspaceIdType, workspaceId]]);
    },
    async getWorkspace({ workspaceId, nip, all = false }) {
      // all = true (department 0700): any active workspace, with the owner role even for non-members.
      if (all) {
        const [anyWorkspace] = await query(pool, "SELECT w.workspace_id AS workspaceId, w.name, w.description, w.visibility, w.created_at AS createdAt, N'owner' AS role FROM dbo.pms_workspace w WHERE w.workspace_id = @workspaceId AND w.archived_at IS NULL", [['workspaceId', workspaceIdType, workspaceId]]);
        return anyWorkspace || null;
      }
      const [workspace] = await query(pool, `SELECT w.workspace_id AS workspaceId, w.name, w.description, w.visibility, w.created_at AS createdAt, m.role FROM dbo.pms_workspace w JOIN dbo.pms_workspace_member m ON m.workspace_id = w.workspace_id WHERE w.workspace_id = @workspaceId AND m.employee_nip = @employeeNip AND ${activeMembership} AND w.archived_at IS NULL`, [['workspaceId', workspaceIdType, workspaceId], ['employeeNip', nipType, nip]]);
      return workspace || null;
    },
    async addMember({ workspaceId, nip, role, actorNip = null }) {
      if (role !== 'owner' && role !== 'member') throw new RangeError('role must be owner or member');
      const [row] = await query(pool, 'INSERT INTO dbo.pms_workspace_member (workspace_id, employee_nip, role) OUTPUT INSERTED.workspace_id AS workspaceId, INSERTED.employee_nip AS nip, INSERTED.role, INSERTED.created_at AS createdAt VALUES (@workspaceId, @employeeNip, @role)', [['workspaceId', workspaceIdType, workspaceId], ['employeeNip', nipType, nip], ['role', sql.NVarChar(15), role]]);
      if (row && actorNip) await logWorkspaceEvent(pool, { workspaceId, actorNip, eventType: 'member_added', after: { nip, role } });
      return row || null;
    },
    async removeMember({ workspaceId, nip, actorNip = null }) {
      const tx = pool.transaction();
      await tx.begin();
      try {
        const members = await query(tx, 'SELECT m.employee_nip AS nip, m.role FROM dbo.pms_workspace w WITH (UPDLOCK, HOLDLOCK) JOIN dbo.pms_workspace_member m ON m.workspace_id = w.workspace_id WHERE w.workspace_id = @workspaceId AND w.archived_at IS NULL AND m.archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId]]);
        const target = members.find(member => member.nip === nip);
        if (!target) { await tx.commit(); return false; }
        if (target.role === 'owner' && members.filter(member => member.role === 'owner').length <= 1) {
          await tx.rollback();
          return false;
        }
        await query(tx, 'UPDATE dbo.pms_workspace_member SET archived_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME() WHERE workspace_id = @workspaceId AND employee_nip = @employeeNip AND archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['employeeNip', nipType, nip]]);
        if (actorNip) await logWorkspaceEvent(tx, { workspaceId, actorNip, eventType: 'member_removed', before: { nip, role: target.role } });
        await tx.commit();
        return true;
      } catch (error) {
        try { await tx.rollback(); } catch {}
        throw error;
      }
    },
    async createProject({ workspaceId, name, description = '', ownerNip, memberNips = [], priority, planStartDate, planEndDate, allowNonMember = false }) {
      const tx = pool.transaction();
      await tx.begin();
      try {
        const members = await query(tx, 'SELECT 1 AS isMember FROM dbo.pms_workspace_member WHERE workspace_id = @workspaceId AND employee_nip = @employeeNip AND archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['employeeNip', nipType, ownerNip]]);
        // Department 0700 may create projects in workspaces they do not belong to (allowNonMember).
        if (!members.length && !allowNonMember) throw new Error('project owner must be a workspace member');
        for (const employeeNip of new Set(memberNips)) {
          const existing = await query(tx, 'SELECT 1 AS isMember FROM dbo.pms_workspace_member WHERE workspace_id = @workspaceId AND employee_nip = @employeeNip AND archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['employeeNip', nipType, employeeNip]]);
          if (!existing.length) await query(tx, "INSERT INTO dbo.pms_workspace_member (workspace_id, employee_nip, role) VALUES (@workspaceId, @employeeNip, N'member')", [['workspaceId', workspaceIdType, workspaceId], ['employeeNip', nipType, employeeNip]]);
        }
        const [project] = await query(tx, "INSERT INTO dbo.pms_project (workspace_id, name, description, owner_nip, priority, status, plan_start_date, plan_end_date) OUTPUT INSERTED.project_id AS projectId, INSERTED.workspace_id AS workspaceId, INSERTED.name, INSERTED.description, INSERTED.priority, INSERTED.status, INSERTED.plan_start_date AS planStartDate, INSERTED.plan_end_date AS planEndDate, INSERTED.owner_nip AS ownerNip, INSERTED.created_at AS createdAt VALUES (@workspaceId, @name, @description, @ownerNip, @priority, N'planning', @planStartDate, @planEndDate)", [['workspaceId', workspaceIdType, workspaceId], ['name', nameType, name], ['description', textType, description], ['ownerNip', nipType, ownerNip], ['priority', sql.NVarChar(20), priority], ['planStartDate', sql.Date, planStartDate], ['planEndDate', sql.Date, planEndDate]]);
        if (project?.projectId) {
          for (const employeeNip of new Set(memberNips)) await query(tx, "INSERT INTO dbo.pms_project_member (project_id, employee_nip, role) VALUES (@projectId, @employeeNip, N'member')", [['projectId', workspaceIdType, project.projectId], ['employeeNip', nipType, employeeNip]]);
          await logWorkspaceEvent(tx, { workspaceId, projectId: project.projectId, actorNip: ownerNip, eventType: 'project_created', after: { name, priority, planStartDate, planEndDate, memberNips: [...new Set(memberNips)] } });
        }
        await tx.commit();
        return project || null;
      } catch (error) {
        try { await tx.rollback(); } catch {}
        throw error;
      }
    },
    async searchProjectMemberCandidates({ workspaceId, projectId = null, term, limit = 20 }) {
      const safeLimit = Math.max(1, Math.min(20, Number(limit) || 20));
      return query(pool, `SELECT TOP (${safeLimit}) e.NIP AS nip, e.Name AS name FROM dbo.hris_Employee e WHERE e.Name LIKE @name AND (@projectId IS NULL OR (EXISTS (SELECT 1 FROM dbo.pms_project p WHERE p.project_id = @projectId AND p.workspace_id = @workspaceId AND p.archived_at IS NULL) AND NOT EXISTS (SELECT 1 FROM dbo.pms_project_member pm WHERE pm.project_id = @projectId AND pm.employee_nip = e.NIP))) ORDER BY e.Name, e.NIP`, [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId], ['name', sql.NVarChar(100), `%${term}%`]]);
    },
    async listProjectMembers({ workspaceId, projectId }) {
      const projects = await query(pool, 'SELECT project_id FROM dbo.pms_project WHERE workspace_id = @workspaceId AND project_id = @projectId AND archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId]]);
      if (!projects.length) return null;
      return query(pool, 'SELECT pm.employee_nip AS nip, e.Name AS name FROM dbo.pms_project_member pm JOIN dbo.pms_project p ON p.project_id = pm.project_id JOIN dbo.hris_Employee e ON e.NIP = pm.employee_nip WHERE p.workspace_id = @workspaceId AND p.project_id = @projectId ORDER BY e.Name, e.NIP', [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId]]);
    },
    async addProjectMembers({ workspaceId, projectId, memberNips, actorNip = null }) {
      const tx = pool.transaction();
      await tx.begin();
      try {
        const project = await query(tx, 'SELECT project_id FROM dbo.pms_project WITH (UPDLOCK, HOLDLOCK) WHERE workspace_id = @workspaceId AND project_id = @projectId AND archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId]]);
        if (!project.length) { await tx.rollback(); return null; }
        for (const employeeNip of new Set(memberNips)) {
          const member = await query(tx, 'SELECT 1 AS isMember FROM dbo.pms_workspace_member WHERE workspace_id = @workspaceId AND employee_nip = @employeeNip AND archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['employeeNip', nipType, employeeNip]]);
          if (!member.length) await ensureWorkspaceMember(tx, { workspaceId, nip: employeeNip, actorNip });
          const already = await query(tx, 'SELECT 1 AS isMember FROM dbo.pms_project_member WITH (UPDLOCK, HOLDLOCK) WHERE project_id = @projectId AND employee_nip = @employeeNip', [['projectId', workspaceIdType, projectId], ['employeeNip', nipType, employeeNip]]);
          if (already.length) continue;
          await query(tx, "INSERT INTO dbo.pms_project_member (project_id, employee_nip, role) VALUES (@projectId, @employeeNip, N'member')", [['projectId', workspaceIdType, projectId], ['employeeNip', nipType, employeeNip]]);
          if (actorNip) await logWorkspaceEvent(tx, { workspaceId, projectId, actorNip, eventType: 'project_member_added', after: { nip: employeeNip } });
        }
        await tx.commit();
        return this.listProjectMembers({ workspaceId, projectId });
      } catch (error) {
        try { await tx.rollback(); } catch {}
        throw error;
      }
    },
    async updateWorkspaceName({ workspaceId, name, actorNip }) {
      const tx = pool.transaction();
      await tx.begin();
      try {
        const [before] = await query(tx, 'SELECT workspace_id AS workspaceId, name FROM dbo.pms_workspace WITH (UPDLOCK, HOLDLOCK) WHERE workspace_id = @workspaceId AND archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId]]);
        if (!before) { await tx.rollback(); return null; }
        const previous = String(before.name).trim();
        if (previous !== name) {
          await query(tx, 'UPDATE dbo.pms_workspace SET name = @name WHERE workspace_id = @workspaceId AND archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['name', nameType, name]]);
          await logWorkspaceEvent(tx, { workspaceId, actorNip, eventType: 'workspace_renamed', before: { name: previous }, after: { name } });
        }
        await tx.commit();
        return { workspaceId, name };
      } catch (error) {
        try { await tx.rollback(); } catch {}
        throw error;
      }
    },
    async updateProjectStatus({ workspaceId, projectId, status, actorNip }) {
      const tx = pool.transaction();
      await tx.begin();
      try {
        const [before] = await query(tx, 'SELECT project_id AS projectId, name, status FROM dbo.pms_project WITH (UPDLOCK, HOLDLOCK) WHERE workspace_id = @workspaceId AND project_id = @projectId AND archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId]]);
        if (!before) { await tx.rollback(); return null; }
        if (before.status !== status) {
          await query(tx, 'UPDATE dbo.pms_project SET status = @status WHERE workspace_id = @workspaceId AND project_id = @projectId AND archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId], ['status', sql.VarChar(20), status]]);
          await logWorkspaceEvent(tx, { workspaceId, projectId, actorNip, eventType: 'project_status_updated', before: { status: before.status }, after: { status } });
        }
        await tx.commit();
        return { projectId, name: before.name, status };
      } catch (error) {
        try { await tx.rollback(); } catch {}
        throw error;
      }
    },
    // Newest first. Covers workspace membership, project creation and status, and project member additions.
    async listWorkspaceActivity({ workspaceId, limit = 50 }) {
      const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
      return query(pool, `SELECT TOP (${safeLimit}) a.workspace_activity_id AS id, a.project_id AS projectId, RTRIM(p.name) AS projectName, a.actor_nip AS actorNip, RTRIM(e.Name) AS actorName, a.event_type AS eventType, a.before_json AS beforeJson, a.after_json AS afterJson, a.occurred_at AS occurredAt
        FROM dbo.pms_workspace_activity a
        LEFT JOIN dbo.pms_project p ON p.project_id = a.project_id
        LEFT JOIN dbo.hris_Employee e ON e.NIP = a.actor_nip
        WHERE a.workspace_id = @workspaceId
        ORDER BY a.occurred_at DESC, a.workspace_activity_id DESC`, [['workspaceId', workspaceIdType, workspaceId]]);
    },
    async listProjects({ workspaceId }) {
      return query(pool, 'SELECT project_id AS projectId, workspace_id AS workspaceId, name, description, status, owner_nip AS ownerNip, created_at AS createdAt FROM dbo.pms_project WHERE workspace_id = @workspaceId AND archived_at IS NULL ORDER BY project_id', [['workspaceId', workspaceIdType, workspaceId]]);
    },
    async listProjectTasks({ workspaceId, projectId }) {
      const tasks = await query(pool, "SELECT t.task_id AS taskId, t.title, t.description, t.status, t.priority, t.plan_start_date AS planStartDate, t.plan_end_date AS planEndDate, t.actual_start_at AS actualStartDate, t.actual_end_at AS actualEndDate, t.actual_start_reason AS actualStartReason, t.actual_end_reason AS actualEndReason, t.created_at AS createdAt, t.updated_at AS updatedAt, t.pic_nip AS picNip, e.Name AS picName, dep.NamaDepartemen AS picDepartment FROM dbo.pms_task t JOIN dbo.pms_project p ON p.project_id = t.project_id LEFT JOIN dbo.hris_Employee e ON e.NIP = t.pic_nip OUTER APPLY (SELECT TOP (1) RTRIM(m.NamaDepartemen) AS NamaDepartemen FROM dbo.MASCOSTCENTER m WHERE RTRIM(m.DepartID) = RTRIM(e.DepartID) ORDER BY m.compcode) dep WHERE p.workspace_id = @workspaceId AND p.project_id = @projectId AND p.archived_at IS NULL AND t.archived_at IS NULL ORDER BY t.plan_start_date, t.task_id", [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId]]);
      for (const task of tasks) task.picName = task.picName ? String(task.picName).trim() : null;
      for (const task of tasks) task.activities = await query(pool, 'SELECT task_activity_id AS activityId, actor_nip AS actorNip, event_type AS eventType, before_json AS beforeJson, after_json AS afterJson, occurred_at AS occurredAt FROM dbo.pms_task_activity WHERE task_id = @taskId ORDER BY occurred_at DESC, task_activity_id DESC', [['taskId', workspaceIdType, task.taskId]]);
      for (const task of tasks) task.evidence = await this.listTaskEvidence({ taskId: task.taskId });
      return tasks;
    },
    // Task evidence (dbo.pms_task_evidence, migration 006). The files are kept on disk by the server.
    async listTaskEvidence({ taskId }) {
      return query(pool, 'SELECT evidence_id AS id, original_name AS name, stored_name AS storedName, content_type AS type, size_bytes AS size, uploaded_by AS uploadedBy, uploaded_at AS uploadedAt FROM dbo.pms_task_evidence WHERE task_id = @taskId ORDER BY evidence_id', [['taskId', workspaceIdType, taskId]]);
    },
    async getTaskBasics({ workspaceId, projectId, taskId }) {
      const [task] = await query(pool, 'SELECT t.task_id AS taskId, t.status, t.pic_nip AS picNip FROM dbo.pms_task t JOIN dbo.pms_project p ON p.project_id = t.project_id WHERE t.task_id = @taskId AND t.project_id = @projectId AND p.workspace_id = @workspaceId AND p.archived_at IS NULL AND t.archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId], ['taskId', workspaceIdType, taskId]]);
      return task || null;
    },
    // Inserts only while the task still exists and has fewer than maxFiles files, so two uploads cannot exceed the limit together.
    async addTaskEvidence({ workspaceId, projectId, taskId, originalName, storedName, contentType, sizeBytes, uploadedBy, maxFiles }) {
      const [row] = await query(pool, 'INSERT INTO dbo.pms_task_evidence (task_id, original_name, stored_name, content_type, size_bytes, uploaded_by) OUTPUT INSERTED.evidence_id AS id, INSERTED.original_name AS name, INSERTED.stored_name AS storedName, INSERTED.content_type AS type, INSERTED.size_bytes AS size, INSERTED.uploaded_by AS uploadedBy, INSERTED.uploaded_at AS uploadedAt SELECT @taskId, @originalName, @storedName, @contentType, @sizeBytes, @uploadedBy WHERE EXISTS (SELECT 1 FROM dbo.pms_task t JOIN dbo.pms_project p ON p.project_id = t.project_id WHERE t.task_id = @taskId AND t.project_id = @projectId AND p.workspace_id = @workspaceId AND p.archived_at IS NULL AND t.archived_at IS NULL) AND (SELECT COUNT(*) FROM dbo.pms_task_evidence WHERE task_id = @taskId) < @maxFiles', [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId], ['taskId', workspaceIdType, taskId], ['originalName', sql.NVarChar(200), originalName], ['storedName', sql.VarChar(80), storedName], ['contentType', sql.VarChar(100), contentType], ['sizeBytes', sql.Int, sizeBytes], ['uploadedBy', nipType, uploadedBy], ['maxFiles', sql.Int, maxFiles]]);
      return row || null;
    },
    async getTaskEvidence({ taskId, evidenceId }) {
      const [row] = await query(pool, 'SELECT evidence_id AS id, original_name AS name, stored_name AS storedName, content_type AS type, size_bytes AS size FROM dbo.pms_task_evidence WHERE evidence_id = @evidenceId AND task_id = @taskId', [['evidenceId', workspaceIdType, evidenceId], ['taskId', workspaceIdType, taskId]]);
      return row || null;
    },
    async deleteTaskEvidence({ taskId, evidenceId }) {
      const [row] = await query(pool, 'DELETE FROM dbo.pms_task_evidence OUTPUT DELETED.stored_name AS storedName WHERE evidence_id = @evidenceId AND task_id = @taskId', [['evidenceId', workspaceIdType, evidenceId], ['taskId', workspaceIdType, taskId]]);
      return row || null;
    },
    async createProjectTask({ workspaceId, projectId, title, description = '', planStartDate, planEndDate, picNip = null, priority = 'medium', actorNip = null }) {
      const tx = pool.transaction(); await tx.begin();
      try {
        const [task] = await query(tx, "INSERT INTO dbo.pms_task (project_id, title, description, priority, status, plan_start_date, plan_end_date, pic_nip) OUTPUT INSERTED.task_id AS taskId, INSERTED.title, INSERTED.description, INSERTED.status, INSERTED.priority, INSERTED.plan_start_date AS planStartDate, INSERTED.plan_end_date AS planEndDate, INSERTED.pic_nip AS picNip SELECT @projectId, @title, @description, @priority, N'pending', @planStartDate, @planEndDate, @picNip WHERE EXISTS (SELECT 1 FROM dbo.pms_project WHERE workspace_id = @workspaceId AND project_id = @projectId AND archived_at IS NULL)", [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId], ['title', sql.NVarChar(250), title], ['description', textType, description], ['priority', sql.NVarChar(20), priority], ['planStartDate', sql.Date, planStartDate], ['planEndDate', sql.Date, planEndDate], ['picNip', nipType, picNip]]);
        if (!task) { await tx.rollback(); return null; }
        if (picNip) {
          await ensureWorkspaceMember(tx, { workspaceId, nip: picNip, actorNip });
          await ensureProjectMember(tx, { projectId, nip: picNip });
        }
        if (actorNip) await logTaskEvent(tx, { taskId: task.taskId, actorNip, eventType: 'created', after: { title, priority, planStartDate, planEndDate, picNip } });
        await tx.commit(); return task;
      } catch (error) { try { await tx.rollback(); } catch {} throw error; }
    },
    // Records only the fields that actually changed, so the activity log stays readable.
    async updateProjectTask({ workspaceId, projectId, taskId, title, description = '', planStartDate, planEndDate, picNip = null, keepPic = false, priority = null, actorNip = null }) {
      const tx = pool.transaction(); await tx.begin();
      const ids = [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId], ['taskId', workspaceIdType, taskId]];
      try {
        const [before] = await query(tx, 'SELECT t.title, t.description, t.plan_start_date AS planStartDate, t.plan_end_date AS planEndDate, t.pic_nip AS picNip, t.priority FROM dbo.pms_task t WITH (UPDLOCK, HOLDLOCK) JOIN dbo.pms_project p ON p.project_id = t.project_id WHERE t.task_id = @taskId AND t.project_id = @projectId AND p.workspace_id = @workspaceId AND p.archived_at IS NULL AND t.archived_at IS NULL', ids);
        if (!before) { await tx.rollback(); return null; }
        if (picNip && !keepPic) {
          await ensureWorkspaceMember(tx, { workspaceId, nip: picNip, actorNip });
          await ensureProjectMember(tx, { projectId, nip: picNip });
        }
        const [task] = await query(tx, 'UPDATE t SET title = @title, description = @description, plan_start_date = @planStartDate, plan_end_date = @planEndDate, pic_nip = CASE WHEN @keepPic = 1 THEN t.pic_nip ELSE @picNip END, priority = COALESCE(@priority, t.priority), updated_at = SYSUTCDATETIME() OUTPUT INSERTED.task_id AS taskId, INSERTED.title, INSERTED.description, INSERTED.status, INSERTED.priority, INSERTED.plan_start_date AS planStartDate, INSERTED.plan_end_date AS planEndDate, INSERTED.pic_nip AS picNip FROM dbo.pms_task t JOIN dbo.pms_project p ON p.project_id = t.project_id WHERE t.task_id = @taskId AND t.project_id = @projectId AND p.workspace_id = @workspaceId AND p.archived_at IS NULL AND t.archived_at IS NULL', [...ids, ['title', sql.NVarChar(250), title], ['description', textType, description], ['planStartDate', sql.Date, planStartDate], ['planEndDate', sql.Date, planEndDate], ['picNip', nipType, picNip], ['keepPic', sql.Bit, keepPic ? 1 : 0], ['priority', sql.NVarChar(20), priority]]);
        if (!task) { await tx.rollback(); return null; }
        const pick = row => ({ title: row.title, description: row.description ?? '', planStartDate: dayString(row.planStartDate), planEndDate: dayString(row.planEndDate), picNip: row.picNip ?? null, priority: row.priority });
        const beforeState = pick(before);
        const afterState = pick(task);
        const changed = Object.keys(afterState).filter(key => beforeState[key] !== afterState[key]);
        if (actorNip && changed.length) await logTaskEvent(tx, { taskId, actorNip, eventType: changed.includes('picNip') ? 'assignment_changed' : changed.every(key => key === 'planStartDate' || key === 'planEndDate') ? 'schedule_changed' : 'updated', before: Object.fromEntries(changed.map(key => [key, beforeState[key]])), after: Object.fromEntries(changed.map(key => [key, afterState[key]])) });
        await tx.commit();
        return task;
      } catch (error) { try { await tx.rollback(); } catch {} throw error; }
    },
    async deleteProjectTask({ workspaceId, projectId, taskId, actorNip = null }) {
      const tx = pool.transaction(); await tx.begin();
      try {
        const [deleted] = await query(tx, 'UPDATE t SET archived_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME() OUTPUT INSERTED.task_id AS taskId, DELETED.title AS title FROM dbo.pms_task t JOIN dbo.pms_project p ON p.project_id = t.project_id WHERE t.task_id = @taskId AND t.project_id = @projectId AND p.workspace_id = @workspaceId AND p.archived_at IS NULL AND t.archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId], ['taskId', workspaceIdType, taskId]]);
        if (!deleted) { await tx.rollback(); return false; }
        if (actorNip) await logTaskEvent(tx, { taskId, actorNip, eventType: 'updated', before: { title: deleted.title }, after: { deleted: true } });
        await tx.commit();
        return true;
      } catch (error) { try { await tx.rollback(); } catch {} throw error; }
    },
    async updateTaskCompletion({ workspaceId, projectId, taskId, actorNip, status, actualStartDate = null, actualEndDate, actualStartReason = null, actualEndReason = null }) {
      const tx = pool.transaction(); await tx.begin();
      try {
        const [before] = await query(tx, 'SELECT t.task_id AS taskId, t.status, t.actual_end_at AS actualEndDate, t.actual_start_at AS actualStartDate, t.actual_start_reason AS actualStartReason, t.actual_end_reason AS actualEndReason FROM dbo.pms_task t WITH (UPDLOCK, HOLDLOCK) JOIN dbo.pms_project p ON p.project_id = t.project_id WHERE t.task_id = @taskId AND t.project_id = @projectId AND p.workspace_id = @workspaceId AND p.archived_at IS NULL AND t.archived_at IS NULL', [['workspaceId', workspaceIdType, workspaceId], ['projectId', workspaceIdType, projectId], ['taskId', workspaceIdType, taskId]]);
        if (!before) { await tx.rollback(); return null; }
        const oldDate = before.actualEndDate ? new Date(before.actualEndDate).toISOString().slice(0, 10) : null;
        const oldStart = before.actualStartDate ? new Date(before.actualStartDate).toISOString().slice(0, 10) : null;
        const oldStartReason = before.actualStartReason ?? null, oldEndReason = before.actualEndReason ?? null;
        if (before.status === toDbStatus(status) && oldDate === actualEndDate && oldStart === actualStartDate && oldStartReason === actualStartReason && oldEndReason === actualEndReason) { await tx.commit(); return before; }
        const [task] = await query(tx, 'UPDATE dbo.pms_task SET status = @status, actual_start_at = @actualStartDate, actual_end_at = @actualEndDate, actual_start_reason = @actualStartReason, actual_end_reason = @actualEndReason, updated_at = SYSUTCDATETIME() OUTPUT INSERTED.task_id AS taskId, INSERTED.status, INSERTED.priority, INSERTED.actual_start_at AS actualStartDate, INSERTED.actual_end_at AS actualEndDate, INSERTED.actual_start_reason AS actualStartReason, INSERTED.actual_end_reason AS actualEndReason WHERE task_id = @taskId AND project_id = @projectId', [['taskId', workspaceIdType, taskId], ['projectId', workspaceIdType, projectId], ['status', sql.NVarChar(40), toDbStatus(status)], ['actualStartDate', sql.Date, actualStartDate], ['actualEndDate', sql.Date, actualEndDate], ['actualStartReason', sql.NVarChar(500), actualStartReason], ['actualEndReason', sql.NVarChar(500), actualEndReason]]);
        await query(tx, "INSERT INTO dbo.pms_task_activity (task_id, actor_nip, event_type, before_json, after_json, occurred_at) VALUES (@taskId, @actorNip, N'status_changed', @beforeJson, @afterJson, SYSUTCDATETIME())", [['taskId', workspaceIdType, taskId], ['actorNip', nipType, actorNip], ['beforeJson', textType, JSON.stringify({ status: before.status, actualStartDate: oldStart, actualEndDate: oldDate, actualStartReason: oldStartReason, actualEndReason: oldEndReason })], ['afterJson', textType, JSON.stringify({ status: toDbStatus(status), actualStartDate, actualEndDate, actualStartReason, actualEndReason })]]);
        await tx.commit(); return task || null;
      } catch (error) { try { await tx.rollback(); } catch {} throw error; }
    }
  };
}

module.exports = { createPmsStore };
