# Admin experience for Payload clients: design

Settled in a grilling session on 2026-12-01. This is what `payload-plugin-admin-kit` and the `tailor-payload-admin` skill are built from.

## Problem

Our Payload projects ship the stock admin: Payload's collection-card dashboard and a sidebar whose groups and order follow the `collections` array. Clients have their own workflows, and the admin does not show them. When a project does build workflow UI, it is reachable only through the stock navigation.

| Project | Dashboard | Sidebar | Workflow behind it |
| --- | --- | --- | --- |
| Brewline (`focusreactive/brewline-ecom-demo`) | Stock cards | Developer categories ("Settings" first, "Global Components") | Quote pipeline (new → in progress → quoted → closed) hidden in a plain list |
| Tornos (client) | Stock cards | 10 groups in config order, system groups visible | Review and translation workflows behind one nav link; `DESIGN.md` asks for a dashboard that was never built |
| PDK (migration demo) | Stock cards | Starter defaults | None yet; the RFP asks for roles, scheduling and review |
| Better Places (migration demo) | Custom work-queue view | Ordered, relabelled, hidden by role | Fact checks, price freshness, cross-brand counterparts |

Better Places was built from a single prompt and is **not** the target: it proves Payload can be customised, and shows poor visuals, UI bugs and UX issues. It is the "before" to measure against.

The aim is an admin that is both unique to the client and better than stock Payload. Anything that improves Payload for every client goes into a package.

## Deliverables

Both live in this repo.

### `payload-plugin-admin-kit`

General improvements, installed by `create-ideal-cms` with neutral defaults so every new project has them before the skill runs. The kit's own UI follows the `payload-plugin-ui` skill.

- **Sidebar.** Replaces `admin.components.Nav`, built from Payload's own nav parts (`groupNavItems`, `NavGroup`, `DefaultNavClient`) so it still looks native. It adds group order, icons, dividers, counts, links to query presets (`?preset=<id>`) and custom views, and grouping per role. Payload has no config for any of these. v4 rebuilds the nav, and the port happens here once for every client; client projects never replace the nav themselves.
- **Dashboard.** Built on Payload's modular dashboard (`admin.dashboard.widgets`, `defaultLayout({ req })` per role; experimental since 3.69, API renamed in 3.79). The kit provides:
  - a base widget and data helpers that read with the viewer's access
  - a work queue driven by a saved query preset, quick-create, scheduled items, stale content, recent activity
  - chart building blocks
  - helpers to register custom root views with an access check and a nav link (Payload makes these public by default and never puts them in the nav)
- **Branding.** Logo, icon, favicon, title suffix, a branded login screen, and one accent colour mapped onto Payload's theme variables with a contrast check in light and dark. Fonts and wider colour changes are out by default.
- **Drift check.** A warning in development, and a failing CI test, when a collection or global is neither placed in the sidebar config nor explicitly hidden.

### `tailor-payload-admin` skill

Lives in `.agents/skills/` next to the other repo skills, so client projects get it through the skills setup. In `focusreactive-labs`, `cms-demo` calls it at presale instead of doing its own admin pass. The admin-shaping rules in `focusreactive-labs/projects/sales/rules/editor-native-schema.md` (nav ordered by use, client vocabulary, tabs past 8 fields) move into this skill; that file keeps only content-model rules.

## How the skill runs

It does not ask which project stage it is in. Presale, development and support differ only in which evidence exists. The one hard requirement is a Payload app, which exists even at presale because the migrator generates one.

1. **Sources.** It lists what it will read and the user adds or removes items: the codebase, the client's external Slack channel and canvases, the knowledge graph, call notes, the sales deal folder and RFP, the old CMS and `.migration/artifacts`, real edit activity (versions, `updatedBy`, `audit-log` events), and an editor interview template for gaps. **Stop.**
2. **Findings.** Editors and roles, their recurring jobs and how often they do them, their problems, and the evidence behind each. **Stop.** This is the most important checkpoint, because every later step builds on it.
3. **Prototype.** A throwaway HTML mock-up, published as a private page, showing the current admin and the proposal side by side, filled with the client's real collection names and document titles.
   - It uses Payload's layout by default and brings in new UI (charts, modals, sliders) where Payload's building blocks don't solve the problem.
   - It shows alternatives where two options are both reasonable.
   - Each change carries a plain-English reason tied to a finding.
   - A short visual direction, written with the `frontend-design` skill from the client's site and design tokens, sits at the top.

   **Stop.**
4. **Implementation.** It builds the approved direction directly, with no trial branch. Widgets unique to one client live in the client repo; a client widget that a second client needs moves into the kit. Then the agent checks its work (below) and hands over to a human. For a live client it also writes a "What's new in your admin" note with before/after screenshots, and it keeps the placement of anything editors use daily unless a finding says that placement is the problem.

If the app cannot run with seed data and a test user per role, the skill stops after step 3 and says why.

## Scope

- First: sidebar, dashboard, branding.
- Next: list views (columns, query presets, filters) and edit views (tabs, grouping, help text), through the same prototype-and-review path.
- Out: custom workflow pages such as a content calendar or a review queue. The skill flags the need and stops.

## Visual rule: native frame, distinctive content

- **Native:** list views, edit forms, buttons, inputs and the sidebar's structure. Editors know these patterns, and they upgrade cleanly to v4.
- **Distinctive:** the dashboard and new screens built from widgets can use their own visuals (charts, imagery, brand typography, new interaction patterns). Each element traces back to a finding and uses Payload's light/dark theme variables and spacing.
- The sidebar is the borderline case: native structure, with the client's character shown through icons, dividers and the accent colour.

## Quality bar

- **UI bugs:** light and dark themes, desktop and laptop widths, every role, every admin language. No console errors, broken links, stale import map, or items visible to the wrong role.
- **UX:** every main editor job starts from the dashboard or sidebar in one click and takes no more clicks than before. No developer terms in the sidebar. Each role sees only what it uses.
- **Fresh eyes:** a separate agent reviews screenshots of the result without being told the reasoning.
- The agent counts clicks for each job before and after, logged in as each role.

## Memory between runs

`docs/admin-experience.md` in the client repo records findings, decisions, the prototype link, and what was rejected so later runs don't propose it again. Evidence is paraphrased with a pointer to its source (e.g. "call 2026-11-12", "#client-x thread"), never quoted verbatim. People are named only by role.

## Existing plugins to build on

- `payload-plugin-workflows` already ships a modular-dashboard widget (*Waiting on you*, plus a board per workflow). The kit's work queue covers status fields and query presets; for approval workflows the skill places the workflows widget instead of rebuilding it.
- `payload-plugin-audit-log` is the source of real edit activity for step 1.
- `payload-plugin-stacked-editing` already provides Sanity-style stacked panels for blocks and arrays. That was the split-off "better block editor" track; what is left there is evaluating it and adopting it in `create-ideal-cms` and the pilots.

## Build order

1. Kit: sidebar replacement and drift check. Depends on nothing.
2. Kit: branding. Depends on nothing.
3. Kit: dashboard base widget, data helpers and generic widgets, composed with the workflows widget.
4. Skill: steps 1–3 (sources, findings, prototype). Can start alongside 1–3, since it produces specs and mock-ups only.
5. Skill: step 4 and the agent check. Depends on 1–4.
6. Pilot on Brewline (the quote pipeline), then Tornos (rich evidence, review and translation workflows). Compare both against Better Places.
7. Install the kit in `create-ideal-cms`, wire `cms-demo` to the skill, and move the admin rules out of `editor-native-schema.md`.
