# Workspace Overview redesign

## Intent
Bring `/workspace` closer to the supplied PMS reference and login page: clean white canvas, restrained pastel-blue accents, fine hand-drawn character, readable hierarchy. The screen helps authenticated employees choose a workspace and scan its real project data.

## Goals
- Refine the current Overview layout, sidebar, welcome/header, four-item metric row, project section, upcoming tasks, activity, and workspace choices.
- Use the existing local Plus Jakarta Sans font, `workspace.png`, installed Lucide React icons, and hand-drawn assets where they fit.
- Keep desktop sidebar; make mobile navigation/control layout usable without horizontal page overflow.
- Keep keyboard focus, semantic controls, loading/error/empty states, and accurate Indonesian copy.

## Non-goals and constraints
- No changes to API, routes, authentication/session, data model, permission checks, or existing handlers.
- Do not fabricate numbers, projects, tasks, activity, people, or destinations. Values without data remain `Belum tersedia`; existing empty states remain truthful.
- Keep only the functional Overview navigation item. Do not add nonfunctional menu entries from the reference.
- Do not add dependencies or use the reference screenshot as a page background.

## Approaches
1. **Selected:** refine `client/WorkspacePage.jsx` and its existing workspace CSS in `client/styles.css`; preserve current state/handler boundaries. Smallest diff, least risk to behavior.
2. Extract presentation components into new files. Cleaner separation, but adds file churn with no need to alter the existing data flow; not selected.

## Visual direction
Use the supplied workspace reference for composition and proportions, while matching the existing login's white canvas, blue pastel highlights, black line-art, and restrained hand-drawn decoration. Keep the sidebar at left on desktop with logo, active Overview, picker, create action, and profile. Content starts with breadcrumb, dynamic welcome copy, sun icon, and the existing calendar/clipboard illustration. Follow with four evenly spaced metrics and light separators, then project table and two lower columns for upcoming tasks and recent activity. Show workspace choices with accessible buttons. Reflow sidebar, metrics, table, and lower sections at small widths; contain table scrolling within its region. Decorations must not obscure text or controls.

## Verification
Run the full test suite and production build. Use Playwright at desktop, tablet, and mobile widths to inspect the actual `/workspace` render, workspace picker, create action, keyboard focus, loading/error/empty states, asset loading, and overflow. Confirm auth and API contracts remain unchanged.
