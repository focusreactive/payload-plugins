# The auto-translate source stands apart from the panel's source

## Requirements / Task restatement

The document panel and the list take their source locale from a collection's auto-translate
config (`policy.sourceLocale ?? localization.defaultLocale`, decided 2026-11-18). That setting
answers a different question — which locale's publish triggers an automatic run — and it is the
only place a collection can name a source at all, so configuring one silently re-points the
manual panels.

- R1 The panel's source locale, in the document state and the list state, is
  `localization.defaultLocale`; a collection's auto-translate `sourceLocale` no longer changes it.
- R2 The auto-translate hook keeps translating from `AutoTranslateConfig.sourceLocale ?? defaultLocale`,
  unchanged.
- R3 The document panel names the auto-translate source in its auto-translate line, not the panel's
  source.
- R4 The admin is told each collection's auto-translate source and targets together, or that
  auto-translate is off.
- R5 The auto-translate source, when it is not the panel's source, is shown in the panel as such
  (behaviour of that row: see Decisions by the owner).

This is the second step towards choosing the source locale in the document panel; the first
(each locale judged against the source its own receipt names) landed in PR #267.

## What already exists

- Project: `Locales.resolveSource` (`core/domain/locales/resolveLocales.ts:64`) is the one rule for
  the auto-translate source; the hook already uses it. `resolveAutoTranslateSummary`
  (`client/entities/translation/model/autoTranslateSummary.server.ts`) resolves source and targets
  but spells the rule by hand and its caller (`client/app/cache/collectionFacts.ts`) keeps only the
  targets.
- The bulk panel already defaults its source to `defaultLocale`
  (`widgets/bulk-translation-dashboard/ui/CollectionPanel.tsx`), and so does the field control's
  "panel's own source" mark (`widgets/translate-field-control/model/fieldControl.ts`).
- Nothing new is built: no new module, hook or dependency.

## Decisions

- **D1 The panel's source is `localization.defaultLocale`, read in `readLocales`.** Lost: keeping
  `Locales.resolveSource` with the auto-translate override (the coupling this task removes); a new
  per-collection "manual source" setting (no requirement asks for it; it can be added later without
  breaking anything). Constraint: `readLocales` is the one place both state reads resolve locales.
- **D2 The admin receives `autoTranslate: { source, targets } | null` per collection, replacing
  `autoTranslateTargets`.** Lost: adding `autoTranslateSource` beside `autoTranslateTargets` — two
  fields always set together, and a source with no targets means nothing. Constraint: `CollectionFacts`
  is internal (not exported from `src/index.ts`), so the shape can change freely.
- **D3 `resolveAutoTranslateSummary` resolves the source through `Locales.resolveSource`.** Lost:
  the hand-written `config.sourceLocale ?? defaultLocale` — a second spelling of the hook's rule.
- **D4 The panel's auto-translate line names `autoTranslate.source`.** Lost: keeping
  `read.data.sourceLocale`, which after D1 names the wrong locale whenever the two differ.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | The document state's `sourceLocale` is the project default, and the auto-translate source is a target, when a collection's auto-translate names another source | `bunx vitest run src/server/features/get-document-state/__tests__/handler.test.ts -t "project default"` | the case runs and passes |
| AC2 | R1 | The list state's targets include the auto-translate source and exclude the project default | `bunx vitest run src/server/features/get-list-state/__tests__/handler.test.ts -t "project default"` | the case runs and passes |
| AC3 | R2 | Auto-translate still translates from its own source | `bunx vitest run src/server/modules/auto-translate` and the auto-translate integration specs (`apps/dev`, `auto-translate*.int.test.ts`) | all green |
| AC4 | R3 | With auto-translate from French and the panel from English, the panel reads "Auto-translates into de when French is published" | `bunx vitest run src/client/widgets/translate-document -t "auto-translate source"` | the case runs and passes |
| AC5 | R4 | The admin config carries `{ source, targets }` for a collection with auto-translate and `null` for one without | `bunx vitest run src/server/modules/plugin-config/__tests__/theAdminIsToldWhatRegistered.test.ts` | green with the new shape |
| AC6 | R5 | The auto-translate source's row is shown as the auto-translate source, as the owner decided | `bunx vitest run src/client/widgets/translate-document -t "auto-translate source row"` | the case runs and passes |
| AC7 | — | Type-check, lint, unit and integration suites stay green | `bun run check-types` · `bunx oxlint packages/payload-plugin-translator` · `bunx vitest run` · translator integration specs after `bun run build` | no errors; no new lint findings |

## Pre-flight

- AC1: the existing case "translates from the locale the collection names, not the project
  default" passes now and asserts the opposite (`sourceLocale` = `fr`) — the new case is red by
  construction against the current `readLocales`. change.
- AC2: no list case covers a collection with auto-translate; the new case is red by construction.
  change.
- AC3: `bunx vitest run src/server/modules/auto-translate` passes now. invariant.
- AC4: the existing panel case asserts "when English is published" with the auto-translate source
  equal to the default; the new case (French) fails now because the line reads the panel's source.
  change.
- AC5: the existing case asserts `{ autoTranslateTargets: [...] }` and passes now; the new shape
  fails it. change.
- AC6: no such row marking exists; red by construction. change.
- AC7: green on this branch's base (3084 unit, 332 integration, lint 26 warnings / 0 errors).
  invariant.

## Risk notes

- Low-to-medium risk: two server reads, one wire type internal to the admin, one panel line. The
  list's columns change for a collection whose auto-translate source differs from the default —
  intended (R1).
- A collection whose auto-translate source is not the default now shows that locale as a target
  in the panel; editors can translate over the text auto-translate reads from (see the open
  decision). The plugin's own write never triggers auto-translate, so no cascade follows.

## Decisions by the owner

- 2026-11-25 — the auto-translate source locale and the panel's source locale are independent: the
  panel translates from the project default, auto-translate from its own configured source. Reason:
  they answer different questions, and tying them meant configuring auto-translate silently
  re-pointed every manual translation. This reverses the 2026-11-18 decision recorded in
  `2026-11-18-before-the-admin-meets-the-server.md`.
- 2026-11-25 — the auto-translate source's row is labelled "Auto-translate source" and keeps its
  actions. Reason: the panel already lets an editor translate over a locale written by hand, and the
  plugin's own write never triggers auto-translate, so nothing cascades; hiding the actions would only
  move the overwrite to the bulk panel. Revisit if editors overwrite the original by mistake.
