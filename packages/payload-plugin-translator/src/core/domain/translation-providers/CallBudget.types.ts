/**
 * Two ceilings, because a vendor imposes two: text one call returns before it times out, and
 * properties a strict reply schema may carry.
 */
export type CallBudget = {
  /** Characters of translatable text, counted the way `translatableTextLength` counts them. */
  readonly maxCharacters: number;
  /** One per text value, `segments.length` per segments value: an upper bound on reply properties. */
  readonly maxEntries: number;
};
