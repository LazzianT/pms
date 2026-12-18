SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.pms_project_member', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.pms_project_member (
    project_id INT NOT NULL,
    employee_nip VARCHAR(10) NOT NULL,
    created_at DATETIME2(3) NOT NULL CONSTRAINT DF_pms_project_member_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_pms_project_member PRIMARY KEY (project_id, employee_nip),
    CONSTRAINT FK_pms_project_member_project FOREIGN KEY (project_id) REFERENCES dbo.pms_project(project_id) ON DELETE CASCADE
  );
  CREATE INDEX IX_pms_project_member_employee_nip ON dbo.pms_project_member(employee_nip);
END;

COMMIT TRANSACTION;
