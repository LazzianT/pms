# Workspace Detail Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle `/workspace/:workspaceId` to match the supplied PMS reference while preserving all existing data, routes, permissions, and interactions.

**Architecture:** Keep the current `WorkspacePage.jsx` state, handlers, and markup boundaries. Tune existing workspace CSS for a cleaner sidebar, breadcrumb, welcome header, pastel summary area, projects, empty states, and member rows; make only minimal JSX edits if needed to expose correct detail-page copy or accessible semantics.

**Tech Stack:** Existing React, React Router, Lucide React, CSS, Node test runner, npm build.

**Spec:** `docs/superpowers/specs/2026-12-09-workspace-overview-redesign-design.md` plus user request in conversation.

## Global Constraints

- Keep route `/workspace/:workspaceId`, APIs, data contracts, authentication, permissions, handlers, and state behavior unchanged.
- Do not fabricate projects, members, activity, task data, or metrics; unavailable values remain `Belum tersedia`.
- Add no dependencies; reuse existing PMS assets, local Plus Jakarta Sans, and Lucide icons.
- Preserve keyboard access, visible focus, loading/error/empty states, and responsive layout.

## Review Focus

- Missing task/activity/stat data must remain explicitly unavailable, not appear as zero or fabricated content. Test current UI contract in `client/workspace.test.js`.
- Non-owner and owner controls must preserve existing permission visibility and deletion behavior. Test current UI contract and run server/API tests unchanged.
- Long workspace/project names and narrow viewports must not cause page-level horizontal overflow. Verify at desktop/tablet/mobile widths if browser tooling is available.
- Loading/error/empty selections must remain distinguishable. Keep relevant existing assertions; run full suite.
- Decorative illustration and strokes must not cover text or controls; inspect rendered page and focus state if browser tooling is available.

---

### Task 1: Refine workspace detail UI

**Files:**
- Modify: `client/WorkspacePage.jsx` only if needed for accurate breadcrumb/heading semantics or empty-state styling hooks.
- Modify: `client/styles.css` for workspace layout and responsive visual treatment.
- Test: `client/workspace.test.js`.

**Interfaces:**
- Consumes: existing `selected`, `projects`, `loading`, `error`, `feedback`, `session`, and existing handlers.
- Produces: unchanged page behavior and a responsive workspace detail view using the existing class names/assets.

- [ ] Review and adjust `client/workspace.test.js` only where assertions describe obsolete visual hooks; keep assertions for route, truthful data, controls, and empty copy.
- [ ] Run focused workspace tests and establish expected failures for new visual contracts, if adding any.
- [ ] Make the smallest CSS/JSX change to align the selected-workspace view with the supplied reference: desktop sidebar and breadcrumb; data-backed greeting/name/description; illustration; four pastel metrics with separators; project section and dashed truthful empty state; paired task/activity empty states; real member rows; narrow-screen reflow.
- [ ] Run focused tests: `node --test client/workspace.test.js`.
- [ ] Run full verification: `npm test` and `npm run build`.
- [ ] If browser tooling is available, inspect selected workspace at desktop, tablet, and mobile widths, including keyboard focus and overflow; otherwise report this check as unavailable.
