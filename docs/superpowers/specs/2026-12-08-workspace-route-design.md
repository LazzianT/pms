# Workspace route design

- Intent: send authenticated users from login to a new `/workspace` overview, styled after `referenceImage/workspace.png`.
- Scope: add client-side routing, redirect after successful HRIS login, check `/api/auth/me` before showing workspace, and render a responsive overview with representative dashboard content. No new backend data model or workspace APIs; dashboard figures and rows remain clearly sample content until real PMS data exists.
- Approaches: React Router provides maintainable routes and redirects but adds one dependency; manual History API avoids that dependency but adds custom routing behavior. Selected React Router, as requested.
- Constraints/calls: keep existing React/Vite/Express setup and `/client` + `/server` structure; preserve login behavior and signed-cookie session. Unauthenticated direct visits return to login. Workspace visuals follow the supplied reference and use `rawAssets/worksapceImage.png`; navigation actions beyond the overview are placeholders, not additional routes.
- Success: successful login reaches `/workspace`; direct unauthenticated access returns to login; workspace matches the reference hierarchy, adapts to mobile, and tests/build pass.
