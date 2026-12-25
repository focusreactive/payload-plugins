# Checking the result

Try the finished admin the way an editor would, and fix what doesn't work before the lead sees it.

Use the `agent-browser` tool, and run `agent-browser skills get core` first for its current commands. If you can't open a browser at all, tell the lead that this check wasn't done.

Keep a separate signed-in session for each role and one for the user without a role.

## Count the clicks

For each job and each role that does it, count the clicks from the first page after sign-in to the place where the work happens: the record, the form, or the list if that's where they work. Typing doesn't count. Do this once before you change anything and once at the end, and put both in `docs/admin-experience.md`.

Every main job should start with one click from the dashboard or the sidebar, and no job should take more clicks than before. Settings that people rarely touch may take one more, since they move out of the sidebar.

## Go through the admin

Reset the test users' dashboards first, so that you see the new defaults.

As each role, do every job in the findings. Open every sidebar entry and every link on the dashboard. Then try what the role may use, and make sure the controls it may not use don't appear:

- **Date range:** every range changes the figures and charts that depend on it, leaves the all-time figures alone, and survives a reload.
- **Charts:** you can read the values with the mouse and with the arrow keys.
- **Search:** you can find and open a record from the keyboard, and nothing appears that this role can't read.
- **Create:** the menu offers only what this role may create, and creating a record works.
- **Saved views:** someone who may not share views gets an error when they try.
- **Sidebar areas:** every area has its own icon and a caption you can read in full, and picking it shows its links. On any page, the area it belongs to is the one picked. What waits for someone shows its count on Home, and on its area when that panel isn't open.
- **Sidebar, personal:** pin a link and open a record, then sign in from another browser. Both are on Home there. Sign in as another person: they have their own.
- **Sidebar, collapsed:** collapse it, and it stays collapsed on the next page and after a reload. Each area opens its panel over the page, from the keyboard too, and Escape closes it. Home still leads to the pinned links.
- **Phone:** at 390 pixels wide, the menu opens over the page with the same areas and closes when you follow a link.
- **Settings:** a widget you switch on or off stays that way after a reload, and the reset brings back the defaults.
- **Motion:** the content animates between pages while the sidebar and top bar stay still. With reduced motion switched on in the browser, those animations stop.
- **Your own widgets:** each one looks right while it loads, when it's empty, when access is denied and when it fails.

As the user without a role, confirm that you see nothing meant for a role, including when you open a custom page by its address.

## Take screenshots

For each role, take the dashboard with the sidebar open and collapsed, one other area of the sidebar, search, Create form, settings, restyled list and edit form. Take the login page too. Do this in light and dark, at 1280, 1440 and 1920 pixels. Force the theme each time, because Payload follows the browser's setting and you can end up with the same theme twice. For each further language, one theme and one width are enough.

Name the files `<role>-<screen>-<theme>-<width>.png`, with the language at the end if it isn't the main one, and keep them out of the client's source code.

## What to fix

- **Broken:** browser errors, failed requests, dead links, blank spaces where something should be, warnings from the kit in the server log.
- **Wrong access:** someone sees something they shouldn't, or can't find something they need.
- **Wrong numbers:** a count doesn't match the list it opens, or a queue doesn't start with whatever has waited longest.
- **Hard to read:** cut-off or overlapping text, contrast below 4.5:1.
- **Out of line:** card edges that don't share the same lines from row to row, a row that stops short, one card in another colour than the rest, a logo that disappears on the sidebar's Home panel in one theme.
- **Unclear words:** anything that breaks [admin-rules.md](admin-rules.md).
- **Generic:** a screen that still looks like standard Payload, a dashboard that could belong to another client, or a placeholder picture.

After each fix, check the affected role again.

## Get a second opinion

Start a separate agent on a strong model and give it only the screenshots. Don't explain the project, because you want to know what a new editor would notice. Ask it:

> These are screenshots of a CMS admin. List everything that would trouble an editor here: anything broken, confusing, inconsistent or hard to read, and any word they'd have to be taught. For each, name the screenshot and say how sure you are.

Check each point in the running admin and fix the real ones.

## Report

Give the lead:

- the clicks before and after;
- the screenshots;
- what you found and fixed, what's still open, and why;
- what the second opinion raised and what you did about it;
- anything you couldn't check.
