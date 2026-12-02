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

Sign in once per role into its own named session, so each role's cookies stay apart. Use the local test users (one per role); create a missing one in the local database only.

## Clicks per job

For every job in the findings and every role that does it, count the clicks from `/admin` right after sign-in to the screen where the job's work happens (the list filtered to the right rows, the document, the create form). A click is one activation of a link, button or menu; typing does not count.

- **Before**: on the admin as it is, before any edit in step 4.
- **After**: on the built admin, with the same jobs, roles and end screens.
- Put both in the "Clicks per job" table of `docs/admin-experience.md`.

The bar: every main job starts from the dashboard or the sidebar in one click, and no job takes more clicks after than before. A job that misses either is a defect.

Payload starts with the sidebar closed at 1440 pixels wide and narrower, so there a job reachable only from the sidebar costs two clicks (open the menu, then the entry). Count at both widths of the walk, and give every main job a one-click route on the dashboard.

## The walk

For every role, walk every job of that role from the dashboard or the sidebar, and open each sidebar entry and each dashboard widget link once. Then take screenshots of the dashboard, the sidebar with every group open, one list, one edit view and the login screen:

- in the light theme and the dark theme, forcing each one: set the theme in Payload's account settings, or emulate `prefers-color-scheme` in the browser (`agent-browser set media light` or `dark`, then reload), because Payload's automatic theme follows the browser and an unforced run takes the same theme twice;
- at 1440 and 1280 pixels wide;
- in every admin language the config enables (`i18n.supportedLanguages`), at one width and theme for the second and later languages.

Name each file `<role>-<screen>-<theme>-<width>[-<lang>].png`, and keep them with the run's evidence, outside the client repo's source.

## What counts as a defect

Record every one of these, as each role:

- a console error or a failed request on any page walked;
- a link that leads to a 404, Payload's unauthorized screen, or an empty page;
- an import-map error ("PayloadComponent not found" or a blank where a component belongs): run `generate:importmap` again and restart;
- an entry, count or widget a role sees but must not, or one it needs and cannot see (compare with the findings' Roles table);
- a count that differs from the row count of the list its link opens;
- a word from the banned list in [`admin-rules.md`](admin-rules.md) anywhere in the sidebar or on the dashboard;
- broken layout in either theme or width: overlapping text, clipped labels, a widget overflowing its cell, text below the accent's contrast;
- the kit's dev-startup warnings (unplaced collections and views, a view without a sidebar, a replaced `admin.components.Nav` or graphics `Logo`/`Icon`, accent contrast, unknown widget slugs, a queue whose preset is not found or whose title more than one shared preset carries, a queue on a collection without query presets), read from the dev server log. Each starts with `admin-kit:`.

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
