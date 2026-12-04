/**
 * Whether this caller's work may be divided across several provider calls.
 *
 * Stated rather than inferred: the per-field route and the document route reach the same
 * `translateContent`, so a provider that declares a budget would otherwise start splitting a field
 * request too — which the field route must never do, since it answers inside one HTTP request.
 */
export type CallPolicy =
  | { readonly mode: "single" }
  | { readonly mode: "split"; readonly concurrency: number };
