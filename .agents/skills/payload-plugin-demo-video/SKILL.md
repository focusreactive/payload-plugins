---
name: payload-plugin-demo-video
description: Use when recording a demo video of a plugin from this monorepo in the apps/cms admin — a ~1 minute 60 fps screen recording with reels-style karaoke captions, scripted scenes, clean cuts between screens, and the Live Preview iframe included. Also use when adding such a video to the root README.
---

# Record a plugin demo video

The video is for people who have never seen the plugin.
It plays at 60 fps, shows one thing per scene, and carries captions in the style of social-media reels, revealed at reading pace.

The kit is in this skill:

- `scripts/director.js` is the in-page overlay: spotlight frame, captions, cursor, titles, cuts.
- `scripts/record.mjs` is the headless recorder and editor.
- `examples/video.config.example.mjs` is a config.
- `examples/steps.audit-log.js` is a finished script for the admin of the audit-log plugin.
- `examples/steps.visual-editing.js` is a finished script that works inside the Live Preview iframe, with real typing and clicks.

Reuse the kit. Don't rewrite it.

## 1. Plan the scenes before recording

- Read the plugin README and source. Choose 6–10 features that are easy to see in the admin.
- One scene shows one thing. Its caption has at most 7 words, and the key words are in `<b>`.
- Structure: intro title (3 s), scenes, outro title `payload-plugin-<name>` / `@focus-reactive · open source` (3 s).
- A long package name in the outro goes on two lines (`payload-plugin-` / `<name>`), or it is cut at the edges.
- Show the scene list and the captions to the user before recording.

## 2. Environment

- Use a separate git worktree from `origin/main`. Run `apps/cms` from it.
- Give it its own Neon branch made from a recent preview branch of the `apps/cms` project. Never use the production branch.
  - `neon projects list --org-id <org>` and `neon branches list --project-id <id>` find them.
  - `neon branches create --project-id <id> --parent <preview branch id> --name video/<plugin>`.
  - `neon connection-string <branch id> --project-id <id> --database-name neondb [--pooled]`.
- Pull env with `vercel link --project <cms project> --scope <team>` and `vercel env pull .env.local --environment=preview` in `apps/cms`.
  Then remove `VERCEL*`, `POSTGRES_*`, `PG*` and the old `DATABASE_URL*`, set `DATABASE_URL` to the new branch and `NEXT_PUBLIC_SERVER_URL` to `http://localhost:3333`.
- The Blob token is shared with preview, so don't upload or delete media. Media missing from Blob is replaced in `setup()` with `page.context().route(...)`.
- Create a separate `video-admin` user. Keep its credentials in the scratchpad, never in code.
  With no admin login at hand, insert it into `users` with Payload's hash: `salt = randomBytes(32).hex`, `hash = pbkdf2Sync(password, salt, 25000, 512, "sha256").hex`.
- Seed data that covers every scene through the Payload API or SQL on the branch.
- Any document a scene changes is restored in `prepare()` before each take, so a take can be repeated with the same result.
  Save the document once (`GET /api/<collection>/<id>?draft=true&depth=0&locale=<locale>`) and `PATCH` it back in `prepare()`.
- The steps, config and plan of a new video stay in the scratchpad, never in the repository.

## 3. Run production, not dev

- `bun install`, then `bunx turbo run build --filter=cms...`, then `bunx next start --port 3333` in `apps/cms`.
- In `next dev`, React rendering freezes the main thread for 100–600 ms on navigation and typing. On video this looks like dropped frames.
- `record.mjs` reads `director.js` and the steps file from disk on every take, so editing them needs no rebuild and nothing in `public/`.
  `next start` does not serve files added to `public/` after it started.

## 4. Capture: what works and what does not

- **Works:** headless system Chrome through playwright-core, CDP `Page.startScreencast` (JPEG q92), viewport 1440×900, DSF 2. Each frame is acknowledged at once and written asynchronously.
- **Does not work:**
  - Recorders of preview panes: low bitrate, and a hidden window produces no frames.
  - PNG screencast: about 30 fps.
  - Headless without `--window-size=1440,900 --force-device-scale-factor=2`: frames come out 1440×813 and the captions are cropped.
- Chrome sends a frame only when the screen changes. The recorder keeps each frame's timestamp, assembles with the ffmpeg concat demuxer using `duration` per frame, then applies `fps=60`.
- Output: 1920×1200, libx264, crf 16, `-tune animation`, `+faststart`.

## 5. Writing steps

API of `window.__d`: `title`, `untitle`, `go`, `spot`, `caption`, `hideCaption`, `frame`, `unframe`, `click`, `tapAt`, `type`, `field`, `col`, `rows`, `waitFor`, `sleep`, `scrollTo`, `moveCursor`, `moveCursorTo`, `centerOf`, `rectOf`, `hideCursor`.

- Navigate only with `d.go(url, ready)`. It calls `window.next.router.push`, records the loading in `window.__cuts`, and the recorder cuts it out.
  `go` returns at once if the URL already matches. Always pass `ready`, a check that the data has rendered.
- `d.spot(elements, caption)` scrolls, dims everything around the elements, frames them and shows the caption. Its duration follows the word count, so don't pass `ms` unless you have to.
  Frame the thing the caption talks about. A caption over unframed content is hard to read.
- Long server waits (a save, a publish, an event appearing) are cut out with `__cuts.push([from, to])`.
- With autosave, after typing wait until "Saving" disappears and the final status shows. Only then frame a button, or the layout shifts and the frame jumps.
- Anything that moves while the page is busy is animated only with `transform` or `opacity`.
- Download links: `preventDefault` and `fetch(href)`, so no download dialog opens.
- The Next dev overlay `nextjs-portal` is hidden by the recorder.
- Payload selectors: field `#field-<name>` → `.closest('.field-type')`; column `#heading-<a__b>` and `.cell-<a__b>`; list rows `table tbody tr`. List filters go in the URL as `where[or][0][and][i][field][op]=value`.

### Live Preview and other iframes

- `rectOf`, `spot`, `frame`, `scrollTo` and `click` take elements inside a same-origin iframe. Rects are mapped to the top page, including a zoomed preview, and the iframe's own document is scrolled.
- Typing into `contenteditable`, rich text and anything that listens to real key events needs the real keyboard: `window.__pw("type", text, delayMs)`, `__pw("press", "Enter")`, `__pw("down"/"up", key)`.
- Real mouse: `__pw("move", x, y)`, `__pw("click", x, y)`, `__pw("dblclick", x, y)` in top-page coordinates. `d.click` and `d.tapAt` already use it, so hover states and pointer handlers fire.
- Set the preview zoom so the frontend shows its desktop layout. At 100% the Live Preview pane is narrower than most desktop breakpoints.
- `config.setup(page)` runs after login and before the first page load, for routes and other Playwright setup.

## 6. Captions and pacing (already in `director.js`)

- Arial Black 50px, uppercase, black stroke and shadow, white text, key words `#ffd400`, 48px from the bottom.
- Karaoke reveal: the phrase is shown dimmed by colour, not opacity, and words light up one by one.
- 330 ms per word, 250 ms before the first word, 1.3 s hold after the last, at least 2.6 s per scene.
- Frame transition 0.6 s, then 0.35 s before the caption, and 0.3 s after each screen change.
- The intro title is shown before capture starts (`intro` in the config), so the first frame is clean.
- 7–8 scenes give about 55–60 s, 10 scenes about 80 s. If it runs longer, drop a scene. Don't speed up the pace.

## 7. Recording and checks

1. `node .agents/skills/payload-plugin-demo-video/scripts/record.mjs <config.mjs> <absolute outDir>`. The out dir must be absolute, because concat resolves paths relative to `frames.txt`.
2. Every step in `log` must be `ok`.
3. Histogram of `duration` values in `frames.txt`. Each gap over 60 ms is checked with ffmpeg `psnr` between neighbouring frames. `inf` or above 50 is a still screen and fine. Below that, motion was lost: find the cause.
4. Contact sheets (`fps=3..6,crop,tile`) of the first frames, a caption reveal and every live action. Look at them yourself.
5. Duration matches the plan.

## 8. Delivery

- Give the user the absolute path to the mp4. Publish nothing without their approval.
- For the root README the video is a GitHub `user-attachments` link, never an mp4 in git.
  The user drags the file into any GitHub comment box and sends the link.
  GitHub refuses files over 10 MB with `Failed to upload`. Re-encode first:
  `ffmpeg -i in.mp4 -c:v libx264 -crf 20 -preset veryslow -tune animation -pix_fmt yuv420p -movflags +faststart -an out.mp4` (about 13 MB → 8.5 MB for 85 s, SSIM 0.998).
- The link goes right under the plugin's `## ... Plugin for Payload CMS` heading in the root `README.md`: `[<plugin> demo](https://github.com/user-attachments/assets/<id>)`.
  Commit it as `docs: add the <plugin> demo video to the root README`. The root README belongs to no package, so it releases nothing.
- Afterwards, offer to stop the server and delete the worktree, the Neon branch and old takes. Do it only with the user's approval.
