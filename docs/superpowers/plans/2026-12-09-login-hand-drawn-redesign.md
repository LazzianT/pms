# PMS Login Hand-Drawn Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign only the PMS login page to match the supplied minimalist hand-drawn reference while preserving its existing content, accessibility, and authentication behavior.

**Architecture:** Keep `Login.jsx` as the real React form and retain its current state, submit handler, endpoint, and navigation. Replace its illustration and inline icons with the supplied files under public assets; rebuild only login-scoped CSS for the two-column desktop layout and stacked mobile layout.

**Tech Stack:** React, existing CSS, Node.js built-in test runner, Vite.

**Spec:** `docs/superpowers/specs/2026-12-09-login-hand-drawn-redesign-design.md`

## Global Constraints

- Login route only; do not change workspace or shared authentication behavior.
- Preserve all existing login text, form controls, validation, request payload, error/status behavior, password toggle, and navigation.
- Use supplied files from `handrawnAsset`; add no assets from elsewhere and no dependencies.
- Keep actual accessible HTML controls, visible keyboard focus, responsive behavior, and reduced-motion support.
- Visual palette: white, black, restrained pastel blue; no gradients or heavy shadows.

## Review Focus

- At 320px and 390px, controls and illustration remain fully visible without horizontal overflow; pin with source-level responsive assertions and browser viewport checks in Task 3/4.
- Invalid login/network errors remain visible and readable; pin error/status selectors in Task 2 and inspect in Task 4 without real credentials.
- Loading/disabled submit state remains distinct and retains its current label; pin existing state expressions in Task 2 and inspect in Task 4.
- Keyboard focus stays visible on inputs, password toggle, checkbox, and submit; pin focus selectors in Task 3 and inspect keyboard navigation in Task 4.
- Every required asset path resolves and decorative/icon images do not add redundant announcements; pin asset existence and JSX alt/aria treatment in Task 1/2.

---

### Task 1: Install the supplied login assets

**Files:**
- Create: `client/public/assets/logo-pms.svg`
- Create: `client/public/assets/ilustrasi-login.png`
- Create: `client/public/assets/ikon-nip.svg`
- Create: `client/public/assets/ikon-kunci.svg`
- Create: `client/public/assets/ikon-mata.svg`
- Create: `client/public/assets/ikon-mata-tertutup.svg`
- Create: `client/public/assets/coretan-garis-bawah.svg`
- Test: `client/login.test.js`

**Interfaces:**
- Supplies browser URLs `/assets/logo-pms.svg`, `/assets/ilustrasi-login.png`, `/assets/ikon-nip.svg`, `/assets/ikon-kunci.svg`, `/assets/ikon-mata.svg`, `/assets/ikon-mata-tertutup.svg`, and `/assets/coretan-garis-bawah.svg`.

- [ ] **Step 1: Add a failing asset-presence test**

Add `test('login hand-drawn assets are available under public assets', ...)` to `client/login.test.js`. Assert `existsSync(path.join(__dirname, 'public', 'assets', name))` for each of the seven filenames above.

- [ ] **Step 2: Run the focused test and confirm it fails**

Run: `node --test --test-name-pattern="hand-drawn assets" client/login.test.js`
Expected: FAIL because the supplied files have not yet been copied into `client/public/assets`.

- [ ] **Step 3: Copy only the seven selected supplied assets**

Copy from `handrawnAsset/` to `client/public/assets/`; leave existing `logo.png`, `imageLogin.png`, and `workspace.png` untouched because other screens may use them.

- [ ] **Step 4: Run the focused test and confirm it passes**

Run: `node --test --test-name-pattern="hand-drawn assets" client/login.test.js`
Expected: PASS.

### Task 2: Use supplied assets in the existing login markup

**Files:**
- Modify: `client/Login.jsx`
- Test: `client/login.test.js`

**Interfaces:**
- Consumes: asset URLs from Task 1.
- Preserves: existing `submit(event)`, React state, labels, field IDs/names, and all copy.

- [ ] **Step 1: Add failing markup assertions**

Add `test('login uses supplied line-art logo, illustration and accessible hand-drawn field icons', ...)`. Assert the JSX references `/assets/logo-pms.svg`, `/assets/ilustrasi-login.png`, `/assets/ikon-nip.svg`, `/assets/ikon-kunci.svg`, `/assets/ikon-mata.svg`, `/assets/ikon-mata-tertutup.svg`, and `/assets/coretan-garis-bawah.svg`; icon/decorative `<img>` elements use empty alt or `aria-hidden="true"`; illustration retains meaningful alt text.

Add `test('login authentication contract is unchanged', ...)` to assert the `/api/auth/login` URL, POST method, `{ nip, password, remember }` payload, six-digit pattern, disabled loading/success condition, error live region, and `/workspace` navigation remain present.

- [ ] **Step 2: Run these tests and confirm the asset assertions fail**

Run: `node --test --test-name-pattern="supplied line-art|authentication contract" client/login.test.js`
Expected: FAIL on missing supplied asset paths; authentication contract assertions pass.

- [ ] **Step 3: Replace only visual image/icon markup**

In `client/Login.jsx`, use the supplied logo and illustration URLs; replace the two inline field SVGs and eye SVG with supplied `<img>` icons, selecting open/closed eye asset from `showPassword`; add the supplied underline SVG beside/under the existing heading. Mark decorative and field icons hidden from assistive technology. Do not edit submit logic or visible copy.

- [ ] **Step 4: Run login tests**

Run: `node --test client/login.test.js`
Expected: PASS; old CSS-specific assertions may remain until Task 3, so update only assertions that describe the replaced visual assets, not behavior.

### Task 3: Rebuild the login visual system in scoped CSS

**Files:**
- Modify: `client/styles.css` (login selectors and login media rules only)
- Test: `client/login.test.js`

**Interfaces:**
- Consumes: existing `.login-page`, `.login-panel`, `.login-content`, `.welcome`, `.login-form`, `.field-wrap`, `.story-panel`, and related class names.
- Produces: white two-column desktop layout with thin divider, black organic outlined controls, pastel-blue accents, supplied artwork at natural proportions, and vertically stacked mobile layout.

- [ ] **Step 1: Add failing style assertions**

Add `test('login redesign has a white divided desktop layout and responsive stacked illustration', ...)`. Assert login page background is white; desktop grid has two columns; `.login-panel` has a right divider; illustration uses `object-fit: contain` and does not force a cropped fixed-height region; the mobile media rule removes divider and stacks content; reduced-motion rule remains.

Add `test('login controls expose hand-drawn focus, error and disabled states', ...)`. Assert field and button outlines are black, controls retain `:focus-within`/`:focus-visible`, `.form-message.error` has a defined error treatment, and submit `:disabled` has a visible disabled treatment. Assert focus indicator selectors include the visibility toggle and checkbox as well as the submit control.

Replace tests that assert the former cream autofill fill color and lightly uneven rounded-corner style with checks for the new white fill and outlined organic treatment. Retain checks for focus, transitions, and reduced motion.

- [ ] **Step 2: Run the focused tests and confirm they fail**

Run: `node --test --test-name-pattern="white divided desktop|hand-drawn focus" client/login.test.js`
Expected: FAIL because current login CSS still uses the former visual system.

- [ ] **Step 3: Replace login-scoped CSS rules**

Update only login selectors and login media rules before `.workspace-loading` in `client/styles.css`. Use Plus Jakarta Sans; white page; balanced two-column grid; thin vertical divider; generous spacing; black organic outlined fields and button with restrained blue accents; style supplied icons and underline; retain readable error/status, clear hover/focus/disabled states, `object-fit: contain`, and a stacked mobile layout with no clipping. Keep focus styling visible for the visibility button and checkbox. Avoid gradients, heavy shadows, and broad changes to global or workspace selectors.

- [ ] **Step 4: Run login tests**

Run: `node --test client/login.test.js`
Expected: PASS, including unchanged auth contract and responsive/reduced-motion assertions.

### Task 4: Verify browser rendering and project checks

**Files:**
- No planned source changes; fix only verified login regressions in the files above.

- [ ] **Step 1: Run full tests and production build**

Run: `npm test`
Expected: all tests PASS.

Run: `npm run build`
Expected: Vite build succeeds; report any existing bundle-size warning without expanding scope to optimize unrelated code.

- [ ] **Step 2: Inspect login in browser at desktop and mobile sizes**

At 1440px and 390px (also check 320px), verify both columns at desktop and stacked content on mobile, all seven asset requests succeed, no horizontal overflow or clipping, and no browser console errors. Keyboard through checkbox, password toggle, and submit; verify focus visibility and toggle accessible label/pressed state. Inspect loading/disabled and error styling without sending real credentials (use source assertions or a controlled local response).

- [ ] **Step 3: Review scope and report**

Confirm only login component, login CSS, supplied public assets, and login tests changed; workspace and API/auth code are untouched. Report test/build/browser results and any tool limitation. No commit step: this workspace is not a Git repository.
