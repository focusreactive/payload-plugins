# Provider failure reason — task source (owner decisions, 2026-12-15)

## The problem

A production run hit an OpenAI rate limit (HTTP 429). The plugin turned every provider error into "service unreachable" (`asTranslatorError` wraps any error into `TransportError`), so editors read it as a broken connection. The provider's answer was stored nowhere; it was found only in the gateway's own log.

## The task

When a provider call fails, keep the reason, map the reason to an editor text, and show that text to the editor.

## The rule for editor texts

An editor sees a reason of its own only when the editor can act on it (wait and retry). Every failure the editor cannot influence (a rejected key, a model or schema setting, plugin configuration) shows the generic text.

## Decisions

1. **Reasons shown to the editor:** `rate-limited` (429), `service-error` (5xx), `service-timed-out` (a timeout with no status). Anything else is not marked and reads the generic text.
2. **Adding a reason must be cheap.** Classification is one table in `asTranslatorError` (`{ reason, when(facts) }` rows) instead of an `if` chain. A new reason = one table row + one entry in `REASONS` + one text in `REASON_TEXT`; the total `Record` makes a missing text a type error. Texts stay in the server http layer, classification at the provider edge.
3. **Reading the provider error (`readProviderFacts`):** only `status` (a number on the error), `request_id` on the error or the `x-request-id` header, and a timeout shape. One `try/catch` around the read. No access-path tables, no Bedrock/Anthropic/gateway layouts, no `retry-after`, no HTTP-date parsing. `foreignValue.ts` is not needed.
4. **Facts through the error chain:** `TranslatorError.facts` and `factsOf` stay, simplified: walk `cause` while it is an `Error`, no depth-3 limit, no `Set`, no `try/catch`. `ProviderFacts` has no `| undefined` form; `{}` means nothing was read. Facts are used only for the log line.
5. **Storage:** the reason code (e.g. `rate-limited`) is written into the existing `error` column. No new column, no migration. The HTTP status and request id are not stored in the database.
6. **Editor text in production (double sanitisation, R14 of the old definition):** fixed. The text is derived from the stored reason at read (`runStateOf`, `get-document-status`); a row whose `error` is not a known reason (old rows) reads the generic text.
7. **Server log:** one `logger.error` line when a run settles failed, in `recordThenNotify`: reason, status, request id, document, locale. Never the error object or its cause. The notifier's old log with `{err}` is removed.
8. **Not built:** a per-attempt log, `lastAttempt` / `startsRetry`, the run reference in the locale row, reasons for `askOpenAI`'s two advice failures (they are developer settings → generic text), anything about retries (the futile stop, reopening jobs, retry budget). The old Run B is cancelled.
9. **The step-1 commit `fb3533f96` (local only) is revised by this task:** `key-rejected`, `schema-rejected` and `model-no-structured-output` are removed from the catalogue and their texts dropped. The rewritten editor texts of the older reasons are kept.
10. **Plans:** the old plan files of `2026-12-14-provider-failures-say-what-happened` (definition, design, seam trace, step contracts) are replaced by this task's own short plan files and removed in this change.

## Build from

The commit `fb3533f96`. The uncommitted step-2 work in the worktree `payload-plugins-provider-failures` is not the base; it can be read for reference only.
