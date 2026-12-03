/**
 * What one provider call will take, in the plugin's own units.
 *
 * Two ceilings, because the vendor imposes two: how much text one call returns before it times
 * out, and how many properties a strict reply schema may carry. Neither is derivable from the
 * other, and a call must stay under both.
 *
 * @since 1.0.0
 */
export type CallBudget = {
  /** Characters of translatable text, counted the way `translatableTextLength` counts them. */
  readonly maxCharacters: number;
  /** One per text value, `segments.length` per segments value: an upper bound on reply properties. */
  readonly maxEntries: number;
};
