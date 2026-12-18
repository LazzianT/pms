# Workspace Overview Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refine the existing Workspace Overview to match the supplied hand-drawn PMS reference without changing data, routes, permissions, or behavior.

**Architecture:** Update existing workspace markup in `WorkspacePage.jsx` and scoped workspace rules in `styles.css`. Reuse current state/handlers, Lucide, local font, and existing assets; do not create new components/dependencies.

**Tech Stack:** React, existing CSS, Node built-in test runner, Vite, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-workspace-overview-redesign-design.md`

## Global Constraints

- Preserve API, routing, authentication/session, data model, permission checks, and existing handlers.
- Do not fabricate projects, tasks, activity, people, statistics, or destinations.
- Keep only functional Overview navigation; do not add nonfunctional menu entries.
- No new dependencies; keep all text and controls as real HTML elements.
- Preserve accessible keyboard focus, truthful loading/error/empty states, and reduced-motion support.

## Review Focus

- No workspace selected: metrics remain unavailable; project prompt and workspace choices remain usable.
- Workspace detail loading/failure: do not show stale project metrics or lose the existing error behavior.
- Unauthorized user: create/member/project controls remain gated by current permissions.
- Narrow viewport: sidebar/control layout stays usable; project table scroll stays local without page overflow.
- Keyboard use: picker and actions remain operable with visible focus.

---

### Task 1: Overview composition and real content

**Files:**
- Modify: `client/WorkspacePage.jsx`
- Test: `client/workspace.test.js`

**Interfaces:**
- Consumes: existing session/workspace state, API requests, and handlers.
- Produces: semantic markup hooks for breadcrumb, welcome, decorative illustration, summary row, project/tasks/activity sections, and workspace choices. Existing labels and event callbacks stay intact.

- [ ] **Step 1: Add focused failing assertions** for breadcrumb `Workspace / Overview`, exact welcome prompt `Pilih atau buat workspace untuk melihat proyek tim.`, four truthful metric labels, decorative sun, image alt, and empty states. Assert task/activity placeholders remain unavailable and no fabricated fixture text is introduced.
- [ ] **Step 2: Run** `node --test --test-name-pattern="workspace" client/workspace.test.js`; confirm new assertions fail on current markup.
- [ ] **Step 3: Update** `WorkspacePage.jsx` to align semantic composition with spec. Keep selection handlers, CRUD actions, permission gates, API paths, data expressions, and the chosen single Overview nav unchanged. Use existing workspace image and mark decorative icons appropriately.
- [ ] **Step 4: Run** `node --test --test-name-pattern="workspace" client/workspace.test.js`; expect all workspace tests pass.

### Task 2: Workspace design and responsive layout

**Files:**
- Modify: `client/styles.css`
- Test: `client/workspace.test.js`

**Interfaces:**
- Consumes: current workspace class names plus any hooks added in Task 1.
- Produces: scoped style for desktop sidebar/content, light separators and hand-drawn accents, responsive metrics/sections, focus, and reduced motion.

- [ ] **Step 1: Add failing CSS assertions** for summary separators, restrained accent underline, mobile sidebar visibility/usability, two-column metric reflow, lower-section stacking, table-local scrolling, and reduced-motion behavior.
- [ ] **Step 2: Run** targeted workspace tests; confirm the new visual assertions fail.
- [ ] **Step 3: Adjust** workspace-only selectors in `styles.css`; keep shared/login and workspace behavior untouched. Use existing assets only; no large card shadows or background screenshot.
- [ ] **Step 4: Run** `node --test --test-name-pattern="workspace" client/workspace.test.js`; expect pass.

### Task 3: Full verification

**Files:**
- Verify: `client/WorkspacePage.jsx`, `client/styles.css`, `client/workspace.test.js`

- [ ] Run `npm test`; expect zero failures.
- [ ] Run `npm run build`; expect exit code 0.
- [ ] Use Playwright at desktop (1440px), tablet (900px), and mobile (390px, 320px): inspect `/workspace`, all image loads, horizontal overflow, summary alignment, workspace picker, create modal, keyboard focus, and applicable empty/loading/error states. Do not submit real mutations.
- [ ] Fix only regressions evidenced by these checks; rerun the affected checks.
