# YouTube set of one Payload plugin

One recording gives the whole set: a 16:9 video, a 9:16 Short, `.srt` subtitles for both, chapters, a thumbnail and `meta.md` (title, description, tags).
Read `PROFILE.md` first; its environment and selector rules apply here too.
A finished example is `examples/youtube-audit-log/` (`config.mjs`, `steps.js`, `spec.mjs`, `meta.md`).

## Story

Every video tells the same story, in this order:

0. **Collab intro**: `{ intro: true, dur: 2.2, chapter: "The problem" }`, the big FocusReactive × Payload logos with the green glowing ×. The chapter sits here because it starts at 0:00.
1. **Problem**: two cards, about 3 s each, that a Payload user recognises ("Someone changed your pricing page" / "Payload keeps no audit log").
   Concrete and visual, never a feature list.
2. **Solution**: the intro title of the take, `<Plugin><br>for Payload` / one line of what it does.
3. **Demo**: 6-8 scenes, each one caption of at most 7 words, key words in `<b>`.
   The scenes answer the problem cards; reuse the data the cards name (the pricing page in the example).
4. **Install**: a code card, the install command and the few lines of `payload.config.ts` from the README quick start.
5. **End card**: 10 s, `{ end: { tags: ["Free", "MIT", "Open source"], name: "<Plugin name>", pkg: "@focus-reactive/payload-plugin-<slug>", cta: "More free Payload plugins", sub: "Link in the description" }, dur: 10 }`. It draws in levels: tag chips, big name, package name, divider, CTA line, yellow pill with a bouncing arrow, logo row. In YouTube Studio, put an end screen element that links the plugins playlist over these 10 s.
   YouTube end-screen elements go over it, so keep it calm.

The Short is: the collab intro (`{ intro: true, dur: 1.4 }`), one hook card (2-2.5 s, a question), 4-5 of the strongest scenes, the same `end` card (about 3.6 s). Total 30-45 s.

## Ready folder

After `out/<slug>-meta.md` is written (sections `# Title (16:9)`, `# Title (Short)`, `# Description (16:9)`, `# Description (Short)`, `# Tags`), run `node <kit>/scripts/package.mjs ~/Movies/payload-plugins-youtube/<slug> <slug>`; `youtube.sh` also runs it at the end when the meta exists.
It fills `~/Movies/payload-plugins-youtube/ready/<slug>/` with what YouTube Studio needs: `video.mp4`, `video.srt`, `thumbnail.png`, `video-title.txt`, `video-description.txt`, `short.mp4`, `short.srt`, `short-title.txt`, `short-description.txt`, `tags.txt`.

## Files of one plugin

Work in `~/Movies/payload-plugins-youtube/<slug>/` (in a cloud session: `video-assets/<slug>/`, see `CLOUD.md`):

- `config.mjs`: the recorder config. Always `viewport: { width: 1440, height: 810 }` and `clean: true`: the take is 16:9 and has no captions or title text burned in, the composer draws them.
- `steps.js`: the steps, as in `PROFILE.md`. The last step `outro` stays (the Short does not use it, the landscape list leaves it out).
- Paths and secrets come from `stand.mjs`: `STAND` (`VIDEO_STAND`, default the local stand worktree), `KIT`, `BASE`, `brand`, `env` (`.env.local`, `.video-credentials`, then `process.env`) and `requireStand`.
  `youtube.sh` exports `VIDEO_KIT`, so config and spec import it as in the example.
- `spec.mjs`: what the composer builds from the take:

```js
export default {
  brand,                                       // from stand.mjs: the FR and Payload logos
  repoRoot: STAND,                             // the stand checkout, it has playwright-core
  thumbnail: { h: "Who changed <b>this page?</b>", p: "Audit log · Payload", step: "docHistory" },
  landscape: {
    steps: ["intro", "...", "exportCsv"],        // every step except outro
    chapters: { overview: "Every change in one log", live: "Edit, publish, see it logged" },
    before: [{ intro: true, dur: 2.2, chapter: "The problem" }, { h, p, dur }, { h, p, dur }],
    after: [{ h: "Install in two minutes", code, dur: 5.5, chapter: "Install" }, { end, dur: 10 }],
  },
  short: {
    head: {},                                    // the FR × Payload logo row; set h only to add a name under it
    steps: ["docHistory", "eventDetail", "agents", "security", "live"],
    before: [{ intro: true, dur: 1.4 }, { h: "Who changed<br>this page?", p: "Payload can't tell you", dur: 2.4 }],
    after: [{ end, dur: 3.6 }],
  },
};
```

`brand` draws the same FR × Payload logo row everywhere: big on the intro card, small at the bottom of every card and title, in the top-right badge of the landscape demo, as the Short head, and above the thumbnail headline. No "Free plugin by" text anywhere.
`code` is HTML inside `<pre>`: `<b>` is yellow, `<i>` is a grey comment.
YouTube shows chapters only when the first is at 0:00, there are at least 3, and each lasts 10 s or more: name only 2-3 demo steps in `chapters` and check the gaps in `out/<slug>.json`.

## Run

```bash
<kit>/scripts/youtube.sh <dir> <slug>                # record, compose both formats, sheets, thumbnail
<kit>/scripts/youtube.sh <dir> <slug> --skip-record  # only re-compose after editing spec.mjs
```

- Recording is serialised by a lock, so several plugins can run at once; composing runs in parallel.
- It prints the step log; any step that is not `ok` fails the run.
- Outputs in `<dir>/out/`: `<slug>.mp4` (2560×1440), `<slug>-short.mp4` (1080×1920), `.srt` and `.json` (duration, chapters) for each, `sheet-landscape.jpg`, `sheet-short.jpg`, `<slug>-thumbnail.png` (1280×720).
- Look at both sheets and the thumbnail yourself. Every scene must show its yellow frame around the thing its caption names, inside the picture.
- Composing is deterministic: change `spec.mjs` and re-compose without recording again.

## Lessons from the first video

- Wait for visible text only: `el.innerText` of a container such as `.doc-controls`.
  `document.body.textContent` also reads the RSC payload in `<script>` tags and contains every UI string ("Saving", "Revert to published").
- Autosave on the Neon stand takes 4-5 s. Push the wait into `window.__cuts` (`[typed + 700, Date.now()]`) and give `waitFor` 90 s.
- The Payload admin scrolls `<body>`, not `document.scrollingElement`. `director.js` finds the real scroller and jumps instantly over long distances; check the `frame` boxes in `take/timeline.json`: a box with `y` above `y2` or below 810 was framed off screen.
- Public video: no real people. Emails, names and IPs of the team must not appear. Replace them on the Neon branch with `northline.dev` demo addresses and `203.0.113.x` IPs before recording (see the SQL helper of the stand).
- `prepare()` restores only the documents your steps change. Other plugins record on the same stand at the same time.
- If `localhost:3333` stops answering, start it again: `cd <stand>/apps/cms && bunx next start --port 3333` in the background.
- Payload saves the `columns` URL param of a list as a user preference: a list that shows other columns (e.g. `ip`) changes every later list. Pass an explicit `columns` param on every list URL, including `start` and `warm`.
- Seed demo events inside `prepare()` after its cleanup `delete`, so the rows come back on every take; pick timestamps older than the newest 10 so the overview list stays mixed.
- `caption(html, ms)` shorter than the reading time has no effect; to lengthen a chapter below 10 s pass a larger `ms` (4600 worked for a 2-scene chapter).

## meta.md

Write it after the run, from the README and `out/<slug>.json`:

```md
# Title (16:9)
<Payload CMS <Feature>: <benefit> | Free Plugin>   (max 70 chars, main keyword first)

# Title (Short)
<Hook question or claim> #PayloadCMS #shorts      (max 70 chars)

# Description (16:9)
<2 sentences: the problem and what the plugin does, with the main keywords in the first 150 chars>

<3-5 bullets of what the video shows>

Chapters
0:00 The problem
0:10 ...

Install
pnpm add @focus-reactive/payload-plugin-<name>

Links
Docs and source: https://github.com/focusreactive/payload-plugins/tree/main/packages/payload-plugin-<name>
npm: https://www.npmjs.com/package/@focus-reactive/payload-plugin-<name>
All our Payload plugins: https://github.com/focusreactive/payload-plugins
Ideal CMS, every plugin in one starter: https://focusreactive.com/ideal-cms
FocusReactive on LinkedIn: https://linkedin.com/company/focusreactive

#PayloadCMS #NextJS #HeadlessCMS

# Description (Short)
<1 sentence> Full demo and install: <link placeholder to the 16:9 video>
Docs: https://github.com/focusreactive/payload-plugins/tree/main/packages/payload-plugin-<name>

# Tags
payload cms, payload cms plugin, <feature> payload, nextjs cms, headless cms, ... (max 500 chars)

# Thumbnail text
<what is on the thumbnail>
```

Plain dash "-" only, never an em dash.
