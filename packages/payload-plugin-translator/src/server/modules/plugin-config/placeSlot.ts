import type { CollectionConfig, Config, GlobalConfig } from "payload";

import type { RawPayloadComponentExport } from "../../../types/PayloadComponentExport.js";
import type { ManagedDocument } from "../../shared/payload/ManagedDocuments.types.js";

import { addToImportMap, targetKey } from "./addToImportMap.js";
import type { ComponentSlot, ComponentSlotName } from "./ComponentContext.interface.js";
import { stableFingerprint, refuseProps } from "./componentProps.js";
import type { SlotContribution } from "./Contribution.types.js";
import type { GuardedEntry } from "./GuardedEntry.types.js";

function put(
  collection: CollectionConfig,
  slot: ComponentSlotName,
  entry: RawPayloadComponentExport
) {
  collection.admin ??= {};
  collection.admin.components ??= {};
  const { components } = collection.admin;
  if (slot === "beforeDocumentControls") {
    components.edit ??= {};
    (components.edit.beforeDocumentControls ??= []).push(entry);
    return;
  }
  (components.beforeListTable ??= []).push(entry);
}

/**
 * A global keeps its document controls under `admin.components.elements`, not under `edit`.
 */
function putOnGlobal(global: GlobalConfig, entry: RawPayloadComponentExport) {
  global.admin ??= {};
  global.admin.components ??= {};
  global.admin.components.elements ??= {};
  (global.admin.components.elements.beforeDocumentControls ??= []).push(entry);
}

export type Placement = {
  config: Config;
  owner: ManagedDocument<CollectionConfig, GlobalConfig>;
  guardedEntry: GuardedEntry;
};

function isPlacedOn(owner: Placement["owner"], slot: ComponentSlot): boolean {
  switch (owner.kind) {
    case "collection":
      return true;
    case "global":
      return slot.onGlobals === true && slot.slot === "beforeDocumentControls";
    default:
      return owner satisfies never;
  }
}

export function placeSlot(
  { config, owner, guardedEntry }: Placement,
  { slot, gate }: SlotContribution,
  seen: Set<string>
): void {
  if (!isPlacedOn(owner, slot)) return;
  const props = slot.props?.({ kind: owner.kind, slug: owner.slug }) ?? {};
  refuseProps(props, { target: slot.component.path, slot: slot.slot });
  const key = `${slot.slot} ${targetKey(slot.component)} ${stableFingerprint([slot.right, props])}`;
  if (seen.has(key)) return;
  seen.add(key);
  addToImportMap(config, slot.component);
  const entry = guardedEntry({ target: slot.component, gate, props });
  switch (owner.kind) {
    case "collection":
      put(owner.config, slot.slot, entry);
      return;
    case "global":
      putOnGlobal(owner.config, entry);
      return;
    default:
      owner satisfies never;
  }
}
