# Behaviour defects found by the public-surface review

Found while tracing each published name to its behaviour
(`2026-12-09-the-public-surface-is-sized-by-its-readers.design.md`, "Manual review"). They are
defects in what the plugin does, not in what it publishes, so that design leaves them alone (its
R8). They are to be fixed together, in one change, after the owner decides each.

Each entry: what happens, the proof, the proposed fix, and the decision when one is made.

## Access

1. **Auto-translate asks no right.** A save in a `withAutoTranslate` collection queues a run without
   asking `translate` or `publish` (`AutoTranslateEnqueue.hook.ts:101`, `authorisedByTheSave`). The
   reason in `authorised.ts:31-35` does not hold: a gate cannot throw out (`holdsCapability.ts:22-25`)
   and the worker asks Payload's `update` rule, never a right. An import script saving 500 documents
   with an API key that may not translate still causes 500 provider runs.
   Fix: ask `translate` on the save; when refused, the save succeeds and nothing is queued. Ask
   `publish` when the run would publish.
   **Decided 2026-12-09: ask `translate`.**
2. **Cancel with `select_all` returns ids the caller cannot read.** Live runs are found without a
   reader filter (`RunRecord.store.ts:158-160`) and refusals are returned whole
   (`cancel/handler.ts:103`), against plugin-security rule 5 and `permission.ts:172-173`. A test pins
   the current behaviour (`cancel/__tests__/handler.access.test.ts:145`).
   Fix: on the whole-collection path, drop refusals where `read` was denied, or count them without ids.
3. **A redirect or `notFound` thrown by a gate becomes a 500 on REST routes.** Payload's
   `handleEndpoints` and the plugin's `withErrorHandler` both catch it; the pass-through works only in
   the panel checks. A throwing gate is logged with `console.error`, not `payload.logger`
   (`holdsCapability.ts:24`).
   Fix: let the signal reach Payload, or document that gates must not navigate on REST; log through
   `payload.logger`.
4. **Run ownership disagrees with how the requester was recorded.** `identityOf` fills a missing
   `user.collection` when there is one auth collection (`identityOf.ts:44-45`); `queuedBy` compares
   exactly (`authorisedHandles.ts:17`). A custom-strategy user cannot run or cancel their own run
   without `manageJobs`.
   Fix: compare through the same `identityOf`.
5. **The guard package and the translator classify an unknown strategy differently**:
   `session` in `payload-plugin-guard/src/principal.ts:27`, `other` in `channelOf.ts:16`.
   Fix: align the guard on `other`. Belongs to the guard package.

## Plugin config

6. **`fieldTextLimit` ignores the provider's `callBudget`.** The per-field route sends one call
   (`translate-field/handler.ts:122`, `mode: "single"`), and a single call reads no budget
   (`Translation.stage.ts:72-75`). The default limit is 24 000 characters (`settings.ts:67`), the
   OpenAI budget 22 000 (`OpenAICallBudget.ts:8`); `maxEntries` is never checked on this route, so a
   rich-text field with more than 100 formatting runs fails with an error that tells the host to
   declare the budget it declared (`askOpenAI.ts:96`).
   Fix: cap at `min(fieldTextLimit, callBudget.maxCharacters)` and refuse above `maxEntries`, or let
   the route split as the document run does.
7. **A component listed without `documentTranslation()` renders and shows nothing**
   (`TranslationStatusCell.tsx:45` returns `null` on a failed read; the dashboard hides itself).
   Fix: each component names the module it needs, and the plugin refuses at startup.
8. **A host route on the plugin's path wins silently** (`PluginConfigBuilder.ts:201`), while the
   admin is still told the plugin's route exists (`plugin.ts:337`).
   Fix: refuse the collision at startup, or derive the admin's abilities after the skip.
9. **An empty `basePath` is accepted** and mounts the routes at `/api/<route>`.
   **Decided 2026-12-09: refuse at startup** (design D9).
10. **`withAutoTranslate` with `autoRun: false` queues work nothing in the plugin runs**; no warning.
    Fix: warn at startup. Needs a runner capability "drives its own queue".
11. **`embeds` resolve a slug for rich text only**: collection `blocks` fields are projected against
    config blocks (`plugin.ts:278` against `:281`), so one slug can mean two things. Duplicate slugs
    inside `embeds` are last-wins.
    Fix: project the schema map against the merged set, and refuse duplicates.
12. **`AutoTranslateConfig` accepts `targets: []`** (a hook that never queues) **and an unvalidated
    `debounceMs`** (negative or `NaN` means immediate; a string yields an Invalid Date,
    `AutoTranslate.policy.ts:72`).
    Fix: validate both at startup.
13. **A second default for concurrency**: `translateDocument.ts:49` reads `?? 1`, settings default
    to 4.
    Fix: one default, in settings.
14. **`withFieldTranslation` accepts a text field that is not localized**; the control renders and
    the route answers `not-localized` (`resolveFieldSubtree.ts:36`).
    Fix: refuse at startup for a control on a field the schema map does not mark localized.
15. **`maxDocumentsPerRequest` also caps a named cancel, while a cancel with `select_all` is
    uncapped** (`cancel/handler.ts:76,90`); its JSDoc says "queue" only. Duplicate slugs in
    `collections` collapse silently.
    Fix: cap both cancel paths or neither, say so in the JSDoc, refuse duplicate slugs.

## Provider, runners and lifecycle

16. **The per-field route lets a foreign error escape unwrapped**; only the document route wraps it
    into `TransportError` (`translate-field/handler.ts:112` against `translateOrWrap.ts:39`).
17. **`askOpenAI` never passes an abort signal** although the shape declares one
    (`OpenAI.shapes.ts:36`, `askOpenAI.ts:156`); no call can be cancelled or timed out by the plugin.
18. **The default `json_schema` budget may overflow the strict-schema property ceiling at its edge**:
    100 entries plus two section keys. Unverified against OpenAI's current limit.
19. **Payload Jobs reports `queued` before it queues** (`PayloadJobsTaskRunner.ts:96` against `:114`).
    If queueing throws on an HTTP route the run rows stay live with no ending, block the document,
    and can be cleared only by cancel, which a runner without `stop` does not offer.
20. **A failure classified as "the queue failed before us" is rethrown without a report, even on the
    last attempt** (`PayloadJobsRunnerProvider.ts:208`): the run is never settled.
21. **"At most once per locale" rests on a read then a write, with no lock**
    (`recordThenNotify.ts:80-81`): a failed settle write is only logged and the callback still fires;
    cancel can then fire `onCancelled` twice, and a delivery racing a cancel can fire both.
    Fix: settle with a conditional update and notify only on success.
22. **Duplicate enqueue**: "already running?" is read before enqueue with no lock; the only unique
    index is `(handle, targetLng)`. Two concurrent requests start two runs and pay twice.
23. **A cancelled in-flight locale is written but recorded cancelled**, and `onCompleted` never fires
    (`recordThenNotify.ts:81`).
24. **The run-now route answers 204 for an unmatched `RunResult` and 404 "No run found" for
    `already_completed`** (`run-translation/handler.ts:61-68`).
25. **A task already registered under `taskName` silently disables the runner's workflow, autoRun and
    stale-job recovery** (`PayloadJobsRunnerProvider.ts:112-113`); renaming `taskName` orphans queued
    jobs.
26. **A callback that never resolves keeps a Payload Jobs job `processing`**; stale jobs are reclaimed
    only at boot.

## Tests missing

No test covers: `providerCallConcurrency` reaching the run; a component without its module;
`targets: []`; an invalid `debounceMs`; auto-translate with `autoRun: false`; `basePath: ""`;
`fieldTextLimit` against `callBudget`; auto-translate asking a right; a real `api-key`, `mcp` or
`other` channel end to end (integration always fakes `local-jwt` with all-true gates).
