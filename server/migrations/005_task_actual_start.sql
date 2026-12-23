-- 005: actual start date and deviation reasons of a task.
-- Until now only the actual end date (actual_end_at) was stored. Marking a task as done now asks for both actual dates,
-- plus a reason when the task started before its plan or finished after its plan.
-- Existing finished tasks keep these columns NULL.
-- Run once in SSMS against the PMS database, BEFORE deploying the app version that reads these columns.
-- Safe to re-run: each column is added only when it is missing.

IF COL_LENGTH(N'dbo.pms_task', N'actual_start_at') IS NULL
  ALTER TABLE dbo.pms_task ADD actual_start_at DATE NULL;

IF COL_LENGTH(N'dbo.pms_task', N'actual_start_reason') IS NULL
  ALTER TABLE dbo.pms_task ADD actual_start_reason NVARCHAR(500) NULL;   -- why work started before the plan start

IF COL_LENGTH(N'dbo.pms_task', N'actual_end_reason') IS NULL
  ALTER TABLE dbo.pms_task ADD actual_end_reason NVARCHAR(500) NULL;     -- why work finished after the plan end

-- Check (read-only):
-- SELECT TOP (5) task_id, status, plan_start_date, plan_end_date, actual_start_at, actual_end_at, actual_start_reason, actual_end_reason FROM dbo.pms_task ORDER BY task_id DESC;
