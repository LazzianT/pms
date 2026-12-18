# Workspace Create Diagnostics

- **Intent:** Find which stage makes `POST /api/workspaces` return 503, without exposing SQL errors to the browser or changing endpoint behavior.
- **Scope:** Add an internal stage label to the existing failure log for employee lookup, store initialization, workspace insert, and post-insert read/shape. Keep the generic 503 response and existing transaction handling.
- **Non-goals:** Change schema, insert/query behavior, authorization, client UI, or diagnostics for other endpoints. Do not log personal data or credentials.
- **Approaches:** (1) Stage labels only for workspace creation (chosen: smallest targeted change); (2) labels for every API endpoint (broader and unnecessary for this report).
- **Verification:** Run the existing test suite and add/adjust a focused assertion that stage context is logged on a create-workspace failure without changing the 503 response.
