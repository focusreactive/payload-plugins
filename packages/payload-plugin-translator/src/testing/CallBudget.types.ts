/**
 * The locale pair a probe call is made in; a provider may only be honest for the pairs it serves.
 *
 * @since 2.0.0
 */
export type BudgetProbe = {
  readonly sourceLng: string;
  readonly targetLng: string;
};
