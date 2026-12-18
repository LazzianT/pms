# PMS migrations

Migrations are operator-run; application startup never applies them. Back up the target database before execution.

Run `001_workspace_project_foundation.sql`, then `002_project_members.sql` using SQL Server Management Studio or `sqlcmd` against the configured PMS database. Verify `dbo.pms_project_member` and its primary key/index afterward. Migration 002 requires the live singular `dbo.pms_project` table.

Rollback: after taking a fresh backup and confirming no data must be retained, drop `dbo.pms_projects`, `dbo.pms_workspace_members`, then `dbo.pms_workspaces` (and their named indexes/constraints drop with the tables). This is destructive; export required PMS data first. The migration does not modify HRIS objects.
