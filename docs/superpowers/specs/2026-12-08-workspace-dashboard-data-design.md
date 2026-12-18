# Workspace dashboard with honest empty states

## Intent

Keep the Workspace Overview visually close to `referenceImage/workspace.png` so the page feels like a usable dashboard rather than a sparse CRUD screen, while only showing persisted, authorized information as real data.

## Goals

- Preserve the reference hierarchy: top breadcrumb/actions, welcome message and supplied illustration, four summary metrics, project table, upcoming tasks, recent activity.
- Use selected workspace data from the existing authenticated workspace API.
- Show real workspace/project counts and project name/status/description where available.
- Keep tasks, activity, progress, assignees, due dates and other unavailable data areas as structured empty states or explicit “Belum tersedia” values; never restore the old sample values or imply local checkbox state is saved.
- Keep workspace selection/create/member/project workflows functional, with owner/member controls and canonical API refreshes.
- Preserve current typography, SVG icon style, accessibility, mobile behavior, and login/session/business logic.

## Non-goals

- Adding task, activity, project progress, dates, assignments, reporting or statistics APIs.
- Inventing names, tasks, people, activity, totals or project metadata.
- Changing SRS business rules, database schema, login, session, or authorization.

## Approaches

1. **Selected: retain dashboard composition with real data + empty states.** This matches the supplied screenshot while preserving data integrity: project/workspace count derives from API records, existing project name/status/description are displayed, and unavailable metrics/panels explicitly state data is not yet available. Tradeoff: some areas remain empty until their API exists.
2. **Show only workspace/project CRUD.** Smaller and fully data-backed, but discards the user's reference dashboard hierarchy and leaves the page visually sparse. Not selected.

## Display rules

- No workspace selected: show workspace selection and create-workspace controls, but keep the main dashboard structure visible with guidance to select/create a workspace.
- Workspace selected: use existing workspace object and project list. “Proyek aktif” is the count of returned non-archived projects only; do not call it active unless status semantics support that, otherwise label it “Proyek”.
- `Tugas berjalan`, `Selesai minggu ini`, `Melewati tenggat`: show “Belum tersedia” because there is no task data/API.
- Project table: real project name and status; description may be supporting text. Progress, members, and deadline columns say “Belum tersedia” or are marked unavailable, not fabricated.
- Upcoming tasks and recent activity keep their headings and layout with concise empty-state copy, e.g. “Data tugas belum tersedia” and “Belum ada aktivitas untuk ditampilkan.” Distinguish true empty list from unsupported capability where appropriate; no fake rows.
- Welcome title avoids fabricated employee name; use “Selamat pagi!” and existing descriptive copy.
- Workspace management remains reachable without hiding create/select controls.

## Acceptance

- Dashboard arrangement resembles the reference at desktop and mobile while preserving existing workspace operations.
- All shown project/workspace content comes from the authenticated API response; unsupported values are explicitly unavailable.
- Empty/loading/error/success states remain clear and accessible; no misleading task checkbox or invented activity remains.
- Workspace and login test suites pass; production build succeeds.
