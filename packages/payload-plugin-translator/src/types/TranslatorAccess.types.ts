import type { PayloadRequest } from "payload";

/**
 * How the caller signed in. Each value is a strategy this package recognises by name; `other` is
 * every strategy it does not, including one a host or a future release adds.
 *
 * `session` does not mean the panel: Payload's one cookie strategy serves every auth collection, so
 * a signed-in site customer is `session` too. Pair it with a collection or role check. `mcp` does
 * not reach the plugin's routes today, because Payload does not authenticate MCP keys on REST.
 *
 * `other` rather than `session` for the unknown case, because a host writes `channel === "session"`
 * to mean "from the panel only" — and an unrecognised strategy passing that test would widen the
 * grant it was written to narrow.
 *
 * @since 2.0.0
 */
export type TranslatorChannel = "session" | "api-key" | "mcp" | "other";

/**
 * Declared structurally so a gate built by another plugin's policy satisfies it without this
 * package naming, or depending on, where the gate came from. `req` is the whole request for the
 * same reason: a gate written against a narrower one cannot be passed a wider argument.
 *
 * At a route `req` is Payload's request. In the panel it is a local request for the signed-in user:
 * the full principal, the headers, the payload instance, the i18n, and the locale a route called
 * without `?locale` gets, with `payloadAPI` `"local"` where a route has `"REST"`, and with empty
 * route params, query and body. The two agree for routes called without `?locale`, so a control
 * whose gate reads `req.locale` should not send one. A host auth strategy runs once more per admin
 * page that holds a guarded target, and must be safe to repeat.
 *
 * Auto-translate asks `translate` after a save that changed the default locale's content, and
 * `publish` only once `translate` is granted; each is asked once per request and saver, never for a
 * save with no user. The gate gets its own request: the saver's user with `collection` set, the
 * same `_strategy` and headers, and no transaction, body, query, params, context or document. An
 * answer later than 5 seconds, or a throw, counts as a refusal. The gate must be safe to repeat for
 * one user.
 *
 * @since 2.0.0
 */
export type TranslatorGate = (args: {
  req: PayloadRequest;
  channel: TranslatorChannel;
}) => boolean | Promise<boolean>;

/**
 * The one right the plugin answers itself: `translate`, translating a document. Every built-in route
 * and control asks it, except `enqueue-list`, which asks the bulk right of `documentTranslation`,
 * as does the bulk dashboard.
 * The other three rights, `translateInBulk`, `publish` and `manageJobs`, belong to the module that
 * asks them and are answered at `documentTranslation({ access })`.
 *
 * A right is asked when the request is made, not when queued work runs.
 *
 * @since 2.0.0
 */
export type TranslatorAccess = {
  translate: TranslatorGate;
};
