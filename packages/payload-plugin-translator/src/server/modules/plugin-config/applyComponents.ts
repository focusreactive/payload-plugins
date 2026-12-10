import type { CollectionConfig, Config, Field } from "payload";

import { TranslatorConfigError } from "../../../core/errors/index.js";
import type { GuardedTargetSource } from "../../../types/GuardedTargetSource.types.js";
import type { RawPayloadComponentExport } from "../../../types/PayloadComponentExport.js";

import type { ComponentSlotName, ComponentTarget } from "./ComponentContext.interface.js";
import { stableFingerprint, refuseProps } from "./componentProps.js";
import type {
  AttachedComponent,
  ColumnContribution,
  SlotContribution,
} from "./Contribution.types.js";
import { CollectionFieldClashError } from "./errors/CollectionFieldClashError.js";
import { isMarkedByPlugin, PLUGIN_FIELD_MARK } from "./pluginField.js";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";
import { managedCollectionsOf } from "../../shared/payload/managedCollections.js";

export type GuardedEntry = (source: GuardedTargetSource) => RawPayloadComponentExport;

const targetKey = (target: ComponentTarget): string => {
  return `${target.path}#${target.exportName ?? "default"}`;
};

/**
 * The host's target is named only in `serverProps`, which Payload's import map generator does not
 * read.
 */
function addToImportMap(config: Config, target: ComponentTarget): void {
  config.admin ??= {};
  config.admin.dependencies ??= {};
  config.admin.dependencies[`translator-target:${targetKey(target)}`] = {
    type: "component",
    path: target.exportName ? `${target.path}#${target.exportName}` : target.path,
  };
}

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
 * Payload's own sanitizing refuses a clash inside a row or an unnamed tab.
 */
const topLevelFieldNamed = (collection: CollectionConfig, name: string): Field | undefined => {
  return collection.fields.find((field) => "name" in field && field.name === name);
};

type Placement = { config: Config; collection: CollectionConfig; guardedEntry: GuardedEntry };

function placeSlot(
  { config, collection, guardedEntry }: Placement,
  { slot, gate }: SlotContribution,
  seen: Set<string>
): void {
  const props = slot.props?.({ slug: collection.slug }) ?? {};
  refuseProps(props, { target: slot.component.path, slot: slot.slot });
  const key = `${slot.slot} ${targetKey(slot.component)} ${stableFingerprint([slot.right, props])}`;
  if (seen.has(key)) return;
  seen.add(key);
  addToImportMap(config, slot.component);
  put(collection, slot.slot, guardedEntry({ target: slot.component, gate, props }));
}

function placeColumn(
  { config, collection, guardedEntry }: Placement,
  { column, gate }: ColumnContribution,
  seen: Map<string, string>
): void {
  const fingerprint = `${targetKey(column.cell)} ${stableFingerprint(column.right)}`;
  const earlier = seen.get(column.name);
  if (earlier === fingerprint) return;
  if (earlier !== undefined) {
    throw new TranslatorConfigError(
      `payload-plugin-translator: two components add the column "${column.name}" to "${collection.slug}" ` +
        "with a different cell or right. One collection cannot hold two fields of one name."
    );
  }
  seen.set(column.name, fingerprint);

  const existing = topLevelFieldNamed(collection, column.name);
  if (existing && isMarkedByPlugin(existing)) return;
  if (existing) throw new CollectionFieldClashError(collection.slug, column.name);

  addToImportMap(config, column.cell);
  collection.fields.push({
    name: column.name,
    ...(column.label === undefined ? {} : { label: column.label }),
    type: "ui",
    admin: {
      components: { Cell: guardedEntry({ target: column.cell, gate, props: {} }) },
      disableListColumn: false,
    },
    custom: { [PLUGIN_FIELD_MARK]: true },
  });
}

export function applyComponents(
  config: Config,
  managed: ManagedDocuments,
  attached: readonly AttachedComponent[],
  guardedEntry: GuardedEntry
): void {
  const contributions = attached.flatMap((one) => one.contributions);
  if (contributions.length === 0) return;
  for (const collection of managedCollectionsOf(config, managed)) {
    const slots = new Set<string>();
    const columns = new Map<string, string>();
    const placement = { config, collection, guardedEntry };
    for (const contribution of contributions) {
      if (contribution.kind === "slot") {
        placeSlot(placement, contribution, slots);
      } else {
        placeColumn(placement, contribution, columns);
      }
    }
  }
}
