import type { BasePayload, TypedUser } from "payload";

/**
 * The request context an {@link AccessGuard} receives when deciding whether to
 * allow a translation API call.
 */
export type AccessGuardRequest = {
  /** Incoming request headers (e.g. for token/cookie checks). */
  headers: Headers;
  /** The authenticated user, or `null`/`undefined` if the request is anonymous. */
  user?: TypedUser | null;
  /** The Payload instance, for any DB/permission lookups the guard needs. */
  payload: BasePayload;
};

/**
 * Gate for the translation API endpoints. Required: `translatorPlugin({ access })` throws at config
 * time without one, because neither "closed" nor "open" is a default the plugin should pick on your
 * behalf. A request with no session gets `401 Unauthorized` before the guard runs; to let every
 * signed-in user through on purpose, pass `new AnyAccessGuard()` — a decision, written down.
 *
 * @since 0.14.0 required; it was optional before, and omitting it left the endpoints open.
 *
 * @example
 * ```ts
 * const adminsOnly: AccessGuard = {
 *   check: ({ req }) => req.user?.role === 'admin',
 * }
 * translatorPlugin({ collections, translationProvider, runner, access: adminsOnly })
 * ```
 */
export interface AccessGuard {
  /**
   * Return `true` to allow the request, `false` to reject it with `403 Forbidden`.
   * May be async (e.g. to query permissions).
   */
  check<R extends AccessGuardRequest>({ req }: { req: R }): Promise<boolean> | boolean;
}
