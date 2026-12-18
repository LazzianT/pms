# Workspace Dashboard Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore the Workspace Overview composition from the reference image using real workspace/project data and honest empty states for unavailable task/activity data.

**Architecture:** Extend the existing API-backed Workspace page, preserving workspace selection and CRUD flows. Derive only the project count and rows from the selected workspace response; unsupported metrics, task, and activity areas remain visually present with explicit unavailable/empty states. No backend or schema changes.

**Tech Stack:** React 19, CSS, Node built-in test runner, existing Lucide React icons and local Plus Jakarta Sans.

**Spec:** `docs/superpowers/specs/2026-12-08-workspace-dashboard-data-design.md`

## Global Constraints

- Keep the reference hierarchy: top breadcrumb/actions, welcome message and supplied illustration, four summary metrics, project table, upcoming tasks, recent activity.
- Use selected workspace data from the existing authenticated workspace API.
- Show real workspace/project counts and project name/status/description where available.
- Keep tasks, activity, progress, assignees, due dates and other unavailable data areas as structured empty states or explicit “Belum tersedia” values; never restore old sample values.
- Keep workspace selection/create/member/project workflows functional, with owner/member controls and canonical API refreshes.
- Preserve current typography, SVG icon style, accessibility, mobile behavior, and login/session/business logic.
- Do not add task, activity, project progress, dates, assignments, reporting or statistics APIs.
- Do not invent names, tasks, people, activity, totals or project metadata.

## Review Focus

- No workspace selected: dashboard remains composed and clearly guides user to select/create; test workspace list/create alongside dashboard.
- Workspace has zero projects: project count is zero, project table shows empty state; test zero-project response.
- Project fields absent/nullable: avoid fabricated status/description values or crashes; test nullable descriptions/status rendering.
- Member role: project/member operations remain read-only while dashboard data is visible; test owner vs member controls.
- Narrow viewport: no horizontal document overflow or clipped dashboard panels; preserve table-local horizontal scroll and test mobile CSS/source constraints.

---

## File Map

- Modify `client/WorkspacePage.jsx`: retain CRUD flow and add reference dashboard with real project data and unavailable/empty sections.
- Modify `client/styles.css`: adapt existing visual styles to dashboard sections and empty states; preserve mobile and reduced-motion rules.
- Modify `client/workspace.test.js`: replace obsolete CRUD-only assertions where necessary; cover dashboard data provenance, empty states and retained workflows.

## Task 1: Restore reference dashboard with truthful data

**Files:**
- Modify `client/WorkspacePage.jsx`
- Modify `client/styles.css`
- Modify `client/workspace.test.js`

**Interfaces:**
- Consume existing authenticated `/api/workspaces` and `/api/workspaces/:workspaceId` responses. Workspace shape `{ id, name, description, role, members: [{ nip, role }], projects: [...] }`; project shape `{ id, workspaceId, name, description, ownerNip, status }`.
- Do not add or change server API contracts.
- Keep existing workspace CRUD controls accessible on the dashboard.

- [ ] **Step 1: Write failing dashboard behavior tests**: dashboard composition includes welcome/illustration, summary row, project section, tasks section, activity section; project count and rows derive from API response; no hard-coded project/task/activity samples; unavailable task metrics and sections show explicit empty/unavailable text; workspace selection/create and owner/member controls remain.
- [ ] **Step 2: Run `node --test client/workspace.test.js`; verify newly added dashboard assertions fail against current CRUD-only page.**
- [ ] **Step 3: Implement dashboard composition** in `client/WorkspacePage.jsx`: keep “Selamat pagi!” without fabricated person name; show selected workspace's project count under “Proyek”; mark task metrics “Belum tersedia”; list real project name/status/description and show empty project state if none; retain workspace picker/create, add/remove member for owner, project create for owner; render upcoming-task and activity panels with clear Indonesian empty-state copy.
- [ ] **Step 4: Refine only workspace CSS** to match reference hierarchy at desktop and mobile; retain existing local font, icon system, focus visibility, reduced-motion, and table-local scrolling. No fake progress bars, avatars, dates or sample rows.
- [ ] **Step 5: Run `node --test client/workspace.test.js`; verify dashboard tests pass.**
- [ ] **Step 6: Run `node --test client/workspace.test.js client/login.test.js`; verify all pass and login tests unchanged.**

## Verification

- [ ] Run `npm test` only after API/storage tests have been stabilized; because prior test runs showed possible parallel state interference, also run server test files sequentially with `node --test server/auth.test.js`, `node --test server/pms-store.test.js`, `node --test server/index.test.js` if the concurrent suite reports an isolated failure.
- [ ] Run `npm run build`; verify success and record any pre-existing bundle warning.
- [ ] Inspect desktop and mobile render if browser session permits; if it requires authenticated seeded SQL data and no test fixture exists, report the limitation rather than inventing data.
