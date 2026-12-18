# Workspace Overview visual refinement

## Intent
Bring the existing PMS Workspace Overview closer to the supplied reference: a calm, readable project workspace with a light sidebar, open tables, clear task and activity columns, and consistent outline icons. Users need to scan team work quickly. The visual target is the user's attached `referenceImage/workspace.png`; preserve the existing route, session check, sample content, and interactions.

## Goals
- Load Plus Jakarta Sans locally and apply it throughout Workspace.
- Replace Unicode/emoji icon glyphs with consistent SVG icons; use Lucide React, selected by the user.
- Replace emoji avatars with initials in subtle circular placeholders unless real profile-photo data already exists. Current session exposes NIP only, so use NIP initials/characters without fabricating photos or names.
- Refine desktop sidebar, welcome area, summary row, project table, tasks, activity timeline, spacing, typography, hover/focus states, and responsive mobile layout to follow the supplied reference.
- Keep the supplied planning illustration uncropped and preserve image ratio.

## Non-goals and constraints
No changes to login/session/business logic, displayed sample values, navigation destinations, data source, or dashboard features. Do not invent employee names, photos, statistics, or functional destinations. Preserve mobile usability and reduced-motion support. Do not use CDN fonts.

## Approaches
1. **Selected:** add Lucide React and self-host the Plus Jakarta Sans variable font; use initials as the avatar fallback. This best meets the requested icon fidelity and reliable font loading.
2. Hand-author SVG icons and load the font from a CDN. Avoids an icon dependency but adds manual icon maintenance and external font availability; not selected.

## Visual direction
Match the supplied PMS reference: white main canvas, very-light-gray sidebar, charcoal type and outline icons, restrained blue for primary actions and active navigation, thin separators, no elevated cards. Use Plus Jakarta Sans for readable Indonesian UI text. Keep current content structure and compact workspace overview, while enlarging body text and row heights to the requested scale. The reference's planning illustration supports the welcome summary; no new artwork or fabricated photos.

## Acceptance
Direct `/workspace` still checks the signed-in session; login flow and existing data remain unchanged. At desktop, sidebar is about 280px, four summaries align in one row, and project/task/activity content follows the reference hierarchy. At mobile, controls remain usable, tables scroll within their region, and the document has no horizontal overflow. Verify font loading, SVG-only interface icons, avatar fallback, focus/hover states, reduced motion, test suite, production build, and desktop/mobile browser renders.