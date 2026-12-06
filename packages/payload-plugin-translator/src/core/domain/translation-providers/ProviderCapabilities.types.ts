import type { CallBudget } from "./CallBudget.types.js";

/**
 * What a provider declares about itself.
 *
 * Declared rather than discovered: the plugin decides how to divide a document before it sends
 * anything, and the model behind `translate` is held in the provider's own closure, where nothing
 * above it can read which model answers.
 *
 * `assertCallBudgetIsHonest` asserts that a declared budget really holds.
 */
export type ProviderCapabilities = {
  readonly callBudget?: CallBudget;
};
