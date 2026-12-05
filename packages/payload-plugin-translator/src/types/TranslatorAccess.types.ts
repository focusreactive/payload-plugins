import type { PayloadRequest } from "payload";

/**
 * What a host grants, one name per decision the plugin makes on its own behalf.
 *
 * The split follows what a wrong answer costs: translating one document is the everyday action,
 * queueing a list spends a provider's budget in one go, publishing changes what the public reads,
 * and acting on work someone else queued is an operator's job.
 *
 * @since 1.0.0
 */
export type TranslatorCapability = "translate" | "translateInBulk" | "publish" | "manageJobs";

/**
 * How the caller signed in. Each value is a strategy this package recognises by name; `other` is
 * every strategy it does not, including one a host or a future release adds.
 *
 * `other` rather than `session` for the unknown case, because a host writes `channel === "session"`
 * to mean "from the panel only" — and an unrecognised strategy passing that test would widen the
 * grant it was written to narrow.
 *
 * @since 1.0.0
 */
export type TranslatorChannel = "session" | "api-key" | "mcp" | "other";

/**
 * Declared structurally so a gate built by another plugin's policy satisfies it without this
 * package naming, or depending on, where the gate came from. `req` is the whole request for the
 * same reason: a gate written against a narrower one cannot be passed a wider argument.
 *
 * @since 1.0.0
 */
export type TranslatorGate = (args: {
  req: PayloadRequest;
  channel: TranslatorChannel;
}) => boolean | Promise<boolean>;

/**
 * Every capability is answered, so a host decides all four at once rather than inheriting two of
 * them from a later release. `translate` and `translateInBulk` are asked at the route; `publish`
 * and `manageJobs` are asked inside the handler that knows what the request wanted and who queued
 * the work it acts on.
 *
 * @since 1.0.0
 */
export type TranslatorAccess = Record<TranslatorCapability, TranslatorGate>;
