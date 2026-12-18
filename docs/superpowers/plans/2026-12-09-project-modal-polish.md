# Project Modal Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Polish the create-project modal controls to match the existing workspace UI without changing behavior.

**Architecture:** Keep the current React markup, native inputs/selects, and CSS architecture. Add only targeted modal/form styles, then verify style contracts and the live modal at desktop and mobile sizes.

**Tech Stack:** React 19, CSS, Node.js test runner, Vite, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-project-modal-polish-design.md`

## Global Constraints

- Preserve existing picker behavior and project submission.
- No new dependencies; retain native controls where useful.
- Maintain responsive layout, visible keyboard focus, and reduced-motion behavior.
- Scope changes to project form/modal, not workspace-wide restyling.

## Review Focus

- At 390px width, controls must fit with no horizontal overflow; verify in Playwright.
- Opening search results must not resize the modal unexpectedly or clip the overlay; test with a matching result if backend data is available, otherwise inspect computed boxes and stacking.
- Keyboard focus must remain visible on input, select, date, results, and actions; verify by keyboard in Playwright.
- Native date/select affordances must remain usable; verify interaction in Chromium.
- Long form/modal content must remain reachable on short/mobile viewports; verify scrolling and close controls.

---

### Task 1: Polish project modal and form controls

**Files:**
- Modify: `client/styles.css` project modal/form rules around lines 151-196.
- Test: `client/workspace.test.js` project modal styling contract around lines 176-183.

**Interfaces:**
- Consumes: existing `.workspace-modal`, `.project-modal`, `.workspace-modal-form`, `.project-select`, `.project-date`, `.project-member-picker`, `.project-member-query-wrap`, `.workspace-modal-actions` selectors.
- Produces: targeted CSS refinement only; no new React behavior or dependencies.

- [x] **Step 1: Add focused failing CSS contract assertions**

Extend `project modal uses styled native select and date controls` to assert the form's control spacing/border/focus treatment, action buttons' usable minimum height, and modal scroll/overlay containment rules. Keep assertions tied to stable class selectors, not exact declaration formatting.

- [x] **Step 2: Run focused test and confirm failure**

Run: `node --test --test-name-pattern="project modal uses styled native select and date controls" client/workspace.test.js`
Expected: FAIL on the newly added contract(s).

- [x] **Step 3: Refine only project modal CSS**

Use existing workspace palette and typography. Improve label/control separation, input and select consistency, restrained hover/focus states, action-button hierarchy, and mobile layout. Preserve native date interaction and ensure dropdown results remain anchored and visible above surrounding content. No markup changes unless a browser finding proves them necessary.

- [x] **Step 4: Run focused and full tests**

Run: `node --test --test-name-pattern="project modal uses styled native select and date controls|searchable project member picker" client/workspace.test.js`
Expected: PASS.

Run: `npm test`
Expected: PASS; record and diagnose any unrelated pre-existing failures without masking them.

- [x] **Step 5: Verify rendered UI in Playwright**

Open `/workspace`, select the existing workspace, open `Tambah proyek`. Check desktop and 390px mobile viewports, field layout, select/date interaction, focus states, overlay bounds, modal scrolling, and close/cancel behavior. Confirm `document.documentElement.scrollWidth <= innerWidth` at mobile. Capture screenshots and check browser console.

- [x] **Step 6: Verify production build**

Run: `npm run build`
Expected: build succeeds; report any existing chunk-size warning separately.
