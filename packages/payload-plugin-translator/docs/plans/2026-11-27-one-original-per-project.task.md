# One original per project

## Requirements / Task restatement

A translation is measured against the text it was made from. When two locales may each serve as
the source of the other, a locale translated from German and then used as the source for German
again reads as behind forever, and no reader can say which side is right. Tracked translation in
comparable tools flows from one original only.

The plugin therefore has one original for every translation it makes: the project's
`localization.defaultLocale`. No client and no configuration can name another.

- R1 The server refuses a translation request whose source is not the project's default locale,
  and needs no source from the client at all.
- R2 The admin offers no choice of source: the bulk drawer loses its source picker, the field
  control loses its "choose another source" menu and does not offer to translate the original
  into itself.
- R3 Auto-translate translates from the default locale. `autoTranslate.sourceLocale` is removed:
  a value equal to the default locale starts with a warning that it is no longer needed; any other
  value refuses to start, saying why.
- R4 A default locale listed among an auto-translate collection's `targets` is reported at start,
  instead of being dropped without a word — it is the sign of a target list written for a former
  original. A written list left with no target once the original and undeclared locales are taken
  out refuses to start, as a list of undeclared locales alone already does; a list written empty
  still starts.
- R5 A locale whose last translation was made from a locale other than the current original says
  so in the panel ("from en — former original"), so an editor can tell it should be redone.
- R6 The removal is recorded for upgrading hosts.

## What already exists

- The panel and the document state already take the source from `localization.defaultLocale`
  (`server/features/_lib/readLocales.ts`); the original is never a locale row.
- Each tracked locale already carries the locale its last translation was made from
  (`ContentState.tracked.sourceLocale`, `types/wire/DocumentTranslationState.ts`), so R5 needs no
  new read.
- Refusing to start over an auto-translate configuration has a precedent:
  `refuseACollectionLeftWithNoTarget` in `server/modules/auto-translate/AutoTranslate.wiring.ts`
  throws `TranslatorConfigError`; `warnDroppedLocales` beside it is the warning precedent.
- `Locales.resolveSource` / `excludeSource` (`core/domain/locales/resolveLocales.ts`) already
  resolve the default and drop it from targets.
- Nothing new is installed.

## Decisions

- **D1 The original is `localization.defaultLocale`, not a per-collection setting.** Lost: a
  per-collection `original` option — it reintroduces a configured source, and a project whose
  collections disagree on the original is the loop this task removes, one level up.
- **D2 The server takes the source from the configuration. On the enqueue routes `source_lng` is
  removed and refused at any value (400), as `strategy`, `selection` and `criteria` already are on
  the same schema; on the field route it stays optional and, when present, must equal the default
  locale.** Lost: accepting a source equal to the default on the enqueue routes, for a client from
  the previous release still open in a tab during a deploy — the schema's precedent already chose a
  plain refusal over silent acceptance for removed members, the release is a major, and a reload
  cures the tab; and keeping it required — a parameter whose only legal value the server already
  knows. The field route is to be reworked separately, so its request shape is left as it is. The
  client stops sending the field, and it leaves the client's wire types (`ActionBodies`).
- **D3 Auto-translate keeps no knowledge of receipts.** It translates from the default locale into
  `targets` when the original's content changes, as now. Lost: skipping any locale without a
  receipt — it would make auto-translate depend on an optional module, stop it entirely where that
  module is off, and freeze hand-written and earlier translations out of it where it is on. The
  one case it guarded — a host changes its default locale and leaves the former one in `targets` —
  is covered by R4's warning and the documentation.
- **D4 `sourceLocale` equal to the default warns; a different value throws
  `TranslatorConfigError`.** Lost: ignoring a different value with a warning — the host asked for
  translations from another locale and would silently get translations from the default, over
  content it believes is the original.
- ~~**D5 The former-original note reads the receipt the row already has.** A tracked locale whose
  `sourceLocale` differs from the document's original is labelled; no server change. Lost: a new
  verdict kind on the wire — it would say the same thing with a contract change.~~
  Superseded 2026-12-07: the label stays, but the server does change — a target is judged always
  against the current original, with no special case for a switch, so a translation from the
  former original reads out of date against the new one. See
  `2026-12-07-a-translation-from-a-former-original-is-stale.task.md`.
- **D6 `shared/ui/Select` is deleted** once the bulk drawer stops using it: it has no other user.
  Lost: keeping it for later — no caller is named.
- **D7 One change, committed as `feat(translator): …` with a `BREAKING CHANGE:` footer** naming the
  removed option, per `docs/DEPRECATIONS.md`, and a `removed` entry there.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | An enqueue with no `source_lng` translates from the default locale; one that sends `source_lng`, at any value including the default, is refused with 400 saying the field was removed, and nothing is enqueued | `bunx vitest run src/server/features/enqueue-translation -t "the original"` | the cases run and pass |
| AC2 | R1 | A field translation with no `source_lng` reads the default locale; another configured locale is refused with 400 and the provider is not called | `bunx vitest run src/server/features/translate-field -t "the original"` | the cases run and pass |
| AC3 | R2 | The bulk drawer shows no source picker and sends no source; the field control shows no "choose another source" menu, sends no source, and offers no translation on the original locale | `bunx vitest run src/client/widgets -t "the original"` | the cases run and pass |
| AC4 | R3 | `sourceLocale` equal to the default starts and warns that it is no longer needed; a different value throws `TranslatorConfigError` naming the collection and both locales; auto-translate tasks always carry the default as source | `bunx vitest run src/server/modules/auto-translate -t "the original"` | the cases run and pass |
| AC5 | R4 | A default locale listed in `targets` produces one warning naming the collection and the locale at start; the other targets still auto-translate; a list holding only the original (alone or with undeclared locales) throws `TranslatorConfigError` naming the collection and the original | same, `-t "former original"` | the cases run and pass |
| AC6 | R5 | A tracked locale translated from another locale than the original carries the note naming that locale; one translated from the original carries none | `bunx vitest run src/client/entities/translation src/client/widgets/translate-document -t "former original"` | the cases run and pass |
| AC7 | R6 | `docs/DEPRECATIONS.md` has a `removed` entry for `autoTranslate.sourceLocale` with what replaces it; `sourceLocale` is gone from `AutoTranslateConfig` | `grep -n "auto-translate-source-locale" docs/DEPRECATIONS.md` · `grep -n "sourceLocale" src/core/domain/auto-translate/types.ts` | first prints the entry; second prints nothing |
| AC8 | — | Type-check, lint, the unit suites and the declaration build stay green | `bun run check-types` · `bunx oxlint .` · `bunx vitest run` · `bunx turbo run build --filter=@focus-reactive/payload-plugin-translator` | no errors; no new lint findings |

## Pre-flight

- AC1–AC6: each filter selects no case (all skipped) — red by construction. change.
- AC7: no `auto-translate-source-locale` entry; `sourceLocale?: string` at `types.ts:16` — red. change.
- AC8: check-types clean · oxlint 26 warnings / 0 errors · 3100 unit passed · build succeeds. invariant.

## Risk notes

- High risk: it changes two public request shapes, a public configuration type and the start-up
  behaviour of hosts that set `autoTranslate.sourceLocale` to anything but the default — those
  hosts stop starting until they remove it. The commit is a major by design.
- Translations already made from a former original keep their receipts and are labelled (R5), not
  rewritten; nothing is migrated.
- Changing `localization.defaultLocale` while the former default stays in `targets` overwrites the
  former default's text on the next save of the new original. This is documented and warned about
  at start when the new default is still in `targets` (R4); it is not prevented.
- The README's `withAutoTranslate` section names `sourceLocale`; its new text is proposed to the
  owner rather than edited here.
- `apps/dev/.../drift-against-its-own-source.int.test.ts` is removed: it translated from a
  non-default locale through the API, which is now refused. A locale measured against the locale
  its receipt names is still pinned by the staleness, get-document-state and get-list-state unit
  tests; the field-surface and source-semantics integration specs now assert the refusal instead.
- The panel's "Auto-translate source" row label is removed: the auto-translate source is always
  the original, which is never a row.

## Decisions by the owner

- 2026-11-26 — the original is always `localization.defaultLocale`; no per-collection setting.
- 2026-11-27 — auto-translate does not consult receipts; the former-original risk is handled by a
  start-up warning and documentation, not by skipping locales without a receipt.
- 2026-11-28 — the enqueue routes refuse `source_lng` outright, like the other removed members of
  their schema; the field route is left as it is until it is reworked.
- 2026-11-28 — a collection whose written targets hold nothing but the original (and undeclared
  locales) refuses to start rather than starting with nothing to translate into.
