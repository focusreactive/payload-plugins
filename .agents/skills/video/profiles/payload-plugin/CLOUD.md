# YouTube set of one plugin in a cloud session

A Claude Code cloud session makes the full YouTube set of one plugin and pushes it on its branch.
This file is the whole brief. `YOUTUBE.md` and `PROFILE.md` next to it are the rules of the kit.

## Prompt to start a session

```
Make the YouTube set for the <slug> plugin.
Follow .agents/skills/video/profiles/payload-plugin/CLOUD.md.
Scenario: wait for my OK in chat before the final render.
```

Replace the last line with `Scenario: go without my OK.` to skip the review.

## Cloud environment (once)

- Repository: `focusreactive/payload-plugins`, branch `chore/youtube-video-kit`.
  The branch sits on the commit the Neon branch `video/youtube` was set up with, so the schema matches. Do not rebase it on a newer `main`.
- Network access: Full (Neon, npm, apt, the Chromium download).
- Environment variables: every line of `apps/cms/.env.local` of the local stand (`~/.t3/worktrees/payload-plugins/video-stand`), plus `VIDEO_ADMIN_EMAIL` and `VIDEO_ADMIN_PASSWORD` from its `apps/cms/.video-credentials`.
  `NEXT_PUBLIC_SERVER_URL` must be `http://localhost:3333`.
  `DATABASE_URL` must be set here, as an environment variable, and point at the Neon branch `video/youtube`: `cloud-setup.sh` refuses to start without it, even when a setup script of the environment wrote another one into `apps/cms/.env.local`, because recording seeds and anonymises data.

## Steps

1. **Setup**, about 10-15 minutes:
   ```bash
   bash .agents/skills/video/scripts/cloud-setup.sh
   source /tmp/video-env.sh
   ```
   It installs ffmpeg, fonts and Chromium, builds `apps/cms` and starts it on `:3333`.
   Source `/tmp/video-env.sh` in every new shell: it sets `CHROME_PATH`, `VIDEO_STAND` and `VIDEO_KIT`.
2. **Read** `YOUTUBE.md`, `PROFILE.md` and `examples/youtube-audit-log/` (the approved reference: story, brand, end card, meta).
   Then the plugin: `packages/payload-plugin-<slug>/README.md`, its `scenarios/` if present, and how `apps/cms` configures it.
3. **Scenario.** The problem a Payload user recognises, how the plugin solves it, 6-8 demo scenes, 4-5 of them for the Short.
   Show it is for Payload, and show the strongest angle of the plugin, not only the obvious one (audit-log showed sign-in IPs and failed logins, not just content history).
   Post it in chat as a short list: problem cards, scenes with their captions, Short scenes, thumbnail text.
   If the prompt says to wait, stop until the OK.
4. **Data.** Look at what the scenes need with the SQL helper:
   `node --no-warnings $VIDEO_KIT/profiles/payload-plugin/examples/youtube-audit-log/stand-sql.mjs "<sql>"`.
   Seed missing data in `prepare()` of `config.mjs`, idempotently.
5. **Files** in `video-assets/<slug>/` of the checkout: `config.mjs`, `steps.js`, `spec.mjs`, start them from the example.
   Write `out/<slug>-meta.md` from `examples/youtube-audit-log/meta.md`: same sections, same links block, chapters from `out/<slug>.json`.
   The install line lists every package the README quick start needs.
6. **Run** `$VIDEO_KIT/scripts/youtube.sh video-assets/<slug> <slug>`.
   Open `out/sheet-landscape.jpg`, `out/sheet-short.jpg` and `out/<slug>-thumbnail.png` and check them: every scene frames what its caption names, nothing cut off, fonts look right.
   Fix and re-run; after a `spec.mjs` change only, add `--skip-record`.
7. **Deliver.** Copy `out/<slug>-meta.md` to `video-assets/<slug>/meta.md`.
   Commit `video-assets/<slug>/` and `video-assets/ready/<slug>/` (the `.gitignore` there keeps out `take/`, `out/` and logs) and push the session branch.
   Commit kit fixes under `.agents/skills/video/` in the same push, so the next video gets them.
8. **Report** in chat: branch, durations of both videos, chapters, what you could not show, kit changes.

## Plugins

Done: `audit-log`.
To do, all on the `apps/cms` stand: `ab`, `analytics`, `comments`, `presets`, `scheduling`, `seo`, `stacked-editing`, `translator`, `visual-editing`, `workflows`.
`html-preview`, `json-form-builder` and `netlify-deploy` are not in `apps/cms` and need their own stand; leave them.

## Rules

- Public video: no real people. Only `northline.dev` emails, fake names and `203.0.113.x` IPs on screen; anonymise before recording.
- The stand database is a shared Neon branch, other sessions record on it at the same time.
  Change only the documents your scenes need, restore them in `prepare()`, never delete or bulk-update other data, never run migrations.
- Never upload or delete media: the Blob token is shared with preview deployments.
- Never touch production, never upload to YouTube, never merge this branch.
- Never print secrets or commit env files.
- English everywhere on screen and in files. No em dash, use "-".
