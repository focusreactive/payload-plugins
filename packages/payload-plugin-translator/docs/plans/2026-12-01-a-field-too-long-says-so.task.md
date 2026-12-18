# A field too long says so

- **Date:** 2026-12-01
- **Risk:** Low. One server handler, one settings field, one wire reason. No data is written,
  no public client surface moves, and the change is covered by the existing handler suite.
- **Measured against:** a live run of the sandbox provider (`gpt-5.4-mini`, 60 s client
  timeout), recorded under "The measurement" below.
- **Follows:** [a machine-readable reason on a field-translation
  noop](2026-09-12-field-noop-reason-codes.task.md), which built the `reason` vocabulary this
  change adds its sixth entry to. That task converted five refusals from prose to named
  answers; the size refusal was left behind as an HTTP status because it was a guard rather
  than a verdict. It is a verdict.

## The problem

`POST {basePath}/field` refuses an oversized value with HTTP 413 and a limit of 256 KiB. Both
halves are wrong.

**The limit is never reached.** A measured ladder against the live provider puts the practical
ceiling at roughly 8–9 thousand words — about 110 KiB of serialized Lexical. A value is
therefore never refused for size; it is sent, and the request dies on the client timeout
instead. The guard is dead code.

**The refusal is unreadable when it does fire.** 413 is a non-2xx status, which the field
control renders through its failure branch as the generic "Couldn't translate" — the same text
an outage produces. Every other "cannot translate this" answer on this route is a `200` with
`status: "noop"` and a named `reason`, rendered as a notice beside the live button.

## The measurement

One request per size, through the same provider wiring the sandbox uses.

| Words | Lexical | Seconds | Outcome |
|---:|---:|---:|---|
| 1 000 | 14 KiB | 8.0 | ok |
| 2 000 | 27 KiB | 14.6 | ok |
| 4 000 | 54 KiB | 26.4 | ok |
| 6 000 | 81 KiB | 55.0 | ok |
| 8 000 | 108 KiB | 55.0 | ok |
| 10 000 | 135 KiB | 181.3 | failed — transport |

Two readings matter.

**4 000 words is the last point with headroom.** 6 000 and 8 000 both returned at 55.0 s
against a 60 s cut-off: twice the text in the same time is not explained by size, so in that
band the ladder has stopped measuring size and is reporting the edge of the window. Both are
near-misses, not passes. A threshold set from them would be set from the run that nearly
failed.

**The failure costs 181 seconds, not 60.** Three attempts against a 60 s per-attempt timeout —
the OpenAI SDK retries twice by default. That is the host's dial, not this package's; see D3.

## What already exists

- **platform:** nothing. Neither the provider contract nor the pipeline divides a request.
- **project:** `settings.ts` already holds exactly this kind of option — `failedWindowMs`, a
  number with a default, validated at config time, carried down as resolved `settings`. The
  new limit is the same shape and follows it rather than inventing a second mechanism.
- **project:** `FieldTranslationReason` already carries five "cannot translate this" answers,
  and `fieldControlView` renders any reason but `localized-list` as a notice beside a live
  button. A sixth reason needs no client change.
- **project:** the handler already calls `translatableFields(...)` to build its selection, so
  the text that would be sent is already computed on the path — see D1.
- **verdict:** no new mechanism. One settings field, one reason, one moved check.

## Decisions

### D1 — The limit measures the text that would be sent, not the stored JSON

The check counts the translatable text collected from the field — the sum of each field's own
text and the pieces crossed into it — and refuses when that exceeds the limit.

*Constraint:* the provider is handed a text map, never the stored value
(`Translation.stage.ts`, `translate(... ctx.textMap ...)`). Text is roughly 42 % of Lexical
JSON, and that fraction moves with how heavily the text is formatted: a densely marked-up
2 000-word field and a plain 5 000-word field can serialize to the same size. A limit on
serialized bytes would refuse one and admit the other while claiming to measure the same
thing.

*Cost:* the check moves below `resolveFieldSubtree`, so a refusal costs one tree walk instead
of none. No I/O, no provider call — which is the property that was asked for.

*Rejected:* keeping the check on `JSON.stringify(sourceValue).length` where it stands today.
It is one line cheaper and measures a proxy whose error is exactly the variable (markup
density) that the limit is meant to be blind to.

### D2 — The default is 24 000 characters, and the host can change it

`fieldTextLimit`, a new field on `TranslatorSettingsOptions`, defaulting to 24 000 characters
of translatable text, validated and resolved beside `failedWindowMs`.

*Constraint:* 4 000 words measured at 22 560 characters and returned in 26.4 s — under half
the timeout window, and the last point in the ladder with real headroom. 24 000 is the round
number just above it.

*Constraint on it being an option at all:* the ceiling is a property of the installation, not
of the field. It is set by the host's model, the host's client timeout and the provider's
speed on the day. A constant compiled into the package is wrong on any install that differs
from the sandbox, in either direction.

*Rejected:* 64 KiB of serialized value. Same number, wrong unit — see D1.

*Rejected:* deriving the limit from the provider. Nothing in the `TranslationProvider`
contract reports a token ceiling or a timeout, and adding that to the contract to serve one
guard is a larger change than the guard.

### D3 — The retry count is out of scope, and the README stays silent about it

Nothing changes: no code, and no documentation either.

*Constraint:* the package never builds the client. `askOpenAI({ client, params })` takes one
the host made, and `OpenAIClientShape` describes only `chat.completions.create` —
deliberately, so that no SDK type enters the emitted declarations. There is no seam here to
set a retry count through, because the retry count is not this package's setting.

*Constraint:* a README that explains how to configure someone else's SDK takes on a
maintenance burden it cannot honour — the advice ages with a library this package does not
depend on. What the package owes its users is a clear report when a provider call fails,
which it already has (`TransportError`, and the failure reasons the field control renders).

*Rejected:* widening `OpenAIRequestOptions` with `maxRetries` and passing it per request. It
adds a vendor-specific knob to a published shape for one caller, to set a value the host can
already set one line earlier on the client it owns.

*Rejected:* a line in the README beside the provider setup. Same reason as above; and with D2
in place a request rarely reaches the timeout at all, so the note would buy little and commit
the README to tracking another project's defaults.

### D4 — `TranslateKitConfig` does not learn the limit yet

The admin wire type is left alone.

*Constraint:* the reason to put the number there is a pre-emptive disable of the button, and
that is blocked on something else: the control reads `useField()`, which holds the **target**
locale's value, while the server measures the **source** read from the saved document. For a
locale not yet translated the target is empty and the source is large, so a client-side check
would pass exactly the case it exists for. Shipping the threshold to an admin that cannot use
it publishes a number nobody reads.

*Rejected:* adding it now "so there is one source of truth later". The repo's rule is that a
name waits for a consumer that is a designed next step; this consumer is blocked on a separate,
undesigned piece of work.

### D5 — The message does not send the editor to the document panel

The refusal names the measured size and says to split or shorten the field. It must not
suggest translating the whole document instead.

*Constraint:* nothing divides a request anywhere. `Translation.stage.ts` sends the whole text
map in one provider call, and the document run does the same for its whole selection
(`translateOrWrap.ts`). A document containing the oversized field is a **larger** request, not
a smaller one, so that advice would trade a one-field refusal for a whole-document failure.

> **Correction, 2026-12-04.** The constraint above expired. Build step 3 of
> `2026-12-01-a-document-divided-into-calls.design.md` taught the document run to divide its work
> across several provider calls when the provider declares a call budget, and build step 6 made the
> refusal conditional on that: where a budget is declared the message now does point at the document
> run, because there it is the smaller request. Where none is declared the original reasoning still
> holds and the message is unchanged. The text above is left as it was written.

## Acceptance criteria

| # | Criterion | How it is checked | Passes when |
|---|---|---|---|
| 1 | A field whose translatable text exceeds the limit is refused without reaching the provider. | Unit test in `translate-field/__tests__/handler.test.ts` with a value over the limit. | Response is `200`, body `status: "noop"`, `notice.reason: "too-long"`, and the mocked `translateContent` was not called. |
| 2 | The refusal says how big the field is and does not misdirect the editor. | Same test, asserting on `notice.message`. | The message contains the measured size, and contains neither "document" nor "panel". |
| 3 | The guard does not refuse working input. | Unit test with translatable text one character under the limit. | Body `status: "translated"`; `translateContent` was called once. |
| 4 | The limit is a host option with the measured default. | Unit test on `resolveSettings` with the field absent, and a handler test built with a small explicit limit. | `resolveSettings({})` yields `fieldTextLimit: 24000`; the handler refuses at the explicit limit, not at 24 000. |
| 5 | A bad limit is refused at config time, as `failedWindowMs` is. | Unit test on `resolveSettings` with `-1` and with `NaN`. | Both throw `TranslatorConfigError` naming the option. |
| 6 | No `413` remains on the field route. | `grep -rn "413" src/server/features/translate-field/` | No output. |
| 7 | `MAX_FIELD_VALUE_BYTES` is gone, not merely unused. | `grep -rn "MAX_FIELD_VALUE_BYTES" src/` | No output. |
| 8 | Suite, types and lint pass. | `bun run test` · `bun run check-types` · `bun run lint`, each run separately. | All three exit 0; real output quoted in the Phase 5 report. |

### Pre-flight — each check run against the untouched tree

| # | Polarity | Result now |
|---|---|---|
| 1 | must fail now | **fails** — the route answers 413; `handler.test.ts:313` asserts it. |
| 2 | must fail now | **fails** — no such message exists. |
| 3 | must fail now | **fails** — `fieldTextLimit` does not exist, so the test cannot be constructed. |
| 4 | must fail now | **fails** — `resolveSettings` has no such field. |
| 5 | must fail now | **fails** — as above. |
| 6 | must fail now | **fails** — `handler.ts:102` returns 413. |
| 7 | must fail now | **fails** — declared at `model.ts:15`, used in the handler and one test. |
| 8 | must pass now | **passes** — 3301 tests green, 272 files, before any edit. |

## Risk notes

- **The new default refuses input that works today.** A field between 24 000 characters and
  the real ceiling is turned away although it would have translated. That is the price of the
  margin, accepted deliberately: 24 000 characters is roughly fifteen A4 pages inside a single
  field, and a refusal there is cheaper than three minutes of waiting followed by a generic
  error.
- **Characters are a proxy for tokens.** They track tokens well within one script and badly
  across scripts — the same character count is far more tokens in CJK. The option exists so a
  host whose content is not Latin can lower it.
- **`failedWindowMs` is absent from the README options table.** The new option should be added
  there; whether the pre-existing gap is filled in the same change is the owner's call.
