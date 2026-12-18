# Project Tasks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add project detail pages where workspace owners manage planned tasks and workspace members update completion with an immutable activity history.

**Architecture:** Reuse existing `dbo.pms_task` and `dbo.pms_task_activity` tables. Add authenticated workspace-scoped task API operations in the existing Express/store pattern, then render project details through a nested React Router route and the existing workspace shell/styles.

**Tech Stack:** Node.js built-in test runner, Express 5, React 19, React Router 7, SQL Server (`mssql`), existing CSS and Lucide icons.

**Spec:** `docs/superpowers/specs/2026-12-09-project-tasks-design.md`

## Global Constraints

- No added dependencies.
- Only workspace owners create, edit, or delete tasks; all workspace members can view tasks and update completion status/date.
- Task plan dates must be valid dates and finish cannot precede start; `done` requires actual finish date.
- Record immutable before/after activity snapshots in the same transaction as actual status/date updates; no-op updates create no event.
- Reopening a task clears current actual finish, retaining old history.
- Reuse existing SQL Server tables; no project table recreation or speculative migration.
- Provide loading, empty, validation, and error states; responsive and reduced-motion-compatible UI.

## Review Focus

- Non-member or cross-workspace project/task IDs must not expose or mutate tasks; pin API tests.
- Members must not use owner CRUD; pin 403 tests for create/update/delete.
- Invalid, reversed, or impossible calendar dates and done-without-date must fail; pin 400 tests.
- Same-value status/date update must not append history; pin store/API test.
- Reopening must clear current actual date but preserve the prior snapshot; pin transaction test.

---

### Task 1: SQL store task operations

**Files:**
- Modify: `server/pms-store.js`
- Test: `server/pms-store.test.js`

**Interfaces:**
- Produces `listProjectTasks({ workspaceId, projectId })`, `createProjectTask({ workspaceId, projectId, title, description, planStartDate, planEndDate })`, `updateProjectTask({ workspaceId, projectId, taskId, title, description, planStartDate, planEndDate })`, `deleteProjectTask({ workspaceId, projectId, taskId })`, and `updateTaskCompletion({ workspaceId, projectId, taskId, actorNip, status, actualEndDate })`.
- Return `null` for task/project outside workspace; return task with `activities` for listing.

- [ ] **Step 1: Add failing store tests** for task listing via `dbo.pms_task` + `dbo.pms_task_activity`, owner-operated task persistence, completion snapshots, no-op suppression, reopen preserving prior activity, and rollback if audit insert fails.
- [ ] **Step 2: Run** `node --test --test-name-pattern="project task" server/pms-store.test.js`; confirm new assertions fail.
- [ ] **Step 3: Implement the five methods** using bound `sql.BigInt`, `sql.NVarChar`, `sql.Date`, and transactions for create/edit/delete/status+activity. Scope every query to the matching project/workspace and active task. Store activity event types as `completion_updated`; before/after snapshots contain status and `actualEndDate`.
- [ ] **Step 4: Run** `node --test server/pms-store.test.js`; expect all tests pass.

### Task 2: Authenticated task API and authorization

**Files:**
- Modify: `server/index.js`
- Test: `server/index.test.js`

**Interfaces:**
- Routes under `/api/workspaces/:workspaceId/projects/:projectId/tasks`.
- `GET` lists tasks for any workspace member; `POST` creates task for owner; `PATCH /:taskId` lets owner edit task metadata or any member update completion; `DELETE /:taskId` owner-only.
- Completion payload: `{ status: 'done' | 'planning', actualEndDate: 'YYYY-MM-DD' | null }`.

- [ ] **Step 1: Add failing API tests** for unauthenticated access, member listing/completion, owner-only CRUD, project/workspace isolation, invalid dates, missing actual date, no-op update, and reopen history.
- [ ] **Step 2: Run** `node --test --test-name-pattern="project task API" server/index.test.js`; confirm failures.
- [ ] **Step 3: Add strict request validation and route handlers**. Derive actor NIP from the signed session; verify workspace membership and role, never trust role/actor from request JSON. Map absent resources to 404 and preserve generic server failures.
- [ ] **Step 4: Run** `node --test server/index.test.js`; expect all tests pass.

### Task 3: Project detail navigation and task UI

**Files:**
- Modify: `client/main.jsx`
- Modify: `client/WorkspacePage.jsx`
- Modify: `client/styles.css`
- Test: `client/workspace.test.js`

**Interfaces:**
- Route: `/workspace/:workspaceId/projects/:projectId`.
- Reuse workspace session/navigation; project detail fetches the authorized task endpoint.

- [ ] **Step 1: Add failing UI/source tests** for keyboard-accessible project links, task detail route, owner-only task editor/delete, member completion/date controls, activity history, and loading/empty/error states.
- [ ] **Step 2: Run** `node --test --test-name-pattern="project detail|project task" client/workspace.test.js`; confirm failures.
- [ ] **Step 3: Implement the route and minimal UI**: link project names; show planned date range, status, actual finish, activity snapshots; provide owner create/edit/delete controls and member completion/date controls. Keep controls accessible and use existing visual patterns.
- [ ] **Step 4: Run** `node --test client/workspace.test.js`; expect all tests pass.

### Task 4: Full verification

**Files:** none beyond Tasks 1–3.

- [ ] **Step 1: Run** `npm test`; expect all tests pass, noting only independently confirmed pre-existing failures.
- [ ] **Step 2: Run** `npm run build`; expect successful production build.
- [ ] **Step 3: Review diff** for unintended migration, dependency, or unrelated changes; test a browser click-through if a local browser is available.
