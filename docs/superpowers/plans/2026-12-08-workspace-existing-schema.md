# Existing Database Workspace Compatibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist and read workspaces and memberships through the existing singular SQL Server tables without changing database schema or data.

**Architecture:** Adapt `createPmsStore` queries and alias existing columns to preserve API shapes. Keep workspace creation and owner membership transactional; represent private access with existing `restricted` visibility and membership removal with `archived_at`. Leave project writes deferred because the live schema requires form values not currently collected.

**Tech Stack:** Node.js, `mssql`, SQL Server, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-08-workspace-existing-schema-design.md`

## Global Constraints

- No schema migration or mutation.
- Preserve current API response shapes and NIP strings, including leading zeroes.
- Do not create projects or invent priority/date values.
- Parameterize SQL; do not expose SQL errors or credentials.

## Review Focus

- Workspace private visibility: insert must use allowed `restricted` value.
- Identity mapping: `bigint` workspace IDs must not be truncated to SQL `int` in SQL parameters.
- Membership lifecycle: archived memberships must not grant access; removal must soft-archive, not delete.
- Existing projects: workspace detail must query singular `pms_project` and ignore archived records.
- NIP values: `employee_nip` mapping must preserve leading zeroes.

---

### Task 1: Adapt workspace and membership persistence

**Files:**
- Modify: `server/pms-store.js`
- Test: `server/pms-store.test.js`

**Interfaces:**
- Keep all existing `createPmsStore` method signatures and return shapes unchanged.
- Workspace rows map `owner_nip`/`employee_nip` and singular table columns to current API aliases.

- [ ] **Step 1: Update tests first**

Update store tests to require SQL against `dbo.pms_workspace` and `dbo.pms_workspace_member`; assert inserts use `owner_nip` and `employee_nip`, preserve `000123`, workspace creation uses `restricted`, active listings filter `archived_at IS NULL`, and removal updates `archived_at` rather than deleting. Add project-list test requiring `dbo.pms_project` and exclusion of archived projects. Ensure fake queries recognize the singular schema.

- [ ] **Step 2: Run targeted tests; confirm expected failures**

Run: `node --test server/pms-store.test.js`
Expected: failures identify old plural-table queries and hard-delete behavior.

- [ ] **Step 3: Implement minimal query changes**

Update `server/pms-store.js` queries:
- `listWorkspaces`, `createWorkspace`, `getWorkspace`, `getWorkspaceMembers`, `addMember`, `removeMember`, and project membership check to use singular table names and actual columns.
- Alias `employee_nip AS nip`; workspace/project IDs use the existing SQL `BigInt` type when binding database `bigint` IDs.
- Insert workspace with `owner_nip = @ownerNip`, `visibility = 'restricted'`; insert owner membership in the same transaction.
- Filter archived workspaces and memberships from read/access queries.
- Replace membership delete with `UPDATE ... SET archived_at = SYSUTCDATETIME()`.
- `listProjects` reads from `dbo.pms_project`, maps actual columns to the existing result shape, and filters `archived_at IS NULL`.
- Leave `createProject` untouched/deferred unless its existing query is required by tests; do not fabricate required priority or date values.

- [ ] **Step 4: Run targeted tests**

Run: `node --test server/pms-store.test.js`
Expected: all store tests pass, including updated singular-schema assertions.

- [ ] **Step 5: Run full verification**

Run: `npm test`
Expected: all tests pass.

Run: `npm run build`
Expected: build exits with code 0.

- [ ] **Step 6: Verify existing database without persisting test data**

Using `.env` without printing secrets, exercise workspace insert, owner membership insert, and read-back against the existing `BMC` schema inside one SQL transaction, then roll back in `finally`. Verify no test row remains. If a write test cannot safely be completed, report that limitation; do not claim DB integration verified.
