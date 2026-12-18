# Workspace Create Diagnostics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Identify the failing stage in `POST /api/workspaces` while retaining generic 503 responses and avoiding sensitive-data logging.

**Architecture:** Track a local stage label within the route and include it in the existing `handle` failure logger context. Other routes and response behavior remain unchanged. Add a focused regression test using the existing Node test setup.

**Tech Stack:** Node.js, Express 5, `mssql`, built-in `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-09-workspace-create-diagnostics-design.md`

## Global Constraints

- Only instrument workspace creation.
- Keep the browser response `{ error: 'Service unavailable.' }` and HTTP 503 unchanged.
- Do not log PII, request body, credentials, or SQL parameters.
- No new dependencies.

## Review Focus

- Employee lookup failure: log indicates employee lookup stage; response remains 503.
- Store/DB initialization failure: log indicates store initialization stage; response remains 503.
- Workspace insert failure: log indicates insert stage; response remains 503.
- Post-insert read/shape failure: log indicates read/shape stage; response remains 503.
- Successful create: keep 201 response and do not emit failure log.

---

### Task 1: Stage-aware workspace-create failure logging

**Files:**
- Modify: `server/index.js`
- Test: `server/index.test.js`

**Interfaces:**
- Extend the existing `handle(res, fn)` helper to accept optional error context, retaining existing behavior for routes that omit it.
- Workspace creation passes a stage label through that context to the current `[pms] request failed` logger.

- [ ] **Step 1: Add focused failing tests**

In `server/index.test.js`, cover a create failure for employee lookup or a later injected store failure. Assert status 503, generic JSON error, and captured logger context containing the exact failing stage but no request values.

- [ ] **Step 2: Run focused test and confirm failure**

Run: `node --test server/index.test.js`
Expected: new stage assertion fails; existing tests remain unaffected.

- [ ] **Step 3: Implement minimal stage context**

In `server/index.js`, let `handle` accept optional context and merge only a fixed `stage` string into the existing error log. In `POST /api/workspaces`, update the stage before employee lookup, store initialization, insert, and post-insert read/shape. Keep existing response statuses and generic 503 payload.

- [ ] **Step 4: Run focused and full tests**

Run: `node --test server/index.test.js`, then `npm test`.
Expected: both pass; error responses stay generic.
