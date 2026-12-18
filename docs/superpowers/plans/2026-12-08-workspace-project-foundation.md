# Workspace and Project Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let an authenticated employee create a private workspace, manage its owner/member list, and create/read projects persisted in SQL Server.

**Architecture:** Keep Express and signed-session authentication. Add an injected PMS persistence boundary for tests and SQL Server production storage, backed by an operator-run migration; enforce membership and roles in server queries. Replace static workspace examples with API-backed list/detail/create forms and empty states.

**Tech Stack:** Node.js, Express 5, `mssql`, React 19, React Router, SQL Server, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-08-workspace-project-foundation-design.md`

## Global Constraints

- Session NIP is the actor identity; never accept actor NIP from request payloads.
- Workspace starts private; creator is owner and initial member; roles are `owner` and `member`.
- Only current workspace members read workspace/projects; owner manages members and creates projects; members read only.
- HRIS is read-only. Store NIP as text. Do not expose birth dates or credentials.
- Project belongs to exactly one workspace; fields are required trimmed name, optional description, current-session owner NIP, default `planning`, timestamps, archived flag.
- Use parameterized SQL, backend authorization on every route, safe errors, transaction for workspace + owner creation.
- Do not auto-mutate schema on application start. Do not alter login/session semantics or HRIS.
- Do not show fabricated sample business data; use canonical API data and explicit loading/empty/error states.
- Keep Indonesian UI copy, responsive behavior, visible focus and current visual system.

## Review Focus

- A forged actor NIP or guessed workspace/project ID must not grant access; test session-derived actor and member scoping in API tests.
- Removing membership must immediately revoke subsequent reads; test read before and after removal.
- Concurrent duplicate membership/project inserts must return conflict without duplicate rows; test persistence constraint mapping.
- Leading-zero NIP must survive member lookup/storage; test `00123` exactly.
- SQL/HRIS failures must not leak details or partially create a workspace; test sanitized response and transaction rollback.

---

## File Map

- Create `server/pms-store.js`: SQL-backed persistence operations and membership/project queries.
- Create `server/migrations/001_workspace_project_foundation.sql`: repeatable PMS-only schema migration.
- Modify `server/index.js`: inject persistence/employee lookup; session guard and routes.
- Modify `server/index.test.js`: HTTP acceptance tests using injected in-memory fake store and HRIS lookup.
- Modify `client/WorkspacePage.jsx`: API-backed workspace list/detail and forms; remove static data.
- Modify `client/styles.css`: minimally style list, member/project forms, states responsively, scoped to workspace.
- Modify or create `client/workspace.test.js`: assert business UI flows and preserve visual/accessibility requirements.
- Modify `README.md` or create `server/migrations/README.md`: operator migration and rollback instructions, only if a README is present/useful.

## Task 1: SQL schema and PMS persistence

**Files:**
- Create `server/migrations/001_workspace_project_foundation.sql`
- Create `server/pms-store.js`
- Test: `server/pms-store.test.js`

**Interfaces:**
- Produces `createPmsStore({ pool, sql })` with `listWorkspaces(nip)`, `createWorkspace({ name, description, ownerNip })`, `getWorkspace({ workspaceId, nip })`, `addMember({ workspaceId, nip, role })`, `removeMember({ workspaceId, nip })`, `createProject({ workspaceId, name, description, ownerNip })`, and `listProjects({ workspaceId })`.
- Persistence operations return safe row objects; membership-checked access returns `null` when the actor is not a member. Store does not decide the requesting actor; caller supplies the verified session NIP.
- Employee existence stays an injected function in `server/index.js`, using the existing `getEmployee` HRIS read path.

- [ ] **Step 1: Write failing store tests** for owner/member workspace creation/listing, NIP leading zeros, inaccessible workspace null, project workspace scoping, duplicate constraint propagation, and rollback if owner membership insert fails.
- [ ] **Step 2: Run `node --test server/pms-store.test.js`; verify failures identify missing store/migration behavior.**
- [ ] **Step 3: Add idempotent SQL Server migration** creating `pms_workspaces`, `pms_workspace_members`, `pms_projects`; enforce required fields, role/status/visibility checks, composite member PK, workspace FKs, and case-insensitive active project-name uniqueness. Include transaction and no HRIS modifications.
- [ ] **Step 4: Implement `createPmsStore`** with parameterized queries, transactionally create workspace plus owner membership, scope workspace/project reads, and prevent last-owner removal atomically.
- [ ] **Step 5: Run `node --test server/pms-store.test.js`; verify all store tests pass.**
- [ ] **Step 6: Document migration execution, backup and rollback** in `server/migrations/README.md`; clarify startup does not run migrations.

## Task 2: Authenticated, authorized API

**Files:**
- Modify `server/index.js`
- Modify `server/index.test.js`

**Interfaces:**
- Extend `createApp({ secret, queryEmployee, pmsStore })`; when `pmsStore` is omitted, create SQL pool-backed store using existing DB connection configuration.
- Routes: `GET/POST /api/workspaces`, `GET /api/workspaces/:workspaceId`, `POST/DELETE /api/workspaces/:workspaceId/members/:nip` (POST uses body `{ nip }`), `GET/POST /api/workspaces/:workspaceId/projects`.
- Actor NIP comes only from signed cookie. Responses use the spec status mapping and JSON safe summaries.

- [ ] **Step 1: Write failing HTTP tests** for unauthenticated requests; create owner/member transaction result; member-scoped list/detail; forged actor NIP ignored; owner-only add/remove/project create; last owner rejected; unknown and duplicate NIP; project duplicate; invalid/oversized input; inaccessible ID; and sanitized HRIS/SQL failures.
- [ ] **Step 2: Run `node --test server/index.test.js`; verify new tests fail before implementation.**
- [ ] **Step 3: Implement session middleware for these routes** using `verifySignedSession` and the `pms_session` cookie; never duplicate or change login behavior.
- [ ] **Step 4: Implement routes** with exact validation limits: workspace/project name 1-120 chars after trim; description optional, max 2000 chars; NIP 1-30 digits preserving leading zeros. HRIS existence lookup required before member insert. Map uniqueness to 409; dependency failures to sanitized 503.
- [ ] **Step 5: Run `node --test server/index.test.js server/pms-store.test.js`; verify all pass.**
- [ ] **Step 6: Run `node --test server/auth.test.js`; verify existing auth behavior remains unchanged.**

## Task 3: Workspace UI backed by API

**Files:**
- Modify `client/WorkspacePage.jsx`
- Modify `client/styles.css`
- Modify `client/workspace.test.js`

**Interfaces:**
- Keep `/workspace` route and initial `/api/auth/me` check.
- Consume `GET /api/workspaces`; create workspace with `POST /api/workspaces` body `{ name, description }`.
- Select workspace via `GET /api/workspaces/:workspaceId`; add/remove member via member routes; list/create projects via project routes.
- Use workspace response shape `{ id, name, description, role, members: [{ nip, role }], projects: [...] }`; project shape `{ id, workspaceId, name, description, ownerNip, status }`.

- [ ] **Step 1: Write failing UI source/render tests** for workspace empty/list/create, select detail, owner controls, member read-only state, add/remove member, project empty/create, and loading/error/success feedback.
- [ ] **Step 2: Run `node --test client/workspace.test.js`; verify the API-backed behavior is absent.**
- [ ] **Step 3: Replace static dashboard records with workspace list/detail flow**; show workspace creation first if empty, member management for owners, project creation for owners, and empty states. All successful mutations refresh from API data. Remove sample stats/projects/tasks/activity rather than presenting fabricated values.
- [ ] **Step 4: Add scoped CSS** for forms, member/project list, empty/loading/error/success states, focus and mobile layout; keep login styles unchanged and honor reduced-motion.
- [ ] **Step 5: Run `node --test client/workspace.test.js client/login.test.js`; verify UI tests pass and login tests remain unchanged.**

## Task 4: Integration verification

**Files:**
- Test all changed server/client files; optionally add SQL Server integration test only when a configured test DB exists.

**Interfaces:**
- No new public interfaces.

- [ ] **Step 1: Run `npm test`; verify every test passes.**
- [ ] **Step 2: Run `npm run build`; verify build succeeds.**
- [ ] **Step 3: Inspect migration manually** for idempotence, transaction boundaries, constraints, and absence of HRIS DDL.
- [ ] **Step 4: If SQL Server test environment is configured, apply migration twice and exercise create/list/member/project access; otherwise state DB integration remains unverified.**
- [ ] **Step 5: Review diff** to confirm login/session code and unrelated files are untouched; report files, tests, and any limits.
