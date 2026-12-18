# Workspace Back Button Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users return from a selected workspace to the workspace list.

**Architecture:** Add one navigation button to the existing workspace detail header. It routes to `/workspace`, whose existing overview renders workspace names and no selected-workspace members.

**Tech Stack:** React, React Router, Node.js test runner.

**Spec:** `docs/superpowers/specs/2026-12-09-workspace-back-button-design.md`

## Global Constraints
- Button copy: `Kembali ke daftar workspace`.
- Destination: `/workspace`.
- Preserve existing workspace selection, routes, other copy, responsive behavior, keyboard access; add no dependencies.

## Review Focus
- Overview route clears stale selected workspace and shows workspace names, not members; pin in test.
- Button only appears for a selected workspace; pin in test.
- Header remains keyboard-accessible and responsive; inspect existing button/link styles and verify in browser if available.

---

### Task 1: Add detail-header back navigation

**Files:**
- Modify: `client/WorkspacePage.jsx` header near line 121.
- Test: `client/workspace.test.js` workspace route/navigation tests.

**Interfaces:**
- Consumes: existing `selected`, `navigate`, and `/workspace` route.
- Produces: detail-only button `Kembali ke daftar workspace` that calls `navigate('/workspace')`.

- [ ] Add a failing test requiring a selected-workspace-only back button and overview route clearing `selected`/`selectedId`.
- [ ] Run `node --test --test-name-pattern="workspace picker keeps selection stable while workspace details load" client/workspace.test.js`; confirm failure.
- [ ] Add the button beside the breadcrumb, conditionally on `selected`, using existing navigation/button styling and accessible text.
- [ ] Rerun focused test, then `node --test` and verify browser route transition if the local app is available. Record unrelated existing failures.
