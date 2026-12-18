# Login and Workspace Hand-Drawn Styling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply restrained minimalist hand-drawn line-art accents to existing Login and Workspace screens.

**Architecture:** Preserve current React markup, page composition, and behavior. Add a small set of scoped CSS rules to existing components, then pin the intended treatment with current Node source-based tests.

**Tech Stack:** React JSX, CSS, Node.js built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-09-login-workspace-hand-drawn-design.md`

## Global Constraints

- Keep existing page structure, content, behavior, data, and authentication flow.
- Use existing illustrations and assets; create no new assets.
- Add no dependencies.
- Keep line-art accents restrained; avoid heavy sketch textures, harmful irregular borders, and decorative noise.
- Preserve text legibility, usable hit areas, visible keyboard focus, contrast, responsiveness, and reduced-motion support.

## Review Focus

- Mobile login and workspace layout must not gain horizontal overflow; verify at 390px and run existing responsive assertions.
- Hand-drawn borders must not reduce text/control readability; verify current contrast palette and inspect rendered screens.
- All login/workspace controls must retain existing behavior and keyboard focus styling; source tests cover focus rules, browser check covers primary controls.
- Reduced-motion preference must continue to suppress nonessential motion; existing test asserts the global reduced-motion rule.
- Workspace selection affordance must remain discernible and clickable after style changes; retain its existing accessible button and hover/focus styles.

---

### Task 1: Login hand-drawn accents

**Files:**
- Modify: `client/styles.css`
- Test: `client/login.test.js`

**Interfaces:**
- Consumes: Existing `.field-wrap`, `.submit-button`, `.visibility-toggle`, and `.login-page` markup.
- Produces: Scoped CSS treatment for login controls; no markup or behavior changes.

- [ ] **Step 1: Write failing style assertions**

Add test `login controls use restrained hand-drawn accents` to assert hand-drawn treatment is present on login control borders and submit button, while existing focus-visible styling remains.

- [ ] **Step 2: Run the focused test and verify failure**

Run: `node --test client/login.test.js`
Expected: FAIL because the hand-drawn accent rules do not exist yet.

- [ ] **Step 3: Add minimal login CSS**

Use existing colors. Apply a subtle imperfect line treatment using CSS-native borders/outline details on login inputs and primary action. Keep text fields square enough for legibility, retain focus visibility, and do not add new content or assets.

- [ ] **Step 4: Verify focused tests**

Run: `node --test client/login.test.js`
Expected: PASS, including existing mobile, accessibility, and reduced-motion checks.

### Task 2: Workspace hand-drawn accents and final verification

**Files:**
- Modify: `client/styles.css`
- Test: `client/workspace.test.js`

**Interfaces:**
- Consumes: Existing workspace picker, choice list, section headings, cards, and focus styles.
- Produces: Scoped workspace accents consistent with Task 1, preserving existing button interactions.

- [ ] **Step 1: Write failing style assertions**

Add test `workspace selection and section accents use hand-drawn treatment` to assert the workspace selection controls retain their interactive styles and the workspace style contains the intentional line-art accent rule.

- [ ] **Step 2: Run the focused test and verify failure**

Run: `node --test client/workspace.test.js`
Expected: FAIL because the selected treatment is not yet present.

- [ ] **Step 3: Add minimal workspace CSS**

Apply subtle hand-drawn line accents to the workspace-choice affordance and one restrained section/detail treatment. Keep the choice button full-width, readable, and keyboard-focusable; reuse current accent colors.

- [ ] **Step 4: Verify focused tests**

Run: `node --test client/workspace.test.js`
Expected: PASS, including existing interaction and mobile checks.

- [ ] **Step 5: Run complete suite and inspect both screens**

Run: `npm test`
Expected: all tests pass. Run the app, inspect Login and Workspace at desktop and 390px viewport, check for overflow and console errors, and verify login control focus, password visibility toggle, and workspace choice button remain usable. Do not submit real credentials or mutate workspace data during visual verification.
