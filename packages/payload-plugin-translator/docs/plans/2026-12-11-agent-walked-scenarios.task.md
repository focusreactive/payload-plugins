## Task — user scenarios an agent walks before a release

### Task restatement

Before an important release, an agent drives the admin of `apps/dev` in a real browser through
written user scenarios and reports, per scenario, whether the value on screen matches the expected
one. This task delivers the scenario format, the agent skill that walks them, and the first three
scenarios: translate a document, translate one field of a global, cancel a queued translation.

Decided before this task (2026-12-10/11): markdown scenarios beside the plugin, in
`packages/payload-plugin-translator/scenarios/`; the stand is `apps/dev` with the fake translator,
whose answer is the target locale prefixed to the source (`fr:Careers`); every walk runs on a
throwaway SQLite database built by the schema push and filled by the seed, then deleted; a browser
driven by the agent, not a test framework. Migrations with a rollback were considered for the
throwaway database and rejected: `apps/dev` pushes its schema and seeds through the Local API.

### What already exists

- Stand: `apps/dev` reads `DATABASE_URL` (`src/lib/database/resolveAdapter.ts`), pushes the schema
  on a fresh SQLite file, and `bun run seed` fills it idempotently with one admin
  (`dev@example.com`), pages, articles and the header and footer globals (`src/seed.ts`).
- Fake translator: `TRANSLATOR_DRY_RUN=1` forces it even when `.env` holds a real API key
  (`src/lib/translator/devToggles.ts`). Without that variable a walk on a machine with a key would
  call the paid API.
- Runner: the Payload Jobs runner polls its queue every minute by default
  (`PayloadJobsRunnerProvider.ts`, `defaultAutoRun`); `autoRun: false` is a documented option. The
  admin offers "Run now" and "Cancel · N" while a run is queued (`LiveControls.tsx`).
- `apps/dev` runs against the plugin's `dist`, so the plugin is built before a walk.
- Agent skills live in `.agents/skills/<name>/` with a relative symlink from `.claude/skills/`.
- No precedent for written scenarios in this repository. Verdict: nothing is built but text and one
  switch in `apps/dev`.

### Decisions

- **D1 — the format lives in the skill, the scenarios carry only their own data.** A scenario file
  has four parts: `Stand`, `Start`, `Steps`, `Expect`. The stand set-up shared by every scenario
  (throwaway database, fake translator, sign-in) is written once, in the skill. Lost: a `README` in
  `scenarios/` restating the format — a second copy to keep in step, read by no one the skill does
  not already serve. Constraint: one agent reads both files on every walk.
- **D2 — `TRANSLATOR_AUTORUN=0` turns the minute poll off in `apps/dev`.** With it, a run stays
  queued until "Run now" or "Cancel": the cancel scenario cannot lose a race with the poll, and the
  document scenario does not wait up to a minute. Lost: no switch, with a timing rule in the cancel
  scenario ("start in the first half of a minute") — a scenario that fails one walk in some for a
  reason that is not a defect is one nobody trusts. Cost: the poll itself is not walked; the
  integration suite already covers the queue. Constraint: the poll period is a minute
  (`defaultAutoRun.cron`).
- **D3 — scenarios touch disjoint targets, so one seeded database serves the whole walk in any
  order.** Document: page "Careers" into Français. Global field: the header's `announcement` into
  Français. Cancel: page "Contact" into Español. None of them has a hand-written translation in the
  seed. The footer was the first choice for the global field, to stay clear of the header's
  automatic translation; the walk showed no footer field carries a translate control in `apps/dev`
  (the control is opt-in per field through `withFieldTranslation`), so the header it is. Lost: a fresh database per scenario — a seed and a server restart each, for no isolation the
  disjoint targets do not already give.
- **D4 — expected values are plain-text fields only.** The fake reverses the order of marked
  segments in rich text, so a rich-text expectation would describe the fake, not the plugin.
- **D5 — the skill is not specific to the translator.** It walks `packages/<package>/scenarios/*.md`
  for the package it is pointed at; the stand and the database steps are those of `apps/dev`, which
  every plugin shares.
- **D6 — the walk needs `apps/dev` free.** A second `next dev` in the same directory cannot share
  `.next`; the skill stops and asks when a server already serves `apps/dev`, and stops only the
  server it started itself.

Placement: `.agents/skills/walk-scenarios/SKILL.md` and its symlink
`.claude/skills/walk-scenarios`; `packages/payload-plugin-translator/scenarios/` with three files;
one branch in `apps/dev/src/lib/translator/devToggles.ts`. The package publishes only `dist`, so
`scenarios/` never reaches npm. The commit type `test` releases nothing.

New surface: one environment variable of the private sandbox. No export, no plugin code.

### Acceptance Criteria

| AC | Criterion | How it is checked | Passes when |
|---|---|---|---|
| AC1 | The skill exists in `.agents/skills/walk-scenarios/` and resolves through `.claude/skills/` | `test -f .claude/skills/walk-scenarios/SKILL.md && readlink .claude/skills/walk-scenarios` | exit 0, link reads `../../.agents/skills/walk-scenarios` |
| AC2 | Three scenarios, each with the four parts | `for f in packages/payload-plugin-translator/scenarios/*.md; do grep -c '^## \(Stand\|Start\|Steps\|Expect\)$' $f; done` | three files, each prints 4 |
| AC3 | Translate a document: the walk on the running stand shows the expected values | the skill's walk in a browser on `apps/dev`, the observed values quoted | every `Expect` line matches |
| AC4 | Translate one global field: same | same | every `Expect` line matches |
| AC5 | Cancel: after Cancel and a page reload the run is gone and the field is untranslated | same | every `Expect` line matches |
| AC6 | With `TRANSLATOR_AUTORUN=0` a queued run is still queued after the minute poll would have run | observed during the cancel walk: "Queued" still shown after 70 s | the bar still reads `Queued: Español` |
| AC7 | The walk leaves no database behind and never touched `dev.db` | the stand's server was started with `DATABASE_URL=file:./scenarios.db`; after the walk `test ! -e apps/dev/scenarios.db` | exit 0 |
| AC8 | No new type or lint errors | `bunx turbo run check-types --filter=dev`, `bun run lint` | no error naming a changed file |

### Pre-flight

- AC1: `test -f .claude/skills/walk-scenarios/SKILL.md` → exit 1 · change.
- AC2: `ls packages/payload-plugin-translator/scenarios` → no such directory · change.
- AC3–AC5: no scenario exists to walk · change; witnessed only on the running stand.
- AC6: `grep TRANSLATOR_AUTORUN apps/dev/src` → nothing · change.
- AC7: `test ! -e apps/dev/scenarios.db` → exit 0 · invariant (holds before and must hold after).
- AC8: run before implementation, result recorded at verification.

### Risk notes

- Risk: low. No plugin code changes; the one code change is a switch in the private sandbox.
- Size: normal. The skill is a written contract an agent follows, and three criteria can only be
  witnessed in a browser on a running stand.
- `.env` in `apps/dev` holds a real API key: every command the skill gives sets
  `TRANSLATOR_DRY_RUN=1`.
- The seed queues automatic translations of the header (`withAutoTranslate`); with the poll off they
  stay queued, the header's translations button reads `Translation in progress…`, and the field
  scenario does not depend on them: a field translation answers directly, outside the queue.

### Open questions

None.

### Decisions by the owner

- 2026-12-11 — D2 approved: `TRANSLATOR_AUTORUN=0` in `apps/dev`, so the scenarios do not depend on
  the minute poll.
- 2026-12-11 — the server already serving `apps/dev` is stopped by the owner before the walk.
- 2026-12-11 — approved by the owner: the contract as written.

### Extension — the catalogue (2026-12-11)

The owner asked for scenarios that cover the editor's main flows, about fifty, not three.

- **D7 — one catalogue, nine groups.** `scenarios/README.md` lists every scenario with its target and
  what it shows: the document panel, globals, bulk translation, list status, one field,
  auto-translate on save, stale translations, rights and failures. Lost: one file per group, which
  hides the targets that must not collide.
- **D8 — a document per scenario, seeded on request.** `SEED_SCENARIOS=1` adds `Scenario …` pages,
  articles and playground documents (`apps/dev/src/seed/scenarios.ts`), so the scenarios run in any
  order on one database and the everyday sandbox stays as it was. Lost: sharing the eight seeded
  pages by locale, which runs out at once and breaks on a bulk "add all".
- **D9 — one seeded user per right.** `editor@example.com` and `admin@example.com` join
  `dev@example.com`, who keeps no role; the walk signs in as the admin unless a scenario names
  another user.
- **D10 — Expect states the intended behaviour.** Where the screen differs from the README or an
  owner decision, the scenario keeps the intended value and fails until the plugin is fixed.
- **D11 — failures on their own stand.** `TRANSLATOR_DRY_RUN=fail` scenarios run last, on a restarted
  server.

Walked on the workspace build: 45 of 50 pass. The five that fail describe behaviour the plugin
does not have yet:

| Scenario | What is missing |
| --- | --- |
| bulk-skips-up-to-date | a bulk run translates an up-to-date locale again |
| status-after-source-edit | the list chip has no state for a locale behind its source |
| failed-run, retry-a-failed-run | with autorun off a failed first attempt stays "Translating" and never reaches "failed" or "Retry" |
| cancel-one-of-several-locales | a queued run is cancelled whole, not by the ticked locale |

Left out, with the reason in the catalogue: a field with `exclude: true` (none in apps/dev), the
publish right (the admin never asks to publish), a hand edit after a translation (no such state).
`header-auto-translation-on-save` must follow `cancel-a-global-run`, which clears the run the seed
queued.
