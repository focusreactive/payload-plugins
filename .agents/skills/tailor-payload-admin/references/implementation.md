# Building it

Build what was approved. If you have a new idea along the way, ask the lead first.

The kit's README is the reference for every option, so keep it open. This file covers the order of work and the decisions the kit can't make for you.

## 1. Set up the kit

Follow the kit's [setup prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-admin-kit/AI_SETUP.md). Use it to install the kit, write the access policy and register the plugin. In place of its example options, use the ones you'll set in the next section, and run its last step, the access tests, after that.

The setup prompt has questions about who may do what. Suggest the answers from the roles in the findings, and have the lead confirm them before you change anyone's access.

## 2. Configure what was approved

1. Set the branding (the colours, fonts and both logos from the client's website, as in [prototype.md](prototype.md)), sidebar, search, Create menu, settings and dashboards through the kit's options. Take the widgets from `docs/admin-widgets.md`.
2. Create a saved view for every queue and every filter chip (the kit's `lists` option), in a migration or the seed, so that each database gets it.
3. Load the fonts. The sidebar brings its own, so set `branding.fonts.sidebar` only if the approved prototype shows another one there. Restyle the approved list and edit form with the components in the "Lists" section of the README.
4. Write custom widgets last, and only for what the kit can't do. They belong in the client's repo. Read data through the kit's helpers, so that nobody sees records they can't open. Use Payload's own UI components for menus, pickers and dialogs, because they already work with a keyboard and a screen reader. If the admin has more than one language, translate the text in them.

Keep any logo or icon that editors can already change themselves, and show it in the sidebar too. The README says how.

If editors already use this admin, leave the things they open every day where they are, unless a finding says the place is the problem.

## 3. Load the sample data

Skip this if the prototype used the project's own data.

Write a separate script for `docs/admin-demo-data.json`, and don't call it from the normal seed, which may also run on a shared database. The script should:

- **Refuse to run anywhere but locally.** Check this before connecting or importing the Payload config. Parse the database URL the way the driver does, because a parameter such as `?host=` can override the visible host. Accept only `localhost`, `127.0.0.1` or `::1` over the database's normal protocol, without `sslmode`. Refuse if `NODE_ENV` is `production` or the `--local` flag is missing. Print the host and port it's about to write to.
- **Be safe to run twice.** Match records by something stable, such as a slug. A second run should add nothing and move the dates up to today.
- **Set the dates in the database.** Payload stamps new records with the current time, so change `createdAt` and `updatedAt` afterwards with `payload.db.updateOne`. For collections with drafts, change the latest version too, with `payload.db.updateVersion`.
- **Schedule publishing as jobs.** A date in the future isn't enough, so queue a job with `payload.jobs.queue`.
- **Contain no users or passwords.**

Test the script before you rely on it. Run it twice and compare the record counts, check that the newest record is from today, and confirm that it refuses a database URL that isn't local.

Take pictures of page sections from the client's own site. Don't use placeholders or images hosted by someone else.

## 4. Make sure it runs

Generate the import map and the types, then restart the app. Editing the config while it runs can fill the log with errors that disappear after a restart. Sign in as each role and as the user without one. Read the server log: the kit's messages start with `admin-kit:` and say what to fix. Then run the type check or a production build, which catches mistakes the dev server doesn't, and the access tests from the setup prompt.

## 5. Write a note for the editors

Do this if people already use the admin, once the final check has passed. Save it in `docs/` and link it from `docs/admin-experience.md`. In plain words, tell them:

- what changed and how it helps them, one line for each change, with before and after screenshots;
- how to choose their own widgets and go back to the standard set, if their role can;
- who to ask, by role.
