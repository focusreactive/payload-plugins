# Agent check

*Loaded at step 4: once on the admin as it is, for the "before" clicks, and again after the build for the whole check. The agent checks that the basics work and feel natural; the session owner reviews after it.*

## Contents

- The browser
- Clicks per job
- The walk
- What counts as a defect
- Fresh-eyes review
- The report

## The browser

Use agent-browser. Run `agent-browser skills get core` before the first command and drive it the way that guide says, because its commands change between versions.
If `agent-browser` is not on the path, run it as `npx agent-browser`. If no browser can be opened at all, report the agent check as not done, with the error, and never hand over as if it passed.

Sign in once per role into its own named session, so each role's cookies stay apart. Use the local test users (one per role, and one without a role); create a missing one in the local database only.

## Clicks per job

For every job in the findings and every role that does it, count the clicks from `/admin` right after sign-in to the screen where the job's work happens (the list filtered to the right rows, the document, the create form). A click is one activation of a link, button or menu; typing does not count.

- **Before**: on the admin as it is, before any edit in step 4.
- **After**: on the built admin, with the same jobs, roles and end screens.
- Put both in the "Clicks per job" table of `docs/admin-experience.md`.

The bar: every main job starts from the dashboard or the sidebar in one click, and no job takes more clicks after than before. A job that misses either is a defect.

## The walk

Clear each test user's saved dashboard layout first, because a saved layout hides the role's new default.

For every role, walk every job of that role from the dashboard, the sidebar or "+ Create", and open each sidebar entry and each dashboard widget link once. Then, as each role:

- switch the date range through 7, 30 and 90 days and check that every number and chart changes and the URL keeps `?range=`;
- hover and arrow-key through one chart and read its tooltip;
- open ⌘K, search a record from the demo data, open it with the arrow keys and Enter, and check that no group the role cannot read appears;
- open "+ Create", check it lists only what the role may create, and create one record in the drawer;
- collapse a sidebar group, reload, and check it stays collapsed and opens when you visit a page inside it;
- open the gear, turn one widget on and one off, reload and check both choices held, then "Reset to default"; check Administration shows only what the role may read;
- as the user without a role, check that nothing meant for a role shows: no Administration entry, no widget or sidebar entry with a `roles` list, "nothing found" on the address of each client view, and no search or widget switches unless the policy grants them;
- move between pages and check the content animates in while the sidebar and top bar stay still, and that nothing moves with `prefers-reduced-motion: reduce` emulated.

Take screenshots of the dashboard, the sidebar with every group open, the search dialog, the create drawer, the settings modal, the restyled list and edit views and the login screen:

- in the light theme and the dark theme, forcing each one: set the theme in Payload's account settings, or emulate `prefers-color-scheme` in the browser (`agent-browser set media light` or `dark`, then reload), because Payload's automatic theme follows the browser and an unforced run takes the same theme twice;
- at 1280, 1440 and 1920 pixels wide;
- in every admin language the config enables (`i18n.supportedLanguages`), at one width and theme for the second and later languages.

Name each file `<role>-<screen>-<theme>-<width>[-<lang>].png`, and keep them with the run's evidence, outside the client repo's source.

## What counts as a defect

Record every one of these, as each role:

- a console error or a failed request on any page walked;
- a link that leads to a 404, Payload's unauthorized screen, or an empty page;
- an import-map error ("PayloadComponent not found" or a blank where a component belongs): run `generate:importmap` again and restart;
- an entry, count or widget a role sees but must not, or one it needs and cannot see (compare with the findings' Roles table);
- anything a user without a role can see or open that the findings give to a role;
- a count that differs from the row count of the list its link opens;
- a word from the banned list in [`admin-rules.md`](admin-rules.md) anywhere in the sidebar or on the dashboard;
- broken layout in either theme or width: overlapping text, clipped labels, a widget overflowing its cell, cards in a row of different heights, text below 4.5:1 contrast;
- a screen that looks like stock Payload or could pass for another client's admin: default greys, default type, a widget with no question behind it;
- a widget whose empty text does not say what fills it;
- the kit's dev-startup warnings (unplaced collections and views, a view without a sidebar, a replaced `admin.components.Nav` or graphics `Logo`/`Icon`, token contrast, unknown widget keys in a layout, a queue or chip whose preset is not found or whose title more than one shared preset carries, a `ranges` list that isn't positive whole numbers, a `defaultRange` outside `ranges`, status text below 4.5:1), read from the dev server log. Each starts with `admin-kit:`.

Fix each defect, then walk the affected role again.

## Fresh-eyes review

Start a separate agent with the screenshots only. Give it no findings, no prototype and no reasoning, because the point is what an editor sees cold. Set its model and effort explicitly (a strong model for judgment, high effort). Its prompt:

- "These are screenshots of a CMS admin, per role, theme, width and language. List every problem an editor of this site would hit: anything broken, confusing, inconsistent, hard to read, or that uses a word they would have to be taught. Report everything you see, however small. For each, name the screenshot file, what is wrong, and a grade 1-10 for how sure you are, saying what would change your mind for anything under 7."
- Give it an absolute path to write its report to before it replies.

Read its report, check each item against the running admin, fix what is real, and list what you did not fix with the reason.

## The report

Hand to the session owner:

- the click table, before and after, per role;
- the screenshots (or their folder);
- the defects found, each fixed or open with its reason;
- the fresh-eyes report and what was done about each item;
- anything not checked and why (for example "no second admin language configured").

Done when the report has every part above and no defect is open without a reason.
