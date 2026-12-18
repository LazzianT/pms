# SDD ledger — plan: docs/superpowers/plans/2026-12-09-searchable-project-members.md

- Pre-flight: workspace search (Task 2) consumes Task 1 search store; aligned on `{workspaceId, projectId, term, limit}` and `{nip,name}` results.
- Pre-flight: member-management endpoint consumes Task 1 `addProjectMembers`; Task 1 must also return current project members for endpoint response.
- Pre-flight: no Git metadata exists in this workspace, so no worktree or commit/review ranges available. Baseline `node --test`: 66/66 pass.
- Ruling: migration follows the live singular schema (`pms_project`, `pms_workspace_member`, archive columns), not legacy plural names in migration 001 — current store and tests use singular names; cost if wrong: deployment schema mismatch, verify against target DB before applying.
