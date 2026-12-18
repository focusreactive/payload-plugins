/**
 * Stated, not inferred from the provider's budget: the field route reaches the same
 * `translateContent` and must never split, since it answers inside one HTTP request.
 */
export type CallPolicy =
  | { readonly mode: "single" }
  | { readonly mode: "split"; readonly concurrency: number };
