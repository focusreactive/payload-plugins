/**
 * Never holds the provider's message text: `TranslatorError.facts` is an enumerable property a
 * logger serializes, and that text can carry an API key.
 */
export type ProviderFacts = {
  status?: number;
  requestId?: string;
  timedOut?: true;
};
