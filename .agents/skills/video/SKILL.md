---
name: video
description: Record a scripted demo video of a web app in a headless browser - 60 fps screen recording with reels-style karaoke captions, a spotlight on each scene, clean cuts over loading, real typing and clicks, iframes included. Starts with a short interview about the flow to show, then fills a brief, plans scenes and records. Use for /video, for any product or feature demo, client demo or before/after video of a web UI, and for demo videos of FocusReactive Payload plugins (profile payload-plugin).
---

# Record a demo video

The video is for people who have never seen the feature.
It plays at 60 fps, shows one thing per scene, and carries captions in the style of social-media reels, revealed at reading pace.

The kit:

- `scripts/director.js` is the in-page overlay: spotlight frame, captions, cursor, titles, cuts, the step runner.
- `scripts/record.mjs` is the headless recorder and editor.
- `brief-template.md` is the brief every video starts from.
- `profiles/<name>/PROFILE.md` holds the rules for one kind of video, with its helpers and finished examples.
  Profiles: `payload-plugin` (a plugin of `focusreactive/payload-plugins`, recorded in its `apps/cms` admin).

Reuse the kit. Don't rewrite it.
A rule in a profile wins over the same rule here.

## 1. Brief

1. Take what the request already says: arguments of `/video`, a brief file, a ticket, a PR.
2. Ask only what is still missing, with `AskUserQuestion`, in one round of at most 4 questions:
   - Kind of video, which picks the profile (`payload-plugin`, or none for any other web app).
   - The flow to record: which logic the video must prove, from the starting state to the visible result.
   - Audience and destination (README, PR, client, social).
   - Target length and caption language, if they differ from about 60 s and English.
3. Load the profile's `PROFILE.md` now, if there is one.
4. Read the code and docs of the feature until you can name every screen, selector and piece of data the flow needs.
5. Copy `brief-template.md` to the scratchpad as `brief.md` and fill it, scenes and captions included.
6. Show the brief to the user and wait for approval before building anything.

Briefs, configs and steps of a video stay in the scratchpad, never in the repository.

## 2. Scenes

- Choose 6-10 scenes that are easy to see on screen.
- One scene shows one thing. Its caption has at most 7 words, and the key words are in `<b>`.
- Structure: intro title (3 s), scenes, outro title (3 s).
- A long name in a title goes on two lines, or it is cut at the edges.

## 3. Environment

- Record against isolated data: a throwaway database or branch, never production.
- Use a separate account for the video. Keep its credentials in the scratchpad or env vars, never in code.
- Seed the data every scene needs.
- Any data a scene changes is restored in `prepare()` before each take, so a take can be repeated with the same result.
- Record a production build, not a dev server.
  In dev mode React rendering freezes the main thread for 100-600 ms on navigation and typing; on video this looks like dropped frames.
- Hide dev overlays; `record.mjs` already hides `nextjs-portal`.
- Needs system Chrome (`config.chrome` or `CHROME_PATH` for a non-default path) and `ffmpeg` on `PATH`.

## 4. Capture: what works and what does not

- **Works:** headless system Chrome through playwright-core, CDP `Page.startScreencast` (JPEG q92), viewport 1440×900, DSF 2. Each frame is acknowledged at once and written asynchronously.
- **Does not work:**
  - Recorders of preview panes: low bitrate, and a hidden window produces no frames.
  - PNG screencast: about 30 fps.
  - Headless without `--window-size=1440,900 --force-device-scale-factor=2`: frames come out 1440×813 and the captions are cropped.
- Chrome sends a frame only when the screen changes. The recorder keeps each frame's timestamp, assembles with the ffmpeg concat demuxer using `duration` per frame, then applies `fps=60`.
- Output: 1920×1200, libx264, crf 16, `-tune animation`, `+faststart`.
- `record.mjs` reads `director.js`, the injected helpers and the steps file from disk on every take, so editing them needs no rebuild of the app.

## 5. Config

`record.mjs` takes a config module (`export default {...}`):

| Key | Meaning |
| --- | ------- |
| `repoRoot` | Any directory with `playwright-core` in `node_modules`: the project itself, or a scratch dir after `bun add playwright-core` |
| `base`, `start` | App origin and the first path |
| `login(request, base)` | Signs in through the API; cookies stay in the browser context |
| `prepare(request, base)` | Restores data before the take |
| `setup(page)` | Routes, stubs and other Playwright setup, before the first page load |
| `warm` | Paths opened once before recording, to compile and cache them |
| `inject` | Helper scripts evaluated after `director.js`, paths relative to the config |
| `stepsFile`, `steps` | The steps script and the step names to run, in order |
| `intro` | `{ h, p }` title shown before capture starts, so the first frame is clean |
| `colorScheme`, `chrome`, `output` | `dark` by default, Chrome path, mp4 name |

A profile's `examples/` has a full config.

## 6. Writing steps

The steps file sets `window.__steps = { name: async () => {...} }`; `director.js` runs them and logs each result.

API of `window.__d`: `title`, `untitle`, `go`, `spot`, `caption`, `hideCaption`, `frame`, `unframe`, `click`, `tapAt`, `type`, `waitFor`, `sleep`, `scrollTo`, `moveCursor`, `moveCursorTo`, `centerOf`, `rectOf`, `hideCursor`. Profiles add their own helpers through `inject`.

- Navigate only with `d.go(url, ready)`. It routes client-side, records the loading in `window.__cuts`, and the recorder cuts it out.
  It uses `window.__navigate(url)` when the steps file defines it, else the Next.js router. A full page load would drop the overlay.
  `go` returns at once if the URL already matches. Always pass `ready`, a check that the data has rendered.
- `d.spot(elements, caption)` scrolls, dims everything around the elements, frames them and shows the caption. Its duration follows the word count, so don't pass `ms` unless you have to.
  Frame the thing the caption talks about. A caption over unframed content is hard to read.
- Long server waits (a save, a publish, an event appearing) are cut out with `__cuts.push([from, to])`.
- With autosave, after typing wait until the saving state ends and the final status shows. Only then frame a button, or the layout shifts and the frame jumps.
- Anything that moves while the page is busy is animated only with `transform` or `opacity`.
- Download links: `preventDefault` and `fetch(href)`, so no download dialog opens.

### Iframes and real input

- `rectOf`, `spot`, `frame`, `scrollTo` and `click` take elements inside a same-origin iframe. Rects are mapped to the top page, including a zoomed iframe, and the iframe's own document is scrolled.
- Typing into `contenteditable`, rich text and anything that listens to real key events needs the real keyboard: `window.__pw("type", text, delayMs)`, `__pw("press", "Enter")`, `__pw("down"/"up", key)`.
- Real mouse: `__pw("move", x, y)`, `__pw("click", x, y)`, `__pw("dblclick", x, y)` in top-page coordinates. `d.click` and `d.tapAt` already use it, so hover states and pointer handlers fire.
- `d.type` sets the value of a plain input through its native setter; use it for ordinary fields.

## 7. Captions and pacing (already in `director.js`)

- Arial Black 50px, uppercase, black stroke and shadow, white text, key words `#ffd400`, 48px from the bottom.
- Karaoke reveal: the phrase is shown dimmed by colour, not opacity, and words light up one by one.
- 330 ms per word, 250 ms before the first word, 1.3 s hold after the last, at least 2.6 s per scene.
- Frame transition 0.6 s, then 0.35 s before the caption, and 0.3 s after each screen change.
- 7-8 scenes give about 55-60 s, 10 scenes about 80 s. If it runs longer, drop a scene. Don't speed up the pace.

## 8. Recording and checks

1. `node <skill dir>/scripts/record.mjs <config.mjs> <absolute outDir>`. The out dir must be absolute, because concat resolves paths relative to `frames.txt`.
2. Every step in `log` must be `ok`.
3. Histogram of `duration` values in `frames.txt`. Each gap over 60 ms is checked with ffmpeg `psnr` between neighbouring frames. `inf` or above 50 is a still screen and fine. Below that, motion was lost: find the cause.
4. Contact sheets (`fps=3..6,crop,tile`) of the first frames, a caption reveal and every live action. Look at them yourself.
5. Duration matches the brief.

## 9. Delivery

- Give the user the absolute path to the mp4. Publish nothing without their approval.
- GitHub refuses attachments over 10 MB with `Failed to upload`. Re-encode first:
  `ffmpeg -i in.mp4 -c:v libx264 -crf 20 -preset veryslow -tune animation -pix_fmt yuv420p -movflags +faststart -an out.mp4` (about 13 MB → 8.5 MB for 85 s, SSIM 0.998).
- Afterwards, offer to stop the server and delete the throwaway environment and old takes. Do it only with the user's approval.
