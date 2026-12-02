# Prototype

*Loaded at step 3. The prototype is a throwaway HTML page that settles the direction before any code is written; it is never turned into the implementation.*

## What the page holds, top to bottom

1. **Visual direction.** Load the `frontend-design` skill and write a short direction (five lines at most) from the client's own site and design tokens: the accent colour, the type, the imagery, the mood. It governs the dashboard and widget screens only, because the frame stays Payload's (SKILL.md, Rules).
2. **Per role, before and after side by side**: the sidebar and the dashboard as the role sees them after signing in, and the login screen once.
   - Before: a screenshot of the running admin when it runs, else a rebuild from the config.
   - After: the proposal.
3. **A reason on every change**: one plain-English sentence beside the change, ending in the finding's ID ("New quote requests open from the top of the sidebar, because they wait until someone filters the list today. P1"). A change with no finding is cut.
4. **Alternatives** where two options are both reasonable (a work queue in the sidebar, or a dashboard widget only): show both, labelled A and B, with the trade-off in one line each.
5. **Proposed next** (optional): list-view or edit-view changes, each marked "needs your review before it is built", because those are built only after approval here (SKILL.md, Rules, Scope).
6. **Not built**: any custom workflow page the findings call for, named with its finding.

## How it looks

- Use Payload's layout by default: the sidebar with titled sections and groups, the dashboard grid of widgets, Payload's light theme with a dark-theme toggle. Take the colours and spacing from Payload's CSS variables (`--theme-bg`, `--theme-elevation-*`, `--theme-text`, `--base`) read from the running admin or from `@payloadcms/ui`'s stylesheet in `node_modules`.
- Bring in new UI (a chart, a modal, a slider, a timeline) where Payload's building blocks do not solve a finding, and say which finding.
- Fill it with real data: the client's collection labels, real document titles from the seed or the database, real counts. Lorem ipsum or "Item 1" is a defect, because the session owner judges the direction by recognising their client's content.
- Every label follows [`admin-rules.md`](admin-rules.md).
- Only what the kit can build is shown as built: sidebar sections, groups, icons, counts, queue links, view links, per-role sidebars and dashboards, the kit's widgets (work queue, quick-create, scheduled, stale, recent activity), charts, branding (logo, icon, favicon, title suffix, login image and tagline, one accent colour). Anything else is a client widget or view and is marked "built in the client repo".

## Publishing

- If the session has a tool that publishes a private web page (an Artifact or page tool), publish the page with it and put the link in `docs/admin-experience.md`.
- If it has none, write the page to `docs/admin-prototype.html`, beside the memory file, give the session owner that path, and say that the page was not published, so the memory file records a path, not a link. Use that path, not a scratch directory, because a later run finds the prototype from the memory file and a scratch directory gets wiped.
- The page contains no names of people, no emails and no verbatim quotes, because it may be shared with the client.

Done when the page exists at a link or a path, the session owner has been told which, and the link or path is in `docs/admin-experience.md`.
