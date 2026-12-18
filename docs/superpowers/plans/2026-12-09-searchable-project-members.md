# Searchable Project Members Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Search HRIS employees by name, select project members, persist them, and exclude existing project members from subsequent searches.

**Architecture:** Add authenticated owner-only search and project-member management endpoints backed by the PMS store, with parameterized HRIS lookup and existing-member exclusion. Add a project-member relation, persist selected NIPs in the existing project creation transaction, and expose a searchable picker in project creation and management of saved projects.

**Tech Stack:** Existing Express, React, SQL Server (`mssql`), Node test runner. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-09-searchable-project-members-design.md`

## Global Constraints

- No new dependencies.
- Search starts at 2 characters; display name and NIP; limit results to 20.
- SQL search input must be parameterized.
- Only authenticated workspace owners may search/add members.
- Preserve existing project-creation route and add workspace memberships as before.
- Existing project members and duplicate selections must not appear/add twice.

## Review Focus

- Query has fewer than 2 characters: return no results and do not run broad HRIS search; test endpoint.
- Search contains SQL wildcard/injection characters: treat as bound input; test store query and params.
- Employee already assigned or selected twice: omit from results and insert once; test store and UI.
- Concurrent create attempts: uniqueness constraint rejects duplicate project membership; test migration constraint and transaction rollback.
- Non-owner or unauthenticated caller: deny search; test route status and ensure query is not called.

---

### Task 1: Project-member persistence and HRIS search store methods

**Files:**
- Create: `server/migrations/002_project_members.sql`
- Modify: `server/pms-store.js`
- Test: `server/pms-store.test.js`

**Interfaces:**
- Produces `searchProjectMemberCandidates({ workspaceId, projectId, term, limit })`, returning `{ nip, name }[]`.
- Produces `addProjectMembers({ workspaceId, projectId, memberNips })`, validating project/workspace association and inserting unique member NIPs transactionally.
- Produces `createProject(...)` that inserts unique member NIPs into project relation within its existing transaction.

- [ ] **Step 1: Add failing store tests** for parameterized name search, workspace membership restriction, exclusion of members already in the target project, candidate limit 20, and duplicate NIP insertion only once.
- [ ] **Step 2: Run** `node --test --test-name-pattern="project member search|project member persistence" server/pms-store.test.js`; confirm failure.
- [ ] **Step 3: Add migration** with `dbo.pms_project_member` (project_id, employee_nip, created_at), primary key `(project_id, employee_nip)`, foreign key to `dbo.pms_project`, and an index on employee_nip.
- [ ] **Step 4: Implement store search** as parameterized `hris_Employee` name `LIKE` search, joined to active workspace members, excluding existing project members, ordered by name/NIP, capped at 20. Bind `term` as `NVarChar(100)` with `%term%` formed in application code.
- [ ] **Step 5: Persist** distinct selected NIPs to `pms_project_member` in the `createProject` transaction, while retaining current workspace membership behavior; transaction rollback handles insertion failure.
- [ ] **Step 6: Run focused store tests**; confirm pass.

### Task 2: Owner-authorized search endpoint

**Files:**
- Modify: `server/index.js`
- Test: `server/index.test.js`

**Interfaces:**
- Adds `GET /api/workspaces/:workspaceId/projects/:projectId/member-candidates?q=...` returning `[{ nip, name }]`.
- Search requires a query of at least 2 characters; shorter input returns `[]` without querying HRIS.

- [ ] **Step 1: Add failing route tests** for anonymous 401, non-owner 403, short query empty result, authorized search parameters, and unknown project/workspace denial.
- [ ] **Step 2: Run** `node --test --test-name-pattern="project member candidate search" server/index.test.js`; confirm failure.
- [ ] **Step 3: Implement** endpoint using existing authentication/workspace authorization and store method. Validate positive IDs, trim query, cap input length at 100, return no results under 2 characters.
- [ ] **Step 4: Run focused route tests**; confirm pass.

### Task 3: Persisted project-member management endpoint

**Files:**
- Modify: `server/index.js`
- Modify: `server/pms-store.js`
- Test: `server/index.test.js`
- Test: `server/pms-store.test.js`

**Interfaces:**
- Adds `POST /api/workspaces/:workspaceId/projects/:projectId/members` with `{ memberNips: string[] }`; owner-only; returns the updated `{ nip, name }[]` member list or the established error response.
- Uses `addProjectMembers({ workspaceId, projectId, memberNips })` and shared candidate query to reject non-workspace employees and prevent duplicates.

- [ ] **Step 1: Add failing store/route tests** for valid additions, existing-member exclusion, wrong workspace/project pairing, non-owner denial, and duplicate submission idempotence.
- [ ] **Step 2: Run focused tests**; confirm failure.
- [ ] **Step 3: Implement transaction-safe store insertion**; verify project belongs to workspace and each selected NIP is a workspace member before insert. Keep the unique key as concurrency guard.
- [ ] **Step 4: Implement owner-authorized POST endpoint**; validate body and cap at 100 NIPs, return updated members.
- [ ] **Step 5: Run focused tests**; confirm pass.

### Task 4: Searchable member picker in project modal and saved project management

**Files:**
- Modify: `client/WorkspacePage.jsx`
- Modify: `client/styles.css`
- Test: `client/workspace.test.js`

**Interfaces:**
- Project form stores selected NIPs as repeated `memberNips` values, then sends a deduplicated array in existing POST body.
- Search results use the route from Task 2; selected rows show employee name and NIP and can be removed before submit.
- Existing project detail exposes a Manage members action using Task 3 endpoint; candidate results exclude persisted members.

- [ ] **Step 1: Add failing UI/source tests** for debounced-or-explicit search after 2 characters, name+NIP rendering, selection, duplicate prevention, removal, and submitted `memberNips` array. Choose explicit search-on-input with request cancellation/stale-result guard only if needed; avoid introducing a debounce dependency.
- [ ] **Step 2: Run** `node --test --test-name-pattern="searchable project member picker" client/workspace.test.js`; confirm failure.
- [ ] **Step 3: Replace free-text `memberNipsText` field** with controlled query/results/selected state. Fetch candidates after 2 trimmed characters; render keyboard-selectable results and selected removable chips; clear query on selection and exclude selected NIPs client-side too.
- [ ] **Step 4: Adapt submit** to append selected NIPs under the existing `memberNips` request property. Reset picker state when project modal closes or successful submit occurs.
- [ ] **Step 5: Add compact responsive styles** with visible focus, accessible labels/status, and dropdown containment inside modal.
- [ ] **Step 6: Run focused UI tests**; confirm pass.

### Task 5: Full verification

**Files:** Existing project test/build targets.

- [ ] **Step 1: Run** `npm test`; all tests pass.
- [ ] **Step 2: Run** `npm run build`; build succeeds.
- [ ] **Step 3: Review changed files and migration query/constraints; report browser visual verification status.**
