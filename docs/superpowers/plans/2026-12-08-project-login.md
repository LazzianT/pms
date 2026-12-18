# Project Login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a responsive React login page matching `referenceImage/login.png` and authenticate `NIP` plus `BirthDate` formatted `ddmmyy` against SQL Server `dbo.hris_Employee`.

**Architecture:** Vite serves the React login UI; Express exposes a same-origin `/api/auth/login` endpoint and queries SQL Server using bound parameters. Successful login sets a short-lived, signed, HttpOnly, SameSite cookie; login attempts are throttled in process memory. No user table, dashboard, or password reset flow.

**Tech Stack:** React, Vite, Express, `mssql`, Node.js built-in `crypto` and `node:test`.

**Spec:** `.opencode/surfaces/login.md`; `PRODUCT.md`

## Global Constraints

- Username is NIP from `dbo.hris_Employee`; password is HRIS `BirthDate` as six digits `ddmmyy`.
- Never log or return BirthDate, password, signed cookie, or SQL errors.
- SQL secrets and session signing key come only from local environment; `.env` is ignored.
- Query NIP with a parameter; generic failure for invalid credentials.
- No extra HRIS eligibility/status constraints without specified column names.
- Reproduce supplied login reference and use `rawAssets/logo.png`, `rawAssets/imageLogin.png`.
- Keep all interactive elements functional, keyboard accessible, and responsive.

## Review Focus

- BirthDate values with unexpected SQL types/time parts must compare by calendar date, not locale-dependent string parsing; test the formatter against date-only and datetime values.
- NIP input and password must not leak into logs or error responses; test generic rejection and safe API responses.
- Cookie tampering and expiration must reject; test signed-cookie verification.
- Repeated failures must trigger throttling and recover after the window; test limiter boundary.
- Missing DB/session configuration must fail closed without exposing configuration values; test startup validation.

---

### Task 1: Minimal app and authentication primitives

**Files:**
- Create: `package.json`
- Create: `server/auth.js`
- Test: `server/auth.test.js`
- Create: `.gitignore`
- Create: `.env.example`

**Interfaces:**
- `formatBirthDate(value) -> string | null`: calendar date to zero-padded `ddmmyy`.
- `createSignedSession(nip, secret, nowMs, remember) -> string` and `verifySignedSession(value, secret, nowMs) -> { nip } | null`.
- `createLoginLimiter({ limit, windowMs, now }) -> (key) -> boolean`.

- [ ] Write failing `node:test` cases for date formats, cookie tampering/expiry, and limiter behavior.
- [ ] Run `node --test server/auth.test.js`; confirm expected missing-module/export failures.
- [ ] Implement the smallest primitives using Node crypto HMAC + timing-safe comparison and in-memory limiter.
- [ ] Add package scripts and local env sample; ignore `.env` and `node_modules`.
- [ ] Run `node --test server/auth.test.js` and verify all pass.

### Task 2: Express login endpoint

**Files:**
- Create: `server/index.js`
- Modify: `package.json`
- Modify: `server/auth.test.js`

**Interfaces:**
- `POST /api/auth/login` accepts `{ nip, password, remember }`; success `{ ok: true }` + session cookie, failure generic `{ error: "NIP atau kata sandi tidak sesuai." }`.
- `GET /api/auth/me` returns `{ authenticated: true, nip }` or 401.
- `POST /api/auth/logout` clears cookie.

- [ ] Test invalid payload, generic auth failure, signed cookie auth, logout, and throttling using injected DB pool/query seam.
- [ ] Run targeted tests; confirm failure before server implementation.
- [ ] Implement SQL parameter query against `dbo.hris_Employee`, converting `BirthDate` via explicit date style or validating in Node; never select more columns than needed.
- [ ] Set secure cookie in production, HttpOnly, SameSite=Strict, bounded expiry; reject absent secrets/config at startup.
- [ ] Run server tests; verify SQL errors yield generic 503 and are not returned to client.

### Task 3: React login surface

**Files:**
- Create: `index.html`
- Create: `client/main.jsx`
- Create: `client/Login.jsx`
- Create: `client/styles.css`
- Create: `vite.config.js`
- Create: `public/assets/logo.png`
- Create: `public/assets/imageLogin.png`

**Interfaces:**
- Login form posts same-origin JSON to `/api/auth/login`; fields are NIP and password; remember-me controls session persistence.
- Password visibility is a functional button; pending and error states are visible and announced accessibly.

- [ ] Copy supplied assets into served public directory without altering originals.
- [ ] Implement the reference composition, Indonesian copy, labels, accessible fields, visible focus, reveal-password toggle, and submit feedback.
- [ ] Implement responsive stack for narrow screens; hide no form control or necessary content.
- [ ] Configure Vite `/api` proxy to Express; add run/build scripts and production static serving if needed.
- [ ] Run production build and inspect responsive rendering at desktop and mobile; exercise submit, reveal toggle, remember checkbox, and errors.

### Task 4: Align requested root structure

**Files:**
- Move: `index.html` to `client/index.html`
- Move: `public/assets/*` to `client/public/assets/*`
- Modify: `vite.config.js`
- Create: `structure.test.js`

- [x] Add tests proving frontend entry/assets live under `/client` and Vite resolves there.
- [x] Observe tests fail before changes.
- [x] Move frontend entry/assets and configure Vite `root`, `publicDir`, root env directory, and root-level build output.
- [x] Run tests and production build; all pass.

**Ruling:** Interpret requested `/client` and `/server` as app-code boundaries; keep root-level package/config/docs and build output to avoid duplicating dependencies and project configuration.

### Task 5: Verify and finish

**Files:**
- Modify only issues found in prior tasks.

- [ ] Run full test suite and production build.
- [ ] Run the app with a configured test SQL Server, verify successful and unsuccessful login, session check, logout, and throttling.
- [ ] Run `impeccable.cmd detect --json` on changed UI targets and resolve actionable findings.
- [ ] Review SQL/session security, local env handling, accessibility, and exact visual assets.

## Self-review

- Spec coverage: login screen, assets, responsive states, HRIS query, cookie session, throttling, logout and tests are mapped to tasks.
- Type/interface consistency: API and helper signatures remain consistent across tasks.
- Review focus: each of the five cases is explicitly assigned tests.
- Proportion: four tasks only; no future PMS modules or account-management scaffolding.
