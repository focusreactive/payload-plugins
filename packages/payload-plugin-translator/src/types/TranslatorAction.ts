/**
 * What a request asks the translator to do, as passed to `AccessGuard.check`. Members are added in
 * minor releases; an action a guard does not answer `true` to is refused.
 *
 * `enqueue-list` is new: a guard answering by an explicit list of names refuses the list route
 * until it names this one — see docs/DEPRECATIONS.md#enqueue-splits-into-two-routes.
 *
 * @since 1.0.0
 */
export type TranslatorAction =
  | "enqueue"
  | "enqueue-list"
  | "run"
  | "cancel"
  | "document-status"
  | "collection-status"
  | "document-staleness"
  | "dismiss-staleness"
  | "translate-field";
