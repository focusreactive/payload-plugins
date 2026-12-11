import type { Config } from "payload";

import { managedDocumentsOf } from "../../shared/payload/managedDocuments.js";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";

import type { AttachedComponent, ColumnContribution } from "./Contribution.types.js";
import type { GuardedEntry } from "./GuardedEntry.types.js";
import { placeColumn } from "./placeColumn.js";
import { placeSlot, type Placement } from "./placeSlot.js";

/**
 * A global has no list, so a column has nowhere to go on it.
 */
function placeColumnOn(
  owner: Placement["owner"],
  { config, guardedEntry }: Pick<Placement, "config" | "guardedEntry">,
  contribution: ColumnContribution,
  seen: Map<string, string>
): void {
  switch (owner.kind) {
    case "collection":
      placeColumn({ config, collection: owner.config, guardedEntry }, contribution, seen);
      return;
    case "global":
      return;
    default:
      owner satisfies never;
  }
}

export function applyComponents(
  config: Config,
  managed: ManagedDocuments,
  attached: readonly AttachedComponent[],
  guardedEntry: GuardedEntry
): void {
  const contributions = attached.flatMap((one) => one.contributions);
  if (contributions.length === 0) return;
  for (const owner of managedDocumentsOf(config, managed)) {
    const slots = new Set<string>();
    const columns = new Map<string, string>();
    for (const contribution of contributions) {
      if (contribution.kind === "slot") {
        placeSlot({ config, owner, guardedEntry }, contribution, slots);
      } else {
        placeColumnOn(owner, { config, guardedEntry }, contribution, columns);
      }
    }
  }
}
