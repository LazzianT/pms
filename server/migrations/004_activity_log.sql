-- 004: activity log for workspace and project events (membership, project creation, project status,
-- project member additions). Task field changes reuse dbo.pms_task_activity, which needs no change.
-- Run once in SSMS against the PMS database. Safe to re-run: it only creates the table when it is missing.

IF OBJECT_ID(N'dbo.pms_workspace_activity', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.pms_workspace_activity (
    workspace_activity_id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_pms_workspace_activity PRIMARY KEY,
    workspace_id BIGINT NOT NULL CONSTRAINT FK_pms_workspace_activity_workspace REFERENCES dbo.pms_workspace(workspace_id),
    project_id BIGINT NULL CONSTRAINT FK_pms_workspace_activity_project REFERENCES dbo.pms_project(project_id),
    actor_nip VARCHAR(10) NOT NULL,
    event_type NVARCHAR(40) NOT NULL,
    before_json NVARCHAR(MAX) NULL,
    after_json NVARCHAR(MAX) NULL,
    occurred_at DATETIME2(3) NOT NULL CONSTRAINT DF_pms_workspace_activity_occurred_at DEFAULT SYSUTCDATETIME()
  );
  CREATE INDEX IX_pms_workspace_activity_workspace ON dbo.pms_workspace_activity(workspace_id, occurred_at);
END;

-- Check first (read-only): the project status and task event type must accept the values the app writes.
-- SELECT name, definition FROM sys.check_constraints WHERE parent_object_id IN (OBJECT_ID('dbo.pms_project'), OBJECT_ID('dbo.pms_task_activity'));
