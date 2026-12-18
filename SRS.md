# Software Requirements Specification (SRS)

**Product:** PMS — Project Management System  
**Version:** 1.0 (Initial specification)  
**Status:** Draft for implementation; decisions marked *TBD* require validation  
**Updated:** 2026-12-07  
**Language:** Indonesian for user-facing copy; English for code identifiers

## 1. Purpose and scope

PMS is an internal company-wide web application to create workspaces, manage projects and subprojects, plan and execute tasks/subtasks, assign employees via existing `hris_employee`, collaborate through meetings and Minutes of Meeting (MoM), edit schedules directly on a two-way synchronized Gantt chart, and produce summaries and reports.

All employees may access the application **after company-authenticated login**; access to individual resources and mutations is permission-controlled. The system must not equate knowledge of an NIP with authentication.

### 1.1 Outcomes
- Centralized accountability: every task has ownership, timeline, and status history.
- Employee-centered work queue: tasks assigned to an employee appear in **My Tasks** across all projects.
- Two-way planning: date edits in forms and timeline interactions persist to the same canonical data.
- Traceability: task comments, attachments, meeting decisions, and audit events are retained.
- Management visibility: project progress, overdue work, and plan-vs-actual reports.

### 1.2 In scope
- Workspace and membership; project and subproject administration.
- Task and subtask CRUD, assignments, planned/actual dates, status changes, comments, attachments.
- HRIS read-only lookup and NIP linking.
- Gantt timeline with inline edit, drag/move, resize, zoom, and task detail navigation.
- Meeting scheduling, attendees, MoM, and action items linked/converted into tasks.
- Dashboards, filters, analytics, Excel/PDF exports, audit history, notifications.

### 1.3 Out of scope for initial release
- Payroll, HRIS master data editing, time tracking/billing, external-client collaboration, automatic AI-generated plans, document co-editing, advanced portfolio resource optimization.
- Automatic email/calendar synchronization unless separately approved.

## 2. Actors and access

| Actor | Primary rights |
|---|---|
| Authenticated employee | Access application, view authorized workspaces/projects, manage own task updates, view My Tasks |
| Workspace owner/admin | Manage workspace settings, members, workspace projects and access |
| Project owner/manager | Manage project structure, tasks, dates, assignments, meetings and reports within project |
| Task assignee | View assigned task; update permitted status, notes, progress and attachments |
| Stakeholder/viewer | Read resources explicitly shared with them; no project mutation |
| System administrator | Technical setup, roles, HRIS sync configuration, audit operations |

**Authorization rules:** Default-deny resource mutations; check server-side permission for each workspace, project, task, attachment, meeting and report. Employees do not receive write access to unrelated projects just because the web application is company-wide. Admin privileges must be auditable. Visibility models: `company`, `workspace`, `restricted` (configurable; exact visibility rules are TBD). One employee can have multiple roles across resources.

## 3. Information hierarchy

```text
Workspace
└── Project
    ├── Subproject (optional)
    │   └── Task
    │       └── Subtask (nested task via parent_task_id)
    ├── Project-level Task (without subproject)
    ├── Meeting
    │   └── MoM → Action Items → optional linked Task
    └── Reports / Gantt
```

A task belongs to exactly one project, optionally one subproject, and optionally a parent task in the same project. Parent/child cycles are prohibited. For the initial release, limit task nesting to two levels (task → subtask), configurable later.

## 4. Functional requirements

Priority: **P0 = first working release**, **P1 = next milestone**, **P2 = enhancement**. IDs are stable and should be referenced in issues/tests.

### 4.1 Authentication, employee directory and authorization

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-AUTH-01 | P0 | Company employee can sign in with existing trusted identity provider or internal authentication | User session is validated on backend; no ability to log in by entering an arbitrary NIP alone |
| FR-AUTH-02 | P0 | Bind session identity to exactly one employee NIP | Authenticated session resolves NIP and minimal directory profile; unknown/inactive employees handled explicitly |
| FR-HRIS-01 | P0 | Search employees by NIP/name/department from `hris_employee` or sanctioned read-only HRIS service | Assignee picker returns only approved fields; no write to HRIS |
| FR-AUTH-03 | P0 | Resource-aware authorization | Unauthorized reads/writes return 403/404 as appropriate; protection is backend enforced |
| FR-AUTH-04 | P1 | Workspace/project member management | Owner can grant and revoke resource roles; changes logged |

HRIS schema, employment-status semantics and refresh method are TBD and must be inspected before coding. Decision `docs/decisions/2026-12-07-workspace-access.md` approves enabling the current PMS session-based login for workspace access without SSO; DOB-derived credentials remain weak and are not production-approved.

### 4.2 Workspace, project, subproject

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-WS-01 | P0 | Create, list, view, edit, archive workspaces | Authorized users see searchable list; archived records excluded by default |
| FR-WS-02 | P0 | Add/remove workspace members with roles | Access checks reflect changes immediately |
| FR-PRJ-01 | P0 | Create/edit/archive project inside a workspace | Required title, owner, status, visibility, dates validated |
| FR-PRJ-02 | P0 | Define project metadata | Description, owner NIP, priority, planned dates, progress and status available |
| FR-SUB-01 | P0 | Create/edit/archive subprojects | Subproject belongs to project; task may belong to subproject or directly to project |
| FR-PRJ-03 | P1 | Project overview page | Shows task counts/status, planned vs actual, assignee workload and risks |

### 4.3 Tasks and personal work queue

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-TASK-01 | P0 | CRUD task and subtask | Task includes title, details, project, optional subproject/parent, priority, status, planned start/end |
| FR-TASK-02 | P0 | Assign task/subtask to one or more employee NIPs; nominate one primary PIC | Task visible in each assignee's My Tasks; duplicate assignment rejected |
| FR-TASK-03 | P0 | Three base statuses: `pending`, `in_progress`, `completed` | Allowed status transitions persisted and displayed accurately |
| FR-TASK-04 | P0 | Assignee updates status and writes notes/comments | Update appears in task activity history with actor/timestamp |
| FR-TASK-05 | P0 | Upload/download attachments with access checks | Files only accessible to authorized users; metadata and ownership recorded |
| FR-TASK-06 | P0 | My Tasks aggregates assignments by session NIP across projects | Search/filter by status, due date, workspace, project; cannot impersonate another NIP |
| FR-TASK-07 | P0 | Track actual start and completion | First start may populate actual_start_at; completion records actual_end_at; reopen preserves history |
| FR-TASK-08 | P1 | Reopen completed tasks with reason | New status/actor/reason recorded, no silent history deletion |
| FR-TASK-09 | P1 | Task comments and activity feed | Paginated chronological history visible to authorized users |
| FR-TASK-10 | P1 | Notifications for assignments, status changes and deadlines | Notification link opens authorized destination; unread state persists |

**Status semantics:** UI labels `Pending`, `In Progress`, `Completed`. `overdue` is derived from `plan_end_date < today AND status != completed`, not a fourth persisted status. Store timestamps timezone-aware (UTC); display in the company-selected timezone (default proposal `Asia/Jakarta`, TBD).

### 4.4 Planning and editable Gantt

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-GNT-01 | P0 | Render tasks/subtasks grouped by project/subproject on a date axis | Day/month/year recognizable; spans across month/year boundaries correctly |
| FR-GNT-02 | P0 | Form/table date edits update the Gantt | Saving date fields updates rendered bar from canonical API data |
| FR-GNT-03 | P0 | Drag entire bar to shift planned start and end together | New dates persisted; reload shows same dates |
| FR-GNT-04 | P0 | Resize bar edge to change planned end date | Cannot end before start; mutation validated backend-side |
| FR-GNT-05 | P0 | Gantt edits update corresponding task form/table | Same backend mutation and query invalidation mechanism used in both directions |
| FR-GNT-06 | P0 | Zoom day/week/month; today marker; horizontal scrolling | Axis accurately labels date/month/year; keyboard-accessible fallback via date fields |
| FR-GNT-07 | P1 | Task dependencies with cycle prevention | Relationship displayed; cycles rejected; rescheduling policy explicit |
| FR-GNT-08 | P1 | Baseline snapshots and actual vs planned comparison | Baseline immutable; subsequent edits do not overwrite original plan |
| FR-GNT-09 | P1 | Progress overlay and parent rollup | Computation follows documented policy, not misleading automatic averages |
| FR-GNT-10 | P1 | Multi-user real-time updates and conflict handling | Concurrent edits use version checking; stale updates yield conflict and refresh/retry path |
| FR-GNT-11 | P2 | Quarter/year scales and optional critical path | Works on large timelines without freezing UI |

**Canonical scheduling rules:** `plan_start_date <= plan_end_date`; planned dates use date-only type, not local-midnight timestamps. Never silently overwrite baseline or actual timestamps. Dragging a bar adjusts dates, **not** actual completion dates. Define whether weekends/non-working days count in durations before enabling workday-based edits (TBD; default calendar days). Task parent start/end should initially be independent or explicitly derived with clear UX; do not mix policies silently.

### 4.5 Meetings and minutes

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-MTG-01 | P1 | Create/edit/cancel meeting linked to a project | Title, organizer, schedule, participants, agenda validated |
| FR-MTG-02 | P1 | Create/update MoM linked to meeting | Discussion, decisions, notes, attachments, author and revision timestamps saved |
| FR-MTG-03 | P1 | Create meeting action items with owner NIP and due date | Action items searchable and tied to originating meeting |
| FR-MTG-04 | P1 | Convert or link action item to PMS task | One linked task visible in project/My Tasks without creating accidental duplicates |
| FR-MTG-05 | P1 | Export meeting MoM PDF | Export includes meeting metadata, attendees, decisions and action items |

### 4.6 Dashboards and reporting

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-RPT-01 | P0 | Dashboard: active projects, tasks, completed, overdue | Figures derive from access-authorized records and use stated date range |
| FR-RPT-02 | P0 | Project summary: status breakdown and completion ratio | Formula and denominator documented; no divide-by-zero |
| FR-RPT-03 | P1 | My Tasks and workload by assignee/department | Access-controlled filters by NIP, department, project and dates |
| FR-RPT-04 | P1 | Plan vs actual dates and overdue duration | Report distinguishes planned dates from completion dates |
| FR-RPT-05 | P1 | Export filtered reports to Excel and PDF | Export obeys same permissions and filters as UI |
| FR-RPT-06 | P1 | Meeting and MoM summary | Meeting outcomes and unresolved action items included |
| FR-RPT-07 | P2 | Saved report views and scheduled delivery | Opt-in, recipients permission checked at dispatch |

**Proposed calculation:** task completion = completed leaf tasks / all non-archived leaf tasks (where count > 0). Show `N/A` if none. Parent project progress rolls up only through defined leaf-task method initially; weighted progress requires explicit weighting rules and approval.

## 5. Core data model (logical)

Suggested tables (names provisional):

| Table | Key relationships / purpose |
|---|---|
| `pms_workspaces` | Workspace ID, creator NIP, metadata, visibility |
| `pms_workspace_members` | Workspace ID + employee NIP + role |
| `pms_projects` | Workspace ID, owner NIP, project metadata, dates/status |
| `pms_project_members` | Project ID + NIP + role (if project-scoped access enabled) |
| `pms_subprojects` | Project ID, owner NIP, metadata |
| `pms_tasks` | Project ID, nullable subproject ID, nullable parent_task_id, dates/status/progress, row_version |
| `pms_task_assignees` | Task ID + employee NIP + `is_primary` |
| `pms_task_comments` | Task ID, author NIP, comment body |
| `pms_task_attachments` | Task ID, uploader NIP, private storage key, MIME, size |
| `pms_task_activities` | Task ID, actor NIP, event type, before/after payload, created timestamp |
| `pms_task_dependencies` | predecessor task + successor task, dependency type |
| `pms_timeline_baselines` | Snapshot header and per-task planned dates (may use child table) |
| `pms_meetings` | Project ID, organizer NIP, schedule, agenda |
| `pms_meeting_attendees` | Meeting ID + employee NIP |
| `pms_meeting_minutes` | Meeting ID, author NIP, discussion and decisions/version |
| `pms_meeting_actions` | Meeting ID, owner NIP, due date, optional linked task ID |
| `pms_notifications` | Recipient NIP, event type, target, read state |

`hris_employee` remains externally owned and **read-only**. NIP is a business identifier; use stable HRIS employee primary key if available and approved, but preserve NIP for business display and task mapping. Avoid database foreign keys across separate HRIS databases; validate via integration service, and maintain a resilient employee directory cache if necessary.

## 6. Workflow and business rules

1. Authenticated user enters PMS; backend resolves HRIS identity and effective permissions.
2. Authorized user creates workspace, project and optional subproject.
3. Project owner creates tasks/subtasks, sets plan dates and assigns NIPs.
4. Each assignee sees assigned items in My Tasks and can update status, comments and attachments.
5. Date mutations from task form or Gantt use a single canonical API, validate dates and bump `row_version`.
6. Project managers can schedule meetings, record MoM and turn action items into tasks.
7. Reporting aggregates authorized data; events and exports are auditable.

**Constraints:**
- A project/subproject/task cannot move to an unauthorized parent or cross-project reference.
- One primary PIC maximum per task; optionally require exactly one for executable tasks (TBD).
- Parent/subtask hierarchy must be acyclic.
- An attachment is private by default and not served via an unrestricted public URL.
- Hard-delete for business records is discouraged; prefer archive/soft-delete plus retention policy.
- Concurrent edits must never silently lose the later author's changes.

## 7. Non-functional requirements

| ID | Requirement | Proposed measurable target (validate with infra team) |
|---|---|---|
| NFR-SEC-01 | Authentication/session security | HTTPS, secure/HttpOnly cookies where relevant, session expiry, CSRF/CORS protection |
| NFR-SEC-02 | Authorization and data isolation | Server-side access checks for API, file downloads, export and realtime channels |
| NFR-SEC-03 | File security | MIME/extension allowlist, max 20 MB/file initially, malware scanning if available, signed/private access |
| NFR-SEC-04 | Auditability | Record actor NIP, event, timestamp, resource and material changes; retention TBD |
| NFR-PERF-01 | Responsive read APIs | p95 < 500 ms for standard lists at representative load (excluding exports) |
| NFR-PERF-02 | Gantt usability | Smooth interaction for 500 visible tasks on supported desktop browsers; virtualization if needed |
| NFR-REL-01 | Data integrity | Transactions for multi-table writes; idempotency for conversion/import endpoints |
| NFR-REL-02 | Reliability | Backups, recovery drills and monitoring; RPO/RTO TBD with IT |
| NFR-UX-01 | Responsive UI | Desktop-first complex Gantt, useful mobile task workflows; non-drag edit alternative |
| NFR-UX-02 | Accessibility | Keyboard navigability, visible focus, semantic forms, sufficient contrast |
| NFR-OBS-01 | Observability | Structured logs with request IDs, metrics, health checks and alertable errors |
| NFR-LOC-01 | Locale/time | Indonesian labels/date formatting, default proposed `Asia/Jakarta`; UTC timestamps |

Targets are proposed, not existing commitments. Confirm company security, browser and performance requirements before release.

## 8. Suggested UI information architecture

```text
Overview
My Tasks
Workspaces
  └── Workspace Detail
      └── Projects
          └── Project Detail
              ├── Overview
              ├── Tasks (List/Board)
              ├── Timeline (Editable Gantt)
              ├── Meetings & MoM
              ├── Files
              └── Reports
Timeline (cross-project, subject to permission)
Meetings
Reports
Notifications
Profile
Administration (authorized users only)
```

Design direction: modern 2026 SaaS, clean and natural rather than decorative dashboard templates; Plus Jakarta Sans; white-led surfaces with restrained navy/teal/light-blue accents; precise editorial grid, purposeful spacing, clear density and hierarchy, responsive layouts; avoid excessive gradients, glowing cards, pointless 3D and ornamental shapes. Use subtle meaningful transitions; respect `prefers-reduced-motion`.

## 9. Proposed API resource boundaries

```text
/auth/session
/employees?query=...
/workspaces, /workspaces/:id/members
/projects, /projects/:id
/subprojects
/tasks, /tasks/:id, /tasks/:id/assignees
/tasks/:id/comments, /tasks/:id/attachments, /tasks/:id/activities
/my-tasks
/projects/:id/timeline, /tasks/:id/schedule
/projects/:id/baselines, /task-dependencies
/projects/:id/meetings, /meetings/:id/minutes, /meetings/:id/actions
/reports/overview, /reports/projects, /reports/workload, /reports/overdue
/notifications
```

Use standard validation, cursor/page pagination, normalized error responses, authorization middleware, and optimistic concurrency (`version`/ETag) for timeline mutations. API names remain subject to architecture review.

## 10. Release acceptance scenarios

1. Employee logs in with corporate credentials; backend derives correct NIP from identity.
2. Project owner creates workspace → project → subproject → task → subtask.
3. Task is assigned to employee NIP; task appears in that employee's My Tasks, not other employees' My Tasks.
4. Assignee updates `pending` → `in_progress` → `completed`, attaches evidence and comment; action log retains identity and timestamps.
5. Manager edits task plan end date through form; Gantt updates after save/reload.
6. Manager drags/resizes Gantt bar; form and database show exactly the new planned dates after reload.
7. Invalid date range and unauthorized Gantt mutation rejected with usable feedback.
8. Two users edit same task schedule; stale write cannot overwrite a newer version silently.
9. Meeting created with attendees, MoM documented, action item linked to task assigned to an employee.
10. Report counts reflect task statuses and visibility; export matches filtered on-screen results.
11. Unauthorized user cannot inspect or download attachments for private projects.
12. Gantt dates spanning December–January and leap years render correctly.

## 11. Open decisions / questions for IT owners

- Which DB engine, existing schema, and network access apply to `hris_employee`? What are actual column names and employee status rules?
- What is the company's identity provider / SSO and authoritative mapping to NIP?
- Is company-wide **view** allowed by default, or only application access?
- Must project/task have exactly one PIC, with additional collaborators?
- Are dates calendar-day or working-day based? How do holidays affect duration and dependencies?
- Should task status changes require manager approval before completion?
- Can assignees edit plan dates or only project managers?
- Where are attachment files stored, and what retention/security policy applies?
- What is the deployment environment (VPS/on-prem, container runtime, backup, reverse proxy)?
- Which Gantt library/license is permissible? Evaluate drag/resize, virtualization, accessibility and dependencies before adoption.

## 12. Recommended delivery phases

- **Phase 1 (P0):** auth+HRIS, permission, workspaces, projects, subprojects, tasks/subtasks, assignments, My Tasks, attachment/evidence, status/history, basic dashboard.
- **Phase 2 (P0 Gantt + P1 planning):** editable Gantt, bidirectional sync, date validation, zoom, version conflicts, baselines and dependencies.
- **Phase 3 (P1 collaboration):** meetings, MoM, action items, notification center, detailed activity feed.
- **Phase 4 (P1 reporting):** workload, plan vs actual, overdue, export Excel/PDF, optimization and QA.

**Implementation instruction:** `AGENTS.md` is the coding-agent operating guide; this SRS is the functional source of truth. Any ambiguity or scope change should be recorded as a decision before implementation rather than silently assumed.
