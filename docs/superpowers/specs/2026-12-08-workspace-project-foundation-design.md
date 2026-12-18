# Workspace and project foundation

## Intent

Replace the current static Workspace Overview with the first persistent business workflow: an authenticated employee creates a private workspace, adds/removes members, then creates and views projects inside that workspace. SQL Server stores PMS-owned records. HRIS remains read-only.

## Decisions

- Keep the existing signed session and `/api/auth/me` contract. Session NIP is the actor identity; never accept actor NIP from request payloads.
- Any authenticated employee may create a workspace. Creator is its owner and initial member.
- Workspace starts private. Only current members can discover/read it; membership controls project visibility too.
- Roles for this milestone: `owner` and `member`. Owner creates workspace projects and manages membership. Members can read; no mutation permission unless explicitly granted later. One owner minimum; owner cannot remove self while the only owner.
- Add a member by NIP after validating the employee against read-only HRIS. Reject unknown NIP and duplicate membership. Removing a member immediately removes access to workspace and its projects. Do not allow removing the last owner.
- Project belongs to exactly one workspace. Workspace access is inherited; no project-level membership table or independent visibility in this milestone.
- Project fields in this milestone: required trimmed name, optional description, owner NIP from current session, status defaulting to `planning`, created/updated UTC timestamps, archived flag. Reject empty/oversized input and duplicate names within one workspace (case-insensitive). Dates, priority, status editing, archive UI and search are deferred; do not invent their semantics.
- HRIS is external/read-only. Never create or alter HRIS records. Do not return birth dates or credentials from member validation.
- Keep unrelated login UI, authentication semantics, session lifetime and dashboard visual styling unchanged. Dashboard figures must stop presenting hard-coded sample data as real persisted business data; show empty states and actual workspace/project records instead.

## Data model

Add an operator-run, idempotent SQL Server migration under `server/migrations/` (exact filename assigned during implementation):

- `pms_workspaces`: identity/UUID primary key, name, nullable description, creator NIP, visibility constrained to `private`, created/updated UTC timestamps, archived flag.
- `pms_workspace_members`: workspace ID + NIP composite primary key, role constrained to `owner`/`member`, created timestamp; workspace FK with appropriate delete behavior. Owner membership is represented explicitly, not inferred only from creator.
- `pms_projects`: project ID, workspace ID, name, nullable description, owner NIP, status constrained/defaulted to `planning`, created/updated UTC timestamps, archived flag; workspace FK and unique active workspace/name key using a normalized name strategy.

Use database constraints for keys, roles, required values and ownership relationships. HRIS is not FK-linked across database boundaries. Store NIP as text to preserve leading zeroes. Migration must not modify HRIS tables. Document backup, execution, and rollback expectations; avoid automatic schema mutation at app startup.

## API behavior

All routes require the existing valid session and return JSON. Authorization is enforced in SQL-backed server logic on every request, not only in the UI. Use consistent 401 unauthenticated, 403 unauthorized, 404 inaccessible/nonexistent resource, 400 invalid input, 409 duplicate/conflict, and 503 dependency unavailable responses without leaking SQL details.

- `GET /api/workspaces`: list non-archived workspaces where session NIP is a member; return safe summary and caller's role.
- `POST /api/workspaces`: validate name/description; transactionally create workspace and owner membership; return created workspace.
- `GET /api/workspaces/:workspaceId`: return workspace, members (NIP and role only), and non-archived projects after membership check.
- `POST /api/workspaces/:workspaceId/members`: owner only; validate NIP and HRIS existence; insert member; reject duplicate.
- `DELETE /api/workspaces/:workspaceId/members/:nip`: owner only, prevent removal of last owner, and ensure access revocation applies to subsequent requests.
- `POST /api/workspaces/:workspaceId/projects`: owner only; validate name/description; creator becomes project owner; insert within workspace.
- `GET /api/workspaces/:workspaceId/projects`: member only; list non-archived projects.

Do not implement general directory search, roles beyond owner/member, project editing, tasks, invitations, notifications or audit event infrastructure in this milestone. Membership mutations should be designed so audit logging can be added later; do not claim audit coverage that does not exist.

## UI flow

- `/workspace` remains session protected.
- Workspace list/empty state offers create-workspace form.
- Selecting a workspace shows its name, member list, member management controls for owner, project list/empty state, and create-project form for owner.
- After successful creation/add/remove, refresh from canonical API response; do not rely on local-only state as persisted data.
- Members see workspace/projects read-only. Unauthorized controls are hidden, with backend still authoritative.
- Use Indonesian copy, existing visual system, accessible labels/status feedback, keyboard focus, and mobile-safe layout. Keep loading, empty, error, success and unauthorized states explicit.

## Error handling and integrity

- Parameterize all SQL; never interpolate NIP, IDs, names or descriptions into SQL.
- Use transactions for workspace + owner membership creation.
- Prevent cross-workspace reads/writes by scoping every query to workspace ID and membership.
- Normalize and validate NIP as a string, retaining leading zeros; confirm accepted NIP format against actual HRIS schema before implementation.
- Handle concurrent duplicate workspace/member/project inserts through unique constraints and map constraint violations to 409.
- Do not leak database connection errors, SQL, birth date, or member credentials.

## Tests and acceptance

- Unit/API tests with injected fake persistence and employee lookup: unauthenticated access, workspace creation + owner membership, member-only list/detail, owner-only mutations, member add/remove, unknown/duplicate NIP, last-owner protection, project creation scoped to workspace, duplicate name, validation errors, and SQL/dependency failure responses.
- Verify SQL migration is repeatable and constraints match rules in a configured SQL Server test environment; if unavailable, report this limitation rather than claiming DB integration verified.
- UI tests cover empty/list/create/select flows, owner/member controls, loading/error states, keyboard focus, and responsive behavior.
- Run full `npm test` and `npm run build`. Keep login tests and behavior unchanged.

## Deferred decisions

- Existing workspace/project visibility options (`company`, `workspace`, `restricted`) and broader sharing model.
- Whether members can create projects or receive narrower project roles.
- Workspace/project edit and archive policies, transfer/delete ownership behavior.
- Employee status rules and authoritative HRIS key/schema; directory search/cache.
- Audit retention/storage, invitations, project dates/priority, tasks and reporting.
- Production authentication hardening: current DOB-derived credential is weak and SRS says not production-approved.

## Scope caveat

SRS FR-PRJ-01 describes required project owner, status, visibility and dates. This foundation deliberately supplies owner from session, default status `planning`, inherited private visibility, and defers dates to keep the requested create-workspace → add-members → create-project path small. Confirm date/visibility policy before expanding project forms or reporting.
