-- 006: evidence files for finished tasks. A task can only be marked done after at least one evidence file is attached.
-- The files themselves live on the server disk (UPLOAD_DIR); this table only keeps their metadata.
-- No foreign key on purpose: id column types differ between the repo migrations and the live database, and evidence rows
-- are removed by the application. Run once in SSMS against the PMS database, BEFORE deploying the version that reads it.
-- Safe to re-run: the table and index are only created when missing.

IF OBJECT_ID(N'dbo.pms_task_evidence', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.pms_task_evidence (
    evidence_id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_pms_task_evidence PRIMARY KEY,
    task_id BIGINT NOT NULL,
    original_name NVARCHAR(200) NOT NULL,   -- file name shown to users
    stored_name VARCHAR(80) NOT NULL,       -- random name on disk (<uuid>.<ext>), never the user's file name
    content_type VARCHAR(100) NOT NULL,     -- detected from the file content: image/jpeg, image/png, image/webp or application/pdf
    size_bytes INT NOT NULL,
    uploaded_by VARCHAR(10) NOT NULL,
    uploaded_at DATETIME2(3) NOT NULL CONSTRAINT DF_pms_task_evidence_uploaded_at DEFAULT SYSUTCDATETIME()
  );
  CREATE INDEX IX_pms_task_evidence_task ON dbo.pms_task_evidence(task_id);
END;

-- Check (read-only):
-- SELECT TOP (10) evidence_id, task_id, original_name, content_type, size_bytes, uploaded_by, uploaded_at FROM dbo.pms_task_evidence ORDER BY evidence_id DESC;
