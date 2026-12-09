import type { DocumentId } from "../../../../types/wire/primitives.js";

export type SelectAllMode = "none" | "some" | "allInPage" | "allAvailable";

/**
 * Payload's list `query` object: a new one per view, so views are told apart by reference.
 */
export type ListQueryIdentity = object;

export type Ticks = {
  query: ListQueryIdentity;
  ticked: ReadonlySet<DocumentId>;
  selectAll: SelectAllMode;
};

export type TickBaseline = Ticks & { payloadClearOwed: boolean };

export type ChangeKind = "list-changed" | "reset" | "ticks";

export type TickChange = {
  kind: ChangeKind;
  added: readonly DocumentId[];
  removed: readonly DocumentId[];
  next: TickBaseline;
};

export type FreezeEdge = "start" | "refuse" | "withdraw" | "none";
