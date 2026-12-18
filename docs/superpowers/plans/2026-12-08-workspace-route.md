# Workspace Route Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redirect successful HRIS login to an authenticated workspace overview matching `referenceImage/workspace.png`.

**Architecture:** Add React Router routes `/` and `/workspace`; redirect after login and check `/api/auth/me` when workspace loads. Build the dashboard in the existing React/Vite client. Use sample dashboard rows/counts until PMS data APIs exist.

**Tech Stack:** Existing React 19 + Vite; React Router; existing Express cookie session.

**Spec:** `docs/superpowers/specs/2026-12-08-workspace-route-design.md`

## Global Constraints

- Preserve `/client` and `/server` structure and existing signed-cookie auth.
- Direct unauthenticated `/workspace` visit redirects to `/`.
- Use `rawAssets/worksapceImage.png` for workspace illustration.
- Dashboard figures and activity are sample content; don't invent backend data APIs.
- Responsive layout; retain keyboard access and reduced-motion support.

## Review Focus

- Invalid/expired session on direct `/workspace`: return to login (test workspace auth guard).
- Failed login: remain on login with existing error (test existing login behavior).
- Successful login: navigate to `/workspace` (test success navigation).
- Missing illustration asset: build/runtime image assertion checks copied asset path.
- Mobile viewport: no horizontal overflow and navigation remains usable (browser verification).

---

## File map

- Modify `package.json`: add React Router dependency.
- Modify `client/main.jsx`: mount declarative routes.
- Modify `client/Login.jsx`: navigate only after successful login response.
- Create `client/Workspace.jsx`: session guard and overview dashboard.
- Modify `client/styles.css`: workspace/sidebar/responsive styles, scoped to workspace classes.
- Copy `rawAssets/worksapceImage.png` to `client/public/assets/workspace.png`.
- Modify `client/login.test.js`; create `client/workspace.test.js` for route/session/dashboard behavior.

### Task 1: Routing and authenticated login redirect

**Files:** `package.json`, `client/main.jsx`, `client/Login.jsx`, `client/login.test.js`

**Interfaces:** Login uses React Router's `useNavigate`; routes mounted through `BrowserRouter`, `Routes`, and `Route`.

- [ ] Add a failing test asserting successful response navigates to `/workspace` and unsuccessful login does not.
- [ ] Run `node --test client/login.test.js`; confirm the new assertion fails.
- [ ] Add React Router; mount `/` login and `/workspace` workspace routes in `client/main.jsx`.
- [ ] Use `useNavigate()` in `Login.jsx`; navigate to `/workspace` only after successful login.
- [ ] Run `node --test client/login.test.js`; expect pass.

### Task 2: Workspace guard and overview

**Files:** Create `client/Workspace.jsx`, `client/workspace.test.js`; modify `client/main.jsx`, `client/styles.css`; copy illustration asset.

**Interfaces:** Workspace loads `GET /api/auth/me`; authenticated response renders overview, 401 redirects to `/`. Display employee NIP from session; greeting uses `Name` only if later provided, otherwise neutral greeting. Dashboard numbers/project/task/activity are visibly representative sample data.

- [ ] Write failing tests for authenticated rendering, 401 redirect, dashboard headings/sample rows, and illustration path.
- [ ] Run `node --test client/workspace.test.js`; confirm expected failures.
- [ ] Implement smallest guarded workspace component and overview content based on `referenceImage/workspace.png`; copy asset to `client/public/assets/workspace.png`.
- [ ] Add responsive workspace styles scoped to workspace component; preserve reduced-motion and focus-visible rules.
- [ ] Run `node --test client/workspace.test.js`; expect pass.

### Task 3: Browser and full verification

**Files:** all files above.

- [ ] Run `npm test`; expect zero failures.
- [ ] Run `npm run build`; expect successful Vite build.
- [ ] Run app in browser; verify successful login route, unauthorized workspace redirect, illustration load, desktop/mobile layouts, no console errors, no horizontal overflow.
