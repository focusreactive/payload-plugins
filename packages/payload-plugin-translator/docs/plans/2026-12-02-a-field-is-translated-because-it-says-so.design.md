## Design — a field is translated because it says so

Target: translator 1.0 (`major/translator`). The 0.x line on `main` keeps its current rule.

### Decision

A field is a translation target when, and only when, it is wrapped with `withFieldTranslation`
and its type is `text`, `textarea` or `richText`. Payload's `localized` no longer selects fields;
it is checked at startup to make sure every selected field is stored per locale.

```
selected(field)  = has translateKit marker && type ∈ { text, textarea, richText }
startup error    = selected(field) && !(field.localized || any ancestor container is localized)
```

### Why

**Selection by `localized` answers the wrong question.** `localized` says a value *may differ*
per locale, not that it *should be translated*. A link's URL is per-locale storage inside a
localized list yet must never go to the provider. In `apps/cms`, `CardsGrid` declares
`items` as a localized array (`blocks/CardsGrid/fields.ts:118`) holding `title`, `description`,
`link.label` — human text — and `link.url`, a `text` field carrying `https://…`
(`lib/fields/link.ts:111`). Type alone cannot tell them apart.

**Inheriting a container's `localized` was rejected.** Translating every text leaf under a
localized group, array or blocks field would send `link.url` to the provider and write the result
over every locale's value, silently. Making it safe needs a second rule (exclude the service
fields), which a schema author must know about to avoid damaging data. A forgotten opt-in leaves
text untranslated and visible; a forgotten opt-out corrupts values unnoticed. Opt-in per field
wins.

**The leaf-level `localized` marker is fragile.** Payload deletes `localized` from any field
under a localized ancestor (`payload/dist/fields/config/sanitize.js:143-150`). The plugin sees
the flag only because it requires the original, unsanitized collection configs
(`plugin.ts:36`). Payload marks that deletion as a 4.0 default change
(`PAYLOAD_DO_NOT_SANITIZE_LOCALIZED_PROPERTY`); once nested `localized` survives, it may carry its
own storage meaning. A marker in `custom.translateKit` is never touched by sanitization.

**`localized` stays as a guard.** Translating a field with shared storage writes the target
locale into the one value every locale reads — the source text is replaced. The startup check
turns that into a configuration error before any run.

### Consequences

- **The wrapper's meaning changes.** Today `withFieldTranslation(field)` adds the per-field
  control; selection is still `localized`. It becomes "translate this field" plus the control.
- **`exclude` stops being a selection rule.** Unwrapped fields are not translated, so there is
  nothing to exclude. Its fate (removed, or kept only as an explicit "never" for tooling) is
  decided during implementation.
- **The original-configs requirement may go.** The marker survives sanitization, and "has a
  localized ancestor" is computed during the walk. If every reader can work from sanitized
  configs, the `collections` option stops needing the originals.
- **Field factories carry the wrapper.** A field built by a shared factory is wrapped inside it
  (e.g. `link.label` in `apps/cms/src/lib/fields/link.ts`), not at the collection.

### Migration

An upgrade must not silently stop translating. At startup the plugin lists every `text`,
`textarea` or `richText` field that is `localized` (itself or through an ancestor) and carries no
marker, by path (`pages.content.hero.title`), and fails with that list. A plugin option turns the
failure into a warning for projects that leave those fields untranslated on purpose.

### Open questions — to settle before code

1. **One predicate everywhere.** Selection lives in at least three places on `major/translator`:
   `core/domain/content-projection/translatableLeaf.ts:27`,
   `languages/payload-fields/PayloadFields.language.ts:111`,
   `server/features/get-document-state/excludedLabels.ts:13`, plus the per-field route's path
   resolution. All must call one function, or a run translates one set while staleness hashes
   another.
2. **Blocks inside rich text.** Fields of Lexical blocks are declared in the editor config, not
   the collection schema. Whether the plugin walks them today, and how the marker reaches them,
   is unknown.
3. **Staleness across the upgrade.** A document whose selected set is unchanged keeps its
   fingerprint. A narrower set (an unwrapped field) makes it stale; the migration check should
   catch that first. Confirm the fingerprint is computed through the same predicate as (1).
4. **Translation without a control.** Whether a field can be selected for document runs without
   getting the per-field control (`{ control: false }`) — only if a real case asks for it.
