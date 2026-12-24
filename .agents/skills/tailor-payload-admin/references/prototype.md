# Prototype

*Loaded at step 3, after the widget catalog in [`widgets.md`](widgets.md). The prototype is a throwaway HTML page that settles the direction before any code is written; it is never turned into the implementation.*

## Before the page

1. **Demo data.** When a catalog chart or list would show only a few points from the records step 1 counted, write realistic demo data that fits the schema: real field names and select values, the client's product and page titles from the seed, synthetic companies and contacts, dates as days before or after the seeding day, spread over two 90-day windows so the previous period has values. Write it as `docs/admin-demo-data.json`, because step 4's local demo seed loads the same file and the built admin then shows what the session owner approved.
2. **Tokens and fonts from the site's code.** Read the colours, type families, radii and shadows from the client's front end (CSS variables, the Tailwind theme, `next/font` calls, a brand guide in the repo). Fill every key of the kit's `ThemeTokens` for light and dark (implementation.md, The options), because the prototype's palette becomes `branding.tokens` as it stands. Derive a colour the site lacks (a dark sidebar, chart colours) from the site's own palette, never from a stock one.
3. **Visual direction.** Load the `frontend-design` skill and write a short direction (five lines at most) from those tokens: the type, the imagery, the mood, what makes this admin this client's.

## What the page holds

1. **The branded shell**: the sidebar with its sections and collapsible groups (Dashboard first, the group holding the current page open), the top bar with ⌘K search, "+ Create" and the light/dark toggle. Search shows its groups (Go to, Create, then one per searched collection, with photos where the collection has them) and highlights the match; "+ Create" opens a drawer with the collection's real fields.
2. **Per role, the dashboard** built from the catalog's defaults, with its header and the 7 / 30 / 90-day range that changes every number and chart.
3. **The settings modal**, opened from a gear in the top bar, with two sections. Administration: the entities that configure the site rather than hold its content (accounts, API keys, redirects, site-wide settings), each with an icon, a label and a one-line description, shown per role. Dashboard: one switch per catalog widget the role may see, on for "On by default" and off for "Available", where the session owner switches roles and picks each role's defaults, and a "Reset to default". Beside it, a strip showing each kind loading, empty, without access and failed.
4. **One list view and one edit view, restyled**: the list with saved views as chips with counts, status dots and two-line cells; the edit view with its document bar, status steps and grouped fields. Pick the collection of the busiest daily job. They must read as Payload's views refreshed, not a different app, because they stay Payload's views (SKILL.md, Rules).
5. **A reason on every change**: one plain-English sentence beside the change, ending in the finding's ID ("New quote requests open from the top of the sidebar, because they wait until someone filters the list today. P1"). A change with no finding is cut.
6. **Before**, per role: a screenshot of the running admin when it runs, else a rebuild from the config, and the login screen once.
7. **Alternatives** where two options are both reasonable: show both, labelled A and B, with the trade-off in one line each.
8. **Not built**: any custom workflow page the findings call for, and every catalog row cut for a missing field, each named with its finding.

Label the role switcher, the modal's per-role picking and the state strip as review controls, because step 4 builds only product: the built modal works per user, and its role defaults come from `dashboard.layouts`.

## How it looks

- The frame is Payload's: sidebar on the left, top bar, dashboard grid, list and edit views in their places. Everything inside it carries the client's tokens and fonts.
- Lay out the dashboard on the 12-column grid that maps to Payload's widths ([`widgets.md`](widgets.md), Default dashboards), because a span with no Payload width cannot be built. Cards in a row line up in height.
- Fill it with real data: the client's collection labels, real document titles, the demo data's counts. Lorem ipsum or "Item 1" is a defect, because the session owner judges the direction by recognising their client's content.
- Page changes animate the way the kit's do: the content fades in and rises a few pixels while the sidebar and top bar stay still, widgets settle in a short stagger, the modal scales in, and nothing moves under reduced motion.
- Every label and empty text follows [`admin-rules.md`](admin-rules.md).
- Only what the kit can build is shown as built: sidebar sections, collapsible groups, icons, counts, queue links, view links, per-role sidebars; search over configured collections and "+ Create" over permitted ones; the widget kinds in [`widgets.md`](widgets.md), the shared date range and the settings modal; list chips from shared presets, status and two-line cells, status steps; branding (tokens for both themes, fonts, radii, logo, icon, favicon, title suffix, login image and tagline). Anything else is a client widget or view and is marked "built in the client repo".

## Check before showing it

- Look at it at 1280, 1440 and 1920 wide, in light and dark, and at every widget in each of its states. Fix clipped labels, unaligned cards and text below 4.5:1 contrast.
- Ask: "Could this pass for another client's admin?" Put each role's dashboard beside those of earlier clients (ask the session owner for their screenshots or `dashboard.layouts`). The same kinds in the same order, or a look that survives swapping the logo and the names, means the choice came from the example and not from this client's jobs. Rework it first, because an admin that feels generic is the failure this step exists to prevent.

## Publishing

- If the session has a tool that publishes a private web page (an Artifact or page tool), publish the page with it and put the link in `docs/admin-experience.md`.
- If it has none, write the page to `docs/admin-prototype.html`, beside the memory file, give the session owner that path, and say that the page was not published, so the memory file records a path, not a link. Use that path, not a scratch directory, because a later run finds the prototype from the memory file and a scratch directory gets wiped.
- The page and the demo data contain no real person's name or email and no verbatim quotes, because they may be shared with the client.

Done when the page exists at a link or a path, the session owner has been told which, both checks above pass, and the link or path, `docs/admin-widgets.md` and any `docs/admin-demo-data.json` are recorded in `docs/admin-experience.md`.
