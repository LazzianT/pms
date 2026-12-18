# Adapt workspace persistence to the existing database

## Intent

Make workspace creation and membership use the existing SQL Server schema in `BMC`, without creating parallel tables or changing existing data. Project creation remains deferred until required priority and planning-date values are specified.

## Goals and constraints

- Use `dbo.pms_workspace` and `dbo.pms_workspace_member`, preserving current database data and schema.
- Keep API response contracts, authentication, authorization, and transactional workspace-plus-owner creation unchanged.
- Map the existing columns: `owner_nip`, `employee_nip`, `workspace_id`, and database identity IDs; preserve NIP as text including leading zeroes.
- Make workspace list/detail, membership list/add/remove operate against existing tables.
- Do not create or mutate projects in this change; project form lacks required `priority`, `plan_start_date`, and `plan_end_date` values.
- No migration or database schema changes.

## Approaches

1. Adapt the persistence store to the existing singular tables and map their columns to current API shapes. **Selected:** preserves live schema and data, smallest safe change.
2. Create the plural tables expected by the app. Rejected: creates parallel data and splits persistence.
3. Change project UI and semantics to populate required project columns now. Rejected for this scope: requires product decisions about priority and planning dates.

## Verification

Add/update store tests for workspace and owner inserts, singular table/column mapping, and membership CRUD. Run `npm test` and `npm run build`. If credentials permit, perform a real workspace write/read in a transaction and roll it back; report DB integration status separately from unit/build results.
