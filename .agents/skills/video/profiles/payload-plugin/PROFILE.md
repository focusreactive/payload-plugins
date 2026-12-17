# Profile: Payload plugin demo

A demo of one plugin of `focusreactive/payload-plugins`, recorded in that repo's `apps/cms` admin, for people who have never seen the plugin.
Often it goes under the plugin's heading in the root `README.md`.

- `payload.js` adds Payload helpers to `window.__d`; list it in the config's `inject`.
- `examples/video.config.example.mjs` is a config with Payload login and restore.
- `examples/steps.audit-log.js` is a finished script for the admin of the audit-log plugin.
- `examples/steps.visual-editing.js` is a finished script that works inside the Live Preview iframe, with real typing and clicks.

## Brief

- Read the plugin `README.md` and source before choosing scenes, and pick features that are easy to see in the admin.
- Outro title: `payload-plugin-<name>` / `@focus-reactive · open source`.
  A long package name goes on two lines (`payload-plugin-` / `<name>`).

## Environment

- Use a separate git worktree from `origin/main`. Run `apps/cms` from it.
- Give it its own Neon branch made from a recent preview branch of the `apps/cms` project. Never use the production branch.
  - `neon projects list --org-id <org>` and `neon branches list --project-id <id>` find them.
  - `neon branches create --project-id <id> --parent <preview branch id> --name video/<plugin>`.
  - `neon connection-string <branch id> --project-id <id> --database-name neondb [--pooled]`.
- Pull env with `vercel link --project <cms project> --scope <team>` and `vercel env pull .env.local --environment=preview` in `apps/cms`.
  Then remove `VERCEL*`, `POSTGRES_*`, `PG*` and the old `DATABASE_URL*`, set `DATABASE_URL` to the new branch and `NEXT_PUBLIC_SERVER_URL` to `http://localhost:3333`.
- The Blob token is shared with preview, so don't upload or delete media. Media missing from Blob is replaced in `setup()` with `page.context().route(...)`.
- Create a separate `video-admin` user.
  With no admin login at hand, insert it into `users` with Payload's hash: `salt = randomBytes(32).hex`, `hash = pbkdf2Sync(password, salt, 25000, 512, "sha256").hex`.
- Seed data that covers every scene through the Payload API or SQL on the branch.
- To restore a document, save it once (`GET /api/<collection>/<id>?draft=true&depth=0&locale=<locale>`) and `PATCH` it back in `prepare()`.
- Build and start: `bun install`, then `bunx turbo run build --filter=cms...`, then `bunx next start --port 3333` in `apps/cms`.
  `next start` does not serve files added to `public/` after it started, so keep video files out of `public/`.

## Payload selectors

- `d.field(name)`: the field wrapper of `#field-<name>`; nested names use `__` (`hero__0__heading__title`).
- `d.col(name)`: the list column `#heading-<a__b>` and its `.cell-<a__b>` cells.
- `d.rows()`: list rows, `table tbody tr`.
- List filters go in the URL as `where[or][0][and][i][field][op]=value`.
- With autosave, wait until "Saving" disappears and the final status (for example "Revert to published") shows.

## Live Preview

- Set the preview zoom so the frontend shows its desktop layout. At 100% the Live Preview pane is narrower than most desktop breakpoints.
- `steps.visual-editing.js` shows how to reach elements in the iframe, its shadow-DOM toolbars and real typing.

## Delivery to the root README

- The video is a GitHub `user-attachments` link, never an mp4 in git.
  The user drags the file into any GitHub comment box and sends the link.
- The link goes right under the plugin's `## ... Plugin for Payload CMS` heading in the root `README.md`: `[<plugin> demo](https://github.com/user-attachments/assets/<id>)`.
  Commit it as `docs: add the <plugin> demo video to the root README`. The root README belongs to no package, so it releases nothing.
- Cleanup to offer: the server, the worktree, the Neon branch and old takes.
