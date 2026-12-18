# Workspace Overview Visual Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Match Workspace Overview to the supplied visual reference without changing route, authentication, sample values, or features.

**Architecture:** Keep the existing React page and stylesheet; add one icon dependency and a local font asset. Extend the existing source-based tests, then validate the rendered desktop/mobile views.

**Tech Stack:** React 19, Vite, CSS, Lucide React, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-08-workspace-visual-refinement-design.md`

## Global Constraints

- Preserve `/workspace`, session check, login flow, sample values, data source, and existing interactions.
- Load Plus Jakarta Sans locally; no CDN fonts.
- Use SVG icons consistently; avatar fallback uses initials, not emoji or invented profile data.
- Keep sidebar approximately 280px on desktop; mobile document has no horizontal overflow.
- Preserve illustration aspect ratio; maintain focus visibility and reduced-motion support.
- No gradients, excessive shadows, extra cards, or business-logic changes.

## Review Focus

- Missing NIP in a session must not crash avatar rendering; add a source-level test for safe fallback.
- Long project names and small viewports must remain contained by the table's own horizontal scroller; retain responsive CSS checks.
- Reduced-motion preference must disable/limit transitions and animations; retain explicit CSS test.
- Failed/unauthenticated session must retain redirect behavior; existing test remains coverage.
- Local font must resolve to a bundled file, not merely a CSS family declaration; test path and build output.

---

### Task 1: Repair and strengthen visual acceptance tests

**Files:**
- Modify: `client/workspace.test.js`

**Interfaces:** Existing source strings `workspace`, `styles`, `main` are already loaded by this test file.

- [ ] **Step 1: Correct the appended tests** to reuse existing `workspace`/`styles` bindings, use `/\p{Extended_Pictographic}/u`, and express requirements consistent with the design: Lucide import and SVG icons, local font declaration, initials, readable table/tasks, mobile/reduced-motion.
- [ ] **Step 2: Run `node --test client/workspace.test.js`**; expect normal assertion failures for not-yet-implemented requirements, not a syntax error.

### Task 2: Add local typography and SVG icon dependency

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `client/public/fonts/PlusJakartaSans[wght].woff2` (self-hosted variable font)
- Modify: `client/styles.css`
- Test: `client/workspace.test.js`

**Interfaces:** CSS `@font-face` exposes family `Plus Jakarta Sans`; imports use named components from `lucide-react`.

- [ ] **Step 1:** Add Lucide React and acquire the official Plus Jakarta Sans variable WOFF2 under the app's public font directory; retain its OFL license alongside the asset or in the font asset directory.
- [ ] **Step 2:** Add `@font-face` with local `/fonts/PlusJakartaSans[wght].woff2`, weight range `200 800`; apply family to the workspace, preserving existing login font styling unless shared font application is already intended.
- [ ] **Step 3:** Run the typography/dependency test; expect pass and verify bundled font path exists.

### Task 3: Replace glyphs and avatars in Workspace markup

**Files:**
- Modify: `client/WorkspacePage.jsx`
- Test: `client/workspace.test.js`

**Interfaces:** Use named Lucide components directly in JSX; derive avatar initials defensively from `session?.nip`; map existing sample project members and activity names to initials without modifying their sample labels or values.

- [ ] **Step 1:** Add focused tests asserting no Unicode pictographic characters remain, Lucide icons are imported/used, project members render circular initials, and session/profile/activity avatars have safe initials fallbacks.
- [ ] **Step 2:** Run the focused tests and confirm expected failures.
- [ ] **Step 3:** Replace glyph/icon arrays with existing Lucide icons (Search, House, Inbox, LayoutGrid, Folder, CheckSquare, CalendarDays, FileText, Sunrise, CircleCheck, TriangleAlert, Plus, ChevronDown, ArrowRight); replace team/member/activity emoji with initials. Keep existing project/task/activity strings, route logic, checkbox behavior, and buttons intact.
- [ ] **Step 4:** Run `node --test client/workspace.test.js`; expect pass.

### Task 4: Match reference sizing and responsive details

**Files:**
- Modify: `client/styles.css`
- Test: `client/workspace.test.js`

**Interfaces:** Existing workspace class names remain; tune CSS selectors only.

- [ ] **Step 1:** Add/adjust source assertions for 14px project/task text, 46px table rows, 48px task rows, avatar diameter, focus/hover, and reduced-motion support.
- [ ] **Step 2:** Run workspace tests and confirm new sizing assertions fail.
- [ ] **Step 3:** Tune workspace typography, sidebar/nav icon dimensions, table member avatar overlap, task dates/icons, and activity spacing against `referenceImage/workspace.png`; keep illustration `object-fit: contain`, table-local overflow, 150–200ms transitions, focus indicators, and reduced-motion overrides. Avoid touching login rules.
- [ ] **Step 4:** Run `node --test client/workspace.test.js`; expect pass.

### Task 5: Full verification and render comparison

**Files:**
- Verify: `client/WorkspacePage.jsx`, `client/styles.css`, `client/workspace.test.js`, build output.

- [ ] **Step 1:** Run `npm test`; expect all tests pass.
- [ ] **Step 2:** Run `npm run build`; expect successful Vite build with local font asset emitted.
- [ ] **Step 3:** Use browser at desktop 1440px and mobile 390px; compare implementation screenshot with `referenceImage/workspace.png`, verify no page horizontal overflow, icons/avatar rendering, font load, session redirect, focus, and reduced motion. Fix only visible mismatches, then rerun tests/build.
