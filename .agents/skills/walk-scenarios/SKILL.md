---
name: walk-scenarios
description: Walk a plugin's written user scenarios (packages/<plugin>/scenarios/*.md) in a real browser on the apps/dev stand, on a throwaway database, and report every expected value as matched or not, with the value seen. Use before an important release of a plugin, or when asked to "walk the scenarios", "run the scenarios", "write a scenario".
---

# Walk the user scenarios

A scenario is what an editor does in the admin and the exact values they should then see.
This skill sets up `apps/dev` on a database of its own, walks every scenario of one plugin in a
browser, reports, and removes what it set up.

You walk; you do not fix. A step that cannot be done as written, or a value that differs, is a
finding to report, never something to work around.

## The format

One file per scenario in `packages/<plugin>/scenarios/`, named for what the editor does
(`translate-a-document.md`). Four sections, in this order:

```markdown
# <What the editor does, in one line>

## Stand

apps/dev — <only what differs from the stand below: another user to sign in as, or
`TRANSLATOR_DRY_RUN=fail`; "as set up by the skill" when nothing does>

## Start

- <a fact from the seed the steps rely on, checked before step 1>

## Steps

1. <one action, naming the control by the label an editor sees>

## Expect

- <where it is read> reads `<the exact value>`
```

- **Start** holds only facts the walker can see in the admin. When one does not hold, the scenario
  is void, not failed. A locale never written shows its fields empty in the edit view, not the
  fallback.
- **Steps** name buttons, tabs and fields by their visible text, never by a CSS selector.
- **Expect** gives exact strings in backticks, and says where each one is read.
- Each scenario works on its own document, global or locale, so the walk runs in any order on one
  seeded database. Name the target in `Start`, and do not reuse another scenario's. A new scenario
  that needs a document of its own adds it to `apps/dev/src/seed/scenarios.ts` and to the
  plugin's `scenarios/README.md`, which lists every scenario with its target.
- With the fake translator, a translated value is the target locale, a colon and the source
  (`fr:Careers`). Expect plain-text fields only: the fake reorders rich-text segments, so a
  rich-text value describes the fake rather than the plugin.

## 1. Set up the stand

The stand is `apps/dev` on `apps/dev/scenarios.db`, with the scenario documents seeded, the fake
translator, and queued translations waiting for "Run now" or "Cancel":

```bash
export DATABASE_URL=file:./scenarios.db TRANSLATOR_DRY_RUN=1 TRANSLATOR_AUTORUN=0 SEED_SCENARIOS=1
export PORT=4040 NEXT_PUBLIC_SERVER_URL=http://localhost:4040
```

`TRANSLATOR_DRY_RUN=1` is not optional: `apps/dev/.env` may hold a real API key.

1. **`apps/dev` must be free.** `lsof -nP -iTCP:$PORT -sTCP:LISTEN`, and for any `next-server`, its
   working directory (`lsof -a -p <pid> -d cwd`). A server already serving this checkout's
   `apps/dev` holds its `.next` directory: stop and ask the owner. A server of another checkout
   only holds the port: pick a free one and set both `PORT` and `NEXT_PUBLIC_SERVER_URL` to it.
   Never stop a server you did not start.
2. **Build the plugin**, since `apps/dev` runs against its `dist`:
   `bunx turbo run build --filter=@focus-reactive/<plugin>`.
3. **Seed**, from `apps/dev`, with the variables above: `bun run seed`. The schema is pushed on
   the fresh file; the seed ends with `Seed complete`.
4. **Start**, from `apps/dev`, with the variables above exported first:
   `exec ../../node_modules/.bin/next dev --port $PORT` in the background. Keep its process id.
   Ready when `curl -s -o /dev/null -w '%{http_code}' $NEXT_PUBLIC_SERVER_URL/admin/login` prints
   `200`; the first compile takes a minute or two. Then check it is yours and on the right
   database: `lsof -p <pid>` lists `apps/dev/scenarios.db` and no other `.db`.
5. **Scenarios whose `Stand` sets `TRANSLATOR_DRY_RUN=fail`** run last: stop your server, start it
   again with that value, and walk them.

## 2. Walk

1. Open a new browser tab on `$NEXT_PUBLIC_SERVER_URL/admin` and sign in as `admin@example.com` /
   `dev123456`, or as the user the scenario's `Stand` names. The seeded users are listed in the
   plugin's `scenarios/README.md`.
2. For each file in `packages/<plugin>/scenarios/`: check every `Start` fact, then do the `Steps`
   literally, then read every `Expect` value off the screen. Copy the value you see; do not
   paraphrase it.
3. On a mismatch, take a screenshot and go on to the next scenario.

## 3. Report

One row per `Expect` line: scenario · expected · seen · ✓ or ✗. Then a line per void scenario
(which `Start` fact did not hold) and per step that could not be done as written (which step, what
the screen showed instead). A ✗ is reported as the plugin's defect until shown otherwise.

## 4. Tear down

Whatever the outcome:

1. Stop the server you started, by its process id, and close the tab.
2. From `apps/dev`: `rm -f scenarios.db*`.
3. `test ! -e apps/dev/scenarios.db` — nothing of the walk is left.
