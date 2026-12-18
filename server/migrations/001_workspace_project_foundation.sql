SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.pms_workspaces', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.pms_workspaces (
    workspace_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_pms_workspaces PRIMARY KEY,
    name NVARCHAR(120) NOT NULL,
    description NVARCHAR(1000) NOT NULL CONSTRAINT DF_pms_workspaces_description DEFAULT N'',
    visibility VARCHAR(7) NOT NULL CONSTRAINT DF_pms_workspaces_visibility DEFAULT 'private',
    created_at DATETIME2(3) NOT NULL CONSTRAINT DF_pms_workspaces_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_pms_workspaces_visibility CHECK (visibility = 'private')
  );
END;

IF OBJECT_ID(N'dbo.pms_workspace_members', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.pms_workspace_members (
    workspace_id INT NOT NULL,
    nip VARCHAR(30) NOT NULL,
    role VARCHAR(6) NOT NULL,
    created_at DATETIME2(3) NOT NULL CONSTRAINT DF_pms_workspace_members_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_pms_workspace_members PRIMARY KEY (workspace_id, nip),
    CONSTRAINT FK_pms_workspace_members_workspace FOREIGN KEY (workspace_id) REFERENCES dbo.pms_workspaces(workspace_id) ON DELETE CASCADE,
    CONSTRAINT CK_pms_workspace_members_role CHECK (role IN ('owner', 'member'))
  );
END;

IF OBJECT_ID(N'dbo.pms_projects', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.pms_projects (
    project_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_pms_projects PRIMARY KEY,
    workspace_id INT NOT NULL,
    name NVARCHAR(120) NOT NULL,
    description NVARCHAR(1000) NOT NULL CONSTRAINT DF_pms_projects_description DEFAULT N'',
    status VARCHAR(20) NOT NULL CONSTRAINT DF_pms_projects_status DEFAULT 'planning',
    owner_nip VARCHAR(30) NOT NULL,
    created_at DATETIME2(3) NOT NULL CONSTRAINT DF_pms_projects_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_pms_projects_workspace FOREIGN KEY (workspace_id) REFERENCES dbo.pms_workspaces(workspace_id) ON DELETE CASCADE
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.pms_projects') AND name = N'UX_pms_projects_active_name')
  CREATE UNIQUE INDEX UX_pms_projects_active_name ON dbo.pms_projects(workspace_id, name COLLATE Latin1_General_100_CI_AS) WHERE status <> 'archived';

COMMIT TRANSACTION;
