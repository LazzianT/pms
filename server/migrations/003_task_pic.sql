SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- Stores the person in charge (NIP from dbo.hris_Employee) for each task.
-- Department is not stored here; it is resolved from dbo.MASCOSTCENTER through hris_Employee.DepartID.
IF COL_LENGTH(N'dbo.pms_task', N'pic_nip') IS NULL
  ALTER TABLE dbo.pms_task ADD pic_nip VARCHAR(10) NULL;

COMMIT TRANSACTION;
