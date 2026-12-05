/**
 * What each route does, in the plugin's own words. A host never sees these: the capability a route
 * asks for is looked up from the action, so the finer vocabulary stays where the routes are
 * registered and the coarser one is what a host answers.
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
