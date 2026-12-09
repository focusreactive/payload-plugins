import type { ViewDocument } from "../../../../types/wire/ViewDocuments.js";

export type UserId = string;

/**
 * `title` is a snapshot from the list's locale at the moment of ticking; it is not refreshed.
 */
export type SelectionEntry = ViewDocument;
