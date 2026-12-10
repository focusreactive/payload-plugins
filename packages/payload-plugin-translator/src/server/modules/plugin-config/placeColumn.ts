import type { CollectionConfig, Config, Field } from "payload";

import { TranslatorConfigError } from "../../../core/errors/index.js";

import { addToImportMap, targetKey } from "./addToImportMap.js";
import type { ColumnContribution } from "./Contribution.types.js";
import { CollectionFieldClashError } from "./errors/CollectionFieldClashError.js";
import type { GuardedEntry } from "./GuardedEntry.types.js";
import { stableFingerprint } from "./componentProps.js";
import { isMarkedByPlugin, PLUGIN_FIELD_MARK } from "./pluginField.js";

/**
 * Payload's own sanitizing refuses a clash inside a row or an unnamed tab.
 */
const topLevelFieldNamed = (collection: CollectionConfig, name: string): Field | undefined => {
  return collection.fields.find((field) => "name" in field && field.name === name);
};

type ColumnPlacement = { config: Config; collection: CollectionConfig; guardedEntry: GuardedEntry };

export function placeColumn(
  { config, collection, guardedEntry }: ColumnPlacement,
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
