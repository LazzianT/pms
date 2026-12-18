# Project Member Picker Overlay Implementation Plan

> **For agentic workers:** Native execution in the current session; implement task-by-task and verify.

**Goal:** Show member search results above the modal form without expanding its card, with smooth, reduced-motion-aware transitions.

**Architecture:** Keep the existing picker markup and request/state flow. Position the results panel absolutely inside `.project-member-picker`, layer it above form content, and animate its appearance; no portal or dependencies.

**Tech Stack:** React, CSS, Node.js `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-09-project-member-picker-overlay-design.md`

## Global Constraints

- Preserve existing search, selection, persistence, routes, permissions, and submission behavior.
- No new dependencies or portal.
- Keep picker results keyboard-operable and scrollable; avoid horizontal overflow.
- Respect `prefers-reduced-motion`.
- Direction: ENERGY 1 / RHYTHM 1 / MOTION 2; brief motion only indicates results appearing.

## Review Focus

- Long result sets must scroll inside the overlay without moving or clipping the modal; existing result cap and `max-height` keep this bounded.
- Reduced-motion preference must disable nonessential transition; add CSS media-query assertion in `client/workspace.test.js`.
- Mobile modal must not cause horizontal overflow; retain viewport-constrained modal and assert responsive overlay declarations in the existing client stylesheet test.
- Search empty state must remain visible in the overlay; retain its existing status message and verify with current picker test.
- Selection controls must remain keyboard reachable with visible focus; retain native buttons and focus styling, assert in current picker test.

---

### Task 1: Float and animate member search results

**Files:**
- Modify: `client/styles.css` rules `.project-member-picker` and `.project-member-results`.
- Test: `client/workspace.test.js`.

**Interfaces:**
- Consumes: Existing `.project-member-picker` container and `.project-member-results` element in both project creation and management modals.
- Produces: Overlay results panel anchored to its picker, above adjacent form content; short opacity/vertical entrance transition; reduced-motion override.

- [ ] **Step 1: Add failing CSS contract assertions**

Extend the existing searchable-picker test to assert the results panel is absolutely positioned, has an elevated `z-index`, animates opacity/vertical movement, and disables that animation under `prefers-reduced-motion`.

- [ ] **Step 2: Run focused test and confirm failure**

Run: `node --test --test-name-pattern="searchable project member picker" client/workspace.test.js`
Expected: FAIL because overlay positioning/motion rules are not present yet.

- [ ] **Step 3: Implement minimal CSS**

Set `.project-member-picker` as the positioning context. Make `.project-member-results` absolute, anchored below the search input, full-width, capped in height, scrollable, and above form controls. Add a brief opacity/translate entrance animation and disable it under `prefers-reduced-motion: reduce`. Ensure the management modal's picker also places its label/input/results in a stable vertical stack.

- [ ] **Step 4: Verify focused test, full tests, and build**

Run: `node --test --test-name-pattern="searchable project member picker" client/workspace.test.js`
Expected: PASS.

Run: `npm test`
Expected: all tests pass.

Run: `npm run build`
Expected: build succeeds; note any existing chunk-size warning without changing unrelated bundling.

- [ ] **Step 5: Inspect final changes**

Review only `client/styles.css`, `client/workspace.test.js`, and this plan/spec. Browser visual check is unavailable; do not claim click-through verification.
